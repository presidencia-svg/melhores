import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getTenantPorSlug } from "@/lib/tenant/resolver";
import { getEdicaoStatus } from "@/lib/edicao-status";
import { lerConfig, pausar } from "@/lib/convite/config";
import { enviarConvite, lerModelo, qualidadeNumero } from "@/lib/convite/meta";
import { CODIGO_PESSOA_SAIU, erroPausaTudo, motivoFreio } from "@/lib/convite/regras";

export const maxDuration = 300;

const HORA_INICIO = 9;
const HORA_FIM = 20;
const LOTE_MAX = 50;
// Espalha o limite do dia em ~40 rodadas de 10min (~7h), para dar tempo de
// perceber um problema antes de ter enviado tudo.
const RODADAS_DIA = 40;
const DURACAO_MAX_MS = 240_000;

function horaAracaju(): number {
  return parseInt(
    new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Maceio", hour: "2-digit", hour12: false }).format(new Date()), 10
  );
}

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }
  const nada = (motivo: string) => NextResponse.json({ enviados: 0, motivo });

  const inicio = Date.now();
  const tenant = await getTenantPorSlug("aracaju");
  if (!tenant) return nada("tenant não encontrado");
  const cfg = await lerConfig(tenant.id);
  if (!cfg.ligado) return nada("desligado");
  const hora = horaAracaju();
  if (hora < HORA_INICIO || hora >= HORA_FIM) return nada("fora do horário");
  const edicao = await getEdicaoStatus(tenant.id);
  if (edicao.status !== "aberta") return nada("votação não está aberta");

  const db = createSupabaseAdminClient();

  // Freio: olha os ultimos 3 dias, sem contar o que veio antes de religar.
  const tresDias = new Date(Date.now() - 3 * 86_400_000).toISOString();
  const desde = cfg.ligadoEm && cfg.ligadoEm > tresDias ? cfg.ligadoEm : tresDias;
  const contar = () =>
    db.from("convite_contatos").select("*", { head: true, count: "exact" })
      .eq("tenant_id", tenant.id).gte("reservado_em", desde);
  const [env, sai, fal] = await Promise.all([
    contar().in("status", ["enviado", "entregue", "lido"]),
    contar().not("saiu_em", "is", null),
    contar().eq("status", "falhou"),
  ]);
  if (env.error || sai.error || fal.error) return nada("não foi possível conferir o freio");
  const freio = motivoFreio(env.count ?? 0, sai.count ?? 0, fal.count ?? 0);
  if (freio) { await pausar(tenant.id, freio); return nada(freio); }

  const [lido, qualidade] = await Promise.all([lerModelo(), qualidadeNumero()]);
  if ("erro" in lido || qualidade === null) return nada("Meta não respondeu; tenta na próxima rodada");
  const problema = lido.modelo.problema ??
    (qualidade === "RED" || qualidade === "YELLOW" ? `qualidade do número caiu na Meta (${qualidade})` : null);
  if (problema) { await pausar(tenant.id, problema); return nada(problema); }

  // Reserva uma pessoa por vez: se parar no meio, ninguem fica preso na fila.
  const lote = Math.min(LOTE_MAX, Math.ceil(cfg.capDia / RODADAS_DIA));
  let enviados = 0;
  let falhas = 0;
  for (let i = 0; i < lote && Date.now() - inicio < DURACAO_MAX_MS; i++) {
    if (i > 0) {
      await new Promise((r) => setTimeout(r, 2000 + Math.random() * 3000));
      if (!(await lerConfig(tenant.id)).ligado) break;
    }
    const { data, error } = await db.rpc("convite_reservar", {
      p_tenant: tenant.id, p_edicao: edicao.edicao.id, p_cap: cfg.capDia, p_lote: 1,
    });
    if (error) { console.error("[convite] reserva:", error.message); break; }
    const c = (data as { id: string; telefone: string; primeiro_nome: string }[] | null)?.[0];
    if (!c) break;

    const r = await enviarConvite(c.telefone, c.primeiro_nome, lido.modelo);
    const agora = new Date().toISOString();
    if (r.ok) {
      enviados++;
      const { error: e } = await db.from("convite_contatos")
        .update({ status: "enviado", mensagem_id: r.mensagemId, enviado_em: agora, status_em: agora }).eq("id", c.id);
      if (e) { console.error("[convite] registro:", e.message); break; }
      continue;
    }
    falhas++;
    await db.from("convite_contatos")
      .update({ status: "falhou", erro: `${r.codigo ?? "-"}: ${r.detalhe}`.slice(0, 300), status_em: agora }).eq("id", c.id);
    if (r.codigo === CODIGO_PESSOA_SAIU) {
      await db.rpc("convite_descadastrar", { p_tenant: tenant.id, p_telefone: c.telefone, p_origem: "meta" });
    } else if (erroPausaTudo(r.codigo)) {
      await pausar(tenant.id, `a Meta recusou o envio (${r.codigo}): ${r.detalhe}`.slice(0, 300));
      break;
    }
  }
  return NextResponse.json({ enviados, falhas });
}
