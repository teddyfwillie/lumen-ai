"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowUpRight01Icon,
  CircleIcon,
  MinusSignIcon,
  Redo02Icon,
  SquareIcon,
  Undo02Icon,
} from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@hugeicons/react";

import {
  InsertMenu,
  type InsertKind,
} from "@/components/notebooks/workspace/insert-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Kbd } from "@/components/ui/kbd";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  SHAPE_KINDS,
  STICKY_COLORS,
  type EditorTool,
  type ShapeKind,
  type StickyColor,
  type StrokeTool,
} from "@/lib/notebook-elements";
import {
  ERASER_PRESETS,
  THICKNESS_PRESETS,
  TOOL_LABELS,
  TOOL_PALETTES,
  TOOL_SHORTCUTS,
  type DrawingSettings,
  type EraserSettings,
  type ToolSettings,
} from "@/lib/drawing";
import { cn } from "@/lib/utils";

type ToolTrayProps = {
  tool: EditorTool;
  onToolChange: (tool: EditorTool) => void;
  settings: ToolSettings;
  onSettingsChange: (
    tool: StrokeTool,
    patch: Partial<DrawingSettings>,
  ) => void;
  onEraserChange: (patch: Partial<EraserSettings>) => void;
  shapeKind: ShapeKind;
  onShapeKindChange: (kind: ShapeKind) => void;
  stickyColor: StickyColor;
  onStickyColorChange: (color: StickyColor) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onInsert: (kind: InsertKind) => void;
  onInsertLink: (url: string) => void;
  onUploadImage: () => void;
  onUploadFile: () => void;
  onSelectAll: () => void;
  onClearSelection: () => void;
  disabled?: boolean;
};

const SHAPE_ICONS: Record<ShapeKind, IconSvgElement> = {
  rectangle: SquareIcon,
  ellipse: CircleIcon,
  line: MinusSignIcon,
  arrow: ArrowUpRight01Icon,
};

const TOOL_ORDER: StrokeTool[] = ["pen", "pencil", "highlighter"];

export type TrayDock = "bottom" | "left" | "right";

const DOCK_STORAGE_KEY = "lumen-tool-tray-dock";

function isTrayDock(value: string | null): value is TrayDock {
  return value === "bottom" || value === "left" || value === "right";
}

function glyphTransform(active: boolean, dock: TrayDock): string {
  if (!active) {
    return "";
  }

  if (dock === "left") {
    return "translate-x-1.5 rotate-[7deg] scale-110 motion-reduce:translate-x-0 motion-reduce:rotate-0 motion-reduce:scale-100";
  }

  if (dock === "right") {
    return "-translate-x-1.5 rotate-[-7deg] scale-110 motion-reduce:translate-x-0 motion-reduce:rotate-0 motion-reduce:scale-100";
  }

  return "-translate-y-2.5 rotate-[7deg] scale-110 motion-reduce:translate-y-0 motion-reduce:rotate-0 motion-reduce:scale-100";
}

