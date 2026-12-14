"use client";

import { useEffect, useRef, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";

import { PageEditor } from "@/components/notebooks/workspace/page-editor";
import { PageTemplateSurface } from "@/components/notebooks/workspace/page-template-surface";
import { AgentPreviewLayer } from "@/components/notebooks/workspace/agent-preview-layer";
import type { AgentPreview } from "@/hooks/use-notebook-doc";
import {
  PAGE_HEIGHT,
  PAGE_WIDTH,
  type EditorTool,
  type PageElement,
  type PageElementsMap,
  type ShapeKind,
  type StickyColor,
} from "@/lib/notebook-elements";
import type { ToolSettings } from "@/lib/drawing";
import {
  getPageTemplate,
  type NotebookPageSummary,
} from "@/lib/notebooks";
import { cn } from "@/lib/utils";

type NotebookCanvasProps = {
  pages: NotebookPageSummary[];
  zoom: number;
  scrollRequest: { pageId: string; token: number } | null;
  onActivePageChange: (pageId: string) => void;
  elementsByPage: PageElementsMap;
  activePageId: string | null;
  tool: EditorTool;
  shapeKind: ShapeKind;
  stickyColor: StickyColor;
  toolSettings: ToolSettings;
  panMode: boolean;
  selectedIds: string[];
  editingId: string | null;
  onChangePageElements: (
    pageId: string,
    updater: (elements: PageElement[]) => PageElement[],
    options?: { record?: boolean },
  ) => void;
  onBeginHistory: (pageId: string) => void;
  onSelect: (pageId: string, ids: string[], additive?: boolean) => void;
  onStartEditing: (pageId: string, id: string | null) => void;
  onRequestTool: (tool: EditorTool) => void;
  onActivatePage: (pageId: string) => void;
  agentPreview: AgentPreview | null;
  onKeepAgentPreview: () => void;
  onDiscardAgentPreview: () => void;
};

export function NotebookCanvas({
  pages,
  zoom,
  scrollRequest,
  onActivePageChange,
  elementsByPage,
  activePageId,
  tool,
  shapeKind,
  stickyColor,
  toolSettings,
  panMode,
  selectedIds,
  editingId,
  onChangePageElements,
  onBeginHistory,
  onSelect,
  onStartEditing,
  onRequestTool,
  onActivatePage,
  agentPreview,
  onKeepAgentPreview,
  onDiscardAgentPreview,
}: NotebookCanvasProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const activeChangeRef = useRef(onActivePageChange);
  const panRef = useRef<{
    pointerId: number;
    x: number;
    y: number;
    left: number;
    top: number;
  } | null>(null);

  useEffect(() => {
    activeChangeRef.current = onActivePageChange;
  }, [onActivePageChange]);

  // Track the page closest to the reading position so the sidebar stays in
  // sync while the user scrolls through the notebook.
  useEffect(() => {
    const root = scrollRef.current;

    if (!root) {
      return;
    }

    const ratios = new Map<string, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const pageId = entry.target.getAttribute("data-page-id");

          if (!pageId) {
            continue;
          }

          ratios.set(pageId, entry.isIntersecting ? entry.intersectionRatio : 0);
        }

        let bestId: string | null = null;
        let bestRatio = 0;

        for (const [pageId, ratio] of ratios) {
          if (ratio > bestRatio) {
            bestRatio = ratio;
            bestId = pageId;
          }
        }

        if (bestId) {
          activeChangeRef.current(bestId);
        }
      },
      {
        root,
        rootMargin: "-12% 0px -48% 0px",
        threshold: [0, 0.1, 0.25, 0.5, 0.75, 1],
      },
    );

    const elements = pages
      .map((page) => root.querySelector(`[data-page-id="${page.id}"]`))
      .filter((element): element is Element => Boolean(element));

    for (const element of elements) {
      observer.observe(element);
    }

    return () => observer.disconnect();
  }, [pages]);

  useEffect(() => {
    if (!scrollRequest) {
      return;
    }

    const root = scrollRef.current;

    if (!root) {
      return;
    }

    const page = root.querySelector(
      `[data-page-id="${scrollRequest.pageId}"]`,
    );

    if (!(page instanceof HTMLElement)) {
      return;
    }

    // Scroll only the canvas, keeping the surrounding workspace calm.
    root.scrollTo({ top: page.offsetTop - 28, behavior: "smooth" });
  }, [scrollRequest]);

  function handlePanPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!panMode || event.button !== 0) {
      return;
    }

    const root = scrollRef.current;

    if (!root) {
      return;
    }

    event.preventDefault();
    root.setPointerCapture(event.pointerId);
    panRef.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left: root.scrollLeft,
      top: root.scrollTop,
    };
  }

  function handlePanPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const state = panRef.current;
    const root = scrollRef.current;

    if (!state || !root || state.pointerId !== event.pointerId) {
      return;
    }

    root.scrollLeft = state.left - (event.clientX - state.x);
    root.scrollTop = state.top - (event.clientY - state.y);
  }

  function endPan(event: ReactPointerEvent<HTMLDivElement>) {
    const state = panRef.current;

    if (!state || state.pointerId !== event.pointerId) {
      return;
    }

    panRef.current = null;
    scrollRef.current?.releasePointerCapture?.(event.pointerId);
  }

  return (
    <div
      ref={scrollRef}
      onPointerDown={handlePanPointerDown}
      onPointerMove={handlePanPointerMove}
      onPointerUp={endPan}
      onPointerCancel={endPan}
      className={cn(
        "relative min-h-0 flex-1 overflow-auto bg-[#efeeea] [scrollbar-color:#d6d3d1_transparent] [scrollbar-width:thin] scroll-smooth dark:bg-[#131211] dark:[scrollbar-color:#3f3f46_transparent]",
        panMode && "cursor-grab select-none active:cursor-grabbing",
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(60%_100%_at_50%_0%,rgba(124,58,237,0.07),transparent_70%)] dark:bg-[radial-gradient(60%_100%_at_50%_0%,rgba(139,92,246,0.12),transparent_70%)]"
      />

      <div className="relative flex min-h-full flex-col items-center gap-8 px-4 pt-7 pb-36 sm:gap-10 sm:px-8 sm:pt-10">
        {pages.map((page, index) => {
          const template = getPageTemplate(page.template);
          const isActive = page.id === activePageId;
          const pageElements = elementsByPage[page.id] ?? [];
          const previewPage =
            agentPreview?.pages.find((item) => item.pageId === page.id) ?? null;

          return (
            <article
              key={page.id}
              id={`canvas-page-${page.id}`}
              data-page-id={page.id}
              aria-label={`Page ${index + 1}, ${template.label}`}
              className="scroll-mt-8"
            >
              <div
                className="mx-auto w-[760px]"
                style={{ zoom } as CSSProperties}
              >
                <div className="mb-2 flex items-center justify-between px-0.5 text-[10px] text-slate-400 dark:text-slate-500">
                  <span className="font-medium tracking-[0.14em] uppercase">
                    Page {index + 1}
                  </span>
                  <span>{template.label}</span>
                </div>

                <div
                  className="relative overflow-hidden rounded-[5px] bg-[#fffefb] shadow-[0_1px_2px_rgba(15,23,42,0.05),0_24px_55px_-30px_rgba(15,23,42,0.35)] ring-1 ring-black/[0.07] dark:shadow-[0_1px_2px_rgba(0,0,0,0.4),0_28px_60px_-28px_rgba(0,0,0,0.8)] dark:ring-white/10"
                  style={{ width: PAGE_WIDTH, height: PAGE_HEIGHT }}
                >
                  <div className="pointer-events-none absolute inset-0">
                    <PageTemplateSurface
                      templateId={page.template}
                      pageNumber={index + 1}
                    />
                  </div>

                  <PageEditor
                    pageId={page.id}
                    elements={pageElements}
                    tool={tool}
                    shapeKind={shapeKind}
                    stickyColor={stickyColor}
                    toolSettings={toolSettings}
                    panMode={panMode}
                    selectedIds={isActive ? selectedIds : []}
                    editingId={isActive ? editingId : null}
                    onChange={(updater, options) =>
                      onChangePageElements(page.id, updater, options)
                    }
                    onBeginHistory={() => onBeginHistory(page.id)}
                    onSelect={(ids, additive) =>
                      onSelect(page.id, ids, additive)
                    }
                    onStartEditing={(id) => onStartEditing(page.id, id)}
                    onRequestTool={onRequestTool}
                    onActivate={() => onActivatePage(page.id)}
                  />

                  {previewPage ? (
                    <AgentPreviewLayer
                      page={previewPage}
                      elements={pageElements}
                      onKeep={onKeepAgentPreview}
                      onDiscard={onDiscardAgentPreview}
                    />
                  ) : null}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
