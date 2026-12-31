import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdmin } from "@/lib/admin/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getCurrentTenant } from "@/lib/tenant/resolver";
import { CAP_DIA_MAX, descadastroTestado, gravarConfig, lerConfig } from "@/lib/convite/config";
import { lerModelo } from "@/lib/convite/meta";

const Body = z.object({
  ligado: z.boolean().optional(),
  cap_dia: z.number().int().min(0).max(CAP_DIA_MAX).optional(),
}).refine((b) => b.ligado !== undefined || b.cap_dia !== undefined);

async function contagens(tenantId: string) {
  const db = createSupabaseAdminClient();
  const q = () => db.from("convite_contatos").select("*", { head: true, count: "exact" }).eq("tenant_id", tenantId);
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Maceio" }).format(new Date());
  const [total, fila, enviados, entregues, lidos, falhas, sairam, hojeN] = await Promise.all([
    q(),
    q().eq("status", "na_fila").is("saiu_em", null),
    q().in("status", ["enviado", "entregue", "lido"]),
    q().in("status", ["entregue", "lido"]),
    q().eq("status", "lido"),
    q().eq("status", "falhou"),
    q().not("saiu_em", "is", null),
    q().gte("reservado_em", `${hoje}T00:00:00-03:00`),
  ]);
  const n = (r: { count: number | null }) => r.count ?? 0;
  return {
    total: n(total), fila: n(fila), enviados: n(enviados), entregues: n(entregues),
    lidos: n(lidos), falhas: n(falhas), sairam: n(sairam), hoje: n(hojeN),
  };
}

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const tenant = await getCurrentTenant();
  const [cfg, numeros, testado, modelo] = await Promise.all([
    lerConfig(tenant.id), contagens(tenant.id), descadastroTestado(tenant.id), lerModelo(),
  ]);
  return NextResponse.json({
    ligado: cfg.ligado, cap_dia: cfg.capDia, pausa: cfg.pausa, numeros, testado,
    modelo: "modelo" in modelo ? modelo.modelo : null,
    modelo_erro: "erro" in modelo ? modelo.erro : null,
  });
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
  const tenant = await getCurrentTenant();
  const { ligado, cap_dia } = parsed.data;

  if (ligado) {
    const nao = (error: string) => NextResponse.json({ error }, { status: 409 });
    if (tenant.slug !== "aracaju") return nao("O convite só existe para Aracaju.");
    if ((await contagens(tenant.id)).fila === 0) return nao("A lista está vazia. Importe os contatos primeiro.");
    if (!(await descadastroTestado(tenant.id))) {
      return nao("Antes de ligar, envie um teste e toque em “Sair da lista” no celular.");
    }
    const m = await lerModelo();
    if ("erro" in m) return nao(`Não foi possível ler o modelo na Meta: ${m.erro}`);
    if (m.modelo.problema) return nao(`Não dá para ligar: ${m.modelo.problema}.`);
  }
  await gravarConfig(tenant.id, {
    ...(cap_dia !== undefined ? { auto_convite_cap_dia: String(cap_dia) } : {}),
    ...(ligado === true
      ? { auto_convite: "on", auto_convite_pausa: "", auto_convite_ligado_em: new Date().toISOString() }
      : {}),
    ...(ligado === false ? { auto_convite: "off" } : {}),
  });
  return NextResponse.json({ ok: true });
}
