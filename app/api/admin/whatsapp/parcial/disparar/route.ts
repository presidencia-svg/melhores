import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdmin } from "@/lib/admin/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { enviarMensagemTexto, verificarStatus } from "@/lib/zapi/client";
import { enviarSmsZenvia, zenviaConfigurada } from "@/lib/sms/zenvia";
import { enviarTemplate, metaConfigurada } from "@/lib/meta-whatsapp/client";
import { modeloIndisponivel } from "@/lib/meta-whatsapp/modelos";
import { getCurrentTenant } from "@/lib/tenant/resolver";
import { MOTIVO_SAIU, podeReceber } from "@/lib/convite/saida";
import { debitarCredito, creditarCredito, PRECOS } from "@/lib/creditos";

const META_TEMPLATE_PARCIAL =
  process.env.META_TEMPLATE_PARCIAL ?? "parcial_voto_2025";
const META_TEMPLATE_LANG = process.env.META_TEMPLATE_LANG ?? "pt_BR";

type TenantCtx = {
  nomeCampanha: string;
  dominio: string;
};

// Pacing 2-5s significa ~50 envios em ~5min.
export const maxDuration = 300;
const LOTE_MAX = 50;

const Body = z.object({
  votante_ids: z.array(z.string().uuid()).min(1).max(LOTE_MAX),
});

type LinhaRpc = {
  subcategoria_id: string;
  subcategoria_nome: string;
  categoria_nome: string;
  pos: number;
  candidato_nome: string;
  votos: number;
  pct: number;
  total_subcat: number;
  diff_top12: number;
};

function montarMensagem(
  votanteNome: string,
  linhas: LinhaRpc[],
  ctx: TenantCtx
): string | null {
  if (linhas.length === 0) return null;

  // agrupa por subcategoria
  const porSub = new Map<string, LinhaRpc[]>();
  for (const l of linhas) {
    const key = l.subcategoria_id;
    if (!porSub.has(key)) porSub.set(key, []);
    porSub.get(key)!.push(l);
  }

  // ordena cada grupo por pos e mantém ordem das subs do RPC
  const ordemSubs: string[] = [];
  for (const l of linhas) {
    if (!ordemSubs.includes(l.subcategoria_id)) ordemSubs.push(l.subcategoria_id);
  }

  const primeiroNome = (votanteNome.split(" ")[0] ?? "").trim() || "amigo(a)";

  const blocos: string[] = [];
  for (const subId of ordemSubs) {
    const grupo = (porSub.get(subId) ?? []).slice().sort((a, b) => a.pos - b.pos);
    if (grupo.length === 0) continue;
    const sub = grupo[0]!;
    const linhasTexto = grupo
      .map((c) => `${c.pos}º ${c.candidato_nome} — ${c.pct}%`)
      .join("\n");
    blocos.push(`📍 Melhor ${sub.subcategoria_nome}\n${linhasTexto}`);
  }

  if (blocos.length === 0) return null;

  return [
    `🏆 Parcial dos ${ctx.nomeCampanha}`,
    "",
    `Olá, ${primeiroNome}! Veja como estão as ${blocos.length === 1 ? "categoria" : "categorias"} mais acirradas em que você votou:`,
    "",
    blocos.join("\n\n"),
    "",
    `Compartilhe e ajude quem você votou:`,
    `🌐 ${ctx.dominio}`,
  ].join("\n");
}

