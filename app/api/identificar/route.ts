import { NextResponse } from "next/server";
import { z } from "zod";
import { hashCpf, isValidCpf, onlyDigits } from "@/lib/cpf";
import { consultarCpfSpc } from "@/lib/spc/client";
import { getSpcMode } from "@/lib/spc/mode";
import { isWhatsAppValidacaoLigada } from "@/lib/whatsapp/mode";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import {
  clearPreCadastro,
  clearPreRetorno,
  clearVotanteSessao,
  type PreCadastro,
  setPreCadastro,
  setPreRetorno,
  setVotanteSessao,
} from "@/lib/sessao";
import { getClientIp, mascararWhatsapp } from "@/lib/utils";
import { verifyTurnstile } from "@/lib/turnstile";
import { getCurrentTenant } from "@/lib/tenant/resolver";
import { criarVotante } from "@/lib/votante/criar";
import { buscarRecorrente, type Recorrente } from "@/lib/votante/dispensa-selfie";

const Body = z.object({
  cpf: z.string(),
  nome: z.string().min(2).max(120).optional(),
  fingerprint: z.string().nullable().optional(),
  privateMode: z.boolean().optional(),
  turnstileToken: z.string().nullable().optional(),
});

const MAX_CPFS_POR_DISPOSITIVO = 2;

export async function POST(req: Request) {
  try {
    return await handleIdentificar(req);
  } catch (err) {
    console.error("[identificar] uncaught:", err);
    const detalhe = err instanceof Error ? err.message : "erro desconhecido";
    return NextResponse.json(
      { error: `Falha interna: ${detalhe}` },
      { status: 500 }
    );
  }
}

