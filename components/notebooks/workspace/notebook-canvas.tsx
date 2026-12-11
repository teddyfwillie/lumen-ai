"use client";

import { useEffect, useRef, type CSSProperties } from "react";

import { PageTemplateSurface } from "@/components/notebooks/workspace/page-template-surface";
import {
  getPageTemplate,
  type NotebookPageSummary,
} from "@/lib/notebooks";

type NotebookCanvasProps = {
  pages: NotebookPageSummary[];
  zoom: number;
  scrollRequest: { pageId: string; token: number } | null;
  onActivePageChange: (pageId: string) => void;
};

export function NotebookCanvas({
  pages,
  zoom,
  scrollRequest,
  onActivePageChange,
}: NotebookCanvasProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const activeChangeRef = useRef(onActivePageChange);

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

  return (
    <div
      ref={scrollRef}
      className="relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto bg-[#efeeea] [scrollbar-color:#d6d3d1_transparent] [scrollbar-width:thin] scroll-smooth"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(60%_100%_at_50%_0%,rgba(124,58,237,0.07),transparent_70%)]"
      />

      <div className="relative flex min-h-full flex-col items-center gap-8 px-4 pt-7 pb-36 sm:gap-10 sm:px-8 sm:pt-10">
        {pages.map((page, index) => {
          const template = getPageTemplate(page.template);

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
                <div className="mb-2 flex items-center justify-between px-0.5 text-[10px] text-slate-400">
                  <span className="font-medium tracking-[0.14em] uppercase">
                    Page {index + 1}
                  </span>
                  <span>{template.label}</span>
                </div>

                <div className="relative aspect-[210/297] w-[760px] overflow-hidden rounded-[5px] bg-[#fffefb] shadow-[0_1px_2px_rgba(15,23,42,0.05),0_24px_55px_-30px_rgba(15,23,42,0.35)] ring-1 ring-black/[0.07]">
                  <PageTemplateSurface
                    templateId={page.template}
                    pageNumber={index + 1}
                  />
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
