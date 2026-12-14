import { and, asc, count, desc, eq, gte, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import {
  notebookPages,
  notebooks,
  type Notebook,
} from "@/lib/db/schema";
import {
  getPageTemplate,
  type NotebookPageSummary,
} from "@/lib/notebooks";

const pageColumns = {
  id: notebookPages.id,
  template: notebookPages.template,
  position: notebookPages.position,
};

/**
 * Fetches a notebook only when it belongs to `userId`, so workspace routes
 * cannot be used to read or mutate another account's notebook.
 */
export async function getNotebookForUser(
  userId: string,
  notebookId: string,
): Promise<Notebook | null> {
  const [row] = await db
    .select()
    .from(notebooks)
    .where(and(eq(notebooks.id, notebookId), eq(notebooks.userId, userId)))
    .limit(1);

  return row ?? null;
}

export async function listNotebookPages(
  notebookId: string,
): Promise<NotebookPageSummary[]> {
  return db
    .select(pageColumns)
    .from(notebookPages)
    .where(eq(notebookPages.notebookId, notebookId))
    .orderBy(
      asc(notebookPages.position),
      asc(notebookPages.createdAt),
      asc(notebookPages.id),
    );
}

/** Returns a page only when it belongs to the given notebook. */
export async function getNotebookPage(
  notebookId: string,
  pageId: string,
): Promise<NotebookPageSummary | null> {
  const [row] = await db
    .select(pageColumns)
    .from(notebookPages)
    .where(
      and(
        eq(notebookPages.id, pageId),
        eq(notebookPages.notebookId, notebookId),
      ),
    )
    .limit(1);

  return row ?? null;
}

/**
 * Returns the notebook's pages, creating the first page from the notebook's
 * template when needed. This also upgrades notebooks created before pages
 * existed.
 */
export async function ensureNotebookPages(
  notebook: Notebook,
): Promise<NotebookPageSummary[]> {
  const existing = await listNotebookPages(notebook.id);

  if (existing.length > 0) {
    return existing;
  }

  await db
    .insert(notebookPages)
    .values({
      notebookId: notebook.id,
      position: 0,
      template: getPageTemplate(notebook.pageTemplate).id,
    })
    .onConflictDoNothing();

  return listNotebookPages(notebook.id);
}

export async function countNotebookPages(notebookId: string): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(notebookPages)
    .where(eq(notebookPages.notebookId, notebookId));

  return row?.value ?? 0;
}

export async function addNotebookPage(
  notebookId: string,
  template: string,
  afterPageId?: string | null,
): Promise<NotebookPageSummary | null> {
  const resolvedTemplate = getPageTemplate(template).id;

  if (afterPageId) {
    const [anchor] = await db
      .select({ position: notebookPages.position })
      .from(notebookPages)
      .where(
        and(
          eq(notebookPages.id, afterPageId),
          eq(notebookPages.notebookId, notebookId),
        ),
      )
      .limit(1);

    if (!anchor) {
      return null;
    }

    const position = anchor.position + 1;
    // Shift later pages out of the way first, then back by one fewer slot.
    // The large offset keeps the unique (notebook, position) index happy while
    // rows move, since positions stay below it in normal use. `batch` runs the
    // three statements atomically in one Neon HTTP transaction.
    const offset = 1_000_000;

    const results = await db.batch([
      db
        .update(notebookPages)
        .set({
          position: sql`${notebookPages.position} + ${offset}`,
        })
        .where(
          and(
            eq(notebookPages.notebookId, notebookId),
            gte(notebookPages.position, position),
          ),
        ),
      db
        .update(notebookPages)
        .set({
          position: sql`${notebookPages.position} - ${offset - 1}`,
        })
        .where(
          and(
            eq(notebookPages.notebookId, notebookId),
            gte(notebookPages.position, position + offset),
          ),
        ),
      db
        .insert(notebookPages)
        .values({
          notebookId,
          position,
          template: resolvedTemplate,
        })
        .returning(pageColumns),
    ]);

    const row = results[2][0] ?? null;

    if (row) {
      await touchNotebook(notebookId);
    }

    return row;
  }

  const [last] = await db
    .select({ position: notebookPages.position })
    .from(notebookPages)
    .where(eq(notebookPages.notebookId, notebookId))
    .orderBy(desc(notebookPages.position))
    .limit(1);

  const [row] = await db
    .insert(notebookPages)
    .values({
      notebookId,
      position: (last?.position ?? -1) + 1,
      template: resolvedTemplate,
    })
    .returning(pageColumns);

  await touchNotebook(notebookId);

  return row ?? null;
}

export async function duplicateNotebookPage(
  notebookId: string,
  pageId: string,
): Promise<NotebookPageSummary | null> {
  const [source] = await db
    .select(pageColumns)
    .from(notebookPages)
    .where(
      and(
        eq(notebookPages.id, pageId),
        eq(notebookPages.notebookId, notebookId),
      ),
    )
    .limit(1);

  if (!source) {
    return null;
  }

  const [last] = await db
    .select({ position: notebookPages.position })
    .from(notebookPages)
    .where(eq(notebookPages.notebookId, notebookId))
    .orderBy(desc(notebookPages.position))
    .limit(1);

  const [row] = await db
    .insert(notebookPages)
    .values({
      notebookId,
      position: (last?.position ?? -1) + 1,
      template: source.template,
    })
    .returning(pageColumns);

  await touchNotebook(notebookId);

  return row ?? null;
}

export async function updateNotebookPageTemplate(
  notebookId: string,
  pageId: string,
  template: string,
): Promise<NotebookPageSummary | null> {
  const [row] = await db
    .update(notebookPages)
    .set({ template: getPageTemplate(template).id, updatedAt: new Date() })
    .where(
      and(
        eq(notebookPages.id, pageId),
        eq(notebookPages.notebookId, notebookId),
      ),
    )
    .returning(pageColumns);

  if (row) {
    await touchNotebook(notebookId);
  }

  return row ?? null;
}

export async function deleteNotebookPage(
  notebookId: string,
  pageId: string,
): Promise<boolean> {
  const [row] = await db
    .delete(notebookPages)
    .where(
      and(
        eq(notebookPages.id, pageId),
        eq(notebookPages.notebookId, notebookId),
      ),
    )
    .returning({ id: notebookPages.id });

  if (!row) {
    return false;
  }

  await touchNotebook(notebookId);
  return true;
}

/**
 * Page mutations should also reorder the notebook on the shelf, so the
 * notebook's `updatedAt` is bumped alongside the page change.
 */
export async function touchNotebook(notebookId: string): Promise<void> {
  await db
    .update(notebooks)
    .set({ updatedAt: new Date() })
    .where(eq(notebooks.id, notebookId));
}
