import type { NextConfig } from "next";

const securityHeaders = [
  // Bloqueia que o site seja embedado em iframe (clickjacking)
  { key: "X-Frame-Options", value: "DENY" },
  // Bloqueia MIME-sniffing (XSS via tipo errado)
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Não envia URL completa em cross-origin
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Permissões de APIs sensíveis
  {
    key: "Permissions-Policy",
    value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=()",
  },
];

const nextConfig: NextConfig = {
  // O anti-robo (Cloudflare Turnstile) so esta autorizado em
  // votar.cdlaju.com.br. No dominio raiz ele falha (erro 110200) e ninguem
  // passa do CPF, entao a votacao segue para o dominio que funciona.
  // Pode sair quando melhoresdoano.app.br for autorizado no Cloudflare.
  async redirects() {
    return [
      {
        source: "/votar/:path*",
        has: [{ type: "host", value: "(?:www\\.)?melhoresdoano\\.app\\.br" }],
        destination: "https://votar.cdlaju.com.br/votar/:path*",
        permanent: false,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
