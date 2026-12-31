import { NextResponse } from "next/server";
import { getEdicaoStatus } from "@/lib/edicao-status";

export const dynamic = "force-dynamic";

// Publico: diz so' se a votacao do site esta aberta. O Cupom Pro consulta antes
// de cada lote de convites por WhatsApp. NAO devolve a data de encerramento —
// ela nao e' divulgada.
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    const s = await getEdicaoStatus();
    return NextResponse.json(
      { status: s.status, ano: s.status === "sem_edicao" ? null : s.edicao.ano },
      { headers }
    );
  } catch {
    return NextResponse.json({ status: "erro", ano: null }, { status: 503, headers });
  }
}
