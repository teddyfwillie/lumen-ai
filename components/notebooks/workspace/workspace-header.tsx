"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  AiSparklesIcon,
  ArrowLeft02Icon,
  Cursor01Icon,
  CursorMagicSelection02Icon,
  FileUploadIcon,
  FitToScreenIcon,
  HandIcon,
  ImageUpload01Icon,
  LassoTool01Icon,
  Loading03Icon,
  MinusSignIcon,
  Moon02Icon,
  MoreHorizontalIcon,
  PencilEditIcon,
  PlusSignIcon,
  ShareIcon,
  Shapes01Icon,
  SidebarLeftIcon,
  StickyNote01Icon,
  Sun03Icon,
  TextFontIcon,
  Tick02Icon,
  TrashIcon,
  TriangleAlertIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@hugeicons/react";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  type EditorTool,
  type SaveStatus,
} from "@/lib/notebook-elements";
import { cn } from "@/lib/utils";

export type WorkspaceTool = EditorTool;

const SELECT_TOOLS: {
  id: WorkspaceTool;
  label: string;
  shortcut: string;
  icon: IconSvgElement;
}[] = [
  { id: "select", label: "Select", shortcut: "V", icon: Cursor01Icon },
  {
    id: "ai",
    label: "AI Cursor",
    shortcut: "A",
    icon: CursorMagicSelection02Icon,
  },
  { id: "hand", label: "Hand", shortcut: "Space", icon: HandIcon },
  { id: "lasso", label: "Lasso", shortcut: "L", icon: LassoTool01Icon },
  { id: "text", label: "Text", shortcut: "T", icon: TextFontIcon },
  { id: "sticky", label: "Sticky note", shortcut: "N", icon: StickyNote01Icon },
  { id: "shape", label: "Shapes", shortcut: "S", icon: Shapes01Icon },
];

type WorkspaceHeaderProps = {
  title: string;
  pageCount: number;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  activeTool: WorkspaceTool;
  onToolChange: (tool: WorkspaceTool) => void;
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  onAddPage: () => void;
  isAddingPage: boolean;
  onShare: () => void;
  onRename: () => void;
  onDelete: () => void;
  saveStatus: SaveStatus;
  onUploadImage: () => void;
  onUploadFile: () => void;
  isUploading: boolean;
  agentOpen: boolean;
  onToggleAgent: () => void;
};

