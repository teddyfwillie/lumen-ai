"use client";

/* eslint-disable @next/next/no-img-element */

import { useId, useMemo, type ReactNode } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  AiSparklesIcon,
  Copy01Icon,
  Download01Icon,
  ExternalLinkIcon,
  FileAttachmentIcon,
  Image01Icon,
  Link01Icon,
  MinusSignIcon,
  PlayIcon,
  PlusSignIcon,
} from "@hugeicons/core-free-icons";
import katex from "katex";

import {
  formatBytes,
  getFaviconUrl,
  getLinkPreview,
  getVimeoThumbnail,
  getYoutubeThumbnail,
  LIST_KINDS,
  safeHttpUrl,
  STICKY_COLORS,
  textFontStack,
  type ElementData,
  type ElementItem,
  type PageElement,
  type ShapeKind,
} from "@/lib/notebook-elements";
import { fromStrokePoints } from "@/lib/drawing";
import { StrokeArtwork } from "@/components/notebooks/workspace/stroke-render";
import { cn } from "@/lib/utils";

type ElementContentProps = {
  element: PageElement;
  editing: boolean;
  onChangeData: (patch: Partial<ElementData>) => void;
  onBeginHistory: () => void;
  onStopEditing: () => void;
};

export function ElementContent({
  element,
  editing,
  onChangeData,
  onBeginHistory,
  onStopEditing,
}: ElementContentProps) {
  switch (element.type) {
    case "text":
      return (
        <TextContent
          element={element}
          editing={editing}
          onChangeData={onChangeData}
          onBeginHistory={onBeginHistory}
          onStopEditing={onStopEditing}
        />
      );
    case "sticky":
      return (
        <StickyContent
          element={element}
          editing={editing}
          onChangeData={onChangeData}
          onBeginHistory={onBeginHistory}
          onStopEditing={onStopEditing}
        />
      );
    case "shape":
      return <ShapeContent element={element} />;
    case "stroke":
      return <StrokeContent element={element} />;
    case "image":
      return <ImageContent element={element} />;
    case "file":
      return <FileContent element={element} />;
    case "table":
      return (
        <TableContent
          element={element}
          onChangeData={onChangeData}
          onBeginHistory={onBeginHistory}
        />
      );
    case "link":
      return (
        <LinkContent
          element={element}
          editing={editing}
          onChangeData={onChangeData}
          onBeginHistory={onBeginHistory}
        />
      );
    case "code":
      return (
        <CodeContent
          element={element}
          editing={editing}
          onChangeData={onChangeData}
          onBeginHistory={onBeginHistory}
          onStopEditing={onStopEditing}
        />
      );
    case "equation":
      return (
        <EquationContent
          element={element}
          editing={editing}
          onChangeData={onChangeData}
          onBeginHistory={onBeginHistory}
          onStopEditing={onStopEditing}
        />
      );
    case "list":
      return (
        <ListContent
          element={element}
          onChangeData={onChangeData}
          onBeginHistory={onBeginHistory}
        />
      );
    case "quicknote":
      return (
        <QuickNoteContent
          element={element}
          editing={editing}
          onChangeData={onChangeData}
          onBeginHistory={onBeginHistory}
          onStopEditing={onStopEditing}
        />
      );
    default:
      return null;
  }
}

function TextContent({
  element,
  editing,
  onChangeData,
  onBeginHistory,
  onStopEditing,
}: ElementContentProps) {
  const text = element.data.text ?? "";
  const fontSize = element.data.fontSize ?? 18;
  const lineHeight = element.data.lineHeight;
  const textStyle = {
    fontSize,
    lineHeight: lineHeight ? `${lineHeight}px` : undefined,
    textAlign: element.data.align ?? "left",
    fontFamily: textFontStack(element.data.fontFamily),
  } as const;

  if (editing) {
    return (
      <textarea
        data-no-drag
        autoFocus
        value={text}
        placeholder="Type something…"
        onFocus={onBeginHistory}
        onChange={(event) => onChangeData({ text: event.target.value })}
        onBlur={onStopEditing}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.currentTarget.blur();
          }
        }}
        style={textStyle}
        className={cn(
          "h-full w-full resize-none rounded-md border border-violet-300/70 bg-white/95 px-2 leading-snug text-slate-800 shadow-sm outline-none placeholder:text-slate-300",
          lineHeight ? "py-0" : "py-1.5",
        )}
      />
    );
  }

  return (
    <div
      style={textStyle}
      className={cn(
        "flex h-full w-full items-start overflow-hidden px-2 leading-snug break-words whitespace-pre-wrap text-slate-800",
        lineHeight ? "py-0" : "py-1.5",
        !text && "text-slate-300 italic",
      )}
    >
      {text || "Type something…"}
    </div>
  );
}

