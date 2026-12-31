import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getTenantPorSlug } from "@/lib/tenant/resolver";
import { gravarConfig, lerConfig, pausar } from "@/lib/convite/config";
import { numerosMelhores } from "@/lib/convite/meta";
import { tokenConfere } from "@/lib/convite/webhook";
import { CODIGO_PESSOA_SAIU, erroPausaTudo, RE_SAIR } from "@/lib/convite/regras";

// Eventos do WhatsApp do numero do Melhores, direto da Meta (lib/convite/webhook.ts).
// O Cupom Pro tambem pode repassar os mesmos; receber duas vezes nao muda nada. Com META_WEBHOOK_APP_SECRET a assinatura e conferida. Sem
// ele so se aceita o que reduz envio (descadastro) ou exige o id secreto da
// mensagem. (META_APP_SECRET ja existia na Vercel antes do app atual; pode ser de outro.)
export const maxDuration = 30;

type Evento = {
  object?: string;
  entry?: { changes?: { field?: string; value?: {
    metadata?: { phone_number_id?: string };
    statuses?: { id?: string; status?: string; errors?: { code?: number; title?: string }[] }[];
    messages?: { from?: string; context?: { id?: string }; text?: { body?: string };
      button?: { text?: string }; interactive?: { button_reply?: { title?: string } } }[];
  } }[] }[];
};

function assinaturaValida(corpo: Buffer, cabecalho: string | null): boolean {
  const segredo = (process.env.META_WEBHOOK_APP_SECRET ?? "").trim();
  if (!segredo) return true;
  const esperado = Buffer.from("sha256=" + createHmac("sha256", segredo).update(corpo).digest("hex"));
  const veio = Buffer.from(cabecalho ?? "");
  return veio.length === esperado.length && timingSafeEqual(veio, esperado);
}

// Os eventos chegam fora de ordem: so avanca.
const VEM_DE: Record<string, { status: string; de: string[] }> = {
  delivered: { status: "entregue", de: ["enviado"] },
  read: { status: "lido", de: ["enviado", "entregue"] },
  failed: { status: "falhou", de: ["enviado"] },
};

// Verificacao da Meta ao cadastrar o endereco.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  if (q.get("hub.mode") !== "subscribe" || !tokenConfere(q.get("hub.verify_token"))) {
    return new Response("Forbidden", { status: 403 });
  }
  return new Response(q.get("hub.challenge") ?? "", {
    headers: { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" },
  });
}

export async function POST(req: Request) {
  const corpo = Buffer.from(await req.arrayBuffer());
  if (!assinaturaValida(corpo, req.headers.get("x-hub-signature-256"))) {
    return NextResponse.json({ error: "Assinatura inválida" }, { status: 401 });
  }
  let evento: Evento;
  try { evento = JSON.parse(corpo.toString("utf8")) as Evento; }
  catch { return NextResponse.json({ error: "JSON inválido" }, { status: 400 }); }
  if (evento?.object !== "whatsapp_business_account") return NextResponse.json({ ok: true });

  const tenant = await getTenantPorSlug("aracaju");
  if (!tenant) return NextResponse.json({ ok: false }, { status: 500 });
  const db = createSupabaseAdminClient();
  const meus = numerosMelhores();
  let ok = true;
  const sair = async (telefone: string, origem: string) => {
    const { error } = await db.rpc("convite_descadastrar", { p_tenant: tenant.id, p_telefone: telefone, p_origem: origem });
    if (error) { ok = false; console.error("[convite] descadastro:", error.message); }
  };

  for (const ch of (evento.entry ?? []).flatMap((e) => e.changes ?? [])) {
    const v = ch.value;
    if (ch.field !== "messages" || !v || !meus.includes(v.metadata?.phone_number_id ?? "")) continue;

    for (const m of v.messages ?? []) {
      const botao = m.button?.text ?? m.interactive?.button_reply?.title;
      if (m.from && RE_SAIR.test(botao ?? m.text?.body ?? "")) await sair(m.from, botao ? "botao" : "texto");
      if (botao && RE_SAIR.test(botao) && m.context?.id && ok) {
        const cfg = await lerConfig(tenant.id);
        if (cfg.testeMsg === m.context.id) await gravarConfig(tenant.id, { auto_convite_testado: "sim" });
      }
    }
    for (const s of v.statuses ?? []) {
      const alvo = VEM_DE[(s.status ?? "").toLowerCase()];
      if (!alvo || !s.id) continue;
      const erro = s.errors?.[0];
      const { data, error } = await db.from("convite_contatos")
        .update({
          status: alvo.status, status_em: new Date().toISOString(),
          ...(alvo.status === "falhou" ? { erro: `${erro?.code ?? "-"}: ${erro?.title ?? ""}`.slice(0, 300) } : {}),
        })
        .eq("tenant_id", tenant.id).eq("mensagem_id", s.id).in("status", alvo.de).select("telefone");
      if (error) { ok = false; console.error("[convite] situação:", error.message); continue; }
      // So reage a erro de mensagem que e mesmo um convite nosso.
      if (alvo.status !== "falhou" || !data?.[0]) continue;
      if (erro?.code === CODIGO_PESSOA_SAIU) await sair(data[0].telefone, "meta");
      else if (erroPausaTudo(erro?.code)) await pausar(tenant.id, `a Meta recusou um convite (${erro?.code}): ${erro?.title ?? ""}`);
    }
  }
  // 500 faz a Meta reenviar; repetir o mesmo evento nao muda nada.
  return NextResponse.json({ ok }, { status: ok ? 200 : 500 });
}