export function ToolTray({
  tool,
  onToolChange,
  settings,
  onSettingsChange,
  onEraserChange,
  shapeKind,
  onShapeKindChange,
  stickyColor,
  onStickyColorChange,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onInsert,
  onInsertLink,
  onUploadImage,
  onUploadFile,
  onSelectAll,
  onClearSelection,
  disabled,
}: ToolTrayProps) {
  const [openTool, setOpenTool] = useState<EditorTool | null>(null);
  const [dock, setDock] = useState<TrayDock>("bottom");
  const [dockHydrated, setDockHydrated] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [dropTarget, setDropTarget] = useState<TrayDock | null>(null);
  const dragRef = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  const vertical = dock !== "bottom";
  const popoverSide = dock === "left" ? "right" : dock === "right" ? "left" : "top";

  useEffect(() => {
    let storedDock: TrayDock | null = null;

    try {
      const stored = window.localStorage.getItem(DOCK_STORAGE_KEY);

      if (isTrayDock(stored)) {
        storedDock = stored;
      }
    } catch {
      // Storage can be unavailable in private browsing modes.
    }

    const frame = window.requestAnimationFrame(() => {
      if (storedDock) {
        setDock(storedDock);
      }

      setDockHydrated(true);
    });

    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!dockHydrated) {
      return;
    }

    try {
      window.localStorage.setItem(DOCK_STORAGE_KEY, dock);
    } catch {
      // Storage can be unavailable in private browsing modes.
    }
  }, [dock, dockHydrated]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setOpenTool(null);
    });

    return () => window.cancelAnimationFrame(frame);
  }, [tool, dock]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpenTool(null);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  function resolveDropZone(
    x: number,
    y: number,
    grip: HTMLElement,
  ): TrayDock | null {
    const root = grip.closest<HTMLElement>("[data-tool-tray-root]");
    const bounds = root?.getBoundingClientRect() ?? {
      left: 0,
      top: 0,
      right: window.innerWidth,
      bottom: window.innerHeight,
      width: window.innerWidth,
      height: window.innerHeight,
    };
    const sideMargin = Math.min(160, Math.max(64, bounds.width * 0.18));
    const bottomMargin = Math.min(160, Math.max(80, bounds.height * 0.2));

    if (x <= bounds.left + sideMargin) {
      return "left";
    }

    if (x >= bounds.right - sideMargin) {
      return "right";
    }

    if (y >= bounds.bottom - bottomMargin) {
      return "bottom";
    }

    return null;
  }

  function handleGripPointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { x: event.clientX, y: event.clientY, moved: false };
    setOpenTool(null);
  }

  function handleGripPointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const state = dragRef.current;

    if (!state) {
      return;
    }

    if (
      !state.moved &&
      Math.hypot(event.clientX - state.x, event.clientY - state.y) > 4
    ) {
      state.moved = true;
      setDragging(true);
    }

    if (!state.moved) {
      return;
    }

    const next = resolveDropZone(
      event.clientX,
      event.clientY,
      event.currentTarget,
    );

    setDropTarget((current) => (current === next ? current : next));
  }

  function handleGripPointerUp(event: ReactPointerEvent<HTMLButtonElement>) {
    const state = dragRef.current;

    if (!state) {
      return;
    }

    dragRef.current = null;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    setDragging(false);

    if (state.moved) {
      const target = resolveDropZone(
        event.clientX,
        event.clientY,
        event.currentTarget,
      );

      if (target) {
        setDock(target);
      }
    }

    setDropTarget(null);
  }

  function handleGripPointerCancel() {
    dragRef.current = null;
    setDragging(false);
    setDropTarget(null);
  }

  function handleToolClick(id: EditorTool) {
    if (tool !== id) {
      setOpenTool(null);
      onToolChange(id);
    }
  }

  function handleOpenChange(id: EditorTool, open: boolean) {
    if (open && tool !== id) {
      setOpenTool(null);
      return;
    }

    setOpenTool(open ? id : null);
  }

  return (
    <>
      {dragging ? (
        <div className="pointer-events-none absolute inset-0 z-[60]">
          <TrayDropZone
            dock="bottom"
            active={dropTarget === "bottom"}
            className="inset-x-0 bottom-0 h-[20%] min-h-20 max-h-40 rounded-t-3xl"
          />
          <TrayDropZone
            dock="left"
            active={dropTarget === "left"}
            className="inset-y-0 left-0 w-[18%] min-w-16 max-w-40 rounded-r-3xl"
          />
          <TrayDropZone
            dock="right"
            active={dropTarget === "right"}
            className="inset-y-0 right-0 w-[18%] min-w-16 max-w-40 rounded-l-3xl"
          />
        </div>
      ) : null}

      <div
        className={cn(
          "pointer-events-none absolute z-20",
          dock === "bottom" &&
            "inset-x-0 bottom-2 flex justify-center px-2 pb-[env(safe-area-inset-bottom)] sm:bottom-4",
          dock === "left" && "left-2 top-1/2 -translate-y-1/2 sm:left-3",
          dock === "right" && "right-2 top-1/2 -translate-y-1/2 sm:right-3",
        )}
      >
        <div
          role="toolbar"
          aria-label="Drawing and page tools"
          aria-orientation={vertical ? "vertical" : "horizontal"}
          className={cn(
            "pointer-events-auto relative flex max-w-[calc(100vw-1rem)] rounded-[26px] border [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
            vertical
              ? "max-h-[calc(100svh-8rem)] min-h-0 flex-col items-center gap-1 px-2 pt-6 pb-2"
              : "items-end gap-1 overflow-x-auto px-1.5 pt-5 pb-2 sm:gap-1.5 sm:px-2.5 sm:pt-6 sm:pb-2.5",
            "border-[#cfc4ae]/90 bg-gradient-to-b from-[#f7f2e8] via-[#e9e0cf] to-[#d8cbb4]",
            "shadow-[inset_0_2px_0_rgba(255,255,255,0.85),inset_0_-4px_9px_rgba(120,94,58,0.22),0_24px_54px_-26px_rgba(15,23,42,0.72)]",
            "ring-1 ring-white/50",
            "dark:border-white/10 dark:from-[#37322c] dark:via-[#282420] dark:to-[#1c1917]",
            "dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.12),inset_0_-5px_12px_rgba(0,0,0,0.55),0_26px_60px_-24px_rgba(0,0,0,0.95)]",
            "dark:ring-white/5",
            dragging && "ring-2 ring-violet-400/70",
            disabled && "opacity-60",
          )}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-50 [background-image:radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.65)_1px,transparent_0)] [background-size:5px_5px] dark:opacity-20"
          />
          <span
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute rounded-full bg-white/80 dark:bg-white/10",
              vertical
                ? "inset-y-6 left-[3px] w-px"
                : "inset-x-6 top-[3px] h-px",
            )}
          />

          <button
            type="button"
            aria-label="Dock handle: drag or use arrow keys to move the toolbar"
            title="Drag to an edge, or use ← → ↓ to dock"
            onPointerDown={handleGripPointerDown}
            onPointerMove={handleGripPointerMove}
            onPointerUp={handleGripPointerUp}
            onPointerCancel={handleGripPointerCancel}
            onLostPointerCapture={handleGripPointerCancel}
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft") {
                event.preventDefault();
                setDock("left");
              } else if (event.key === "ArrowRight") {
                event.preventDefault();
                setDock("right");
              } else if (event.key === "ArrowDown") {
                event.preventDefault();
                setDock("bottom");
              }
            }}
            className={cn(
              "absolute top-1 left-1/2 z-30 flex h-4 w-11 -translate-x-1/2 touch-none items-center justify-center rounded-full text-[#9a896d] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-violet-500/60 dark:text-white/40",
              dragging
                ? "cursor-grabbing text-violet-600 dark:text-violet-300"
                : "cursor-grab hover:text-[#5f5342] dark:hover:text-white/75",
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "grid gap-[3px]",
                vertical ? "grid-cols-2" : "grid-cols-3",
              )}
            >
              {Array.from({ length: 6 }).map((_, index) => (
                <span
                  key={index}
                  className="size-[2.5px] rounded-full bg-current"
                />
              ))}
            </span>
          </button>

          <div
            className={cn(
              "relative z-10 flex",
              vertical
                ? "min-h-0 w-full flex-1 flex-col items-center gap-0.5 overflow-y-auto px-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                : "items-end gap-0.5 sm:gap-1",
            )}
          >
            {TOOL_ORDER.map((id) => {
              const drawing = settings[id];
              const active = tool === id;

              return (
                <ToolSlot
                  key={id}
                  label={TOOL_LABELS[id]}
                  shortcut={TOOL_SHORTCUTS[id]}
                  active={active}
                  dock={dock}
                  open={openTool === id}
                  onOpenChange={(open) => handleOpenChange(id, open)}
                  onClick={() => handleToolClick(id)}
                  glyph={
                    <DrawingGlyph
                      tool={id}
                      color={drawing.color}
                      active={active}
                    />
                  }
                  popover={
                    <PopoverContent
                      align="center"
                      side={popoverSide}
                      sideOffset={16}
                      className="w-[min(92vw,19rem)] gap-3 rounded-2xl p-3.5 motion-reduce:animate-none"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span
                            className="size-2.5 rounded-full ring-1 ring-black/10"
                            style={{ backgroundColor: drawing.color }}
                          />
                          <span className="text-[13px] font-medium">
                            {TOOL_LABELS[id]}
                          </span>
                        </div>
                        <Kbd>{TOOL_SHORTCUTS[id]}</Kbd>
                      </div>

                      <DrawingControls
                        tool={id}
                        settings={drawing}
                        onChange={(patch) => onSettingsChange(id, patch)}
                      />
                    </PopoverContent>
                  }
                />
              );
            })}

            <TrayDivider vertical={vertical} />

            <ToolSlot
              label="Eraser"
              shortcut="E"
              active={tool === "eraser"}
              dock={dock}
              open={openTool === "eraser"}
              onOpenChange={(open) => handleOpenChange("eraser", open)}
              onClick={() => handleToolClick("eraser")}
              glyph={
                <EraserGlyph
                  mode={settings.eraser.mode}
                  active={tool === "eraser"}
                />
              }
              popover={
                <PopoverContent
                  align="center"
                  side={popoverSide}
                  sideOffset={16}
                  className="w-[min(92vw,18rem)] gap-3 rounded-2xl p-3.5 motion-reduce:animate-none"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-medium">Eraser</span>
                    <Kbd>E</Kbd>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-muted/70 p-1">
                    {(
                      [
                        {
                          id: "stroke",
                          label: "Stroke",
                        },
                        {
                          id: "pixel",
                          label: "Pixel",
                        },
                      ] as const
                    ).map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        aria-pressed={settings.eraser.mode === mode.id}
                        onClick={() => onEraserChange({ mode: mode.id })}
                        className={cn(
                          "rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                          settings.eraser.mode === mode.id
                            ? "bg-background text-foreground shadow-sm ring-1 ring-black/5 dark:ring-white/10"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>

                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    {settings.eraser.mode === "stroke"
                      ? "Touching a stroke removes the whole line. Great for cleanup."
                      : "Rubs transparent holes through strokes without deleting the rest."}
                  </p>

                  <div>
                    <div className="mb-1.5 text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                      Size
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {ERASER_PRESETS.map((width) => {
                        const selected = settings.eraser.width === width;

                        return (
                          <button
                            key={width}
                            type="button"
                            aria-label={`Eraser size ${width}`}
                            aria-pressed={selected}
                            onClick={() => onEraserChange({ width })}
                            className={cn(
                              "flex h-10 items-center justify-center rounded-lg border bg-background/40 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                              selected
                                ? "border-violet-500 bg-violet-500/10 ring-1 ring-violet-500/40"
                                : "border-border/70 hover:bg-muted",
                            )}
                          >
                            <span
                              className="rounded-full border border-slate-400/60 bg-white/70 shadow-inner dark:bg-white/20"
                              style={{
                                width: Math.min(24, Math.max(8, width * 0.65)),
                                height: Math.min(24, Math.max(8, width * 0.65)),
                              }}
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </PopoverContent>
              }
            />

            <ToolSlot
              label="Lasso"
              shortcut="L"
              active={tool === "lasso"}
              dock={dock}
              open={openTool === "lasso"}
              onOpenChange={(open) => handleOpenChange("lasso", open)}
              onClick={() => handleToolClick("lasso")}
              glyph={<LassoGlyph active={tool === "lasso"} />}
              popover={
                <PopoverContent
                  align="center"
                  side={popoverSide}
                  sideOffset={16}
                  className="w-[min(92vw,18rem)] gap-3 rounded-2xl p-3.5 motion-reduce:animate-none"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-medium">Lasso select</span>
                    <Kbd>L</Kbd>
                  </div>
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    Draw a loop around strokes, notes, or shapes. Everything inside
                    is selected when you release.
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={onSelectAll}
                      className="h-8 rounded-lg border border-border/70 bg-background/60 text-[11px] font-medium transition-colors hover:bg-muted"
                    >
                      Select all
                    </button>
                    <button
                      type="button"
                      onClick={onClearSelection}
                      className="h-8 rounded-lg border border-border/70 bg-background/60 text-[11px] font-medium transition-colors hover:bg-muted"
                    >
                      Clear
                    </button>
                  </div>
                </PopoverContent>
              }
            />

            <TrayDivider vertical={vertical} />

            <ShapeTool
              active={tool === "shape"}
              dock={dock}
              shapeKind={shapeKind}
              onShapeKindChange={onShapeKindChange}
              onToolChange={onToolChange}
            />

            <StickyTool
              active={tool === "sticky"}
              dock={dock}
              stickyColor={stickyColor}
              onStickyColorChange={onStickyColorChange}
              onToolChange={onToolChange}
            />

            <TrayDivider vertical={vertical} />

            <TrayAction
              label="Undo"
              shortcut="⌘Z"
              icon={Undo02Icon}
              onClick={onUndo}
              disabled={!canUndo}
            />
            <TrayAction
              label="Redo"
              shortcut="⇧⌘Z"
              icon={Redo02Icon}
              onClick={onRedo}
              disabled={!canRedo}
            />

            <TrayDivider vertical={vertical} />

            <div className="relative flex h-[52px] items-center px-0.5">
              <InsertMenu
                onInsert={onInsert}
                onInsertLink={onInsertLink}
                onUploadImage={onUploadImage}
                onUploadFile={onUploadFile}
                disabled={disabled}
                side={popoverSide}
                className="size-8"
              />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

function TrayDivider({ vertical }: { vertical: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "shrink-0 self-center",
        vertical
          ? "my-0.5 h-px w-8 bg-gradient-to-r from-transparent via-[#b9ab92]/70 to-transparent dark:via-white/15"
          : "mx-0.5 h-9 w-px bg-gradient-to-b from-transparent via-[#b9ab92]/70 to-transparent dark:via-white/15",
      )}
    />
  );
}

function TrayDropZone({
  dock,
  active,
  className,
}: {
  dock: TrayDock;
  active: boolean;
  className?: string;
}) {
  const label =
    dock === "left"
      ? "Dock left"
      : dock === "right"
        ? "Dock right"
        : "Dock bottom";

  return (
    <div
      className={cn(
        "absolute flex items-center justify-center border-2 border-dashed transition-colors duration-150 backdrop-blur-[1px] motion-reduce:transition-none",
        active
          ? "border-violet-400 bg-violet-500/15 text-violet-700 dark:border-violet-400 dark:bg-violet-500/20 dark:text-violet-200"
          : "border-slate-400/70 bg-slate-900/[0.04] text-slate-600 dark:border-white/20 dark:bg-white/[0.04] dark:text-white/50",
        className,
      )}
    >
      <span className="rounded-full bg-white/85 px-2 py-0.5 text-[10px] font-semibold tracking-[0.14em] uppercase shadow-sm dark:bg-black/50">
        {label}
      </span>
    </div>
  );
}

function ToolSlot({
  label,
  shortcut,
  active,
  dock,
  open,
  onOpenChange,
  onClick,
  glyph,
  popover,
}: {
  label: string;
  shortcut: string;
  active: boolean;
  dock: TrayDock;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onClick: () => void;
  glyph: ReactNode;
  popover: ReactNode;
}) {
  return (
    <Popover open={open} onOpenChange={(next) => onOpenChange(next)}>
      <PopoverTrigger
        render={
          <button
            type="button"
            aria-label={`${label} (${shortcut})`}
            aria-pressed={active}
            title={`${label} (${shortcut})`}
            onClick={onClick}
            className={cn(
              "group/tool relative flex h-[62px] w-[42px] shrink-0 items-end justify-center rounded-[13px] outline-none",
              "transition-colors focus-visible:ring-2 focus-visible:ring-violet-500/60 sm:w-[46px]",
            )}
          />
        }
      >
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-x-1 top-3 bottom-1 rounded-[10px] transition-all duration-300 motion-reduce:transition-none",
            "bg-gradient-to-b from-black/[0.09] to-white/35 shadow-[inset_0_2px_5px_rgba(15,23,42,0.16),inset_0_-1px_0_rgba(255,255,255,0.55)]",
            "dark:from-black/45 dark:to-white/[0.035] dark:shadow-[inset_0_2px_6px_rgba(0,0,0,0.6),inset_0_-1px_0_rgba(255,255,255,0.08)]",
            active && "from-black/[0.16] to-white/20 dark:from-black/60",
          )}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-2 bottom-1 h-2.5 rounded-full bg-black/15 blur-[3px] dark:bg-black/50"
        />

        <span
          className={cn(
            "relative z-10 mb-0.5 block h-[50px] w-[32px] origin-bottom drop-shadow-[0_6px_5px_rgba(15,23,42,0.28)]",
            "transition-transform duration-300 ease-out will-change-transform motion-reduce:transition-none",
            active
              ? `${glyphTransform(active, dock)} drop-shadow-[0_14px_10px_rgba(15,23,42,0.38)]`
              : "translate-y-0 rotate-0",
          )}
        >
          {glyph}
        </span>
      </PopoverTrigger>
      {popover}
    </Popover>
  );
}

function TrayAction({
  label,
  shortcut,
  icon,
  onClick,
  disabled,
}: {
  label: string;
  shortcut: string;
  icon: IconSvgElement;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={`${label} (${shortcut})`}
      title={`${label} (${shortcut})`}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "my-1 flex size-9 shrink-0 items-center justify-center self-center rounded-full border text-muted-foreground transition-all outline-none",
        "border-white/50 bg-gradient-to-b from-white/80 to-[#e2d8c4] shadow-[0_2px_4px_rgba(60,45,20,0.18),inset_0_1px_0_rgba(255,255,255,0.9)]",
        "hover:-translate-y-0.5 hover:text-foreground active:translate-y-0 active:shadow-inner",
        "focus-visible:ring-2 focus-visible:ring-violet-500/60 motion-reduce:transition-none motion-reduce:hover:translate-y-0",
        "dark:border-white/10 dark:from-white/15 dark:to-white/5 dark:shadow-[0_2px_5px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.14)]",
        disabled && "pointer-events-none opacity-35",
      )}
    >
      <HugeiconsIcon icon={icon} size={16} strokeWidth={1.8} />
    </button>
  );
}

function ShapeTool({
  active,
  dock,
  shapeKind,
  onShapeKindChange,
  onToolChange,
}: {
  active: boolean;
  dock: TrayDock;
  shapeKind: ShapeKind;
  onShapeKindChange: (kind: ShapeKind) => void;
  onToolChange: (tool: EditorTool) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            aria-label="Shapes (S)"
            aria-pressed={active}
            title="Shapes (S)"
            onClick={() => {
              if (!active) {
                onToolChange("shape");
              }
            }}
            className="group/tool relative flex h-[62px] w-[42px] shrink-0 items-end justify-center rounded-[13px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-500/60 sm:w-[46px]"
          />
        }
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-1 top-3 bottom-1 rounded-[10px] bg-gradient-to-b from-black/[0.09] to-white/35 shadow-[inset_0_2px_5px_rgba(15,23,42,0.16),inset_0_-1px_0_rgba(255,255,255,0.55)] dark:from-black/45 dark:to-white/[0.035] dark:shadow-[inset_0_2px_6px_rgba(0,0,0,0.6),inset_0_-1px_0_rgba(255,255,255,0.08)]"
        />
        <span
          className={cn(
            "relative z-10 mb-0.5 block h-[50px] w-[32px] origin-bottom drop-shadow-[0_6px_5px_rgba(15,23,42,0.28)] transition-transform duration-300 ease-out motion-reduce:transition-none",
            glyphTransform(active, dock),
          )}
        >
          <ShapeGlyph />
        </span>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="center"
        side={dock === "left" ? "right" : dock === "right" ? "left" : "top"}
        sideOffset={14}
        className="w-44"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel>Shape</DropdownMenuLabel>
          {SHAPE_KINDS.map((shape) => {
            const Icon = SHAPE_ICONS[shape.id];

            return (
              <DropdownMenuItem
                key={shape.id}
                onClick={() => {
                  onShapeKindChange(shape.id);
                  onToolChange("shape");
                }}
              >
                <HugeiconsIcon icon={Icon} size={14} strokeWidth={1.8} />
                {shape.label}
                {shape.id === shapeKind ? (
                  <span className="ml-auto text-[10px] text-violet-600">
                    Active
                  </span>
                ) : null}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function StickyTool({
  active,
  dock,
  stickyColor,
  onStickyColorChange,
  onToolChange,
}: {
  active: boolean;
  dock: TrayDock;
  stickyColor: StickyColor;
  onStickyColorChange: (color: StickyColor) => void;
  onToolChange: (tool: EditorTool) => void;
}) {
  const activeSticky =
    STICKY_COLORS.find((color) => color.id === stickyColor) ?? STICKY_COLORS[0];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            aria-label="Sticky note (N)"
            aria-pressed={active}
            title="Sticky note (N)"
            onClick={() => {
              if (!active) {
                onToolChange("sticky");
              }
            }}
            className="group/tool relative flex h-[62px] w-[42px] shrink-0 items-end justify-center rounded-[13px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-500/60 sm:w-[46px]"
          />
        }
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-1 top-3 bottom-1 rounded-[10px] bg-gradient-to-b from-black/[0.09] to-white/35 shadow-[inset_0_2px_5px_rgba(15,23,42,0.16),inset_0_-1px_0_rgba(255,255,255,0.55)] dark:from-black/45 dark:to-white/[0.035] dark:shadow-[inset_0_2px_6px_rgba(0,0,0,0.6),inset_0_-1px_0_rgba(255,255,255,0.08)]"
        />
        <span
          className={cn(
            "relative z-10 mb-0.5 block h-[50px] w-[32px] origin-bottom drop-shadow-[0_6px_5px_rgba(15,23,42,0.28)] transition-transform duration-300 ease-out motion-reduce:transition-none",
            glyphTransform(active, dock),
          )}
        >
          <StickyGlyph hex={activeSticky.hex} />
        </span>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="center"
        side={dock === "left" ? "right" : dock === "right" ? "left" : "top"}
        sideOffset={14}
        className="w-48"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel>Sticky colour</DropdownMenuLabel>
          {STICKY_COLORS.map((color) => (
            <DropdownMenuItem
              key={color.id}
              onClick={() => {
                onStickyColorChange(color.id);
                onToolChange("sticky");
              }}
            >
              <span
                className="size-3.5 rounded-full ring-1 ring-black/10"
                style={{ backgroundColor: color.hex }}
              />
              {color.label}
              {color.id === stickyColor ? (
                <span className="ml-auto text-[10px] text-violet-600">Active</span>
              ) : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function DrawingControls({
  tool,
  settings,
  onChange,
}: {
  tool: StrokeTool;
  settings: DrawingSettings;
  onChange: (patch: Partial<DrawingSettings>) => void;
}) {
  const palette = TOOL_PALETTES[tool];
  const presets = THICKNESS_PRESETS[tool];
  const custom = !palette.includes(settings.color);

  return (
    <>
      <div>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
            Colour
          </span>
          <span className="font-mono text-[10px] text-muted-foreground">
            {settings.color.toUpperCase()}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {palette.map((color) => {
            const selected = settings.color.toLowerCase() === color;

            return (
              <button
                key={color}
                type="button"
                aria-label={`Colour ${color}`}
                aria-pressed={selected}
                onClick={() => onChange({ color })}
                className={cn(
                  "size-7 rounded-full ring-1 ring-black/10 transition-transform outline-none hover:scale-110 focus-visible:ring-2 focus-visible:ring-violet-500/70",
                  selected && "ring-2 ring-violet-500 ring-offset-2 ring-offset-popover",
                )}
                style={{ backgroundColor: color }}
              />
            );
          })}

          <label
            className={cn(
              "relative flex size-7 cursor-pointer items-center justify-center rounded-full bg-[conic-gradient(from_0deg,#f87171,#fbbf24,#4ade80,#38bdf8,#a78bfa,#f472b6,#f87171)] ring-1 ring-black/10 transition-transform hover:scale-110",
              custom && "ring-2 ring-violet-500 ring-offset-2 ring-offset-popover",
            )}
            title="Custom colour"
          >
            <span
              className="flex size-4 items-center justify-center rounded-full bg-popover text-[10px] leading-none font-semibold text-muted-foreground"
              style={custom ? { backgroundColor: settings.color } : undefined}
            >
              {custom ? "" : "+"}
            </span>
            <input
              type="color"
              value={settings.color}
              aria-label="Custom colour"
              onChange={(event) => onChange({ color: event.target.value })}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
          </label>
        </div>
      </div>

      <div>
        <div className="mb-2 text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
          Thickness
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {presets.map((width) => {
            const selected = Math.abs(settings.width - width) < 0.01;
            const preview = Math.min(20, Math.max(1.5, width));

            return (
              <button
                key={width}
                type="button"
                aria-label={`Thickness ${width}`}
                aria-pressed={selected}
                onClick={() => onChange({ width })}
                className={cn(
                  "flex h-10 items-center justify-center rounded-lg border bg-background/40 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                  selected
                    ? "border-violet-500 bg-violet-500/10 ring-1 ring-violet-500/40"
                    : "border-border/70 hover:bg-muted",
                )}
              >
                <span
                  className="rounded-full"
                  style={{
                    width: 26,
                    height: preview,
                    backgroundColor: settings.color,
                    opacity: tool === "highlighter" ? 0.68 : 1,
                  }}
                />
              </button>
            );
          })}
        </div>
      </div>

      {tool === "highlighter" ? (
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
              Opacity
            </span>
            <span className="text-[10px] text-muted-foreground tabular-nums">
              {Math.round(settings.opacity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={10}
            max={70}
            step={5}
            value={Math.round(settings.opacity * 100)}
            aria-label="Highlighter opacity"
            onChange={(event) =>
              onChange({ opacity: Number(event.target.value) / 100 })
            }
            className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-muted accent-violet-600"
          />
        </div>
      ) : null}
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Physical tool illustrations                                                */
/* -------------------------------------------------------------------------- */

function useGradientId(prefix: string) {
  return `${prefix}-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
}

function DrawingGlyph({
  tool,
  color,
  active,
}: {
  tool: StrokeTool;
  color: string;
  active: boolean;
}) {
  if (tool === "pencil") {
    return <PencilGlyph color={color} active={active} />;
  }

  if (tool === "highlighter") {
    return <HighlighterGlyph color={color} active={active} />;
  }

  return <PenGlyph color={color} active={active} />;
}

function PenGlyph({ color, active }: { color: string; active: boolean }) {
  const barrel = useGradientId("pen-barrel");
  const metal = useGradientId("pen-metal");
  const cap = useGradientId("pen-cap");

  return (
    <svg viewBox="0 0 36 60" className="h-full w-full overflow-visible" aria-hidden="true">
      <defs>
        <linearGradient id={barrel} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.45" />
          <stop offset="0.16" stopColor={color} />
          <stop offset="0.62" stopColor={color} />
          <stop offset="0.88" stopColor="#000000" stopOpacity="0.28" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0.18" />
        </linearGradient>
        <linearGradient id={metal} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#f8fafc" />
          <stop offset="0.35" stopColor="#cbd5e1" />
          <stop offset="0.62" stopColor="#64748b" />
          <stop offset="1" stopColor="#e2e8f0" />
        </linearGradient>
        <linearGradient id={cap} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#475569" />
          <stop offset="0.2" stopColor="#1e293b" />
          <stop offset="0.75" stopColor="#0f172a" />
          <stop offset="1" stopColor="#334155" />
        </linearGradient>
      </defs>

      <ellipse cx="18" cy="56.5" rx="9" ry="2.2" fill="#0f172a" opacity="0.2" />

      <rect x="13.5" y="6" width="9" height="15" rx="4.4" fill={`url(#${cap})`} stroke="#0f172a" strokeOpacity="0.35" />
      <rect x="20.2" y="7.5" width="2" height="10" rx="1" fill={`url(#${metal})`} opacity="0.9" />
      <rect x="13.6" y="19.5" width="8.8" height="3.4" rx="1" fill={`url(#${metal})`} />

      <rect x="13.5" y="22.4" width="9" height="22.6" rx="2.2" fill={`url(#${barrel})`} stroke="#0f172a" strokeOpacity="0.22" />
      <rect x="15.2" y="24" width="1.7" height="16.5" rx="0.85" fill="#ffffff" opacity="0.38" />
      <rect x="13.5" y="42.5" width="9" height="6.5" rx="2.2" fill="#1e293b" opacity="0.78" />

      <path d="M15.1 48.6 L20.9 48.6 L19.2 55.2 L17 55.2 Z" fill={`url(#${metal})`} stroke="#334155" strokeWidth="0.3" />
      <circle cx="18" cy="55.5" r="1.15" fill="#475569" />
      <circle cx="17.6" cy="55.1" r="0.35" fill="#f8fafc" opacity="0.9" />

      {active ? (
        <path
          d="M12 31 C8 31 6.5 35 7 38"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.5"
          strokeWidth="1"
          strokeLinecap="round"
        />
      ) : null}
    </svg>
  );
}

function PencilGlyph({ color, active }: { color: string; active: boolean }) {
  const body = useGradientId("pencil-body");
  const wood = useGradientId("pencil-wood");
  const ferrule = useGradientId("pencil-ferrule");
  const eraser = useGradientId("pencil-eraser");

  return (
    <svg viewBox="0 0 36 60" className="h-full w-full overflow-visible" aria-hidden="true">
      <defs>
        <linearGradient id={body} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.35" />
          <stop offset="0.18" stopColor={color} />
          <stop offset="0.55" stopColor={color} />
          <stop offset="0.82" stopColor="#000000" stopOpacity="0.28" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0.16" />
        </linearGradient>
        <linearGradient id={wood} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#f6e3bb" />
          <stop offset="0.5" stopColor="#e7c48d" />
          <stop offset="1" stopColor="#c99a5a" />
        </linearGradient>
        <linearGradient id={ferrule} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#e2e8f0" />
          <stop offset="0.35" stopColor="#94a3b8" />
          <stop offset="0.7" stopColor="#e2e8f0" />
          <stop offset="1" stopColor="#64748b" />
        </linearGradient>
        <linearGradient id={eraser} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fecdd3" />
          <stop offset="0.55" stopColor="#fda4af" />
          <stop offset="1" stopColor="#be123c" stopOpacity="0.7" />
        </linearGradient>
      </defs>

      <ellipse cx="18" cy="56.5" rx="9" ry="2.2" fill="#0f172a" opacity="0.2" />

      <rect x="13.7" y="4" width="8.6" height="7.5" rx="3.4" fill={`url(#${eraser})`} stroke="#be123c" strokeOpacity="0.25" />
      <rect x="13.7" y="10.4" width="8.6" height="5.4" rx="1" fill={`url(#${ferrule})`} />
      <path d="M13.9 11.5 H22.1 M13.9 13 H22.1 M13.9 14.5 H22.1" stroke="#475569" strokeWidth="0.4" opacity="0.55" />

      <rect x="13.7" y="15.6" width="8.6" height="28.6" rx="0.9" fill={`url(#${body})`} stroke="#0f172a" strokeOpacity="0.18" />
      <path d="M15 17 H17 V42 H15 Z" fill="#ffffff" opacity="0.22" />
      <path d="M19.4 17 H20.1 V42 H19.4 Z" fill="#0f172a" opacity="0.12" />

      <path d="M13.7 44.2 H22.3 L19.4 51.4 H16.6 Z" fill={`url(#${wood})`} stroke="#b98a4a" strokeOpacity="0.35" strokeWidth="0.35" />
      <path d="M16.6 51.4 H19.4 L18.35 55.9 H17.65 Z" fill="#334155" />
      <path d="M17.65 55.9 H18.35 L18.1 57.2 H17.9 Z" fill="#0f172a" />

      {active ? (
        <path
          d="M12 29 C8 30 7 34 7.5 37"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.5"
          strokeWidth="1"
          strokeLinecap="round"
        />
      ) : null}
    </svg>
  );
}

function HighlighterGlyph({
  color,
  active,
}: {
  color: string;
  active: boolean;
}) {
  const barrel = useGradientId("hl-barrel");
  const ink = useGradientId("hl-ink");
  const cap = useGradientId("hl-cap");

  return (
    <svg viewBox="0 0 36 60" className="h-full w-full overflow-visible" aria-hidden="true">
      <defs>
        <linearGradient id={barrel} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.55" />
          <stop offset="0.2" stopColor={color} stopOpacity="0.72" />
          <stop offset="0.58" stopColor={color} stopOpacity="0.9" />
          <stop offset="0.86" stopColor="#000000" stopOpacity="0.18" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0.25" />
        </linearGradient>
        <linearGradient id={ink} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={color} stopOpacity="0.55" />
          <stop offset="0.6" stopColor={color} />
          <stop offset="1" stopColor="#000000" stopOpacity="0.25" />
        </linearGradient>
        <linearGradient id={cap} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.5" />
          <stop offset="0.35" stopColor={color} stopOpacity="0.95" />
          <stop offset="1" stopColor="#000000" stopOpacity="0.22" />
        </linearGradient>
      </defs>

      <ellipse cx="18" cy="56.5" rx="10" ry="2.2" fill="#0f172a" opacity="0.22" />

      <rect x="11.5" y="7.5" width="13" height="14" rx="4" fill={`url(#${cap})`} stroke="#000000" strokeOpacity="0.18" />
      <rect x="22" y="9" width="2.2" height="9.5" rx="1.1" fill="#ffffff" opacity="0.5" />

      <rect x="11.2" y="20" width="13.6" height="28" rx="5.2" fill={`url(#${barrel})`} stroke="#000000" strokeOpacity="0.2" />
      <rect x="15" y="25" width="6" height="16.5" rx="2.4" fill={`url(#${ink})`} opacity="0.78" />
      <rect x="13.2" y="22.5" width="2" height="19" rx="1" fill="#ffffff" opacity="0.38" />
      <path d="M12.4 31 H23.6" stroke="#ffffff" strokeOpacity="0.28" strokeWidth="0.6" />
      <path d="M12.4 38 H23.6" stroke="#000000" strokeOpacity="0.12" strokeWidth="0.6" />

      <path d="M14.2 47.6 H21.8 L23 53.2 H13 Z" fill={`url(#${ink})`} stroke="#000000" strokeOpacity="0.2" strokeWidth="0.4" />
      <path d="M13 52.8 H23 L22.2 55.4 H13.8 Z" fill={color} opacity="0.92" />
      <path d="M13.8 55.4 H22.2 L21.6 56.4 H14.4 Z" fill="#ffffff" opacity="0.5" />

      {active ? (
        <path
          d="M10 30 C6.5 31 5.5 35 6 38"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.5"
          strokeWidth="1"
          strokeLinecap="round"
        />
      ) : null}
    </svg>
  );
}

function EraserGlyph({
  mode,
  active,
}: {
  mode: "stroke" | "pixel";
  active: boolean;
}) {
  const top = useGradientId("eraser-top");
  const front = useGradientId("eraser-front");
  const side = useGradientId("eraser-side");
  const accent = mode === "pixel" ? "#fb7185" : "#8b5cf6";

  return (
    <svg viewBox="0 0 36 60" className="h-full w-full overflow-visible" aria-hidden="true">
      <defs>
        <linearGradient id={top} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.6" stopColor="#f1f5f9" />
          <stop offset="1" stopColor="#cbd5e1" />
        </linearGradient>
        <linearGradient id={front} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f8fafc" />
          <stop offset="0.55" stopColor="#e2e8f0" />
          <stop offset="1" stopColor="#cbd5e1" />
        </linearGradient>
        <linearGradient id={side} x1="0" y1="0" x2="1" y2="0.6">
          <stop offset="0" stopColor={accent} stopOpacity="0.9" />
          <stop offset="1" stopColor={accent} stopOpacity="0.6" />
        </linearGradient>
      </defs>

      <ellipse cx="18" cy="52" rx="12" ry="3" fill="#0f172a" opacity="0.2" />

      <path d="M9.5 30 L22 23.5 L30 27.5 L17.5 34 Z" fill={`url(#${top})`} stroke="#94a3b8" strokeOpacity="0.35" strokeWidth="0.5" />
      <path d="M9.5 30 L17.5 34 L17.5 47.5 L9.5 43.5 Z" fill={`url(#${front})`} stroke="#94a3b8" strokeOpacity="0.3" strokeWidth="0.5" />
      <path d="M17.5 34 L30 27.5 L30 41 L17.5 47.5 Z" fill={`url(#${side})`} stroke="#000000" strokeOpacity="0.16" strokeWidth="0.5" />

      <path d="M12 32.5 L23 27.1 L26.6 28.9 L15.6 34.3 Z" fill={accent} opacity="0.85" />
      <path d="M12.4 38.6 L15.2 37.2 L15.2 42.2 L12.4 43.6 Z" fill="#ffffff" opacity="0.55" />
      <path d="M19.2 39.8 L27.4 35.7" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="0.8" strokeLinecap="round" />

      {mode === "pixel" ? (
        <g fill="#ffffff" opacity="0.75">
          <circle cx="21" cy="42.5" r="0.9" />
          <circle cx="24" cy="41" r="0.9" />
          <circle cx="26.5" cy="39.6" r="0.9" />
        </g>
      ) : null}

      {active ? (
        <path
          d="M8 35 C5 37 4.5 41 5.4 44"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.5"
          strokeWidth="1"
          strokeLinecap="round"
        />
      ) : null}
    </svg>
  );
}

function LassoGlyph({ active }: { active: boolean }) {
  const rope = useGradientId("lasso-rope");
  const shine = useGradientId("lasso-shine");

  return (
    <svg viewBox="0 0 36 60" className="h-full w-full overflow-visible" aria-hidden="true">
      <defs>
        <linearGradient id={rope} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#c4b5fd" />
          <stop offset="0.45" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#5b21b6" />
        </linearGradient>
        <linearGradient id={shine} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.8" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>

      <ellipse cx="18" cy="51" rx="12" ry="2.8" fill="#0f172a" opacity="0.18" />

      <ellipse
        cx="18"
        cy="28"
        rx="12.5"
        ry="9.5"
        fill="none"
        stroke={`url(#${rope})`}
        strokeWidth="3.2"
        transform="rotate(-16 18 28)"
      />
      <ellipse
        cx="17.2"
        cy="26.6"
        rx="10"
        ry="6.6"
        fill="none"
        stroke={`url(#${shine})`}
        strokeWidth="0.9"
        transform="rotate(-16 18 28)"
        opacity="0.7"
      />

      <path
        d="M27.5 33.5 C31.5 38 31 44.5 27.5 47.5 C25.5 49.2 24 48 25.4 46.2"
        fill="none"
        stroke={`url(#${rope})`}
        strokeWidth="2.6"
        strokeLinecap="round"
      />

      <circle cx="27" cy="33.2" r="2.7" fill={`url(#${rope})`} stroke="#4c1d95" strokeOpacity="0.3" strokeWidth="0.5" />
      <circle cx="26.2" cy="32.4" r="0.7" fill="#ffffff" opacity="0.75" />

      {active ? (
        <path
          d="M6 28 C4 31 4 35 5.5 37.5"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.55"
          strokeWidth="1"
          strokeLinecap="round"
        />
      ) : null}
    </svg>
  );
}

function ShapeGlyph() {
  return (
    <svg viewBox="0 0 36 60" className="h-full w-full overflow-visible" aria-hidden="true">
      <ellipse cx="18" cy="52" rx="12" ry="2.8" fill="#0f172a" opacity="0.18" />

      {/* ruler */}
      <g transform="rotate(-24 18 32)">
        <rect x="4" y="27" width="28" height="8.5" rx="1.6" fill="#fbbf24" stroke="#b45309" strokeOpacity="0.4" strokeWidth="0.5" />
        <rect x="4" y="27" width="28" height="2.4" rx="1.2" fill="#fde68a" opacity="0.9" />
        <path
          d="M7 27 V31 M10 27 V29.5 M13 27 V31 M16 27 V29.5 M19 27 V31 M22 27 V29.5 M25 27 V31 M28 27 V29.5"
          stroke="#92400e"
          strokeWidth="0.7"
          opacity="0.65"
        />
      </g>

      {/* set square */}
      <g transform="rotate(12 18 28)">
        <path d="M12 38 L24 18 L26 38 Z" fill="#a5b4fc" fillOpacity="0.75" stroke="#4f46e5" strokeOpacity="0.5" strokeWidth="0.7" />
        <path d="M15 34 L22 23" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="0.8" strokeLinecap="round" />
      </g>

      {/* small circle stencil */}
      <circle cx="10" cy="42" r="3" fill="#ffffff" fillOpacity="0.4" stroke="#6366f1" strokeOpacity="0.6" strokeWidth="0.8" />
    </svg>
  );
}

function StickyGlyph({ hex }: { hex: string }) {
  return (
    <svg viewBox="0 0 36 60" className="h-full w-full overflow-visible" aria-hidden="true">
      <ellipse cx="18" cy="50" rx="12" ry="2.8" fill="#0f172a" opacity="0.18" />

      <g transform="rotate(-7 18 32)">
        <rect x="6" y="27" width="24" height="22" rx="1.6" fill="#000000" opacity="0.08" />
        <rect x="6" y="25" width="24" height="22" rx="1.6" fill="#ffffff" opacity="0.55" />
        <rect x="7.2" y="24" width="21.6" height="21" rx="1.4" fill={hex} stroke="#000000" strokeOpacity="0.12" strokeWidth="0.5" />
        <path d="M22 45 L28.8 38.6 V45 Z" fill="#000000" opacity="0.1" />
        <rect x="10" y="29" width="12" height="1.3" rx="0.65" fill="#000000" opacity="0.16" />
        <rect x="10" y="32.5" width="15" height="1.1" rx="0.55" fill="#000000" opacity="0.12" />
        <rect x="10" y="35.5" width="10" height="1.1" rx="0.55" fill="#000000" opacity="0.12" />
      </g>

      <rect
        x="17"
        y="4"
        width="10"
        height="4"
        rx="2"
        fill="#f472b6"
        transform="rotate(12 22 6)"
        opacity="0.9"
      />
    </svg>
  );
}
