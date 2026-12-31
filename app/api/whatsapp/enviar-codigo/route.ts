import { NextResponse } from "next/server";
import { z } from "zod";
import { getVotanteSessao } from "@/lib/sessao";
import { isWhatsAppValidacaoLigada } from "@/lib/whatsapp/mode";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import {
  enviarMensagemTexto,
  gerarCodigoVerificacao,
  verificarStatus,
} from "@/lib/zapi/client";
import {
  enviarTemplateAutenticacao,
  metaConfigurada,
} from "@/lib/meta-whatsapp/client";
import { enviarSmsZenvia, zenviaConfigurada } from "@/lib/sms/zenvia";
import { getClientIp } from "@/lib/utils";
import { textoAutorizacaoContato } from "@/lib/contato-autorizacao";
import { getCurrentTenant } from "@/lib/tenant/resolver";
import { getEdicaoStatus } from "@/lib/edicao-status";
import { debitarOtpWhatsApp, estornarOtpWhatsApp } from "@/lib/creditos/whatsapp";

const META_TEMPLATE_OTP =
  process.env.META_TEMPLATE_OTP ?? "codigo_verificacao_2025";
const META_TEMPLATE_LANG = process.env.META_TEMPLATE_LANG ?? "pt_BR";

const Body = z.object({
  whatsapp: z.string().min(10).max(13),
  aceita_contato: z.boolean().optional(),
});

export async function POST(req: Request) {
  const sessao = await getVotanteSessao();
  if (!sessao) {
    return NextResponse.json({ error: "Sessão expirada" }, { status: 401 });
  }

  // Defesa: se admin desligou validacao WhatsApp, nao manda OTP.
  if (!(await isWhatsAppValidacaoLigada())) {
    return NextResponse.json(
      { error: "Validação WhatsApp temporariamente desligada." },
      { status: 503 }
    );
  }

  const json = await req.json().catch(() => ({}));
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Telefone inválido" }, { status: 400 });
  }

  const supabase = createSupabaseAdminClient();
  const ip = getClientIp(req.headers);

  // Rate limit em 10min: 3 envios por votante e 15 por IP (familia, empresa e
  // operadora de celular dividem o mesmo IP)
  const dezMin = new Date(Date.now() - 10 * 60_000).toISOString();
  const { count } = await supabase
    .from("rate_limit_ip")
    .select("*", { head: true, count: "exact" })
    .eq("ip", ip)
    .eq("acao", "whatsapp_enviar")
    .gte("criado_em", dezMin);

  const { count: doVotante } = await supabase
    .from("whatsapp_codigos")
    .select("*", { head: true, count: "exact" })
    .eq("votante_id", sessao.id)
    .gte("criado_em", dezMin);

  if ((count ?? 0) >= 15 || (doVotante ?? 0) >= 3) {
    return NextResponse.json(
      { error: "Você já solicitou códigos demais. Aguarde alguns minutos." },
      { status: 429 }
    );
  }

  await supabase.from("rate_limit_ip").insert({ ip, acao: "whatsapp_enviar" });

  const whatsapp = parsed.data.whatsapp.replace(/\D/g, "");
  const codigo = gerarCodigoVerificacao();
  const expiraEm = new Date(Date.now() + 10 * 60_000).toISOString();

  // Salva código (invalida códigos anteriores)
  await supabase
    .from("whatsapp_codigos")
    .update({ validado: false, expira_em: new Date(0).toISOString() })
    .eq("votante_id", sessao.id)
    .eq("validado", false);

  await supabase.from("whatsapp_codigos").insert({
    votante_id: sessao.id,
    whatsapp,
    codigo,
    expira_em: expiraEm,
  });

  // A autorizacao de contato so vale depois do codigo confirmado
  // (whatsapp_validado = true). Sem marcar a caixinha, fica nula.
  const tenantParaCobrar = await getCurrentTenant();
  const aceitaContato = parsed.data.aceita_contato === true;
  await supabase
    .from("votantes")
    .update({
      whatsapp,
      whatsapp_validado: false,
      contato_autorizado_em: aceitaContato ? new Date().toISOString() : null,
      contato_autorizado_texto: aceitaContato
        ? textoAutorizacaoContato(tenantParaCobrar.nome)
        : null,
    })
    .eq("id", sessao.id);

  // Cobra R$ 0,25 do tenant pelo disparo (so se for tenant cobravel —
  // CDL Aracaju nao paga). Se nao tem saldo, bloqueia o envio.
  const cobranca = await debitarOtpWhatsApp(tenantParaCobrar.id);
  if (!cobranca.ok) {
    return NextResponse.json(
      {
        error:
          "Esta votação está pausada temporariamente. Tente novamente em alguns minutos.",
        motivo_admin: cobranca.motivo,
      },
      { status: 503 }
    );
  }

  // Decide canal: Meta WhatsApp Cloud API (template AUTHENTICATION) > Z-API > SMS Zenvia.
  let envioOk = false;
  let canal: "meta" | "zapi" | "sms" | null = null;

  if (metaConfigurada()) {
    const r = await enviarTemplateAutenticacao(
      whatsapp,
      META_TEMPLATE_OTP,
      META_TEMPLATE_LANG,
      codigo
    );
    if (r.ok) {
      envioOk = true;
      canal = "meta";
    }
  }

  if (!envioOk) {
    const status = await verificarStatus();
    if (status.conectado) {
      const tenant = await getCurrentTenant();
      const edicaoStatus = await getEdicaoStatus(tenant.id);
      const nomeCampanha =
        edicaoStatus.status !== "sem_edicao"
          ? edicaoStatus.edicao.nome
          : `Melhores do Ano ${tenant.nome}`;
      const mensagem =
        `*${nomeCampanha}*\n\n` +
        `Olá! Seu código de validação é:\n\n` +
        `*${codigo}*\n\n` +
        `Use esse código para confirmar seu WhatsApp e receber em primeira mão os campeões. ` +
        `O código expira em 10 minutos.`;
      const r = await enviarMensagemTexto(whatsapp, mensagem);
      if (r.ok) {
        envioOk = true;
        canal = "zapi";
      }
    }
  }

  if (!envioOk && zenviaConfigurada()) {
    const tenant = await getCurrentTenant();
    const sms = `Codigo ${tenant.nome}: ${codigo}. Valido por 10 minutos. Nao compartilhe.`;
    const r = await enviarSmsZenvia(whatsapp, sms);
    if (r.ok) {
      envioOk = true;
      canal = "sms";
    }
  }

  if (!envioOk) {
    // Nenhum canal funcionou — estorna o credito que cobramos no comeco.
    if (cobranca.cobrado) {
      await estornarOtpWhatsApp(tenantParaCobrar.id);
    }
    return NextResponse.json(
      { error: "Não conseguimos enviar o código. Confira o número e tente novamente." },
      { status: 502 }
    );
  }

  return NextResponse.json({ ok: true, canal });
}
