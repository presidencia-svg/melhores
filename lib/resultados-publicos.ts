import { unstable_cache } from "next/cache";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export type EdicaoPublica = { id: string; ano: number; nome: string };

// Edicoes cujo resultado pode aparecer no site: liberadas pela CDL
// (resultado_publico) e com a votacao ja encerrada.
export async function listarEdicoesComResultado(
  tenantId: string
): Promise<EdicaoPublica[]> {
  const supabase = createSupabaseAdminClient();
  const { data } = await supabase
    .from("edicao")
    .select("id, ano, nome")
    .eq("tenant_id", tenantId)
    .eq("resultado_publico", true)
    .lt("fim_votacao", new Date().toISOString())
    .order("ano", { ascending: false });
  return (data ?? []) as EdicaoPublica[];
}

export type ResumoEdicao = {
  votos: number;
  participantes: number;
  categorias: { nome: string; votos: number }[];
};

// Totais de uma edicao ja encerrada, para os graficos da home. A edicao nao
// muda mais, entao o resultado fica em cache por uma hora. Erro de leitura
// lanca (nao entra no cache) e quem chama segue sem os graficos.
const buscarResumo = unstable_cache(
  async (edicaoId: string): Promise<ResumoEdicao> => {
    const supabase = createSupabaseAdminClient();
    const [podio, votantes] = await Promise.all([
      supabase
        .from("v_podium")
        .select("subcategoria_nome, total_subcat")
        .eq("edicao_id", edicaoId),
      supabase
        .from("votantes")
        .select("id", { count: "exact", head: true })
        .eq("edicao_id", edicaoId),
    ]);
    if (podio.error) throw new Error(podio.error.message);
    if (votantes.error) throw new Error(votantes.error.message);
    const categorias = (podio.data ?? [])
      .map((l) => ({
        nome: String(l.subcategoria_nome),
        votos: Number(l.total_subcat ?? 0),
      }))
      .filter((c) => c.votos > 0)
      .sort((a, b) => b.votos - a.votos);
    return {
      votos: categorias.reduce((n, c) => n + c.votos, 0),
      participantes: votantes.count ?? 0,
      categorias,
    };
  },
  ["resumo-edicao-publica"],
  { revalidate: 3600 }
);

export async function getResumoEdicao(
  edicaoId: string
): Promise<ResumoEdicao | null> {
  try {
    const resumo = await buscarResumo(edicaoId);
    return resumo.votos > 0 ? resumo : null;
  } catch (e) {
    console.error("[home] resumo da edicao indisponivel", e);
    return null;
  }
}
