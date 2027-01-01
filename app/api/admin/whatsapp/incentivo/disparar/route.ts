import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdmin } from "@/lib/admin/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { enviarMensagemTexto, verificarStatus } from "@/lib/zapi/client";
import { enviarSmsZenvia, zenviaConfigurada } from "@/lib/sms/zenvia";
import { enviarTemplate, metaConfigurada } from "@/lib/meta-whatsapp/client";
import { modeloIndisponivel } from "@/lib/meta-whatsapp/modelos";
import { getCurrentTenant } from "@/lib/tenant/resolver";
import { MOTIVO_SAIU, podeReceber, semQuemSaiu } from "@/lib/convite/saida";
import { debitarCredito, creditarCredito, PRECOS } from "@/lib/creditos";
import {
  Elegivel,
  calcularDias,
  diferencaParaTemplate,
  formatDias,
  formatVotosMil,
  montarMensagem,
  montarSms,
  primeiroNomeDe,
} from "@/lib/incentivo/messages";

const META_TEMPLATE_INCENTIVO =
  process.env.META_TEMPLATE_INCENTIVO ?? "incentivo_voto_2025";
const META_TEMPLATE_INCENTIVO_EMPATE =
  process.env.META_TEMPLATE_INCENTIVO_EMPATE ?? "incentivo_empate_2025";
const META_TEMPLATE_LANG = process.env.META_TEMPLATE_LANG ?? "pt_BR";

// Pacing 2-5s significa ~50 envios em ~5min (limite do Vercel Pro).
export const maxDuration = 300;
const LOTE_MAX = 50;

const Body = z.object({
  threshold: z.number().int().min(0).max(100).default(5),
  cooldown: z.number().int().min(0).max(1440).default(30),
  votante_ids: z.array(z.string().uuid()).optional(),
});

