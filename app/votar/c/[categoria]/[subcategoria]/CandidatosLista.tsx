"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Plus, Check, Lock } from "lucide-react";

type Candidato = {
  id: string;
  nome: string;
  descricao: string | null;
  foto_url: string | null;
};

type Props = {
  subcategoriaId: string;
  candidatos: Candidato[];
  votoAtual: string | null;
  sugestoesLigadas: boolean;
};

export function CandidatosLista({ subcategoriaId, candidatos, votoAtual, sugestoesLigadas }: Props) {
  const router = useRouter();
  const [busca, setBusca] = useState("");
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSugestao, setShowSugestao] = useState(false);
  const [novoNome, setNovoNome] = useState("");

  // Se ja votou nessa subcategoria, voto e DEFINITIVO — nao deixa trocar.
  const jaVotou = votoAtual !== null;
  const candidatoVotado = jaVotou
    ? candidatos.find((c) => c.id === votoAtual)
    : null;

  const filtrados = useMemo(() => {
    if (!busca) return candidatos;
    const termo = busca.toLowerCase();
    return candidatos.filter((c) => c.nome.toLowerCase().includes(termo));
  }, [busca, candidatos]);

  async function votar() {
    if (!selecionado) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/voto", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subcategoriaId, candidatoId: selecionado }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Falha ao registrar voto");
        setSubmitting(false);
        return;
      }
      router.push(`/votar/categorias#sub-${subcategoriaId}`);
    } catch {
      setError("Erro de conexão. Tente novamente.");
      setSubmitting(false);
    }
  }

  async function sugerir() {
    if (!novoNome.trim() || novoNome.trim().length < 3) {
      setError("Nome muito curto");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/sugerir-candidato", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subcategoriaId, nome: novoNome.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Falha ao sugerir candidato");
        setSubmitting(false);
        return;
      }

      // Registra voto na sequencia da sugestao, independente do modo:
      //   - Modo "livre": candidato ja entrou aprovado, voto conta direto.
      //   - Modo "aprovacao": candidato esta pendente. O voto fica
      //     gravado mas so' conta nas views de resultado quando admin
      //     aprovar (em /admin/sugestoes). Se admin rejeitar (delete),
      //     o CASCADE leva o voto junto.
      const votoRes = await fetch("/api/voto", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subcategoriaId, candidatoId: data.candidatoId }),
      });
      if (!votoRes.ok) {
        const errData = await votoRes.json().catch(() => ({}));
        setError(errData.error ?? "Falha ao registrar voto");
        setSubmitting(false);
        return;
      }
      if (data.pendente) {
        alert(
          `Seu voto em "${novoNome.trim()}" foi registrado! O candidato está em análise — quando aprovado, seu voto será contabilizado. Se rejeitado, o voto não conta.`
        );
      }
      router.push(`/votar/categorias#sub-${subcategoriaId}`);
    } catch {
      setError("Erro ao sugerir. Tente novamente.");
      setSubmitting(false);
    }
  }

  if (jaVotou) {
    return (
      <div className="flex flex-col gap-4">
        <div className="rounded-xl border-2 border-cdl-blue/30 bg-cdl-blue/5 p-5 flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-cdl-blue/10 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5 text-cdl-blue" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs uppercase tracking-wider font-semibold text-cdl-blue mb-1">
              Voto registrado
            </p>
            <p className="text-base font-display-bold text-navy-800">
              {candidatoVotado?.nome ?? "Candidato"}
            </p>
            <p className="text-xs text-muted mt-2">
              Você já votou nesta categoria. O voto é definitivo e não pode ser
              alterado.
            </p>
          </div>
        </div>

        <Link href={`/votar/categorias#sub-${subcategoriaId}`}>
          <Button variant="ghost" className="w-full">
            Voltar para outras categorias
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Input
        name="busca"
        placeholder="Buscar candidato..."
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        className="!h-11"
      />

      <div className="max-h-[420px] overflow-y-auto pr-1 -mr-1 flex flex-col gap-2">
        {filtrados.length === 0 && !busca && (
          <p className="p-6 text-center text-muted text-sm">
            {sugestoesLigadas
              ? "Ainda não há candidatos aqui. Seja a primeira pessoa a indicar um nome."
              : "Ainda não há candidatos nesta categoria."}
          </p>
        )}

        {filtrados.length === 0 && busca && (
          <div className="p-6 text-center text-muted text-sm">
            Nenhum candidato encontrado para “{busca}”.
            {sugestoesLigadas && (
              <>
                <br />
                <button
                  onClick={() => {
                    setShowSugestao(true);
                    setNovoNome(busca);
                  }}
                  className="mt-3 inline-flex items-center gap-1 text-cdl-blue font-semibold hover:underline"
                >
                  <Plus className="w-4 h-4" /> Sugerir “{busca}”
                </button>
              </>
            )}
          </div>
        )}

        {filtrados.map((c) => {
          const sel = selecionado === c.id;
          const inicial = c.nome.trim().charAt(0).toUpperCase();
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelecionado(c.id)}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl border-2 text-left transition-all ${
                sel
                  ? "border-cdl-blue bg-cdl-blue/5 ring-2 ring-cdl-blue/20"
                  : "border-border hover:border-cdl-blue/50 hover:bg-cdl-blue/5"
              }`}
            >
              <div
                className={`w-5 h-5 rounded-full border-2 shrink-0 flex items-center justify-center ${
                  sel ? "border-cdl-blue bg-cdl-blue" : "border-border"
                }`}
              >
                {sel && <Check className="w-3 h-3 text-white" />}
              </div>
              <CandidatoAvatar fotoUrl={c.foto_url} inicial={inicial} />
              <div className="flex-1 min-w-0">
                <div className="font-medium text-foreground truncate">{c.nome}</div>
                {c.descricao && (
                  <div className="text-xs text-muted truncate">{c.descricao}</div>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {sugestoesLigadas && !showSugestao && (filtrados.length > 0 || !busca) && (
        <button
          onClick={() => setShowSugestao(true)}
          className="text-sm text-cdl-blue hover:underline self-start inline-flex items-center gap-1"
        >
          <Plus className="w-4 h-4" />{" "}
          {filtrados.length > 0 ? "Não encontrei meu candidato" : "Indicar um nome"}
        </button>
      )}

      {showSugestao && (
        <div className="rounded-xl border-2 border-dashed border-cdl-blue/30 p-4 bg-cdl-blue/5">
          <p className="text-sm font-medium text-cdl-blue mb-2">Sugerir um candidato</p>
          <Input
            name="novoNome"
            placeholder="Nome do candidato"
            value={novoNome}
            onChange={(e) => setNovoNome(e.target.value)}
            className="!h-11"
          />
          <div className="flex gap-2 mt-3">
            <Button variant="ghost" size="sm" onClick={() => setShowSugestao(false)}>
              Cancelar
            </Button>
            <Button size="sm" onClick={sugerir} loading={submitting}>
              Sugerir e votar
            </Button>
          </div>
        </div>
      )}

      {error && <p className="text-sm text-red-600 font-medium">{error}</p>}

      {!showSugestao && (
        <Button onClick={votar} disabled={!selecionado} loading={submitting} size="lg">
          Confirmar voto
        </Button>
      )}
    </div>
  );
}

function CandidatoAvatar({
  fotoUrl,
  inicial,
}: {
  fotoUrl: string | null;
  inicial: string;
}) {
  const [erro, setErro] = useState(false);
  const placeholder = (
    <div className="w-11 h-11 rounded-full shrink-0 bg-cdl-blue/10 text-cdl-blue flex items-center justify-center font-display-bold">
      {inicial}
    </div>
  );
  if (!fotoUrl || erro) return placeholder;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={fotoUrl}
      alt=""
      loading="lazy"
      onError={() => setErro(true)}
      className="w-11 h-11 rounded-full object-cover shrink-0 border border-border bg-zinc-100"
    />
  );
}