async function handleIdentificar(req: Request) {
  const json = await req.json().catch(() => ({}));
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Requisição inválida" }, { status: 400 });
  }

  if (parsed.data.privateMode) {
    return NextResponse.json(
      {
        error:
          "Não é possível votar em janela anônima/privada. Abra uma janela normal do navegador e tente de novo.",
      },
      { status: 403 }
    );
  }

  const cpf = onlyDigits(parsed.data.cpf);
  if (!isValidCpf(cpf)) {
    return NextResponse.json({ error: "CPF inválido" }, { status: 400 });
  }

  const supabase = createSupabaseAdminClient();
  const ip = getClientIp(req.headers);
  const userAgent = req.headers.get("user-agent") ?? "";

  // Cloudflare Turnstile (se TURNSTILE_SECRET_KEY configurado)
  const turnstileResult = await verifyTurnstile(parsed.data.turnstileToken, ip);
  if (!turnstileResult.ok) {
    const codes = turnstileResult.errorCodes.join(",");
    let userMessage = "Falha na verificação anti-robô. Recarregue a página e tente novamente.";
    if (codes.includes("invalid-input-secret")) {
      userMessage = "Erro de configuração do anti-robô. Avisamos a equipe.";
    } else if (codes.includes("timeout-or-duplicate")) {
      userMessage = "Token expirou. Recarregue a página e tente novamente.";
    } else if (codes.includes("missing-input-response")) {
      userMessage = "Aguarde a verificação anti-robô antes de continuar.";
    }
    return NextResponse.json(
      { error: userMessage, debug: codes },
      { status: 403 }
    );
  }

  // Limita 5 tentativas por IP nas últimas 5min
  const cincoMin = new Date(Date.now() - 5 * 60_000).toISOString();
  const { count } = await supabase
    .from("rate_limit_ip")
    .select("*", { head: true, count: "exact" })
    .eq("ip", ip)
    .eq("acao", "identificar")
    .gte("criado_em", cincoMin);

  if ((count ?? 0) >= 5) {
    return NextResponse.json(
      { error: "Muitas tentativas. Aguarde alguns minutos." },
      { status: 429 }
    );
  }

  await supabase.from("rate_limit_ip").insert({ ip, acao: "identificar" });

  // Edição ativa DO TENANT ATUAL (resolve por host). Sem filtrar por
  // tenant_id, em multi-tenant a query pegava edicao de outro CDL e
  // mostrava "votação encerrada" no votante de uma edicao recem criada.
  const tenantAtual = await getCurrentTenant();
  const { data: edicao } = await supabase
    .from("edicao")
    .select("id, fim_votacao, inicio_votacao")
    .eq("tenant_id", tenantAtual.id)
    .eq("ativa", true)
    .order("ano", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!edicao) {
    return NextResponse.json({ error: "Nenhuma edição ativa" }, { status: 503 });
  }

  const agora = new Date();
  if (agora < new Date(edicao.inicio_votacao)) {
    return NextResponse.json({ error: "A votação ainda não começou" }, { status: 403 });
  }
  if (agora > new Date(edicao.fim_votacao)) {
    return NextResponse.json({ error: "A votação foi encerrada" }, { status: 403 });
  }

  const cpfHash = hashCpf(cpf);

  // Ja votou nessa edicao? Se sim, abre fluxo de retorno (votar nas
  // subcategorias que ainda faltam, OTP no celular cadastrado).
  const { data: existente } = await supabase
    .from("votantes")
    .select("id, whatsapp, whatsapp_validado, selfie_url, selfie_dispensada_em")
    .eq("edicao_id", edicao.id)
    .eq("cpf_hash", cpfHash)
    .maybeSingle();

  if (existente) {
    // Cadastro incompleto (sem whatsapp validado). Em vez de bloquear, deixa
    // o votante completar agora: abre a sessao dele e o frontend manda pra
    // tela de confirmacao do WhatsApp.
    // Se validacao WhatsApp esta desligada, nao trata como incompleto —
    // o votante segue direto pras categorias.
    const waLigada = await isWhatsAppValidacaoLigada();
    if (waLigada && (!existente.whatsapp_validado || !existente.whatsapp)) {
      // Dispensado da selfie que ainda nao confirmou o codigo: se o numero e'
      // o mesmo ja confirmado na edicao anterior, so ele pode receber.
      if (
        existente.whatsapp &&
        existente.selfie_dispensada_em &&
        !existente.selfie_url
      ) {
        const anterior = await buscarRecorrente({
          tenantId: tenantAtual.id,
          edicaoId: edicao.id,
          cpfHash,
        });
        if (anterior?.whatsappConfirmado === existente.whatsapp) {
          return abrirConfirmacao(existente.id, existente.whatsapp);
        }
      }
      await clearPreCadastro();
      await clearPreRetorno();
      await setVotanteSessao(existente.id);
      return NextResponse.json({ ok: true, completarCadastro: true });
    }
    // Validacao desligada — nao manda OTP de retorno tambem; abre sessao direto.
    if (!waLigada) {
      await clearPreCadastro();
      await clearPreRetorno();
      await setVotanteSessao(existente.id);
      return NextResponse.json({ ok: true, retorno_direto: true });
    }
    // Abre fluxo de retorno: cookie pre-retorno (so id), limpa qualquer
    // sessao/pre-cadastro de fluxos antigos pra nao confundir.
    await clearVotanteSessao();
    await clearPreCadastro();
    await setPreRetorno(existente.id);
    return NextResponse.json({
      ok: true,
      retorno: true,
      whatsapp_masked: mascararWhatsapp(existente.whatsapp),
    });
  }

  // Limite por dispositivo (máx 2 CPFs por fingerprint)
  const fingerprint = parsed.data.fingerprint ?? null;
  if (fingerprint) {
    const { count: usados } = await supabase
      .from("votantes")
      .select("*", { head: true, count: "exact" })
      .eq("edicao_id", edicao.id)
      .eq("device_fingerprint", fingerprint);

    if ((usados ?? 0) >= MAX_CPFS_POR_DISPOSITIVO) {
      return NextResponse.json(
        {
          error: `Limite de ${MAX_CPFS_POR_DISPOSITIVO} votantes por dispositivo atingido. Use outro celular ou computador.`,
        },
        { status: 429 }
      );
    }
  }

  const ctx = { ip, userAgent };

  // Primeiro a nossa base: quem votou na edicao anterior com CPF ja validado
  // no SPC nao precisa de nova consulta.
  const recorrente = await buscarRecorrente({
    tenantId: tenantAtual.id,
    edicaoId: edicao.id,
    cpfHash,
  });
  if (recorrente?.spcValidado) {
    return concluirIdentificacao({
      edicao_id: edicao.id,
      cpf,
      cpf_hash: cpfHash,
      nome: recorrente.nome,
      nome_autodeclarado: recorrente.nome,
      spc_validado: true,
      fingerprint,
    }, "base", recorrente, ctx);
  }

  // Modo de consulta SPC pode ser desligado pelo admin via /admin (kill-switch
  // pra quando o servico SPC esta caindo).
  const spcMode = await getSpcMode();

  if (spcMode === "desligado") {
    // Pula SPC. Exige nome digitado pelo votante.
    const nome = parsed.data.nome?.trim();
    if (!nome || nome.length < 2) {
      return NextResponse.json(
        {
          error:
            "Informe seu nome completo pra continuar (a verificação automática está em manutenção).",
          requer_nome: true,
        },
        { status: 400 }
      );
    }
    return concluirIdentificacao({
      edicao_id: edicao.id,
      cpf,
      cpf_hash: cpfHash,
      nome,
      nome_autodeclarado: nome,
      spc_validado: false,
      fingerprint,
    }, "auto_declarado", recorrente, ctx);
  }

  // SPC obrigatorio pra todo novo cadastro: bloqueia CPFs gerados por
  // sites de fake. Erro tecnico do SPC tambem bloqueia (sem fail-open).
  const lookup = await consultarCpfSpc(cpf);

  if (!lookup.ok) {
    if (lookup.motivo === "nao_encontrado") {
      return NextResponse.json(
        {
          error:
            "CPF não localizado na base oficial do SPC. Confira os números e tente novamente.",
        },
        { status: 403 }
      );
    }
    console.error("[identificar] SPC erro tecnico:", lookup.motivo, lookup.detalhe);
    return NextResponse.json(
      {
        error:
          "Verificação no SPC indisponível no momento. Tente novamente em alguns minutos.",
      },
      { status: 503 }
    );
  }

  const nomeFinal = lookup.nome;
  return concluirIdentificacao({
    edicao_id: edicao.id,
    cpf,
    cpf_hash: cpfHash,
    nome: nomeFinal,
    nome_autodeclarado: nomeFinal,
    spc_validado: true,
    fingerprint,
  }, "spc", recorrente, ctx);
}

