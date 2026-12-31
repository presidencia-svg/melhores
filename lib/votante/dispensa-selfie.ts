import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const CHAVE_DISPENSA_SELFIE = "dispensa_selfie_recorrente";

// Quem votou na edicao anterior do mesmo tenant nao precisa tirar outra selfie.
// Opt-in por tenant (app_config = "ligada"). Exige ao menos um voto na edicao
// anterior: cadastro abandonado nao conta. Em qualquer erro, pede a selfie.
// A foto antiga NAO e' reaproveitada (tem prazo de retencao proprio).
export async function podeDispensarSelfie(params: {
  tenantId: string;
  edicaoId: string;
  cpfHash: string;
}): Promise<boolean> {
  const supabase = createSupabaseAdminClient();

  const { data: cfg } = await supabase
    .from("app_config")
    .select("valor")
    .eq("tenant_id", params.tenantId)
    .eq("chave", CHAVE_DISPENSA_SELFIE)
    .maybeSingle();
  if (cfg?.valor !== "ligada") return false;

  const { data: atual } = await supabase
    .from("edicao")
    .select("ano")
    .eq("id", params.edicaoId)
    .maybeSingle();
  if (!atual) return false;

  const { data: anterior } = await supabase
    .from("edicao")
    .select("id")
    .eq("tenant_id", params.tenantId)
    .lt("ano", atual.ano)
    .order("ano", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!anterior) return false;

  const { data: votante } = await supabase
    .from("votantes")
    .select("id")
    .eq("edicao_id", anterior.id)
    .eq("cpf_hash", params.cpfHash)
    .maybeSingle();
  if (!votante) return false;

  const { data: voto } = await supabase
    .from("votos")
    .select("id")
    .eq("votante_id", votante.id)
    .limit(1)
    .maybeSingle();
  return Boolean(voto);
}
