"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { ensureUserProfile } from "@/lib/auth/session";
import {
  addNotebookPage,
  countNotebookPages,
  deleteNotebookPage,
  duplicateNotebookPage,
  getNotebookForUser,
  updateNotebookPageTemplate,
} from "@/lib/notebook-pages";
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

const idSchema = z.string().uuid("That page doesn't exist.");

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
): Promise<PageActionResult> {
  const auth = await authorizeNotebook(notebookId);

  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const parsedTemplate = templateSchema.safeParse(templateId);

  if (!parsedTemplate.success) {
    return { ok: false, error: parsedTemplate.error.issues[0].message };
  }

  try {
    const page = await addNotebookPage(auth.notebook.id, parsedTemplate.data);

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
): Promise<PageActionResult> {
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

    revalidateWorkspace(auth.notebook.id);
    return { ok: true, page };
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
