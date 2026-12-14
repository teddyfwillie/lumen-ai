"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@/lib/db";
import { notebookAssets } from "@/lib/db/schema";
import { ensureUserProfile } from "@/lib/auth/session";
import {
  addNotebookPage,
  countNotebookPages,
  deleteNotebookPage,
  duplicateNotebookPage,
  getNotebookForUser,
  getNotebookPage,
  touchNotebook,
  updateNotebookPageTemplate,
} from "@/lib/notebook-pages";
import {
  duplicatePageElements,
  replacePageElements,
} from "@/lib/notebook-elements-data";
import {
  clampElementToPage,
  type ElementData,
  type ElementType,
  type PageElement,
} from "@/lib/notebook-elements";
import {
  getStorageObjectUrl,
  MAX_NOTEBOOK_ASSET_BYTES,
  uploadNotebookAsset,
} from "@/lib/storage";
import {
  PAGE_TEMPLATES,
  type NotebookPageSummary,
} from "@/lib/notebooks";

export type PageActionResult =
  | { ok: true; page: NotebookPageSummary }
  | { ok: false; error: string };

export type DeletePageResult =
  | { ok: true; id: string }
  | { ok: false; error: string };

export type DuplicatePageResult =
  | { ok: true; page: NotebookPageSummary; elements: PageElement[] }
  | { ok: false; error: string };

export type SaveElementsResult =
  | { ok: true; savedAt: number }
  | { ok: false; error: string };

export type UploadedAsset = {
  key: string;
  url: string;
  name: string;
  contentType: string;
  size: number;
};

export type UploadAssetResult =
  | { ok: true; asset: UploadedAsset }
  | { ok: false; error: string };

const idSchema = z.string().uuid("That page doesn't exist.");

const elementTypeSchema = z.enum([
  "text",
  "sticky",
  "shape",
  "stroke",
  "image",
  "file",
  "table",
  "link",
  "code",
  "equation",
  "list",
]);

const strokeToolSchema = z.enum(["pen", "pencil", "highlighter"]);

const strokePointSchema = z.tuple([
  z.number().min(0).max(4_000),
  z.number().min(0).max(4_000),
  z.number().min(0).max(1),
]);

const strokeErasureSchema = z.tuple([
  z.number().min(-4_000).max(4_000),
  z.number().min(-4_000).max(4_000),
  z.number().min(0).max(200),
]);

const stickyColorSchema = z.enum([
  "amber",
  "rose",
  "sky",
  "emerald",
  "violet",
]);

const shapeKindSchema = z.enum(["rectangle", "ellipse", "line", "arrow"]);

const textFontSchema = z.enum(["hand", "sans", "serif", "mono"]);

const elementDataSchema = z
  .object({
    text: z.string().max(20_000).optional(),
    color: stickyColorSchema.optional(),
    shapeKind: shapeKindSchema.optional(),
    fill: z.string().max(64).optional(),
    stroke: z.string().max(64).optional(),
    strokeWidth: z.number().min(0).max(24).optional(),
    strokeTool: strokeToolSchema.optional(),
    width: z.number().min(0).max(120).optional(),
    points: z.array(strokePointSchema).max(20_000).optional(),
    erasures: z.array(strokeErasureSchema).max(8_000).optional(),
    opacity: z.number().min(0).max(1).optional(),
    url: z.string().max(4_096).optional(),
    key: z.string().max(1_024).optional(),
    name: z.string().max(255).optional(),
    contentType: z.string().max(200).optional(),
    size: z.number().min(0).max(100_000_000).optional(),
    rows: z
      .array(z.array(z.string().max(4_000)).max(40))
      .max(200)
      .optional(),
    items: z
      .array(
        z.object({
          id: z.string().min(1).max(80),
          text: z.string().max(4_000),
          checked: z.boolean().optional(),
        }),
      )
      .max(300)
      .optional(),
    listKind: z.enum(["bullet", "ordered", "checklist"]).optional(),
    language: z.string().max(40).optional(),
    expression: z.string().max(8_000).optional(),
    fontSize: z.number().min(8).max(96).optional(),
    lineHeight: z.number().min(8).max(120).optional(),
    align: z.enum(["left", "center", "right"]).optional(),
    fontFamily: textFontSchema.optional(),
  })
  .passthrough();

