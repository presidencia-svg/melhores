"use client";

import { useEffect, useRef } from "react";

const fmt = (n: number) => n.toLocaleString("pt-BR");

// O numero final ja vem no HTML; a subida so acontece quando entra na tela.
export function Contador({ valor, className }: { valor: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let quadro = 0;
    const obs = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        obs.disconnect();
        const t0 = performance.now();
        const passo = (t: number) => {
          const p = Math.min((t - t0) / 1400, 1);
          el.textContent = fmt(Math.round(valor * (1 - (1 - p) ** 4)));
          if (p < 1) quadro = requestAnimationFrame(passo);
        };
        quadro = requestAnimationFrame(passo);
      },
      { threshold: 0.4 }
    );
    obs.observe(el);
    return () => {
      obs.disconnect();
      cancelAnimationFrame(quadro);
      el.textContent = fmt(valor);
    };
  }, [valor]);

  return (
    <span ref={ref} className={className}>
      {fmt(valor)}
    </span>
  );
}
