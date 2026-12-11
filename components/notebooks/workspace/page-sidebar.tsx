"use client";

import { useEffect } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Copy01Icon,
  LayoutTemplateIcon,
  Loading03Icon,
  MoreVerticalIcon,
  PlusSignIcon,
  TrashIcon,
} from "@hugeicons/core-free-icons";

import { TemplatePreview } from "@/components/notebooks/template-preview";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getPageTemplate, type NotebookPageSummary } from "@/lib/notebooks";
import { cn } from "@/lib/utils";

type PageSidebarProps = {
  open: boolean;
  pages: NotebookPageSummary[];
  activePageId: string | null;
  onClose: () => void;
  onSelectPage: (pageId: string) => void;
  onAddPage: () => void;
  onDuplicatePage: (page: NotebookPageSummary) => void;
  onDeletePage: (page: NotebookPageSummary) => void;
  onChangeTemplate: (page: NotebookPageSummary) => void;
  isAddingPage: boolean;
};

export function PageSidebar({
  open,
  pages,
  activePageId,
  onClose,
  onSelectPage,
  onAddPage,
  onDuplicatePage,
  onDeletePage,
  onChangeTemplate,
  isAddingPage,
}: PageSidebarProps) {
  useEffect(() => {
    if (!activePageId) {
      return;
    }

    document
      .getElementById(`sidebar-page-${activePageId}`)
      ?.scrollIntoView({ block: "nearest" });
  }, [activePageId]);

  return (
    <>
      {open ? (
        <button
          type="button"
          aria-label="Close pages sidebar"
          onClick={onClose}
          className="absolute inset-0 z-20 cursor-default bg-slate-900/20 backdrop-blur-[1px] md:hidden"
        />
      ) : null}

      <aside
        aria-label="Notebook pages"
        className={cn(
          "absolute inset-y-0 left-0 z-30 overflow-hidden border-r border-border/70 bg-[#f7f5f1] transition-[width,transform] duration-300 ease-out md:relative md:inset-auto md:translate-x-0",
          open
            ? "w-[232px] translate-x-0 shadow-2xl md:shadow-none"
            : "w-[232px] -translate-x-full md:w-0 md:border-r-0 md:translate-x-0",
        )}
      >
        <div className="flex h-full w-[232px] flex-col">
          <div className="flex items-center justify-between px-4 pt-4 pb-3">
            <div className="flex items-baseline gap-2">
              <h2 className="text-[10px] font-semibold tracking-[0.2em] text-muted-foreground uppercase">
                Pages
              </h2>
              <span className="text-[10px] text-muted-foreground/70 tabular-nums">
                {pages.length}
              </span>
            </div>
            <button
              type="button"
              onClick={onAddPage}
              disabled={isAddingPage}
              aria-label="Add page"
              className="flex size-6 items-center justify-center rounded-full text-muted-foreground transition-colors outline-none hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50"
            >
              <HugeiconsIcon
                icon={isAddingPage ? Loading03Icon : PlusSignIcon}
                size={14}
                strokeWidth={1.9}
                className={isAddingPage ? "animate-spin" : undefined}
              />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4 [scrollbar-width:thin] [scrollbar-color:#d6d3d1_transparent]">
            <div className="flex flex-col gap-3">
              {pages.map((page, index) => {
                const active = page.id === activePageId;
                const template = getPageTemplate(page.template);

                return (
                  <div
                    key={page.id}
                    id={`sidebar-page-${page.id}`}
                    className="group/page relative flex items-start gap-2"
                  >
                    <span
                      className={cn(
                        "w-3.5 shrink-0 pt-1.5 text-right text-[9px] tabular-nums transition-colors",
                        active ? "text-violet-600" : "text-muted-foreground/60",
                      )}
                    >
                      {index + 1}
                    </span>

                    <button
                      type="button"
                      onClick={() => onSelectPage(page.id)}
                      aria-label={`Go to page ${index + 1}, ${template.label}`}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "relative min-w-0 flex-1 overflow-hidden rounded-lg border bg-white shadow-sm transition-all outline-none",
                        "aspect-[210/297] hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring/50",
                        active
                          ? "border-violet-400 ring-2 ring-violet-500/50 ring-offset-2 ring-offset-[#f7f5f1]"
                          : "border-border/70",
                      )}
                    >
                      <TemplatePreview templateId={page.template} />
                      <span className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/35 to-transparent px-2 pt-4 pb-1.5">
                        <span className="truncate text-[8px] font-medium text-white/90">
                          {template.label}
                        </span>
                        <span className="text-[8px] text-white/70 tabular-nums">
                          {index + 1}
                        </span>
                      </span>
                    </button>

                    <div className="absolute top-1 right-1 shrink-0 opacity-80 transition-opacity group-hover/page:opacity-100 focus-within:opacity-100">
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={
                            <button
                              type="button"
                              aria-label={`Page ${index + 1} options`}
                              className="flex size-6 items-center justify-center rounded-full bg-white/90 text-muted-foreground shadow-sm ring-1 ring-border/70 backdrop-blur-sm transition-colors outline-none hover:bg-white hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
                            />
                          }
                        >
                          <HugeiconsIcon
                            icon={MoreVerticalIcon}
                            size={14}
                            strokeWidth={1.8}
                          />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                          align="start"
                          side="right"
                          sideOffset={6}
                          className="w-48"
                        >
                          <DropdownMenuItem onClick={onAddPage}>
                            <HugeiconsIcon
                              icon={PlusSignIcon}
                              size={16}
                              strokeWidth={1.7}
                            />
                            Add page
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => onDuplicatePage(page)}
                          >
                            <HugeiconsIcon
                              icon={Copy01Icon}
                              size={16}
                              strokeWidth={1.7}
                            />
                            Duplicate
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => onChangeTemplate(page)}
                          >
                            <HugeiconsIcon
                              icon={LayoutTemplateIcon}
                              size={16}
                              strokeWidth={1.7}
                            />
                            Change template
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            variant="destructive"
                            disabled={pages.length <= 1}
                            onClick={() => onDeletePage(page)}
                          >
                            <HugeiconsIcon
                              icon={TrashIcon}
                              size={16}
                              strokeWidth={1.7}
                            />
                            Delete page
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="border-t border-border/70 p-3">
            <button
              type="button"
              onClick={onAddPage}
              disabled={isAddingPage}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-border bg-background/50 py-2 text-[11px] font-medium text-muted-foreground transition-colors outline-none hover:border-violet-300 hover:bg-violet-50/40 hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50 dark:hover:bg-violet-400/10 dark:hover:text-violet-300"
            >
              <HugeiconsIcon
                icon={isAddingPage ? Loading03Icon : PlusSignIcon}
                size={14}
                strokeWidth={1.9}
                className={isAddingPage ? "animate-spin" : undefined}
              />
              {isAddingPage ? "Adding…" : "Add page"}
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
