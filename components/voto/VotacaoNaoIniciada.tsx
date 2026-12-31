import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { Contagem } from "@/components/home/Contagem";
import { formatarAberturaVotacao } from "@/lib/edicao-status";
import { temaPublico } from "@/lib/fontes-publicas";

type Props = {
  inicioVotacao: string;
  nomeEdicao: string;
};

// Pagina mostrada em qualquer URL de /votar antes de inicio_votacao.
export function VotacaoNaoIniciada({ inicioVotacao, nomeEdicao }: Props) {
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
          A votação começa em {formatarAberturaVotacao(inicioVotacao)}
        </h1>
        <p className="mda-entra mt-6 max-w-xl text-lg leading-relaxed text-white/85">
          Anote na agenda e volte aqui para escolher os seus favoritos. É gratuito, online e leva
          poucos minutos.
        </p>
        <div className="mda-entra mt-8 max-w-md">
          <Contagem alvo={inicioVotacao} />
        </div>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link href="/regulamento" className="mda-btn mda-btn-ouro">
            Veja como funciona
          </Link>
          <Link href="/" className="mda-btn mda-btn-claro">
            Página inicial
          </Link>
        </div>
      </main>
    </div>
  );
}
