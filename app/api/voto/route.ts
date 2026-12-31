import { NextResponse } from "next/server";
import { z } from "zod";
import { getVotanteSessao } from "@/lib/sessao";
import { pendenciaParaVotar } from "@/lib/votante/dispensa-selfie";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getClientIp } from "@/lib/utils";

const Body = z.object({
  subcategoriaId: z.string().uuid(),
  candidatoId: z.string().uuid(),
});

export async function POST(req: Request) {
  const sessao = await getVotanteSessao();
  if (!sessao) {
    return NextResponse.json({ error: "Sessão expirada" }, { status: 401 });
  }
  const pendencia = await pendenciaParaVotar(sessao);
  if (pendencia) {
    return NextResponse.json(
      {
        error:
          pendencia === "/votar/selfie"
            ? "Selfie obrigatória antes de votar"
            : "Confirme seu WhatsApp antes de votar",
      },
      { status: 403 }
    );
  }

  const json = await req.json().catch(() => ({}));
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Requisição inválida" }, { status: 400 });
  }

  const { subcategoriaId, candidatoId } = parsed.data;
  const supabase = createSupabaseAdminClient();
  const ip = getClientIp(req.headers);

  // Rate limit: 30 votos por sessão em 1 minuto (proteção contra flood)
  const umMinuto = new Date(Date.now() - 60_000).toISOString();
  const { count: tentativas } = await supabase
    .from("rate_limit_ip")
    .select("*", { head: true, count: "exact" })
    .eq("ip", ip)
    .eq("acao", `voto:${sessao.id}`)
    .gte("criado_em", umMinuto);

  if ((tentativas ?? 0) >= 30) {
    return NextResponse.json(
      { error: "Muitas requisições. Aguarde 1 minuto." },
      { status: 429 }
    );
  }
  await supabase.from("rate_limit_ip").insert({ ip, acao: `voto:${sessao.id}` });

  // Valida candidato pertence à subcategoria e está aprovado.
  // edicao_id do candidato (denorm — schema 035) e' usado pra scope no voto.
  const { data: cand } = await supabase
    .from("candidatos")
    .select("id, subcategoria_id, status, edicao_id")
    .eq("id", candidatoId)
    .maybeSingle();

  // Aceita 'aprovado' OU 'pendente'. Pendente acontece no fluxo de
  // sugestao quando o modo "aprovacao" esta ativo: votante sugere +
  // vota, o voto fica registrado mas as views de resultado (v_resultados,
  // v_votos_por_dia, etc) filtram por candidato aprovado — entao o voto
  // so' passa a contar quando admin aprovar o candidato em /admin/sugestoes.
  // Se admin REJEITAR (delete), o CASCADE leva o voto junto.
  if (!cand || cand.subcategoria_id !== subcategoriaId ||
      (cand.status !== "aprovado" && cand.status !== "pendente")) {
    return NextResponse.json({ error: "Candidato inválido" }, { status: 400 });
  }

  // Cross-tenant guard: candidato precisa ser da MESMA edicao que o votante.
  // Sem isso, votante de tenant A podia votar em candidato de tenant B
  // passando o UUID (UUIDs nao sao secretos — aparecem em URLs publicas).
  if (cand.edicao_id !== sessao.edicao_id) {
    return NextResponse.json({ error: "Candidato inválido" }, { status: 400 });
  }

  // INSERT puro, sem upsert — voto é definitivo. Se ja existe linha pra
  // (votante_id, subcategoria_id), o unique constraint do banco impede
  // duplicacao e o erro vira 409. Nao permite trocar voto ja registrado.
  const { error } = await supabase
    .from("votos")
    .insert({
      votante_id: sessao.id,
      subcategoria_id: subcategoriaId,
      candidato_id: candidatoId,
      edicao_id: cand.edicao_id,
      ip,
    });

  if (error) {
    // Postgres '23505' = unique_violation
    const isDuplicate =
      (error as { code?: string }).code === "23505" ||
      /duplicate key|unique constraint/i.test(error.message);
    if (isDuplicate) {
      return NextResponse.json(
        { error: "Você já votou nesta categoria. O voto não pode ser alterado." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: "Falha ao registrar voto" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