// Manda a pessoa confirmar o codigo no numero ja conhecido. A sessao so e'
// aberta em /api/whatsapp/validar-retorno, depois do codigo certo.
async function abrirConfirmacao(votanteId: string, whatsapp: string) {
  await clearVotanteSessao();
  await clearPreCadastro();
  await setPreRetorno(votanteId);
  return NextResponse.json({
    ok: true,
    retorno: true,
    whatsapp_masked: mascararWhatsapp(whatsapp),
  });
}

// Fim da identificacao. Quem votou na edicao anterior confirma o WhatsApp em
// vez da selfie; os demais seguem pra selfie com o pre-cadastro no cookie.
async function concluirIdentificacao(
  pre: PreCadastro,
  source: "base" | "spc" | "auto_declarado",
  recorrente: Recorrente | null,
  ctx: { ip: string; userAgent: string }
) {
  if (!recorrente) {
    await setPreCadastro(pre);
    return NextResponse.json({ ok: true, nome: pre.nome, source });
  }

  const whatsapp = recorrente.whatsappConfirmado;
  const criado = await criarVotante(pre, {
    ip: ctx.ip,
    userAgent: ctx.userAgent,
    selfieDispensada: true,
    whatsapp,
  });
  if (!criado.ok) {
    return NextResponse.json(
      { error: criado.error, motivo_admin: criado.motivoAdmin },
      { status: criado.status }
    );
  }

  if (whatsapp) return abrirConfirmacao(criado.id, whatsapp);

  await clearPreCadastro();
  await clearPreRetorno();
  await setVotanteSessao(criado.id);
  return NextResponse.json({ ok: true, completarCadastro: true });
}
