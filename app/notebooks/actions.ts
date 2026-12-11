"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { ensureUserProfile } from "@/lib/auth/session";
import {
  DEFAULT_COVER,
  isCoverImageType,
  isCoverPreset,
  MAX_COVER_BYTES,
  MAX_COVER_MB,
  PAGE_TEMPLATES,
  type NotebookCover,
  type NotebookSummary,
} from "@/lib/notebooks";
import {
  insertNotebook,
  removeNotebook,
  renameNotebook,
} from "@/lib/notebooks-data";
import { deleteNotebookCover, uploadNotebookCover } from "@/lib/storage";

export type CreateNotebookResult =
  | { ok: true; notebook: NotebookSummary }
  | { ok: false; error: string };

export type RenameNotebookResult =
  | { ok: true; notebook: NotebookSummary }
  | { ok: false; error: string };

export type DeleteNotebookResult =
  | { ok: true; id: string }
  | { ok: false; error: string };

const notebookIdSchema = z.string().uuid("That notebook doesn't exist.");

const notebookTitleSchema = z
  .string()
  .trim()
  .min(1, "Give your notebook a name.")
  .max(80, "Notebook names must be 80 characters or fewer.");

const createNotebookSchema = z.object({
  title: notebookTitleSchema,
  templateId: z.string(),
  coverMode: z.enum(["preset", "upload"]),
  coverPreset: z.string().optional(),
});

export async function createNotebookAction(
  formData: FormData,
): Promise<CreateNotebookResult> {
  // Identity always comes from the server-side session, never the client.
  const user = await ensureUserProfile();

  if (!user) {
    return { ok: false, error: "Your session expired. Sign in and try again." };
  }

  const parsed = createNotebookSchema.safeParse({
    title: formData.get("title"),
    templateId: formData.get("templateId"),
    coverMode: formData.get("coverMode"),
    coverPreset: formData.get("coverPreset") ?? undefined,
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Check the notebook details.",
    };
  }

  const { title, templateId, coverMode } = parsed.data;

  if (!PAGE_TEMPLATES.some((template) => template.id === templateId)) {
    return { ok: false, error: "Pick a page template first." };
  }

  const requestedCover: NotebookCover = isCoverPreset(parsed.data.coverPreset)
    ? parsed.data.coverPreset
    : DEFAULT_COVER;

  let coverImageKey: string | null = null;
  let coverPreset: NotebookCover | null = requestedCover;

  if (coverMode === "upload") {
    const file = formData.get("coverFile");

    if (!(file instanceof File) || file.size === 0) {
      return { ok: false, error: "Choose an image for your cover." };
    }

    if (!isCoverImageType(file.type)) {
      return {
        ok: false,
        error: "Covers must be a JPG, PNG, WebP, AVIF, or GIF image.",
      };
    }

    if (file.size > MAX_COVER_BYTES) {
      return {
        ok: false,
        error: `Cover images must be smaller than ${MAX_COVER_MB} MB.`,
      };
    }

    try {
      coverImageKey = await uploadNotebookCover(user.id, file);
      coverPreset = null;
    } catch {
      return {
        ok: false,
        error: "We couldn't upload that cover. Please try again.",
      };
    }
  }

  try {
    const notebook = await insertNotebook({
      userId: user.id,
      title,
      pageTemplate: templateId,
      coverPreset,
      coverImageKey,
    });

    revalidatePath("/notebooks");

    return { ok: true, notebook };
  } catch {
    if (coverImageKey) {
      // Don't leave an orphaned object if the insert failed.
      await deleteNotebookCover(coverImageKey).catch(() => undefined);
    }

    return {
      ok: false,
      error: "We couldn't save your notebook. Please try again.",
    };
  }
}

export async function renameNotebookAction(
  formData: FormData,
): Promise<RenameNotebookResult> {
  const user = await ensureUserProfile();

  if (!user) {
    return { ok: false, error: "Your session expired. Sign in and try again." };
  }

  const parsed = z
    .object({
      id: notebookIdSchema,
      title: notebookTitleSchema,
    })
    .safeParse({
      id: formData.get("id"),
      title: formData.get("title"),
    });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Check the notebook name.",
    };
  }

  try {
    const notebook = await renameNotebook(
      user.id,
      parsed.data.id,
      parsed.data.title,
    );

    if (!notebook) {
      return {
        ok: false,
        error: "We couldn't find that notebook. Refresh and try again.",
      };
    }

    revalidatePath("/notebooks");
    return { ok: true, notebook };
  } catch {
    return {
      ok: false,
      error: "We couldn't rename your notebook. Please try again.",
    };
  }
}

export async function deleteNotebookAction(
  id: string,
): Promise<DeleteNotebookResult> {
  const user = await ensureUserProfile();

  if (!user) {
    return { ok: false, error: "Your session expired. Sign in and try again." };
  }

  const parsedId = notebookIdSchema.safeParse(id);

  if (!parsedId.success) {
    return { ok: false, error: "That notebook doesn't exist." };
  }

  try {
    const removed = await removeNotebook(user.id, parsedId.data);

    if (!removed) {
      return {
        ok: false,
        error: "We couldn't find that notebook. Refresh and try again.",
      };
    }

    if (removed.coverImageKey) {
      // The row is gone; storage cleanup is best-effort.
      await deleteNotebookCover(removed.coverImageKey).catch(() => undefined);
    }

    revalidatePath("/notebooks");
    return { ok: true, id: parsedId.data };
  } catch {
    return {
      ok: false,
      error: "We couldn't delete your notebook. Please try again.",
    };
  }
}
