"use client";

import { useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  CheckmarkCircle02Icon,
  LayoutTemplateIcon,
  Loading03Icon,
} from "@hugeicons/core-free-icons";

import { TemplatePreview } from "@/components/notebooks/template-preview";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  getPageTemplate,
  PAGE_TEMPLATES,
  TEMPLATE_CATEGORIES,
  type NotebookPageSummary,
  type TemplateCategory,
} from "@/lib/notebooks";
import { cn } from "@/lib/utils";

type ChangePageTemplateDialogProps = {
  open: boolean;
  page: NotebookPageSummary;
  onOpenChange: (open: boolean) => void;
  onApply: (templateId: string) => Promise<boolean>;
};

export function ChangePageTemplateDialog({
  open,
  page,
  onOpenChange,
  onApply,
}: ChangePageTemplateDialogProps) {
  const current = getPageTemplate(page.template);
  const [selected, setSelected] = useState(page.template);
  const [category, setCategory] = useState<TemplateCategory>(current.category);
  const [isPending, setIsPending] = useState(false);
  const selectedTemplate = getPageTemplate(selected);
  const unchanged = selected === page.template;

  async function handleApply() {
    if (isPending || unchanged) {
      return;
    }

    setIsPending(true);
    const applied = await onApply(selected);
    setIsPending(false);

    if (applied) {
      onOpenChange(false);
    }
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
      <DialogContent className="flex h-[min(88svh,44rem)] max-h-[88svh] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        <DialogHeader className="relative border-b bg-muted/20 px-5 py-4 pr-14 sm:px-6">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600 ring-1 ring-violet-500/15 dark:text-violet-300">
              <HugeiconsIcon
                icon={LayoutTemplateIcon}
                size={18}
                strokeWidth={1.7}
              />
            </span>
            <div className="space-y-1">
              <DialogTitle className="text-base">
                Change page template
              </DialogTitle>
              <DialogDescription>
                The page structure changes instantly. Anything already written
                on this page stays put.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-3 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              Page currently uses{" "}
              <span className="font-medium text-foreground">{current.label}</span>.
            </p>
            <span className="rounded-full border border-violet-200 bg-violet-50 px-2.5 py-0.5 text-[11px] font-medium text-violet-700 dark:border-violet-400/20 dark:bg-violet-400/10 dark:text-violet-300">
              {selectedTemplate.label}
            </span>
          </div>

          <Tabs
            value={category}
            onValueChange={(value) => setCategory(value as TemplateCategory)}
            className="flex min-h-0 flex-1 flex-col gap-3"
          >
            <TabsList
              aria-label="Template categories"
              className="h-8 w-full shrink-0 justify-start gap-0.5 overflow-x-auto p-0.5"
            >
              {TEMPLATE_CATEGORIES.map((item) => (
                <TabsTrigger
                  key={item}
                  value={item}
                  className="h-7 flex-none rounded-md px-2.5 text-xs"
                >
                  {item}
                </TabsTrigger>
              ))}
            </TabsList>

            {TEMPLATE_CATEGORIES.map((item) => (
              <TabsContent key={item} value={item} className="min-h-0 flex-1">
                <ScrollArea className="h-full">
                  <div className="grid grid-cols-2 gap-x-3 gap-y-4 p-1 sm:grid-cols-3 lg:grid-cols-4">
                    {PAGE_TEMPLATES.filter(
                      (template) => template.category === item,
                    ).map((template) => {
                      const isSelected = template.id === selected;

                      return (
                        <button
                          key={template.id}
                          type="button"
                          onClick={() => setSelected(template.id)}
                          aria-pressed={isSelected}
                          className="group flex flex-col gap-2 text-left outline-none"
                        >
                          <span
                            className={cn(
                              "relative block aspect-[4/5] w-full overflow-hidden rounded-lg border bg-white shadow-sm transition-all duration-200",
                              "group-hover:-translate-y-0.5 group-hover:shadow-md",
                              "group-focus-visible:border-ring group-focus-visible:ring-3 group-focus-visible:ring-ring/50",
                              isSelected
                                ? "border-violet-500 ring-2 ring-violet-500 ring-offset-2 ring-offset-popover"
                                : "border-border/70",
                            )}
                          >
                            <TemplatePreview templateId={template.id} />
                            {isSelected ? (
                              <span className="absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-full bg-violet-600 text-white shadow-sm">
                                <HugeiconsIcon
                                  icon={CheckmarkCircle02Icon}
                                  size={13}
                                  strokeWidth={2.2}
                                />
                              </span>
                            ) : null}
                          </span>
                          <span className="min-w-0 space-y-0.5">
                            <span
                              className={cn(
                                "block truncate text-xs font-medium",
                                isSelected &&
                                  "text-violet-700 dark:text-violet-300",
                              )}
                            >
                              {template.label}
                            </span>
                            <span className="line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                              {template.description}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </ScrollArea>
              </TabsContent>
            ))}
          </Tabs>
        </div>

        <DialogFooter className="shrink-0 gap-2 border-t bg-background/80 px-5 py-3.5 sm:px-6">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleApply}
            disabled={isPending || unchanged}
            className="gap-1.5"
          >
            {isPending ? (
              <HugeiconsIcon
                icon={Loading03Icon}
                size={15}
                strokeWidth={1.9}
                className="animate-spin"
              />
            ) : null}
            {isPending
              ? "Applying…"
              : unchanged
                ? "Current template"
                : "Use this template"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
