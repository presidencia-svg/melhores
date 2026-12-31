import { cache } from "react";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getCurrentTenant } from "@/lib/tenant/resolver";

export type Edicao = {
  id: string;
  tenant_id: string;
  ano: number;
  nome: string;
  inicio_votacao: string;
  fim_votacao: string;
  divulgacao_resultado: string | null;
  ativa: boolean;
};

export type EdicaoStatus =
  | { status: "aberta"; edicao: Edicao }
  | { status: "nao_iniciada"; edicao: Edicao }
  | { status: "encerrada"; edicao: Edicao }
  | { status: "sem_edicao" };

// Status da edicao atual do tenant (votacao aberta? encerrada? nao iniciada?).
// Usado pelo layout de /votar e pelas APIs de gravacao pra bloquear voto
// fora da janela.
//
// Em request context, resolve tenant via host. Em background, passe tenantId.
//
// React.cache: layout, header e page pedem o mesmo status no mesmo render.
export const getEdicaoStatus = cache(async function getEdicaoStatus(
  tenantId?: string
): Promise<EdicaoStatus> {
  const id = tenantId ?? (await getCurrentTenant()).id;
  const supabase = createSupabaseAdminClient();
  const { data: edicao } = await supabase
    .from("edicao")
    .select(
      "id, tenant_id, ano, nome, inicio_votacao, fim_votacao, divulgacao_resultado, ativa"
    )
    .eq("tenant_id", id)
    .eq("ativa", true)
    .order("ano", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!edicao) return { status: "sem_edicao" };

  const agora = Date.now();
  if (agora < new Date(edicao.inicio_votacao).getTime()) {
    return { status: "nao_iniciada", edicao };
  }
  if (agora > new Date(edicao.fim_votacao).getTime()) {
    return { status: "encerrada", edicao };
  }
  return { status: "aberta", edicao };
});

// "14 de janeiro" / "14 de janeiro de 2027" no fuso de Aracaju.
export function formatarDiaVotacao(iso: string, comAno = false): string {
  return new Date(iso).toLocaleDateString("pt-BR", {
    timeZone: "America/Maceio",
    day: "numeric",
    month: "long",
    ...(comAno ? { year: "numeric" as const } : {}),
  });
}

// "1º de janeiro, às 10h" (ou "às 10h30") no fuso de Aracaju.
export function formatarAberturaVotacao(iso: string): string {
  const [hora, minuto] = new Date(iso)
    .toLocaleTimeString("pt-BR", {
      timeZone: "America/Maceio",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    })
    .split(":");
  const dia = formatarDiaVotacao(iso).replace(/^1 /, "1º ");
  return `${dia}, às ${Number(hora)}h${minuto === "00" ? "" : minuto}`;
}

// Nome da campanha + ano da edicao atual, pra titulos e textos das paginas
// publicas (regulamento, termos, kit) nao ficarem com o ano fixo no codigo.
export async function getCampanhaAtual(): Promise<{ nome: string; ano: number }> {
  const tenant = await getCurrentTenant();
  const status = await getEdicaoStatus(tenant.id);
  if (status.status !== "sem_edicao") {
    return { nome: status.edicao.nome, ano: status.edicao.ano };
  }
  const ano = new Date().getFullYear();
  return { nome: `Melhores do Ano ${tenant.nome} ${ano}`, ano };
}
