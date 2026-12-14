"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { PanelImperativeHandle } from "react-resizable-panels";

import {
  addNotebookPageAction,
  changeNotebookPageTemplateAction,
  deleteNotebookPageAction,
  duplicateNotebookPageAction,
  savePageElementsAction,
  uploadNotebookAssetAction,
} from "@/app/notebooks/[id]/actions";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  AiSparklesIcon,
  BubbleChatIcon,
  Loading03Icon,
  MagicWand01Icon,
} from "@hugeicons/core-free-icons";
import {
  AgentPanel,
  type AgentPendingSelection,
} from "@/components/notebooks/workspace/agent-panel";
import { ToolTray } from "@/components/notebooks/workspace/tool-tray";
import type { InsertKind } from "@/components/notebooks/workspace/insert-menu";
import { NotebookCanvas } from "@/components/notebooks/workspace/notebook-canvas";
import { ChangePageTemplateDialog } from "@/components/notebooks/workspace/page-template-dialog";
import { PageSidebar } from "@/components/notebooks/workspace/page-sidebar";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import {
  WorkspaceHeader,
  type WorkspaceTool,
} from "@/components/notebooks/workspace/workspace-header";
import {
  DeleteNotebookWorkspaceDialog,
  DeletePageDialog,
  RenameNotebookWorkspaceDialog,
  ShareNotebookDialog,
} from "@/components/notebooks/workspace/workspace-dialogs";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  clamp,
  clampElementToPage,
  createPageElement,
  duplicateElements,
  ELEMENT_TYPE_LABELS,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  type EditorTool,
  type PageElement,
  type PageElementsMap,
  type SaveStatus,
  type ShapeKind,
  type StickyColor,
  type StrokeTool,
} from "@/lib/notebook-elements";
import {
  getPageTemplate,
  type NotebookPageSummary,
  type NotebookSummary,
} from "@/lib/notebooks";
import {
  DEFAULT_TOOL_SETTINGS,
  mergeToolSettings,
  type DrawingSettings,
  type EraserSettings,
  type ToolSettings,
} from "@/lib/drawing";
import {
  useNotebookDoc,
  type AgentCreatePageResult,
} from "@/hooks/use-notebook-doc";
import {
  buildSelectionAttachmentText,
  buildSelectionPayload,
  estimateQuicknoteHeight,
  getSelectionBounds,
  selectionSummary,
  type AgentSelectionAttachment,
  type SelectionPayload,
} from "@/lib/notebooks/selection";
import { renderSelectionSnapshot } from "@/lib/notebooks/selection-snapshot";
import { cn } from "@/lib/utils";

const PAGE_WIDTH_CONST = PAGE_WIDTH;
const MIN_ZOOM = 0.35;
const MAX_ZOOM = 1.6;
const DESKTOP_QUERY = "(min-width: 768px)";
const AUTOSAVE_DELAY = 700;
const MAX_HISTORY = 80;
const AGENT_PANEL_WIDTH = 380;

type Snapshot = { elementsByPage: PageElementsMap };

type EditorState = Snapshot & {
  past: Snapshot[];
  future: Snapshot[];
};

type EditorAction =
  | { type: "checkpoint" }
  | { type: "set-page"; pageId: string; elements: PageElement[]; record: boolean }
  | { type: "remove-page"; pageId: string }
  | { type: "undo" }
  | { type: "redo" };

function pushSnapshot(past: Snapshot[], snapshot: Snapshot): Snapshot[] {
  const next = [...past, snapshot];
  return next.length > MAX_HISTORY ? next.slice(-MAX_HISTORY) : next;
}

function editorReducer(state: EditorState, action: EditorAction): EditorState {
  switch (action.type) {
    case "checkpoint":
      return {
        ...state,
        past: pushSnapshot(state.past, {
          elementsByPage: state.elementsByPage,
        }),
        future: [],
      };

    case "set-page": {
      const previous = state.elementsByPage[action.pageId];

      if (previous === action.elements && !action.record) {
        return state;
      }

      return {
        elementsByPage: {
          ...state.elementsByPage,
          [action.pageId]: action.elements,
        },
        past: action.record
          ? pushSnapshot(state.past, {
              elementsByPage: state.elementsByPage,
            })
          : state.past,
        future: action.record ? [] : state.future,
      };
    }

    case "remove-page": {
      if (!(action.pageId in state.elementsByPage)) {
        return state;
      }

      const next = { ...state.elementsByPage };
      delete next[action.pageId];

      return { ...state, elementsByPage: next };
    }

    case "undo": {
      if (state.past.length === 0) {
        return state;
      }

      const previous = state.past[state.past.length - 1];

      return {
        elementsByPage: previous.elementsByPage,
        past: state.past.slice(0, -1),
        future: [
          { elementsByPage: state.elementsByPage },
          ...state.future,
        ].slice(0, MAX_HISTORY),
      };
    }

    case "redo": {
      if (state.future.length === 0) {
        return state;
      }

      const next = state.future[0];

      return {
        elementsByPage: next.elementsByPage,
        past: pushSnapshot(state.past, {
          elementsByPage: state.elementsByPage,
        }),
        future: state.future.slice(1),
      };
    }

    default:
      return state;
  }
}

function subscribeViewport(onChange: () => void) {
  const mediaQuery = window.matchMedia(DESKTOP_QUERY);

  window.addEventListener("resize", onChange);
  mediaQuery.addEventListener("change", onChange);

  return () => {
    window.removeEventListener("resize", onChange);
    mediaQuery.removeEventListener("change", onChange);
  };
}

function getViewportSnapshot(): string {
  return `${window.innerWidth}:${window.matchMedia(DESKTOP_QUERY).matches ? 1 : 0}`;
}

function getServerViewportSnapshot(): string {
  return "1280:1";
}

