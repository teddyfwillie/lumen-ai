import {
  Check,
  Command,
  NotebookText,
  Sparkles,
  WandSparkles,
} from "lucide-react";

function MockNotebook() {
  return (
    <div className="relative">
      <div className="absolute -inset-6 rounded-[32px] bg-gradient-to-br from-violet-500/25 via-indigo-500/10 to-transparent blur-2xl" />
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.06] p-1.5 shadow-2xl shadow-black/40 backdrop-blur-xl">
        <div className="overflow-hidden rounded-[13px] border border-white/5 bg-[#0d0d10]">
          {/* Window chrome */}
          <div className="flex items-center gap-2 border-b border-white/[0.06] px-3 py-2.5">
            <span className="size-2 rounded-full bg-white/15" />
            <span className="size-2 rounded-full bg-white/15" />
            <span className="size-2 rounded-full bg-white/15" />
            <div className="ml-2 flex flex-1 items-center gap-1.5 rounded-md bg-white/[0.04] px-2 py-1 text-[10px] text-white/35">
              <Command className="size-2.5" />
              Research notebook
            </div>
          </div>

          <div className="grid grid-cols-[92px_1fr] sm:grid-cols-[108px_1fr]">
            {/* Sidebar */}
            <div className="border-r border-white/[0.06] p-2.5">
              <div className="mb-2 flex items-center gap-1.5 text-[10px] font-medium text-white/40">
                <NotebookText className="size-3" />
                Notebooks
              </div>
              <div className="space-y-1">
                {[
                  ["Thesis outline", true],
                  ["Reading notes", false],
                  ["Interview prep", false],
                ].map(([label, active]) => (
                  <div
                    key={label as string}
                    className={
                      active
                        ? "rounded-md bg-white/[0.08] px-2 py-1.5 text-[10px] font-medium text-white/80"
                        : "rounded-md px-2 py-1.5 text-[10px] text-white/40"
                    }
                  >
                    {label as string}
                  </div>
                ))}
              </div>
            </div>

            {/* Note */}
            <div className="p-3.5">
              <p className="text-[10px] tracking-[0.18em] text-white/30 uppercase">
                Chapter 3 · Draft
              </p>
              <h4 className="mt-1.5 text-[13px] font-semibold text-white/90">
                Attention is a budget
              </h4>
              <div className="mt-2.5 space-y-1.5">
                <div className="h-1.5 w-full rounded-full bg-white/10" />
                <div className="h-1.5 w-[92%] rounded-full bg-white/10" />
                <div className="h-1.5 w-[76%] rounded-full bg-white/10" />
              </div>

              <div className="mt-3 rounded-lg border border-violet-400/20 bg-violet-500/[0.08] p-2.5">
                <div className="flex items-center gap-1.5 text-[10px] font-medium text-violet-200">
                  <WandSparkles className="size-3" />
                  Lumen AI
                </div>
                <p className="mt-1.5 text-[10px] leading-relaxed text-white/50">
                  Your argument echoes Kahneman&apos;s cognitive budget. Want a
                  counterpoint from the 1998 study?
                </p>
                <div className="mt-2 flex gap-1.5">
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-[9px] text-white/60">
                    Summarize
                  </span>
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-[9px] text-white/60">
                    Find sources
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Floating chips */}
      <div className="absolute -right-3 top-16 hidden items-center gap-1.5 rounded-full border border-white/10 bg-white/10 px-2.5 py-1 text-[10px] text-white/70 shadow-lg backdrop-blur-md xl:flex">
        <Sparkles className="size-3 text-violet-300" />
        3 sources linked
      </div>
      <div className="absolute -left-4 bottom-14 hidden items-center gap-1.5 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-[10px] text-emerald-200 shadow-lg backdrop-blur-md xl:flex">
        <Check className="size-3" />
        Auto-saved
      </div>
    </div>
  );
}

export function AuthShowcase() {
  return (
    <aside className="relative hidden overflow-hidden bg-[#08080a] lg:flex lg:flex-col">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_60%_at_70%_10%,rgba(124,58,237,0.24),transparent_70%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_50%_at_10%_90%,rgba(14,165,233,0.16),transparent_70%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.045)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.045)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_78%)]" />

      <div className="relative flex h-full flex-col justify-between gap-10 p-10 xl:p-14">
        <div className="flex items-center gap-2 text-xs font-medium tracking-[0.16em] text-white/45 uppercase">
          <Sparkles className="size-3.5 text-violet-300" />
          AI notebook for deep work
        </div>

        <div className="space-y-8">
          <div className="space-y-4">
            <h2 className="max-w-md text-[2.1rem] leading-[1.12] font-semibold tracking-tight text-white xl:text-[2.6rem]">
              Think in notes.
              <br />
              <span className="bg-gradient-to-r from-violet-300 via-indigo-200 to-sky-300 bg-clip-text text-transparent">
                Write with intelligence.
              </span>
            </h2>
            <p className="max-w-sm text-sm leading-relaxed text-white/50">
              Lumen keeps your research, drafts, and ideas connected — then
              brings in AI exactly when you need a second brain.
            </p>
          </div>

          <MockNotebook />
        </div>

        <figure className="max-w-md border-t border-white/10 pt-6">
          <blockquote className="text-sm leading-relaxed text-white/60">
            &ldquo;I stopped juggling five tabs. Lumen reads with me, remembers
            the thread, and hands me the next sentence.&rdquo;
          </blockquote>
          <figcaption className="mt-3 flex items-center gap-2.5">
            <span className="flex size-7 items-center justify-center rounded-full bg-gradient-to-br from-violet-400 to-sky-400 text-[10px] font-semibold text-white">
              MR
            </span>
            <span className="text-xs text-white/45">
              Maya R. · Research lead
            </span>
          </figcaption>
        </figure>
      </div>
    </aside>
  );
}
