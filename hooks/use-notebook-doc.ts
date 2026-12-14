"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  PAGE_WIDTH,
  type PageElement,
  type PageElementsMap,
} from "@/lib/notebook-elements";
import type { NotebookPageSummary } from "@/lib/notebooks";
import { getPageTemplate } from "@/lib/notebooks";
import {
  buildAgentContext,
  type AgentPageContext,
} from "@/lib/notebooks/agent-context";
import { buildDiagram } from "@/lib/notebooks/diagram-layout";
import {
  applyElementUpdate,
  blockFromToolInput,
  buildContentBlocks,
  makeContentBlock,
  selectionBlocks,
  type ContentBlock,
} from "@/lib/notebooks/element-factory";
import {
  addDiagramToolSchema,
  addElementToolSchema,
  updateElementToolSchema,
  type UpdateElementToolInput,
} from "@/lib/notebooks/elements";
import { layoutBlocks } from "@/lib/notebooks/page-layout";
import {
  getAgentTemplateLayout,
  getTemplateSection,
} from "@/lib/notebooks/template-layout";

export type AgentPreviewPage = {
  pageId: string;
  adds: PageElement[];
  updates: { id: string; patch: UpdateElementToolInput }[];
  /** Section id per staged addition, keyed by element id. */
  addSections: Record<string, string>;
  /** Groups of element ids that keep their relative geometry (one diagram). */
  blocks: string[][];
  /** True when the page was created automatically for overflow. */
  created: boolean;
};

export type AgentPreview = {
  id: string;
  label: string;
  createdAt: number;
  /** Template used for the first page in the run. */
  template: string;
  defaultSection: string;
  /** Pages touched by this preview, in reading order. */
  pages: AgentPreviewPage[];
  /** Pages created automatically for overflow; removed on discard. */
  createdPageIds: string[];
};

export type AgentCreatePageResult =
  | { ok: true; pageId: string }
  | { ok: false; error: string };

export type AgentStageResult =
  | {
      ok: true;
      count: number;
      added: number;
      previewId: string;
      truncated: boolean;
    }
  | { ok: false; error: string };

export type AgentKeepResult =
  | { ok: true; count: number; skipped: number }
  | { ok: false; error: string };

type UpdatePageElements = (
  pageId: string,
  updater: (elements: PageElement[]) => PageElement[],
  options?: { record?: boolean },
) => void;

type UseNotebookDocOptions = {
  activePageId: string | null;
  pages: NotebookPageSummary[];
  elementsByPage: PageElementsMap;
  update: UpdatePageElements;
  createPage: (
    templateId: string,
    afterPageId?: string,
  ) => Promise<AgentCreatePageResult>;
  /** Removes overflow pages when the user discards a preview. */
  deletePages?: (pageIds: string[]) => Promise<void>;
};

function newPreviewId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `preview-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`;
}

export function previewChangeCount(preview: AgentPreview): number {
  return preview.pages.reduce((total, page) => {
    const grouped = new Set(page.blocks.flat());
    const addChanges =
      page.blocks.length +
      page.adds.filter((element) => !grouped.has(element.id)).length;

    return total + addChanges + page.updates.length;
  }, 0);
}

type PreviewPagePatch = {
  pageId: string;
  adds?: PageElement[];
  updates?: AgentPreviewPage["updates"];
  addSections?: Record<string, string>;
  blocks?: string[][];
  created?: boolean;
};

type PreviewMeta = {
  template: string;
  defaultSection: string;
  label: string;
};

type LayoutMeta = PreviewMeta & {
  truncated?: boolean;
};

/**
 * Reads the live notebook document for the agent.
 *
 * - `context` is rebuilt whenever the page or its elements change.
 * - `getFreshContext()` is called immediately before every message so the
 *   model never receives a stale snapshot.
 * - Agent content is paginated into one or more pages, staged outside editor
 *   history, and applied as a single undoable run when kept.
 */