function computeFitZoom(
  viewportWidth: number,
  isDesktop: boolean,
  sidebarOpen: boolean,
  agentOpen: boolean,
  agentWidth: number,
): number {
  const sidebarWidth = isDesktop && sidebarOpen ? 232 : 0;
  const openAgentWidth = isDesktop && agentOpen ? agentWidth : 0;
  const horizontalPadding = isDesktop ? 80 : 32;
  const available =
    viewportWidth - sidebarWidth - openAgentWidth - horizontalPadding;
  const fit = Math.round((available / PAGE_WIDTH_CONST) * 100) / 100;

  return Math.min(1, Math.max(MIN_ZOOM, fit));
}

function clampZoom(value: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(value * 100) / 100));
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  return Boolean(
    target.closest(
      "input, textarea, select, [contenteditable='true'], [contenteditable='']",
    ),
  );
}

type NotebookWorkspaceProps = {
  notebook: NotebookSummary;
  pages: NotebookPageSummary[];
  initialElements: PageElementsMap;
};

export function NotebookWorkspace({
  notebook,
  pages: initialPages,
  initialElements,
}: NotebookWorkspaceProps) {
  const router = useRouter();
  const viewportSnapshot = useSyncExternalStore(
    subscribeViewport,
    getViewportSnapshot,
    getServerViewportSnapshot,
  );
  const [viewportWidth, desktopFlag] = viewportSnapshot.split(":");
  const isDesktop = desktopFlag === "1";
  const [sidebarPreference, setSidebarPreference] = useState<boolean | null>(
    null,
  );
  const sidebarOpen = sidebarPreference ?? isDesktop;
  const [agentOpen, setAgentOpen] = useState(false);
  const [agentPanelWidth, setAgentPanelWidth] = useState(AGENT_PANEL_WIDTH);
  const [manualZoom, setManualZoom] = useState<number | null>(null);
  const fitZoom = useMemo(
    () =>
      computeFitZoom(
        Number(viewportWidth) || 1280,
        isDesktop,
        sidebarOpen,
        agentOpen,
        agentPanelWidth,
      ),
    [agentOpen, agentPanelWidth, isDesktop, sidebarOpen, viewportWidth],
  );
  const zoom = manualZoom ?? fitZoom;
  const [notebookSummary, setNotebookSummary] = useState(notebook);
  const [pages, setPages] = useState(initialPages);
  const [activePageId, setActivePageId] = useState<string | null>(
    initialPages[0]?.id ?? null,
  );
  const [activeTool, setActiveTool] = useState<WorkspaceTool>("select");
  const [shapeKind, setShapeKind] = useState<ShapeKind>("rectangle");
  const [stickyColor, setStickyColor] = useState<StickyColor>("amber");
  const [toolSettings, setToolSettings] =
    useState<ToolSettings>(DEFAULT_TOOL_SETTINGS);
  const [settingsHydrated, setSettingsHydrated] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [spacePressed, setSpacePressed] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [isUploading, setIsUploading] = useState(false);
  const [scrollRequest, setScrollRequest] = useState<{
    pageId: string;
    token: number;
  } | null>(null);
  const [isAddingPage, setIsAddingPage] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteNotebookOpen, setDeleteNotebookOpen] = useState(false);
  const [templateTarget, setTemplateTarget] =
    useState<NotebookPageSummary | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    page: NotebookPageSummary;
    index: number;
  } | null>(null);
  const [aiPod, setAiPod] = useState<{
    left: number;
    top: number;
    width: number;
    placement: "above" | "below";
  } | null>(null);
  const [aiBusy, setAiBusy] = useState<"explain" | "ask" | null>(null);
  const [pendingAgentSelection, setPendingAgentSelection] =
    useState<AgentPendingSelection | null>(null);

  const [editorState, dispatch] = useReducer(
    editorReducer,
    initialElements,
    (elementsByPage): EditorState => ({
      elementsByPage,
      past: [],
      future: [],
    }),
  );
  const elementsByPage = editorState.elementsByPage;
  const elementsRef = useRef(elementsByPage);
  const activePageRef = useRef(activePageId);
  const clipboardRef = useRef<PageElement[]>([]);
  const dirtyRef = useRef<Set<string>>(new Set());
  const previousElementsRef = useRef(elementsByPage);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savingRef = useRef(false);
  const flushRef = useRef<() => Promise<void>>(async () => undefined);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const agentPanelRef = useRef<PanelImperativeHandle | null>(null);
  const previousAgentOpenRef = useRef(false);

  const panMode = activeTool === "hand" || spacePressed;
  const activePageElements = useMemo(
    () => (activePageId ? (elementsByPage[activePageId] ?? []) : []),
    [activePageId, elementsByPage],
  );
  const visibleSelectedIds = useMemo(() => {
    const ids = new Set(activePageElements.map((element) => element.id));
    return selectedIds.filter((id) => ids.has(id));
  }, [activePageElements, selectedIds]);
  const visibleEditingId =
    editingId && activePageElements.some((element) => element.id === editingId)
      ? editingId
      : null;

  const handlePendingSelectionConsumed = useCallback((token: number) => {
    setPendingAgentSelection((current) =>
      current?.token === token ? null : current,
    );
  }, []);

  // The AI Cursor action pod floats above the selection bounds on the active
  // page surface. Measuring the DOM rect keeps it aligned at any zoom level.
  useEffect(() => {
    if (
      activeTool !== "ai" ||
      !activePageId ||
      visibleSelectedIds.length === 0
    ) {
      return;
    }

    const selected = activePageElements.filter((element) =>
      visibleSelectedIds.includes(element.id),
    );

    if (selected.length === 0) {
      return;
    }

    const bounds = getSelectionBounds(selected);
    let frame = 0;

    function update() {
      frame = 0;

      if (!activePageId) {
        return;
      }

      const surface = document.querySelector<HTMLElement>(
        `[data-page-surface][data-page-id="${CSS.escape(activePageId)}"]`,
      );

      if (!surface) {
        setAiPod(null);
        return;
      }

      const rect = surface.getBoundingClientRect();

      if (rect.width === 0 || rect.height === 0) {
        setAiPod(null);
        return;
      }

      const scaleX = rect.width / PAGE_WIDTH;
      const scaleY = rect.height / PAGE_HEIGHT;
      const left = rect.left + bounds.x * scaleX;
      const top = rect.top + bounds.y * scaleY;
      const width = bounds.width * scaleX;
      const height = bounds.height * scaleY;
      const podWidth = 244;
      const podHeight = 46;
      const x = clamp(
        left + width / 2 - podWidth / 2,
        8,
        Math.max(8, window.innerWidth - podWidth - 8),
      );
      const above = top - podHeight - 12;
      const below = top + height + 12;
      const placement = above >= 72 ? "above" : "below";
      const y = clamp(
        placement === "above" ? above : below,
        72,
        Math.max(72, window.innerHeight - podHeight - 12),
      );

      setAiPod({ left: x, top: y, width: podWidth, placement });
    }

    function schedule() {
      if (!frame) {
        frame = window.requestAnimationFrame(update);
      }
    }

    schedule();
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true);

    return () => {
      if (frame) {
        window.cancelAnimationFrame(frame);
      }

      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
    };
  }, [
    activePageElements,
    activePageId,
    activeTool,
    agentOpen,
    sidebarOpen,
    visibleSelectedIds,
    zoom,
  ]);

  const notebookDoc = useNotebookDoc({
    activePageId,
    pages,
    elementsByPage,
    update: handleChangePageElements,
    createPage: handleCreateAgentPage,
    deletePages: handleDeleteAgentPages,
  });

  useEffect(() => {
    activePageRef.current = activePageId;
  }, [activePageId]);

  useEffect(() => {
    elementsRef.current = elementsByPage;
  }, [elementsByPage]);

  useEffect(() => {
    const panel = agentPanelRef.current;

    if (!panel) {
      return;
    }

    const shouldOpen = agentOpen && isDesktop;

    if (shouldOpen) {
      if (panel.isCollapsed()) {
        panel.expand();
      }

      if (panel.getSize().inPixels < 320) {
        panel.resize(`${AGENT_PANEL_WIDTH}px`);
      }
    } else if (!panel.isCollapsed()) {
      panel.collapse();
    }
  }, [agentOpen, isDesktop]);

  // On narrower desktops, give the page room by closing the page sidebar the
  // first time the agent opens. The user can still reopen it afterwards.
  useEffect(() => {
    const width = Number(viewportWidth) || 1280;

    if (
      agentOpen &&
      !previousAgentOpenRef.current &&
      isDesktop &&
      width < 960 &&
      sidebarOpen
    ) {
      setSidebarPreference(false);
    }

    previousAgentOpenRef.current = agentOpen;
  }, [agentOpen, isDesktop, sidebarOpen, viewportWidth]);

  useEffect(() => {
    document.title = `${notebookSummary.title} · Lumen AI`;
  }, [notebookSummary.title]);

  useEffect(() => {
    let storedSettings: ToolSettings | null = null;

    try {
      const stored = window.localStorage.getItem("lumen-tool-settings");

      if (stored) {
        storedSettings = mergeToolSettings(JSON.parse(stored));
      }
    } catch {
      // Stored preferences can be unavailable or malformed.
    }

    const frame = window.requestAnimationFrame(() => {
      if (storedSettings) {
        setToolSettings(storedSettings);
      }

      setSettingsHydrated(true);
    });

    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!settingsHydrated) {
      return;
    }

    try {
      window.localStorage.setItem(
        "lumen-tool-settings",
        JSON.stringify(toolSettings),
      );
    } catch {
      // Storage can be unavailable in private browsing modes.
    }
  }, [settingsHydrated, toolSettings]);

  function requestScrollToPage(pageId: string) {
    setScrollRequest({ pageId, token: Date.now() });
  }

  function handleSelectPage(pageId: string) {
    setActivePageId(pageId);
    setSelectedIds([]);
    setEditingId(null);
    requestScrollToPage(pageId);

    if (!isDesktop) {
      setSidebarPreference(false);
    }
  }

  function handleToggleSidebar() {
    setSidebarPreference(!sidebarOpen);
  }

  function handleToggleAgent() {
    setAgentOpen((open) => !open);
  }

  function handleZoomIn() {
    setManualZoom(clampZoom(zoom + 0.1));
  }

  function handleZoomOut() {
    setManualZoom(clampZoom(zoom - 0.1));
  }

  function handleResetZoom() {
    setManualZoom(null);
  }

  function handleActivatePage(pageId: string) {
    if (activePageRef.current !== pageId) {
      activePageRef.current = pageId;
      setActivePageId(pageId);
    }
  }

  function handleToolChange(tool: EditorTool) {
    setActiveTool(tool);

    if (tool !== "select") {
      setEditingId(null);
    }
  }

  function handleRequestTool(tool: EditorTool) {
    setActiveTool(tool);
  }

  function handleSettingsChange(
    tool: StrokeTool,
    patch: Partial<DrawingSettings>,
  ) {
    setToolSettings((current) => ({
      ...current,
      [tool]: { ...current[tool], ...patch },
    }));
  }

  function handleEraserChange(patch: Partial<EraserSettings>) {
    setToolSettings((current) => ({
      ...current,
      eraser: { ...current.eraser, ...patch },
    }));
  }

  function handleSelectAll() {
    const pageId = activePageRef.current;

    if (!pageId) {
      return;
    }

    const current = elementsRef.current[pageId] ?? [];
    setSelectedIds(current.map((element) => element.id));
    setActiveTool("select");
    setEditingId(null);
  }

  function handleClearSelection() {
    setSelectedIds([]);
    setEditingId(null);
  }

  function getSelectionPageContext(pageId: string) {
    const index = pages.findIndex((page) => page.id === pageId);
    const page = index >= 0 ? pages[index] : null;
    const template = getPageTemplate(page?.template ?? notebook.pageTemplate);

    return {
      pageNumber: index >= 0 ? index + 1 : 1,
      pageCount: Math.max(1, pages.length),
      templateLabel: template.label,
    };
  }

  async function buildAiSelection(
    pageId: string,
  ): Promise<{ payload: SelectionPayload; elements: PageElement[] } | null> {
    const current = elementsRef.current[pageId] ?? [];
    const ids = new Set(
      selectedIds.filter((id) => current.some((element) => element.id === id)),
    );
    const elements = current.filter((element) => ids.has(element.id));

    if (elements.length === 0) {
      return null;
    }

    const payload = buildSelectionPayload(
      elements,
      getSelectionPageContext(pageId),
    );
    const snapshot = await renderSelectionSnapshot(elements);

    if (snapshot) {
      payload.snapshot = snapshot;
    }

    return { payload, elements };
  }

  async function handleAiExplain() {
    if (aiBusy) {
      return;
    }

    const pageId = activePageRef.current;

    if (!pageId) {
      return;
    }

    setAiBusy("explain");

    try {
      const built = await buildAiSelection(pageId);

      if (!built) {
        toast.error("Select something to explain.");
        return;
      }

      const response = await fetch("/api/agent/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ selection: built.payload }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        explanation?: string;
        error?: string;
      };

      if (!response.ok || !payload.ok || !payload.explanation) {
        throw new Error(
          payload.error ?? "Couldn't explain that selection. Try again.",
        );
      }

      const explanation = payload.explanation.trim();
      const bounds = getSelectionBounds(built.elements);
      const width = 300;
      const height = estimateQuicknoteHeight(explanation, width);
      const gap = 22;
      let x = bounds.x + bounds.width + gap;
      let y = bounds.y;

      if (x + width > PAGE_WIDTH - 16) {
        x = clamp(bounds.x, 16, Math.max(16, PAGE_WIDTH - width - 16));
        y = bounds.y + bounds.height + gap;

        if (y + height > PAGE_HEIGHT - 16) {
          y = bounds.y - height - gap;
        }
      }

      x = clamp(x, 16, Math.max(16, PAGE_WIDTH - width - 16));
      y = clamp(y, 16, Math.max(16, PAGE_HEIGHT - height - 16));

      const note = createPageElement("quicknote", {
        x,
        y,
        width,
        height,
        zIndex: nextZIndex(pageId),
        data: {
          text: explanation,
          fontFamily: "sans",
          sourceIds: built.elements.map((element) => element.id),
          sourceLabel: selectionSummary(built.payload),
        },
      });

      handleChangePageElements(pageId, (elements) => [...elements, note]);
      setSelectedIds([]);
      setEditingId(null);
      setActiveTool("select");
      toast.success("Explanation added", { duration: 2200 });
    } catch (error) {
      toast.error(
        error instanceof Error && error.message
          ? error.message
          : "Couldn't explain that selection. Try again.",
      );
    } finally {
      setAiBusy(null);
    }
  }

  async function handleAiAsk() {
    if (aiBusy) {
      return;
    }

    const pageId = activePageRef.current;

    if (!pageId) {
      return;
    }

    setAiBusy("ask");

    try {
      const built = await buildAiSelection(pageId);

      if (!built) {
        toast.error("Select something to ask about.");
        return;
      }

      const summary = selectionSummary(built.payload);
      const pageContext = getSelectionPageContext(pageId);
      const attachment: AgentSelectionAttachment = {
        name: `Selection · Page ${pageContext.pageNumber}`,
        text: buildSelectionAttachmentText(built.payload),
        selection: built.payload,
        summary,
      };

      setPendingAgentSelection({ token: Date.now(), attachment });
      setAgentOpen(true);
      setSelectedIds([]);
      setEditingId(null);
      setActiveTool("select");
    } catch {
      toast.error("Couldn't attach that selection. Try again.");
    } finally {
      setAiBusy(null);
    }
  }

  function handleKeepAgentPreview() {
    const result = notebookDoc.keepPreview();

    if (!result.ok) {
      toast.error(result.error);
      return;
    }

    toast.success(
      `${result.count} change${result.count === 1 ? "" : "s"} added to the page`,
      {
        description:
          result.skipped > 0
            ? `${result.skipped} item${result.skipped === 1 ? "" : "s"} didn't fit and ${result.skipped === 1 ? "was" : "were"} skipped.`
            : "You can undo this as a single step.",
      },
    );
  }

  function handleDiscardAgentPreview() {
    void notebookDoc.discardPreview();
    toast.success("Agent preview discarded");
  }

  function handleChangePageElements(
    pageId: string,
    updater: (elements: PageElement[]) => PageElement[],
    options?: { record?: boolean },
  ) {
    const current = elementsRef.current[pageId] ?? [];
    const next = updater(current);

    if (next === current) {
      return;
    }

    elementsRef.current = { ...elementsRef.current, [pageId]: next };
    setSaveStatus("dirty");
    dispatch({
      type: "set-page",
      pageId,
      elements: next,
      record: options?.record ?? true,
    });
  }

  function handleBeginHistory() {
    dispatch({ type: "checkpoint" });
  }

  function handleSelect(pageId: string, ids: string[], additive?: boolean) {
    handleActivatePage(pageId);

    setSelectedIds((current) => {
      if (!additive) {
        return ids;
      }

      const merged = [...current];

      for (const id of ids) {
        if (!merged.includes(id)) {
          merged.push(id);
        }
      }

      return merged;
    });

    if (ids.length > 0) {
      setEditingId((current) => (current && !ids.includes(current) ? null : current));
    }
  }

  function handleStartEditing(pageId: string, id: string | null) {
    handleActivatePage(pageId);
    setEditingId(id);

    if (id) {
      setSelectedIds([id]);
    }
  }

  function handleUndo() {
    if (editorState.past.length === 0) {
      return;
    }

    setEditingId(null);
    setActiveTool("select");
    setSaveStatus("dirty");
    dispatch({ type: "undo" });
  }

  function handleRedo() {
    if (editorState.future.length === 0) {
      return;
    }

    setEditingId(null);
    setActiveTool("select");
    setSaveStatus("dirty");
    dispatch({ type: "redo" });
  }

  function copySelection() {
    const pageId = activePageRef.current;

    if (!pageId) {
      return;
    }

    const current = elementsRef.current[pageId] ?? [];
    const selected = current.filter((element) =>
      selectedIds.includes(element.id),
    );

    if (selected.length === 0) {
      return;
    }

    clipboardRef.current = selected;
    toast.success(
      selected.length === 1
        ? `${ELEMENT_TYPE_LABELS[selected[0].type]} copied`
        : `${selected.length} elements copied`,
      { duration: 1400 },
    );
  }

  function pasteClipboard() {
    const pageId = activePageRef.current;

    if (!pageId || clipboardRef.current.length === 0) {
      return;
    }

    const current = elementsRef.current[pageId] ?? [];
    const topZ = current.reduce(
      (max, element) => Math.max(max, element.zIndex),
      0,
    );
    const copies = duplicateElements(clipboardRef.current, { topZ });

    handleChangePageElements(pageId, (elements) => [...elements, ...copies]);
    setSelectedIds(copies.map((element) => element.id));
    setEditingId(null);
  }

  function duplicateSelection() {
    const pageId = activePageRef.current;

    if (!pageId || selectedIds.length === 0) {
      return;
    }

    const current = elementsRef.current[pageId] ?? [];
    const selected = current.filter((element) =>
      selectedIds.includes(element.id),
    );
    const topZ = current.reduce(
      (max, element) => Math.max(max, element.zIndex),
      0,
    );
    const copies = duplicateElements(selected, { topZ });

    handleChangePageElements(pageId, (elements) => [...elements, ...copies]);
    setSelectedIds(copies.map((element) => element.id));
    setEditingId(null);
  }

  function deleteSelection() {
    const pageId = activePageRef.current;

    if (!pageId || selectedIds.length === 0) {
      return;
    }

    const ids = new Set(selectedIds);
    handleChangePageElements(pageId, (elements) =>
      elements.filter((element) => !ids.has(element.id)),
    );
    setSelectedIds([]);
    setEditingId(null);
  }

  function addElementToPage(
    pageId: string,
    element: PageElement,
    options?: { edit?: boolean },
  ) {
    handleChangePageElements(pageId, (elements) => [
      ...elements,
      clampElementToPage(element),
    ]);
    setSelectedIds([element.id]);
    setEditingId(options?.edit ? element.id : null);
    setActiveTool("select");
  }

  function nextZIndex(pageId: string): number {
    const current = elementsRef.current[pageId] ?? [];
    return current.reduce((max, element) => Math.max(max, element.zIndex), 0) + 1;
  }

  function insertAtCenter(
    pageId: string,
    type: PageElement["type"],
    data?: PageElement["data"],
  ): PageElement {
    const fallback = createPageElement(type, { data });
    const x = Math.max(24, (PAGE_WIDTH - fallback.width) / 2);
    const y = Math.max(
      64,
      Math.min(PAGE_HEIGHT - fallback.height - 24, 160 + (elementsRef.current[pageId]?.length ?? 0) * 12),
    );

    return createPageElement(type, {
      x,
      y,
      zIndex: nextZIndex(pageId),
      data,
    });
  }

  function handleInsert(kind: InsertKind) {
    const pageId = activePageRef.current;

    if (!pageId) {
      return;
    }

    let element: PageElement;

    switch (kind) {
      case "table":
        element = insertAtCenter(pageId, "table");
        break;
      case "code":
        element = insertAtCenter(pageId, "code", {
          text: "",
          language: "ts",
        });
        break;
      case "equation":
        element = insertAtCenter(pageId, "equation", {
          expression: "E = mc^2",
        });
        break;
      case "list-bullet":
      case "list-ordered":
      case "list-checklist":
        element = insertAtCenter(pageId, "list", {
          listKind:
            kind === "list-bullet"
              ? "bullet"
              : kind === "list-ordered"
                ? "ordered"
                : "checklist",
        });
        break;
      case "image":
        imageInputRef.current?.click();
        return;
      case "file":
        fileInputRef.current?.click();
        return;
      case "link":
        return;
      default:
        return;
    }

    addElementToPage(pageId, element);
  }

  function handleInsertLink(url: string) {
    const pageId = activePageRef.current;

    if (!pageId) {
      return;
    }

    addElementToPage(pageId, insertAtCenter(pageId, "link", { url }));
  }

  async function handleUpload(file: File) {
    const pageId = activePageRef.current;

    if (!pageId) {
      toast.error("Open a page before uploading.");
      return;
    }

    setIsUploading(true);
    const formData = new FormData();
    formData.set("notebookId", notebook.id);
    formData.set("file", file);

    const result = await uploadNotebookAssetAction(formData);
    setIsUploading(false);

    if (!result.ok) {
      toast.error(result.error);
      return;
    }

    const isImage = result.asset.contentType.startsWith("image/");
    const type = isImage ? "image" : "file";
    const element = insertAtCenter(pageId, type, {
      url: result.asset.url,
      key: result.asset.key,
      name: result.asset.name,
      contentType: result.asset.contentType,
      size: result.asset.size,
    });

    addElementToPage(pageId, element);
    toast.success(isImage ? "Image added" : "File added");
  }

  function openImagePicker() {
    imageInputRef.current?.click();
  }

  function openFilePicker() {
    fileInputRef.current?.click();
  }

  async function handleAddPage() {
    if (isAddingPage) {
      return;
    }

    setIsAddingPage(true);
    const result = await addNotebookPageAction(
      notebook.id,
      getReferenceTemplate(),
    );
    setIsAddingPage(false);

    if (!result.ok) {
      toast.error(result.error);
      return;
    }

    setPages((current) => [...current, result.page]);
    setActivePageId(result.page.id);
    setSelectedIds([]);
    setEditingId(null);
    handleChangePageElements(result.page.id, () => [], { record: false });
    requestScrollToPage(result.page.id);

    if (!isDesktop) {
      setSidebarPreference(false);
    }
  }

  function getReferenceTemplate(): string {
    return (
      pages.find((page) => page.id === activePageId)?.template ??
      notebook.pageTemplate
    );
  }

  async function handleCreateAgentPage(
    templateId: string,
    afterPageId?: string,
  ): Promise<AgentCreatePageResult> {
    const template = getPageTemplate(templateId).id;
    const result = afterPageId
      ? await addNotebookPageAction(notebook.id, template, afterPageId)
      : await addNotebookPageAction(notebook.id, template);

    if (!result.ok) {
      return { ok: false, error: result.error };
    }

    setPages((current) => {
      if (!afterPageId) {
        return [...current, result.page];
      }

      const index = current.findIndex((page) => page.id === afterPageId);

      if (index < 0) {
        return [...current, result.page];
      }

      return [
        ...current.slice(0, index + 1),
        result.page,
        ...current.slice(index + 1),
      ];
    });
    setActivePageId(result.page.id);
    setSelectedIds([]);
    setEditingId(null);
    handleChangePageElements(result.page.id, () => [], { record: false });
    requestScrollToPage(result.page.id);

    if (!isDesktop) {
      setSidebarPreference(false);
    }

    return { ok: true, pageId: result.page.id };
  }

  /**
   * Removes pages the agent created for overflow. Failures are ignored: a page
   * that cannot be deleted simply stays empty, which is recoverable.
   */
  async function handleDeleteAgentPages(pageIds: string[]): Promise<void> {
    if (pageIds.length === 0) {
      return;
    }

    const removed: string[] = [];

    for (const pageId of pageIds) {
      const result = await deleteNotebookPageAction(notebook.id, pageId);

      if (result.ok) {
        removed.push(pageId);
      }
    }

    if (removed.length === 0) {
      return;
    }

    const removedSet = new Set(removed);
    const nextElements = { ...elementsRef.current };

    for (const pageId of removed) {
      delete nextElements[pageId];
      dirtyRef.current.delete(pageId);
    }

    elementsRef.current = nextElements;
    setPages((current) => current.filter((page) => !removedSet.has(page.id)));

    for (const pageId of removed) {
      dispatch({ type: "remove-page", pageId });
    }

    if (activePageId && removedSet.has(activePageId)) {
      const fallback = pages.find((page) => !removedSet.has(page.id)) ?? null;

      setActivePageId(fallback?.id ?? null);
      setSelectedIds([]);
      setEditingId(null);

      if (fallback) {
        requestScrollToPage(fallback.id);
      }
    }
  }

  async function handleDuplicatePage(page: NotebookPageSummary) {
    const result = await duplicateNotebookPageAction(notebook.id, page.id);

    if (!result.ok) {
      toast.error(result.error);
      return;
    }

    setPages((current) => [...current, result.page]);
    setActivePageId(result.page.id);
    setSelectedIds([]);
    setEditingId(null);
    handleChangePageElements(result.page.id, () => result.elements, {
      record: false,
    });
    requestScrollToPage(result.page.id);
    toast.success("Page duplicated");

    if (!isDesktop) {
      setSidebarPreference(false);
    }
  }

  async function handleApplyTemplate(templateId: string): Promise<boolean> {
    if (!templateTarget) {
      return false;
    }

    const result = await changeNotebookPageTemplateAction(
      notebook.id,
      templateTarget.id,
      templateId,
    );

    if (!result.ok) {
      toast.error(result.error);
      return false;
    }

    setPages((current) =>
      current.map((page) =>
        page.id === result.page.id ? result.page : page,
      ),
    );

    return true;
  }

  async function handleDeletePage(): Promise<boolean> {
    if (!deleteTarget) {
      return false;
    }

    const target = deleteTarget;
    const result = await deleteNotebookPageAction(notebook.id, target.page.id);

    if (!result.ok) {
      toast.error(result.error);
      return false;
    }

    setPages((current) =>
      current.filter((page) => page.id !== target.page.id),
    );

    if (notebookDoc.preview?.pages.some((page) => page.pageId === target.page.id)) {
      void notebookDoc.discardPreview();
    }

    dispatch({ type: "remove-page", pageId: target.page.id });
    dirtyRef.current.delete(target.page.id);

    if (activePageId === target.page.id) {
      const fallback =
        pages[target.index - 1] ?? pages[target.index + 1] ?? null;

      setActivePageId(fallback?.id ?? null);
      setSelectedIds([]);
      setEditingId(null);

      if (fallback) {
        requestScrollToPage(fallback.id);
      }
    }

    return true;
  }

  const scheduleSave = useCallback((delay = AUTOSAVE_DELAY) => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }

    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      void flushRef.current();
    }, delay);
  }, []);

  // Debounced autosave. Only pages whose array reference changed are marked
  // dirty, so newly loaded or server-duplicated pages stay untouched.
  const flushSave = useCallback(async () => {
    if (savingRef.current) {
      return;
    }

    const ids = [...dirtyRef.current];

    if (ids.length === 0) {
      return;
    }

    const entries = ids.map(
      (pageId) => [pageId, elementsRef.current[pageId] ?? []] as const,
    );

    dirtyRef.current.clear();
    savingRef.current = true;
    setSaveStatus("saving");
    let failed = false;

    for (const [pageId, elements] of entries) {
      try {
        const result = await savePageElementsAction(
          notebook.id,
          pageId,
          elements,
        );

        if (!result.ok) {
          failed = true;
          dirtyRef.current.add(pageId);
        }
      } catch {
        failed = true;
        dirtyRef.current.add(pageId);
      }
    }

    savingRef.current = false;

    if (dirtyRef.current.size > 0) {
      setSaveStatus(failed ? "error" : "dirty");
      scheduleSave();
    } else {
      setSaveStatus(failed ? "error" : "saved");
    }
  }, [notebook.id, scheduleSave]);

  useEffect(() => {
    flushRef.current = flushSave;
  }, [flushSave]);

  useEffect(() => {
    const previous = previousElementsRef.current;
    const current = editorState.elementsByPage;
    let changed = false;

    for (const [pageId, elements] of Object.entries(current)) {
      if (previous[pageId] !== undefined && previous[pageId] !== elements) {
        dirtyRef.current.add(pageId);
        changed = true;
      }
    }

    for (const pageId of Object.keys(previous)) {
      if (!(pageId in current)) {
        dirtyRef.current.delete(pageId);
      }
    }

    previousElementsRef.current = current;

    if (changed) {
      scheduleSave();
    }
  }, [editorState.elementsByPage, scheduleSave]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }

      void flushRef.current();
    };
  }, []);

  useEffect(() => {
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      if (dirtyRef.current.size > 0) {
        event.preventDefault();
        event.returnValue = "";
      }
    }

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  // Keyboard shortcuts: tools, undo/redo, clipboard, delete, and the
  // space-to-pan modifier.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const typing = isTypingTarget(event.target);
      const modifier = event.metaKey || event.ctrlKey;
      const key =
        typeof event.key === "string" ? event.key.toLowerCase() : "";
      const isControl =
        event.target instanceof HTMLElement &&
        Boolean(
          event.target.closest(
            "button, a, [role='button'], [role='menuitem'], [role='checkbox']",
          ),
        );

      if (event.key === " " && !typing && !isControl) {
        if (!event.repeat) {
          setSpacePressed(true);
        }

        event.preventDefault();
        return;
      }

      if (typing) {
        if (event.key === "Escape") {
          (event.target as HTMLElement).blur();
          setEditingId(null);
        }

        return;
      }

      if (modifier && key === "z") {
        event.preventDefault();

        if (event.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }

        return;
      }

      if (modifier && key === "y") {
        event.preventDefault();
        handleRedo();
        return;
      }

      if (modifier && key === "c") {
        if (selectedIds.length > 0) {
          event.preventDefault();
          copySelection();
        }

        return;
      }

      if (modifier && key === "v") {
        if (clipboardRef.current.length > 0) {
          event.preventDefault();
          pasteClipboard();
        }

        return;
      }

      if (modifier && key === "d") {
        if (selectedIds.length > 0) {
          event.preventDefault();
          duplicateSelection();
        }

        return;
      }

      if (event.key === "Delete" || event.key === "Backspace") {
        if (selectedIds.length > 0) {
          event.preventDefault();
          deleteSelection();
        }

        return;
      }

      if (event.key === "Escape") {
        setSelectedIds([]);
        setEditingId(null);
        setActiveTool("select");
        return;
      }

      if (modifier || event.altKey) {
        return;
      }

      switch (key) {
        case "v":
          handleToolChange("select");
          break;
        case "a":
          handleToolChange("ai");
          break;
        case "p":
          handleToolChange("pen");
          break;
        case "b":
          handleToolChange("pencil");
          break;
        case "h":
          handleToolChange("highlighter");
          break;
        case "e":
          handleToolChange("eraser");
          break;
        case "l":
          handleToolChange("lasso");
          break;
        case "t":
          handleToolChange("text");
          break;
        case "n":
          handleToolChange("sticky");
          break;
        case "s":
          handleToolChange("shape");
          break;
        default:
          break;
      }
    }

    function handleKeyUp(event: KeyboardEvent) {
      if (event.key === " ") {
        setSpacePressed(false);
      }
    }

    function handleBlur() {
      setSpacePressed(false);
    }

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", handleBlur);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", handleBlur);
    };
  });

  return (
    <TooltipProvider delay={350}>
      <div className="flex h-svh flex-col overflow-hidden bg-background">
        <WorkspaceHeader
          title={notebookSummary.title}
          pageCount={pages.length}
          sidebarOpen={sidebarOpen}
          onToggleSidebar={handleToggleSidebar}
          activeTool={activeTool}
          onToolChange={handleToolChange}
          zoom={zoom}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          onResetZoom={handleResetZoom}
          onAddPage={handleAddPage}
          isAddingPage={isAddingPage}
          onShare={() => setShareOpen(true)}
          onRename={() => setRenameOpen(true)}
          onDelete={() => setDeleteNotebookOpen(true)}
          saveStatus={saveStatus}
          onUploadImage={openImagePicker}
          onUploadFile={openFilePicker}
          isUploading={isUploading}
          agentOpen={agentOpen}
          onToggleAgent={handleToggleAgent}
        />

        <ResizablePanelGroup
          orientation="horizontal"
          className="relative min-h-0 flex-1"
        >
          <ResizablePanel minSize="40%" className="min-w-0">
            <div className="relative flex h-full min-h-0">
              <PageSidebar
                open={sidebarOpen}
                pages={pages}
                elementsByPage={elementsByPage}
                activePageId={activePageId}
                onClose={() => setSidebarPreference(false)}
                onSelectPage={handleSelectPage}
                onAddPage={handleAddPage}
                onDuplicatePage={handleDuplicatePage}
                onDeletePage={(page) =>
                  setDeleteTarget({
                    page,
                    index: pages.findIndex((item) => item.id === page.id),
                  })
                }
                onChangeTemplate={(page) => setTemplateTarget(page)}
                isAddingPage={isAddingPage}
              />

              <div
                data-tool-tray-root=""
                className="relative flex min-h-0 min-w-0 flex-1"
              >
                <NotebookCanvas
                  pages={pages}
                  zoom={zoom}
                  scrollRequest={scrollRequest}
                  onActivePageChange={setActivePageId}
                  elementsByPage={elementsByPage}
                  activePageId={activePageId}
                  tool={activeTool}
                  shapeKind={shapeKind}
                  stickyColor={stickyColor}
                  toolSettings={toolSettings}
                  panMode={panMode}
                  selectedIds={visibleSelectedIds}
                  editingId={visibleEditingId}
                  onChangePageElements={handleChangePageElements}
                  onBeginHistory={handleBeginHistory}
                  onSelect={handleSelect}
                  onStartEditing={handleStartEditing}
                  onRequestTool={handleRequestTool}
                  onActivatePage={handleActivatePage}
                  agentPreview={notebookDoc.preview}
                  onKeepAgentPreview={handleKeepAgentPreview}
                  onDiscardAgentPreview={handleDiscardAgentPreview}
                />

                <ToolTray
                  tool={activeTool}
                  onToolChange={handleToolChange}
                  settings={toolSettings}
                  onSettingsChange={handleSettingsChange}
                  onEraserChange={handleEraserChange}
                  shapeKind={shapeKind}
                  onShapeKindChange={setShapeKind}
                  stickyColor={stickyColor}
                  onStickyColorChange={setStickyColor}
                  onUndo={handleUndo}
                  onRedo={handleRedo}
                  canUndo={editorState.past.length > 0}
                  canRedo={editorState.future.length > 0}
                  onInsert={handleInsert}
                  onInsertLink={handleInsertLink}
                  onUploadImage={openImagePicker}
                  onUploadFile={openFilePicker}
                  onSelectAll={handleSelectAll}
                  onClearSelection={handleClearSelection}
                  disabled={isUploading}
                />
              </div>
            </div>
          </ResizablePanel>

          <ResizableHandle
            withHandle
            className={cn(
              "bg-border/70",
              agentOpen && isDesktop ? "flex" : "hidden",
            )}
          />

          <ResizablePanel
            panelRef={agentPanelRef}
            collapsible
            collapsedSize="0px"
            defaultSize="0px"
            minSize="320px"
            maxSize="560px"
            groupResizeBehavior="preserve-pixel-size"
            onResize={(size) => {
              if (size.inPixels > 0) {
                setAgentPanelWidth(Math.round(size.inPixels));
              }
            }}
            className="min-h-0 overflow-hidden"
          >
            <AgentPanel
              open={agentOpen && isDesktop}
              notebookTitle={notebookSummary.title}
              doc={notebookDoc}
              onClose={() => setAgentOpen(false)}
              pendingSelection={pendingAgentSelection}
              onPendingSelectionConsumed={handlePendingSelectionConsumed}
            />
          </ResizablePanel>
        </ResizablePanelGroup>

        {!isDesktop ? (
          <>
            {agentOpen ? (
              <button
                type="button"
                aria-label="Close AI agent"
                onClick={() => setAgentOpen(false)}
                className="fixed inset-0 z-40 cursor-default bg-slate-950/25 backdrop-blur-[2px] md:hidden"
              />
            ) : null}
            <div
              aria-hidden={!agentOpen}
              className={cn(
                "fixed inset-y-0 right-0 z-50 flex w-[min(92vw,420px)] flex-col border-l border-border/70 bg-background shadow-2xl transition-transform duration-300 ease-out md:hidden",
                agentOpen ? "translate-x-0" : "translate-x-full",
              )}
            >
              <AgentPanel
                open={agentOpen}
                notebookTitle={notebookSummary.title}
                doc={notebookDoc}
                onClose={() => setAgentOpen(false)}
                pendingSelection={pendingAgentSelection}
                onPendingSelectionConsumed={handlePendingSelectionConsumed}
              />
            </div>
          </>
        ) : null}

        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";

            if (file) {
              void handleUpload(file);
            }
          }}
        />
        <input
          ref={fileInputRef}
          type="file"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";

            if (file) {
              void handleUpload(file);
            }
          }}
        />
      </div>

      {activeTool === "ai" && aiPod && visibleSelectedIds.length > 0 ? (
        <div
          role="toolbar"
          aria-label="AI Cursor actions"
          aria-busy={aiBusy !== null}
          style={{ left: aiPod.left, top: aiPod.top, width: aiPod.width }}
          className="fixed z-[60] flex items-center gap-1 rounded-full border border-violet-200/90 bg-background/95 p-1 shadow-[0_18px_40px_-18px_rgba(76,29,149,0.6)] ring-1 ring-violet-500/10 backdrop-blur dark:border-violet-400/30"
        >
          <span className="flex shrink-0 items-center gap-1 pl-2 pr-0.5 text-[10px] font-semibold text-violet-700 dark:text-violet-300">
            <HugeiconsIcon icon={AiSparklesIcon} size={12} strokeWidth={2} />
            {visibleSelectedIds.length}
          </span>
          <button
            type="button"
            onClick={() => void handleAiExplain()}
            disabled={aiBusy !== null}
            className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-full bg-violet-600 px-2 text-[10.5px] font-semibold text-white shadow-sm transition-colors outline-none hover:bg-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-70"
          >
            {aiBusy === "explain" ? (
              <HugeiconsIcon
                icon={Loading03Icon}
                size={12}
                strokeWidth={2.2}
                className="animate-spin"
              />
            ) : (
              <HugeiconsIcon
                icon={MagicWand01Icon}
                size={12}
                strokeWidth={1.9}
              />
            )}
            Explain
          </button>
          <button
            type="button"
            onClick={() => void handleAiAsk()}
            disabled={aiBusy !== null}
            className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-full border border-violet-200 px-2 text-[10.5px] font-semibold text-violet-700 transition-colors outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-70 dark:border-violet-400/30 dark:text-violet-200 dark:hover:bg-violet-950/40"
          >
            {aiBusy === "ask" ? (
              <HugeiconsIcon
                icon={Loading03Icon}
                size={12}
                strokeWidth={2.2}
                className="animate-spin"
              />
            ) : (
              <HugeiconsIcon icon={BubbleChatIcon} size={12} strokeWidth={1.9} />
            )}
            Ask AI
          </button>
        </div>
      ) : null}

      {shareOpen ? (
        <ShareNotebookDialog
          open
          notebookId={notebook.id}
          title={notebookSummary.title}
          onOpenChange={setShareOpen}
        />
      ) : null}

      {renameOpen ? (
        <RenameNotebookWorkspaceDialog
          open
          notebook={notebookSummary}
          onOpenChange={setRenameOpen}
          onRenamed={setNotebookSummary}
        />
      ) : null}

      {deleteNotebookOpen ? (
        <DeleteNotebookWorkspaceDialog
          open
          notebook={notebookSummary}
          onOpenChange={setDeleteNotebookOpen}
          onDeleted={() => {
            router.push("/notebooks");
            router.refresh();
          }}
        />
      ) : null}

      {templateTarget ? (
        <ChangePageTemplateDialog
          key={templateTarget.id}
          open
          page={templateTarget}
          onOpenChange={(open) => {
            if (!open) {
              setTemplateTarget(null);
            }
          }}
          onApply={handleApplyTemplate}
        />
      ) : null}

      {deleteTarget ? (
        <DeletePageDialog
          open
          pageNumber={deleteTarget.index + 1}
          templateLabel={getPageTemplate(deleteTarget.page.template).label}
          onOpenChange={(open) => {
            if (!open) {
              setDeleteTarget(null);
            }
          }}
          onDelete={handleDeletePage}
        />
      ) : null}
    </TooltipProvider>
  );
}
