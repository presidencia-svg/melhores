import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { SafariAviso } from "@/components/voto/SafariAviso";
import { getCurrentTenant } from "@/lib/tenant/resolver";
import { getEdicaoStatus, formatarAberturaVotacao } from "@/lib/edicao-status";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { listarPatrocinadores } from "@/lib/patrocinadores";
import { PatrocinadoresSection } from "@/components/patrocinadores/PatrocinadoresSection";
import {
  getResumoEdicao,
  listarEdicoesComResultado,
} from "@/lib/resultados-publicos";
import { temaPublico } from "@/lib/fontes-publicas";
import { Contagem } from "@/components/home/Contagem";
import { Contador } from "@/components/home/Contador";
import { Horizonte } from "@/components/home/Horizonte";
import { ArrowRight } from "lucide-react";

export default async function Home() {
  const tenant = await getCurrentTenant();
  const status = await getEdicaoStatus(tenant.id);
  const edicao = status.status !== "sem_edicao" ? status.edicao : null;
  const [patrocinadores, edicoesComResultado, areas] = await Promise.all([
    edicao ? listarPatrocinadores(edicao.id) : Promise.resolve([]),
    listarEdicoesComResultado(tenant.id),
    edicao ? listarAreas(edicao.id) : Promise.resolve([]),
  ]);
  const temResultados = edicoesComResultado.length > 0;
  const cidade = tenant.nome.replace(/^CDL\s+/i, "");
  const ano = edicao?.ano ?? new Date().getFullYear();
  const dominio = tenant.dominio ?? "";
  const totalSub = areas.reduce((n, a) => n + a.subcategorias.length, 0);
  // Edicao anterior ja divulgada: rende a abertura e os graficos.
  const anterior = edicoesComResultado.find((e) => e.ano < ano) ?? null;
  const resumo = anterior ? await getResumoEdicao(anterior.id) : null;

  const aberta = status.status === "aberta";
  const naoIniciada = status.status === "nao_iniciada";
  // Texto do hero e do rodape seguem a janela de votacao da edicao.
  const chamada =
    status.status === "aberta"
      ? "A votação está aberta. Vote nas categorias que você conhece: leva menos de três minutos."
      : status.status === "nao_iniciada"
        ? `A votação começa em ${formatarAberturaVotacao(status.edicao.inicio_votacao)}. Prepare os seus favoritos.`
        : status.status === "encerrada"
          ? "A votação desta edição está encerrada. Obrigado a todos que participaram."
          : "Em breve, uma nova edição do prêmio.";
  const abertura =
    anterior && status.status !== "encerrada"
      ? `Depois do sucesso absoluto de ${anterior.ano}, agora é`
      : `Os melhores de ${cidade} são escolhidos por você`;

  return (
    <div className={`${temaPublico} flex flex-col flex-1 bg-white text-navy-900`}>
      <SafariAviso />

      <div className="mda-palco relative text-white">
        <header className="sticky top-0 z-20 px-3 pt-3 sm:px-6 sm:pt-5">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 rounded-full bg-white py-2 pl-5 pr-2 text-navy-900 shadow-lg shadow-black/20">
            <Logo variant="compact" />
            <nav className="flex items-center gap-1 text-sm font-medium">
              <Link href="/regulamento" className="hidden rounded-full px-4 py-2.5 hover:bg-navy-800/5 md:inline">
                Como funciona
              </Link>
              <Link href="/cadastrar" className="hidden rounded-full px-4 py-2.5 hover:bg-navy-800/5 md:inline">
                Para sua CDL
              </Link>
              <Link href="/admin/login" className="hidden rounded-full px-4 py-2.5 hover:bg-navy-800/5 sm:inline">
                Admin
              </Link>
              {aberta ? (
                <Link href="/votar" className="rounded-full bg-navy-800 px-5 py-2.5 text-white hover:bg-navy-900">
                  Votar
                </Link>
              ) : temResultados ? (
                <Link href="/resultados" className="rounded-full bg-navy-800 px-5 py-2.5 text-white hover:bg-navy-900">
                  Resultados
                </Link>
              ) : (
                <Link href="/regulamento" className="rounded-full bg-navy-800 px-5 py-2.5 text-white hover:bg-navy-900 md:hidden">
                  Como funciona
                </Link>
              )}
            </nav>
          </div>
        </header>

        <section className="mx-auto grid max-w-7xl gap-10 px-5 pb-12 pt-12 sm:px-8 sm:pt-16 lg:grid-cols-[1fr_25rem] lg:items-end lg:gap-12 lg:pb-16">
          <div className="min-w-0">
            <h1>
              <span
                className="mda-titulo mda-entra block max-w-3xl text-balance"
                style={{ fontSize: "clamp(1.75rem, 4.4vw, 3.4rem)", lineHeight: 1.04 }}
              >
                {abertura}
              </span>{" "}
              <Ano ano={ano} anterior={anterior?.ano ?? null} />
            </h1>
          </div>

          <div
            className="mda-entra flex flex-col gap-5"
            style={{ "--d": "350ms" } as React.CSSProperties}
          >
            <p className="text-lg leading-relaxed text-white/85">{chamada}</p>
            {naoIniciada && <Contagem alvo={status.edicao.inicio_votacao} />}
            <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
              {aberta && (
                <Link href="/votar" className="mda-btn mda-btn-ouro">
                  Quero votar agora <ArrowRight className="h-5 w-5" aria-hidden="true" />
                </Link>
              )}
              {temResultados && (
                <Link
                  href="/resultados"
                  className={`mda-btn ${aberta ? "mda-btn-claro" : "mda-btn-ouro"}`}
                >
                  Ver os campeões de {edicoesComResultado[0].ano}
                </Link>
              )}
              <Link href="/regulamento" className="mda-btn mda-btn-claro">
                Como funciona
              </Link>
            </div>
          </div>
        </section>

        {resumo && anterior && (
          <Horizonte categorias={resumo.categorias} ano={anterior.ano} />
        )}
      </div>

      {areas.length > 0 && (
        <div className="mda-letreiro" aria-hidden="true">
          <div>
            {[0, 1].map((k) => (
              <ul key={k}>
                {areas.flatMap((a) => a.subcategorias.slice(0, 4)).map((nome, i) => (
                  <li key={i} className="font-semibold">{nome}</li>
                ))}
              </ul>
            ))}
          </div>
        </div>
      )}

      {/* Numeros da edicao anterior */}
      {resumo && anterior && (
        <section className="py-20 sm:py-28">
          <div className="mx-auto grid max-w-7xl gap-14 px-5 sm:px-8 lg:grid-cols-2 lg:gap-20">
            <div>
              <h2
                className="mda-titulo mda-revela text-balance"
                style={{ fontSize: "clamp(2rem, 5vw, 3.75rem)", lineHeight: 1 }}
              >
                {cidade} votou em peso em {anterior.ano}
              </h2>
              <dl className="mt-10 grid gap-8 sm:mt-14">
                <div className="mda-revela flex flex-col-reverse justify-end gap-2">
                  <dt className="text-lg text-muted">votos válidos</dt>
                  <dd className="mda-num text-navy-800" style={{ fontSize: "clamp(3.75rem, 11vw, 7.5rem)" }}>
                    <Contador valor={resumo.votos} />
                  </dd>
                </div>
                <div className="grid grid-cols-2 gap-6">
                  <div className="mda-revela flex flex-col-reverse justify-end gap-2">
                    <dt className="text-muted">pessoas cadastradas para votar</dt>
                    <dd className="mda-num text-4xl sm:text-5xl"><Contador valor={resumo.participantes} /></dd>
                  </div>
                  <div className="mda-revela flex flex-col-reverse justify-end gap-2">
                    <dt className="text-muted">categorias com campeão</dt>
                    <dd className="mda-num text-4xl sm:text-5xl"><Contador valor={resumo.categorias.length} /></dd>
                  </div>
                </div>
              </dl>
            </div>

            <figure className="rounded-3xl bg-[var(--papel)] p-6 sm:p-9">
              <figcaption className="text-lg font-semibold">
                As categorias mais votadas de {anterior.ano}
              </figcaption>
              <ol className="mt-7 grid gap-4">
                {resumo.categorias.slice(0, 8).map((c, i) => (
                  <li key={c.nome}>
                    <div className="mb-1.5 flex items-baseline justify-between gap-4">
                      <span className="font-medium">{c.nome}</span>
                      <span className="tabular-nums text-muted">{c.votos.toLocaleString("pt-BR")}</span>
                    </div>
                    <div className="h-3 overflow-hidden rounded-full bg-navy-800/10">
                      <div
                        className={`mda-barra h-full rounded-full ${i === 0 ? "bg-gold-500" : "bg-navy-800"}`}
                        style={{ width: `${(c.votos / resumo.categorias[0].votos) * 100}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ol>
              <Link href="/resultados" className="mda-btn mda-btn-marca mt-9 w-full">
                Ver os campeões
              </Link>
            </figure>
          </div>
        </section>
      )}

      {/* Areas da edicao atual */}
      {areas.length > 0 && (
        <section className="bg-[var(--papel)] py-20 sm:py-28">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <h2
              className="mda-titulo mda-revela max-w-3xl text-balance"
              style={{ fontSize: "clamp(2rem, 5vw, 3.75rem)", lineHeight: 1 }}
            >
              {totalSub} categorias em disputa em {ano}
            </h2>
            <ul className="mt-10 sm:mt-14">
              {areas.map((a) => (
                <li key={a.id} className="mda-area grid gap-x-8 gap-y-1 py-5 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)_auto] md:items-center">
                  <h3 className="mda-titulo" style={{ fontSize: "clamp(1.5rem, 3.2vw, 2.5rem)", lineHeight: 1.05 }}>
                    {a.nome}
                  </h3>
                  <p className="line-clamp-2 text-muted">{a.subcategorias.slice(0, 5).join(", ")}</p>
                  <p className="mda-num hidden w-14 text-right text-3xl text-navy-800 md:block">
                    {a.subcategorias.length}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* Como participar */}
      <section className="py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <h2
            className="mda-titulo mda-revela max-w-3xl text-balance"
            style={{ fontSize: "clamp(2rem, 5vw, 3.75rem)", lineHeight: 1 }}
          >
            Um voto por pessoa, em três passos
          </h2>
          <ol className="mt-10 grid gap-10 sm:mt-14 md:grid-cols-3">
            <Passo
              n={1}
              titulo="Identifique-se"
              texto="Informe seu CPF e tire uma selfie. Quem votou na edição passada não precisa de outra foto. Garantimos um voto único por pessoa, com validação oficial."
            />
            <Passo
              n={2}
              titulo="Escolha as categorias"
              texto={
                areas.length
                  ? `São ${totalSub} subcategorias em ${areas.length} áreas. Vote apenas nas que você conhece.`
                  : "Vote apenas nas que você conhece. Não precisa votar em todas."
              }
            />
            <Passo
              n={3}
              titulo="Receba os campeões"
              texto="Deixe seu WhatsApp e saiba quem ganhou antes do anúncio público."
            />
          </ol>
          <Link href={aberta ? "/votar" : "/regulamento"} className="mda-btn mda-btn-marca mt-12 w-full sm:w-auto">
            {aberta ? "Começar votação" : "Entenda as regras"}
          </Link>
        </div>
      </section>

      <PatrocinadoresSection
        patrocinadores={patrocinadores}
        variante="claro"
        titulo="Patrocinadores oficiais"
      />

      {/* Para outras CDLs */}
      <section className="mda-palco py-16 text-white sm:py-24">
        <div className="mx-auto grid max-w-7xl gap-8 px-5 sm:px-8 lg:grid-cols-[1fr_auto] lg:items-end">
          <div className="max-w-2xl">
            <h2 className="mda-titulo text-balance" style={{ fontSize: "clamp(1.75rem, 4vw, 3rem)", lineHeight: 1.04 }}>
              Sua CDL também pode ter o seu Melhores do Ano
            </h2>
            <p className="mt-5 text-lg leading-relaxed text-white/80">
              Votação 100% online, validação por CPF e selfie, painel
              administrativo e troféus. Pronta para rodar em até 24h, com 14
              dias de avaliação grátis.
            </p>
          </div>
          <div className="flex flex-col gap-3">
            <Link href="/cadastrar" className="mda-btn mda-btn-ouro">
              Quero para minha cidade
            </Link>
            <p className="text-center text-sm text-white/65">
              Sem cartão. Cancele quando quiser.
            </p>
          </div>
        </div>
      </section>

      <footer className="mt-auto bg-[var(--noite)] py-10 text-white/75">
        <div className="mx-auto flex max-w-7xl flex-col items-center gap-6 px-5 text-center sm:px-8 md:flex-row md:justify-between">
          <div className="rounded-2xl bg-white px-4 py-2">
            <Logo variant="compact" />
          </div>
          <nav className="flex flex-wrap justify-center gap-x-6 gap-y-3 text-sm">
            <Link href="/regulamento" className="hover:text-white">Como funciona</Link>
            {temResultados && <Link href="/resultados" className="hover:text-white">Resultados</Link>}
            <Link href="/cadastrar" className="hover:text-white">Para sua CDL</Link>
            <Link href="/termos" className="hover:text-white">Termos</Link>
            <Link href="/privacidade" className="hover:text-white">Privacidade</Link>
            <Link href="/admin/login" className="hover:text-white">Admin</Link>
          </nav>
          <p className="text-sm text-white/60">
            © {new Date().getFullYear()} {tenant.nome}
            {dominio ? <span className="block">{dominio}</span> : null}
          </p>
        </div>
      </footer>
    </div>
  );
}

type Area = { id: string; nome: string; subcategorias: string[] };

async function listarAreas(edicaoId: string): Promise<Area[]> {
  const { data } = await createSupabaseAdminClient()
    .from("categorias")
    .select("id, nome, subcategorias(nome, ordem, ativa)")
    .eq("edicao_id", edicaoId)
    .eq("ativa", true);
  return (data ?? [])
    .map((c) => ({
      id: String(c.id),
      nome: String(c.nome),
      subcategorias: (c.subcategorias ?? [])
        .filter((s) => s.ativa !== false)
        .sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0))
        .map((s) => String(s.nome)),
    }))
    .filter((a) => a.subcategorias.length > 0)
    .sort((a, b) => b.subcategorias.length - a.subcategorias.length);
}

// Ano da edicao em destaque. Quando so o ultimo digito muda em relacao a
// edicao anterior, ele gira de um para o outro.
function Ano({ ano, anterior }: { ano: number; anterior: number | null }) {
  const gira = anterior !== null && Math.floor(anterior / 10) === Math.floor(ano / 10);
  const texto = String(ano);
  return (
    <span className="mt-4 block">
      <span className="sr-only">{texto}</span>
      <span className="mda-ano" aria-hidden="true">
        {gira ? (
          <>
            {texto.slice(0, -1)}
            <span className="mda-digito">
              <span>
                <i>{anterior % 10}</i>
                <i>{ano % 10}</i>
              </span>
            </span>
          </>
        ) : (
          texto
        )}
      </span>
    </span>
  );
}

function Passo({ n, titulo, texto }: { n: number; titulo: string; texto: string }) {
  return (
    <li className="mda-revela border-t-4 border-navy-800 pt-6">
      <span className="mda-num text-6xl text-gold-500" aria-hidden="true">{n}</span>
      <h3 className="mda-titulo mt-5 text-2xl">{titulo}</h3>
      <p className="mt-3 text-lg leading-relaxed text-muted">{texto}</p>
    </li>
  );
}
