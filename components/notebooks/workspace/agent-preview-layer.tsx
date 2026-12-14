"use client";

import { useMemo } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  CheckmarkCircle02Icon,
  Delete02Icon,
  FileAttachmentIcon,
  Link01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import katex from "katex";

import { StrokeArtwork } from "@/components/notebooks/workspace/stroke-render";
import type { AgentPreviewPage } from "@/hooks/use-notebook-doc";
import { fromStrokePoints } from "@/lib/drawing";
import {
  ELEMENT_TYPE_LABELS,
  formatBytes,
  getLinkPreview,
  safeHttpUrl,
  STICKY_COLORS,
  textFontStack,
  type PageElement,
} from "@/lib/notebook-elements";
import { applyElementUpdate } from "@/lib/notebooks/element-factory";
import { cn } from "@/lib/utils";

type AgentPreviewLayerProps = {
  page: AgentPreviewPage;
  elements: PageElement[];
  onKeep: () => void;
  onDiscard: () => void;
};

/**
 * A read-only rendering of the edits the agent has staged on one page.
 *
 * Additions are drawn in place with a dashed violet outline; updated elements
 * are re-rendered over the original so the user can read the change before
 * keeping it. Nothing here mutates the notebook.
 */
export function AgentPreviewLayer({
  page,
  elements,
  onKeep,
  onDiscard,
}: AgentPreviewLayerProps) {
  const updates = useMemo(() => {
    const byId = new Map(elements.map((element) => [element.id, element]));

    return page.updates
      .map((update) => {
        const original = byId.get(update.id);

        if (!original) {
          return null;
        }

        return {
          original,
          element: applyElementUpdate(original, update.patch),
        };
      })
      .filter(
        (entry): entry is { original: PageElement; element: PageElement } =>
          entry !== null,
      );
  }, [elements, page.updates]);

  /**
   * A diagram is many elements but one logical change. Group additions by
   * their staged block so the preview draws one outline and one badge instead
   * of a dashed box around every node.
   */
  const addGroups = useMemo(() => {
    const byId = new Map(page.adds.map((element) => [element.id, element]));
    const grouped = new Set(page.blocks.flat());
    const groups: { key: string; elements: PageElement[] }[] = [];

    for (const [index, block] of page.blocks.entries()) {
      const blockElements = block
        .map((id) => byId.get(id))
        .filter((element): element is PageElement => Boolean(element));

      if (blockElements.length > 0) {
        groups.push({ key: `block-${index}`, elements: blockElements });
      }
    }

    for (const element of page.adds) {
      if (!grouped.has(element.id)) {
        groups.push({ key: `add-${element.id}`, elements: [element] });
      }
    }

    return groups.map((group) => {
      const x = Math.min(...group.elements.map((element) => element.x));
      const y = Math.min(...group.elements.map((element) => element.y));
      const right = Math.max(
        ...group.elements.map((element) => element.x + element.width),
      );
      const bottom = Math.max(
        ...group.elements.map((element) => element.y + element.height),
      );

      return {
        ...group,
        x,
        y,
        width: right - x,
        height: bottom - y,
      };
    });
  }, [page.adds, page.blocks]);

  const changeCount = addGroups.length + updates.length;

  if (changeCount === 0) {
    return null;
  }

  return (
    <div
      aria-label="Agent preview"
      className="pointer-events-none absolute inset-0 z-30"
    >
      {updates.map(({ element }) => (
        <div
          key={`update-${element.id}`}
          className="absolute"
          style={{
            left: element.x,
            top: element.y,
            width: element.width,
            height: element.height,
          }}
        >
          <span className="absolute -top-5 left-0 inline-flex items-center gap-1 rounded-full border border-dashed border-violet-400 bg-white/95 px-1.5 py-0.5 text-[9px] font-semibold tracking-wide text-violet-700 uppercase shadow-sm">
            <HugeiconsIcon icon={Tick02Icon} size={9} strokeWidth={2.4} />
            Updated
          </span>
          <div className="absolute inset-0 rounded-sm border border-dashed border-violet-400/90 bg-white/95">
            <ReadOnlyElement element={element} />
          </div>
        </div>
      ))}

      {addGroups.map((group) => (
        <div
          key={group.key}
          className="absolute"
          style={{
            left: group.x,
            top: group.y,
            width: group.width,
            height: group.height,
          }}
        >
          <span className="absolute -top-5 left-0 inline-flex items-center gap-1 rounded-full border border-violet-400 bg-violet-600 px-1.5 py-0.5 text-[9px] font-semibold tracking-wide text-white uppercase shadow-sm">
            New
          </span>
          <div className="absolute -inset-1 rounded-md border border-dashed border-violet-500/80 bg-violet-500/[0.035]" />
          <div className="relative h-full w-full">
            {group.elements.map((element) => (
              <div
                key={element.id}
                className="absolute"
                style={{
                  left: element.x - group.x,
                  top: element.y - group.y,
                  width: element.width,
                  height: element.height,
                }}
              >
                <ReadOnlyElement element={element} />
              </div>
            ))}
          </div>
        </div>
      ))}

      <div className="pointer-events-auto absolute bottom-4 left-1/2 z-40 -translate-x-1/2">
        <div className="flex items-center gap-2 rounded-full border border-violet-300/80 bg-white/95 px-2 py-1.5 shadow-[0_18px_40px_-20px_rgba(76,29,149,0.55)] ring-1 ring-violet-500/10 backdrop-blur">
          <span className="pl-2 text-[10px] font-semibold text-violet-700">
            {changeCount} change{changeCount === 1 ? "" : "s"} ready
          </span>
          <button
            type="button"
            onClick={onDiscard}
            className="inline-flex h-7 items-center gap-1 rounded-full px-2 text-[10px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
          >
            <HugeiconsIcon icon={Delete02Icon} size={12} strokeWidth={1.9} />
            Discard
          </button>
          <button
            type="button"
            onClick={onKeep}
            className="inline-flex h-7 items-center gap-1 rounded-full bg-violet-600 px-2.5 text-[10px] font-semibold text-white shadow-sm transition-colors hover:bg-violet-700"
          >
            <HugeiconsIcon
              icon={CheckmarkCircle02Icon}
              size={12}
              strokeWidth={2}
            />
            Keep
          </button>
        </div>
      </div>
    </div>
  );
}