function StickyContent({
  element,
  editing,
  onChangeData,
  onBeginHistory,
  onStopEditing,
}: ElementContentProps) {
  const color =
    STICKY_COLORS.find((item) => item.id === element.data.color) ??
    STICKY_COLORS[0];
  const text = element.data.text ?? "";
  const fontStyle = { fontFamily: textFontStack(element.data.fontFamily) };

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
      {editing ? (
        <textarea
          data-no-drag
          autoFocus
          value={text}
          placeholder="Write a note…"
          onFocus={onBeginHistory}
          onChange={(event) => onChangeData({ text: event.target.value })}
          onBlur={onStopEditing}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.currentTarget.blur();
            }
          }}
          style={fontStyle}
          className={cn(
            "h-full w-full resize-none bg-transparent px-3 py-2.5 text-[14px] leading-relaxed break-words outline-none placeholder:opacity-50",
            color.text,
          )}
        />
      ) : (
        <div
          style={fontStyle}
          className={cn(
            "h-full w-full overflow-hidden px-3 py-2.5 text-[14px] leading-relaxed break-words whitespace-pre-wrap",
            color.text,
            !text && "opacity-55 italic",
          )}
        >
          {text || "Write a note…"}
        </div>
      )}
    </div>
  );
}

function QuickNoteContent({
  element,
  editing,
  onChangeData,
  onBeginHistory,
  onStopEditing,
}: ElementContentProps) {
  const text = element.data.text ?? "";
  const sourceLabel = element.data.sourceLabel;

  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-[10px] border border-violet-200/80 bg-gradient-to-br from-[#fbf7ff] via-[#fffefb] to-[#fff8ea] shadow-[0_14px_30px_-24px_rgba(76,29,149,0.55)] dark:border-violet-400/25 dark:from-violet-950/40 dark:via-[#1c1917] dark:to-[#231d16]">
      <div className="flex h-7 shrink-0 items-center gap-1.5 border-b border-violet-200/60 px-2.5 dark:border-violet-400/20">
        <span className="flex size-[18px] items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white shadow-sm">
          <HugeiconsIcon icon={AiSparklesIcon} size={10} strokeWidth={2} />
        </span>
        <span className="text-[9px] font-semibold tracking-[0.16em] text-violet-600 uppercase dark:text-violet-300">
          AI quicknote
        </span>
        {sourceLabel ? (
          <span className="ml-auto min-w-0 truncate text-[9px] text-violet-500/70 dark:text-violet-300/60">
            {sourceLabel}
          </span>
        ) : null}
      </div>

      {editing ? (
        <textarea
          data-no-drag
          autoFocus
          value={text}
          placeholder="Add a quick explanation…"
          onFocus={onBeginHistory}
          onChange={(event) => onChangeData({ text: event.target.value })}
          onBlur={onStopEditing}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.currentTarget.blur();
            }
          }}
          className="h-full w-full resize-none bg-transparent px-3 py-2 text-[12.5px] leading-relaxed break-words text-slate-700 outline-none placeholder:text-slate-400 dark:text-slate-200 dark:placeholder:text-slate-500"
        />
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2 text-[12.5px] leading-relaxed break-words whitespace-pre-wrap text-slate-700 select-text dark:text-slate-200">
          {text || (
            <span className="text-slate-400 italic dark:text-slate-500">
              No explanation yet — double-click to write one.
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function StrokeContent({ element }: { element: PageElement }) {
  const tool = element.data.strokeTool ?? "pen";
  const points = fromStrokePoints(element.data.points);

  if (points.length === 0) {
    return null;
  }

  return (
    <StrokeArtwork
      points={points}
      tool={tool}
      color={element.data.color ?? "#1e293b"}
      strokeWidth={element.data.width ?? 3}
      opacity={element.data.opacity ?? 1}
      erasures={element.data.erasures}
      width={element.width}
      height={element.height}
    />
  );
}

function ShapeContent({ element }: { element: PageElement }) {
  const kind: ShapeKind = element.data.shapeKind ?? "rectangle";
  const stroke = element.data.stroke ?? "#7c3aed";
  const fill = element.data.fill ?? "transparent";
  const strokeWidth = element.data.strokeWidth ?? 2;

  if (kind === "line" || kind === "arrow") {
    return (
      <LineShape
        kind={kind}
        stroke={stroke}
        strokeWidth={strokeWidth}
        startX={element.data.startX}
        startY={element.data.startY}
        endX={element.data.endX}
        endY={element.data.endY}
      />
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

function LineShape({
  kind,
  stroke,
  strokeWidth,
  startX,
  startY,
  endX,
  endY,
}: {
  kind: "line" | "arrow";
  stroke: string;
  strokeWidth: number;
  startX?: number;
  startY?: number;
  endX?: number;
  endY?: number;
}) {
  const rawId = useId();
  const markerId = `arrow-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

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
        x1={startX ?? 1}
        y1={startY ?? 99}
        x2={endX ?? 99}
        y2={endY ?? 1}
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        markerEnd={kind === "arrow" ? `url(#${markerId})` : undefined}
      />
    </svg>
  );
}

function ImageContent({ element }: { element: PageElement }) {
  const url = safeHttpUrl(element.data.url);

  if (!url) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 rounded-md border border-dashed border-slate-300 bg-white/70 text-slate-400">
        <HugeiconsIcon icon={Image01Icon} size={22} strokeWidth={1.6} />
        <span className="text-[11px]">Image</span>
      </div>
    );
  }

  return (
    <img
      src={url}
      alt={element.data.name ?? "Notebook image"}
      draggable={false}
      className="h-full w-full rounded-[3px] object-contain"
    />
  );
}

function FileContent({ element }: { element: PageElement }) {
  const url = safeHttpUrl(element.data.url);
  const name = element.data.name || "File";
  const size = element.data.size ?? 0;

  return (
    <div
      data-no-drag
      className="flex h-full w-full items-center gap-3 overflow-hidden rounded-lg border border-slate-200 bg-white/95 px-3 shadow-[0_10px_24px_-22px_rgba(15,23,42,0.55)]"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-violet-50 text-violet-600">
        <HugeiconsIcon icon={FileAttachmentIcon} size={20} strokeWidth={1.6} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[12px] font-medium text-slate-700">{name}</p>
        <p className="mt-0.5 text-[10px] text-slate-400">
          {formatBytes(size)}
          {element.data.contentType ? ` · ${element.data.contentType}` : ""}
        </p>
      </div>
      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noreferrer noopener"
          download={name}
          aria-label={`Download ${name}`}
          className="flex size-8 shrink-0 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
        >
          <HugeiconsIcon icon={Download01Icon} size={16} strokeWidth={1.8} />
        </a>
      ) : (
        <span className="text-[10px] text-slate-300">No file</span>
      )}
    </div>
  );
}

const EMPTY_TABLE = [
  ["", "", ""],
  ["", "", ""],
  ["", "", ""],
];

function TableContent({
  element,
  onChangeData,
  onBeginHistory,
}: {
  element: PageElement;
  onChangeData: (patch: Partial<ElementData>) => void;
  onBeginHistory: () => void;
}) {
  const rows = element.data.rows?.length ? element.data.rows : EMPTY_TABLE;

  function updateCell(rowIndex: number, cellIndex: number, value: string) {
    const next = rows.map((row, r) =>
      r === rowIndex ? row.map((cell, c) => (c === cellIndex ? value : cell)) : row,
    );
    onChangeData({ rows: next });
  }

  function addRow() {
    const width = rows[0]?.length ?? 3;
    onChangeData({ rows: [...rows, Array.from({ length: width }, () => "")] });
  }

  function addColumn() {
    onChangeData({ rows: rows.map((row) => [...row, ""]) });
  }

  return (
    <div
      data-no-drag
      className="flex h-full w-full flex-col overflow-hidden rounded-md border border-slate-200 bg-white/95"
    >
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
                    className="border-r border-b border-slate-200 last:border-r-0"
                  >
                    <input
                      value={cell}
                      onFocus={onBeginHistory}
                      onChange={(event) =>
                        updateCell(rowIndex, cellIndex, event.target.value)
                      }
                      aria-label={`Table cell ${rowIndex + 1}-${cellIndex + 1}`}
                      className={cn(
                        "h-9 w-full bg-transparent px-2 text-[11px] text-slate-700 outline-none focus:bg-violet-50/60",
                        rowIndex === 0 && "font-semibold text-slate-800",
                      )}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex shrink-0 items-center gap-1 border-t border-slate-200 bg-slate-50/70 px-1.5 py-1">
        <TableAction onClick={addRow} label="Add row">
          <HugeiconsIcon icon={PlusSignIcon} size={11} strokeWidth={2} />
          Row
        </TableAction>
        <TableAction onClick={addColumn} label="Add column">
          <HugeiconsIcon icon={PlusSignIcon} size={11} strokeWidth={2} />
          Column
        </TableAction>
      </div>
    </div>
  );
}

function TableAction({
  onClick,
  label,
  children,
}: {
  onClick: () => void;
  label: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="inline-flex h-6 items-center gap-0.5 rounded px-1.5 text-[9px] font-medium text-slate-500 transition-colors hover:bg-white hover:text-slate-800"
    >
      {children}
    </button>
  );
}

function ListContent({
  element,
  onChangeData,
  onBeginHistory,
}: {
  element: PageElement;
  onChangeData: (patch: Partial<ElementData>) => void;
  onBeginHistory: () => void;
}) {
  const listKind =
    element.data.listKind ?? (LIST_KINDS[0].id as "bullet" | "ordered" | "checklist");
  const items: ElementItem[] = element.data.items ?? [];

  function updateItem(id: string, patch: Partial<ElementItem>) {
    onChangeData({
      items: items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    });
  }

  function removeItem(id: string) {
    const next = items.filter((item) => item.id !== id);
    onChangeData({ items: next.length > 0 ? next : items });
  }

  function addItem() {
    onChangeData({
      items: [
        ...items,
        {
          id:
            typeof crypto !== "undefined" && "randomUUID" in crypto
              ? crypto.randomUUID()
              : `item-${Date.now().toString(36)}`,
          text: "",
          checked: false,
        },
      ],
    });
  }

  return (
    <div
      data-no-drag
      className="flex h-full w-full flex-col overflow-hidden rounded-md bg-white/80 p-2"
    >
      <div className="min-h-0 flex-1 space-y-0.5 overflow-auto">
        {items.map((item, index) => (
          <div key={item.id} className="group/list-item flex items-center gap-1.5">
            {listKind === "checklist" ? (
              <button
                type="button"
                aria-label={item.checked ? "Mark unchecked" : "Mark checked"}
                aria-pressed={Boolean(item.checked)}
                onClick={() => updateItem(item.id, { checked: !item.checked })}
                className={cn(
                  "flex size-3.5 shrink-0 items-center justify-center rounded-[3px] border transition-colors",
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
              </button>
            ) : listKind === "ordered" ? (
              <span className="w-4 shrink-0 text-right text-[11px] text-slate-400 tabular-nums">
                {index + 1}.
              </span>
            ) : (
              <span className="size-1.5 shrink-0 rounded-full bg-slate-400" />
            )}

            <input
              value={item.text}
              onFocus={onBeginHistory}
              onChange={(event) =>
                updateItem(item.id, { text: event.target.value })
              }
              placeholder="List item"
              aria-label={`List item ${index + 1}`}
              style={{ fontFamily: textFontStack(element.data.fontFamily) }}
              className={cn(
                "h-6 min-w-0 flex-1 bg-transparent text-[12px] text-slate-700 outline-none placeholder:text-slate-300",
                item.checked && "text-slate-400 line-through",
              )}
            />

            <button
              type="button"
              aria-label="Remove item"
              onClick={() => removeItem(item.id)}
              className="flex size-5 shrink-0 items-center justify-center rounded text-slate-300 opacity-0 transition-opacity group-hover/list-item:opacity-100 hover:text-rose-500"
            >
              <HugeiconsIcon icon={MinusSignIcon} size={11} strokeWidth={2} />
            </button>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={addItem}
        className="mt-1 inline-flex h-6 shrink-0 items-center gap-1 self-start rounded px-1.5 text-[10px] font-medium text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
      >
        <HugeiconsIcon icon={PlusSignIcon} size={10} strokeWidth={2} />
        Add item
      </button>
    </div>
  );
}

function LinkContent({
  element,
  editing,
  onChangeData,
  onBeginHistory,
}: {
  element: PageElement;
  editing: boolean;
  onChangeData: (patch: Partial<ElementData>) => void;
  onBeginHistory: () => void;
}) {
  const preview = getLinkPreview(element.data.url);

  return (
    <div className="flex h-full w-full flex-col gap-1.5 rounded-lg border border-slate-200 bg-white/95 p-2 shadow-[0_12px_28px_-24px_rgba(15,23,42,0.5)]">
      {editing ? (
        <input
          data-no-drag
          autoFocus
          type="url"
          value={element.data.url ?? ""}
          placeholder="https://example.com"
          onFocus={onBeginHistory}
          onChange={(event) => onChangeData({ url: event.target.value })}
          className="h-7 w-full shrink-0 rounded border border-violet-300/70 bg-white px-2 text-[11px] text-slate-700 outline-none placeholder:text-slate-300"
        />
      ) : null}

      <div className="min-h-0 flex-1 overflow-hidden rounded-md">
        {preview ? (
          <LinkPreview preview={preview} />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 rounded-md border border-dashed border-slate-300 bg-slate-50/60 text-slate-400">
            <HugeiconsIcon icon={Link01Icon} size={20} strokeWidth={1.6} />
            <span className="text-[11px]">Double-click to paste a link</span>
          </div>
        )}
      </div>
    </div>
  );
}

function LinkPreview({
  preview,
}: {
  preview: NonNullable<ReturnType<typeof getLinkPreview>>;
}) {
  if (preview.kind === "image") {
    return (
      <a
        href={preview.url}
        target="_blank"
        rel="noreferrer noopener"
        data-no-drag
        className="block h-full w-full"
      >
        <img
          src={preview.url}
          alt="Link preview"
          draggable={false}
          className="h-full w-full object-cover"
        />
      </a>
    );
  }

  if (preview.kind === "video") {
    return (
      <video
        data-no-drag
        src={preview.url}
        controls
        muted
        playsInline
        className="h-full w-full bg-black object-contain"
      />
    );
  }

  if (preview.kind === "youtube" || preview.kind === "vimeo") {
    const thumbnail =
      preview.kind === "youtube"
        ? getYoutubeThumbnail(preview.id)
        : getVimeoThumbnail(preview.id);

    return (
      <a
        href={preview.url}
        target="_blank"
        rel="noreferrer noopener"
        data-no-drag
        className="group/link relative block h-full w-full overflow-hidden bg-slate-900"
      >
        <img
          src={thumbnail}
          alt="Video preview"
          draggable={false}
          className="h-full w-full object-cover opacity-90 transition-opacity group-hover/link:opacity-100"
        />
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex size-11 items-center justify-center rounded-full bg-black/60 text-white shadow-lg backdrop-blur-sm transition-transform group-hover/link:scale-105">
            <HugeiconsIcon icon={PlayIcon} size={18} strokeWidth={1.8} />
          </span>
        </span>
        <span className="absolute right-2 bottom-2 rounded-full bg-black/60 px-2 py-0.5 text-[9px] font-semibold tracking-wide text-white/90 uppercase">
          {preview.kind}
        </span>
      </a>
    );
  }

  return (
    <a
      href={preview.url}
      target="_blank"
      rel="noreferrer noopener"
      data-no-drag
      className="group/link flex h-full w-full flex-col justify-between gap-2 p-3"
    >
      <div className="flex items-center gap-2">
        <img
          src={getFaviconUrl(preview.host)}
          alt=""
          draggable={false}
          className="size-5 shrink-0 rounded-sm"
        />
        <span className="min-w-0 flex-1 truncate text-[10px] font-medium text-slate-400">
          {preview.host}
        </span>
        <HugeiconsIcon
          icon={ExternalLinkIcon}
          size={13}
          strokeWidth={1.8}
          className="shrink-0 text-slate-300 transition-colors group-hover/link:text-violet-500"
        />
      </div>
      <p className="line-clamp-2 text-[13px] leading-snug font-medium text-slate-700">
        {preview.label}
      </p>
      <p className="truncate text-[10px] text-slate-400">{preview.url}</p>
    </a>
  );
}

function CodeContent({
  element,
  editing,
  onChangeData,
  onBeginHistory,
  onStopEditing,
}: ElementContentProps) {
  const code = element.data.text ?? "";
  const language = element.data.language ?? "ts";

  if (editing) {
    return (
      <div className="flex h-full w-full flex-col overflow-hidden rounded-lg bg-[#0f172a] text-slate-200">
        <div className="flex h-7 shrink-0 items-center justify-between border-b border-white/10 px-2.5">
          <span className="text-[9px] font-semibold tracking-[0.18em] text-slate-400 uppercase">
            {language}
          </span>
          <span className="text-[9px] text-slate-500">esc to finish</span>
        </div>
        <textarea
          data-no-drag
          autoFocus
          value={code}
          placeholder="// Write some code"
          spellCheck={false}
          onFocus={onBeginHistory}
          onChange={(event) => onChangeData({ text: event.target.value })}
          onBlur={onStopEditing}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.currentTarget.blur();
            }
          }}
          className="h-full w-full resize-none bg-transparent p-3 font-mono text-[11px] leading-relaxed text-slate-200 outline-none placeholder:text-slate-600"
        />
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-lg bg-[#0f172a] text-slate-200">
      <div className="flex h-7 shrink-0 items-center justify-between border-b border-white/10 px-2.5">
        <span className="text-[9px] font-semibold tracking-[0.18em] text-slate-400 uppercase">
          {language}
        </span>
        <button
          type="button"
          data-no-drag
          aria-label="Copy code"
          onClick={() => {
            if (code) {
              void navigator.clipboard.writeText(code);
            }
          }}
          className="flex size-6 items-center justify-center rounded text-slate-500 transition-colors hover:bg-white/10 hover:text-slate-200"
        >
          <HugeiconsIcon icon={Copy01Icon} size={12} strokeWidth={1.8} />
        </button>
      </div>
      <pre
        data-no-drag
        className="h-full w-full overflow-auto p-3 font-mono text-[11px] leading-relaxed break-words whitespace-pre-wrap"
      >
        <code>{code || "// Empty code block"}</code>
      </pre>
    </div>
  );
}

function EquationContent({
  element,
  editing,
  onChangeData,
  onBeginHistory,
  onStopEditing,
}: ElementContentProps) {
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
      {editing ? (
        <input
          data-no-drag
          autoFocus
          value={expression}
          placeholder="E = mc^2"
          spellCheck={false}
          onFocus={onBeginHistory}
          onChange={(event) => onChangeData({ expression: event.target.value })}
          onBlur={onStopEditing}
          className="mb-1.5 h-7 w-full shrink-0 rounded border border-violet-300/70 bg-white px-2 font-mono text-[11px] text-slate-700 outline-none"
        />
      ) : null}
      <div
        data-no-drag
        className="flex min-h-0 flex-1 items-center justify-center overflow-auto px-1 text-slate-800 [&_.katex]:text-[clamp(13px,3vw,22px)]"
      >
        {html ? (
          <div dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <span className="text-[11px] text-slate-300 italic">
            Double-click to write an equation
          </span>
        )}
      </div>
    </div>
  );
}

export function elementTypeCanEdit(type: PageElement["type"]): boolean {
  return [
    "text",
    "sticky",
    "link",
    "code",
    "equation",
    "table",
    "list",
    "quicknote",
  ].includes(type);
}
