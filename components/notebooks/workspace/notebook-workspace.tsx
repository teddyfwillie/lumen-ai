"use client";

import {
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import {
  addNotebookPageAction,
  changeNotebookPageTemplateAction,
  deleteNotebookPageAction,
  duplicateNotebookPageAction,
} from "@/app/notebooks/[id]/actions";
import { DrawingToolbar } from "@/components/notebooks/workspace/drawing-toolbar";
import { NotebookCanvas } from "@/components/notebooks/workspace/notebook-canvas";
import { ChangePageTemplateDialog } from "@/components/notebooks/workspace/page-template-dialog";
import { PageSidebar } from "@/components/notebooks/workspace/page-sidebar";
import { WorkspaceHeader, type WorkspaceTool } from "@/components/notebooks/workspace/workspace-header";
import {
  DeleteNotebookWorkspaceDialog,
  DeletePageDialog,
  RenameNotebookWorkspaceDialog,
  ShareNotebookDialog,
} from "@/components/notebooks/workspace/workspace-dialogs";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  getPageTemplate,
  type NotebookPageSummary,
  type NotebookSummary,
} from "@/lib/notebooks";

const PAGE_WIDTH = 760;
const MIN_ZOOM = 0.35;
const MAX_ZOOM = 1.6;
const DESKTOP_QUERY = "(min-width: 768px)";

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
): number {
  const sidebarWidth = isDesktop && sidebarOpen ? 232 : 0;
  const horizontalPadding = isDesktop ? 80 : 32;
  const available = viewportWidth - sidebarWidth - horizontalPadding;
  const fit = Math.round((available / PAGE_WIDTH) * 100) / 100;

  return Math.min(1, Math.max(MIN_ZOOM, fit));
}

function clampZoom(value: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(value * 100) / 100));
}

type NotebookWorkspaceProps = {
  notebook: NotebookSummary;
  pages: NotebookPageSummary[];
};

export function NotebookWorkspace({
  notebook,
  pages: initialPages,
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
  const [manualZoom, setManualZoom] = useState<number | null>(null);
  const fitZoom = useMemo(
    () =>
      computeFitZoom(
        Number(viewportWidth) || 1280,
        isDesktop,
        sidebarOpen,
      ),
    [isDesktop, sidebarOpen, viewportWidth],
  );
  const zoom = manualZoom ?? fitZoom;
  const [notebookSummary, setNotebookSummary] = useState(notebook);
  const [pages, setPages] = useState(initialPages);
  const [activePageId, setActivePageId] = useState<string | null>(
    initialPages[0]?.id ?? null,
  );
  const [activeTool, setActiveTool] = useState<WorkspaceTool>("cursor");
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

  useEffect(() => {
    document.title = `${notebookSummary.title} · Lumen AI`;
  }, [notebookSummary.title]);

  function requestScrollToPage(pageId: string) {
    setScrollRequest({ pageId, token: Date.now() });
  }

  function handleSelectPage(pageId: string) {
    setActivePageId(pageId);
    requestScrollToPage(pageId);

    if (!isDesktop) {
      setSidebarPreference(false);
    }
  }

  function handleToggleSidebar() {
    setSidebarPreference(!sidebarOpen);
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

  function getReferenceTemplate(): string {
    return (
      pages.find((page) => page.id === activePageId)?.template ??
      notebook.pageTemplate
    );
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
    requestScrollToPage(result.page.id);

    if (!isDesktop) {
      setSidebarPreference(false);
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

    if (activePageId === target.page.id) {
      const fallback =
        pages[target.index - 1] ?? pages[target.index + 1] ?? null;

      setActivePageId(fallback?.id ?? null);

      if (fallback) {
        requestScrollToPage(fallback.id);
      }
    }

    return true;
  }

  return (
    <TooltipProvider delay={350}>
      <div className="flex h-svh flex-col overflow-hidden bg-background">
        <WorkspaceHeader
          title={notebookSummary.title}
          pageCount={pages.length}
          sidebarOpen={sidebarOpen}
          onToggleSidebar={handleToggleSidebar}
          activeTool={activeTool}
          onToolChange={setActiveTool}
          zoom={zoom}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          onResetZoom={handleResetZoom}
          onAddPage={handleAddPage}
          isAddingPage={isAddingPage}
          onShare={() => setShareOpen(true)}
          onRename={() => setRenameOpen(true)}
          onDelete={() => setDeleteNotebookOpen(true)}
        />

        <div className="relative flex min-h-0 flex-1">
          <PageSidebar
            open={sidebarOpen}
            pages={pages}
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

          <div className="relative flex min-h-0 min-w-0 flex-1">
            <NotebookCanvas
              pages={pages}
              zoom={zoom}
              scrollRequest={scrollRequest}
              onActivePageChange={setActivePageId}
            />

            <DrawingToolbar />
          </div>
        </div>
      </div>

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
