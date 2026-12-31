import axios from "axios";
import { createHmac, timingSafeEqual } from "node:crypto";
import { base, erroDe, headers, numerosMelhores } from "@/lib/convite/meta";

// A conta do WhatsApp e dividida com o Cupom Pro. O desvio abaixo vale SO para o
// numero do Melhores: os avisos dele (Sair da lista, entregue, lido) vem direto
// para este site. O webhook da conta e do outro numero nao muda.
const DESTINO = "https://melhoresdoano.app.br/api/whatsapp/eventos";

function tokenVerificacao(): string | null {
  const chave = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
  return chave ? createHmac("sha256", chave).update("melhores-webhook-verify").digest("hex").slice(0, 32) : null;
}

export function tokenConfere(veio: string | null): boolean {
  const certo = tokenVerificacao();
  if (!certo || !veio) return false;
  const a = Buffer.from(veio), b = Buffer.from(certo);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Garante que a Meta avisa este site. Devolve o motivo quando nao deu. */
export async function garantirWebhook(): Promise<string | null> {
  const id = numerosMelhores()[0], waba = process.env.META_WABA_ID, token = tokenVerificacao();
  if (!id || !waba || !token) return "configuração do WhatsApp incompleta";
  const opcoes = { headers: headers(), timeout: 15000 };
  const lerDesvio = async () => {
    const { data } = await axios.get(`${base()}/${id}`, { ...opcoes, params: { fields: "webhook_configuration" } });
    return data?.webhook_configuration as { phone_number?: string } | undefined;
  };
  try {
    // O aplicativo precisa estar inscrito na conta. So inscreve se faltar:
    // repetir a inscricao apagaria o desvio que o Cupom Pro usa.
    const [{ data: app }, { data: inscritos }] = await Promise.all([
      axios.get(`${base()}/app`, opcoes),
      axios.get(`${base()}/${waba}/subscribed_apps`, opcoes),
    ]);
    if (!app?.id || !Array.isArray(inscritos?.data)) return "a Meta não informou os aplicativos da conta";
    const inscrito = (inscritos.data as { whatsapp_business_api_data?: { id?: string } }[])
      .some((a) => a.whatsapp_business_api_data?.id === app.id);
    if (!inscrito) await axios.post(`${base()}/${waba}/subscribed_apps`, undefined, opcoes);

    if ((await lerDesvio())?.phone_number !== DESTINO) {
      await axios.post(`${base()}/${id}`,
        { webhook_configuration: { override_callback_uri: DESTINO, verify_token: token } }, opcoes);
    }
    const final = await lerDesvio();
    console.log("[convite] webhook:", JSON.stringify({ app: app.id, inscritoAntes: inscrito, ...final }));
    return final?.phone_number === DESTINO ? null : "a Meta não confirmou o endereço";
  } catch (err) {
    const { codigo, detalhe } = erroDe(err);
    console.error("[convite] webhook:", codigo, detalhe);
    return `${codigo ?? "sem código"}: ${detalhe}`;
  }
}
