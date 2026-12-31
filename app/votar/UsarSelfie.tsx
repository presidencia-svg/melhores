"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function UsarSelfie({ texto }: { texto: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function usar() {
    setErro(null);
    setLoading(true);
    try {
      const res = await fetch("/api/votante/usar-selfie", { method: "POST" });
      if (res.ok) {
        router.push("/votar/selfie");
        return;
      }
      setErro("Não foi possível continuar. Digite seu CPF de novo.");
    } catch {
      setErro("Erro de conexão. Tente novamente.");
    }
    setLoading(false);
  }

  return (
    <div className="mt-4 text-center">
      <button
        type="button"
        onClick={usar}
        disabled={loading}
        className="py-2 text-sm text-cdl-blue underline disabled:opacity-50"
      >
        {texto}
      </button>
      {erro && <p className="text-sm text-red-600 mt-1">{erro}</p>}
    </div>
  );
}
