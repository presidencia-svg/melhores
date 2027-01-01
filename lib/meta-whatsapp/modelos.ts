import axios from "axios";
import { base, erroDe, headers } from "@/lib/convite/meta";

// Modelos que os disparos do painel usam. A ordem das variaveis tem que bater
// com o que incentivo/disparar, parcial/disparar e os crons enviam.
const IDIOMA = process.env.META_TEMPLATE_LANG ?? "pt_BR";
const RODAPE = { type: "FOOTER", text: "CDL Aracaju. Toque em Sair da lista para não receber mais." };
const BOTOES = {
  type: "BUTTONS",
  buttons: [
    { type: "URL", text: "Abrir a votação", url: "https://votar.cdlaju.com.br/votar" },
    { type: "QUICK_REPLY", text: "Sair da lista" },
  ],
};

type Definicao = { nome: string; uso: string; texto: string; exemplo: string[] };

const MODELOS: Definicao[] = [
  {
    nome: process.env.META_TEMPLATE_INCENTIVO ?? "incentivo_voto_2025",
    uso: "Incentivo (quem está atrás)",
    texto:
      "Olá {{1}}! *{{2}}*, que recebeu seu voto em *{{3}}*, está atrás de {{4}} por {{5}}. A votação do Melhores do Ano já soma {{6}} votos em {{7}}. Compartilhe o link com seus amigos e ajude quem você escolheu!",
    exemplo: ["Maria", "Restaurante A", "Restaurante", "Restaurante B", "3 votos", "1.120", "2 dias"],
  },
  {
    nome: process.env.META_TEMPLATE_INCENTIVO_EMPATE ?? "incentivo_empate_2025",
    uso: "Incentivo (empate)",
    texto:
      "Olá {{1}}! *{{2}}*, que recebeu seu voto em *{{3}}*, está em empate com {{4}}. A votação do Melhores do Ano já soma {{5}} votos em {{6}}. Compartilhe o link com seus amigos e ajude a desempatar!",
    exemplo: ["Maria", "Restaurante A", "Restaurante", "Restaurante B", "1.120", "2 dias"],
  },
  {
    nome: process.env.META_TEMPLATE_PARCIAL ?? "parcial_voto_2025",
    uso: "Parcial personalizada",
    texto:
      "Olá {{1}}! Veja a parcial do Melhores do Ano em *{{2}}*:\n\n🥇 {{3}} com {{4}}%\n🥈 {{5}} com {{6}}%\n\nCompartilhe o link da votação com seus amigos e ajude quem você escolheu!",
    exemplo: ["Maria", "Restaurante", "Restaurante A", "41", "Restaurante B", "38"],
  },
];

// O sistema manda ha quantos dias a votacao comecou. Texto que apresenta esse
// numero como prazo ("faltam 1 dia para o fim") da informacao falsa ao votante.
const PRAZO_FALSO = /faltam?\s+\{\{\d+\}\}|para o fim da vota/i;

export type SituacaoModelo = {
  id: string | null; nome: string; uso: string; texto: string; status: string | null; errado: boolean;
};

export async function situacaoModelos(): Promise<{ modelos: SituacaoModelo[] } | { erro: string }> {
  const waba = process.env.META_WABA_ID;
  if (!waba) return { erro: "META_WABA_ID não configurado" };
  try {
    const modelos = await Promise.all(
      MODELOS.map(async (m) => {
        const { data } = await axios.get(`${base()}/${waba}/message_templates`, {
          headers: headers(),
          params: { name: m.nome, fields: "id,name,language,status,components", limit: 20 },
          timeout: 10000,
        });
        type T = { id: string; name: string; language: string; status: string; components?: { type: string; text?: string }[] };
        const t = ((data?.data ?? []) as T[]).find((x) => x.name === m.nome && x.language === IDIOMA);
        const textoReal = t?.components?.find((c) => c.type === "BODY")?.text;
        return {
          id: t?.id ?? null, nome: m.nome, uso: m.uso, texto: textoReal ?? m.texto,
          status: t?.status ?? null, errado: PRAZO_FALSO.test(textoReal ?? ""),
        };
      })
    );
    return { modelos };
  } catch (err) {
    return { erro: erroDe(err).detalhe };
  }
}

// Cria os que faltam e corrige so os que informam prazo falso. Nunca apaga.
export async function acertarModelos(): Promise<{ criados: string[]; erros: string[] } | { erro: string }> {
  const atual = await situacaoModelos();
  if ("erro" in atual) return atual;
  const criados: string[] = [];
  const erros: string[] = [];
  for (const m of MODELOS) {
    const a = atual.modelos.find((x) => x.nome === m.nome);
    if (a?.status && !a.errado) continue;
    const components = [{ type: "BODY", text: m.texto, example: { body_text: [m.exemplo] } }, RODAPE, BOTOES];
    try {
      await axios.post(
        a?.id ? `${base()}/${a.id}` : `${base()}/${process.env.META_WABA_ID}/message_templates`,
        a?.id ? { components } : { name: m.nome, language: IDIOMA, category: "MARKETING", components },
        { headers: headers(), timeout: 15000 }
      );
      criados.push(m.uso);
    } catch (err) {
      const meta = axios.isAxiosError(err)
        ? (err.response?.data as { error?: { error_user_msg?: string } } | undefined)?.error?.error_user_msg
        : undefined;
      erros.push(`${m.uso}: ${meta ?? erroDe(err).detalhe}`);
    }
  }
  return { criados, erros };
}

// Confere antes do disparo. Sem resposta da Meta nao envia: melhor atrasar do
// que mandar um texto errado.
export async function modeloIndisponivel(nomes: string[]): Promise<string | null> {
  const r = await situacaoModelos();
  if ("erro" in r) return `Nada foi enviado: não consegui conferir o texto na Meta (${r.erro}). Tente de novo.`;
  const ruim = r.modelos.find((m) => nomes.includes(m.nome) && (m.errado || m.status !== "APPROVED"));
  if (!ruim) return null;
  const motivo = ruim.errado ? "informa um prazo errado" : ruim.status ? "ainda não está aprovado" : "não existe";
  return `Nada foi enviado: o texto "${ruim.uso}" ${motivo} na Meta. Veja "Textos aprovados na Meta" nesta página.`;
}
