"use client";

import { HugeiconsIcon } from "@hugeicons/react";
import {
  DashedLineIcon,
  EraserIcon,
  HighlighterIcon,
  LassoIcon,
  PaletteIcon,
  Pen01Icon,
  Redo02Icon,
  Shapes01Icon,
  TextFontIcon,
  Undo02Icon,
} from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@hugeicons/react";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

const DRAWING_TOOLS: {
  id: string;
  label: string;
  icon: IconSvgElement;
  mobileHidden?: boolean;
}[] = [
  { id: "pen", label: "Pen", icon: Pen01Icon },
  { id: "highlighter", label: "Highlighter", icon: HighlighterIcon },
  { id: "eraser", label: "Eraser", icon: EraserIcon },
  { id: "shapes", label: "Shapes", icon: Shapes01Icon },
  { id: "lasso", label: "Lasso", icon: LassoIcon, mobileHidden: true },
  { id: "line", label: "Line", icon: DashedLineIcon, mobileHidden: true },
  { id: "text", label: "Text", icon: TextFontIcon, mobileHidden: true },
];

const HISTORY_TOOLS: {
  id: string;
  label: string;
  icon: IconSvgElement;
}[] = [
  { id: "undo", label: "Undo", icon: Undo02Icon },
  { id: "redo", label: "Redo", icon: Redo02Icon },
];

const PEN_COLORS = ["bg-slate-900", "bg-violet-500", "bg-sky-500"];

/**
 * Floating island reserved for the drawing surface. The controls are rendered
 * now so the workspace layout is final; drawing behaviour lands later.
 */
export function DrawingToolbar() {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-5 z-20 flex justify-center px-3 sm:px-4">
      <div className="pointer-events-auto flex max-w-full items-center gap-1 rounded-full border border-border/80 bg-background/90 p-1 shadow-[0_18px_50px_-24px_rgba(15,23,42,0.55)] ring-1 ring-foreground/5 backdrop-blur-xl sm:p-1.5">
        <div className="flex items-center gap-0.5">
          {DRAWING_TOOLS.map((tool) => (
            <PlaceholderTool
              key={tool.id}
              label={tool.label}
              icon={tool.icon}
              className={tool.mobileHidden ? "hidden sm:flex" : undefined}
            />
          ))}
        </div>

        <span className="mx-1 hidden h-5 w-px bg-border sm:block" />

        <div className="hidden items-center gap-1.5 px-1.5 sm:flex">
          {PEN_COLORS.map((color, index) => (
            <span
              key={color}
              aria-hidden="true"
              className={cn(
                "size-3 rounded-full ring-1 ring-black/10 ring-offset-1 ring-offset-background",
                color,
                index === 0 && "ring-2 ring-slate-900/70",
              )}
            />
          ))}
        </div>

        <span className="mx-1 hidden h-5 w-px bg-border sm:block" />

        <div className="hidden items-center gap-0.5 sm:flex">
          {HISTORY_TOOLS.map((tool) => (
            <PlaceholderTool
              key={tool.id}
              label={tool.label}
              icon={tool.icon}
            />
          ))}
          <PlaceholderTool label="Pen color" icon={PaletteIcon} />
        </div>

        <span className="ml-1.5 hidden rounded-full bg-violet-50 px-2.5 py-1 text-[9px] font-semibold tracking-[0.14em] text-violet-600 uppercase sm:inline-flex dark:bg-violet-400/10 dark:text-violet-300">
          Soon
        </span>
      </div>
    </div>
  );
}

function PlaceholderTool({
  label,
  icon,
  className,
}: {
  label: string;
  icon: IconSvgElement;
  className?: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-disabled="true"
            aria-label={`${label} — coming soon`}
            onClick={(event) => event.preventDefault()}
            className={cn(
              "flex size-8 cursor-not-allowed items-center justify-center rounded-full text-muted-foreground/75 transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50",
              className,
            )}
          />
        }
      >
        <HugeiconsIcon icon={icon} size={16} strokeWidth={1.6} />
      </TooltipTrigger>
      <TooltipContent sideOffset={10}>
        <span>{label}</span>
        <span className="text-background/55">· Coming soon</span>
      </TooltipContent>
    </Tooltip>
  );
}
