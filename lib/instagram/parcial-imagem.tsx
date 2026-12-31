import { ImageResponse } from "next/og";
import sharp from "sharp";
import { loadEditorialFonts } from "@/lib/marketing/og-helpers";
import {
  dataHoraLocal,
  formatarPct,
  type Disputa,
} from "@/lib/instagram/parcial-dados";
import type { TenantBranding } from "@/lib/tenant/branding";

const L = 1080;
const A = 1350; // 4:5, o maior formato do feed

const NAVY = "#061d44";
const OURO = "#e6bf5f";
const CREME = "#fbf8f1";

function cortar(texto: string, max: number): string {
  const t = texto.trim();
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`;
}

function corpo(texto: string, faixas: [number, number][], menor: number): number {
  return faixas.find(([ate]) => texto.length <= ate)?.[1] ?? menor;
}

function Rodape({ dominio, logo }: { dominio: string; logo: string }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        borderTop: "2px solid rgba(230,191,95,0.45)",
        paddingTop: 36,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={{ fontSize: 26, opacity: 0.8 }}>
          A votação está aberta. Vote em
        </span>
        <span style={{ fontSize: 36, fontWeight: 700, color: OURO }}>
          {dominio}
        </span>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={logo}
        alt=""
        width={220}
        height={66}
        style={{ objectFit: "contain" }}
      />
    </div>
  );
}

function Linha({
  nome,
  pct,
  escala,
  lider,
}: {
  nome: string;
  pct: number;
  escala: number;
  lider: boolean;
}) {
  const n = cortar(nome, 60);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div
        style={{
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: 32,
        }}
      >
        <div
          style={{
            display: "flex",
            flex: 1,
            fontWeight: 700,
            fontSize: corpo(n, [[18, 52], [36, 44]], 36),
            lineHeight: 1.15,
          }}
        >
          {n}
        </div>
        <div
          style={{
            display: "flex",
            fontFamily: "Fraunces",
            fontStyle: "italic",
            fontWeight: 800,
            fontSize: 104,
            lineHeight: 0.9,
            color: lider ? OURO : CREME,
          }}
        >
          {formatarPct(pct)}
        </div>
      </div>
      <div
        style={{
          display: "flex",
          height: 22,
          background: "rgba(251,248,241,0.14)",
        }}
      >
        <div
          style={{
            width: `${Math.max(2, (pct / escala) * 100)}%`,
            height: 22,
            background: lider ? OURO : CREME,
          }}
        />
      </div>
    </div>
  );
}

// slide 0 = capa; 1..n = disputas. JPEG porque a API do Instagram nao aceita PNG.
export async function renderizarSlide(
  slide: number,
  disputas: Disputa[],
  branding: TenantBranding,
  logo: string,
  agora: Date
): Promise<Buffer> {
  const fonts = await loadEditorialFonts();
  const d = slide === 0 ? null : disputas[slide - 1];
  if (slide !== 0 && !d) throw new Error(`slide ${slide} não existe`);
  const titulo = d ? cortar(d.subcategoria, 60) : "";

  const img = new ImageResponse(
    (
      <div
        style={{
          width: L,
          height: A,
          display: "flex",
          flexDirection: "column",
          background: `linear-gradient(160deg, ${NAVY} 0%, #0a2a5e 60%, #143b7a 100%)`,
          color: CREME,
          padding: 80,
          fontFamily: "Sora",
          fontWeight: 500,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontSize: 28,
          }}
        >
          <span
            style={{
              background: OURO,
              color: NAVY,
              fontWeight: 700,
              padding: "10px 24px",
            }}
          >
            Parcial
          </span>
          <span style={{ opacity: 0.85 }}>{dataHoraLocal(agora)}</span>
        </div>

        {d ? (
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              gap: 84,
            }}
          >
            <div
              style={{
                display: "flex",
                fontFamily: "Fraunces",
                fontStyle: "italic",
                fontWeight: 800,
                fontSize: corpo(titulo, [[16, 112], [30, 88]], 68),
                lineHeight: 1.02,
                letterSpacing: "-0.02em",
              }}
            >
              {titulo}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 64 }}>
              <Linha {...d.primeiro} escala={d.primeiro.pct} lider />
              <Linha {...d.segundo} escala={d.primeiro.pct} lider={false} />
            </div>
            <span style={{ fontSize: 26, opacity: 0.75 }}>
              Percentual sobre todos os votos da categoria. Não é o resultado
              final.
            </span>
          </div>
        ) : (
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              fontFamily: "Fraunces",
              fontStyle: "italic",
            }}
          >
            <span style={{ fontSize: 92, fontWeight: 300, lineHeight: 1 }}>
              As disputas
            </span>
            <span
              style={{
                fontSize: 164,
                fontWeight: 800,
                lineHeight: 0.95,
                letterSpacing: "-0.03em",
                color: OURO,
              }}
            >
              mais apertadas
            </span>
            <span
              style={{
                fontFamily: "Sora",
                fontStyle: "normal",
                fontWeight: 500,
                fontSize: 38,
                lineHeight: 1.4,
                marginTop: 56,
              }}
            >
              {branding.nomeCampanha}
            </span>
            <span
              style={{
                fontFamily: "Sora",
                fontStyle: "normal",
                fontWeight: 500,
                fontSize: 30,
                marginTop: 14,
                opacity: 0.75,
              }}
            >
              Arraste para ver quem está na frente
            </span>
          </div>
        )}

        <Rodape dominio={branding.dominio} logo={logo} />
      </div>
    ),
    { width: L, height: A, fonts }
  );

  return sharp(Buffer.from(await img.arrayBuffer()))
    .jpeg({ quality: 90, chromaSubsampling: "4:4:4" })
    .toBuffer();
}