export function useNotebookDoc({
  activePageId,
  pages,
  elementsByPage,
  update,
  createPage,
  deletePages,
}: UseNotebookDocOptions) {
  const [contextVersion, setContextVersion] = useState(0);
  const [preview, setPreview] = useState<AgentPreview | null>(null);

  const activePageIdRef = useRef(activePageId);
  const pagesRef = useRef(pages);
  const elementsRef = useRef(elementsByPage);
  const previewRef = useRef<AgentPreview | null>(null);
  const pageTemplateRef = useRef<Record<string, string>>({});

  useEffect(() => {
    activePageIdRef.current = activePageId;
  }, [activePageId]);

  useEffect(() => {
    pagesRef.current = pages;
  }, [pages]);

  useEffect(() => {
    elementsRef.current = elementsByPage;
  }, [elementsByPage]);

  useEffect(() => {
    previewRef.current = preview;
  }, [preview]);

  const context = useMemo(
    () => {
      // contextVersion intentionally forces a fresh snapshot when the panel
      // opens or the user asks to refresh.
      void contextVersion;

      return buildAgentContext({
        pages,
        activePageId,
        elementsByPage,
      });
    },
    [pages, activePageId, elementsByPage, contextVersion],
  );

  const refreshContext = useCallback(() => {
    setContextVersion((version) => version + 1);
  }, []);

  const getFreshContext = useCallback(
    (): AgentPageContext =>
      buildAgentContext({
        pages: pagesRef.current,
        activePageId: activePageIdRef.current,
        elementsByPage: elementsRef.current,
      }),
    [],
  );

  const getElements = useCallback((pageId: string | null): PageElement[] => {
    if (!pageId) {
      return [];
    }

    return elementsRef.current[pageId] ?? [];
  }, []);

  const getTemplateForPage = useCallback((pageId: string | null): string => {
    if (pageId) {
      const page = pagesRef.current.find((item) => item.id === pageId);

      if (page) {
        return page.template;
      }

      const known = pageTemplateRef.current[pageId];

      if (known) {
        return known;
      }
    }

    const active = pagesRef.current.find(
      (item) => item.id === activePageIdRef.current,
    );

    return active?.template ?? "blank";
  }, []);

  const createPageWithTemplate = useCallback(
    async (
      templateId: string,
      afterPageId?: string | null,
    ): Promise<AgentCreatePageResult> => {
      const resolvedTemplate = getPageTemplate(templateId).id;
      const result = await createPage(templateId, afterPageId ?? undefined);

      if (result.ok) {
        pageTemplateRef.current[result.pageId] = resolvedTemplate;
      }

      return result;
    },
    [createPage],
  );

  const existingForPage = useCallback(
    (pageId: string): PageElement[] => {
      const current = previewRef.current;
      const previewPage = current?.pages.find((page) => page.pageId === pageId);

      return [...getElements(pageId), ...(previewPage?.adds ?? [])];
    },
    [getElements],
  );

  const upsertPreviewPage = useCallback(
    (patch: PreviewPagePatch, meta: PreviewMeta) => {
      const current = previewRef.current;
      const base: AgentPreview = current ?? {
        id: newPreviewId(),
        label: meta.label,
        createdAt: Date.now(),
        template: meta.template,
        defaultSection: meta.defaultSection,
        pages: [],
        createdPageIds: [],
      };
      const index = base.pages.findIndex((page) => page.pageId === patch.pageId);
      const previous: AgentPreviewPage =
        index >= 0
          ? base.pages[index]
          : {
              pageId: patch.pageId,
              adds: [],
              updates: [],
              addSections: {},
              blocks: [],
              created: false,
            };
      const incomingUpdates = patch.updates ?? [];
      const keptUpdates = previous.updates.filter(
        (entry) => !incomingUpdates.some((next) => next.id === entry.id),
      );
      const nextPage: AgentPreviewPage = {
        pageId: patch.pageId,
        adds: [...previous.adds, ...(patch.adds ?? [])],
        updates: [...keptUpdates, ...incomingUpdates],
        addSections: {
          ...previous.addSections,
          ...(patch.addSections ?? {}),
        },
        blocks: [...previous.blocks, ...(patch.blocks ?? [])],
        created: previous.created || Boolean(patch.created),
      };
      const pagesNext =
        index >= 0
          ? base.pages.map((page, pageIndex) =>
              pageIndex === index ? nextPage : page,
            )
          : [...base.pages, nextPage];
      const next: AgentPreview = {
        ...base,
        label: meta.label || base.label,
        template: base.pages.length === 0 ? meta.template : base.template,
        defaultSection:
          base.pages.length === 0
            ? meta.defaultSection
            : base.defaultSection,
        pages: pagesNext,
        createdPageIds: [
          ...new Set([
            ...base.createdPageIds,
            ...(patch.created ? [patch.pageId] : []),
          ]),
        ],
      };

      previewRef.current = next;
      setPreview(next);

      return next;
    },
    [],
  );

  /**
   * Lays out one or more blocks, creates overflow pages, and stages the
   * result. Slot 0 is the page the agent targeted; higher slots become pages.
   */
  const runLayout = useCallback(
    async (
      targetPageId: string,
      blocks: ContentBlock[],
      meta: LayoutMeta,
    ): Promise<AgentStageResult> => {
      if (blocks.length === 0) {
        return {
          ok: false,
          error: meta.truncated
            ? "There's no room left in this page's writing area."
            : "There was nothing to add from that reply.",
        };
      }

      const template = getTemplateForPage(targetPageId);
      const plan = layoutBlocks({
        blocks,
        template,
        existing: existingForPage(targetPageId),
      });

      if (plan.placed === 0) {
        return {
          ok: false,
          error:
            "That content couldn't fit in the notebook. Try a shorter request.",
        };
      }

      const pageIdBySlot = new Map<number, string>([[0, targetPageId]]);
      const createdIds: string[] = [];
      let anchorPageId = targetPageId;

      try {
        for (let slot = 1; slot < plan.pages.length; slot += 1) {
          // Overflow pages go directly after the page they continue, so the
          // note reads in order instead of jumping to the end of the notebook.
          const created = await createPageWithTemplate(template, anchorPageId);

          if (!created.ok) {
            await deletePages?.(createdIds);
            return { ok: false, error: created.error };
          }

          pageIdBySlot.set(slot, created.pageId);
          createdIds.push(created.pageId);
          anchorPageId = created.pageId;
        }
      } catch {
        await deletePages?.(createdIds);
        return {
          ok: false,
          error: "We couldn't open a continuation page. Please try again.",
        };
      }

      let added = 0;

      for (const page of plan.pages) {
        const pageId = pageIdBySlot.get(page.slot);

        if (!pageId || page.adds.length === 0) {
          continue;
        }

        added += page.adds.length;
        upsertPreviewPage(
          {
            pageId,
            adds: page.adds,
            addSections: page.sections,
            blocks: page.blocks,
            created: page.slot > 0,
          },
          meta,
        );
      }

      const current = previewRef.current;

      if (!current) {
        return { ok: false, error: "The preview couldn't be prepared." };
      }

      return {
        ok: true,
        count: added,
        added,
        previewId: current.id,
        truncated: Boolean(meta.truncated) || plan.truncated,
      };
    },
    [
      createPageWithTemplate,
      deletePages,
      existingForPage,
      getTemplateForPage,
      upsertPreviewPage,
    ],
  );

  const resolvePageId = useCallback(
    (pageId?: string | null): string | null => pageId ?? activePageIdRef.current,
    [],
  );

  const stageMarkdown = useCallback(
    async (
      markdown: string,
      pageId?: string | null,
    ): Promise<AgentStageResult> => {
      const target = resolvePageId(pageId);

      if (!target) {
        return { ok: false, error: "Open a page before adding content." };
      }

      const template = getTemplateForPage(target);
      const layout = getAgentTemplateLayout(template);
      const { blocks, truncated } = buildContentBlocks(markdown, {
        layout,
        section: layout.defaultSection,
      });

      return runLayout(target, blocks, {
        template,
        defaultSection: layout.defaultSection,
        label: "Reply added to notebook",
        truncated,
      });
    },
    [getTemplateForPage, resolvePageId, runLayout],
  );

  const stageSelection = useCallback(
    async (
      text: string,
      asSticky: boolean,
      pageId?: string | null,
    ): Promise<AgentStageResult> => {
      const target = resolvePageId(pageId);

      if (!target) {
        return { ok: false, error: "Open a page before adding a selection." };
      }

      const template = getTemplateForPage(target);
      const layout = getAgentTemplateLayout(template);
      const { blocks, truncated } = selectionBlocks(text, {
        asSticky,
        layout,
        section: layout.defaultSection,
      });

      return runLayout(target, blocks, {
        template,
        defaultSection: layout.defaultSection,
        label: asSticky ? "Selection added as a sticky" : "Selection added",
        truncated,
      });
    },
    [getTemplateForPage, resolvePageId, runLayout],
  );

  const stageAddElement = useCallback(
    async (
      input: unknown,
      pageId?: string | null,
    ): Promise<AgentStageResult> => {
      const parsed = addElementToolSchema.safeParse(input);

      if (!parsed.success) {
        return { ok: false, error: "The agent produced an invalid element." };
      }

      const target = resolvePageId(pageId);

      if (!target) {
        return { ok: false, error: "Open a page before adding content." };
      }

      const template = getTemplateForPage(target);
      const layout = getAgentTemplateLayout(template);
      const block = blockFromToolInput(parsed.data, {
        layout,
        section: parsed.data.section,
      });

      if (!block) {
        return {
          ok: false,
          error:
            "The agent's element couldn't be placed. It may be empty, or the page is full.",
        };
      }

      return runLayout(target, [block], {
        template,
        defaultSection: layout.defaultSection,
        label: "Agent edits ready",
      });
    },
    [getTemplateForPage, resolvePageId, runLayout],
  );

  const stageDiagram = useCallback(
    async (
      input: unknown,
      pageId?: string | null,
    ): Promise<AgentStageResult> => {
      const parsed = addDiagramToolSchema.safeParse(input);

      if (!parsed.success) {
        return { ok: false, error: "The agent produced an invalid diagram." };
      }

      const target = resolvePageId(pageId);

      if (!target) {
        return { ok: false, error: "Open a page before drawing a diagram." };
      }

      const template = getTemplateForPage(target);
      const layout = getAgentTemplateLayout(template);
      const section = getTemplateSection(layout, parsed.data.section);
      const sectionWidth = Math.max(
        180,
        Math.min(PAGE_WIDTH, section.zone.width - 8),
      );
      const pageWidth = Math.max(
        180,
        Math.min(PAGE_WIDTH, PAGE_WIDTH - 64 - 8),
      );
      let diagram = buildDiagram(parsed.data, sectionWidth);

      // If the section is too small, the diagram will use the full page. Rebuild
      // it at page width so a comparison, mind map, or flow gets the room it
      // needs instead of being laid out for the narrow column.
      if (
        pageWidth > sectionWidth &&
        (diagram.width > section.zone.width + 1 ||
          diagram.height > section.zone.height + 1)
      ) {
        diagram = buildDiagram(parsed.data, pageWidth);
      }

      const block = makeContentBlock(section.id, diagram.elements, "diagram");

      return runLayout(target, [block], {
        template,
        defaultSection: layout.defaultSection,
        label: "Agent diagram ready",
      });
    },
    [getTemplateForPage, resolvePageId, runLayout],
  );

  const stageUpdateElement = useCallback(
    (input: unknown, pageId?: string | null): AgentStageResult => {
      const parsed = updateElementToolSchema.safeParse(input);

      if (!parsed.success) {
        return { ok: false, error: "The agent produced an invalid update." };
      }

      const target = resolvePageId(pageId);

      if (!target) {
        return { ok: false, error: "Open a page before updating content." };
      }

      const element = getElements(target).find(
        (item) => item.id === parsed.data.elementId,
      );

      if (!element) {
        return {
          ok: false,
          error: "That element is no longer on this page.",
        };
      }

      const template = getTemplateForPage(target);
      const layout = getAgentTemplateLayout(template);
      const next = upsertPreviewPage(
        {
          pageId: target,
          updates: [{ id: element.id, patch: parsed.data }],
        },
        {
          template,
          defaultSection: layout.defaultSection,
          label: "Agent update ready",
        },
      );

      return {
        ok: true,
        count: previewChangeCount(next),
        added: 0,
        previewId: next.id,
        truncated: false,
      };
    },
    [getElements, getTemplateForPage, resolvePageId, upsertPreviewPage],
  );

  const keepPreview = useCallback((): AgentKeepResult => {
    const current = previewRef.current;

    if (!current || current.pages.length === 0) {
      return { ok: false, error: "There is no preview to keep." };
    }

    let addedCount = 0;
    let updatedCount = 0;
    let recorded = false;

    for (const page of current.pages) {
      const hasChanges = page.adds.length > 0 || page.updates.length > 0;

      if (!hasChanges) {
        continue;
      }

      const patches = new Map(
        page.updates.map((entry) => [entry.id, entry.patch]),
      );

      updatedCount += patches.size;

      if (page.adds.length > 0) {
        const grouped = new Set(page.blocks.flat());

        addedCount +=
          page.blocks.length +
          page.adds.filter((element) => !grouped.has(element.id)).length;
      }

      update(
        page.pageId,
        (elements) => {
          const merged = patches.size
            ? elements.map((element) => {
                const patch = patches.get(element.id);

                return patch ? applyElementUpdate(element, patch) : element;
              })
            : elements;
          const baseZ =
            merged.reduce(
              (max, element) => Math.max(max, element.zIndex),
              0,
            ) + 1;
          const adds = page.adds.map((element, index) => ({
            ...element,
            zIndex: baseZ + index,
          }));

          return [...merged, ...adds];
        },
        { record: !recorded },
      );
      recorded = true;
    }

    previewRef.current = null;
    setPreview(null);
    setContextVersion((version) => version + 1);

    if (addedCount === 0 && updatedCount === 0) {
      return {
        ok: false,
        error: "There's nothing to keep from this preview.",
      };
    }

    return { ok: true, count: addedCount + updatedCount, skipped: 0 };
  }, [update]);

  const discardPreview = useCallback(async () => {
    const current = previewRef.current;

    previewRef.current = null;
    setPreview(null);

    if (current && current.createdPageIds.length > 0) {
      try {
        await deletePages?.(current.createdPageIds);
      } catch {
        // A failed cleanup is recoverable; the page just stays empty.
      }
    }
  }, [deletePages]);

  const hasPreviewNow = useCallback(() => previewRef.current !== null, []);

  return {
    context,
    preview,
    hasPreview: preview !== null,
    hasPreviewNow,
    getFreshContext,
    refreshContext,
    stageMarkdown,
    stageSelection,
    stageAddElement,
    stageDiagram,
    stageUpdateElement,
    keepPreview,
    discardPreview,
    createPage: createPageWithTemplate,
  };
}

export type NotebookDoc = ReturnType<typeof useNotebookDoc>;