const pageElementSchema = z.object({
  id: z.string().min(1).max(80),
  type: elementTypeSchema,
  x: z.number(),
  y: z.number(),
  width: z.number().min(4).max(4_000),
  height: z.number().min(4).max(4_000),
  zIndex: z.number().int().min(0).max(100_000),
  rotation: z.number().min(-360).max(360).default(0),
  data: elementDataSchema,
});

const pageElementsSchema = z.array(pageElementSchema).max(400);

const templateSchema = z
  .string()
  .refine((value) => PAGE_TEMPLATES.some((template) => template.id === value), {
    message: "Pick a valid page template.",
  });

async function authorizeNotebook(notebookId: string) {
  const user = await ensureUserProfile();

  if (!user) {
    return { ok: false as const, error: "Your session expired. Sign in and try again." };
  }

  const parsedId = idSchema.safeParse(notebookId);

  if (!parsedId.success) {
    return { ok: false as const, error: "That notebook doesn't exist." };
  }

  const notebook = await getNotebookForUser(user.id, parsedId.data);

  if (!notebook) {
    return {
      ok: false as const,
      error: "We couldn't find that notebook. Refresh and try again.",
    };
  }

  return { ok: true as const, notebook };
}

function revalidateWorkspace(notebookId: string) {
  revalidatePath("/notebooks");
  revalidatePath(`/notebooks/${notebookId}`);
}

export async function addNotebookPageAction(
  notebookId: string,
  templateId: string,
  afterPageId?: string,
): Promise<PageActionResult> {
  const auth = await authorizeNotebook(notebookId);

  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const parsedTemplate = templateSchema.safeParse(templateId);

  if (!parsedTemplate.success) {
    return { ok: false, error: parsedTemplate.error.issues[0].message };
  }

  let after: string | null = null;

  if (afterPageId !== undefined) {
    const parsedAfter = idSchema.safeParse(afterPageId);

    if (!parsedAfter.success) {
      return { ok: false, error: parsedAfter.error.issues[0].message };
    }

    after = parsedAfter.data;
  }

  try {
    const page = await addNotebookPage(
      auth.notebook.id,
      parsedTemplate.data,
      after,
    );

    if (!page) {
      return { ok: false, error: "We couldn't add that page. Please try again." };
    }

    revalidateWorkspace(auth.notebook.id);
    return { ok: true, page };
  } catch {
    return { ok: false, error: "We couldn't add that page. Please try again." };
  }
}

export async function duplicateNotebookPageAction(
  notebookId: string,
  pageId: string,
): Promise<DuplicatePageResult> {
  const auth = await authorizeNotebook(notebookId);

  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const parsedPageId = idSchema.safeParse(pageId);

  if (!parsedPageId.success) {
    return { ok: false, error: "That page doesn't exist." };
  }

  try {
    const page = await duplicateNotebookPage(
      auth.notebook.id,
      parsedPageId.data,
    );

    if (!page) {
      return {
        ok: false,
        error: "We couldn't find that page. Refresh and try again.",
      };
    }

    const elements = await duplicatePageElements(
      parsedPageId.data,
      page.id,
    );

    revalidateWorkspace(auth.notebook.id);
    return { ok: true, page, elements };
  } catch {
    return {
      ok: false,
      error: "We couldn't duplicate that page. Please try again.",
    };
  }
}

export async function changeNotebookPageTemplateAction(
  notebookId: string,
  pageId: string,
  templateId: string,
): Promise<PageActionResult> {
  const auth = await authorizeNotebook(notebookId);

  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const parsedPageId = idSchema.safeParse(pageId);
  const parsedTemplate = templateSchema.safeParse(templateId);

  if (!parsedPageId.success) {
    return { ok: false, error: "That page doesn't exist." };
  }

  if (!parsedTemplate.success) {
    return { ok: false, error: parsedTemplate.error.issues[0].message };
  }

  try {
    const page = await updateNotebookPageTemplate(
      auth.notebook.id,
      parsedPageId.data,
      parsedTemplate.data,
    );

    if (!page) {
      return {
        ok: false,
        error: "We couldn't find that page. Refresh and try again.",
      };
    }

    revalidateWorkspace(auth.notebook.id);
    return { ok: true, page };
  } catch {
    return {
      ok: false,
      error: "We couldn't change that page. Please try again.",
    };
  }
}

