/**
 * Client-safe helpers for turning notebook selections into AI context.
 *
 * The same payload powers both the AI Cursor quicknote and the "Ask AI" chat
 * attachment, so the model always sees a consistent description of what the
 * user picked.
 */

import {
  ELEMENT_TYPE_LABELS,
  safeHttpUrl,
  type ElementType,
  type PageElement,
} from "@/lib/notebook-elements";

export type SelectionElement = {
  id: string;
  type: ElementType;
  label: string;
  /** Readable contents of the element (may be empty for ink and shapes). */
  text: string;
  /** Extra context such as shape kind, ink tool, or document type. */
  meta?: string;
  /** Public asset URL for images and uploaded files. */
  url?: string;
  name?: string;
  contentType?: string;
};

export type SelectionPayload = {
  pageTitle: string;
  templateLabel: string;
  pageNumber: number;
  pageCount: number;
  elements: SelectionElement[];
  /**
   * JPEG data URL of the selected ink, shapes, and diagrams. Attached as an
   * image part so handwriting and drawings are readable by vision models.
   */
  snapshot?: string;
};

export type SelectionBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/** Attachment handed from the AI Cursor to the chat panel. */
export type AgentSelectionAttachment = {
  name: string;
  text: string;
  selection: SelectionPayload;
  summary: string;
};

const MAX_ELEMENT_TEXT = 4_000;

function truncate(value: string, max = MAX_ELEMENT_TEXT): string {
  if (value.length <= max) {
    return value;
  }

  return `${value.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

export function getSelectionBounds(elements: PageElement[]): SelectionBounds {
  if (elements.length === 0) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }

  let left = Number.POSITIVE_INFINITY;
  let top = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;

  for (const element of elements) {
    left = Math.min(left, element.x);
    top = Math.min(top, element.y);
    right = Math.max(right, element.x + element.width);
    bottom = Math.max(bottom, element.y + element.height);
  }

  return {
    x: left,
    y: top,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top),
  };
}

export function describeSelectionElement(
  element: PageElement,
): SelectionElement {
  const label = ELEMENT_TYPE_LABELS[element.type] ?? element.type;

  switch (element.type) {
    case "text":
    case "sticky":
    case "quicknote": {
      const meta =
        element.type === "quicknote" && element.data.sourceLabel
          ? `about ${element.data.sourceLabel}`
          : undefined;

      return {
        id: element.id,
        type: element.type,
        label,
        text: truncate(element.data.text ?? ""),
        meta,
      };
    }

    case "list": {
      const items = (element.data.items ?? []).map(
        (item) => `${item.checked ? "[x] " : ""}${item.text}`,
      );

      return {
        id: element.id,
        type: element.type,
        label,
        text: truncate(items.join("\n")),
        meta: `${element.data.listKind ?? "bullet"} list · ${items.length} items`,
      };
    }

    case "table": {
      const rows = element.data.rows ?? [];
      const text = rows
        .map((row) => row.map((cell) => cell.trim()).join(" | "))
        .join("\n");

      return {
        id: element.id,
        type: element.type,
        label,
        text: truncate(text),
        meta: `${rows.length} rows × ${rows[0]?.length ?? 0} columns`,
      };
    }

    case "code":
      return {
        id: element.id,
        type: element.type,
        label,
        text: truncate(element.data.text ?? ""),
        meta: element.data.language ? `${element.data.language} code` : undefined,
      };

    case "equation":
      return {
        id: element.id,
        type: element.type,
        label,
        text: truncate(element.data.expression ?? ""),
      };

    case "link":
      return {
        id: element.id,
        type: element.type,
        label,
        text: truncate(element.data.url ?? ""),
      };

    case "shape": {
      const kind = element.data.shapeKind ?? "rectangle";

      return {
        id: element.id,
        type: element.type,
        label,
        text: "",
        meta:
          kind === "arrow"
            ? "arrow connector"
            : kind === "line"
              ? "line connector"
              : kind,
      };
    }

    case "stroke": {
      const points = element.data.points?.length ?? 0;
      const tool = element.data.strokeTool ?? "pen";

      return {
        id: element.id,
        type: element.type,
        label,
        text: "",
        meta: `${tool} ink · ${points} points`,
      };
    }

    case "image":
    case "file": {
      const name = element.data.name || ELEMENT_TYPE_LABELS[element.type];
      const url = safeHttpUrl(element.data.url) ?? undefined;
      const contentType = element.data.contentType;

      return {
        id: element.id,
        type: element.type,
        label,
        text: name,
        meta: contentType,
        url,
        name,
        contentType,
      };
    }

    default:
      return {
        id: element.id,
        type: element.type,
        label,
        text: "",
      };
  }
}

export function buildSelectionPayload(
  elements: PageElement[],
  page: {
    pageNumber: number;
    pageCount: number;
    templateLabel: string;
    title?: string;
  },
): SelectionPayload {
  const ordered = [...elements].sort(
    (a, b) => a.y - b.y || a.x - b.x || a.zIndex - b.zIndex,
  );

  return {
    pageTitle: page.title ?? `Page ${page.pageNumber}`,
    templateLabel: page.templateLabel,
    pageNumber: page.pageNumber,
    pageCount: page.pageCount,
    elements: ordered.map(describeSelectionElement),
  };
}

export function selectionSummary(payload: SelectionPayload): string {
  const count = payload.elements.length;
  const labels = [...new Set(payload.elements.map((element) => element.label))];

  return `${count} ${count === 1 ? "element" : "elements"}${
    labels.length > 0 ? ` · ${labels.slice(0, 3).join(", ")}` : ""
  }`;
}

export function buildSelectionAttachmentText(payload: SelectionPayload): string {
  const lines = payload.elements.map((element, index) => {
    const detail = element.text
      ? element.text.replace(/\s+/g, " ").trim()
      : element.meta
        ? `(${element.meta})`
        : "(no text)";

    return `${index + 1}. [${element.label}] ${detail}`;
  });

  const snapshotNote = payload.snapshot
    ? "\nA rendered image of the selected handwriting, shapes, and diagram is attached."
    : "";

  const text = `Selected content from Page ${payload.pageNumber} of ${payload.pageCount} (${payload.templateLabel}): ${selectionSummary(payload)}.

<selection>
${lines.join("\n")}
</selection>${snapshotNote}`;

  if (text.length <= 150_000) {
    return text;
  }

  return `${text.slice(0, 149_900).trimEnd()}\n…selection truncated to fit the attachment limit…`;
}

/**
 * Rough height for a quicknote laid out at the standard width. Keeps the note
 * tall enough for the text without covering neighbouring work.
 */
export function estimateQuicknoteHeight(text: string, width = 300): number {
  const charsPerLine = Math.max(20, Math.floor((width - 24) / 6.4));
  const lines = text
    .split("\n")
    .reduce(
      (total, line) => total + Math.max(1, Math.ceil(line.length / charsPerLine)),
      0,
    );

  return Math.min(320, Math.max(104, 52 + lines * 19));
}
