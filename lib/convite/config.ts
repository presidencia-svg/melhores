import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const CAP_DIA_PADRAO = 200;
export const CAP_DIA_MAX = 2000;
const CHAVES = ["auto_convite", "auto_convite_cap_dia", "auto_convite_pausa", "auto_convite_ligado_em"] as const;
type Chave = (typeof CHAVES)[number];

export async function lerConfig(tenantId: string) {
  const { data, error } = await createSupabaseAdminClient()
    .from("app_config").select("chave, valor").eq("tenant_id", tenantId).in("chave", [...CHAVES]);
  if (error) throw new Error(`config do convite: ${error.message}`);
  const m = new Map((data ?? []).map((c) => [c.chave as Chave, c.valor as string]));
  const cap = parseInt(m.get("auto_convite_cap_dia") ?? "", 10);
  return {
    ligado: m.get("auto_convite") === "on",
    capDia: Number.isFinite(cap) ? Math.min(Math.max(cap, 0), CAP_DIA_MAX) : CAP_DIA_PADRAO,
    pausa: m.get("auto_convite_pausa") || null,
    ligadoEm: m.get("auto_convite_ligado_em") || null,
  };
}

export async function gravarConfig(tenantId: string, valores: Partial<Record<Chave, string>>) {
  const atualizado_em = new Date().toISOString();
  const { error } = await createSupabaseAdminClient().from("app_config").upsert(
    Object.entries(valores).map(([chave, valor]) => ({ tenant_id: tenantId, chave, valor: valor!, atualizado_em })),
    { onConflict: "tenant_id,chave" }
  );
  if (error) throw new Error(`config do convite: ${error.message}`);
}

export async function pausar(tenantId: string, motivo: string) {
  console.warn("[convite] pausado:", motivo);
  await gravarConfig(tenantId, { auto_convite: "off", auto_convite_pausa: motivo });
}

// O descadastro so conta como testado depois de um toque real no botao.
export async function descadastroTestado(tenantId: string): Promise<boolean> {
  const { count } = await createSupabaseAdminClient()
    .from("convite_descadastros").select("*", { head: true, count: "exact" })
    .eq("tenant_id", tenantId).eq("origem", "botao");
  return (count ?? 0) > 0;
}
