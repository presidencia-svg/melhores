import { cn } from "@/lib/utils";
import { Check } from "lucide-react";

const STEPS = ["Identificação", "Selfie", "Voto", "Pronto"] as const;

export function StepIndicator({ current }: { current: 1 | 2 | 3 | 4 }) {
  return (
    <ol className="mx-auto grid w-full max-w-xl grid-cols-4 gap-2">
      {STEPS.map((nome, idx) => {
        const n = idx + 1;
        const feito = n < current;
        const ativo = n === current;
        return (
          <li key={nome} aria-current={ativo ? "step" : undefined} className="min-w-0">
            <div
              className={cn(
                "h-1.5 rounded-full",
                feito && "bg-navy-800",
                ativo && "bg-gold-500",
                !feito && !ativo && "bg-navy-800/15"
              )}
            />
            <span
              className={cn(
                "mt-2 flex items-center gap-1 text-xs sm:text-sm",
                ativo ? "font-semibold text-navy-900" : "text-muted"
              )}
            >
              {feito && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
              <span className="truncate">{nome}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