function ReadOnlyElement({ element }: { element: PageElement }) {
  switch (element.type) {
    case "text":
      return <PreviewText element={element} />;

    case "sticky":
      return <PreviewSticky element={element} />;

    case "shape":
      return <PreviewShape element={element} />;

    case "stroke":
      return <PreviewStroke element={element} />;

    case "image":
      return <PreviewImage element={element} />;

    case "file":
      return <PreviewFile element={element} />;

    case "table":
      return <PreviewTable element={element} />;

    case "link":
      return <PreviewLink element={element} />;

    case "code":
      return <PreviewCode element={element} />;

    case "equation":
      return <PreviewEquation element={element} />;

    case "list":
      return <PreviewList element={element} />;

    case "quicknote":
      return <PreviewQuickNote element={element} />;

    default:
      return (
        <div className="flex h-full w-full items-center justify-center rounded-md border border-dashed border-slate-300 bg-white/80 text-[10px] text-slate-400">
          {ELEMENT_TYPE_LABELS[element.type] ?? "Element"}
        </div>
      );
  }
}

function PreviewText({ element }: { element: PageElement }) {
  const lineHeight = element.data.lineHeight;

  return (
    <div
      className={cn(
        "flex h-full w-full items-start overflow-hidden px-2 leading-snug break-words whitespace-pre-wrap text-slate-800",
        lineHeight ? "py-0" : "py-1.5",
      )}
      style={{
        fontSize: element.data.fontSize ?? 18,
        lineHeight: lineHeight ? `${lineHeight}px` : undefined,
        textAlign: element.data.align ?? "left",
        fontFamily: textFontStack(element.data.fontFamily),
      }}
    >
      {element.data.text || "…"}
    </div>
  );
}

function PreviewQuickNote({ element }: { element: PageElement }) {
  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-[10px] border border-violet-200/80 bg-gradient-to-br from-[#fbf7ff] via-[#fffefb] to-[#fff8ea] px-3 py-2 shadow-[0_14px_30px_-24px_rgba(76,29,149,0.55)]">
      <span className="mb-1 text-[8px] font-semibold tracking-[0.16em] text-violet-600 uppercase">
        AI quicknote
      </span>
      <div className="min-h-0 flex-1 overflow-hidden text-[12px] leading-snug break-words whitespace-pre-wrap text-slate-700">
        {element.data.text || "…"}
      </div>
    </div>
  );
}

