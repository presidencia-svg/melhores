import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getCurrentTenant } from "@/lib/tenant/resolver";
import { montarBranding } from "@/lib/tenant/branding";
import { getEdicaoStatus } from "@/lib/edicao-status";
import { getLogoTenantDataUrl } from "@/lib/marketing/og-helpers";
import { renderizarSlide } from "@/lib/instagram/parcial-imagem";
import {
  DISPUTAS_EXEMPLO,
  MIN_DISPUTAS,
  TENANT_INSTAGRAM,
  buscarDisputas,
} from "@/lib/instagram/parcial-dados";

export const maxDuration = 60;

// Previa de uma imagem da parcial (?i=0 e' a capa). So admin, nao publica.
export async function GET(req: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }
  const tenant = await getCurrentTenant();
  if (tenant.slug !== TENANT_INSTAGRAM) {
    return NextResponse.json({ error: "Não disponível" }, { status: 403 });
  }
  const status = await getEdicaoStatus(tenant.id);
  const edicao = status.status === "sem_edicao" ? null : status.edicao;
  const reais = edicao
    ? await buscarDisputas(createSupabaseAdminClient(), edicao.id)
    : [];
  const disputas = reais.length < MIN_DISPUTAS ? DISPUTAS_EXEMPLO : reais;

  const i = Number(new URL(req.url).searchParams.get("i") ?? "0");
  if (!Number.isInteger(i) || i < 0 || i > disputas.length) {
    return NextResponse.json({ error: "Imagem não existe" }, { status: 404 });
  }
  const branding = montarBranding(tenant, edicao);
  const logo = await getLogoTenantDataUrl(branding.logoUrl, "white");
  const jpg = await renderizarSlide(i, disputas, branding, logo, new Date());
  return new Response(new Uint8Array(jpg), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store" },
  });
}
