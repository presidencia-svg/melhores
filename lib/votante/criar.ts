import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { debitarCredito, type MotivoDebito } from "@/lib/creditos";
import type { PreCadastro } from "@/lib/sessao";

const MAX_CPFS_POR_DISPOSITIVO = 2;

export type CriarVotanteResultado =
  | { ok: true; id: string }
  | {
      ok: false;
      status: number;
      error: string;
      limparPreCadastro: boolean;
      motivoAdmin?: string;
    };

function falha(
  status: number,
  error: string,
  limparPreCadastro = false,
  motivoAdmin?: string
): CriarVotanteResultado {
  return { ok: false, status, error, limparPreCadastro, motivoAdmin };
}

// Grava o votante a partir do pre-cadastro. Usado pela selfie (caminho normal)
// e pela identificacao, quando a pessoa e' dispensada da foto.
// Re-checa unicidade (CPF e fingerprint) pra cobrir corrida entre abas.
export async function criarVotante(
  p: PreCadastro,
  opts: { ip: string; userAgent: string; selfieDispensada?: boolean; whatsapp?: string | null }
): Promise<CriarVotanteResultado> {
  const supabase = createSupabaseAdminClient();
  const { ip, userAgent } = opts;

  const { data: jaExiste } = await supabase
    .from("votantes")
    .select("id")
    .eq("edicao_id", p.edicao_id)
    .eq("cpf_hash", p.cpf_hash)
    .maybeSingle();
  if (jaExiste) {
    return falha(409, "Este CPF já participou da votação.", true);
  }

  if (p.fingerprint) {
    const { count: usados } = await supabase
      .from("votantes")
      .select("*", { head: true, count: "exact" })
      .eq("edicao_id", p.edicao_id)
      .eq("device_fingerprint", p.fingerprint);
    if ((usados ?? 0) >= MAX_CPFS_POR_DISPOSITIVO) {
      return falha(
        429,
        `Limite de ${MAX_CPFS_POR_DISPOSITIVO} votantes por dispositivo atingido.`,
        true
      );
    }
  }

  // ===== Debito de credito antes de criar votante =====
  // Define motivo conforme modo do tenant: SPC + WhatsApp ligados → mais
  // caro; sem SPC → voto_minimo.
  //
  // EXCECAO LEGACY: tenant slug 'aracaju' (CDL Aracaju) nao debita —
  // cortesia perpetua porque ja tinha votacao em prod antes do modelo
  // de creditos. Quando CDL Aracaju quiser entrar no modelo, basta
  // remover a condicao + fazer recargas normais.
  const { data: edicaoTenant } = await supabase
    .from("edicao")
    .select("tenant_id, tenants!inner(slug)")
    .eq("id", p.edicao_id)
    .maybeSingle();
  if (!edicaoTenant) {
    return falha(500, "Edição não encontrada");
  }

  type TenantInfo = { slug: string };
  const tenantInfo = (Array.isArray(edicaoTenant.tenants)
    ? edicaoTenant.tenants[0]
    : edicaoTenant.tenants) as TenantInfo | undefined;
  const cobrancaAtiva = tenantInfo?.slug !== "aracaju";
  let motivoDebitado: MotivoDebito | null = null;

  if (cobrancaAtiva) {
    // Cobranca do cadastro: so depende se passou pelo SPC ou nao.
    // OTP no WhatsApp (se ligado) e' debitado separado em /api/whatsapp/
    // enviar-codigo a cada disparo, nao mais combinado aqui.
    const motivo: MotivoDebito = p.spc_validado ? "voto_spc" : "voto_minimo";

    const debito = await debitarCredito({
      tenantId: edicaoTenant.tenant_id,
      motivo,
      descricao: "Cadastro de votante",
      edicaoId: p.edicao_id,
    });

    if (!debito.ok) {
      return falha(
        503,
        "Esta votação está pausada temporariamente. Tente novamente em alguns minutos.",
        true,
        debito.motivo
      );
    }
    motivoDebitado = motivo;
  }

  const { data: novo, error: insertErr } = await supabase
    .from("votantes")
    .insert({
      edicao_id: p.edicao_id,
      cpf_hash: p.cpf_hash,
      cpf: p.cpf,
      nome: p.nome,
      nome_autodeclarado: p.nome_autodeclarado,
      spc_validado: p.spc_validado,
      ip,
      user_agent: userAgent,
      device_fingerprint: p.fingerprint,
      // Numero vindo da edicao anterior: so vale depois do codigo confirmado.
      whatsapp: opts.whatsapp ?? null,
      selfie_dispensada_em: opts.selfieDispensada
        ? new Date().toISOString()
        : null,
    })
    .select("id")
    .single();
  if (insertErr || !novo) {
    // Estorna debito se houve.
    if (motivoDebitado) {
      console.error("[criarVotante] insert votante falhou apos debito:", insertErr);
      const { creditarCredito, PRECOS } = await import("@/lib/creditos");
      try {
        await creditarCredito({
          tenantId: edicaoTenant.tenant_id,
          valorCentavos: PRECOS[motivoDebitado],
          motivo: "estorno",
          descricao: "Estorno auto: insert votante falhou",
        });
      } catch (e) {
        console.error("[criarVotante] estorno falhou:", e);
      }
    }
    return falha(500, "Falha ao registrar votante");
  }

  return { ok: true, id: novo.id };
}
