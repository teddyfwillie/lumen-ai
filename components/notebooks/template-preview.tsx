import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

function Bar({ className }: { className?: string }) {
  return <div className={cn("rounded-full bg-slate-200", className)} />;
}

function Block({ className }: { className?: string }) {
  return <div className={cn("rounded-[3px] bg-slate-100", className)} />;
}

function Paper({
  children,
  patternClassName,
}: {
  children?: ReactNode;
  patternClassName?: string;
}) {
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#fffefa]">
      {patternClassName ? (
        <div className={cn("absolute inset-0", patternClassName)} />
      ) : null}
      <div className="relative h-full w-full p-3">{children}</div>
    </div>
  );
}

/**
 * Small, purely decorative page previews for the template picker. Each one
 * suggests the structure of the real template without loading an image.
 */
export function TemplatePreview({ templateId }: { templateId: string }) {
  switch (templateId) {
    case "lined":
      return (
        <Paper patternClassName="bg-[repeating-linear-gradient(to_bottom,transparent_0,transparent_13px,#e2e8f0_13px,#e2e8f0_14px)] opacity-90">
          <div className="absolute inset-y-0 left-3 w-px bg-rose-200/80" />
          <div className="pl-3">
            <Bar className="h-1.5 w-14 bg-slate-300" />
            <div className="mt-5 space-y-3">
              <Bar className="h-1 w-full" />
              <Bar className="h-1 w-11/12" />
              <Bar className="h-1 w-4/5" />
            </div>
          </div>
        </Paper>
      );

    case "grid":
      return (
        <Paper patternClassName="bg-[repeating-linear-gradient(to_bottom,transparent_0,transparent_13px,#e2e8f0_13px,#e2e8f0_14px),repeating-linear-gradient(to_right,transparent_0,transparent_13px,#e2e8f0_13px,#e2e8f0_14px)] opacity-90">
          <div className="relative z-10 flex h-full items-center justify-center">
            <div className="rounded-[3px] border border-violet-300 bg-white/90 px-3 py-2 shadow-sm">
              <Bar className="h-1.5 w-10 bg-violet-300" />
              <Bar className="mt-1.5 h-1 w-7 bg-slate-200" />
            </div>
          </div>
        </Paper>
      );

    case "dotted":
      return (
        <Paper patternClassName="bg-[radial-gradient(circle,#cbd5e1_1px,transparent_1px)] bg-[size:11px_11px] opacity-60">
          <div className="relative z-10 flex h-full flex-col justify-between">
            <Bar className="h-1.5 w-12 bg-slate-300" />
            <div className="flex gap-1.5">
              <Block className="size-5 rounded-full bg-violet-100" />
              <Block className="size-5 rounded-full bg-sky-100" />
              <Block className="size-5 rounded-full bg-emerald-100" />
            </div>
          </div>
        </Paper>
      );

    case "daily-planner":
      return (
        <Paper>
          <div className="flex items-start justify-between">
            <div>
              <Bar className="h-2 w-14 bg-violet-400/80" />
              <Bar className="mt-1.5 h-1 w-9" />
            </div>
            <Block className="size-5 rounded-full border border-violet-200 bg-violet-50" />
          </div>
          <div className="mt-3 flex gap-2">
            <div className="w-3/5 space-y-2">
              {[0, 1, 2, 3].map((row) => (
                <div key={row} className="flex items-center gap-1.5">
                  <span className="size-1.5 rounded-full bg-slate-300" />
                  <Bar className="h-1 flex-1" />
                </div>
              ))}
            </div>
            <div className="w-2/5 space-y-1.5">
              <Block className="h-5 rounded-md bg-violet-100" />
              <Block className="h-5 rounded-md bg-sky-100" />
              <Block className="h-5 rounded-md bg-amber-100" />
            </div>
          </div>
        </Paper>
      );

    case "weekly-planner":
      return (
        <Paper>
          <div className="flex items-center justify-between">
            <Bar className="h-2 w-16 bg-sky-400/80" />
            <Bar className="h-1 w-6" />
          </div>
          <div className="mt-3 grid h-[78%] grid-cols-7 gap-1">
            {["M", "T", "W", "T", "F", "S", "S"].map((day, index) => (
              <div
                key={`${day}-${index}`}
                className="flex flex-col items-center rounded-[3px] border border-slate-100 bg-white/70"
              >
                <span className="py-1 text-[7px] leading-none font-medium text-slate-400">
                  {day}
                </span>
                <div className="w-full flex-1 border-t border-slate-100 px-0.5 pt-1">
                  <div className="space-y-1">
                    <Bar className="h-1" />
                    {index % 3 === 0 ? <Bar className="h-1 w-2/3" /> : null}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Paper>
      );

    case "monthly-planner":
      return (
        <Paper>
          <div className="flex items-center justify-between">
            <Bar className="h-2 w-14 bg-emerald-400/80" />
            <div className="flex gap-1">
              <span className="size-1.5 rounded-full bg-slate-200" />
              <span className="size-1.5 rounded-full bg-slate-200" />
            </div>
          </div>
          <div className="mt-2.5 grid grid-cols-7 gap-1">
            {Array.from({ length: 35 }).map((_, index) => (
              <div
                key={index}
                className={cn(
                  "aspect-square rounded-[2px] border border-slate-100",
                  index === 16
                    ? "bg-emerald-100"
                    : index % 5 === 0
                      ? "bg-slate-50"
                      : "bg-white/60",
                )}
              />
            ))}
          </div>
        </Paper>
      );

    case "content-planner":
      return (
        <Paper>
          <Bar className="h-2 w-16 bg-rose-400/80" />
          <div className="mt-3 grid grid-cols-3 gap-1.5">
            {[
              "bg-violet-100",
              "bg-sky-100",
              "bg-emerald-100",
            ].map((tint, column) => (
              <div key={tint} className="space-y-1.5">
                <Block className={cn("h-2.5 rounded-sm", tint)} />
                <Block className="h-6 rounded-md border border-slate-100 bg-white" />
                <Block className="h-6 rounded-md border border-slate-100 bg-white" />
                {column === 0 ? <Bar className="h-1 w-3/4" /> : null}
              </div>
            ))}
          </div>
        </Paper>
      );

    case "brainstorm":
      return (
        <Paper>
          <svg
            viewBox="0 0 100 100"
            className="h-full w-full"
            aria-hidden="true"
          >
            <g stroke="#cbd5e1" strokeWidth="0.8">
              <line x1="50" y1="50" x2="22" y2="26" />
              <line x1="50" y1="50" x2="80" y2="28" />
              <line x1="50" y1="50" x2="24" y2="76" />
              <line x1="50" y1="50" x2="78" y2="74" />
            </g>
            <circle cx="50" cy="50" r="13" fill="#ede9fe" stroke="#a78bfa" strokeWidth="1" />
            <circle cx="22" cy="26" r="7" fill="#e0f2fe" stroke="#7dd3fc" strokeWidth="1" />
            <circle cx="80" cy="28" r="6" fill="#dcfce7" stroke="#86efac" strokeWidth="1" />
            <circle cx="24" cy="76" r="6" fill="#fef3c7" stroke="#fcd34d" strokeWidth="1" />
            <circle cx="78" cy="74" r="7" fill="#ffe4e6" stroke="#fda4af" strokeWidth="1" />
            <line x1="44" y1="47" x2="37" y2="42" stroke="#c4b5fd" strokeWidth="1" />
            <line x1="44" y1="53" x2="37" y2="58" stroke="#c4b5fd" strokeWidth="1" />
            <line x1="56" y1="47" x2="63" y2="42" stroke="#c4b5fd" strokeWidth="1" />
            <line x1="56" y1="53" x2="63" y2="58" stroke="#c4b5fd" strokeWidth="1" />
          </svg>
        </Paper>
      );

    case "idea-journal":
      return (
        <Paper>
          <Bar className="h-2 w-14 bg-amber-400/80" />
          <div className="mt-3 grid grid-cols-2 gap-2">
            {[
              "bg-amber-100",
              "bg-sky-100",
              "bg-rose-100",
              "bg-emerald-100",
            ].map((tint, index) => (
              <div
                key={tint}
                className={cn(
                  "flex aspect-[4/3] flex-col justify-between rounded-[3px] p-1.5 shadow-sm",
                  tint,
                )}
              >
                <Bar className="h-1 w-2/3 bg-white/90" />
                <div className="space-y-1">
                  <Bar className="h-1 bg-white/80" />
                  <Bar className={cn("h-1 bg-white/80", index % 2 ? "w-1/2" : "w-2/3")} />
                </div>
              </div>
            ))}
          </div>
        </Paper>
      );

    case "study-notes":
      return (
        <Paper>
          <Bar className="h-2 w-16 bg-indigo-400/80" />
          <div className="mt-2.5 flex gap-1">
            <Block className="h-3 w-9 rounded-full bg-indigo-100" />
            <Block className="h-3 w-7 rounded-full bg-slate-100" />
          </div>
          <div className="mt-3 space-y-2">
            <Bar className="h-1 w-full" />
            <Bar className="h-1 w-5/6" />
          </div>
          <div className="mt-3 space-y-1.5 rounded-md border border-slate-100 bg-slate-50/80 p-1.5">
            <Bar className="h-1 w-3/4 bg-slate-300" />
            <Bar className="h-1 w-1/2" />
          </div>
          <div className="mt-2.5 flex gap-1.5">
            <Block className="h-4 flex-1 rounded-sm bg-amber-100" />
            <Block className="h-4 flex-1 rounded-sm bg-emerald-100" />
          </div>
        </Paper>
      );

    case "cornell-notes":
      return (
        <Paper>
          <Bar className="h-2 w-14 bg-teal-400/80" />
          <div className="relative mt-2.5 h-[78%]">
            <div className="absolute inset-y-0 left-[34%] w-px bg-teal-200" />
            <div className="absolute inset-x-0 bottom-[24%] h-px bg-teal-200" />
            <div className="h-full pr-[68%]">
              <div className="space-y-2 pt-1">
                <Bar className="h-1 w-3/4" />
                <Bar className="h-1 w-1/2" />
                <Bar className="h-1 w-2/3" />
              </div>
            </div>
            <div className="absolute inset-y-0 right-0 w-[63%] pl-2.5">
              <div className="space-y-2 pt-1">
                <Bar className="h-1 w-11/12" />
                <Bar className="h-1 w-full" />
                <Bar className="h-1 w-4/5" />
                <Bar className="h-1 w-2/3" />
              </div>
            </div>
            <div className="absolute inset-x-0 bottom-0 h-[20%] rounded-sm bg-teal-50/80 p-1.5">
              <Bar className="h-1 w-2/3 bg-teal-200" />
            </div>
          </div>
        </Paper>
      );

    case "research":
      return (
        <Paper>
          <Bar className="h-2 w-16 bg-cyan-400/80" />
          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="space-y-1.5 rounded-md border border-slate-100 bg-white/80 p-1.5">
              <Bar className="h-1 w-3/4 bg-cyan-200" />
              <Bar className="h-1 w-full" />
              <Bar className="h-1 w-2/3" />
            </div>
            <div className="space-y-1.5 rounded-md border border-slate-100 bg-white/80 p-1.5">
              <Bar className="h-1 w-2/3 bg-cyan-200" />
              <Bar className="h-1 w-5/6" />
              <Bar className="h-1 w-1/2" />
            </div>
          </div>
          <div className="mt-2.5 space-y-1.5">
            <Bar className="h-1 w-full" />
            <Bar className="h-1 w-11/12" />
            <Bar className="h-1 w-4/5" />
          </div>
          <div className="mt-2.5 flex items-center gap-1">
            <span className="size-1 rounded-full bg-cyan-300" />
            <Bar className="h-1 w-2/3" />
          </div>
        </Paper>
      );

    case "project-plan":
      return (
        <Paper>
          <div className="flex items-center justify-between">
            <Bar className="h-2 w-16 bg-blue-400/80" />
            <Block className="h-3 w-8 rounded-full bg-blue-100" />
          </div>
          <div className="mt-3 space-y-2">
            {[
              { width: "w-3/5", offset: "ml-0", tint: "bg-blue-200" },
              { width: "w-2/5", offset: "ml-[18%]", tint: "bg-indigo-200" },
              { width: "w-1/2", offset: "ml-[8%]", tint: "bg-sky-200" },
              { width: "w-1/3", offset: "ml-[38%]", tint: "bg-violet-200" },
            ].map((task, index) => (
              <div key={index} className="flex items-center gap-1.5">
                <span className="size-1 rounded-full bg-slate-300" />
                <div className="h-2 flex-1 rounded-full bg-slate-100">
                  <div
                    className={cn("h-full rounded-full", task.width, task.offset, task.tint)}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 flex justify-between">
            {[0, 1, 2, 3].map((mark) => (
              <span key={mark} className="size-1.5 rounded-full bg-blue-300" />
            ))}
          </div>
        </Paper>
      );

    case "technical-notes":
      return (
        <Paper>
          <Bar className="h-2 w-16 bg-slate-500/70" />
          <div className="mt-2.5 rounded-md bg-slate-800 p-2">
            <div className="mb-1.5 flex gap-1">
              <span className="size-1 rounded-full bg-rose-400" />
              <span className="size-1 rounded-full bg-amber-400" />
              <span className="size-1 rounded-full bg-emerald-400" />
            </div>
            <div className="space-y-1">
              <div className="h-1 w-3/4 rounded-full bg-violet-300/70" />
              <div className="h-1 w-1/2 rounded-full bg-sky-300/70" />
              <div className="h-1 w-2/3 rounded-full bg-emerald-300/60" />
            </div>
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-1.5">
            <Block className="h-8 rounded-md border border-slate-100 bg-white" />
            <div className="space-y-1.5">
              <Bar className="h-1 w-full" />
              <Bar className="h-1 w-5/6" />
              <Bar className="h-1 w-2/3" />
            </div>
          </div>
          <div className="mt-2 flex gap-1">
            <Block className="h-3 w-8 rounded-full bg-slate-100" />
            <Block className="h-3 w-6 rounded-full bg-slate-100" />
            <Block className="h-3 w-10 rounded-full bg-slate-100" />
          </div>
        </Paper>
      );

    case "blank":
    default:
      return (
        <Paper>
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-violet-300/60 via-transparent to-transparent" />
          <div className="flex h-full flex-col justify-between">
            <Bar className="h-1.5 w-10 bg-slate-200" />
            <div className="flex items-end justify-between">
              <Bar className="h-1 w-16 bg-slate-100" />
              <span className="size-1.5 rounded-full bg-violet-200" />
            </div>
          </div>
        </Paper>
      );
  }
}
