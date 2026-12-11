"use client";

import { useRef, type ChangeEvent } from "react";
import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowLeft02Icon,
  Cursor01Icon,
  CursorMagicSelectionIcon,
  FileUploadIcon,
  FitToScreenIcon,
  ImageUpload01Icon,
  Loading03Icon,
  MinusSignIcon,
  MoreHorizontalIcon,
  PencilEditIcon,
  PlusSignIcon,
  ShareIcon,
  SidebarLeftIcon,
  StickyNote01Icon,
  TextFontIcon,
  TrashIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@hugeicons/react";
import { toast } from "sonner";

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
import { cn } from "@/lib/utils";

export type WorkspaceTool = "cursor" | "ai" | "text" | "sticky";

const SELECT_TOOLS: {
  id: WorkspaceTool;
  label: string;
  shortcut: string;
  icon: IconSvgElement;
}[] = [
  { id: "cursor", label: "Cursor", shortcut: "V", icon: Cursor01Icon },
  {
    id: "ai",
    label: "AI Cursor",
    shortcut: "A",
    icon: CursorMagicSelectionIcon,
  },
  { id: "text", label: "Text", shortcut: "T", icon: TextFontIcon },
  {
    id: "sticky",
    label: "Sticky notes",
    shortcut: "S",
    icon: StickyNote01Icon,
  },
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
}: WorkspaceHeaderProps) {
  const imageInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handlePlaceholderUpload(
    event: ChangeEvent<HTMLInputElement>,
    kind: string,
  ) {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) {
      return;
    }

    toast.info(`${kind} is coming soon`, {
      description: "We're finishing the writing and drawing canvas next.",
    });
  }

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
            <h1 className="truncate text-sm font-medium tracking-tight">
              {title}
            </h1>
            <p className="hidden text-[11px] text-muted-foreground sm:block">
              {pageCount} {pageCount === 1 ? "page" : "pages"}
            </p>
          </div>
        </div>

        <div className="hidden justify-center lg:flex">
          <ToolStrip
            activeTool={activeTool}
            onToolChange={onToolChange}
            onImageUpload={() => imageInputRef.current?.click()}
            onFileUpload={() => fileInputRef.current?.click()}
          />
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
          onImageUpload={() => imageInputRef.current?.click()}
          onFileUpload={() => fileInputRef.current?.click()}
          className="mx-auto"
        />
      </div>

      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(event) => handlePlaceholderUpload(event, "Image upload")}
      />
      <input
        ref={fileInputRef}
        type="file"
        className="sr-only"
        onChange={(event) => handlePlaceholderUpload(event, "File upload")}
      />
    </header>
  );
}

function ToolStrip({
  activeTool,
  onToolChange,
  onImageUpload,
  onFileUpload,
  className,
}: {
  activeTool: WorkspaceTool;
  onToolChange: (tool: WorkspaceTool) => void;
  onImageUpload: () => void;
  onFileUpload: () => void;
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

      <span className="mx-1 h-5 w-px bg-border" />

      <Tooltip>
        <TooltipTrigger
          render={
            <button
              type="button"
              aria-label="Upload image"
              onClick={onImageUpload}
              className="flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors outline-none hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
            />
          }
        >
          <HugeiconsIcon icon={ImageUpload01Icon} size={16} strokeWidth={1.7} />
        </TooltipTrigger>
        <TooltipContent sideOffset={8}>Upload image</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger
          render={
            <button
              type="button"
              aria-label="Upload file"
              onClick={onFileUpload}
              className="flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors outline-none hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
            />
          }
        >
          <HugeiconsIcon icon={FileUploadIcon} size={16} strokeWidth={1.7} />
        </TooltipTrigger>
        <TooltipContent sideOffset={8}>Upload file</TooltipContent>
      </Tooltip>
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
