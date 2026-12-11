"use client";

import Link from "next/link";
import { EllipsisVertical, Pencil, Plus, Trash2 } from "lucide-react";

import { NotebookCoverArt } from "@/components/notebooks/notebook-cover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { NotebookSummary } from "@/lib/notebooks";

export function NotebookCard({
  notebook,
  onRename,
  onDelete,
}: {
  notebook: NotebookSummary;
  onRename: (notebook: NotebookSummary) => void;
  onDelete: (notebook: NotebookSummary) => void;
}) {
  return (
    <article className="group flex flex-col">
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-muted shadow-sm ring-1 ring-foreground/10 transition-all duration-300 group-hover:-translate-y-1 group-hover:shadow-lg group-hover:ring-foreground/15">
        <Link
          href={`/notebooks/${notebook.id}`}
          aria-label={`Open ${notebook.title}`}
          className="absolute inset-0 z-0 block outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/80"
        >
          <NotebookCoverArt
            cover={notebook.cover}
            imageUrl={notebook.coverImageUrl}
          />

          <div className="relative flex h-full flex-col justify-between p-4">
            <span className="w-fit rounded-full bg-black/20 px-2 py-0.5 text-[10px] font-medium tracking-[0.14em] text-white/95 uppercase backdrop-blur-sm">
              {notebook.category}
            </span>
            <span className="text-[10px] font-medium tracking-[0.18em] text-white/55 uppercase">
              Lumen AI
            </span>
          </div>
        </Link>

        <DropdownMenu>
          <DropdownMenuTrigger
            type="button"
            aria-label={`Actions for ${notebook.title}`}
            className="absolute top-2.5 right-2.5 z-10 flex size-7 items-center justify-center rounded-full bg-black/25 text-white ring-1 ring-white/20 backdrop-blur-sm transition outline-none hover:bg-black/45 focus-visible:ring-2 focus-visible:ring-white/80"
          >
            <EllipsisVertical className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={6} className="w-40">
            <DropdownMenuItem onClick={() => onRename(notebook)}>
              <Pencil />
              Rename
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onClick={() => onDelete(notebook)}
            >
              <Trash2 />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="mt-3 space-y-1 px-0.5">
        <h3 className="truncate text-sm font-medium tracking-tight">
          <Link
            href={`/notebooks/${notebook.id}`}
            className="outline-none hover:text-violet-700 focus-visible:underline dark:hover:text-violet-300"
          >
            {notebook.title}
          </Link>
        </h3>
        <p className="truncate text-xs text-muted-foreground">
          {notebook.sourceCount === 0
            ? "New notebook"
            : `${notebook.sourceCount} sources`}
          <span className="hidden sm:inline"> · {notebook.updatedLabel}</span>
        </p>
      </div>
    </article>
  );
}

export function CreateNotebookCard({ onCreate }: { onCreate: () => void }) {
  return (
    <button
      type="button"
      onClick={onCreate}
      className="group flex flex-col text-left outline-none"
    >
      <span className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-border bg-muted/30 transition-all duration-300 group-hover:-translate-y-1 group-hover:border-violet-400/60 group-hover:bg-violet-500/[0.04] group-hover:shadow-md group-focus-visible:border-ring group-focus-visible:ring-3 group-focus-visible:ring-ring/50">
        <span className="absolute inset-0 bg-[radial-gradient(circle_at_50%_20%,rgba(124,58,237,0.08),transparent_65%)] opacity-0 transition-opacity group-hover:opacity-100" />
        <span className="relative flex size-12 items-center justify-center rounded-full border bg-background text-muted-foreground shadow-sm transition-all duration-300 group-hover:scale-105 group-hover:border-violet-500/20 group-hover:text-violet-600">
          <Plus className="size-5" />
        </span>
      </span>
      <span className="mt-3 space-y-1 px-0.5">
        <span className="block text-sm font-medium tracking-tight">
          Create notebook
        </span>
        <span className="block text-xs text-muted-foreground">
          Start blank or add your sources
        </span>
      </span>
    </button>
  );
}