function PreviewSticky({ element }: { element: PageElement }) {
  const color =
    STICKY_COLORS.find((item) => item.id === element.data.color) ??
    STICKY_COLORS[0];

  return (
    <div
      className={cn(
        "flex h-full w-full flex-col overflow-hidden rounded-[6px] border shadow-[0_14px_30px_-22px_rgba(15,23,42,0.55)]",
        color.surface,
        color.border,
      )}
    >
      <span
        aria-hidden="true"
        className={cn("h-1.5 w-full shrink-0 opacity-80", color.dot)}
      />
      <div
        className={cn(
          "h-full w-full overflow-hidden px-3 py-2.5 text-[14px] leading-relaxed break-words whitespace-pre-wrap",
          color.text,
        )}
        style={{ fontFamily: textFontStack(element.data.fontFamily) }}
      >
        {element.data.text || "…"}
      </div>
    </div>
  );
}

function PreviewShape({ element }: { element: PageElement }) {
  const kind = element.data.shapeKind ?? "rectangle";
  const stroke = element.data.stroke ?? "#7c3aed";
  const fill = element.data.fill ?? "transparent";
  const strokeWidth = element.data.strokeWidth ?? 2;

  if (kind === "line" || kind === "arrow") {
    const markerId = `preview-arrow-${element.id.replace(/[^a-zA-Z0-9_-]/g, "")}`;

    return (
      <svg
        className="h-full w-full overflow-visible"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {kind === "arrow" ? (
          <defs>
            <marker
              id={markerId}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5"
              markerHeight="5"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill={stroke} />
            </marker>
          </defs>
        ) : null}
        <line
          x1={element.data.startX ?? 1}
          y1={element.data.startY ?? 99}
          x2={element.data.endX ?? 99}
          y2={element.data.endY ?? 1}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
          markerEnd={kind === "arrow" ? `url(#${markerId})` : undefined}
        />
      </svg>
    );
  }

  return (
    <div
      className={cn(
        "h-full w-full",
        kind === "ellipse" ? "rounded-full" : "rounded-[3px]",
      )}
      style={{
        borderStyle: "solid",
        borderColor: stroke,
        borderWidth: strokeWidth,
        backgroundColor: fill,
      }}
    />
  );
}

function PreviewStroke({ element }: { element: PageElement }) {
  const points = fromStrokePoints(element.data.points);

  if (points.length === 0) {
    return null;
  }

  return (
    <StrokeArtwork
      points={points}
      tool={element.data.strokeTool ?? "pen"}
      color={element.data.color ?? "#1e293b"}
      strokeWidth={element.data.width ?? 3}
      opacity={element.data.opacity ?? 1}
      erasures={element.data.erasures}
      width={element.width}
      height={element.height}
    />
  );
}

