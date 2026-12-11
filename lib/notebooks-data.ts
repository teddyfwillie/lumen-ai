import { and, desc, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import {
  notebooks,
  type NewNotebook,
  type Notebook,
} from "@/lib/db/schema";
import {
  DEFAULT_COVER,
  formatUpdatedLabel,
  getPageTemplate,
  isCoverPreset,
  type NotebookSummary,
} from "@/lib/notebooks";
import { getNotebookCoverUrl } from "@/lib/storage";

export function toNotebookSummary(row: Notebook): NotebookSummary {
  const template = getPageTemplate(row.pageTemplate);

  return {
    id: row.id,
    title: row.title,
    category: template.category,
    sourceCount: 0,
    updatedLabel: formatUpdatedLabel(row.updatedAt),
    cover:
      row.coverPreset && isCoverPreset(row.coverPreset)
        ? row.coverPreset
        : DEFAULT_COVER,
    coverImageUrl: getNotebookCoverUrl(row.coverImageKey),
    pageTemplate: row.pageTemplate,
  };
}

export async function listNotebooks(
  userId: string,
): Promise<NotebookSummary[]> {
  const rows = await db
    .select()
    .from(notebooks)
    .where(eq(notebooks.userId, userId))
    .orderBy(desc(notebooks.updatedAt), desc(notebooks.createdAt));

  return rows.map(toNotebookSummary);
}

export async function insertNotebook(
  values: NewNotebook,
): Promise<NotebookSummary> {
  const [row] = await db.insert(notebooks).values(values).returning();

  if (!row) {
    throw new Error("Could not create notebook");
  }

  return toNotebookSummary(row);
}

/**
 * Renames a notebook owned by `userId`. Returns null when no matching row
 * exists, which also covers attempts to rename another user's notebook.
 */
export async function renameNotebook(
  userId: string,
  id: string,
  title: string,
): Promise<NotebookSummary | null> {
  const [row] = await db
    .update(notebooks)
    .set({ title, updatedAt: new Date() })
    .where(and(eq(notebooks.id, id), eq(notebooks.userId, userId)))
    .returning();

  return row ? toNotebookSummary(row) : null;
}

/**
 * Deletes a notebook owned by `userId` and returns the uploaded cover key so
 * the caller can clean up object storage.
 */
export async function removeNotebook(
  userId: string,
  id: string,
): Promise<{ coverImageKey: string | null } | null> {
  const [row] = await db
    .delete(notebooks)
    .where(and(eq(notebooks.id, id), eq(notebooks.userId, userId)))
    .returning({ coverImageKey: notebooks.coverImageKey });

  return row ?? null;
}
