"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/Card";
import { Megaphone, Upload } from "lucide-react";

type Estado = {
  ligado: boolean;
  cap_dia: number;
  pausa: string | null;
  testado: boolean;
  numeros: Record<"total" | "fila" | "enviados" | "entregues" | "lidos" | "falhas" | "sairam" | "hoje", number>;
  modelo: {
    texto: string; rodape: string | null; botoes: { type: string; text: string }[];
    situacao: string; qualidade: string; problema: string | null;
  } | null;
  modelo_erro: string | null;
};

const BOTAO =
  "rounded bg-cdl-blue text-white px-3 py-1.5 text-xs font-medium hover:bg-cdl-blue-dark transition-colors disabled:opacity-40 disabled:cursor-not-allowed";
const CAMPO =
  "rounded border border-[rgba(10,42,94,0.2)] bg-white px-2 py-1 text-sm text-navy-800 focus:border-cdl-blue focus:outline-none focus:ring-1 focus:ring-cdl-blue";

export function ConviteSection() {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [cap, setCap] = useState("");
  const [fone, setFone] = useState("");
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/convite", { cache: "no-store" });
      if (!res.ok) return;
      const d = (await res.json()) as Estado;
      setEstado(d);
      setCap((p) => (p === "" ? String(d.cap_dia) : p));
    } catch {
      // tenta de novo no proximo ciclo
    }
  }, []);

  useEffect(() => {
    const primeira = setTimeout(carregar, 0);
    const id = setInterval(carregar, 30_000);
    return () => { clearTimeout(primeira); clearInterval(id); };
  }, [carregar]);

  async function enviar(acao: string, url: string, body: string, sucesso: (d: Record<string, number>) => string) {
    setOcupado(acao);
    setErro(null);
    setAviso(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": acao === "importar" ? "text/csv" : "application/json" },
        body,
      });
      const d = await res.json();
      if (res.ok) setAviso(sucesso(d));
      else setErro(d.error ?? "Falha ao salvar");
      await carregar();
    } catch {
      setErro("Erro de conexão");
    } finally {
      setOcupado(null);
    }
  }

  if (!estado) {
    return (
      <Card className="mt-6"><CardContent><p className="text-sm text-muted">Carregando…</p></CardContent></Card>
    );
  }

  const n = estado.numeros;
  const capNum = Number(cap);

  function alternar() {
    if (!estado) return;
    const ligar = !estado.ligado;
    if (ligar && !window.confirm(
      `Ligar o convite para votar? Vai enviar até ${estado.cap_dia} mensagens por dia, das 9h às 20h, para ${n.fila.toLocaleString("pt-BR")} pessoas na fila.`
    )) return;
    enviar("ligar", "/api/admin/convite", JSON.stringify({ ligado: ligar }), () => (ligar ? "Convite ligado." : "Convite desligado."));
  }

  async function importar(arquivo: File) {
    const texto = await arquivo.text();
    await enviar("importar", "/api/admin/convite/importar", texto, (d) =>
      `${d.total!.toLocaleString("pt-BR")} contatos no arquivo, ${d.novos!.toLocaleString("pt-BR")} novos na lista. ${d.sem_nome} sem nome válido recebem saudação sem nome.`
    );
  }

  return (
    <Card className="mt-6">
      <CardContent>
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${estado.ligado ? "bg-green-600/15" : "bg-gray-200"}`}>
              <Megaphone className={`w-5 h-5 ${estado.ligado ? "text-green-700" : "text-gray-500"}`} />
            </div>
            <div>
              <h2 className="font-display-bold text-navy-800 text-lg leading-tight">Convite para votar</h2>
              <p className="text-xs text-muted mt-1 max-w-md">
                Convida quem participou do Natal de Prêmios e do Liquida Aju, mora em Aracaju e autorizou
                divulgação, e depois quem votou em 2025 com WhatsApp confirmado (DDD 79, cidade não informada). Só das 9h às 20h, com a votação aberta, uma vez por pessoa. Quem já votou ou
                pediu para sair não recebe.
              </p>
            </div>
          </div>
          <button
            onClick={alternar}
            disabled={ocupado !== null}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${estado.ligado ? "bg-green-600" : "bg-gray-300"}`}
            aria-label={estado.ligado ? "Desligar convite" : "Ligar convite"}
          >
            <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${estado.ligado ? "translate-x-6" : "translate-x-1"}`} />
          </button>
        </div>

        {estado.pausa && !estado.ligado && (
          <p className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">Pausado sozinho: {estado.pausa}.</p>
        )}

        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
          {([
            ["na lista", n.total], ["na fila", n.fila], ["hoje", n.hoje], ["enviados", n.enviados],
            ["entregues", n.entregues], ["lidos", n.lidos], ["falhas", n.falhas], ["saíram", n.sairam],
          ] as const).map(([rotulo, valor]) => (
            <div key={rotulo} className="rounded-md bg-cream-100 py-2">
              <p className="kicker text-muted" style={{ fontSize: 9 }}>{rotulo}</p>
              <p className="font-display-bold text-navy-800 text-lg">{valor.toLocaleString("pt-BR")}</p>
            </div>
          ))}
        </div>

        <div className="mt-4 flex items-center gap-3 flex-wrap text-sm">
          <label className={`${BOTAO} inline-flex items-center gap-1.5 cursor-pointer ${ocupado ? "opacity-40 pointer-events-none" : ""}`}>
            <Upload className="w-3.5 h-3.5" />
            {ocupado === "importar" ? "Importando…" : "Importar lista (CSV)"}
            <input
              type="file" accept=".csv,text/csv" className="sr-only"
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) importar(f); }}
            />
          </label>
          <label htmlFor="convite-cap" className="text-navy-800 font-medium">Limite por dia:</label>
          <input id="convite-cap" type="number" min={0} max={2000} step={50} value={cap}
            onChange={(e) => setCap(e.target.value)} className={`${CAMPO} w-24`} />
          <button
            className={BOTAO}
            disabled={ocupado !== null || cap === "" || !Number.isInteger(capNum) || capNum < 0 || capNum > 2000 || capNum === estado.cap_dia}
            onClick={() => enviar("cap", "/api/admin/convite", JSON.stringify({ cap_dia: capNum }), () => "Limite salvo.")}
          >
            Salvar
          </button>
        </div>

        <div className="mt-5 border-t border-[rgba(10,42,94,0.1)] pt-4">
          <p className="text-sm font-medium text-navy-800">Mensagem que a pessoa recebe</p>
          {estado.modelo ? (
            <>
              <div className="mt-2 max-w-md rounded-md bg-cream-100 px-3 py-2 text-sm text-navy-800 whitespace-pre-wrap">
                {estado.modelo.texto.replace(/\{\{[^}]+\}\}/, "Maria")}
                {estado.modelo.rodape && <span className="block mt-2 text-xs text-muted">{estado.modelo.rodape}</span>}
              </div>
              <div className="mt-2 flex gap-2 flex-wrap">
                {estado.modelo.botoes.map((b) => (
                  <span key={b.text} className="rounded border border-[rgba(10,42,94,0.2)] px-3 py-1 text-xs text-navy-800">{b.text}</span>
                ))}
              </div>
              {estado.modelo.problema && <p className="mt-2 text-sm text-red-600">Atenção: {estado.modelo.problema}.</p>}
            </>
          ) : (
            <p className="mt-1 text-sm text-red-600">Não foi possível ler o modelo na Meta: {estado.modelo_erro}</p>
          )}

          <div className="mt-4 flex items-center gap-3 flex-wrap text-sm">
            <label htmlFor="convite-teste" className="text-navy-800 font-medium">Enviar teste para:</label>
            <input id="convite-teste" type="tel" value={fone} placeholder="79 99999-9999"
              onChange={(e) => setFone(e.target.value)} className={`${CAMPO} w-40`} />
            <button className={BOTAO} disabled={ocupado !== null || fone.trim() === ""}
              onClick={() => enviar("teste", "/api/admin/convite/teste", JSON.stringify({ telefone: fone }), () =>
                "Teste enviado. No celular, toque em “Sair da lista”.")}>
              {ocupado === "teste" ? "Enviando…" : "Enviar teste"}
            </button>
          </div>
          <p className={`mt-2 text-xs ${estado.testado ? "text-green-700" : "text-muted"}`}>
            {estado.testado
              ? "Botão Sair da lista testado e funcionando."
              : "O convite só pode ser ligado depois que alguém tocar em Sair da lista em uma mensagem de teste."}
          </p>
        </div>

        {aviso && <p className="mt-3 text-sm text-green-700">{aviso}</p>}
        {erro && <p className="mt-3 text-sm text-red-600">{erro}</p>}
      </CardContent>
    </Card>
  );
}