export async function POST(req: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  const json = await req.json().catch(() => ({}));
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
  }

  const tenant = await getCurrentTenant();
  const supabase = createSupabaseAdminClient();

  // Edicao ativa do tenant primeiro — necessaria pra escopar RPC e queries.
  const { data: edicao } = await supabase
    .from("edicao")
    .select("id, inicio_votacao, nome")
    .eq("tenant_id", tenant.id)
    .eq("ativa", true)
    .order("ano", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!edicao) {
    return NextResponse.json(
      { error: "Sem edição ativa pra esse tenant." },
      { status: 400 }
    );
  }

  const [
    { data: elegiveis, error },
    { count: totalVotos },
  ] = await Promise.all([
    supabase.rpc("incentivo_elegives", {
      p_edicao_id: edicao.id,
      p_threshold: parsed.data.threshold,
      p_min_minutos_apos_voto: parsed.data.cooldown,
    }),
    supabase
      .from("votos")
      .select("*", { head: true, count: "exact" })
      .eq("edicao_id", edicao.id),
  ]);
  if (error) {
    return NextResponse.json(
      { error: `Falha ao buscar elegíveis: ${error.message}` },
      { status: 500 }
    );
  }

  const votosFmt = formatVotosMil(totalVotos ?? 0);
  const diasFmt = formatDias(calcularDias(edicao?.inicio_votacao));
  const tenantCtx = {
    nomeCampanha: edicao?.nome ?? `Melhores do Ano ${tenant.nome}`,
    dominio: tenant.dominio ?? "votar.cdlaju.com.br",
  };

  const lista = await semQuemSaiu(tenant.id, (elegiveis ?? []) as Elegivel[]);
  const filtroIds = parsed.data.votante_ids;
  const alvos = filtroIds
    ? lista.filter((e) => filtroIds.includes(e.votante_id))
    : lista;

  // Dedup por votante: 1 mensagem por pessoa, escolhendo a subcategoria com
  // menor diferença (mais acirrada) — mais relevante.
  const porVotante = new Map<string, Elegivel>();
  for (const e of alvos) {
    const atual = porVotante.get(e.votante_id);
    if (!atual || e.diferenca < atual.diferenca) {
      porVotante.set(e.votante_id, e);
    }
  }
  const todosAlvos = Array.from(porVotante.values());
  // limita por lote para caber no maxDuration (pacing 4-12s)
  const finalAlvos = todosAlvos.slice(0, LOTE_MAX);
  const restantes = Math.max(0, todosAlvos.length - finalAlvos.length);

  // Decide canal: Meta WhatsApp Cloud API > Z-API > SMS Zenvia.
  // Meta exige template aprovado; Z-API permite mensagem livre; SMS é fallback curto.
  const usarMeta = metaConfigurada();
  let usarZapi = false;
  let usarSms = false;
  if (!usarMeta) {
    const status = await verificarStatus();
    usarZapi = status.conectado;
    if (!usarZapi) {
      usarSms = zenviaConfigurada();
    }
  }
  if (!usarMeta && !usarZapi && !usarSms) {
    return NextResponse.json(
      {
        error:
          "Nenhum canal disponível. Configure META_WHATSAPP_TOKEN/META_WHATSAPP_PHONE_IDS, reconecte a Z-API ou configure Zenvia.",
      },
      { status: 503 }
    );
  }
  const canal = usarMeta ? "meta" : usarZapi ? "zapi" : "sms";
  if (canal === "meta") {
    const motivo = await modeloIndisponivel([
      ...new Set(finalAlvos.map((e) => (e.diferenca === 0 ? META_TEMPLATE_INCENTIVO_EMPATE : META_TEMPLATE_INCENTIVO))),
    ]);
    if (motivo) return NextResponse.json({ error: motivo }, { status: 409 });
  }

  let enviados = 0;
  const falhas: { votante_id: string; nome: string; motivo: string }[] = [];

  for (const e of finalAlvos) {
    if (!(await podeReceber(tenant.id, e.whatsapp))) {
      falhas.push({ votante_id: e.votante_id, nome: e.votante_nome, motivo: MOTIVO_SAIU });
      continue;
    }
    // Debita R$ 0,80 da wallet do tenant antes de enviar. Atomico.
    const debito = await debitarCredito({
      tenantId: tenant.id,
      motivo: "marketing",
      descricao: `Incentivo: ${e.votante_nome}`,
      votanteId: e.votante_id,
      edicaoId: edicao.id,
    });
    if (!debito.ok) {
      falhas.push({
        votante_id: e.votante_id,
        nome: e.votante_nome,
        motivo: `saldo insuficiente (${debito.motivo})`,
      });
      continue;
    }

    let r;
    if (canal === "meta") {
      // Empate usa template proprio (6 vars, sem "diferenca"). Caso normal
      // continua no template padrao (7 vars).
      if (e.diferenca === 0) {
        r = await enviarTemplate(
          e.whatsapp,
          META_TEMPLATE_INCENTIVO_EMPATE,
          META_TEMPLATE_LANG,
          [
            primeiroNomeDe(e.votante_nome),
            e.candidato_perdendo_nome,
            e.subcategoria_nome,
            e.candidato_lider_nome,
            votosFmt,
            diasFmt,
          ]
        );
      } else {
        r = await enviarTemplate(e.whatsapp, META_TEMPLATE_INCENTIVO, META_TEMPLATE_LANG, [
          primeiroNomeDe(e.votante_nome),
          e.candidato_perdendo_nome,
          e.subcategoria_nome,
          e.candidato_lider_nome,
          diferencaParaTemplate(e.diferenca),
          votosFmt,
          diasFmt,
        ]);
      }
    } else if (canal === "zapi") {
      r = await enviarMensagemTexto(e.whatsapp, montarMensagem(e, votosFmt, diasFmt, tenantCtx));
    } else {
      r = await enviarSmsZenvia(e.whatsapp, montarSms(e, votosFmt, diasFmt, tenantCtx));
    }
    if (r.ok) {
      enviados += 1;
      const agora = new Date().toISOString();
      await Promise.all([
        supabase
          .from("votantes")
          .update({ incentivo_enviado_em: agora })
          .eq("id", e.votante_id),
        supabase.from("incentivo_envios_log").insert({
          votante_id: e.votante_id,
          subcategoria_id: e.subcategoria_id,
          motivo: "manual",
          canal,
        }),
      ]);
    } else {
      // Envio falhou apos cobrar — estorna pra wallet do tenant
      try {
        await creditarCredito({
          tenantId: tenant.id,
          valorCentavos: PRECOS.marketing,
          motivo: "estorno",
          descricao: `Estorno incentivo (envio falhou): ${e.votante_nome}`,
        });
      } catch (err) {
        console.error("[incentivo] estorno falhou:", err);
      }
      falhas.push({
        votante_id: e.votante_id,
        nome: e.votante_nome,
        motivo: r.detalhe ?? "erro",
      });
    }
    // pacing aleatório entre 2-5s para evitar padrão de envio automatizado
    const delayMs = 2000 + Math.floor(Math.random() * 3001);
    await new Promise((res) => setTimeout(res, delayMs));
  }

  return NextResponse.json({
    ok: true,
    total_alvo: finalAlvos.length,
    enviados,
    falhas: falhas.length,
    detalhes_falhas: falhas,
    restantes,
    lote_max: LOTE_MAX,
    canal,
  });
}
