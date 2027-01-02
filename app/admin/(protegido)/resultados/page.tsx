import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { ResultadosFiltrados } from "./ResultadosFiltrados";
import { getCurrentTenant } from "@/lib/tenant/resolver";
import { getEdicaoStatus } from "@/lib/edicao-status";
import { getEdicaoSelecionada } from "@/lib/edicao-selecionada";
import { HistoricoBanner } from "@/components/admin/HistoricoBanner";

type Resultado = {
  candidato_id: string;
  candidato_nome: string;
  origem: string;
  subcategoria_id: string;
  subcategoria_nome: string;
  categoria_id: string;
  categoria_nome: string;
  total_votos: number;
  pct_spc?: number | null;
  pct_wa?: number | null;
  pct_selfie?: number | null;
  pct_fp_comp?: number | null;
  pct_ip_comp?: number | null;
  score_risco?: number | null;
};

type Risco = Pick<
  Resultado,
  | "candidato_id"
  | "total_votos"
  | "pct_spc"
  | "pct_wa"
  | "pct_selfie"
  | "pct_fp_comp"
  | "pct_ip_comp"
  | "score_risco"
>;

// PostgREST corta em 1000 linhas, entao pagina. A ordem fixa evita que um
// candidato se repita ou suma entre paginas enquanto os votos mudam.
async function buscarTudo<T>(
  supabase: ReturnType<typeof createSupabaseAdminClient>,
  view: "v_resultados" | "v_resultados_riscado",
  colunas: string,
  edicaoId: string
): Promise<{ linhas: T[]; erro: string | null }> {
  const PAGE_SIZE = 1000;
  const linhas: T[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await supabase
      .from(view)
      .select(colunas)
      .eq("edicao_id", edicaoId)
      .order("candidato_id")
      .range(offset, offset + PAGE_SIZE - 1);
    if (error) {
      console.error(`[resultados] erro ao consultar ${view}:`, error);
      return { linhas, erro: error.message };
    }
    linhas.push(...((data ?? []) as T[]));
    if (!data || data.length < PAGE_SIZE) return { linhas, erro: null };
  }
}

// Dinamico: durante votacao os totais mudam o tempo todo, entao buscamos
// sempre o estado atual. Antes era cache 1h + botao manual, mas ficou lento
// pro usuario.
export const dynamic = "force-dynamic";

export default async function ResultadosPage({
  searchParams,
}: {
  searchParams: Promise<{ edicao?: string }>;
}) {
  const tenant = await getCurrentTenant();
  const status = await getEdicaoStatus(tenant.id);
  if (status.status === "sem_edicao") {
    return <div className="p-8 text-red-600">Crie uma edição ativa primeiro.</div>;
  }
  const sp = await searchParams;
  const sel = await getEdicaoSelecionada(tenant.id, sp.edicao);
  const edicao = sel?.edicao ?? status.edicao;
  const isHistorico = sel?.isHistorico ?? false;
  const supabase = createSupabaseAdminClient();

  // Votos vem SEMPRE da v_resultados (view comum, ao vivo). O risco vem da
  // v_resultados_riscado, que e' materializada: so muda quando alguem roda
  // refresh_resultados_riscado(), entao ela pode estar atrasada ou nem ter a
  // edicao atual. Por isso ela so complementa, nunca define o ranking.
  const [votos, riscos] = await Promise.all([
    buscarTudo<Resultado>(supabase, "v_resultados", "*", edicao.id),
    buscarTudo<Risco>(
      supabase,
      "v_resultados_riscado",
      "candidato_id, total_votos, pct_spc, pct_wa, pct_selfie, pct_fp_comp, pct_ip_comp, score_risco",
      edicao.id
    ),
  ]);

  const avisos: string[] = [];
  if (votos.erro) {
    avisos.push(`Não foi possível carregar todos os votos: ${votos.erro}`);
  }
  if (riscos.erro) {
    avisos.push(`Indicador de risco indisponível: ${riscos.erro}`);
  }

  const riscoPorCandidato = new Map(
    riscos.linhas
      // Sem votos na ultima atualizacao, o score 0 nao diz nada.
      .filter((r) => r.total_votos > 0)
      .map((r) => [r.candidato_id, r])
  );
  const rows: Resultado[] = votos.linhas.map((v) => {
    const r = riscoPorCandidato.get(v.candidato_id);
    return r ? { ...v, ...r, total_votos: v.total_votos } : v;
  });

  const grupos = new Map<
    string,
    { categoria: string; subcategoria: string; candidatos: Resultado[] }
  >();
  for (const r of rows) {
    const key = `${r.categoria_nome}|${r.subcategoria_nome}`;
    if (!grupos.has(key)) {
      grupos.set(key, {
        categoria: r.categoria_nome,
        subcategoria: r.subcategoria_nome,
        candidatos: [],
      });
    }
    grupos.get(key)!.candidatos.push(r);
  }

  for (const g of grupos.values()) {
    g.candidatos.sort((a, b) => b.total_votos - a.total_votos);
  }

  const gruposOrdenados = Array.from(grupos.values()).sort((a, b) => {
    const c = a.categoria.localeCompare(b.categoria, "pt-BR");
    return c !== 0 ? c : a.subcategoria.localeCompare(b.subcategoria, "pt-BR");
  });

  return (
    <div className="p-8">
      {isHistorico && (
        <HistoricoBanner
          edicaoNome={edicao.nome}
          ano={edicao.ano}
          voltarHref="/admin/resultados"
        />
      )}
      <header className="mb-6 flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-display text-3xl font-bold text-cdl-blue">
            Resultados
          </h1>
          <p className="text-muted mt-1">
            {edicao.nome} · {gruposOrdenados.length} subcategorias
            {isHistorico ? "" : " · atualizado ao vivo"}
          </p>
          {avisos.map((aviso) => (
            <div
              key={aviso}
              className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900"
            >
              <strong>Aviso:</strong> {aviso}
            </div>
          ))}
        </div>
      </header>

      <ResultadosFiltrados grupos={gruposOrdenados} />
    </div>
  );
}
