import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { isWhatsAppValidacaoLigada } from "@/lib/whatsapp/mode";
import { precisaSelfie, type VotanteSessao } from "@/lib/sessao";

export const CHAVE_DISPENSA_SELFIE = "dispensa_selfie_recorrente";

export type Recorrente = {
  nome: string;
  spcValidado: boolean;
  // So vem preenchido quando o numero foi confirmado por codigo na edicao anterior.
  whatsappConfirmado: string | null;
};

// Procura na nossa base quem votou na edicao anterior do mesmo tenant. Essa
// pessoa troca a selfie pela confirmacao do WhatsApp ANTES de votar.
// Opt-in por tenant (app_config = "ligada"). Exige ao menos um voto na edicao
// anterior. Com o WhatsApp desligado, ou em qualquer erro, vale o fluxo com
// selfie. A foto antiga NAO e' reaproveitada (tem prazo de retencao proprio).
export async function buscarRecorrente(params: {
  tenantId: string;
  edicaoId: string;
  cpfHash: string;
}): Promise<Recorrente | null> {
  const supabase = createSupabaseAdminClient();

  const { data: cfg } = await supabase
    .from("app_config")
    .select("valor")
    .eq("tenant_id", params.tenantId)
    .eq("chave", CHAVE_DISPENSA_SELFIE)
    .maybeSingle();
  if (cfg?.valor !== "ligada") return null;
  if (!(await isWhatsAppValidacaoLigada(params.tenantId))) return null;

  const { data: atual } = await supabase
    .from("edicao")
    .select("ano")
    .eq("id", params.edicaoId)
    .maybeSingle();
  if (!atual) return null;

  const { data: anterior } = await supabase
    .from("edicao")
    .select("id")
    .eq("tenant_id", params.tenantId)
    .lt("ano", atual.ano)
    .order("ano", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!anterior) return null;

  const { data: votante } = await supabase
    .from("votantes")
    .select("id, nome, spc_validado, whatsapp, whatsapp_validado")
    .eq("edicao_id", anterior.id)
    .eq("cpf_hash", params.cpfHash)
    .maybeSingle();
  if (!votante) return null;

  const { data: voto } = await supabase
    .from("votos")
    .select("id")
    .eq("votante_id", votante.id)
    .limit(1)
    .maybeSingle();
  if (!voto) return null;

  return {
    nome: votante.nome ?? "",
    spcValidado: Boolean(votante.spc_validado && votante.nome),
    whatsappConfirmado:
      votante.whatsapp_validado && votante.whatsapp ? votante.whatsapp : null,
  };
}

// O que falta para a pessoa poder votar. Dispensado da selfie so vota depois
// de confirmar o WhatsApp; se a validacao for desligada, volta a exigir selfie.
export async function pendenciaParaVotar(
  sessao: VotanteSessao
): Promise<"/votar/selfie" | "/votar/completar" | null> {
  if (sessao.selfie_url) {
    // Trocou de numero desde a edicao anterior: refaz foto E celular.
    return sessao.exige_whatsapp &&
      !sessao.whatsapp_validado &&
      (await isWhatsAppValidacaoLigada())
      ? "/votar/completar"
      : null;
  }
  if (precisaSelfie(sessao)) return "/votar/selfie";
  if (sessao.whatsapp_validado) return null;
  return (await isWhatsAppValidacaoLigada())
    ? "/votar/completar"
    : "/votar/selfie";
}
