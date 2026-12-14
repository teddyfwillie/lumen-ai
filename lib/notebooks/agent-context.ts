/**
 * Builds the compact page snapshot that the agent receives with every message.
 *
 * The context is intentionally textual: the model gets a short orientation
 * summary for the UI and a richer element digest (including element ids) for
 * tool calls such as update_element.
 */

import {
  ELEMENT_TYPE_LABELS,
  type ElementType,
  type PageElement,
  type PageElementsMap,
} from "@/lib/notebook-elements";
import {
  getPageTemplate,
  type NotebookPageSummary,
} from "@/lib/notebooks";

export type AgentSuggestionIcon =
  | "summary"
  | "notes"
  | "diagram"
  | "code"
  | "table"
  | "equation"
  | "quiz"
  | "brainstorm"
  | "list";

export type AgentSuggestion = {
  id: string;
  label: string;
  prompt: string;
  icon: AgentSuggestionIcon;
};

export type AgentPageContext = {
  pageId: string | null;
  pageNumber: number;
  pageCount: number;
  template: string;
  templateLabel: string;
  title: string;
  elementCount: number;
  counts: Partial<Record<ElementType, number>>;
  summary: string;
  elementDigest: string;
  suggestions: AgentSuggestion[];
  builtAt: number;
};

type BuildAgentContextInput = {
  pages: NotebookPageSummary[];
  activePageId: string | null;
  elementsByPage: PageElementsMap;
};

const DIGEST_ELEMENT_LIMIT = 80;
const DIGEST_CHAR_LIMIT = 12_000;
const SNIPPET_LENGTH = 420;

