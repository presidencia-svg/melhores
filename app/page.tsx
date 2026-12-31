import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/Button";
import { TrophyMark, LaurelHalf, SmallCaps, Divider } from "@/components/brand/Marks";
import { SafariAviso } from "@/components/voto/SafariAviso";
import { getCurrentTenant } from "@/lib/tenant/resolver";
import { getEdicaoStatus, formatarDiaVotacao } from "@/lib/edicao-status";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { listarPatrocinadores } from "@/lib/patrocinadores";
import { PatrocinadoresSection } from "@/components/patrocinadores/PatrocinadoresSection";
import { listarEdicoesComResultado } from "@/lib/resultados-publicos";

export default async function Home() {
  const tenant = await getCurrentTenant();
  const status = await getEdicaoStatus(tenant.id);
  const edicao = status.status !== "sem_edicao" ? status.edicao : null;
  const [patrocinadores, edicoesComResultado, totais] = await Promise.all([
    edicao ? listarPatrocinadores(edicao.id) : Promise.resolve([]),
    listarEdicoesComResultado(tenant.id),
    edicao ? contarCategorias(edicao.id) : Promise.resolve(null),
  ]);
  const temResultados = edicoesComResultado.length > 0;
  const cidade = tenant.nome.replace(/^CDL\s+/i, "");
  const ano = edicao?.ano ?? new Date().getFullYear();
  const dominio = tenant.dominio ?? "";
  const kicker = `${tenant.nome.toLowerCase()} · edição ${ano}`;

  const aberta = status.status === "aberta";
  // Texto do hero e do rodape seguem a janela de votacao da edicao.
  const textos =
    status.status === "aberta"
      ? {
          hero: "A votação oficial está aberta. Vote nas categorias que você conhece — leva menos de três minutos.",
          selo: "aberta para votação",
        }
      : status.status === "nao_iniciada"
        ? {
            hero: `A votação começa em ${formatarDiaVotacao(status.edicao.inicio_votacao)} e vai até ${formatarDiaVotacao(status.edicao.fim_votacao)}. Prepare os seus favoritos.`,
            selo: `votação a partir de ${formatarDiaVotacao(status.edicao.inicio_votacao)}`,
          }
        : status.status === "encerrada"
          ? {
              hero: "A votação desta edição está encerrada. Obrigado a todos que participaram.",
              selo: "votação encerrada",
            }
          : { hero: "Em breve, uma nova edição do prêmio.", selo: "em breve" };

  return (
    <div className="flex flex-col flex-1">
      <SafariAviso />
      {/* Header */}
      <header className="border-b border-[rgba(10,42,94,0.12)] bg-cream-100/70 backdrop-blur sticky top-0 z-10">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 sm:px-6 py-3">
          <Logo />
          <div className="flex items-center gap-4 sm:gap-5 text-sm text-navy-800/60">
            {temResultados && (
              <Link href="/resultados" className="hover:text-navy-800 font-medium text-navy-800/80">
                Resultados
              </Link>
            )}
            <Link href="/regulamento" className="hover:text-navy-800 hidden sm:inline">
              Como funciona
            </Link>
            <Link
              href="/cadastrar"
              className="hover:text-navy-800 hidden sm:inline"
            >
              Para sua CDL
            </Link>
            <Link
              href="/admin/login"
              className="kicker text-navy-800/40 hover:text-navy-800"
              style={{ fontSize: 9 }}
            >
              admin
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden gradient-cdl-hero text-cream-100">
        <div className="grain" />
        {/* laurel decorations */}
        <div className="absolute left-0 bottom-0 opacity-15 hidden lg:block">
          <LaurelHalf size={220} color="#d4a537" />
        </div>
        <div className="absolute right-0 top-12 opacity-15 hidden lg:block">
          <LaurelHalf size={220} color="#d4a537" flip />
        </div>

        <div className="relative mx-auto max-w-5xl px-4 sm:px-6 py-16 sm:py-24 md:py-32">
          <div className="flex flex-col items-center text-center gap-5 sm:gap-6 animate-fade-in">
            <SmallCaps color="#d4a537" size={11}>
              {kicker}
            </SmallCaps>

            <h1 className="font-display text-cream-100 max-w-4xl text-balance">
              <span
                style={{
                  fontSize: "clamp(40px, 11vw, 96px)",
                  lineHeight: 0.95,
                  fontWeight: 300,
                  display: "block",
                }}
              >
                Os melhores
              </span>
              <span
                className="text-gold-400 block"
                style={{
                  fontSize: "clamp(56px, 14vw, 132px)",
                  lineHeight: 0.85,
                  fontWeight: 800,
                }}
              >
                de {cidade}
              </span>
            </h1>

            <div className="flex items-center gap-3 sm:gap-4 text-cream-100/80">
              <Divider width={20} color="#d4a537" />
              <span
                className="font-display italic"
                style={{ fontSize: "clamp(15px, 4vw, 22px)", fontWeight: 400 }}
              >
                são escolhidos por você
              </span>
              <Divider width={20} color="#d4a537" />
            </div>

            <p className="max-w-xl text-cream-100/75 text-sm sm:text-base md:text-lg leading-relaxed mt-2 px-2">
              {textos.hero}
            </p>

            <div className="flex flex-col sm:flex-row gap-3 mt-4 sm:mt-6 w-full sm:w-auto">
              {aberta && (
                <Link href="/votar" className="w-full sm:w-auto">
                  <Button variant="gold" size="lg" className="w-full sm:w-auto px-8 sm:px-10">
                    Quero votar agora
                  </Button>
                </Link>
              )}
              {temResultados && (
                <Link href="/resultados" className="w-full sm:w-auto">
                  <Button
                    size="lg"
                    variant="outline"
                    className="w-full sm:w-auto border-gold-400/60 text-gold-400 hover:bg-gold-400 hover:text-navy-900"
                  >
                    Resultados anteriores
                  </Button>
                </Link>
              )}
              <Link href="/regulamento" className="w-full sm:w-auto">
                <Button
                  size="lg"
                  variant="outline"
                  className="w-full sm:w-auto border-cream-100/40 text-cream-100 hover:bg-cream-100 hover:text-navy-800"
                >
                  Como funciona
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Como funciona */}
      <section className="bg-cream-100 py-16 sm:py-24">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="text-center mb-10 sm:mb-16">
            <SmallCaps color="var(--gold-700)" size={11}>
              participação
            </SmallCaps>
            <h2
              className="font-display text-navy-800 mt-3"
              style={{ fontSize: "clamp(30px, 7vw, 56px)", lineHeight: 1, fontWeight: 300 }}
            >
              Simples, rápido <span className="font-display-bold">e seguro.</span>
            </h2>
            <p className="text-muted text-sm sm:text-base mt-4 max-w-md mx-auto">
              Em três passos você participa do prêmio mais tradicional do comércio sergipano.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8 sm:gap-10">
            <Step
              num="01"
              title="Identifique-se"
              text="Informe seu CPF e tire uma selfie. Garantimos um voto único por pessoa, com validação oficial."
            />
            <Step
              num="02"
              title="Escolha as categorias"
              text={
                totais
                  ? `Vote apenas nas que você conhece. São ${totais.subcategorias} subcategorias em ${totais.categorias} áreas — não precisa votar em todas.`
                  : "Vote apenas nas que você conhece — não precisa votar em todas."
              }
            />
            <Step
              num="03"
              title="Receba os campeões"
              text="Quer saber em primeira mão quem ganhou? Deixe seu WhatsApp e seja avisado antes do anúncio público."
            />
          </div>
        </div>
      </section>

      {/* Patrocinadores (se houver) */}
      <PatrocinadoresSection
        patrocinadores={patrocinadores}
        variante="claro"
        titulo="Patrocinadores oficiais"
      />

      {/* CTA editorial */}
      <section className="bg-cream-200 py-16 sm:py-24 relative overflow-hidden">
        <div className="absolute inset-0 opacity-[0.04]">
          <div className="grain" />
        </div>
        <div className="relative mx-auto max-w-3xl px-4 sm:px-6 text-center">
          <div className="flex justify-center mb-5 sm:mb-6">
            <TrophyMark size={56} color="var(--navy-800)" />
          </div>

          <SmallCaps color="var(--gold-700)" size={11}>
            edição {ano} · {textos.selo}
          </SmallCaps>

          <h2
            className="font-display text-navy-800 mt-3 sm:mt-4 text-balance"
            style={{ fontSize: "clamp(30px, 7vw, 56px)", lineHeight: 1, fontWeight: 300 }}
          >
            Você decide quem
            <br />
            <span className="font-display-bold">faz a diferença</span>
            <br />
            em {cidade}.
          </h2>

          <div className="mt-6 sm:mt-8 flex justify-center">
            <Link href={aberta ? "/votar" : "/regulamento"} className="w-full sm:w-auto">
              <Button variant="primary" size="lg" className="w-full sm:w-auto px-8 sm:px-10">
                {aberta ? "Começar votação" : "Como funciona"}
              </Button>
            </Link>
          </div>

          {dominio ? (
            <p className="text-xs text-muted mt-6 font-mono">{dominio}</p>
          ) : null}
        </div>
      </section>

      {/* Para outras CDLs — faixa institucional */}
      <section className="bg-navy-800 text-cream-100 py-12 sm:py-16">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6 text-center md:text-left">
            <div className="max-w-xl">
              <SmallCaps color="#d4a537" size={11}>
                para entidades · cdls · associações
              </SmallCaps>
              <h3
                className="font-display text-cream-100 mt-2 sm:mt-3"
                style={{
                  fontSize: "clamp(24px, 5vw, 36px)",
                  lineHeight: 1.1,
                  fontWeight: 300,
                }}
              >
                Sua CDL também pode ter o seu{" "}
                <span className="font-display-bold text-gold-400">
                  Melhores do Ano
                </span>
                .
              </h3>
              <p className="text-cream-100/70 text-sm sm:text-base mt-3 leading-relaxed">
                Plataforma pronta, votação 100% online, validação por CPF e
                selfie, painel administrativo e troféus. Pronta para rodar em
                até 24h, com 14 dias de avaliação grátis.
              </p>
            </div>
            <div className="flex flex-col gap-3 w-full md:w-auto">
              <Link href="/cadastrar" className="w-full md:w-auto">
                <Button
                  variant="gold"
                  size="lg"
                  className="w-full md:w-auto px-8 sm:px-10"
                >
                  Quero para minha cidade
                </Button>
              </Link>
              <p className="text-xs text-cream-100/50 text-center">
                sem cartão · cancele quando quiser
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-navy-900 text-cream-100/70 py-8 mt-auto">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 flex flex-col md:grid md:grid-cols-3 gap-5 items-center text-center md:text-left">
          <div className="flex justify-center md:justify-start">
            <Logo variant="white" />
          </div>
          <div className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm">
            <Link href="/regulamento" className="hover:text-cream-100">Como funciona</Link>
            {temResultados && <Link href="/resultados" className="hover:text-cream-100">Resultados</Link>}
            <Link href="/cadastrar" className="hover:text-cream-100">Para sua CDL</Link>
            <Link href="/termos" className="hover:text-cream-100">Termos</Link>
            <Link href="/privacidade" className="hover:text-cream-100">Privacidade</Link>
          </div>
          <p className="text-xs text-cream-100/50 font-mono md:text-right">
            © {new Date().getFullYear()} {tenant.nome}
          </p>
        </div>
      </footer>
    </div>
  );
}

async function contarCategorias(
  edicaoId: string
): Promise<{ categorias: number; subcategorias: number } | null> {
  const { data } = await createSupabaseAdminClient()
    .from("categorias")
    .select("id, subcategorias(id)")
    .eq("edicao_id", edicaoId)
    .eq("ativa", true);
  if (!data?.length) return null;
  return {
    categorias: data.length,
    subcategorias: data.reduce((n, c) => n + (c.subcategorias?.length ?? 0), 0),
  };
}

function Step({ num, title, text }: { num: string; title: string; text: string }) {
  return (
    <div className="flex flex-col items-start text-left">
      <div className="flex items-baseline gap-3 mb-3">
        <span
          className="font-display-bold text-gold-500"
          style={{ fontSize: "clamp(40px, 8vw, 56px)", lineHeight: 1 }}
        >
          {num}
        </span>
        <Divider width={28} color="var(--navy-800)" />
      </div>
      <h3
        className="font-display-bold text-navy-800 mb-2"
        style={{ fontSize: "clamp(22px, 5vw, 28px)", lineHeight: 1.05 }}
      >
        {title}
      </h3>
      <p className="text-muted text-sm leading-relaxed">{text}</p>
    </div>
  );
}
