import { NextResponse } from "next/server";
import { z } from "zod";
import {
  clearPreCadastro,
  getPreCadastro,
  getVotanteSessao,
  setVotanteSessao,
} from "@/lib/sessao";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getClientIp } from "@/lib/utils";
import { criarVotante } from "@/lib/votante/criar";

const Body = z.object({ image: z.string().startsWith("data:image/") });
const BUCKET = "selfies";

export async function POST(req: Request) {
  // Caminho A: votante já existe (retomada). Caminho B: vem do pre-cadastro.
  const sessao = await getVotanteSessao();
  const pre = sessao ? null : await getPreCadastro();
  if (!sessao && !pre) {
    return NextResponse.json({ error: "Sessão expirada. Recomece a votação." }, { status: 401 });
  }

  const json = await req.json().catch(() => ({}));
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Imagem inválida" }, { status: 400 });
  }

  const dataUrl = parsed.data.image;
  // Restringe a png/jpeg/webp. SVG aceito anteriormente pelo regex frouxo
  // image/\w+ permitia XSS (SVG executa script no browser).
  const match = dataUrl.match(/^data:(image\/(png|jpe?g|webp));base64,(.+)$/);
  if (!match) {
    return NextResponse.json(
      { error: "Formato inválido — envie PNG, JPG ou WebP" },
      { status: 400 }
    );
  }
  const mime = match[1]!;
  const base64 = match[3]!;
  const bytes = Buffer.from(base64, "base64");

  if (bytes.length > 3_000_000) {
    return NextResponse.json({ error: "Imagem muito grande (máx 3MB)" }, { status: 413 });
  }

  const supabase = createSupabaseAdminClient();
  const ip = getClientIp(req.headers);
  const userAgent = req.headers.get("user-agent") ?? "";

  // Se ainda não há votante criado, cria agora a partir do pre-cadastro.
  let votanteId: string;
  if (sessao) {
    votanteId = sessao.id;
  } else {
    const p = pre!;

    const criado = await criarVotante(p, { ip, userAgent });
    if (!criado.ok) {
      if (criado.limparPreCadastro) await clearPreCadastro();
      return NextResponse.json(
        { error: criado.error, motivo_admin: criado.motivoAdmin },
        { status: criado.status }
      );
    }
    votanteId = criado.id;
    await setVotanteSessao(votanteId);
  }

  const ext = mime === "image/png" ? "png" : "jpg";
  const path = `${votanteId}/${Date.now()}.${ext}`;

  const upload = await supabase.storage.from(BUCKET).upload(path, bytes, {
    contentType: mime,
    upsert: false,
  });

  if (upload.error) {
    return NextResponse.json(
      { error: "Falha ao salvar selfie", detalhe: upload.error.message },
      { status: 500 }
    );
  }

  await supabase
    .from("votantes")
    .update({ selfie_url: path })
    .eq("id", votanteId);

  await clearPreCadastro();

  return NextResponse.json({ ok: true });
}
