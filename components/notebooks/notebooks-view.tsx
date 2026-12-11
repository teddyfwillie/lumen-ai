"use client";

import { useMemo, useState } from "react";
import { SearchX, Sparkles } from "lucide-react";

import { CreateNotebookDialog } from "@/components/notebooks/create-notebook-dialog";
import {
  DeleteNotebookDialog,
  RenameNotebookDialog,
} from "@/components/notebooks/notebook-dialogs";
import {
  CreateNotebookCard,
  NotebookCard,
} from "@/components/notebooks/notebook-card";
import { NotebookShelfEmpty } from "@/components/notebooks/notebook-shelf-empty";
import { NotebooksHeader } from "@/components/notebooks/notebooks-header";
import type { UserMenuUser } from "@/components/notebooks/user-menu";
import { Button } from "@/components/ui/button";
import type { NotebookSummary } from "@/lib/notebooks";

type NotebooksViewProps = {
  user: UserMenuUser;
  /**
   * Rows from the notebook data layer. A new account has none, which renders
   * the first-notebook empty state instead of sample content.
   */
  notebooks?: NotebookSummary[];
};

export function NotebooksView({ user, notebooks = [] }: NotebooksViewProps) {
  const [query, setQuery] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  // Newly created, renamed, and deleted notebooks are reflected immediately;
  // the server prop remains the source of truth after each refresh.
  const [createdNotebooks, setCreatedNotebooks] = useState<
    NotebookSummary[]
  >([]);
  const [renamedNotebooks, setRenamedNotebooks] = useState<
    Record<string, NotebookSummary>
  >({});
  const [deletedNotebookIds, setDeletedNotebookIds] = useState<Set<string>>(
    new Set(),
  );
  const [renameTarget, setRenameTarget] = useState<NotebookSummary | null>(
    null,
  );
  const [isRenameOpen, setIsRenameOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<NotebookSummary | null>(
    null,
  );
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const firstName = user.name.trim().split(/\s+/)[0] || "there";

  const shelf = useMemo(() => {
    const persisted = notebooks
      .filter((notebook) => !deletedNotebookIds.has(notebook.id))
      .map((notebook) => renamedNotebooks[notebook.id] ?? notebook);
    const persistedIds = new Set(persisted.map((notebook) => notebook.id));
    const optimistic = createdNotebooks
      .filter(
        (notebook) =>
          !deletedNotebookIds.has(notebook.id) &&
          !persistedIds.has(notebook.id),
      )
      .map((notebook) => renamedNotebooks[notebook.id] ?? notebook);

    return [...optimistic, ...persisted];
  }, [createdNotebooks, deletedNotebookIds, notebooks, renamedNotebooks]);

  const visibleNotebooks = useMemo(() => {
    const needle = query.trim().toLowerCase();

    if (!needle) {
      return shelf;
    }

    return shelf.filter(
      (notebook) =>
        notebook.title.toLowerCase().includes(needle) ||
        notebook.category.toLowerCase().includes(needle),
    );
  }, [shelf, query]);

  function handleCreateNotebook() {
    setIsCreateOpen(true);
  }

  function handleNotebookCreated(notebook: NotebookSummary) {
    setCreatedNotebooks((current) => [
      notebook,
      ...current.filter((item) => item.id !== notebook.id),
    ]);
  }

  function requestRename(notebook: NotebookSummary) {
    setRenameTarget(notebook);
    setIsRenameOpen(true);
  }

  function requestDelete(notebook: NotebookSummary) {
    setDeleteTarget(notebook);
    setIsDeleteOpen(true);
  }

  function handleNotebookRenamed(notebook: NotebookSummary) {
    setRenamedNotebooks((current) => ({
      ...current,
      [notebook.id]: notebook,
    }));
  }

  function handleNotebookDeleted(id: string) {
    setDeletedNotebookIds((current) => {
      const next = new Set(current);
      next.add(id);
      return next;
    });
    setCreatedNotebooks((current) =>
      current.filter((notebook) => notebook.id !== id),
    );
  }

  return (
    <div className="relative min-h-svh bg-muted/30">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(60%_100%_at_50%_0%,rgba(124,58,237,0.08),transparent_70%)]" />

      <NotebooksHeader
        user={user}
        query={query}
        onQueryChange={setQuery}
        onCreateNotebook={handleCreateNotebook}
      />

      <main className="relative mx-auto w-full max-w-6xl px-4 pt-8 pb-16 sm:px-6 sm:pt-10 lg:px-8">
        <section className="flex flex-col gap-2">
          <p className="flex items-center gap-1.5 text-xs font-medium tracking-[0.14em] text-muted-foreground uppercase">
            <Sparkles className="size-3.5 text-violet-500" />
            Your shelf
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            Welcome back, {firstName}.
          </h1>
          <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
            Pick up a thread or start something new. Your notes, sources, and
            conversations stay together in one calm place.
          </p>
        </section>

        <section className="mt-10 sm:mt-12" aria-labelledby="notebooks-heading">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2
                  id="notebooks-heading"
                  className="text-lg font-semibold tracking-tight"
                >
                  Notebooks
                </h2>
                <span className="rounded-full border bg-background px-2 py-0.5 text-xs text-muted-foreground">
                  {shelf.length}
                </span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                Everything you&apos;re working on, in one place.
              </p>
            </div>

            {query && shelf.length > 0 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setQuery("")}
                className="text-muted-foreground"
              >
                Clear search
              </Button>
            ) : null}
          </div>

          {shelf.length === 0 ? (
            <NotebookShelfEmpty onCreate={handleCreateNotebook} />
          ) : (
            <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-7 sm:gap-x-5 sm:gap-y-8 md:grid-cols-3 xl:grid-cols-4">
              <CreateNotebookCard onCreate={handleCreateNotebook} />

              {visibleNotebooks.map((notebook) => (
                <NotebookCard
                  key={notebook.id}
                  notebook={notebook}
                  onRename={requestRename}
                  onDelete={requestDelete}
                />
              ))}

              {visibleNotebooks.length === 0 ? (
                <div className="col-span-full flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed bg-background/60 px-6 py-12 text-center">
                  <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
                    <SearchX className="size-5" />
                  </span>
                  <div className="space-y-1">
                    <p className="text-sm font-medium">
                      No notebooks match &ldquo;{query.trim()}&rdquo;
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Try a different title, or clear the search to see your
                      whole shelf.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setQuery("")}
                  >
                    Clear search
                  </Button>
                </div>
              ) : null}
            </div>
          )}
        </section>
      </main>

      <CreateNotebookDialog
        open={isCreateOpen}
        onOpenChange={setIsCreateOpen}
        onCreated={handleNotebookCreated}
      />

      {renameTarget ? (
        <RenameNotebookDialog
          key={renameTarget.id}
          open={isRenameOpen}
          notebook={renamedNotebooks[renameTarget.id] ?? renameTarget}
          onOpenChange={setIsRenameOpen}
          onRenamed={handleNotebookRenamed}
          onClosed={() => setRenameTarget(null)}
        />
      ) : null}

      {deleteTarget ? (
        <DeleteNotebookDialog
          key={deleteTarget.id}
          open={isDeleteOpen}
          notebook={renamedNotebooks[deleteTarget.id] ?? deleteTarget}
          onOpenChange={setIsDeleteOpen}
          onDeleted={handleNotebookDeleted}
          onClosed={() => setDeleteTarget(null)}
        />
      ) : null}
    </div>
  );
}