function PreviewImage({ element }: { element: PageElement }) {
  const url = safeHttpUrl(element.data.url);

  if (!url) {
    return (
      <div className="flex h-full w-full items-center justify-center rounded-md border border-dashed border-slate-300 bg-white/70 text-[10px] text-slate-400">
        Image
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={element.data.name ?? "Notebook image"}
      className="h-full w-full rounded-[3px] object-contain"
    />
  );
}

function PreviewFile({ element }: { element: PageElement }) {
  return (
    <div className="flex h-full w-full items-center gap-3 overflow-hidden rounded-lg border border-slate-200 bg-white/95 px-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-violet-50 text-violet-600">
        <HugeiconsIcon icon={FileAttachmentIcon} size={20} strokeWidth={1.6} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[12px] font-medium text-slate-700">
          {element.data.name || "File"}
        </p>
        <p className="mt-0.5 text-[10px] text-slate-400">
          {formatBytes(element.data.size ?? 0)}
        </p>
      </div>
    </div>
  );
}

function PreviewTable({ element }: { element: PageElement }) {
  const rows = element.data.rows ?? [];

  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-md border border-slate-200 bg-white/95">
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full table-fixed border-collapse text-left">
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr
                key={rowIndex}
                className={rowIndex === 0 ? "bg-slate-50/90" : undefined}
              >
                {row.map((cell, cellIndex) => (
                  <td
                    key={cellIndex}
                    className="border-r border-b border-slate-200 px-2 py-1.5 text-[11px] break-words text-slate-700 last:border-r-0"
                  >
                    <span
                      className={cn(
                        rowIndex === 0 && "font-semibold text-slate-800",
                      )}
                    >
                      {cell || "\u00a0"}
                    </span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PreviewList({ element }: { element: PageElement }) {
  const items = element.data.items ?? [];
  const listKind = element.data.listKind ?? "bullet";

  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-md bg-white/80 p-2">
      <div className="min-h-0 flex-1 space-y-0.5 overflow-auto">
        {items.map((item, index) => (
          <div key={item.id} className="flex items-start gap-1.5">
            {listKind === "checklist" ? (
              <span
                className={cn(
                  "mt-0.5 flex size-3.5 shrink-0 items-center justify-center rounded-[3px] border",
                  item.checked
                    ? "border-violet-500 bg-violet-500 text-white"
                    : "border-slate-300 bg-white",
                )}
              >
                {item.checked ? (
                  <svg viewBox="0 0 10 10" className="size-2.5" aria-hidden="true">
                    <path
                      d="M2 5.2 4 7.2 8 2.8"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                ) : null}
              </span>
            ) : listKind === "ordered" ? (
              <span className="w-4 shrink-0 text-right text-[11px] text-slate-400 tabular-nums">
                {index + 1}.
              </span>
            ) : (
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-slate-400" />
            )}
            <span
              className={cn(
                "text-[12px] leading-relaxed break-words text-slate-700",
                item.checked && "text-slate-400 line-through",
              )}
              style={{ fontFamily: textFontStack(element.data.fontFamily) }}
            >
              {item.text || "\u00a0"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function PreviewCode({ element }: { element: PageElement }) {
  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-lg bg-[#0f172a] text-slate-200">
      <div className="flex h-7 shrink-0 items-center border-b border-white/10 px-2.5">
        <span className="text-[9px] font-semibold tracking-[0.18em] text-slate-400 uppercase">
          {element.data.language ?? "text"}
        </span>
      </div>
      <pre className="min-h-0 flex-1 overflow-auto p-3 font-mono text-[11px] leading-relaxed break-words whitespace-pre-wrap">
        <code>{element.data.text || "// Empty code block"}</code>
      </pre>
    </div>
  );
}

function PreviewEquation({ element }: { element: PageElement }) {
  const expression = element.data.expression ?? "";
  const html = useMemo(() => {
    if (!expression.trim()) {
      return "";
    }

    try {
      return katex.renderToString(expression, {
        throwOnError: false,
        displayMode: true,
        strict: "ignore",
      });
    } catch {
      return "";
    }
  }, [expression]);

  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-lg border border-slate-200 bg-white/95 p-2">
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto px-1 text-slate-800 [&_.katex]:text-[clamp(13px,3vw,22px)]">
        {html ? (
          <div dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <span className="text-[11px] text-slate-400 italic">
            {expression || "Equation"}
          </span>
        )}
      </div>
    </div>
  );
}

function PreviewLink({ element }: { element: PageElement }) {
  const url = safeHttpUrl(element.data.url);
  const preview = getLinkPreview(element.data.url);

  if (!url) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-slate-50/60 text-slate-400">
        <HugeiconsIcon icon={Link01Icon} size={20} strokeWidth={1.6} />
        <span className="text-[11px]">Link</span>
      </div>
    );
  }

  if (preview?.kind === "image") {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={preview.url}
        alt="Link preview"
        className="h-full w-full rounded-lg object-cover"
      />
    );
  }

  let host = url;

  try {
    host = new URL(url).hostname.replace(/^www\./, "");
  } catch {
    // Keep the URL as the label fallback.
  }

  const label =
    preview && "label" in preview && preview.label ? preview.label : url;

  return (
    <div className="flex h-full w-full flex-col justify-between gap-2 rounded-lg border border-slate-200 bg-white/95 p-3">
      <span className="truncate text-[10px] font-medium text-slate-400">
        {host}
      </span>
      <p className="line-clamp-3 text-[12px] leading-snug font-medium break-words text-slate-700">
        {label}
      </p>
      <span className="truncate text-[10px] text-slate-400">{url}</span>
    </div>
  );
}
