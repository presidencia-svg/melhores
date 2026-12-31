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

// Noite de premiacao: vinho, holofotes e dourado.
const VINHO = "#2a0613";
const CREME = "#f3dfc0";
const BRANCO = "#ffffff";

const SERIFA = "Playfair Display";
const TEXTO = "Poppins";

async function carregarFontes() {
  const [serifa, forte, normal] = await Promise.all([
    loadGoogleFont(SERIFA, 700, false),
    loadGoogleFont(TEXTO, 600, false),
    loadGoogleFont(TEXTO, 400, false),
  ]);
  return [
    { name: SERIFA, data: serifa, weight: 700 as const, style: "normal" as const },
    { name: TEXTO, data: forte, weight: 600 as const, style: "normal" as const },
    { name: TEXTO, data: normal, weight: 400 as const, style: "normal" as const },
  ];
}

// A arte tem fundo escuro e o logo cadastrado e colorido: usa a versao branca
// que acompanha o sistema. O post existe so para a CDL Aracaju.
export async function prepararLogo(): Promise<string> {
  const original = await getLogoTenantDataUrl(null, "white");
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

function fundo(trofeu: { y: number; escala: number }): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${A}" viewBox="0 0 ${L} ${A}">
<defs>
<radialGradient id="l" cx=".5" cy="0" r="1"><stop offset="0" stop-color="#6b1230"/><stop offset=".6" stop-color="${VINHO}"/><stop offset="1" stop-color="#120208"/></radialGradient>
<linearGradient id="o" x1="0" x2="1"><stop offset="0" stop-color="#a8701a"/><stop offset=".35" stop-color="#fff0b8"/><stop offset=".6" stop-color="#e0a93a"/><stop offset="1" stop-color="#8a5510"/></linearGradient>
<linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
</defs>
<rect width="${L}" height="${A}" fill="url(#l)"/>
<path d="M160 0h90l400 1000H330z" fill="url(#f)"/><path d="M920 0h-90L430 1000h320z" fill="url(#f)"/>
<g transform="translate(${L / 2} ${trofeu.y}) scale(${trofeu.escala})"><path d="M-104 20h-64c0 90 40 120 92 128M104 20h64c0 90-40 120-92 128" fill="none" stroke="url(#o)" stroke-width="18"/><path d="M-110 0h220c0 130-30 200-92 222v50h50v34H-68v-34h50v-50C-80 200-110 130-110 0z" fill="url(#o)"/></g>
</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

function Rodape({ branding, logo }: { branding: TenantBranding; logo: string }) {
  return (
    <div
      style={{
        position: "absolute",
        left: M,
        top: 1176,
        width: L - M * 2,
        height: 110,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        color: BRANCO,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column" }}>
        <span style={{ fontSize: 38, fontWeight: 600 }}>
          {`Vote em ${branding.dominio}`}
        </span>
        <span style={{ fontSize: 24, color: CREME, marginTop: 4 }}>
          % dos votos da categoria. Não é o resultado final.
        </span>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={logo} alt="" width={210} height={104} style={{ objectFit: "contain" }} />
    </div>
  );
}

function Placa({
  nome,
  pct,
  lider,
  topo,
}: {
  nome: string;
  pct: number;
  lider: boolean;
  topo: number;
}) {
  const n = cortar(nome, 64);
  return (
    <div
      style={{
        position: "absolute",
        left: M,
        top: topo,
        width: L - M * 2,
        height: 196,
        borderRadius: 16,
        padding: "0 40px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        color: lider ? VINHO : BRANCO,
        background: lider
          ? "linear-gradient(90deg, #c08a2c 0%, #fff0b8 35%, #e6b34a 65%, #c99232 100%)"
          : "rgba(255,255,255,0.13)",
      }}
    >
      <div
        style={{
          display: "flex",
          width: 520,
          fontWeight: 600,
          lineHeight: 1.15,
          fontSize: corpo(n, [[16, 54], [30, 46], [44, 39]], 34),
        }}
      >
        {n}
      </div>
      <div
        style={{
          display: "flex",
          fontFamily: SERIFA,
          fontWeight: 700,
          fontSize: 104,
        }}
      >
        {formatarPct(pct)}
      </div>
    </div>
  );
}

function Capa({ branding, agora }: { branding: TenantBranding; agora: Date }) {
  return (
    <div
      style={{
        position: "absolute",
        left: M,
        top: 570,
        width: L - M * 2,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        textAlign: "center",
      }}
    >
      <span style={{ fontSize: 38, color: CREME }}>{branding.nomeCampanha}</span>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          fontFamily: SERIFA,
          fontWeight: 700,
          fontSize: 158,
          lineHeight: 1.04,
          color: BRANCO,
          marginTop: 18,
        }}
      >
        <span>Quem está</span>
        <span>na frente?</span>
      </div>
      <span style={{ fontSize: 40, fontWeight: 600, color: "#f0c766", marginTop: 36 }}>
        {`Parcial de ${dataHoraLocal(agora)}`}
      </span>
    </div>
  );
}

function Duelo({ d, agora }: { d: Disputa; agora: Date }) {
  const titulo = cortar(d.subcategoria, 60);
  return (
    <>
      <div
        style={{
          position: "absolute",
          left: M,
          top: 390,
          width: L - M * 2,
          height: 296,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
        }}
      >
        <span style={{ fontSize: 34, color: CREME }}>
          {`Parcial de ${dataHoraLocal(agora)}`}
        </span>
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            fontFamily: SERIFA,
            fontWeight: 700,
            lineHeight: 1.08,
            marginTop: 8,
            color: BRANCO,
            fontSize: corpo(titulo, [[12, 128], [18, 100], [38, 84]], 72),
          }}
        >
          {titulo}
        </div>
      </div>
      <Placa nome={d.primeiro.nome} pct={d.primeiro.pct} lider topo={712} />
      <Placa nome={d.segundo.nome} pct={d.segundo.pct} lider={false} topo={928} />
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

  const img = new ImageResponse(
    (
      <div
        style={{
          width: L,
          height: A,
          display: "flex",
          position: "relative",
          fontFamily: TEXTO,
          fontWeight: 400,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={fundo(d ? { y: 64, escala: 1 } : { y: 90, escala: 1.4 })}
          alt=""
          width={L}
          height={A}
          style={{ position: "absolute", left: 0, top: 0 }}
        />
        {d ? <Duelo d={d} agora={agora} /> : <Capa branding={branding} agora={agora} />}
        <Rodape branding={branding} logo={logo} />
      </div>
    ),
    { width: L, height: A, fonts }
  );

  return sharp(Buffer.from(await img.arrayBuffer()))
    .jpeg({ quality: 92, chromaSubsampling: "4:4:4" })
    .toBuffer();
}
