import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin/auth";
import { criarModelosFaltantes, situacaoModelos } from "@/lib/meta-whatsapp/modelos";
import { getCurrentTenant } from "@/lib/tenant/resolver";

export const maxDuration = 60;

// A conta da Meta configurada no servidor e a da CDL Aracaju.
async function bloqueio() {
  if (!(await isAdmin())) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if ((await getCurrentTenant()).slug !== "aracaju")
    return NextResponse.json({ error: "Disponível só para a CDL Aracaju" }, { status: 403 });
  return null;
}

export async function GET() {
  const b = await bloqueio();
  if (b) return b;
  const r = await situacaoModelos();
  return "erro" in r ? NextResponse.json({ error: r.erro }, { status: 502 }) : NextResponse.json(r);
}

export async function POST() {
  const b = await bloqueio();
  if (b) return b;
  const r = await criarModelosFaltantes();
  return "erro" in r ? NextResponse.json({ error: r.erro }, { status: 502 }) : NextResponse.json(r);
}