export function WorkspaceHeader({
  title,
  pageCount,
  sidebarOpen,
  onToggleSidebar,
  activeTool,
  onToolChange,
  zoom,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  onAddPage,
  isAddingPage,
  onShare,
  onRename,
  onDelete,
  saveStatus,
  onUploadImage,
  onUploadFile,
  isUploading,
  agentOpen,
  onToggleAgent,
}: WorkspaceHeaderProps) {
  return (
    <header className="relative z-30 border-b border-border/80 bg-background/90 backdrop-blur-xl">
      <div className="flex h-14 items-center gap-2 px-2 sm:px-3 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <div className="flex min-w-0 items-center gap-1.5">
          <Link
            href="/notebooks"
            aria-label="Back to notebooks"
            className={cn(
              buttonVariants({ variant: "ghost", size: "icon-sm" }),
              "rounded-full text-muted-foreground",
            )}
          >
            <HugeiconsIcon icon={ArrowLeft02Icon} size={18} strokeWidth={1.7} />
          </Link>

          <IconAction
            label={sidebarOpen ? "Hide pages" : "Show pages"}
            icon={SidebarLeftIcon}
            onClick={onToggleSidebar}
            pressed={sidebarOpen}
          />

          <span className="mx-1 hidden h-5 w-px bg-border sm:block" />

          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-2">
              <h1 className="truncate text-sm font-medium tracking-tight">
                {title}
              </h1>
              <SaveStatusPill status={saveStatus} />
            </div>
            <p className="hidden text-[11px] text-muted-foreground sm:block">
              {pageCount} {pageCount === 1 ? "page" : "pages"}
            </p>
          </div>
        </div>

        <div className="hidden justify-center lg:flex">
          <ToolStrip activeTool={activeTool} onToolChange={onToolChange} />
        </div>

        <div className="ml-auto flex items-center gap-1 lg:ml-0 lg:justify-end">
          <div className="mr-1 hidden items-center rounded-full border border-border/80 bg-muted/30 p-0.5 lg:flex">
            <IconAction
              label="Zoom out"
              icon={MinusSignIcon}
              onClick={onZoomOut}
              disabled={zoom <= 0.4}
            />
            <button
              type="button"
              onClick={onResetZoom}
              aria-label="Reset zoom"
              className="min-w-11 rounded-full px-1 text-[11px] font-medium text-muted-foreground tabular-nums transition-colors hover:bg-background hover:text-foreground"
            >
              {Math.round(zoom * 100)}%
            </button>
            <IconAction
              label="Zoom in"
              icon={PlusSignIcon}
              onClick={onZoomIn}
              disabled={zoom >= 1.6}
            />
          </div>

          <ThemeToggle />

          <Button
            type="button"
            size="sm"
            variant={agentOpen ? "secondary" : "outline"}
            onClick={onToggleAgent}
            aria-pressed={agentOpen}
            aria-label={agentOpen ? "Close AI agent" : "Open AI agent"}
            className={cn(
              "gap-1.5 rounded-full px-2.5",
              agentOpen &&
                "border-violet-300/80 bg-violet-50 text-violet-700 ring-1 ring-violet-500/20 hover:bg-violet-100 dark:border-violet-400/30 dark:bg-violet-950/30 dark:text-violet-200 dark:hover:bg-violet-950/50",
            )}
          >
            <HugeiconsIcon
              icon={AiSparklesIcon}
              size={15}
              strokeWidth={1.9}
              className={
                agentOpen ? "text-violet-600 dark:text-violet-300" : undefined
              }
            />
            <span className="hidden sm:inline">AI Agent</span>
            <span className="sr-only sm:hidden">AI Agent</span>
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={onAddPage}
            disabled={isAddingPage}
            className="gap-1.5 rounded-full px-2.5"
          >
            <HugeiconsIcon
              icon={isAddingPage ? Loading03Icon : PlusSignIcon}
              size={15}
              strokeWidth={1.9}
              className={isAddingPage ? "animate-spin" : undefined}
            />
            <span className="hidden xl:inline">
              {isAddingPage ? "Adding…" : "Add page"}
            </span>
            <span className="sr-only xl:hidden">Add page</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onShare}
            className="gap-1.5 rounded-full px-2.5"
          >
            <HugeiconsIcon icon={ShareIcon} size={15} strokeWidth={1.7} />
            <span className="hidden md:inline">Share</span>
            <span className="sr-only md:hidden">Share notebook</span>
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <button
                  type="button"
                  aria-label="More notebook options"
                  className={cn(
                    buttonVariants({ variant: "ghost", size: "icon-sm" }),
                    "rounded-full text-muted-foreground",
                  )}
                />
              }
            >
              <HugeiconsIcon
                icon={MoreHorizontalIcon}
                size={18}
                strokeWidth={1.7}
              />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={8} className="w-52">
              <DropdownMenuItem onClick={onRename}>
                <HugeiconsIcon
                  icon={PencilEditIcon}
                  size={16}
                  strokeWidth={1.7}
                />
                Rename notebook
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={onUploadImage}
                disabled={isUploading}
              >
                <HugeiconsIcon
                  icon={ImageUpload01Icon}
                  size={16}
                  strokeWidth={1.7}
                />
                Upload image
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={onUploadFile}
                disabled={isUploading}
              >
                <HugeiconsIcon
                  icon={FileUploadIcon}
                  size={16}
                  strokeWidth={1.7}
                />
                Upload file
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={onZoomIn}
                disabled={zoom >= 1.6}
                className="lg:hidden"
              >
                <HugeiconsIcon
                  icon={ZoomInIcon}
                  size={16}
                  strokeWidth={1.7}
                />
                Zoom in
                <span className="ml-auto text-[11px] text-muted-foreground tabular-nums">
                  {Math.round(zoom * 100)}%
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={onZoomOut}
                disabled={zoom <= 0.35}
                className="lg:hidden"
              >
                <HugeiconsIcon
                  icon={ZoomOutIcon}
                  size={16}
                  strokeWidth={1.7}
                />
                Zoom out
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onResetZoom} className="lg:hidden">
                <HugeiconsIcon
                  icon={FitToScreenIcon}
                  size={16}
                  strokeWidth={1.7}
                />
                Fit to width
              </DropdownMenuItem>
              <DropdownMenuSeparator className="lg:hidden" />
              <DropdownMenuItem variant="destructive" onClick={onDelete}>
                <HugeiconsIcon icon={TrashIcon} size={16} strokeWidth={1.7} />
                Delete notebook
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="flex items-center overflow-x-auto border-t border-border/60 px-2 py-1.5 lg:hidden">
        <ToolStrip
          activeTool={activeTool}
          onToolChange={onToolChange}
          className="mx-auto"
        />
      </div>
    </header>
  );
}