export async function deleteNotebookPageAction(
  notebookId: string,
  pageId: string,
): Promise<DeletePageResult> {
  const auth = await authorizeNotebook(notebookId);

  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const parsedPageId = idSchema.safeParse(pageId);

  if (!parsedPageId.success) {
    return { ok: false, error: "That page doesn't exist." };
  }

  try {
    const pageCount = await countNotebookPages(auth.notebook.id);

    if (pageCount <= 1) {
      return {
        ok: false,
        error: "Every notebook needs at least one page.",
      };
    }

    const deleted = await deleteNotebookPage(
      auth.notebook.id,
      parsedPageId.data,
    );

    if (!deleted) {
      return {
        ok: false,
        error: "We couldn't find that page. Refresh and try again.",
      };
    }

    revalidateWorkspace(auth.notebook.id);
    return { ok: true, id: parsedPageId.data };
  } catch {
    return {
      ok: false,
      error: "We couldn't delete that page. Please try again.",
    };
  }
}

/**
 * Replaces the element list for a single page. The editor sends the full page
 * on every debounced autosave, so this stays idempotent.
 */
export async function savePageElementsAction(
  notebookId: string,
  pageId: string,
  elements: PageElement[],
): Promise<SaveElementsResult> {
  const auth = await authorizeNotebook(notebookId);

  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const parsedPageId = idSchema.safeParse(pageId);

  if (!parsedPageId.success) {
    return { ok: false, error: "That page doesn't exist." };
  }

  const page = await getNotebookPage(auth.notebook.id, parsedPageId.data);

  if (!page) {
    return {
      ok: false,
      error: "We couldn't find that page. Refresh and try again.",
    };
  }

  const parsedElements = pageElementsSchema.safeParse(elements);

  if (!parsedElements.success) {
    return {
      ok: false,
      error: "Some of those elements couldn't be saved.",
    };
  }

  const clean = parsedElements.data.map((element) =>
    clampElementToPage({
      id: element.id,
      type: element.type as ElementType,
      x: element.x,
      y: element.y,
      width: element.width,
      height: element.height,
      zIndex: element.zIndex,
      rotation: element.rotation,
      data: element.data as ElementData,
    }),
  );

  try {
    await replacePageElements(page.id, clean);
    await touchNotebook(auth.notebook.id);

    return { ok: true, savedAt: Date.now() };
  } catch {
    return {
      ok: false,
      error: "We couldn't save your changes. We'll retry shortly.",
    };
  }
}

/**
 * Uploads an image or file to Neon Object Storage and records its metadata.
 * The object key is stored on the element; public URLs are derived on read.
 */
export async function uploadNotebookAssetAction(
  formData: FormData,
): Promise<UploadAssetResult> {
  const notebookId = formData.get("notebookId");
  const fileEntry = formData.get("file");

  if (typeof notebookId !== "string") {
    return { ok: false, error: "That notebook doesn't exist." };
  }

  if (!fileEntry || typeof fileEntry === "string") {
    return { ok: false, error: "Pick a file to upload." };
  }

  const file = fileEntry as File;

  if (file.size <= 0) {
    return { ok: false, error: "That file is empty." };
  }

  if (file.size > MAX_NOTEBOOK_ASSET_BYTES) {
    return {
      ok: false,
      error: "Files must be 20 MB or smaller.",
    };
  }

  const auth = await authorizeNotebook(notebookId);

  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const name = (file.name || "Upload").slice(0, 255);
  const contentType = file.type || "application/octet-stream";

  try {
    const key = await uploadNotebookAsset(
      auth.notebook.userId,
      auth.notebook.id,
      file,
    );
    const url = getStorageObjectUrl(key);

    if (!url) {
      return {
        ok: false,
        error: "Object storage isn't configured for this branch.",
      };
    }

    await db.insert(notebookAssets).values({
      userId: auth.notebook.userId,
      notebookId: auth.notebook.id,
      objectKey: key,
      name,
      contentType,
      size: file.size,
    });

    await touchNotebook(auth.notebook.id);

    return {
      ok: true,
      asset: {
        key,
        url,
        name,
        contentType,
        size: file.size,
      },
    };
  } catch {
    return {
      ok: false,
      error: "We couldn't upload that file. Please try again.",
    };
  }
}