function truncate(value: string, max: number): string {
  const clean = value.replace(/\s+/g, " ").trim();

  if (clean.length <= max) {
    return clean;
  }

  return `${clean.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

function elementSnippet(element: PageElement): string {
  const label = ELEMENT_TYPE_LABELS[element.type];

  switch (element.type) {
    case "text":
    case "sticky":
      return `${label}${element.data.fontSize ? ` (${element.data.fontSize}px)` : ""}: ${truncate(element.data.text ?? "", SNIPPET_LENGTH)}`;

    case "quicknote":
      return `${label}${element.data.sourceLabel ? ` (on ${element.data.sourceLabel})` : ""}: ${truncate(element.data.text ?? "", SNIPPET_LENGTH)}`;

    case "list": {
      const kind = element.data.listKind ?? "bullet";
      const items = (element.data.items ?? [])
        .slice(0, 10)
        .map((item) => `${item.checked ? "[x] " : ""}${truncate(item.text, 120)}`);

      return `${label} (${kind}, ${element.data.items?.length ?? 0} items): ${items.join("; ")}`;
    }

    case "table": {
      const rows = element.data.rows ?? [];
      const header = (rows[0] ?? []).map((cell) => truncate(cell, 40)).join(" | ");
      const extra = rows.slice(1, 4).map((row) =>
        row.map((cell) => truncate(cell, 30)).join(" | "),
      );

      return `${label} (${rows.length}×${rows[0]?.length ?? 0}): ${[header, ...extra].filter(Boolean).join(" / ")}`;
    }

    case "code":
      return `${label} (${element.data.language ?? "text"}): ${truncate(element.data.text ?? "", SNIPPET_LENGTH)}`;

    case "equation":
      return `${label}: ${truncate(element.data.expression ?? "", SNIPPET_LENGTH)}`;

    case "link":
      return `${label}: ${truncate(element.data.url ?? "", 240)}`;

    case "shape":
      return `${label} (${element.data.shapeKind ?? "rectangle"})`;

    case "image":
    case "file":
      return `${label}: ${truncate(element.data.name ?? element.data.url ?? "", 160)}`;

    case "stroke":
      return `${label}: freehand ink`;

    default:
      return label;
  }
}

function buildCounts(elements: PageElement[]): Partial<Record<ElementType, number>> {
  const counts: Partial<Record<ElementType, number>> = {};

  for (const element of elements) {
    counts[element.type] = (counts[element.type] ?? 0) + 1;
  }

  return counts;
}

function countsLabel(counts: Partial<Record<ElementType, number>>): string {
  return Object.entries(counts)
    .filter(([, count]) => (count ?? 0) > 0)
    .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
    .slice(0, 4)
    .map(([type, count]) => `${count} ${ELEMENT_TYPE_LABELS[type as ElementType].toLowerCase()}`)
    .join(", ");
}

function buildSuggestions(
  counts: Partial<Record<ElementType, number>>,
  elementCount: number,
): AgentSuggestion[] {
  const suggestions: AgentSuggestion[] = [];
  const seen = new Set<string>();

  function add(suggestion: AgentSuggestion) {
    if (suggestions.length >= 4 || seen.has(suggestion.label)) {
      return;
    }

    seen.add(suggestion.label);
    suggestions.push(suggestion);
  }

  if (elementCount === 0) {
    add({
      id: "outline",
      label: "Create an outline",
      prompt: "Create a clear outline for this page and add it to the notebook.",
      icon: "list",
    });
    add({
      id: "brainstorm",
      label: "Brainstorm ideas",
      prompt: "Brainstorm eight useful ideas for this page and add the strongest ones as notes.",
      icon: "brainstorm",
    });
    add({
      id: "checklist",
      label: "Make a checklist",
      prompt: "Create a practical checklist to get this page started.",
      icon: "notes",
    });
    add({
      id: "diagram",
      label: "Draw a diagram",
      prompt:
        "Draw a colorful diagram that explains the main idea for this page with labeled nodes and arrows.",
      icon: "diagram",
    });
    return suggestions;
  }

  if ((counts.code ?? 0) > 0) {
    add({
      id: "explain-code",
      label: "Explain the code",
      prompt: "Explain what the code on this page does, step by step.",
      icon: "code",
    });
    add({
      id: "code-notes",
      label: "Add code notes",
      prompt: "Add concise notes below the code explaining the key functions and edge cases.",
      icon: "notes",
    });
  }

  if ((counts.equation ?? 0) > 0) {
    add({
      id: "explain-equation",
      label: "Explain equation",
      prompt: "Explain the equation on this page and define each term.",
      icon: "equation",
    });
    add({
      id: "equation-practice",
      label: "Add practice",
      prompt: "Add two worked examples that use the equation on this page.",
      icon: "quiz",
    });
  }

  if ((counts.table ?? 0) > 0) {
    add({
      id: "table-summary",
      label: "Summarize table",
      prompt: "Summarize the table on this page and highlight the most important rows.",
      icon: "table",
    });
  }

  if ((counts.list ?? 0) > 0 || (counts.text ?? 0) > 0) {
    add({
      id: "summarize",
      label: "Summarize page",
      prompt: "Summarize this page into a short overview and key takeaways.",
      icon: "summary",
    });
    add({
      id: "notes",
      label: "Make notes",
      prompt: "Turn this page into clear study notes with headings and bullets.",
      icon: "notes",
    });
  }

  add({
    id: "diagram",
    label: "Draw a diagram",
    prompt:
      "Draw a colorful diagram that maps the ideas on this page with labeled nodes and arrows.",
    icon: "diagram",
  });
  add({
    id: "quiz",
    label: "Quiz me",
    prompt: "Write five quiz questions with answers based on this page.",
    icon: "quiz",
  });
  add({
    id: "summarize",
    label: "Summarize page",
    prompt: "Summarize this page into a short overview and key takeaways.",
    icon: "summary",
  });
  add({
    id: "notes",
    label: "Make notes",
    prompt: "Turn this page into clear study notes with headings and bullets.",
    icon: "notes",
  });

  return suggestions;
}

export function buildAgentContext({
  pages,
  activePageId,
  elementsByPage,
}: BuildAgentContextInput): AgentPageContext {
  const pageIndex = pages.findIndex((page) => page.id === activePageId);
  const page = pageIndex >= 0 ? pages[pageIndex] : null;
  const template = getPageTemplate(page?.template ?? "blank");
  const elements = activePageId ? (elementsByPage[activePageId] ?? []) : [];
  const ordered = [...elements].sort(
    (a, b) => a.y - b.y || a.x - b.x || a.zIndex - b.zIndex,
  );
  const counts = buildCounts(elements);
  const pageNumber = pageIndex >= 0 ? pageIndex + 1 : 1;

  const digestLines: string[] = [];
  let digestLength = 0;

  for (const [index, element] of ordered
    .slice(0, DIGEST_ELEMENT_LIMIT)
    .entries()) {
    const line = `${index + 1}. [${element.id}] ${elementSnippet(element)}`;

    if (digestLength + line.length > DIGEST_CHAR_LIMIT) {
      digestLines.push("…page digest truncated…");
      break;
    }

    digestLines.push(line);
    digestLength += line.length;
  }

  if (ordered.length > DIGEST_ELEMENT_LIMIT) {
    digestLines.push(
      `…${ordered.length - DIGEST_ELEMENT_LIMIT} more elements not shown…`,
    );
  }

  const excerpts = ordered
    .filter(
      (element) =>
        element.type === "text" ||
        element.type === "sticky" ||
        element.type === "quicknote",
    )
    .map((element) => truncate(element.data.text ?? "", 160))
    .filter(Boolean)
    .slice(0, 3);

  const summaryParts = [
    `${pages.length} page${pages.length === 1 ? "" : "s"} · Page ${pageNumber} of ${Math.max(1, pages.length)} · ${template.label}`,
    `${elements.length} element${elements.length === 1 ? "" : "s"}${countsLabel(counts) ? ` (${countsLabel(counts)})` : ""}`,
  ];

  if (excerpts.length > 0) {
    summaryParts.push(excerpts.join(" · "));
  } else {
    summaryParts.push("This page is blank — start something.");
  }

  return {
    pageId: activePageId,
    pageNumber,
    pageCount: Math.max(1, pages.length),
    template: template.id,
    templateLabel: template.label,
    title: `Page ${pageNumber} · ${template.label}`,
    elementCount: elements.length,
    counts,
    summary: summaryParts.join("\n"),
    elementDigest:
      digestLines.length > 0
        ? digestLines.join("\n")
        : "(No elements on this page yet.)",
    suggestions: buildSuggestions(counts, elements.length),
    builtAt: Date.now(),
  };
}
