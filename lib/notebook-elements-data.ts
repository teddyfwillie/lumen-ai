import { and, asc, eq, inArray, notInArray, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import {
  notebookPageElements,
  type NotebookPageElement,
} from "@/lib/db/schema";
import {
  ELEMENT_TYPES,
  newElementId,
  type ElementType,
  type PageElement,
  type PageElementsMap,
} from "@/lib/notebook-elements";
import { getStorageObjectUrl } from "@/lib/storage";

function isElementType(value: string): value is ElementType {
  return (ELEMENT_TYPES as string[]).includes(value);
}

function toPageElement(row: NotebookPageElement): PageElement | null {
  if (!isElementType(row.type)) {
    return null;
  }

  const data = { ...(row.data ?? {}) };

  // Public URLs are branch-scoped, so derive them on read instead of trusting
  // whatever endpoint was configured when the element was written.
  if (data.key) {
    const url = getStorageObjectUrl(data.key);

    if (url) {
      data.url = url;
    }
  }

  return {
    id: row.clientId,
    type: row.type,
    x: row.x,
    y: row.y,
    width: row.width,
    height: row.height,
    zIndex: row.zIndex,
    rotation: row.rotation,
    data,
  };
}

export async function listPageElements(
  pageIds: string[],
): Promise<PageElementsMap> {
  const map: PageElementsMap = Object.fromEntries(
    pageIds.map((pageId) => [pageId, [] as PageElement[]]),
  );

  if (pageIds.length === 0) {
    return map;
  }

  const rows = await db
    .select()
    .from(notebookPageElements)
    .where(inArray(notebookPageElements.pageId, pageIds))
    .orderBy(
      asc(notebookPageElements.zIndex),
      asc(notebookPageElements.createdAt),
      asc(notebookPageElements.clientId),
    );

  for (const row of rows) {
    const element = toPageElement(row);

    if (element) {
      map[row.pageId]?.push(element);
    }
  }

  return map;
}

export async function listElementsForPage(
  pageId: string,
): Promise<PageElement[]> {
  const map = await listPageElements([pageId]);
  return map[pageId] ?? [];
}

/**
 * Upserts the full element list for one page, then removes rows that were
 * deleted in the editor. Inserts run first so a failed save can never drop
 * content: at worst a deleted element lingers until the next autosave.
 */
export async function replacePageElements(
  pageId: string,
  elements: PageElement[],
): Promise<void> {
  const now = new Date();
  const unique = new Map<string, PageElement>();

  for (const element of elements) {
    if (!unique.has(element.id)) {
      unique.set(element.id, element);
    }
  }

  const rows = [...unique.values()].map((element) => ({
    pageId,
    clientId: element.id,
    type: element.type,
    x: element.x,
    y: element.y,
    width: element.width,
    height: element.height,
    zIndex: element.zIndex,
    rotation: element.rotation,
    data: element.data,
    updatedAt: now,
  }));

  if (rows.length > 0) {
    await db
      .insert(notebookPageElements)
      .values(rows)
      .onConflictDoUpdate({
        target: [
          notebookPageElements.pageId,
          notebookPageElements.clientId,
        ],
        set: {
          type: sql`excluded.type`,
          x: sql`excluded.x`,
          y: sql`excluded.y`,
          width: sql`excluded.width`,
          height: sql`excluded.height`,
          zIndex: sql`excluded.z_index`,
          rotation: sql`excluded.rotation`,
          data: sql`excluded.data`,
          updatedAt: now,
        },
      });
  }

  const ids = [...unique.keys()];

  if (ids.length === 0) {
    await db
      .delete(notebookPageElements)
      .where(eq(notebookPageElements.pageId, pageId));
    return;
  }

  await db
    .delete(notebookPageElements)
    .where(
      and(
        eq(notebookPageElements.pageId, pageId),
        notInArray(notebookPageElements.clientId, ids),
      ),
    );
}

/**
 * Copies all elements from one page to another and returns the copies with
 * fresh client ids, ready for the workspace state.
 */
export async function duplicatePageElements(
  sourcePageId: string,
  targetPageId: string,
): Promise<PageElement[]> {
  const rows = await db
    .select()
    .from(notebookPageElements)
    .where(eq(notebookPageElements.pageId, sourcePageId))
    .orderBy(asc(notebookPageElements.zIndex));

  const copies = rows
    .map((row) => {
      const element = toPageElement(row);

      return element ? { ...element, id: newElementId() } : null;
    })
    .filter((element): element is PageElement => element !== null);

  if (copies.length === 0) {
    return [];
  }

  const now = new Date();

  await db.insert(notebookPageElements).values(
    copies.map((element) => ({
      pageId: targetPageId,
      clientId: element.id,
      type: element.type,
      x: element.x,
      y: element.y,
      width: element.width,
      height: element.height,
      zIndex: element.zIndex,
      rotation: element.rotation,
      data: element.data,
      updatedAt: now,
    })),
  );

  return copies;
}
