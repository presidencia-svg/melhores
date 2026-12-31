import { ImageResponse } from "next/og";
import sharp from "sharp";
import { getLogoTenantDataUrl, loadGoogleFontSpec } from "@/lib/marketing/og-helpers";
import { tryGetCurrentTenant } from "@/lib/tenant/resolver";
import { getEdicaoStatus } from "@/lib/edicao-status";

export const alt = "Melhores do Ano";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
// Renderiza sob demanda (não falha o build se Google Fonts der hiccup)
export const dynamic = "force-dynamic";

const M = 64; // margem lateral

// O PNG do logo tem muita borda transparente: apara para ele ficar legivel
// na miniatura do WhatsApp.
async function logoAparado(logoUrl: string | null): Promise<string> {
  const original = await getLogoTenantDataUrl(logoUrl, "color");
  try {
    const png = await sharp(Buffer.from(original.split(",")[1], "base64"))
      .trim()
      .resize({ width: 400, height: 160, fit: "inside" })
      .png()
      .toBuffer();
    return `data:image/png;base64,${png.toString("base64")}`;
  } catch {
    return original;
  }
}

// Mesma linguagem da pagina publica: azul-noite, ano gigante em dourado.
export default async function OgImage() {
  const tenant = await tryGetCurrentTenant();
  const status = tenant ? await getEdicaoStatus(tenant.id) : null;
  // Sem edicao nao ha ano certo: a edicao 2026 e votada em 2027.
  const destaque =
    status && status.status !== "sem_edicao" ? String(status.edicao.ano) : "Vote";
  const cidade = tenant?.nome.replace(/^CDL\s+/i, "") ?? "";

  const [archivo, onest, logo] = await Promise.all([
    loadGoogleFontSpec("Archivo:wdth,wght@125,800"),
    loadGoogleFontSpec("Onest:wght@500"),
    tenant ? logoAparado(tenant.logo_url) : null,
  ]);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          overflow: "hidden",
          background: "#050a33",
          backgroundImage:
            "radial-gradient(circle at 85% 0%, #1a2f9c 0%, #0b1560 38%, #050a33 75%)",
          fontFamily: "Archivo",
          color: "#ffffff",
        }}
      >
        <div
          style={{
            position: "absolute",
            left: M,
            top: 58,
            display: "flex",
            fontSize: 78,
            letterSpacing: -2,
            lineHeight: 1,
          }}
        >
          Melhores do Ano
        </div>
        {logo && (
          <div
            style={{
              position: "absolute",
              right: M,
              top: 44,
              height: 104,
              display: "flex",
              alignItems: "center",
              background: "#ffffff",
              borderRadius: 52,
              padding: "0 38px",
            }}
          >
            <img src={logo} alt="" width={140} height={66} style={{ objectFit: "contain" }} />
          </div>
        )}
        <div
          style={{
            position: "absolute",
            left: M - 18,
            top: 150,
            display: "flex",
            fontSize: 368,
            lineHeight: 1,
            letterSpacing: -17,
            color: "#cda74e",
          }}
        >
          {destaque}
        </div>
        <div
          style={{
            position: "absolute",
            left: M,
            top: 524,
            display: "flex",
            fontFamily: "Onest",
            fontWeight: 500,
            fontSize: 46,
            lineHeight: 1,
          }}
        >
          {cidade ? `Vote nos melhores de ${cidade}` : "Quem escolhe é o público"}
        </div>
      </div>
    ),
    {
      ...size,
      // Montar a imagem leva ~3s e o WhatsApp desiste da previa se demorar.
      headers: {
        "cache-control": "public, max-age=3600",
        "vercel-cdn-cache-control": "max-age=3600, stale-while-revalidate=604800",
      },
      fonts: [
        { name: "Archivo", data: archivo, weight: 800, style: "normal" },
        { name: "Onest", data: onest, weight: 500, style: "normal" },
      ],
    }
  );
}
