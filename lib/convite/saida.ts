import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const MOTIVO_SAIU = "pediu para não receber mensagens";

// Quem pediu para sair nao recebe NENHUMA campanha (so o codigo de votacao, que
// a propria pessoa solicita). Se nao der para conferir, lanca erro: sem
// conferir, nao se envia.
async function bloqueados(tenantId: string, telefones: string[]): Promise<Set<string>> {
  const { data, error } = await createSupabaseAdminClient().rpc("convite_bloqueados", {
    p_tenant: tenantId, p_telefones: telefones,
  });
  if (error || !Array.isArray(data)) {
    throw new Error(`não foi possível conferir a lista de saídas: ${error?.message ?? "sem resposta"}`);
  }
  return new Set(data as string[]);
}

// Antes de cortar o lote, para quem saiu nao ocupar vaga na fila.
export async function semQuemSaiu<T extends { whatsapp: string | null }>(tenantId: string, lista: T[]): Promise<T[]> {
  if (lista.length === 0) return lista;
  const fora = await bloqueados(tenantId, lista.map((p) => p.whatsapp ?? ""));
  return lista.filter((p) => !fora.has(p.whatsapp ?? ""));
}

// Logo antes de cada envio: a pessoa pode ter saido com o lote ja andando.
export async function podeReceber(tenantId: string, telefone: string): Promise<boolean> {
  try {
    return !(await bloqueados(tenantId, [telefone])).has(telefone);
  } catch (e) {
    console.error("[saida]", e instanceof Error ? e.message : e);
    return false;
  }
}
