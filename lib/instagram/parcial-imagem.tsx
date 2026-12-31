import { ImageResponse } from "next/og";
import sharp from "sharp";
import { getLogoTenantDataUrl, loadGoogleFont } from "@/lib/marketing/og-helpers";
import {
  dataHoraLocal,
  formatarPct,
  type Disputa,
} from "@/lib/instagram/parcial-dados";
import type { TenantBranding } from "@/lib/tenant/branding";

const L = 1080;
const A = 1350; // 4:5, o maior formato do feed
const M = 64; // margem lateral

// Cores tiradas do logo da CDL. As divisas curvas repetem a vela do logo.
const AZUL = "#17438b";
const AMARELO = "#fcdc1c";
const VERDE = "#00853d";
const BRANCO = "#ffffff";

const TOPO = 330; // fim da faixa branca, na borda esquerda
const RODAPE = 1226; // comeco da faixa verde, na borda esquerda

const TITULO = "Sofia Sans Extra Condensed";
const TEXTO = "Sofia Sans Condensed";

async function carregarFontes() {
  const [titulo, texto] = await Promise.all([
    loadGoogleFont(TITULO, 900, true),
    loadGoogleFont(TEXTO, 700, false),
  ]);
  return [
    { name: TITULO, data: titulo, weight: 900 as const, style: "italic" as const },
    { name: TEXTO, data: texto, weight: 700 as const, style: "normal" as const },
  ];
}

// O logo do tenant vem em 4 mil px; reduz antes de embutir em cada slide.
export async function prepararLogo(
  logoUrl: string | null | undefined
): Promise<string> {
  const original = await getLogoTenantDataUrl(logoUrl, "color");
  const png = await sharp(Buffer.from(original.split(",")[1], "base64"))
    .trim()
    .resize({ width: 640, height: 320, fit: "inside" })
    .png()
    .toBuffer();
  return `data:image/png;base64,${png.toString("base64")}`;
}

function cortar(texto: string, max: number): string {
  const t = texto.trim();
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`;
}

function corpo(texto: string, faixas: [number, number][], menor: number): number {
  return faixas.find(([ate]) => texto.length <= ate)?.[1] ?? menor;
}

// Tudo abaixo de uma divisa que sobe da esquerda para a direita.
function onda(y: number, cor: string, subida = 70): string {
  return `<path fill="${cor}" d="M0 ${y} C ${L * 0.42} ${y - 4}, ${L * 0.78} ${
    y - subida * 0.45
  }, ${L} ${y - subida} V ${A} H 0 Z"/>`;
}

function fundo(base: string, camadas: string[]): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${A}" viewBox="0 0 ${L} ${A}"><rect width="${L}" height="${A}" fill="${base}"/>${camadas.join("")}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

function Placar({
  nome,
  pct,
  cor,
  topo,
  altura,
  tamanhoPct,
}: {
  nome: string;
  pct: number;
  cor: string;
  topo: number;
  altura: number;
  tamanhoPct: number;
}) {
  const n = cortar(nome, 60);
  const duasLinhas = n.length > 26;
  return (
    <div
      style={{
        position: "absolute",
        left: M,
        top: topo,
        width: L - M * 2,
        height: altura,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        color: cor,
        fontFamily: TITULO,
        fontStyle: "italic",
        fontWeight: 900,
      }}
    >
      <div
        style={{
          display: "flex",
          fontSize: corpo(n, [[16, 124], [26, 104], [40, 84]], 74),
          lineHeight: 0.95,
        }}
      >
        {n}
      </div>
      <div style={{ display: "flex", fontSize: duasLinhas ? tamanhoPct * 0.84 : tamanhoPct, lineHeight: 0.86 }}>
        {formatarPct(pct)}
      </div>
    </div>
  );
}

