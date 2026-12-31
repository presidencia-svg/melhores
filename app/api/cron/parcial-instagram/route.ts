import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getTenantPorSlug } from "@/lib/tenant/resolver";
import { montarBranding } from "@/lib/tenant/branding";
import { getEdicaoStatus } from "@/lib/edicao-status";
import { getLogoTenantDataUrl } from "@/lib/marketing/og-helpers";
import { postarCarrossel } from "@/lib/instagram/post";
import { renderizarSlide } from "@/lib/instagram/parcial-imagem";
import {
  CHAVE_LIGADO,
  MIN_DISPUTAS,
  PREFIXO_DIA,
  TENANT_INSTAGRAM,
  buscarDisputas,
  diaLocal,
  montarLegenda,
} from "@/lib/instagram/parcial-dados";

export const maxDuration = 300;

function autorizado(req: Request): boolean {
  const expected = process.env.CRON_SECRET;
  if (!expected) return false;
  return req.headers.get("authorization") === `Bearer ${expected}`;
}

export async function GET(req: Request) {
  if (!autorizado(req)) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  const supabase = createSupabaseAdminClient();
  const tenant = await getTenantPorSlug(TENANT_INSTAGRAM);
  if (!tenant) {
    return NextResponse.json({ error: "tenant não encontrado" }, { status: 500 });
  }

  const { data: cfg } = await supabase
    .from("app_config")
    .select("valor")
    .eq("tenant_id", tenant.id)
    .eq("chave", CHAVE_LIGADO)
    .maybeSingle();
  if (cfg?.valor !== "on") {
    return NextResponse.json({ ok: true, skip: "desligado" });
  }

  const status = await getEdicaoStatus(tenant.id);
  if (status.status !== "aberta") {
    return NextResponse.json({ ok: true, skip: status.status });
  }

  const agora = new Date();
  const disputas = await buscarDisputas(supabase, status.edicao.id);
  if (disputas.length < MIN_DISPUTAS) {
    return NextResponse.json({
      ok: true,
      skip: "poucos_votos",
      disputas: disputas.length,
    });
  }

  // Reserva o dia antes de postar. A chave e' unica (tenant_id, chave), entao
  // uma segunda chamada no mesmo dia para aqui. Se der erro a reserva fica:
  // o post pode ter saido mesmo com erro, e repetir seria pior.
  const dia = diaLocal(agora);
  const chave = `${PREFIXO_DIA}${dia}`;
  const { error: reserva } = await supabase.from("app_config").insert({
    tenant_id: tenant.id,
    chave,
    valor: "postando",
    atualizado_em: agora.toISOString(),
  });
  if (reserva) {
    if (reserva.code === "23505") {
      return NextResponse.json({ ok: true, skip: "ja_postado_hoje" });
    }
    return NextResponse.json({ error: reserva.message }, { status: 500 });
  }

  const registrar = (valor: string) =>
    supabase
      .from("app_config")
      .update({ valor, atualizado_em: new Date().toISOString() })
      .eq("tenant_id", tenant.id)
      .eq("chave", chave);

  try {
    const branding = montarBranding(tenant, status.edicao);
    const logo = await getLogoTenantDataUrl(branding.logoUrl, "white");
    const bucket = supabase.storage.from("instagram-posts");
    const urls: string[] = [];
    for (let i = 0; i <= disputas.length; i++) {
      const jpg = await renderizarSlide(i, disputas, branding, logo, agora);
      const path = `parciais/${dia}/${String(i).padStart(2, "0")}.jpg`;
      const { error } = await bucket.upload(path, jpg, {
        contentType: "image/jpeg",
        upsert: true,
      });
      if (error) throw new Error(`upload ${i}: ${error.message}`);
      urls.push(bucket.getPublicUrl(path).data.publicUrl);
    }

    const post = await postarCarrossel(
      urls,
      montarLegenda(disputas, branding, agora)
    );
    await registrar(post.permalink ?? `ok:${post.postId}`);
    return NextResponse.json({ ok: true, ...post, disputas: disputas.length });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[parcial-instagram]", msg);
    await registrar(`erro: ${msg.slice(0, 300)}`);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
