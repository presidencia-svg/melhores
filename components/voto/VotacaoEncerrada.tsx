import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { tryGetCurrentTenant } from "@/lib/tenant/resolver";
import { temaPublico } from "@/lib/fontes-publicas";

type Props = {
  fimVotacao: string;
  nomeEdicao: string;
};

// Pagina mostrada em qualquer URL de /votar quando a votacao ja encerrou.
// fim_votacao da edicao ativa e o controle.
export async function VotacaoEncerrada({ fimVotacao, nomeEdicao }: Props) {
  const fim = new Date(fimVotacao);
  const fimFormatado = fim.toLocaleString("pt-BR", {
    timeZone: "America/Maceio",
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const tenant = await tryGetCurrentTenant();
  const cidade = tenant?.nome.replace(/^CDL\s+/i, "");

  return (
    <div className={`${temaPublico} mda-palco flex min-h-screen flex-1 flex-col text-white`}>
      <header className="px-3 pt-3 sm:px-6 sm:pt-5">
        <Link href="/" className="inline-flex rounded-full bg-white px-5 py-2">
          <Logo variant="compact" />
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-5 py-14 sm:px-8">
        <p className="mda-entra text-lg text-gold-400">{nomeEdicao}</p>
        <h1
          className="mda-titulo mda-entra mt-4 text-balance"
          style={{ fontSize: "clamp(2.4rem, 8vw, 5rem)", lineHeight: 1 }}
        >
          A votação está encerrada
        </h1>
        <p className="mda-entra mt-6 max-w-xl text-lg leading-relaxed text-white/85">
          Encerrou em {fimFormatado}. Obrigado a todos que participaram. Em
          breve divulgaremos os melhores{cidade ? ` de ${cidade}` : ""} eleitos
          por você.
        </p>
        <div className="mt-8">
          <Link href="/" className="mda-btn mda-btn-ouro">
            Página inicial
          </Link>
        </div>
      </main>
    </div>
  );
}
