import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdmin } from "@/lib/admin/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getCurrentTenant } from "@/lib/tenant/resolver";
import { montarBranding } from "@/lib/tenant/branding";
import { getEdicaoStatus } from "@/lib/edicao-status";
import {
  CHAVE_LIGADO,
  DISPUTAS_EXEMPLO,
  MIN_DISPUTAS,
  PREFIXO_DIA,
  TENANT_INSTAGRAM,
  buscarDisputas,
  montarLegenda,
} from "@/lib/instagram/parcial-dados";

const Body = z.object({ ligado: z.boolean() });

// Estado da parcial automatica + o que sairia agora. Nao publica nada.
export async function GET() {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }
  const tenant = await getCurrentTenant();
  if (tenant.slug !== TENANT_INSTAGRAM) {
    return NextResponse.json({ disponivel: false });
  }
  const supabase = createSupabaseAdminClient();
  const status = await getEdicaoStatus(tenant.id);
  const edicao = status.status === "sem_edicao" ? null : status.edicao;

  const [cfg, dias, reais] = await Promise.all([
    supabase
      .from("app_config")
      .select("valor")
      .eq("tenant_id", tenant.id)
      .eq("chave", CHAVE_LIGADO)
      .maybeSingle(),
    supabase
      .from("app_config")
      .select("chave, valor")
      .eq("tenant_id", tenant.id)
      .like("chave", `${PREFIXO_DIA}%`)
      .order("chave", { ascending: false })
      .limit(5),
    edicao ? buscarDisputas(supabase, edicao.id) : Promise.resolve([]),
  ]);

  const exemplo = reais.length < MIN_DISPUTAS;
  const disputas = exemplo ? DISPUTAS_EXEMPLO : reais;
  return NextResponse.json({
    disponivel: true,
    ligado: cfg.data?.valor === "on",
    exemplo,
    slides: disputas.length + 1,
    legenda: montarLegenda(disputas, montarBranding(tenant, edicao), new Date()),
    historico: (dias.data ?? []).map((d) => ({
      dia: d.chave.slice(PREFIXO_DIA.length),
      valor: d.valor,
    })),
  });
}

export async function POST(req: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
  }
  const tenant = await getCurrentTenant();
  if (tenant.slug !== TENANT_INSTAGRAM) {
    return NextResponse.json({ error: "Não disponível" }, { status: 403 });
  }
  const { error } = await createSupabaseAdminClient()
    .from("app_config")
    .upsert(
      {
        tenant_id: tenant.id,
        chave: CHAVE_LIGADO,
        valor: parsed.data.ligado ? "on" : "off",
        atualizado_em: new Date().toISOString(),
      },
      { onConflict: "tenant_id,chave" }
    );
  if (error) {
    return NextResponse.json({ error: "Falha ao salvar" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
