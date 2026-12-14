"use client";

import { useState, type FormEvent } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  CheckListIcon,
  CodeIcon,
  FileAttachmentIcon,
  FunctionIcon,
  GridTableIcon,
  Image01Icon,
  LeftToRightListBulletIcon,
  LeftToRightListNumberIcon,
  Link01Icon,
  PlusSignIcon,
} from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@hugeicons/react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { normalizeLinkInput } from "@/lib/notebook-elements";
import { cn } from "@/lib/utils";

export type InsertKind =
  | "table"
  | "link"
  | "code"
  | "equation"
  | "list-bullet"
  | "list-ordered"
  | "list-checklist"
  | "image"
  | "file";

type InsertMenuProps = {
  onInsert: (kind: InsertKind) => void;
  onInsertLink: (url: string) => void;
  onUploadImage: () => void;
  onUploadFile: () => void;
  disabled?: boolean;
  className?: string;
  side?: "top" | "left" | "right";
};

const MENU_ITEMS: {
  id: InsertKind;
  label: string;
  hint: string;
  icon: IconSvgElement;
}[] = [
  { id: "table", label: "Table", hint: "3 × 3 grid", icon: GridTableIcon },
  { id: "link", label: "Link", hint: "Video or page preview", icon: Link01Icon },
  { id: "code", label: "Code block", hint: "Monospace snippet", icon: CodeIcon },
  { id: "equation", label: "Equation", hint: "KaTeX math", icon: FunctionIcon },
  {
    id: "list-bullet",
    label: "Bulleted list",
    hint: "Simple list",
    icon: LeftToRightListBulletIcon,
  },
  {
    id: "list-ordered",
    label: "Numbered list",
    hint: "Ordered steps",
    icon: LeftToRightListNumberIcon,
  },
  {
    id: "list-checklist",
    label: "Checklist",
    hint: "Track done / todo",
    icon: CheckListIcon,
  },
];

export function InsertMenu({
  onInsert,
  onInsertLink,
  onUploadImage,
  onUploadFile,
  disabled,
  className,
  side = "top",
}: InsertMenuProps) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleLinkSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = normalizeLinkInput(url);

    if (!normalized) {
      setError("Enter a valid http(s) link.");
      return;
    }

    onInsertLink(normalized);
    setLinkOpen(false);
    setUrl("");
    setError(null);
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <button
              type="button"
              aria-label="Insert content"
              disabled={disabled}
              className={cn(
                "flex size-8 items-center justify-center rounded-full bg-violet-600 text-white shadow-sm transition-colors outline-none hover:bg-violet-500 focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50",
                className,
              )}
            />
          }
        >
          <HugeiconsIcon icon={PlusSignIcon} size={16} strokeWidth={2} />
        </DropdownMenuTrigger>

        <DropdownMenuContent align="center" side={side} sideOffset={10} className="w-56">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Insert</DropdownMenuLabel>

            {MENU_ITEMS.map((item) => (
              <DropdownMenuItem
                key={item.id}
                onClick={() => {
                  if (item.id === "link") {
                    setLinkOpen(true);
                    return;
                  }

                  onInsert(item.id);
                }}
              >
                <span className="flex size-7 items-center justify-center rounded-md bg-muted/70 text-muted-foreground">
                  <HugeiconsIcon icon={item.icon} size={14} strokeWidth={1.7} />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="text-[13px] leading-tight">{item.label}</span>
                  <span className="text-[10px] leading-tight text-muted-foreground">
                    {item.hint}
                  </span>
                </span>
              </DropdownMenuItem>
            ))}

            <DropdownMenuSeparator />

            <DropdownMenuItem
              onClick={onUploadImage}
            >
              <span className="flex size-7 items-center justify-center rounded-md bg-muted/70 text-muted-foreground">
                <HugeiconsIcon icon={Image01Icon} size={14} strokeWidth={1.7} />
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="text-[13px] leading-tight">Image</span>
                <span className="text-[10px] leading-tight text-muted-foreground">
                  Upload to the page
                </span>
              </span>
            </DropdownMenuItem>

            <DropdownMenuItem onClick={onUploadFile}>
              <span className="flex size-7 items-center justify-center rounded-md bg-muted/70 text-muted-foreground">
                <HugeiconsIcon
                  icon={FileAttachmentIcon}
                  size={14}
                  strokeWidth={1.7}
                />
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="text-[13px] leading-tight">File</span>
                <span className="text-[10px] leading-tight text-muted-foreground">
                  Download card
                </span>
              </span>
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={linkOpen} onOpenChange={setLinkOpen}>
        <DialogContent>
          <form onSubmit={handleLinkSubmit} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>Add a link</DialogTitle>
              <DialogDescription>
                Paste a page, image, or video URL. YouTube, Vimeo, and image
                links get a visual preview.
              </DialogDescription>
            </DialogHeader>

            <div className="flex flex-col gap-1.5">
              <Input
                autoFocus
                type="url"
                inputMode="url"
                value={url}
                onChange={(event) => {
                  setUrl(event.target.value);
                  setError(null);
                }}
                placeholder="https://youtube.com/watch?v=…"
                aria-invalid={error ? true : undefined}
              />
              {error ? (
                <p className="text-[11px] text-destructive">{error}</p>
              ) : null}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setLinkOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit">Add link</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
