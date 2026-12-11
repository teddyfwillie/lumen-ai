import type { ReactNode } from "react";

import { getPageTemplate } from "@/lib/notebooks";
import { cn } from "@/lib/utils";

type PageTemplateSurfaceProps = {
  templateId: string;
  pageNumber: number;
};

/**
 * Renders a full notebook page using its selected template. These are real
 * page layouts (not thumbnails), sized for the 760px-wide workspace sheet and
 * scaled by the workspace zoom.
 */
export function PageTemplateSurface({
  templateId,
  pageNumber,
}: PageTemplateSurfaceProps) {
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#fffefb] text-slate-700 select-none">
      {renderTemplate(templateId)}
      <span className="pointer-events-none absolute right-8 bottom-5 text-[9px] font-medium tracking-[0.22em] text-slate-300 uppercase tabular-nums">
        {String(pageNumber).padStart(2, "0")}
      </span>
    </div>
  );
}

function renderTemplate(templateId: string) {
  switch (templateId) {
    case "lined":
      return (
        <PageFrame
          pattern="bg-[repeating-linear-gradient(to_bottom,transparent_0,transparent_27px,#e7e5e4_27px,#e7e5e4_28px)] [background-position:0_68px]"
          marginLine
        >
          <div />
        </PageFrame>
      );

    case "grid":
      return (
        <PageFrame pattern="bg-[repeating-linear-gradient(to_bottom,transparent_0,transparent_27px,#e7e5e4_27px,#e7e5e4_28px),repeating-linear-gradient(to_right,transparent_0,transparent_27px,#e7e5e4_27px,#e7e5e4_28px)] [background-position:0_44px]" />
      );

    case "dotted":
      return (
        <PageFrame pattern="bg-[radial-gradient(circle,#d6d3d1_1px,transparent_1px)] bg-[size:22px_22px] [background-position:0_44px]" />
      );

    case "daily-planner":
      return <DailyPlanner />;

    case "weekly-planner":
      return <WeeklyPlanner />;

    case "monthly-planner":
      return <MonthlyPlanner />;

    case "content-planner":
      return <ContentPlanner />;

    case "brainstorm":
      return <Brainstorm />;

    case "idea-journal":
      return <IdeaJournal />;

    case "study-notes":
      return <StudyNotes />;

    case "cornell-notes":
      return <CornellNotes />;

    case "research":
      return <ResearchPage />;

    case "project-plan":
      return <ProjectPlan />;

    case "technical-notes":
      return <TechnicalNotes />;

    case "blank":
    default:
      return (
        <PageFrame>
          <div className="flex h-full flex-col justify-between">
            <span className="text-[9px] font-medium tracking-[0.28em] text-slate-300 uppercase">
              {getPageTemplate("blank").label}
            </span>
            <span className="h-px w-10 bg-violet-200/70" />
          </div>
        </PageFrame>
      );
  }
}

function PageFrame({
  children,
  pattern,
  marginLine = false,
  className,
}: {
  children?: ReactNode;
  pattern?: string;
  marginLine?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("relative h-full w-full", className)}>
      {pattern ? (
        <div
          aria-hidden="true"
          className={cn("pointer-events-none absolute inset-0 opacity-80", pattern)}
        />
      ) : null}
      {marginLine ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-[58px] w-px bg-rose-200/70"
        />
      ) : null}
      <div className="relative flex h-full w-full flex-col px-[58px] py-[46px]">
        {children}
      </div>
    </div>
  );
}

function TemplateHeader({
  eyebrow,
  title,
  metaLabel = "Date",
  metaPlaceholder = "Add a date",
}: {
  eyebrow: string;
  title: string;
  metaLabel?: string;
  metaPlaceholder?: string;
}) {
  return (
    <header className="flex items-start justify-between gap-10">
      <div className="min-w-0">
        <p className="text-[9px] font-semibold tracking-[0.26em] text-violet-500 uppercase">
          {eyebrow}
        </p>
        <h2 className="mt-1.5 text-[26px] leading-tight font-semibold tracking-tight text-slate-800">
          {title}
        </h2>
      </div>
      <div className="mt-0.5 w-40 shrink-0">
        <p className="text-[8px] font-semibold tracking-[0.22em] text-slate-400 uppercase">
          {metaLabel}
        </p>
        <p className="mt-1.5 border-b border-slate-300 pb-1 text-[11px] text-slate-400">
          {metaPlaceholder}
        </p>
      </div>
    </header>
  );
}

