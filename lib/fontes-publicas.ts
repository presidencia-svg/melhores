import { Archivo, Onest } from "next/font/google";

// Tipografia das paginas publicas (home e votacao). Fica fora do layout raiz
// para o admin, as placas e os certificados seguirem com Fraunces/Sora.
const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  axes: ["wdth"],
  display: "swap",
});

const onest = Onest({
  variable: "--font-onest",
  subsets: ["latin"],
  display: "swap",
});

// Aplicar no container da pagina; o CSS correspondente esta em globals.css (.mda).
export const temaPublico = `mda ${archivo.variable} ${onest.variable}`;
