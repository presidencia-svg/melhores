"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { FileText } from "lucide-react";

type Modelo = { nome: string; uso: string; texto: string; status: string | null; errado: boolean };

const ROTULO: Record<string, string> = {
  APPROVED: "Aprovado", PENDING: "Em análise", IN_APPEAL: "Em análise", REJECTED: "Recusado",
  PAUSED: "Pausado pela Meta", DISABLED: "Desativado pela Meta",
};

export function ModelosSection() {
  const [modelos, setModelos] = useState<Modelo[] | null>(null);
  const [criando, setCriando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/whatsapp/modelos", { cache: "no-store" });
      const d = await res.json();
      if (res.ok) setModelos(d.modelos);
      else if (res.status !== 403) setErro(d.error ?? "Não foi possível consultar a Meta");
    } catch {
      // tenta de novo no proximo ciclo
    }
  }, []);

  useEffect(() => {
    const primeira = setTimeout(carregar, 0);
    const id = setInterval(carregar, 60_000);
    return () => { clearTimeout(primeira); clearInterval(id); };
  }, [carregar]);

  async function criar() {
    setCriando(true);
    setErro(null);
    try {
      const res = await fetch("/api/admin/whatsapp/modelos", { method: "POST" });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "Falha ao criar");
      if (d.erros.length > 0) setErro(d.erros.join(" · "));
      await carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro inesperado");
    } finally {
      setCriando(false);
    }
  }

  if (!modelos && !erro) return null;
  const faltam = modelos?.filter((m) => !m.status || m.errado).length ?? 0;

  return (
    <Card className="mt-6">
      <CardContent>
        <div className="flex items-center gap-3 mb-2">
          <FileText className="w-5 h-5 text-cdl-blue" />
          <h2 className="font-display text-xl font-bold text-cdl-blue">Textos aprovados na Meta</h2>
        </div>
        <p className="text-sm text-muted mb-4">
          O incentivo e a parcial só saem quando o texto está aprovado. Criar aqui não envia nada a ninguém.
        </p>
        <ul className="divide-y divide-border border-y border-border">
          {(modelos ?? []).map((m) => (
            <li key={m.nome} className="py-3">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="font-medium">{m.uso}</span>
                <span className={m.errado ? "text-red-700 font-medium" : m.status === "APPROVED" ? "text-cdl-green font-medium" : "text-muted"}>
                  {m.errado ? "Prazo errado: não será enviado" : m.status ? ROTULO[m.status] ?? m.status : "Não existe"}
                </span>
              </div>
              <p className="mt-1 whitespace-pre-line text-xs text-muted">{m.texto}</p>
            </li>
          ))}
        </ul>
        {erro && <p className="mt-3 text-sm text-red-700">{erro}</p>}
        {faltam > 0 && (
          <Button className="mt-4" onClick={criar} loading={criando}>
            Criar ou corrigir {faltam === 1 ? "1 texto" : `${faltam} textos`}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
