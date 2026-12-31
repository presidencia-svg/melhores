import axios from "axios";

// Modelo aprovado na Meta. O texto e os botoes sao lidos de la, entao o que o
// painel mostra e exatamente o que a pessoa recebe.
const TEMPLATE = process.env.META_TEMPLATE_CONVITE ?? "convite_melhores_do_ano_2026";
const IDIOMA = "pt_BR";
const SAUDACAO_SEM_NOME = "tudo bem";
const CAMINHO_VOTAR = "votar";

export const base = () => `https://graph.facebook.com/${process.env.META_API_VERSION ?? "v21.0"}`;
export const headers = () => ({ Authorization: `Bearer ${process.env.META_WHATSAPP_TOKEN ?? ""}` });

export function numerosMelhores(): string[] {
  return (process.env.META_WHATSAPP_PHONE_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
}

type Botao = { type: string; text: string; url?: string };
export type Modelo = {
  texto: string;
  rodape: string | null;
  botoes: Botao[];
  aprovado: boolean;
  situacao: string;
  qualidade: string;
  // Motivo para nao usar o modelo; null quando esta tudo certo.
  problema: string | null;
};

export function erroDe(err: unknown): { codigo: number | null; detalhe: string } {
  if (axios.isAxiosError(err)) {
    const e = (err.response?.data as { error?: { code?: number; message?: string } } | undefined)?.error;
    return { codigo: e?.code ?? null, detalhe: e?.message ?? err.message };
  }
  return { codigo: null, detalhe: err instanceof Error ? err.message : "erro desconhecido" };
}

export async function lerModelo(): Promise<{ modelo: Modelo } | { erro: string }> {
  const waba = process.env.META_WABA_ID;
  if (!waba) return { erro: "META_WABA_ID não configurado" };
  try {
    const { data } = await axios.get(`${base()}/${waba}/message_templates`, {
      headers: headers(),
      params: { name: TEMPLATE, fields: "name,language,status,quality_score,components", limit: 20 },
      timeout: 10000,
    });
    type T = {
      name: string; language: string; status: string;
      quality_score?: { score?: string };
      components?: { type: string; text?: string; buttons?: Botao[] }[];
    };
    const t = ((data?.data ?? []) as T[]).find((x) => x.name === TEMPLATE && x.language === IDIOMA);
    if (!t) return { erro: `Modelo ${TEMPLATE} (${IDIOMA}) não encontrado na Meta` };
    const comp = (tipo: string) => t.components?.find((c) => c.type === tipo);
    const texto = comp("BODY")?.text ?? "";
    const botoes = comp("BUTTONS")?.buttons ?? [];
    const qualidade = t.quality_score?.score ?? "UNKNOWN";
    const variaveis = new Set(texto.match(/\{\{[^}]+\}\}/g) ?? []);
    const problema =
      t.status !== "APPROVED" ? `modelo não está ativo na Meta (${t.status})`
      : qualidade === "RED" || qualidade === "YELLOW" ? `qualidade do modelo caiu na Meta (${qualidade})`
      : variaveis.size > 1 ? "o texto tem mais de uma variável"
      : !botoes.some((b) => b.type === "QUICK_REPLY" && /sair/i.test(b.text)) ? "falta o botão Sair da lista"
      : null;
    return {
      modelo: {
        texto, rodape: comp("FOOTER")?.text ?? null, botoes,
        aprovado: t.status === "APPROVED", situacao: t.status, qualidade, problema,
      },
    };
  } catch (err) {
    return { erro: erroDe(err).detalhe };
  }
}

// Qualidade do numero. null = nao deu para ler.
export async function qualidadeNumero(): Promise<string | null> {
  const id = numerosMelhores()[0];
  if (!id) return null;
  try {
    const { data } = await axios.get(`${base()}/${id}`, {
      headers: headers(), params: { fields: "quality_rating" }, timeout: 8000,
    });
    return (data?.quality_rating as string | undefined) ?? "UNKNOWN";
  } catch {
    return null;
  }
}

// Uma tentativa so, por um numero so: se a resposta se perder, repetir
// poderia mandar o convite duas vezes para a mesma pessoa.
export async function enviarConvite(
  telefone: string, nome: string, modelo: Modelo
): Promise<{ ok: true; mensagemId: string } | { ok: false; codigo: number | null; detalhe: string }> {
  const id = numerosMelhores()[0];
  if (!id) return { ok: false, codigo: 190, detalhe: "número de envio não configurado" };
  const components: unknown[] = [];
  if (/\{\{[^}]+\}\}/.test(modelo.texto)) {
    components.push({ type: "body", parameters: [{ type: "text", text: nome || SAUDACAO_SEM_NOME }] });
  }
  modelo.botoes.forEach((b, i) => {
    if (b.type === "URL" && b.url?.includes("{{")) {
      components.push({
        type: "button", sub_type: "url", index: String(i),
        parameters: [{ type: "text", text: CAMINHO_VOTAR }],
      });
    }
  });
  try {
    const { data } = await axios.post(
      `${base()}/${id}/messages`,
      {
        messaging_product: "whatsapp", to: `55${telefone}`, type: "template",
        template: { name: TEMPLATE, language: { code: IDIOMA }, components },
      },
      { headers: headers(), timeout: 15000 }
    );
    const mensagemId = data?.messages?.[0]?.id as string | undefined;
    if (!mensagemId) return { ok: false, codigo: null, detalhe: "Meta não devolveu o id da mensagem" };
    return { ok: true, mensagemId };
  } catch (err) {
    return { ok: false, ...erroDe(err) };
  }
}
