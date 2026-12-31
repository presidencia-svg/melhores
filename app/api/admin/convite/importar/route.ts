import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getCurrentTenant } from "@/lib/tenant/resolver";
import { lerArquivo } from "@/lib/convite/regras";

export const maxDuration = 60;
const LOTE = 1000;

export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const tenant = await getCurrentTenant();
  const lido = lerArquivo(await req.text());
  if (!lido.ok) return NextResponse.json({ error: lido.erro }, { status: 400 });

  const db = createSupabaseAdminClient();
  let novos = 0;
  for (let i = 0; i < lido.contatos.length; i += LOTE) {
    // Quem ja esta na lista fica como esta: importar de novo nao reenvia. Quem
    // pediu para sair e barrado na reserva, mesmo que volte num arquivo.
    const { error, count } = await db.from("convite_contatos").upsert(
      lido.contatos.slice(i, i + LOTE).map((c) => ({ ...c, tenant_id: tenant.id })),
      { onConflict: "tenant_id,phone_key", ignoreDuplicates: true, count: "exact" }
    );
    if (error) {
      console.error("[convite] importação:", error.message);
      return NextResponse.json(
        { error: `Parou depois de ${novos} contatos. Pode enviar o mesmo arquivo de novo, não duplica.` }, { status: 500 }
      );
    }
    novos += count ?? 0;
  }
  return NextResponse.json({ ok: true, total: lido.contatos.length, novos, sem_nome: lido.semNome });
}
