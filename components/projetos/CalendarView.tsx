import Link from "next/link";
import type { Projeto } from "@/lib/projects";
import { addDays, startOfMonth, endOfMonth, startOfWeek, endOfWeek, isSameDay, isSameMonth, isWeekend, format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Plus } from "lucide-react";
import clsx from "clsx";
import Sparkle from "@/components/atoms/Sparkle";

/*
 * O calendário era uma grade de blocos brancos — a única tela do produto sem
 * nenhuma cor. Agora cada dia é um pedacinho de papel pastel: fim de semana
 * lilás, hoje rosa com costura, dia de outro mês apagadinho, e o prazo do
 * projeto entra como adesivo no tom do status dele.
 */
const CHIP_STATUS: Record<Projeto["status"], string> = {
  RASCUNHO: "bg-butter text-[#7a5510] dark:text-[#4a3a20]",
  EM_ANDAMENTO: "bg-mint text-[#166b4d] dark:text-[#123f30]",
  PAUSADO: "bg-lilac text-[#46307a] dark:text-[#e6dbff]",
  CONCLUIDO: "bg-pink text-[#7a2d52] dark:text-[#5c1f3d]",
  CANCELADO: "bg-muted text-muted-foreground line-through",
};

export default function CalendarView({
  projects,
  onCreateAtDate,
}: {
  projects: Projeto[];
  onCreateAtDate: (date: Date) => void;
}) {
  const today = new Date();
  const start = startOfWeek(startOfMonth(today), { locale: ptBR });
  const end = endOfWeek(endOfMonth(today), { locale: ptBR });

  const days: Date[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) days.push(d);

  return (
    <div className="stitched w-full rounded-[var(--radius)] border border-border bg-paper p-3 shadow-card sm:p-5">
      <div className="mb-2 grid grid-cols-7 gap-1.5 sm:gap-2">
        {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((d, i) => (
          <div
            key={d}
            className={clsx(
              "py-1 text-center font-display text-xs font-semibold tracking-wide",
              i === 0 || i === 6 ? "text-lilac-deep" : "text-ink-soft",
            )}
          >
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {days.map((d, i) => {
          const items = projects.filter((p) => p.prazo && isSameDay(parseISO(String(p.prazo)), d));
          const hoje = isSameDay(d, today);
          const outroMes = !isSameMonth(d, today);
          return (
            <div
              key={i}
              className={clsx(
                "group relative min-h-[64px] rounded-xl border-2 p-1 sm:rounded-2xl sm:p-2 transition-transform hover:-rotate-[0.5deg] sm:min-h-[104px]",
                hoje
                  ? "stitched border-transparent bg-pink-soft shadow-sticker-sm"
                  : isWeekend(d)
                    ? "border-dashed border-stitch bg-lilac-soft/70"
                    : "border-dashed border-stitch bg-mint-soft/40",
                outroMes && "opacity-45",
              )}
            >
              <div className="flex items-center justify-between">
                <span
                  className={clsx(
                    "flex size-6 items-center justify-center rounded-full text-xs font-extrabold",
                    hoje ? "bg-pink-deep text-white shadow-sticker-sm" : "text-ink-soft",
                  )}
                >
                  {format(d, "d", { locale: ptBR })}
                </span>
                {hoje && <Sparkle className="size-3.5" />}
                <button
                  type="button"
                  onClick={() => onCreateAtDate(d)}
                  title="Criar projeto neste dia"
                  aria-label={`Criar projeto em ${format(d, "P", { locale: ptBR })}`}
                  className="flex size-6 items-center justify-center rounded-full bg-paper text-lilac-deep opacity-0 shadow-sticker-sm transition hover:rotate-90 focus-visible:opacity-100 group-hover:opacity-100 max-lg:opacity-60"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mt-1 space-y-1">
                {items.slice(0, 3).map((p) => (
                  <Link
                    key={p.id}
                    href={`/projetos/${p.id}`}
                    title={p.nome}
                    className={clsx(
                      "block truncate rounded-full px-1.5 py-0.5 text-[10px] sm:px-2 sm:text-[11px] font-bold leading-5 shadow-sticker-sm transition-transform hover:-rotate-1",
                      CHIP_STATUS[p.status],
                    )}
                  >
                    {p.nome}
                  </Link>
                ))}
                {items.length > 3 && (
                  <div className="px-1 text-[10px] font-semibold text-muted-foreground">
                    +{items.length - 3} mais…
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 flex items-center gap-1.5 px-1 text-xs text-muted-foreground">
        <Sparkle className="size-3" />
        Os adesivos são os prazos dos projetos, na cor do status de cada um.
      </p>
    </div>
  );
}
