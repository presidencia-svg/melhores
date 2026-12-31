import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdmin } from "@/lib/admin/auth";
import { getCurrentTenant } from "@/lib/tenant/resolver";
import { gravarConfig } from "@/lib/convite/config";
import { enviarConvite, lerModelo } from "@/lib/convite/meta";
import { limparNome } from "@/lib/convite/regras";
import { garantirWebhook } from "@/lib/convite/webhook";

export const maxDuration = 60;

const Body = z.object({ telefone: z.string().max(30), nome: z.string().max(60).optional() });

export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  const fone = parsed.success ? parsed.data.telefone.replace(/\D/g, "").replace(/^55(?=\d{11}$)/, "") : "";
  if (!parsed.success || !/^[1-9]\d9\d{8}$/.test(fone)) {
    return NextResponse.json({ error: "Informe o celular com DDD, ex.: 79 99999-9999" }, { status: 400 });
  }
  const m = await lerModelo();
  if ("erro" in m) return NextResponse.json({ error: m.erro }, { status: 502 });
  const falha = await garantirWebhook();
  if (falha) {
    return NextResponse.json({ error: `Teste não enviado: a Meta não está avisando este site quando alguém sai da lista (${falha})` }, { status: 502 });
  }
  const r = await enviarConvite(fone, limparNome((parsed.data.nome ?? "").trim().split(/\s+/)[0] ?? ""), m.modelo);
  if (!r.ok) return NextResponse.json({ error: `A Meta recusou (${r.codigo ?? "sem código"}): ${r.detalhe}` }, { status: 502 });
  await gravarConfig((await getCurrentTenant()).id, { auto_convite_teste_msg: r.mensagemId });
  return NextResponse.json({ ok: true });
}
