"use client";

import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import { Check, ImagePlus, NotebookPen, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { NotebookCoverArt } from "@/components/notebooks/notebook-cover";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Spinner } from "@/components/ui/spinner";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { createNotebookAction } from "@/app/notebooks/actions";
import {
  COVER_PRESETS,
  DEFAULT_COVER,
  DEFAULT_TEMPLATE,
  getPageTemplate,
  isCoverImageType,
  MAX_COVER_BYTES,
  MAX_COVER_MB,
  PAGE_TEMPLATES,
  TEMPLATE_CATEGORIES,
  type CoverPreset,
  type NotebookCover,
  type NotebookSummary,
  type TemplateCategory,
} from "@/lib/notebooks";
import { cn } from "@/lib/utils";

type CustomCover = {
  file: File;
  url: string;
};

type CreateNotebookDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (notebook: NotebookSummary) => void;
};

export function CreateNotebookDialog({
  open,
  onOpenChange,
  onCreated,
}: CreateNotebookDialogProps) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [cover, setCover] = useState<NotebookCover>(DEFAULT_COVER);
  const [useCustomCover, setUseCustomCover] = useState(false);
  const [customCover, setCustomCover] = useState<CustomCover | null>(null);
  const [templateId, setTemplateId] = useState(DEFAULT_TEMPLATE.id);
  const [category, setCategory] = useState<TemplateCategory>(
    DEFAULT_TEMPLATE.category,
  );
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const titleRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef<string | null>(null);

  const selectedTemplate = getPageTemplate(templateId);

  // Release the object URL when the dialog unmounts.
  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  function resetForm() {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }

    setTitle("");
    setCover(DEFAULT_COVER);
    setUseCustomCover(false);
    setCustomCover(null);
    setTemplateId(DEFAULT_TEMPLATE.id);
    setCategory(DEFAULT_TEMPLATE.category);
    setError(null);
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen && isPending) {
      return;
    }

    onOpenChange(nextOpen);
  }

  function selectPreset(preset: CoverPreset) {
    setCover(preset.id);
    setUseCustomCover(false);
    setError(null);
  }

  function openFilePicker() {
    fileInputRef.current?.click();
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) {
      return;
    }

    if (!isCoverImageType(file.type)) {
      setError("Covers must be a JPG, PNG, WebP, AVIF, or GIF image.");
      return;
    }

    if (file.size > MAX_COVER_BYTES) {
      setError(`Cover images must be smaller than ${MAX_COVER_MB} MB.`);
      return;
    }

    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }

    const url = URL.createObjectURL(file);
    previewUrlRef.current = url;
    setCustomCover({ file, url });
    setUseCustomCover(true);
    setError(null);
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
    formData.set("title", trimmedTitle);
    formData.set("templateId", templateId);

    if (useCustomCover && customCover) {
      formData.set("coverMode", "upload");
      formData.set("coverFile", customCover.file);
    } else {
      formData.set("coverMode", "preset");
      formData.set("coverPreset", cover);
    }

    setError(null);

    startTransition(async () => {
      const result = await createNotebookAction(formData);

      if (!result.ok) {
        setError(result.error);
        return;
      }

      toast.success("Notebook created", {
        description: `Opening “${result.notebook.title}”.`,
      });
      onCreated(result.notebook);
      onOpenChange(false);
      router.push(`/notebooks/${result.notebook.id}`);
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      onOpenChangeComplete={(nextOpen) => {
        if (!nextOpen) {
          resetForm();
        }
      }}
    >
      <DialogContent className="flex h-[92svh] max-h-[92svh] flex-col gap-0 overflow-hidden p-0 sm:h-[min(90svh,46rem)] sm:max-w-[68rem]">
        <DialogHeader className="relative border-b bg-muted/20 px-5 py-4 pr-14 sm:px-6">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 via-indigo-500 to-sky-500 text-white shadow-sm ring-1 ring-black/5">
              <NotebookPen className="size-4" strokeWidth={1.75} />
            </span>
            <div className="space-y-1">
              <DialogTitle className="text-base">Create a new notebook</DialogTitle>
              <DialogDescription>
                Name it, choose a cover, and pick the page you&apos;ll start
                from.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:grid-cols-[19rem_minmax(0,1fr)] lg:grid-rows-1">
            <section
              aria-labelledby="notebook-details-heading"
              className="flex min-h-0 flex-col gap-4 border-b bg-muted/10 p-4 sm:p-5 lg:border-r lg:border-b-0"
            >
              <h2 id="notebook-details-heading" className="sr-only">
                Notebook details
              </h2>

              <div className="shrink-0 space-y-2">
                <Label htmlFor="notebook-title">Notebook name</Label>
                <Input
                  ref={titleRef}
                  id="notebook-title"
                  name="title"
                  value={title}
                  onChange={(event) => {
                    setTitle(event.target.value);
                    setError(null);
                  }}
                  placeholder="e.g. Product research"
                  maxLength={80}
                  autoComplete="off"
                  autoFocus
                />
                <p className="text-xs text-muted-foreground">
                  You can rename it anytime.
                </p>
              </div>

              <div className="flex min-h-0 flex-1 flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-medium">Cover</h3>
                  <span className="text-[11px] text-muted-foreground">
                    {useCustomCover && customCover
                      ? "Custom image"
                      : COVER_PRESETS.find((preset) => preset.id === cover)
                          ?.label}
                  </span>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
                  className="sr-only"
                  onChange={handleFileChange}
                />

                <ScrollArea className="min-h-0 flex-1">
                  <div className="grid grid-cols-3 gap-2.5 p-1">
                    {COVER_PRESETS.map((preset) => (
                      <CoverOption
                        key={preset.id}
                        preset={preset}
                        selected={!useCustomCover && cover === preset.id}
                        onSelect={() => selectPreset(preset)}
                      />
                    ))}

                    <div className="flex flex-col gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (customCover) {
                            setUseCustomCover(true);
                          } else {
                            openFilePicker();
                          }
                        }}
                        aria-label="Use a custom cover image"
                        aria-pressed={useCustomCover && Boolean(customCover)}
                        className={cn(
                          "group relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-lg border border-dashed border-border bg-background/70 text-muted-foreground transition-all outline-none",
                          "hover:-translate-y-0.5 hover:border-violet-400/70 hover:text-violet-600 hover:shadow-sm",
                          "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
                          useCustomCover && customCover
                            ? "border-solid ring-2 ring-violet-500 ring-offset-2 ring-offset-popover"
                            : null,
                        )}
                      >
                        {customCover ? (
                          <>
                            {/* Local preview only; the file is uploaded on submit. */}
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={customCover.url}
                              alt=""
                              className="absolute inset-0 h-full w-full object-cover"
                            />
                            {useCustomCover ? (
                              <span className="absolute top-1 right-1 flex size-4 items-center justify-center rounded-full bg-white text-violet-600 shadow">
                                <Check className="size-2.5" strokeWidth={3} />
                              </span>
                            ) : null}
                          </>
                        ) : (
                          <ImagePlus className="size-4" strokeWidth={1.75} />
                        )}
                      </button>
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-[10px] text-muted-foreground">
                          Custom
                        </span>
                        {customCover ? (
                          <button
                            type="button"
                            onClick={openFilePicker}
                            className="shrink-0 text-[10px] font-medium text-violet-600 underline-offset-2 hover:underline"
                          >
                            Change
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </ScrollArea>
              </div>
            </section>

            <section
              aria-labelledby="page-template-heading"
              className="flex min-h-0 flex-col gap-3 p-4 sm:p-5"
            >
              <div className="flex shrink-0 flex-wrap items-end justify-between gap-2">
                <div>
                  <h2
                    id="page-template-heading"
                    className="text-sm font-medium"
                  >
                    Page template
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Choose the page your notebook opens to.
                  </p>
                </div>
                <span className="rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700 dark:border-violet-400/20 dark:bg-violet-400/10 dark:text-violet-300">
                  {selectedTemplate.label}
                </span>
              </div>

              <Tabs
                value={category}
                onValueChange={(value) =>
                  setCategory(value as TemplateCategory)
                }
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
                      className="h-7 flex-none rounded-md px-2 text-xs"
                    >
                      {item}
                    </TabsTrigger>
                  ))}
                </TabsList>

                {TEMPLATE_CATEGORIES.map((item) => (
                  <TabsContent
                    key={item}
                    value={item}
                    className="min-h-0 flex-1"
                  >
                    <ScrollArea className="h-full">
                      <div className="grid grid-cols-2 gap-x-3 gap-y-4 p-1 sm:grid-cols-3 xl:grid-cols-4">
                        {PAGE_TEMPLATES.filter(
                          (template) => template.category === item,
                        ).map((template) => {
                          const selected = template.id === templateId;

                          return (
                            <button
                              key={template.id}
                              type="button"
                              onClick={() => {
                                setTemplateId(template.id);
                                setError(null);
                              }}
                              aria-pressed={selected}
                              className="group flex flex-col gap-2 text-left outline-none"
                            >
                              <span
                                className={cn(
                                  "relative block aspect-[4/5] w-full overflow-hidden rounded-lg border bg-white shadow-sm transition-all duration-200",
                                  "group-hover:-translate-y-0.5 group-hover:shadow-md",
                                  "group-focus-visible:border-ring group-focus-visible:ring-3 group-focus-visible:ring-ring/50",
                                  selected
                                    ? "border-violet-500 ring-2 ring-violet-500 ring-offset-2 ring-offset-popover"
                                    : "border-border/70",
                                )}
                              >
                                <TemplatePreview templateId={template.id} />
                                {selected ? (
                                  <span className="absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-full bg-violet-600 text-white shadow-sm">
                                    <Check
                                      className="size-3"
                                      strokeWidth={3}
                                    />
                                  </span>
                                ) : null}
                              </span>
                              <span className="min-w-0 space-y-0.5">
                                <span
                                  className={cn(
                                    "block truncate text-xs font-medium",
                                    selected && "text-violet-700 dark:text-violet-300",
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
            </section>
          </div>

          <DialogFooter className="shrink-0 flex-row flex-wrap items-center justify-between gap-3 border-t bg-background/80 px-5 py-3.5 sm:justify-between sm:px-6">
            <p
              role="alert"
              aria-live="polite"
              className={cn(
                "min-w-0 flex-1 text-xs",
                error ? "text-destructive" : "text-muted-foreground",
              )}
            >
              {error ??
                `Starting with the ${selectedTemplate.label.toLowerCase()} template.`}
            </p>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleOpenChange(false)}
                disabled={isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending} className="gap-1.5">
                {isPending ? (
                  <Spinner className="size-3.5" />
                ) : (
                  <Sparkles className="size-3.5" />
                )}
                {isPending ? "Creating…" : "Create notebook"}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CoverOption({
  preset,
  selected,
  onSelect,
}: {
  preset: CoverPreset;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <button
        type="button"
        onClick={onSelect}
        aria-label={`Use the ${preset.label} cover`}
        aria-pressed={selected}
        className={cn(
          "group relative aspect-[4/3] w-full overflow-hidden rounded-lg ring-1 ring-foreground/10 transition-all duration-200 outline-none",
          "hover:-translate-y-0.5 hover:shadow-md",
          "focus-visible:ring-3 focus-visible:ring-ring/50",
          selected
            ? "ring-2 ring-violet-500 ring-offset-2 ring-offset-popover"
            : null,
        )}
      >
        <NotebookCoverArt cover={preset.id} variant="swatch" />
        {selected ? (
          <span className="absolute top-1 right-1 flex size-4 items-center justify-center rounded-full bg-white text-violet-600 shadow">
            <Check className="size-2.5" strokeWidth={3} />
          </span>
        ) : null}
      </button>
      <span className="truncate text-[10px] text-muted-foreground">
        {preset.label}
      </span>
    </div>
  );
}
