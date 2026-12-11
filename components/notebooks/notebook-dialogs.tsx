"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { Pencil, Trash2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";

import {
  deleteNotebookAction,
  renameNotebookAction,
} from "@/app/notebooks/actions";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import type { NotebookSummary } from "@/lib/notebooks";
import { cn } from "@/lib/utils";

type RenameNotebookDialogProps = {
  open: boolean;
  notebook: NotebookSummary;
  onOpenChange: (open: boolean) => void;
  onRenamed: (notebook: NotebookSummary) => void;
  onClosed: () => void;
};

export function RenameNotebookDialog({
  open,
  notebook,
  onOpenChange,
  onRenamed,
  onClosed,
}: RenameNotebookDialogProps) {
  const [title, setTitle] = useState(notebook.title);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const titleRef = useRef<HTMLInputElement>(null);

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen && isPending) {
      return;
    }

    onOpenChange(nextOpen);
  }

  function handleOpenChangeComplete(nextOpen: boolean) {
    if (nextOpen) {
      return;
    }

    setTitle(notebook.title);
    setError(null);
    onClosed();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isPending) {
      return;
    }

    const trimmedTitle = title.trim();

    if (!trimmedTitle) {
      setError("Give your notebook a name.");
      titleRef.current?.focus();
      return;
    }

    const formData = new FormData();
    formData.set("id", notebook.id);
    formData.set("title", trimmedTitle);
    setError(null);

    startTransition(async () => {
      const result = await renameNotebookAction(formData);

      if (!result.ok) {
        setError(result.error);
        return;
      }

      toast.success("Notebook renamed", {
        description: `Now called “${result.notebook.title}”.`,
      });
      onRenamed(result.notebook);
      onOpenChange(false);
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      onOpenChangeComplete={handleOpenChangeComplete}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600 ring-1 ring-violet-500/15 dark:text-violet-300">
              <Pencil className="size-4" />
            </span>
            <div className="space-y-1">
              <DialogTitle>Rename notebook</DialogTitle>
              <DialogDescription>
                Give this notebook a name you&apos;ll recognize on your shelf.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="rename-notebook-title">Notebook name</Label>
            <Input
              ref={titleRef}
              id="rename-notebook-title"
              name="title"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                setError(null);
              }}
              placeholder="Notebook name"
              maxLength={80}
              autoComplete="off"
              autoFocus
            />
            <p
              role={error ? "alert" : undefined}
              className={cn(
                "text-xs",
                error ? "text-destructive" : "text-muted-foreground",
              )}
            >
              {error ?? "This only changes the title, not the notebook's contents."}
            </p>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isPending} className="gap-1.5">
              {isPending ? <Spinner className="size-3.5" /> : null}
              {isPending ? "Saving…" : "Save name"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type DeleteNotebookDialogProps = {
  open: boolean;
  notebook: NotebookSummary;
  onOpenChange: (open: boolean) => void;
  onDeleted: (id: string) => void;
  onClosed: () => void;
};

export function DeleteNotebookDialog({
  open,
  notebook,
  onOpenChange,
  onDeleted,
  onClosed,
}: DeleteNotebookDialogProps) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen && isPending) {
      return;
    }

    setError(null);
    onOpenChange(nextOpen);
  }

  function handleOpenChangeComplete(nextOpen: boolean) {
    if (!nextOpen) {
      onClosed();
    }
  }

  function handleDelete() {
    if (isPending) {
      return;
    }

    setError(null);

    startTransition(async () => {
      const result = await deleteNotebookAction(notebook.id);

      if (!result.ok) {
        setError(result.error);
        return;
      }

      toast.success("Notebook deleted", {
        description: `“${notebook.title}” was removed from your shelf.`,
      });
      onDeleted(result.id);
      onOpenChange(false);
    });
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={handleOpenChange}
      onOpenChangeComplete={handleOpenChangeComplete}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia className="bg-destructive/10 text-destructive ring-1 ring-destructive/15">
            <TriangleAlert />
          </AlertDialogMedia>
          <AlertDialogTitle>Delete this notebook?</AlertDialogTitle>
          <AlertDialogDescription>
            &ldquo;{notebook.title}&rdquo; and its cover image will be
            permanently deleted. This can&apos;t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>

        {error ? (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        ) : null}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            onClick={handleDelete}
            disabled={isPending}
            className="gap-1.5"
          >
            {isPending ? (
              <Spinner className="size-3.5" />
            ) : (
              <Trash2 className="size-3.5" />
            )}
            {isPending ? "Deleting…" : "Delete notebook"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
