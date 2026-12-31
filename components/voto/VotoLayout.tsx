import { Logo } from "@/components/brand/Logo";
import { StepIndicator } from "@/components/voto/StepIndicator";
import { SmallCaps } from "@/components/brand/Marks";
import { SafariAviso } from "@/components/voto/SafariAviso";
import { getCampanhaAtual } from "@/lib/edicao-status";
import { temaPublico } from "@/lib/fontes-publicas";
import Link from "next/link";

type VotoLayoutProps = {
  step: 1 | 2 | 3 | 4;
  children: React.ReactNode;
};

export async function VotoLayout({ step, children }: VotoLayoutProps) {
  const { ano } = await getCampanhaAtual();
  return (
    <div className={`${temaPublico} flex flex-col flex-1 min-h-screen bg-[var(--papel)]`}>
      <SafariAviso />
      <header className="border-b border-[var(--linha)] bg-white/90 backdrop-blur sticky top-0 z-10">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 sm:px-6 py-2.5">
          <Link href="/">
            <Logo variant="compact" />
          </Link>
          <SmallCaps color="var(--gold-700)" size={10} className="hidden sm:inline">
            edição {ano}
          </SmallCaps>
        </div>
      </header>

      <div className="px-4 sm:px-6 pt-5 sm:pt-7">
        <StepIndicator current={step} />
      </div>

      <main className="flex-1 px-4 sm:px-6 pb-16">{children}</main>
    </div>
  );
}
