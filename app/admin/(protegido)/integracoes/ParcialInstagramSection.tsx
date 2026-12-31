"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/Card";
import { Instagram } from "lucide-react";

type Estado =
  | { disponivel: false }
  | {
      disponivel: true;
      ligado: boolean;
      exemplo: boolean;
      slides: number;
      legenda: string;
      historico: { dia: string; valor: string }[];
    };

export function ParcialInstagramSection() {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [verPrevia, setVerPrevia] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/instagram/parcial", {
        cache: "no-store",
      });
      if (!res.ok) throw new Error();
      setEstado((await res.json()) as Estado);
    } catch {
      setErro("Não foi possível carregar a parcial do Instagram.");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void carregar();
  }, [carregar]);

  if (estado && !estado.disponivel) return null;

  async function alternar() {
    if (!estado?.disponivel || salvando) return;
    if (
      !estado.ligado &&
      !window.confirm(
        "Ligar a parcial automática? A partir de agora sai um post público por dia, às 18h, sem pedir confirmação."
      )
    ) {
      return;
    }
    setSalvando(true);
    setErro(null);
    try {
      const res = await fetch("/api/admin/instagram/parcial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ligado: !estado.ligado }),
      });
      if (!res.ok) throw new Error();
      await carregar();
    } catch {
      setErro("Não foi possível salvar. Tente de novo.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Card>
      <CardContent>
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
              <Instagram className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-cdl-blue">
                Parcial automática no Instagram
              </h2>
              <p className="text-xs text-muted mt-1 max-w-md leading-relaxed">
                Publica um carrossel por dia, às 18h, com até 9 das disputas
                mais apertadas. Mostra só percentuais. Entram categorias com
                pelo menos 30 votos entre os dois primeiros; Político do Ano
                fica fora. Só publica com a votação aberta e com 3 disputas ou
                mais.
              </p>
            </div>
          </div>
          {estado?.disponivel && (
            <button
              type="button"
              role="switch"
              aria-checked={estado.ligado}
              aria-label="Parcial automática no Instagram"
              onClick={alternar}
              disabled={salvando}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                estado.ligado ? "bg-green-600" : "bg-gray-300"
              } ${salvando ? "opacity-50" : ""}`}
            >
              <span
                className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                  estado.ligado ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          )}
        </div>

        {!estado && !erro && (
          <p className="text-sm text-muted mt-4">Carregando…</p>
        )}

        {estado?.disponivel && (
          <div className="mt-5 space-y-4">
            <button
              type="button"
              onClick={() => setVerPrevia((v) => !v)}
              className="text-sm font-medium text-cdl-blue underline underline-offset-4"
            >
              {verPrevia ? "Esconder prévia" : "Ver como fica o post"}
            </button>
            {verPrevia && (
              <>
                {estado.exemplo && (
                  <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 px-3 py-2">
                    Ainda não há votos suficientes. Os nomes e percentuais
                    abaixo são inventados, só para mostrar o visual.
                  </p>
                )}
                <div className="flex gap-3 overflow-x-auto pb-2">
                  {Array.from({ length: estado.slides }, (_, i) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={i}
                      src={`/api/admin/instagram/parcial/imagem?i=${i}`}
                      alt={i === 0 ? "Capa" : `Disputa ${i}`}
                      width={208}
                      height={260}
                      className="w-52 h-auto shrink-0 bg-navy-800/10"
                    />
                  ))}
                </div>
                <p className="text-xs whitespace-pre-line text-navy-800 bg-white border border-[rgba(10,42,94,0.15)] p-3">
                  {estado.legenda}
                </p>
              </>
            )}
            {estado.historico.length > 0 && (
              <ul className="text-xs text-muted space-y-1">
                {estado.historico.map((h) => (
                  <li key={h.dia} className="break-words">
                    {h.dia.split("-").reverse().join("/")}:{" "}
                    {h.valor.startsWith("https://") ? (
                      <a
                        href={h.valor}
                        target="_blank"
                        rel="noreferrer"
                        className="text-cdl-blue underline"
                      >
                        ver post
                      </a>
                    ) : h.valor.startsWith("ok:") ? (
                      "publicado"
                    ) : h.valor === "postando" ? (
                      "em andamento ou interrompido, confira no Instagram"
                    ) : (
                      h.valor
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {erro && <p className="mt-3 text-sm text-red-600">{erro}</p>}
      </CardContent>
    </Card>
  );
}