function Capa({
  branding,
  logo,
  agora,
}: {
  branding: TenantBranding;
  logo: string;
  agora: Date;
}) {
  return (
    <>
      <div
        style={{
          position: "absolute",
          left: M,
          top: 72,
          display: "flex",
          fontSize: 46,
          color: AZUL,
        }}
      >
        {`Parcial de ${dataHoraLocal(agora)}`}
      </div>
      <div
        style={{
          position: "absolute",
          left: M - 6,
          top: 140,
          display: "flex",
          flexDirection: "column",
          fontFamily: TITULO,
          fontStyle: "italic",
          fontWeight: 900,
          color: AZUL,
          lineHeight: 0.8,
        }}
      >
        <span style={{ fontSize: 336 }}>Quem</span>
        <span style={{ fontSize: 336 }}>está na</span>
        <span style={{ fontSize: 336 }}>frente?</span>
      </div>
      <div
        style={{
          position: "absolute",
          left: M,
          width: L - M * 2,
          bottom: 44,
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          color: AZUL,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span style={{ fontSize: 40 }}>{branding.nomeCampanha}</span>
          <span style={{ fontSize: 58, color: VERDE }}>{branding.dominio}</span>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logo} alt="" width={250} height={122} style={{ objectFit: "contain" }} />
      </div>
    </>
  );
}

function Duelo({
  d,
  divisa,
  branding,
  logo,
  agora,
}: {
  d: Disputa;
  divisa: number;
  branding: TenantBranding;
  logo: string;
  agora: Date;
}) {
  const titulo = cortar(d.subcategoria, 60);
  return (
    <>
      <div
        style={{
          position: "absolute",
          left: M,
          top: 40,
          width: 700,
          height: TOPO - 70,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          color: AZUL,
        }}
      >
        <span style={{ fontSize: 36, color: VERDE }}>
          {`Parcial de ${dataHoraLocal(agora)}`}
        </span>
        <div
          style={{
            display: "flex",
            fontFamily: TITULO,
            fontStyle: "italic",
            fontWeight: 900,
            fontSize: corpo(titulo, [[14, 150], [28, 108], [38, 88]], 72),
            lineHeight: 0.9,
            marginTop: 8,
          }}
        >
          {titulo}
        </div>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={logo}
        alt=""
        width={210}
        height={103}
        style={{ position: "absolute", left: L - M - 210, top: 56, objectFit: "contain" }}
      />
      <Placar
        nome={d.primeiro.nome}
        pct={d.primeiro.pct}
        cor={AZUL}
        topo={TOPO}
        altura={divisa - TOPO - 20}
        tamanhoPct={350}
      />
      <Placar
        nome={d.segundo.nome}
        pct={d.segundo.pct}
        cor={BRANCO}
        topo={divisa}
        altura={RODAPE - divisa - 20}
        tamanhoPct={280}
      />
      <div
        style={{
          position: "absolute",
          left: M,
          width: L - M * 2,
          bottom: 30,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          color: BRANCO,
        }}
      >
        <span style={{ fontSize: 50 }}>{`Vote em ${branding.dominio}`}</span>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-end",
            fontSize: 26,
            lineHeight: 1.15,
          }}
        >
          <span>% sobre os votos da categoria</span>
          <span>Não é o resultado final</span>
        </div>
      </div>
    </>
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
  const fonts = await carregarFontes();
  const d = slide === 0 ? null : disputas[slide - 1];
  if (slide !== 0 && !d) throw new Error(`slide ${slide} não existe`);

  // Quanto maior a vantagem, mais o amarelo avanca sobre o azul.
  const parte = d ? d.primeiro.pct / (d.primeiro.pct + d.segundo.pct) : 0.5;
  const divisa = Math.round(808 + (Math.min(parte, 0.6) - 0.5) * 400);

  const img = new ImageResponse(
    (
      <div
        style={{
          width: L,
          height: A,
          display: "flex",
          position: "relative",
          fontFamily: TEXTO,
          fontWeight: 700,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={
            d
              ? fundo(BRANCO, [
                  onda(TOPO, AMARELO),
                  onda(divisa, AZUL),
                  onda(RODAPE, VERDE, 36),
                ])
              : fundo(AMARELO, [
                  onda(1116, AZUL, 170),
                  onda(1148, VERDE, 120),
                  onda(1176, BRANCO, 70),
                ])
          }
          alt=""
          width={L}
          height={A}
          style={{ position: "absolute", left: 0, top: 0 }}
        />
        {d ? (
          <Duelo d={d} divisa={divisa} branding={branding} logo={logo} agora={agora} />
        ) : (
          <Capa branding={branding} logo={logo} agora={agora} />
        )}
      </div>
    ),
    { width: L, height: A, fonts }
  );

  return sharp(Buffer.from(await img.arrayBuffer()))
    .jpeg({ quality: 92, chromaSubsampling: "4:4:4" })
    .toBuffer();
}