function SectionLabel({
  children,
  accent = "text-slate-400",
}: {
  children: ReactNode;
  accent?: string;
}) {
  return (
    <p
      className={cn(
        "text-[8px] font-semibold tracking-[0.22em] uppercase",
        accent,
      )}
    >
      {children}
    </p>
  );
}

function Rule({ className }: { className?: string }) {
  return <div className={cn("h-px bg-slate-200", className)} />;
}

function WritingLines({
  count = 4,
  className,
  fill = false,
}: {
  count?: number;
  className?: string;
  fill?: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "bg-[repeating-linear-gradient(to_bottom,transparent_0,transparent_25px,#e7e5e4_25px,#e7e5e4_26px)]",
        className,
      )}
      style={fill ? undefined : { height: count * 26 }}
    />
  );
}

function CheckRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-2.5 border-b border-slate-100 py-2.5">
      <span className="size-3 shrink-0 rounded-[3px] border border-slate-300 bg-white" />
      <span className="text-[11px] text-slate-400">{children}</span>
    </div>
  );
}

function DailyPlanner() {
  const hours = [
    "07:00",
    "08:00",
    "09:00",
    "10:00",
    "11:00",
    "12:00",
    "13:00",
    "14:00",
    "15:00",
    "16:00",
    "17:00",
    "18:00",
  ];

  return (
    <PageFrame>
      <TemplateHeader
        eyebrow="Daily planner"
        title="Today, with intention"
        metaPlaceholder="Wednesday, June 11"
      />

      <div className="mt-7 grid min-h-0 flex-1 grid-cols-[1.55fr_1fr] gap-9">
        <section className="flex min-h-0 flex-col">
          <SectionLabel>Schedule</SectionLabel>
          <div className="mt-3">
            {hours.map((hour) => (
              <div
                key={hour}
                className="flex h-[37px] items-start gap-3 border-b border-slate-100"
              >
                <span className="w-9 pt-1 text-[9px] text-slate-400 tabular-nums">
                  {hour}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-5 flex min-h-0 flex-1 flex-col">
            <SectionLabel>Notes & reflections</SectionLabel>
            <WritingLines fill className="mt-2 flex-1" />
          </div>
        </section>

        <aside className="flex min-h-0 flex-col gap-6">
          <section>
            <SectionLabel>Top priorities</SectionLabel>
            <div className="mt-2">
              <CheckRow>One thing that matters most</CheckRow>
              <CheckRow>Something to move forward</CheckRow>
              <CheckRow>A small kindness</CheckRow>
            </div>
          </section>

          <section className="flex min-h-0 flex-1 flex-col">
            <SectionLabel>Notes</SectionLabel>
            <div className="mt-2 min-h-[132px] flex-1 rounded-lg border border-slate-200 bg-white/60" />
          </section>

          <section>
            <SectionLabel>Gratitude</SectionLabel>
            <WritingLines count={4} className="mt-2" />
          </section>
        </aside>
      </div>
    </PageFrame>
  );
}

function WeeklyPlanner() {
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  return (
    <PageFrame>
      <TemplateHeader
        eyebrow="Weekly planner"
        title="Make space for what matters"
        metaLabel="Week of"
        metaPlaceholder="June 9 – 15"
      />

      <div className="mt-6 flex items-center gap-3 rounded-lg border border-sky-100 bg-sky-50/60 px-4 py-3">
        <span className="text-[8px] font-semibold tracking-[0.22em] text-sky-500 uppercase">
          Focus
        </span>
        <span className="text-[11px] text-slate-400">
          The one outcome that would make this week feel complete…
        </span>
      </div>

      <div className="mt-6 grid min-h-0 flex-1 grid-cols-7 overflow-hidden rounded-lg border border-slate-200 bg-white/40">
        {days.map((day, index) => (
          <div
            key={day}
            className="flex min-h-0 flex-col border-r border-slate-100 last:border-r-0"
          >
            <div className="border-b border-slate-100 px-2 py-2.5 text-center">
              <p className="text-[8px] font-semibold tracking-[0.18em] text-slate-500 uppercase">
                {day}
              </p>
              <p className="mt-1 text-[10px] text-slate-400 tabular-nums">
                {9 + index}
              </p>
            </div>
            <div className="flex-1 px-2 pt-2">
              <WritingLines count={13} />
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 grid h-[120px] shrink-0 grid-cols-2 gap-5">
        <div>
          <SectionLabel accent="text-emerald-500">Wins of the week</SectionLabel>
          <WritingLines count={3} className="mt-2" />
        </div>
        <div>
          <SectionLabel accent="text-amber-500">Carry into next week</SectionLabel>
          <WritingLines count={3} className="mt-2" />
        </div>
      </div>
    </PageFrame>
  );
}

function MonthlyPlanner() {
  const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  return (
    <PageFrame>
      <TemplateHeader
        eyebrow="Monthly planner"
        title="See the whole month"
        metaLabel="Month"
        metaPlaceholder="June 2026"
      />

      <div className="mt-7 grid min-h-0 flex-1 grid-cols-[1.7fr_0.85fr] gap-8">
        <section className="flex min-h-0 flex-col">
          <div className="grid grid-cols-7 border-b border-slate-200 pb-2">
            {weekdays.map((day) => (
              <span
                key={day}
                className="text-center text-[8px] font-semibold tracking-[0.14em] text-slate-400 uppercase"
              >
                {day}
              </span>
            ))}
          </div>
          <div className="mt-1 grid flex-1 grid-cols-7 grid-rows-5 gap-1">
            {Array.from({ length: 35 }).map((_, index) => (
              <div
                key={index}
                className={cn(
                  "min-h-0 rounded-[4px] border border-slate-100 p-1.5",
                  index === 10 ? "bg-violet-50/70" : "bg-white/40",
                )}
              >
                <span
                  className={cn(
                    "text-[8px] tabular-nums",
                    index < 2 ? "text-slate-300" : "text-slate-400",
                  )}
                >
                  {index + 1}
                </span>
              </div>
            ))}
          </div>
        </section>

        <aside className="flex min-h-0 flex-col gap-6">
          <section>
            <SectionLabel accent="text-emerald-500">Goals</SectionLabel>
            <div className="mt-2">
              <CheckRow>Finish the first draft</CheckRow>
              <CheckRow>Review the research</CheckRow>
              <CheckRow>Plan a quiet reset</CheckRow>
            </div>
          </section>

          <section>
            <SectionLabel accent="text-amber-500">Key dates</SectionLabel>
            <div className="mt-2 space-y-3">
              {["June 12", "June 19", "June 27"].map((date) => (
                <div key={date} className="flex items-baseline gap-3">
                  <span className="w-12 shrink-0 text-[9px] text-slate-400 tabular-nums">
                    {date}
                  </span>
                  <Rule className="flex-1" />
                </div>
              ))}
            </div>
          </section>

          <section className="flex-1">
            <SectionLabel>Notes</SectionLabel>
            <WritingLines count={5} className="mt-2" />
          </section>
        </aside>
      </div>
    </PageFrame>
  );
}

function ContentPlanner() {
  const columns = [
    {
      label: "Ideas",
      accent: "border-violet-200 bg-violet-50/60 text-violet-600",
      cards: ["A quiet take on deep work", "What changed this month?"],
    },
    {
      label: "In progress",
      accent: "border-sky-200 bg-sky-50/60 text-sky-600",
      cards: ["The notebook system", "Five tools I keep"],
    },
    {
      label: "Published",
      accent: "border-emerald-200 bg-emerald-50/60 text-emerald-600",
      cards: ["Notes on attention"],
    },
  ];

  return (
    <PageFrame>
      <TemplateHeader
        eyebrow="Content planning"
        title="Turn thoughts into a rhythm"
        metaLabel="Cycle"
        metaPlaceholder="June · Issue 04"
      />

      <div className="mt-7 grid min-h-0 flex-1 grid-cols-3 gap-4">
        {columns.map((column) => (
          <section key={column.label} className="flex min-h-0 flex-col">
            <div
              className={cn(
                "flex items-center justify-between rounded-lg border px-3 py-2",
                column.accent,
              )}
            >
              <span className="text-[8px] font-semibold tracking-[0.18em] uppercase">
                {column.label}
              </span>
              <span className="text-[9px] tabular-nums opacity-70">
                {column.cards.length}
              </span>
            </div>

            <div className="mt-2.5 flex flex-1 flex-col gap-2.5">
              {column.cards.map((card) => (
                <div
                  key={card}
                  className="rounded-lg border border-slate-200 bg-white/70 p-3 shadow-[0_1px_0_rgba(15,23,42,0.03)]"
                >
                  <p className="text-[11px] leading-snug font-medium text-slate-600">
                    {card}
                  </p>
                  <div className="mt-2.5 space-y-1.5">
                    <Rule />
                    <Rule className="w-4/5" />
                  </div>
                  <span className="mt-2.5 inline-flex rounded-full border border-slate-200 px-2 py-0.5 text-[8px] text-slate-400">
                    Draft
                  </span>
                </div>
              ))}

              <div className="flex h-[54px] items-center justify-center rounded-lg border border-dashed border-slate-200 text-[10px] text-slate-300">
                Add a card
              </div>
            </div>
          </section>
        ))}
      </div>

      <div className="mt-6 shrink-0 rounded-lg border border-slate-200 bg-slate-50/50 p-4">
        <SectionLabel>Publishing checklist</SectionLabel>
        <div className="mt-1 grid grid-cols-3 gap-x-6">
          <CheckRow>Write draft</CheckRow>
          <CheckRow>Edit & polish</CheckRow>
          <CheckRow>Share when ready</CheckRow>
        </div>
      </div>
    </PageFrame>
  );
}

function Brainstorm() {
  const nodes = [
    { label: "Why now?", detail: "The reason it matters", x: 17, y: 21 },
    { label: "Who is it for?", detail: "The person you help", x: 81, y: 17 },
    { label: "What if…", detail: "The bravest version", x: 12, y: 56 },
    { label: "What's missing?", detail: "A gap worth filling", x: 84, y: 58 },
    { label: "First step", detail: "Small and doable", x: 21, y: 81 },
    { label: "How it feels", detail: "The desired outcome", x: 77, y: 82 },
  ];

  return (
    <PageFrame>
      <TemplateHeader
        eyebrow="Brainstorm"
        title="Follow the thread"
        metaLabel="Prompt"
        metaPlaceholder="What are you exploring?"
      />

      <div className="relative mt-6 min-h-0 flex-1 overflow-hidden rounded-2xl border border-slate-200 bg-[radial-gradient(circle_at_50%_50%,#faf8ff_0%,#fffefb_62%)]">
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-50 [background-image:radial-gradient(circle,#e7e5e4_1px,transparent_1px)] [background-size:22px_22px]"
        />

        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <g stroke="#ddd6fe" strokeWidth="0.45" strokeDasharray="1.5 1.5">
            <line x1="50" y1="50" x2="17" y2="21" />
            <line x1="50" y1="50" x2="81" y2="17" />
            <line x1="50" y1="50" x2="12" y2="56" />
            <line x1="50" y1="50" x2="84" y2="58" />
            <line x1="50" y1="50" x2="21" y2="81" />
            <line x1="50" y1="50" x2="77" y2="82" />
          </g>
        </svg>

        <div className="absolute top-1/2 left-1/2 flex size-[136px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border border-violet-200 bg-white text-center shadow-[0_12px_30px_-18px_rgba(109,40,217,0.45)]">
          <span className="text-[8px] font-semibold tracking-[0.2em] text-violet-400 uppercase">
            Big idea
          </span>
          <span className="mt-2 px-4 text-[12px] leading-snug font-medium text-slate-600">
            One sentence, no hedging
          </span>
          <span className="mt-2 h-px w-8 bg-violet-200" />
        </div>

        {nodes.map((node) => (
          <div
            key={node.label}
            className="absolute w-[132px] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-slate-200 bg-white/95 px-3 py-2.5 shadow-[0_8px_20px_-16px_rgba(15,23,42,0.35)]"
            style={{ left: `${node.x}%`, top: `${node.y}%` }}
          >
            <p className="text-[10px] font-medium text-slate-600">{node.label}</p>
            <p className="mt-0.5 text-[8px] text-slate-400">{node.detail}</p>
          </div>
        ))}

        <div className="absolute right-5 bottom-4 left-5 flex items-center gap-3 rounded-lg border border-dashed border-slate-200 bg-white/70 px-3 py-2.5">
          <span className="text-[8px] font-semibold tracking-[0.18em] text-slate-400 uppercase">
            Keep going
          </span>
          <span className="text-[10px] text-slate-300">
            What would you try if it could not fail?
          </span>
        </div>
      </div>
    </PageFrame>
  );
}

function IdeaJournal() {
  const prompts = [
    {
      label: "Prompt 01",
      text: "What have you been circling for weeks?",
      tint: "border-amber-100 bg-amber-50/60",
      accent: "text-amber-600",
    },
    {
      label: "Prompt 02",
      text: "What would be fun if it didn't have to be useful?",
      tint: "border-sky-100 bg-sky-50/60",
      accent: "text-sky-600",
    },
    {
      label: "Prompt 03",
      text: "Where is the friction, and what would remove it?",
      tint: "border-rose-100 bg-rose-50/60",
      accent: "text-rose-600",
    },
    {
      label: "Prompt 04",
      text: "What is the smallest version worth sharing?",
      tint: "border-emerald-100 bg-emerald-50/60",
      accent: "text-emerald-600",
    },
  ];

  return (
    <PageFrame>
      <TemplateHeader
        eyebrow="Idea journal"
        title="Catch the sparks"
        metaLabel="Entry"
        metaPlaceholder="June 11"
      />

      <div className="mt-7 grid min-h-0 flex-1 grid-cols-2 grid-rows-2 gap-4">
        {prompts.map((prompt) => (
          <div
            key={prompt.label}
            className={cn(
              "flex min-h-0 flex-col rounded-2xl border p-5",
              prompt.tint,
            )}
          >
            <span
              className={cn(
                "text-[8px] font-semibold tracking-[0.22em] uppercase",
                prompt.accent,
              )}
            >
              {prompt.label}
            </span>
            <p className="mt-2.5 text-[13px] leading-snug font-medium text-slate-700">
              {prompt.text}
            </p>
            <WritingLines count={4} className="mt-4 flex-1" />
          </div>
        ))}
      </div>

      <div className="mt-5 shrink-0 rounded-xl border border-slate-200 bg-white/60 px-5 py-4">
        <p className="text-[11px] leading-relaxed text-slate-400 italic">
          “The best ideas often arrive sideways. Write first, decide later.”
        </p>
      </div>
    </PageFrame>
  );
}

function StudyNotes() {
  const terms = ["Term", "Definition", "Example", "Connection", "Question"];

  return (
    <PageFrame>
      <TemplateHeader
        eyebrow="Study notes"
        title="Build a map of the idea"
        metaLabel="Subject"
        metaPlaceholder="Add a subject"
      />

      <div className="mt-5 flex items-end gap-6 border-b border-slate-200 pb-4">
        <span className="text-[8px] font-semibold tracking-[0.22em] text-slate-400 uppercase">
          Topic
        </span>
        <span className="flex-1 text-[11px] text-slate-400">
          What are you learning today?
        </span>
      </div>

      <div className="mt-6 grid min-h-0 flex-1 grid-cols-[0.85fr_1.35fr] gap-8">
        <section className="min-h-0">
          <SectionLabel accent="text-indigo-500">Key terms</SectionLabel>
          <div className="mt-3 space-y-4">
            {terms.map((term) => (
              <div key={term}>
                <p className="text-[9px] font-medium text-slate-400">{term}</p>
                <Rule className="mt-1.5" />
              </div>
            ))}
          </div>
        </section>

        <section className="min-h-0">
          <SectionLabel>Notes</SectionLabel>
          <WritingLines count={16} className="mt-3" />
        </section>
      </div>

      <div className="mt-6 shrink-0 rounded-xl border border-indigo-100 bg-indigo-50/40 p-4">
        <SectionLabel accent="text-indigo-500">Recall check</SectionLabel>
        <div className="mt-1 grid grid-cols-2 gap-x-6">
          <CheckRow>Explain it in my own words</CheckRow>
          <CheckRow>Connect it to something I know</CheckRow>
          <CheckRow>Find one real example</CheckRow>
          <CheckRow>Ask what I still don&apos;t know</CheckRow>
        </div>
      </div>
    </PageFrame>
  );
}

function CornellNotes() {
  return (
    <PageFrame>
      <TemplateHeader
        eyebrow="Cornell notes"
        title="Capture, then distill"
        metaLabel="Course"
        metaPlaceholder="Add a course"
      />

      <div className="mt-6 flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-teal-100">
        <div className="grid min-h-0 flex-1 grid-cols-[32%_1fr]">
          <section className="min-h-0 border-r border-teal-100 bg-teal-50/30 p-4">
            <SectionLabel accent="text-teal-600">Cues & questions</SectionLabel>
            <WritingLines count={14} className="mt-3" />
          </section>
          <section className="min-h-0 bg-white/50 p-4">
            <SectionLabel>Notes</SectionLabel>
            <WritingLines count={19} className="mt-3" />
          </section>
        </div>

        <div className="shrink-0 border-t border-teal-100 bg-teal-50/50 p-4">
          <SectionLabel accent="text-teal-600">Summary</SectionLabel>
          <p className="mt-1.5 text-[11px] text-slate-400">
            In two sentences, what is the heart of this?
          </p>
          <WritingLines count={2} className="mt-2" />
        </div>
      </div>
    </PageFrame>
  );
}

function ResearchPage() {
  return (
    <PageFrame>
      <TemplateHeader
        eyebrow="Research"
        title="Ask a better question"
        metaLabel="Status"
        metaPlaceholder="Exploring"
      />

      <section className="mt-6 rounded-xl border border-cyan-100 bg-cyan-50/40 px-4 py-3">
        <SectionLabel accent="text-cyan-600">Research question</SectionLabel>
        <p className="mt-1.5 text-[11px] text-slate-400">
          What exactly are you trying to understand?
        </p>
      </section>

      <div className="mt-5 grid min-h-0 flex-1 grid-cols-[1.15fr_1fr] gap-8">
        <section className="flex min-h-0 flex-col">
          <SectionLabel>Sources</SectionLabel>
          <div className="mt-3 overflow-hidden rounded-lg border border-slate-200">
            <div className="grid grid-cols-[1fr_0.75fr] border-b border-slate-200 bg-slate-50/70 px-3 py-2 text-[8px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
              <span>Source</span>
              <span>Key takeaway</span>
            </div>
            {[0, 1, 2, 3].map((row) => (
              <div
                key={row}
                className="grid grid-cols-[1fr_0.75fr] border-b border-slate-100 px-3 py-3 last:border-b-0"
              >
                <span className="text-[10px] text-slate-300">
                  Add title or link
                </span>
                <Rule className="mt-2" />
              </div>
            ))}
          </div>

          <div className="mt-6 flex-1">
            <SectionLabel>Findings</SectionLabel>
            <WritingLines count={7} className="mt-3" />
          </div>
        </section>

        <aside className="flex min-h-0 flex-col gap-6">
          <section>
            <SectionLabel accent="text-emerald-500">Next steps</SectionLabel>
            <div className="mt-2">
              <CheckRow>Follow up on the open question</CheckRow>
              <CheckRow>Test the assumption</CheckRow>
              <CheckRow>Share a first summary</CheckRow>
            </div>
          </section>

          <section className="flex-1">
            <SectionLabel accent="text-amber-500">Loose threads</SectionLabel>
            <WritingLines count={8} className="mt-3" />
          </section>
        </aside>
      </div>
    </PageFrame>
  );
}

function ProjectPlan() {
  const milestones = ["Scope", "Build", "Review", "Ship"];

  return (
    <PageFrame>
      <TemplateHeader
        eyebrow="Project planning"
        title="Make the path visible"
        metaLabel="Target"
        metaPlaceholder="Add a date"
      />

      <section className="mt-6 rounded-xl border border-blue-100 bg-blue-50/40 px-4 py-3">
        <SectionLabel accent="text-blue-600">Objective</SectionLabel>
        <p className="mt-1.5 text-[11px] text-slate-400">
          One sentence that describes what done looks like.
        </p>
      </section>

      <div className="mt-7">
        <div className="relative flex justify-between">
          <div className="absolute top-[7px] right-0 left-0 h-px bg-blue-100" />
          {milestones.map((milestone, index) => (
            <div
              key={milestone}
              className="relative flex flex-col items-center gap-2"
            >
              <span
                className={cn(
                  "size-3.5 rounded-full border-2 bg-white",
                  index === 0
                    ? "border-blue-500 bg-blue-500"
                    : "border-blue-200",
                )}
              />
              <span className="text-[8px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                {milestone}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-7 grid min-h-0 flex-1 grid-cols-[1.35fr_0.9fr] gap-8">
        <section className="min-h-0">
          <SectionLabel>Tasks</SectionLabel>
          <div className="mt-2">
            {[0, 1, 2, 3, 4, 5].map((row) => (
              <div
                key={row}
                className="flex items-center gap-3 border-b border-slate-100 py-3"
              >
                <span className="size-3 shrink-0 rounded-[3px] border border-slate-300" />
                <Rule className="flex-1" />
                <span className="w-14 text-right text-[8px] text-slate-300">
                  Owner
                </span>
              </div>
            ))}
          </div>
        </section>

        <aside className="flex min-h-0 flex-col gap-6">
          <section>
            <SectionLabel accent="text-rose-500">Risks & unknowns</SectionLabel>
            <WritingLines count={5} className="mt-3" />
          </section>
          <section className="flex-1">
            <SectionLabel accent="text-emerald-500">Definition of done</SectionLabel>
            <WritingLines count={5} className="mt-3" />
          </section>
        </aside>
      </div>
    </PageFrame>
  );
}

function TechnicalNotes() {
  return (
    <PageFrame>
      <TemplateHeader
        eyebrow="Technical notes"
        title="Decisions, not just details"
        metaLabel="Status"
        metaPlaceholder="Proposed"
      />

      <div className="mt-5 grid grid-cols-3 gap-4 rounded-lg border border-slate-200 bg-slate-50/50 px-4 py-3">
        {[
          ["Owner", "Add a name"],
          ["Date", "June 11"],
          ["Review", "Next sprint"],
        ].map(([label, value]) => (
          <div key={label}>
            <p className="text-[8px] font-semibold tracking-[0.18em] text-slate-400 uppercase">
              {label}
            </p>
            <p className="mt-1 text-[10px] text-slate-500">{value}</p>
          </div>
        ))}
      </div>

      <div className="mt-5 grid min-h-0 flex-1 grid-cols-[1.25fr_0.95fr] gap-7">
        <section className="flex min-h-0 flex-col">
          <SectionLabel>Context</SectionLabel>
          <WritingLines count={5} className="mt-2.5" />

          <div className="mt-5">
            <SectionLabel accent="text-violet-500">Decision</SectionLabel>
            <div className="mt-2 rounded-lg border border-violet-100 bg-violet-50/40 p-3">
              <p className="text-[10px] leading-relaxed text-slate-500">
                We will keep pages independent and composable, so a notebook can
                mix formats without locking anyone into one structure.
              </p>
            </div>
          </div>

          <div className="mt-5 flex min-h-0 flex-1 flex-col">
            <SectionLabel accent="text-emerald-500">Open questions</SectionLabel>
            <div className="mt-1">
              <CheckRow>How do we migrate existing notebooks?</CheckRow>
              <CheckRow>What does the offline path look like?</CheckRow>
            </div>
          </div>
        </section>

        <aside className="flex min-h-0 flex-col">
          <SectionLabel accent="text-slate-500">Snippet</SectionLabel>
          <div className="mt-2.5 flex-1 overflow-hidden rounded-lg bg-slate-900 p-4 font-mono text-[9px] leading-relaxed text-slate-300">
            <div className="mb-2 flex gap-1.5">
              <span className="size-1.5 rounded-full bg-rose-400" />
              <span className="size-1.5 rounded-full bg-amber-400" />
              <span className="size-1.5 rounded-full bg-emerald-400" />
            </div>
            <p>
              <span className="text-violet-300">type</span> Page = {"{"}
            </p>
            <p className="pl-4">
              id: <span className="text-sky-300">string</span>;
            </p>
            <p className="pl-4">
              template: <span className="text-sky-300">Template</span>;
            </p>
            <p className="pl-4">
              position: <span className="text-sky-300">number</span>;
            </p>
            <p>{"}"};</p>
            <p className="mt-3 text-slate-500">{"// keep it legible"}</p>
            <p className="text-emerald-300">export const pages = ...</p>
          </div>

          <div className="mt-5">
            <SectionLabel accent="text-amber-500">Sketch</SectionLabel>
            <div className="mt-2.5 grid h-[150px] place-items-center rounded-lg border border-dashed border-slate-200 bg-white/60">
              <span className="text-[9px] text-slate-300">
                Drop a diagram or sketch here
              </span>
            </div>
          </div>
        </aside>
      </div>
    </PageFrame>
  );
}