// Versão SMS curta (~155 chars): pega só a subcategoria mais acirrada com top 1 e top 2.
function montarSms(
  votanteNome: string,
  linhas: LinhaRpc[],
  ctx: TenantCtx
): string | null {
  if (linhas.length === 0) return null;
  const primeiroNome = (votanteNome.split(" ")[0] ?? "").trim() || "amigo";
  const primeiraSub = linhas[0]!;
  const top = linhas
    .filter((l) => l.subcategoria_id === primeiraSub.subcategoria_id)
    .sort((a, b) => a.pos - b.pos)
    .slice(0, 2);
  if (top.length === 0) return null;
  const trecho = top.map((c) => `${c.pos}o ${c.candidato_nome} ${c.pct}%`).join(" x ");
  return `Ola ${primeiroNome}! ${primeiraSub.subcategoria_nome}: ${trecho}. Compartilhe: ${ctx.dominio}`;
}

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

  // Busca dados dos votantes alvo + edicao do tenant (pra ctx das mensagens)
  const [{ data: votantes, error: vErr }, { data: edicao }] = await Promise.all([
    supabase
      .from("votantes")
      .select("id, nome, whatsapp, whatsapp_validado, parcial_enviada_em")
      .in("id", parsed.data.votante_ids),
    supabase
      .from("edicao")
      .select("id, nome")
      .eq("tenant_id", tenant.id)
      .eq("ativa", true)
      .order("ano", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (vErr) {
    return NextResponse.json({ error: `Falha: ${vErr.message}` }, { status: 500 });
  }

  const elegiveis = (votantes ?? []).filter(
    (v) => v.whatsapp_validado && v.whatsapp && !v.parcial_enviada_em
  );

  const tenantCtx: TenantCtx = {
    nomeCampanha: edicao?.nome ?? `Melhores do Ano ${tenant.nome}`,
    dominio: tenant.dominio ?? "votar.cdlaju.com.br",
  };

  // Decide canal: Meta WhatsApp Cloud API > Z-API > SMS Zenvia.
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
    const motivo = await modeloIndisponivel([META_TEMPLATE_PARCIAL]);
    if (motivo) return NextResponse.json({ error: motivo }, { status: 409 });
  }

  let enviados = 0;
  const falhas: { votante_id: string; nome: string; motivo: string }[] = [];

  for (const v of elegiveis) {
    if (!(await podeReceber(tenant.id, v.whatsapp!))) {
      falhas.push({ votante_id: v.id, nome: v.nome, motivo: MOTIVO_SAIU });
      continue;
    }
    const { data: linhas, error: rpcErr } = await supabase.rpc(
      "parcial_subcats_votante",
      { p_votante_id: v.id }
    );
    if (rpcErr) {
      falhas.push({
        votante_id: v.id,
        nome: v.nome,
        motivo: `rpc: ${rpcErr.message}`,
      });
      continue;
    }

    const linhasTip = (linhas ?? []) as LinhaRpc[];
    if (linhasTip.length === 0) {
      falhas.push({ votante_id: v.id, nome: v.nome, motivo: "sem dados de parcial" });
      continue;
    }

    // Debita R$ 0,80 da wallet do tenant ANTES de enviar. Atomico via SQL.
    // Se saldo insuficiente, marca falha e pula (sem cobrar/enviar).
    const debito = await debitarCredito({
      tenantId: tenant.id,
      motivo: "marketing",
      descricao: `Parcial: ${v.nome}`,
      votanteId: v.id,
      edicaoId: edicao?.id,
    });
    if (!debito.ok) {
      falhas.push({
        votante_id: v.id,
        nome: v.nome,
        motivo: `saldo insuficiente (${debito.motivo})`,
      });
      continue;
    }

    let r;
    if (canal === "meta") {
      // Template Meta usa só a sub mais acirrada com top 2 (igual SMS)
      const primeiroNome = (v.nome.split(" ")[0] ?? "").trim() || "amigo(a)";
      const primeiraSub = linhasTip[0]!;
      const top = linhasTip
        .filter((l) => l.subcategoria_id === primeiraSub.subcategoria_id)
        .sort((a, b) => a.pos - b.pos)
        .slice(0, 2);
      if (top.length < 2) {
        falhas.push({ votante_id: v.id, nome: v.nome, motivo: "subcat com menos de 2 candidatos" });
        continue;
      }
      r = await enviarTemplate(v.whatsapp!, META_TEMPLATE_PARCIAL, META_TEMPLATE_LANG, [
        primeiroNome,
        primeiraSub.subcategoria_nome,
        top[0]!.candidato_nome,
        String(top[0]!.pct),
        top[1]!.candidato_nome,
        String(top[1]!.pct),
      ]);
    } else if (canal === "zapi") {
      const mensagem = montarMensagem(v.nome, linhasTip, tenantCtx);
      if (!mensagem) {
        falhas.push({ votante_id: v.id, nome: v.nome, motivo: "sem mensagem" });
        continue;
      }
      r = await enviarMensagemTexto(v.whatsapp!, mensagem);
    } else {
      const mensagem = montarSms(v.nome, linhasTip, tenantCtx);
      if (!mensagem) {
        falhas.push({ votante_id: v.id, nome: v.nome, motivo: "sem mensagem" });
        continue;
      }
      r = await enviarSmsZenvia(v.whatsapp!, mensagem);
    }
    if (r.ok) {
      enviados += 1;
      await supabase
        .from("votantes")
        .update({ parcial_enviada_em: new Date().toISOString() })
        .eq("id", v.id);
    } else {
      // Envio falhou apos cobrar — estorna pra wallet do tenant
      try {
        await creditarCredito({
          tenantId: tenant.id,
          valorCentavos: PRECOS.marketing,
          motivo: "estorno",
          descricao: `Estorno parcial (envio falhou): ${v.nome}`,
        });
      } catch (e) {
        console.error("[parcial] estorno falhou:", e);
      }
      falhas.push({
        votante_id: v.id,
        nome: v.nome,
        motivo: r.detalhe ?? "erro",
      });
    }

    // pacing aleatório 2-5s
    const delayMs = 2000 + Math.floor(Math.random() * 3001);
    await new Promise((res) => setTimeout(res, delayMs));
  }

  return NextResponse.json({
    ok: true,
    total_alvo: elegiveis.length,
    enviados,
    falhas: falhas.length,
    detalhes_falhas: falhas,
    canal,
  });
}
