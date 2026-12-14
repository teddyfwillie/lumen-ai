"use client";

import { useRef, useState, type FormEvent } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  CheckmarkCircle02Icon,
  Copy01Icon,
  LinkIcon,
  Loading03Icon,
  PencilEditIcon,
  ShareIcon,
  TrashIcon,
  TriangleAlertIcon,
} from "@hugeicons/core-free-icons";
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
import type { NotebookSummary } from "@/lib/notebooks";
import { cn } from "@/lib/utils";

export function ShareNotebookDialog({
  open,
  notebookId,
  title,
  onOpenChange,
}: {
  open: boolean;
  notebookId: string;
  title: string;
  onOpenChange: (open: boolean) => void;
}) {
  const [copied, setCopied] = useState(false);
  const url = `${window.location.origin}/notebooks/${notebookId}`;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Link copied", {
        description: "Anyone with access can open this notebook.",
      });
    } catch {
      toast.error("Couldn't copy the link", {
        description: "Select the address and copy it manually.",
      });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600 ring-1 ring-violet-500/15 dark:text-violet-300">
              <HugeiconsIcon icon={ShareIcon} size={18} strokeWidth={1.7} />
            </span>
            <div className="space-y-1">
              <DialogTitle>Share notebook</DialogTitle>
              <DialogDescription>
                Copy a direct link to &ldquo;{title}&rdquo;. Collaborator
                invites are coming soon.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-2">
          <Label htmlFor="notebook-share-link">Notebook link</Label>
          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <HugeiconsIcon
                icon={LinkIcon}
                size={15}
                strokeWidth={1.7}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                id="notebook-share-link"
                readOnly
                value={url}
                onFocus={(event) => event.currentTarget.select()}
                className="pl-9"
              />
            </div>
            <Button
              type="button"
              onClick={copyLink}
              className="shrink-0 gap-1.5"
              disabled={!url}
            >
              <HugeiconsIcon
                icon={copied ? CheckmarkCircle02Icon : Copy01Icon}
                size={15}
                strokeWidth={1.8}
              />
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Sharing respects your account permissions. Only you can open this
            link today.
          </p>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function DeletePageDialog({
  open,
  pageNumber,
  templateLabel,
  onOpenChange,
  onDelete,
}: {
  open: boolean;
  pageNumber: number;
  templateLabel: string;
  onOpenChange: (open: boolean) => void;
  onDelete: () => Promise<boolean>;
}) {
  const [isPending, setIsPending] = useState(false);

  async function handleDelete() {
    if (isPending) {
      return;
    }

    setIsPending(true);
    const deleted = await onDelete();
    setIsPending(false);

    if (deleted) {
      onOpenChange(false);
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!isPending) {
          onOpenChange(nextOpen);
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia className="bg-destructive/10 text-destructive ring-1 ring-destructive/15">
            <HugeiconsIcon icon={TrashIcon} size={26} strokeWidth={1.6} />
          </AlertDialogMedia>
          <AlertDialogTitle>Delete page {pageNumber}?</AlertDialogTitle>
          <AlertDialogDescription>
            This removes the {templateLabel.toLowerCase()} page and its layout
            from the notebook. This can&apos;t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Keep page</AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            onClick={handleDelete}
            disabled={isPending}
            className="gap-1.5"
          >
            <HugeiconsIcon
              icon={isPending ? Loading03Icon : TrashIcon}
              size={15}
              strokeWidth={1.8}
              className={isPending ? "animate-spin" : undefined}
            />
            {isPending ? "Deleting…" : "Delete page"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function RenameNotebookWorkspaceDialog({
  open,
  notebook,
  onOpenChange,
  onRenamed,
}: {
  open: boolean;
  notebook: NotebookSummary;
  onOpenChange: (open: boolean) => void;
  onRenamed: (notebook: NotebookSummary) => void;
}) {
  const [title, setTitle] = useState(notebook.title);
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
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
    setIsPending(true);

    const result = await renameNotebookAction(formData);
    setIsPending(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }

    toast.success("Notebook renamed", {
      description: `Now called “${result.notebook.title}”.`,
    });
    onRenamed(result.notebook);
    onOpenChange(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!isPending) {
          onOpenChange(nextOpen);
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600 ring-1 ring-violet-500/15 dark:text-violet-300">
              <HugeiconsIcon
                icon={PencilEditIcon}
                size={18}
                strokeWidth={1.7}
              />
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
            <Label htmlFor="workspace-notebook-title">Notebook name</Label>
            <Input
              ref={titleRef}
              id="workspace-notebook-title"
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
              {error ?? "This only changes the title, not the notebook's pages."}
            </p>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isPending} className="gap-1.5">
              <HugeiconsIcon
                icon={isPending ? Loading03Icon : CheckmarkCircle02Icon}
                size={15}
                strokeWidth={1.9}
                className={isPending ? "animate-spin" : undefined}
              />
              {isPending ? "Saving…" : "Save name"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteNotebookWorkspaceDialog({
  open,
  notebook,
  onOpenChange,
  onDeleted,
}: {
  open: boolean;
  notebook: NotebookSummary;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => void;
}) {
  const [isPending, setIsPending] = useState(false);

  async function handleDelete() {
    if (isPending) {
      return;
    }

    setIsPending(true);
    const result = await deleteNotebookAction(notebook.id);
    setIsPending(false);

    if (!result.ok) {
      toast.error(result.error);
      return;
    }

    toast.success("Notebook deleted", {
      description: `“${notebook.title}” was removed from your shelf.`,
    });
    onDeleted();
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!isPending) {
          onOpenChange(nextOpen);
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia className="bg-destructive/10 text-destructive ring-1 ring-destructive/15">
            <HugeiconsIcon icon={TriangleAlertIcon} size={26} strokeWidth={1.6} />
          </AlertDialogMedia>
          <AlertDialogTitle>Delete this notebook?</AlertDialogTitle>
          <AlertDialogDescription>
            &ldquo;{notebook.title}&rdquo;, its pages, and its cover image will
            be permanently deleted. This can&apos;t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            onClick={handleDelete}
            disabled={isPending}
            className="gap-1.5"
          >
            <HugeiconsIcon
              icon={isPending ? Loading03Icon : TrashIcon}
              size={15}
              strokeWidth={1.8}
              className={isPending ? "animate-spin" : undefined}
            />
            {isPending ? "Deleting…" : "Delete notebook"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
