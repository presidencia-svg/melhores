import { NextResponse } from "next/server";
import {
  clearPreRetorno,
  getPreRetorno,
  getVotanteSessao,
  setVotanteSessao,
} from "@/lib/sessao";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

// Saida pra quem foi dispensado da selfie mas nao consegue receber o codigo.
// - Tinha numero confirmado na edicao anterior e trocou: refaz o cadastro
//   inteiro (selfie + confirmacao do novo celular, obrigatorias).
// - Nunca teve numero confirmado: segue como votante novo, com selfie.
// So vale antes de confirmar o numero e sem nenhum voto — nunca abre a sessao
// de quem ja esta votando nesta edicao.
export async function POST() {
  const sessao = await getVotanteSessao();
  const votanteId = sessao?.id ?? (await getPreRetorno());
  if (!votanteId) {
    return NextResponse.json({ error: "Sessão expirada" }, { status: 401 });
  }

  const supabase = createSupabaseAdminClient();
  const { count, error: votosErr } = await supabase
    .from("votos")
    .select("*", { head: true, count: "exact" })
    .eq("votante_id", votanteId);
  if (votosErr || (count ?? 0) > 0) {
    return NextResponse.json({ error: "Não disponível." }, { status: 403 });
  }

  const { data } = await supabase
    .from("votantes")
    .update({ selfie_dispensada_em: null, whatsapp: null, exige_whatsapp: !sessao })
    .eq("id", votanteId)
    .eq("whatsapp_validado", false)
    .is("selfie_url", null)
    .not("selfie_dispensada_em", "is", null)
    .select("id")
    .maybeSingle();
  if (!data) {
    return NextResponse.json({ error: "Não disponível." }, { status: 403 });
  }

  await setVotanteSessao(votanteId);
  await clearPreRetorno();
  return NextResponse.json({ ok: true });
}