function SaveStatusPill({ status }: { status: SaveStatus }) {
  if (status === "idle") {
    return null;
  }

  const config = {
    dirty: {
      label: "Unsaved",
      icon: <span className="size-1.5 rounded-full bg-amber-500" />,
      className: "text-amber-600 dark:text-amber-400",
    },
    saving: {
      label: "Saving…",
      icon: (
        <HugeiconsIcon
          icon={Loading03Icon}
          size={12}
          strokeWidth={2}
          className="animate-spin"
        />
      ),
      className: "text-muted-foreground",
    },
    saved: {
      label: "Saved",
      icon: <HugeiconsIcon icon={Tick02Icon} size={12} strokeWidth={2.2} />,
      className: "text-emerald-600 dark:text-emerald-400",
    },
    error: {
      label: "Save failed",
      icon: (
        <HugeiconsIcon icon={TriangleAlertIcon} size={12} strokeWidth={2} />
      ),
      className: "text-destructive",
    },
  }[status];

  return (
    <span
      aria-live="polite"
      className={cn(
        "inline-flex shrink-0 items-center gap-1 text-[10px] font-medium",
        config.className,
      )}
    >
      {config.icon}
      <span className="hidden sm:inline">{config.label}</span>
    </span>
  );
}

function subscribeTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });

  return () => observer.disconnect();
}

function getThemeSnapshot() {
  return document.documentElement.classList.contains("dark");
}

function getServerThemeSnapshot() {
  return false;
}

function ThemeToggle() {
  const dark = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getServerThemeSnapshot,
  );

  function toggleTheme() {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);

    try {
      window.localStorage.setItem("lumen-theme", next ? "dark" : "light");
    } catch {
      // Storage can be unavailable in private browsing modes.
    }
  }

  return (
    <IconAction
      label={dark ? "Switch to light mode" : "Switch to dark mode"}
      icon={dark ? Sun03Icon : Moon02Icon}
      onClick={toggleTheme}
    />
  );
}

function ToolStrip({
  activeTool,
  onToolChange,
  className,
}: {
  activeTool: WorkspaceTool;
  onToolChange: (tool: WorkspaceTool) => void;
  className?: string;
}) {
  return (
    <div
      role="toolbar"
      aria-label="Notebook tools"
      className={cn(
        "flex w-fit shrink-0 items-center gap-0.5 rounded-full border border-border/80 bg-muted/30 p-1",
        className,
      )}
    >
      {SELECT_TOOLS.map((tool) => {
        const active = tool.id === activeTool;

        return (
          <Tooltip key={tool.id}>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  aria-label={`${tool.label} tool`}
                  aria-pressed={active}
                  onClick={() => onToolChange(tool.id)}
                  className={cn(
                    "flex size-8 items-center justify-center rounded-full transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                    active
                      ? "bg-violet-600 text-white shadow-sm"
                      : "text-muted-foreground hover:bg-background hover:text-foreground",
                  )}
                />
              }
            >
              <HugeiconsIcon icon={tool.icon} size={16} strokeWidth={1.7} />
            </TooltipTrigger>
            <TooltipContent sideOffset={8}>
              <span>{tool.label}</span>
              <span className="rounded-sm bg-background/20 px-1 text-[10px]">
                {tool.shortcut}
              </span>
            </TooltipContent>
          </Tooltip>
        );
      })}
    </div>
  );
}

function IconAction({
  label,
  icon,
  onClick,
  pressed,
  disabled,
}: {
  label: string;
  icon: IconSvgElement;
  onClick: () => void;
  pressed?: boolean;
  disabled?: boolean;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={label}
            aria-pressed={pressed}
            onClick={onClick}
            disabled={disabled}
            className={cn(
              "flex size-8 items-center justify-center rounded-full transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
              pressed
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
              disabled && "pointer-events-none opacity-40",
            )}
          />
        }
      >
        <HugeiconsIcon icon={icon} size={17} strokeWidth={1.7} />
      </TooltipTrigger>
      <TooltipContent sideOffset={8}>{label}</TooltipContent>
    </Tooltip>
  );
}
