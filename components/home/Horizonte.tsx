"use client";

import { useEffect, useMemo, useState } from "react";

type Categoria = { nome: string; votos: number };

// Uma barra por categoria votada: a mais votada no centro e as demais se
// alternando para os lados. A leitura passeia sozinha pelas barras e segue o
// ponteiro ou o dedo quando a pessoa interage.
export function Horizonte({ categorias, ano }: { categorias: Categoria[]; ano: number }) {
  const barras = useMemo(() => {
    const esq: Categoria[] = [];
    const dir: Categoria[] = [];
    categorias.forEach((c, i) => (i % 2 ? esq : dir).push(c));
    return [...esq.reverse(), ...dir];
  }, [categorias]);
  const max = categorias[0]?.votos ?? 1;
  const centro = Math.floor(categorias.length / 2);
  const [foco, setFoco] = useState(centro);
  const [manual, setManual] = useState(false);

  useEffect(() => {
    if (manual || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setFoco((f) => (f + 7) % barras.length), 2200);
    return () => clearInterval(t);
  }, [manual, barras.length]);

  const atual = barras[foco] ?? barras[0];
  if (!atual) return null;

  function apontar(e: React.PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.floor(((e.clientX - r.left) / r.width) * barras.length);
    setManual(true);
    setFoco(Math.max(0, Math.min(barras.length - 1, i)));
  }

  return (
    <figure className="relative">
      <figcaption className="mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-x-8 gap-y-2 px-5 pb-4 sm:px-8">
        <p className="text-sm text-white/65">
          Cada barra é uma categoria de {ano}. A altura é o total de votos.
        </p>
        <p className="min-h-7 text-base text-white" aria-hidden="true">
          <span className="font-semibold">{atual.nome}</span>{" "}
          <span className="text-gold-400 tabular-nums">
            {atual.votos.toLocaleString("pt-BR")} votos
          </span>
        </p>
      </figcaption>
      <div
        className="mda-horizonte"
        role="img"
        aria-label={`Votos por categoria em ${ano}. A mais votada foi ${categorias[0].nome}, com ${categorias[0].votos.toLocaleString("pt-BR")} votos.`}
        onPointerMove={apontar}
        onPointerDown={apontar}
        onPointerLeave={() => setManual(false)}
      >
        {barras.map((b, i) => (
          <span
            key={`${b.nome}-${i}`}
            data-foco={i === foco || undefined}
            style={{
              height: `${Math.max(3, (b.votos / max) * 100)}%`,
              animationDelay: `${500 + Math.abs(i - centro) * 14}ms`,
            }}
          />
        ))}
      </div>
    </figure>
  );
}
