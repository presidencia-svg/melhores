"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";

const assinar = (cb: () => void) => {
  const t = setInterval(cb, 1000);
  return () => clearInterval(t);
};
const agora = () => Math.floor(Date.now() / 1000);

// Contagem regressiva ate a abertura. No servidor (e no primeiro render) sai
// com tracos, para o HTML nao divergir do navegador.
export function Contagem({ alvo }: { alvo: string }) {
  const s = useSyncExternalStore(assinar, agora, () => 0);
  const falta = s ? Math.floor(new Date(alvo).getTime() / 1000) - s : null;

  if (falta !== null && falta <= 0) {
    return (
      <Link href="/votar" className="mda-btn mda-btn-ouro w-full">
        A votação abriu. Votar agora
      </Link>
    );
  }

  const partes: [string, number | null][] = [
    ["dias", falta === null ? null : Math.floor(falta / 86400)],
    ["horas", falta === null ? null : Math.floor((falta % 86400) / 3600)],
    ["min", falta === null ? null : Math.floor((falta % 3600) / 60)],
    ["seg", falta === null ? null : falta % 60],
  ];

  return (
    <div className="grid grid-cols-4 gap-2" role="timer" aria-live="off">
      {partes.map(([rotulo, v]) => (
        <div key={rotulo} className="rounded-xl bg-white/[0.07] px-1 py-3 text-center">
          <div className="mda-num text-3xl sm:text-4xl text-white">
            {v === null ? "--" : String(v).padStart(2, "0")}
          </div>
          <div className="mt-1 text-xs text-white/65">{rotulo}</div>
        </div>
      ))}
    </div>
  );
}
