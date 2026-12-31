import type { SupabaseClient } from "@supabase/supabase-js";
import type { TenantBranding } from "@/lib/tenant/branding";

// Parcial diaria no Instagram: 1 carrossel com capa + as disputas mais
// apertadas. So percentuais, nunca contagem de votos.

// A conta do Instagram vem de env e e' unica: so este tenant publica.
export const TENANT_INSTAGRAM = "aracaju";
export const CHAVE_LIGADO = "auto_parcial_instagram";
export const PREFIXO_DIA = "instagram_parcial:";

export const MAX_DISPUTAS = 9; // capa + 9 = 10 imagens (limite do postarCarrossel)
export const MIN_DISPUTAS = 3;
export const MIN_VOTOS = 30; // somando os dois primeiros

// Fora da parcial ate a diretoria aprovar.
const SUBCATEGORIAS_FORA = ["politico-do-ano"];

export type Disputa = {
  subcategoria: string;
  primeiro: { nome: string; pct: number };
  segundo: { nome: string; pct: number };
};

type LinhaDuelo = {
  subcategoria_id: string;
  subcategoria_nome: string;
  top1_nome: string;
  top1_votos: number;
  top2_nome: string;
  top2_votos: number;
  total_votos: number;
  diff_pct: number | string;
};

const PAGINA = 1000;

export async function buscarDisputas(
  supabase: SupabaseClient,
  edicaoId: string
): Promise<Disputa[]> {
  const [duelos, subs] = await Promise.all([
    supabase
      .from("v_duelos")
      .select(
        "subcategoria_id, subcategoria_nome, top1_nome, top1_votos, top2_nome, top2_votos, total_votos, diff_pct"
      )
      .eq("edicao_id", edicaoId)
      .gte("total_votos", MIN_VOTOS)
      .gt("top2_votos", 0)
      .order("diff_pct", { ascending: true })
      .order("total_votos", { ascending: false }),
    supabase
      .from("subcategorias")
      .select("id, slug, ativa")
      .eq("edicao_id", edicaoId),
  ]);
  if (duelos.error) throw new Error(`duelos: ${duelos.error.message}`);
  if (subs.error) throw new Error(`subcategorias: ${subs.error.message}`);

  const permitidas = new Set(
    (subs.data ?? [])
      .filter((s) => s.ativa && !SUBCATEGORIAS_FORA.includes(s.slug))
      .map((s) => s.id as string)
  );
  const escolhidos = ((duelos.data ?? []) as LinhaDuelo[])
    .filter((d) => permitidas.has(d.subcategoria_id))
    .slice(0, MAX_DISPUTAS);
  if (escolhidos.length === 0) return [];

  // O percentual e' sobre todos os votos da categoria, nao so os dois primeiros.
  const totais = new Map<string, number>();
  for (let de = 0; ; de += PAGINA) {
    const { data, error } = await supabase
      .from("v_resultados")
      .select("subcategoria_id, total_votos")
      .in("subcategoria_id", escolhidos.map((d) => d.subcategoria_id))
      .gt("total_votos", 0)
      .order("candidato_id")
      .range(de, de + PAGINA - 1);
    if (error) throw new Error(`resultados: ${error.message}`);
    for (const r of data ?? []) {
      totais.set(
        r.subcategoria_id,
        (totais.get(r.subcategoria_id) ?? 0) + Number(r.total_votos)
      );
    }
    if ((data ?? []).length < PAGINA) break;
  }

  return escolhidos.map((d) => {
    // Voto que entrou entre as duas leituras nao pode passar de 100%.
    const total = Math.max(
      totais.get(d.subcategoria_id) ?? 0,
      Number(d.total_votos)
    );
    return {
      subcategoria: d.subcategoria_nome,
      primeiro: { nome: d.top1_nome, pct: (Number(d.top1_votos) * 100) / total },
      segundo: { nome: d.top2_nome, pct: (Number(d.top2_votos) * 100) / total },
    };
  });
}

// Usado so na previa do painel, enquanto nao ha votos suficientes.
export const DISPUTAS_EXEMPLO: Disputa[] = [
  {
    subcategoria: "Categoria de exemplo",
    primeiro: { nome: "Participante A", pct: 41.8 },
    segundo: { nome: "Participante B", pct: 40.6 },
  },
  {
    subcategoria: "Outra categoria de exemplo com nome comprido",
    primeiro: { nome: "Participante com um nome bem comprido", pct: 36.2 },
    segundo: { nome: "Participante D", pct: 33.9 },
  },
];

export function formatarPct(pct: number): string {
  return `${pct.toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;
}

// "2027-01-02" no fuso de Aracaju.
export function diaLocal(agora: Date): string {
  return agora.toLocaleDateString("en-CA", { timeZone: "America/Maceio" });
}

// "2 de janeiro, às 18h05"
export function dataHoraLocal(agora: Date): string {
  const dia = agora
    .toLocaleDateString("pt-BR", {
      timeZone: "America/Maceio",
      day: "numeric",
      month: "long",
    })
    .replace(/^1 /, "1º ");
  const [h, m] = agora
    .toLocaleTimeString("pt-BR", {
      timeZone: "America/Maceio",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    })
    .split(":");
  return `${dia}, às ${Number(h)}h${m === "00" ? "" : m}`;
}

export function montarLegenda(
  disputas: Disputa[],
  branding: TenantBranding,
  agora: Date
): string {
  return [
    `PARCIAL | ${branding.nomeCampanha}`,
    `Atualizada em ${dataHoraLocal(agora)}.`,
    "",
    "As disputas mais apertadas do momento:",
    ...disputas.map((d) => `• ${d.subcategoria}`),
    "",
    "A votação continua aberta e tudo ainda pode mudar.",
    `Vote em ${branding.dominio}.`,
    "",
    "Parcial não é resultado final. Percentual sobre os votos de cada categoria.",
    "",
    branding.hashtags,
  ]
    .join("\n")
    .slice(0, 2200);
}
