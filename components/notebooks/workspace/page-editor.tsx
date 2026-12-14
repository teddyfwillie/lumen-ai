"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  AiSparklesIcon,
  Cursor01Icon,
  Delete02Icon,
  DragDropVerticalIcon,
} from "@hugeicons/core-free-icons";

import {
  ElementContent,
  elementTypeCanEdit,
} from "@/components/notebooks/workspace/element-content";
import { StrokeArtwork } from "@/components/notebooks/workspace/stroke-render";
import {
  clamp,
  clampElementToPage,
  createPageElement,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  rectsIntersect,
  TEXT_FONTS,
  textFontStack,
  type EditorTool,
  type PageElement,
  type ShapeKind,
  type StickyColor,
  type StrokeErasure,
  type StrokeTool,
  type TextFont,
} from "@/lib/notebook-elements";
import {
  applyErasures,
  distance,
  elementHitsLasso,
  isInkTool,
  isStrokeTool,
  simplifyStroke,
  strokeBounds,
  strokeHitsPoint,
  toStrokePoints,
  type DrawPoint,
  type ToolSettings,
} from "@/lib/drawing";
import { cn } from "@/lib/utils";

type ResizeDirection = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

type Point = { x: number; y: number };

type DraftStroke = {
  tool: StrokeTool;
  color: string;
  strokeWidth: number;
  opacity: number;
  points: DrawPoint[];
};

type Session = {
  cleanup: () => void;
};

type PageEditorProps = {
  pageId: string;
  elements: PageElement[];
  tool: EditorTool;
  shapeKind: ShapeKind;
  stickyColor: StickyColor;
  toolSettings: ToolSettings;
  panMode: boolean;
  selectedIds: string[];
  editingId: string | null;
  onChange: (
    updater: (elements: PageElement[]) => PageElement[],
    options?: { record?: boolean },
  ) => void;
  onBeginHistory: () => void;
  onSelect: (ids: string[], additive?: boolean) => void;
  onStartEditing: (id: string | null) => void;
  onRequestTool: (tool: EditorTool) => void;
  onActivate: () => void;
};

const HANDLE_CLASSES: Record<ResizeDirection, string> = {
  n: "top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 cursor-ns-resize",
  s: "bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2 cursor-ns-resize",
  e: "top-1/2 right-0 translate-x-1/2 -translate-y-1/2 cursor-ew-resize",
  w: "top-1/2 left-0 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize",
  ne: "top-0 right-0 translate-x-1/2 -translate-y-1/2 cursor-nesw-resize",
  nw: "top-0 left-0 -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize",
  se: "bottom-0 right-0 translate-x-1/2 translate-y-1/2 cursor-nwse-resize",
  sw: "bottom-0 left-0 -translate-x-1/2 translate-y-1/2 cursor-nesw-resize",
};

const RESIZE_DIRECTIONS: ResizeDirection[] = [
  "nw",
  "n",
  "ne",
  "e",
  "se",
  "s",
  "sw",
  "w",
];

export function PageEditor({
  pageId,
  elements,
  tool,
  shapeKind,
  stickyColor,
  toolSettings,
  panMode,
  selectedIds,
  editingId,
  onChange,
  onBeginHistory,
  onSelect,
  onStartEditing,
  onRequestTool,
  onActivate,
}: PageEditorProps) {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const sessionRef = useRef<Session | null>(null);
  const [lassoPath, setLassoPath] = useState<DrawPoint[] | null>(null);
  const [draftStroke, setDraftStroke] = useState<DraftStroke | null>(null);
  const [eraserCursor, setEraserCursor] = useState<Point | null>(null);
  const [draftShape, setDraftShape] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const [marquee, setMarquee] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const inkMode = isInkTool(tool);
  const eraserWidth = toolSettings.eraser.width;
  const eraserMode = toolSettings.eraser.mode;

  useEffect(() => {
    return () => {
      sessionRef.current?.cleanup();
    };
  }, []);

  function toPagePoint(clientX: number, clientY: number): Point {
    const surface = surfaceRef.current;

    if (!surface) {
      return { x: 0, y: 0 };
    }

    const rect = surface.getBoundingClientRect();
    const scaleX = PAGE_WIDTH / Math.max(1, rect.width);
    const scaleY = PAGE_HEIGHT / Math.max(1, rect.height);

    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  }

  function beginSession(
    event: ReactPointerEvent,
    onMove: (event: PointerEvent) => void,
    onEnd: (event: PointerEvent) => void,
  ) {
    sessionRef.current?.cleanup();
    const pointerId = event.pointerId;

    function handleMove(pointerEvent: PointerEvent) {
      if (pointerEvent.pointerId !== pointerId) {
        return;
      }

      onMove(pointerEvent);
    }

    function handleEnd(pointerEvent: PointerEvent) {
      if (pointerEvent.pointerId !== pointerId) {
        return;
      }

      cleanup();
      onEnd(pointerEvent);
    }

    function cleanup() {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleEnd);
      window.removeEventListener("pointercancel", handleEnd);
      sessionRef.current = null;
    }

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleEnd);
    window.addEventListener("pointercancel", handleEnd);
    sessionRef.current = { cleanup };
  }

  function nextZIndex(): number {
    return elements.reduce((max, element) => Math.max(max, element.zIndex), 0) + 1;
  }

  function addElement(element: PageElement, options?: { edit?: boolean }) {
    onChange((current) => [...current, element]);
    onSelect([element.id]);
    onStartEditing(options?.edit ? element.id : null);
    onRequestTool("select");
  }

  function createAtPoint(type: "text" | "sticky", point: Point) {
    const element = clampElementToPage(
      createPageElement(type, {
        x: point.x,
        y: point.y,
        zIndex: nextZIndex(),
        data: type === "sticky" ? { color: stickyColor } : undefined,
      }),
    );

    addElement(element, { edit: true });
  }

  function samplePointer(
    pointerEvent: PointerEvent,
    previous: DrawPoint | undefined,
    previousTime: number,
  ): DrawPoint {
    const raw = toPagePoint(pointerEvent.clientX, pointerEvent.clientY);
    const pointerType = pointerEvent.pointerType;
    let pressure = pointerEvent.pressure;

    if (pointerType === "mouse") {
      const elapsed = Math.max(1, pointerEvent.timeStamp - previousTime);
      const speed = previous ? distance(previous, raw) / elapsed : 0;
      pressure = clamp(0.72 - speed * 0.45, 0.3, 0.72);
    } else if (!Number.isFinite(pressure) || pressure <= 0) {
      pressure = 0.55;
    }

    return {
      x: clamp(raw.x, 0, PAGE_WIDTH),
      y: clamp(raw.y, 0, PAGE_HEIGHT),
      p: clamp(pressure, 0.05, 1),
    };
  }

  function pointerSamples(pointerEvent: PointerEvent): PointerEvent[] {
    if (
      pointerEvent.pointerType === "touch" ||
      typeof pointerEvent.getCoalescedEvents !== "function"
    ) {
      return [pointerEvent];
    }

    const coalesced = pointerEvent.getCoalescedEvents();
    return coalesced.length > 0 ? coalesced : [pointerEvent];
  }

  function commitStroke(
    strokeTool: StrokeTool,
    settings: ToolSettings[StrokeTool],
    points: DrawPoint[],
  ) {
    if (points.length === 0) {
      return;
    }

    const simplified = simplifyStroke(points, 0.7);
    const padding = settings.width / 2 + 3;
    const bounds = strokeBounds(simplified, padding);
    const x = clamp(bounds.x, 0, PAGE_WIDTH - 8);
    const y = clamp(bounds.y, 0, PAGE_HEIGHT - 8);
    const width = clamp(bounds.x + bounds.width - x, 8, PAGE_WIDTH - x);
    const height = clamp(bounds.y + bounds.height - y, 8, PAGE_HEIGHT - y);
    const relative = simplified.map((point) => ({
      ...point,
      x: point.x - x,
      y: point.y - y,
    }));

    const element = createPageElement("stroke", {
      x,
      y,
      width,
      height,
      zIndex: nextZIndex(),
      data: {
        strokeTool,
        color: settings.color,
        width: settings.width,
        opacity: strokeTool === "pen" ? 1 : settings.opacity,
        points: toStrokePoints(relative),
        erasures: [],
      },
    });

    onChange((current) => [...current, element]);
  }

  function startStroke(event: ReactPointerEvent, origin: Point) {
    const strokeTool = tool;

    if (!isStrokeTool(strokeTool)) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    onActivate();
    onStartEditing(null);
    onSelect([]);

    const settings = toolSettings[strokeTool];
    const pressure =
      event.pointerType === "pen"
        ? clamp(event.pressure || 0.5, 0.05, 1)
        : 0.55;
    const points: DrawPoint[] = [
      {
        x: clamp(origin.x, 0, PAGE_WIDTH),
        y: clamp(origin.y, 0, PAGE_HEIGHT),
        p: pressure,
      },
    ];
    let lastTime = event.timeStamp;

    setDraftStroke({
      tool: strokeTool,
      color: settings.color,
      strokeWidth: settings.width,
      opacity: strokeTool === "pen" ? 1 : settings.opacity,
      points: [...points],
    });

    beginSession(
      event,
      (pointerEvent) => {
        let changed = false;

        for (const sample of pointerSamples(pointerEvent)) {
          const point = samplePointer(
            sample,
            points[points.length - 1],
            lastTime,
          );
          lastTime = sample.timeStamp || lastTime;

          if (distance(points[points.length - 1], point) < 0.6) {
            continue;
          }

          points.push(point);
          changed = true;
        }

        if (changed) {
          setDraftStroke((current) =>
            current ? { ...current, points: [...points] } : current,
          );
        }
      },
      () => {
        setDraftStroke(null);
        commitStroke(strokeTool, settings, points);
      },
    );
  }

  function startEraser(event: ReactPointerEvent, origin: Point) {
    event.preventDefault();
    event.stopPropagation();
    onActivate();
    onStartEditing(null);
    onSelect([]);

    const radius = Math.max(3, eraserWidth / 2);
    const targets = elements.filter((element) => element.type === "stroke");

    if (eraserMode === "stroke") {
      const removed = new Set<string>();
      let recorded = false;

      function eraseAt(point: Point) {
        let changed = false;

        for (const element of targets) {
          if (
            !removed.has(element.id) &&
            strokeHitsPoint(element, point, radius)
          ) {
            removed.add(element.id);
            changed = true;
          }
        }

        if (!changed) {
          return;
        }

        if (!recorded) {
          recorded = true;
          onBeginHistory();
        }

        onChange(
          (current) => current.filter((item) => !removed.has(item.id)),
          { record: false },
        );
      }

      eraseAt(origin);

      beginSession(
        event,
        (pointerEvent) => {
          for (const sample of pointerSamples(pointerEvent)) {
            eraseAt(toPagePoint(sample.clientX, sample.clientY));
          }
        },
        () => undefined,
      );

      return;
    }

    // Pixel mode adds erasure holes to any stroke the eraser passes over. The
    // holes live inside the stroke element, so autosave and undo treat a whole
    // erase gesture as one edit.
    const lastHole = new Map<string, StrokeErasure>();
    const batch = new Map<string, StrokeErasure[]>();
    let recorded = false;

    function eraseAt(point: Point) {
      let changed = false;

      for (const element of targets) {
        if (!strokeHitsPoint(element, point, radius)) {
          continue;
        }

        const hole: StrokeErasure = [
          point.x - element.x,
          point.y - element.y,
          radius,
        ];
        const previous = lastHole.get(element.id);

        if (
          previous &&
          Math.hypot(hole[0] - previous[0], hole[1] - previous[1]) < 1.15
        ) {
          continue;
        }

        lastHole.set(element.id, hole);
        const list = batch.get(element.id) ?? [];
        list.push(hole);
        batch.set(element.id, list);
        changed = true;
      }

      if (!changed) {
        return;
      }

      if (!recorded) {
        recorded = true;
        onBeginHistory();
      }

      const pending = new Map(batch);
      batch.clear();

      onChange(
        (current) =>
          current.map((element) => {
            const holes = pending.get(element.id);

            if (!holes) {
              return element;
            }

            return {
              ...element,
              data: {
                ...element.data,
                erasures: applyErasures(element.data.erasures, holes),
              },
            };
          }),
        { record: false },
      );
    }

    eraseAt(origin);

    beginSession(
      event,
      (pointerEvent) => {
        for (const sample of pointerSamples(pointerEvent)) {
          eraseAt(toPagePoint(sample.clientX, sample.clientY));
        }
      },
      () => undefined,
    );
  }

  function startLasso(event: ReactPointerEvent, origin: Point) {
    event.preventDefault();
    event.stopPropagation();
    onStartEditing(null);
    onSelect([]);

    const points: DrawPoint[] = [{ ...origin, p: 0.5 }];
    setLassoPath([...points]);

    beginSession(
      event,
      (pointerEvent) => {
        let changed = false;

        for (const sample of pointerSamples(pointerEvent)) {
          const point = samplePointer(sample, points[points.length - 1], 0);

          if (distance(points[points.length - 1], point) < 1.6) {
            continue;
          }

          points.push(point);
          changed = true;
        }

        if (changed) {
          setLassoPath([...points]);
        }
      },
      () => {
        const ids = elements
          .filter((element) => elementHitsLasso(element, points))
          .map((element) => element.id);

        onSelect(ids);
        onRequestTool("select");
        setLassoPath(null);
      },
    );
  }

  function startShapeDraft(event: ReactPointerEvent, origin: Point) {
    event.preventDefault();
    event.stopPropagation();
    const start = origin;
    let rect = { x: start.x, y: start.y, width: 0, height: 0 };

    setDraftShape(rect);
    onStartEditing(null);

    beginSession(
      event,
      (pointerEvent) => {
        const point = toPagePoint(pointerEvent.clientX, pointerEvent.clientY);
        rect = {
          x: Math.min(start.x, point.x),
          y: Math.min(start.y, point.y),
          width: Math.abs(point.x - start.x),
          height: Math.abs(point.y - start.y),
        };
        setDraftShape(rect);
      },
      () => {
        const tooSmall = rect.width < 12 || rect.height < 12;
        const finalRect = tooSmall
          ? {
              x: clamp(start.x, 0, PAGE_WIDTH - 180),
              y: clamp(start.y, 0, PAGE_HEIGHT - 120),
              width: 180,
              height: 120,
            }
          : rect;

        const element = clampElementToPage(
          createPageElement("shape", {
            ...finalRect,
            zIndex: nextZIndex(),
            data: { shapeKind },
          }),
        );

        addElement(element);
        setDraftShape(null);
      },
    );
  }

  function startAiMarquee(
    event: ReactPointerEvent,
    origin: Point,
  ) {
    event.preventDefault();
    event.stopPropagation();
    onActivate();
    onStartEditing(null);

    const additive = event.shiftKey || event.metaKey || event.ctrlKey;
    const baseIds = additive ? selectedIds : [];

    if (!additive) {
      onSelect([]);
    }

    const start = origin;
    let rect = { x: start.x, y: start.y, width: 0, height: 0 };

    setMarquee(rect);

    beginSession(
      event,
      (pointerEvent) => {
        const point = toPagePoint(pointerEvent.clientX, pointerEvent.clientY);
        rect = {
          x: Math.min(start.x, point.x),
          y: Math.min(start.y, point.y),
          width: Math.abs(point.x - start.x),
          height: Math.abs(point.y - start.y),
        };
        setMarquee(rect);
      },
      () => {
        setMarquee(null);

        if (rect.width < 6 && rect.height < 6) {
          return;
        }

        const merged = [...baseIds];

        for (const element of elements) {
          if (
            rectsIntersect(rect, element) &&
            !merged.includes(element.id)
          ) {
            merged.push(element.id);
          }
        }

        onSelect(merged);
      },
    );
  }

  function handleSurfacePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (panMode || event.button !== 0) {
      return;
    }

    if (
      !inkMode &&
      (event.target as HTMLElement).closest("[data-element-id]")
    ) {
      return;
    }

    onActivate();

    const point = toPagePoint(event.clientX, event.clientY);

    if (tool === "ai") {
      startAiMarquee(event, point);
      return;
    }

    if (isStrokeTool(tool)) {
      startStroke(event, point);
      return;
    }

    if (tool === "eraser") {
      startEraser(event, point);
      return;
    }

    if (tool === "select") {
      event.preventDefault();
      onSelect([]);
      onStartEditing(null);
      return;
    }

    if (tool === "lasso") {
      startLasso(event, point);
      return;
    }

    if (tool === "shape") {
      startShapeDraft(event, point);
      return;
    }

    if (tool === "text" || tool === "sticky") {
      event.preventDefault();
      createAtPoint(tool, point);
    }
  }

  function handleSurfacePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (panMode) {
      setEraserCursor(null);
      return;
    }

    if (tool !== "eraser") {
      if (eraserCursor) {
        setEraserCursor(null);
      }

      return;
    }

    setEraserCursor(toPagePoint(event.clientX, event.clientY));
  }

  function handleElementPointerDown(
    event: ReactPointerEvent<HTMLDivElement>,
    element: PageElement,
  ) {
    if (panMode || event.button !== 0 || inkMode) {
      return;
    }

    onActivate();

    if (tool === "ai") {
      event.preventDefault();
      event.stopPropagation();
      onStartEditing(null);

      const additive = event.shiftKey || event.metaKey || event.ctrlKey;

      if (!additive) {
        onSelect([element.id]);
        return;
      }

      onSelect(
        selectedIds.includes(element.id)
          ? selectedIds.filter((id) => id !== element.id)
          : [...selectedIds, element.id],
      );
      return;
    }

    const target = event.target as HTMLElement;

    const alreadyEditing = editingId === element.id;
    const isInteractive = Boolean(target.closest("[data-no-drag]"));

    if (isInteractive && !alreadyEditing) {
      if (!selectedIds.includes(element.id)) {
        onSelect([element.id]);
      }

      return;
    }

    if (isInteractive && alreadyEditing) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    if (event.detail >= 2 && elementTypeCanEdit(element.type)) {
      onSelect([element.id]);
      onStartEditing(element.id);
      return;
    }

    let ids = selectedIds;

    if (!ids.includes(element.id)) {
      ids =
        event.shiftKey || event.metaKey || event.ctrlKey
          ? [...ids, element.id]
          : [element.id];
      onSelect(ids);
    }

    onStartEditing(null);

    const start = toPagePoint(event.clientX, event.clientY);
    const initial = elements
      .filter((item) => ids.includes(item.id))
      .map((item) => ({
        id: item.id,
        x: item.x,
        y: item.y,
        width: item.width,
        height: item.height,
      }));
    const initialById = new Map(initial.map((item) => [item.id, item]));
    let recorded = false;

    beginSession(
      event,
      (pointerEvent) => {
        const point = toPagePoint(pointerEvent.clientX, pointerEvent.clientY);
        const dx = point.x - start.x;
        const dy = point.y - start.y;

        if (!recorded) {
          recorded = true;
          onBeginHistory();
        }

        onChange(
          (current) =>
            current.map((item) => {
              const origin = initialById.get(item.id);

              if (!origin) {
                return item;
              }

              return clampElementToPage({
                ...item,
                x: origin.x + dx,
                y: origin.y + dy,
              });
            }),
          { record: false },
        );
      },
      () => undefined,
    );
  }

  function handleResizePointerDown(
    event: ReactPointerEvent<HTMLDivElement>,
    direction: ResizeDirection,
  ) {
    if (panMode) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    const element = elements.find((item) => item.id === selectedIds[0]);

    if (!element) {
      return;
    }

    const start = toPagePoint(event.clientX, event.clientY);
    const origin = {
      x: element.x,
      y: element.y,
      width: element.width,
      height: element.height,
    };
    const minSize =
      element.type === "shape"
        ? 16
        : element.type === "stroke"
          ? 8
          : element.type === "text"
            ? 80
            : 64;
    const minWidth =
      element.type === "shape" || element.type === "stroke"
        ? 8
        : Math.min(minSize, 120);
    const minHeight =
      element.type === "shape" || element.type === "stroke"
        ? 8
        : element.type === "text" && element.data.lineHeight
          ? Math.max(8, element.data.lineHeight)
          : Math.min(minSize, 60);
    let recorded = false;

    beginSession(
      event,
      (pointerEvent) => {
        const point = toPagePoint(pointerEvent.clientX, pointerEvent.clientY);
        const dx = point.x - start.x;
        const dy = point.y - start.y;

        if (!recorded) {
          recorded = true;
          onBeginHistory();
        }

        let left = origin.x;
        let top = origin.y;
        let right = origin.x + origin.width;
        let bottom = origin.y + origin.height;

        if (direction.includes("e")) {
          right = origin.x + origin.width + dx;
        }

        if (direction.includes("w")) {
          left = origin.x + dx;
        }

        if (direction.includes("s")) {
          bottom = origin.y + origin.height + dy;
        }

        if (direction.includes("n")) {
          top = origin.y + dy;
        }

        left = clamp(left, 0, PAGE_WIDTH - minWidth);
        right = clamp(right, left + minWidth, PAGE_WIDTH);

        if (right - left < minWidth) {
          if (direction.includes("w")) {
            left = right - minWidth;
          } else {
            right = left + minWidth;
          }
        }

        top = clamp(top, 0, PAGE_HEIGHT - minHeight);
        bottom = clamp(bottom, top + minHeight, PAGE_HEIGHT);

        if (bottom - top < minHeight) {
          if (direction.includes("n")) {
            top = bottom - minHeight;
          } else {
            bottom = top + minHeight;
          }
        }

        const guard = 5;

        if (PAGE_WIDTH - left < guard || PAGE_HEIGHT - top < guard) {
          return;
        }

        const width = Math.max(guard, Math.min(right - left, PAGE_WIDTH - left));
        const height = Math.max(
          guard,
          Math.min(bottom - top, PAGE_HEIGHT - top),
        );

        onChange(
          (current) =>
            current.map((item) =>
              item.id === element.id
                ? { ...item, x: left, y: top, width, height }
                : item,
            ),
          { record: false },
        );
      },
      () => undefined,
    );
  }

  return (
    <div
      ref={surfaceRef}
      data-page-surface
      data-page-id={pageId}
      onPointerDown={handleSurfacePointerDown}
      onPointerMove={handleSurfacePointerMove}
      onPointerLeave={() => setEraserCursor(null)}
      className={cn(
        "absolute inset-0 z-10 touch-none",
        panMode
          ? "cursor-grab"
          : tool === "eraser"
            ? "cursor-none"
            : tool === "select" || tool === "ai"
              ? "cursor-default"
              : "cursor-crosshair",
      )}
    >
      {elements.map((element) => {
        const selected = selectedIds.includes(element.id);
        const editing = editingId === element.id;

        return (
          <div
            key={element.id}
            data-element-id={element.id}
            onPointerDown={(event) => handleElementPointerDown(event, element)}
            onClickCapture={(event) => {
              if (tool === "ai") {
                event.preventDefault();
                event.stopPropagation();
              }
            }}
            onDoubleClick={(event) => {
              if (tool === "ai" || !elementTypeCanEdit(element.type)) {
                return;
              }

              event.stopPropagation();
              onSelect([element.id]);
              onStartEditing(element.id);
            }}
            className={cn(
              "group/element absolute",
              inkMode && "pointer-events-none",
              tool === "ai" && "cursor-pointer",
              selected && tool !== "ai" ? "z-[10000]" : undefined,
            )}
            style={{
              left: element.x,
              top: element.y,
              width: element.width,
              height: element.height,
              zIndex: selected && tool !== "ai" ? 10000 : element.zIndex,
            }}
          >
            {!inkMode && selected && tool !== "ai" ? (
              <div className="absolute -top-7 left-0 z-20 flex items-center gap-0.5 rounded-md border border-border/80 bg-background/95 p-0.5 text-muted-foreground shadow-sm backdrop-blur">
                <span
                  data-drag-handle
                  aria-hidden="true"
                  className="flex h-5 cursor-grab items-center rounded px-1 hover:bg-muted active:cursor-grabbing"
                >
                  <HugeiconsIcon
                    icon={DragDropVerticalIcon}
                    size={12}
                    strokeWidth={1.8}
                  />
                </span>
                {element.type === "text" ||
                element.type === "sticky" ||
                element.type === "list" ? (
                  <label
                    data-no-drag
                    className="flex h-5 items-center rounded px-1 hover:bg-muted"
                    title="Text font"
                  >
                    <span className="sr-only">Text font</span>
                    <select
                      data-no-drag
                      value={element.data.fontFamily ?? "hand"}
                      onChange={(event) => {
                        const fontFamily = event.target.value as TextFont;

                        onBeginHistory();
                        onChange((current) =>
                          current.map((item) =>
                            item.id === element.id
                              ? {
                                  ...item,
                                  data: { ...item.data, fontFamily },
                                }
                              : item,
                          ),
                        );
                      }}
                      className="h-5 max-w-[76px] cursor-pointer bg-transparent text-[10px] text-foreground outline-none"
                      style={{
                        fontFamily: textFontStack(element.data.fontFamily),
                      }}
                    >
                      {TEXT_FONTS.map((font) => (
                        <option
                          key={font.id}
                          value={font.id}
                          style={{ fontFamily: textFontStack(font.id) }}
                        >
                          {font.label}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
                <button
                  type="button"
                  data-no-drag
                  aria-label="Delete element"
                  onClick={() => {
                    onChange((current) =>
                      current.filter((item) => item.id !== element.id),
                    );
                    onSelect([]);
                    onStartEditing(null);
                  }}
                  className="flex size-5 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                >
                  <HugeiconsIcon
                    icon={Delete02Icon}
                    size={12}
                    strokeWidth={1.8}
                  />
                </button>
              </div>
            ) : null}

            <div
              className={cn(
                "relative h-full w-full",
                !inkMode &&
                  selected &&
                  "outline-2 outline-offset-2 outline-violet-500/80",
                !inkMode &&
                  !selected &&
                  (tool === "select" || tool === "ai") &&
                  "hover:outline-1 hover:outline-offset-2 hover:outline-violet-300/70",
              )}
            >
              <ElementContent
                element={element}
                editing={editing}
                onChangeData={(patch) => {
                  onChange(
                    (current) =>
                      current.map((item) =>
                        item.id === element.id
                          ? {
                              ...item,
                              data: { ...item.data, ...patch },
                            }
                          : item,
                      ),
                    { record: false },
                  );
                }}
                onBeginHistory={onBeginHistory}
                onStopEditing={() => onStartEditing(null)}
              />
            </div>

            {!inkMode &&
            selected &&
            tool !== "ai" &&
            selectedIds.length === 1 &&
            element.type !== "stroke" ? (
              <div className="absolute inset-0 z-30">
                {RESIZE_DIRECTIONS.map((direction) => (
                  <div
                    key={direction}
                    role="presentation"
                    data-no-drag
                    onPointerDown={(event) =>
                      handleResizePointerDown(event, direction)
                    }
                    className={cn(
                      "absolute size-2 rounded-full border border-white bg-violet-500 shadow-sm",
                      HANDLE_CLASSES[direction],
                    )}
                  />
                ))}
              </div>
            ) : null}
          </div>
        );
      })}

      {lassoPath && lassoPath.length > 1 ? (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-40 h-full w-full"
          viewBox={`0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}`}
          preserveAspectRatio="none"
        >
          <polygon
            points={lassoPath.map((point) => `${point.x},${point.y}`).join(" ")}
            fill="rgba(124,58,237,0.08)"
            stroke="#7c3aed"
            strokeWidth={1.6}
            strokeDasharray="7 5"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      ) : null}

      {marquee ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-40 rounded-[3px] border-2 border-violet-500/80 bg-violet-500/10 shadow-[0_0_0_1px_rgba(255,255,255,0.7)]"
          style={{
            left: marquee.x,
            top: marquee.y,
            width: marquee.width,
            height: marquee.height,
          }}
        />
      ) : null}

      {draftStroke ? (
        <div className="pointer-events-none absolute inset-0 z-40">
          <StrokeArtwork
            points={draftStroke.points}
            tool={draftStroke.tool}
            color={draftStroke.color}
            strokeWidth={draftStroke.strokeWidth}
            opacity={draftStroke.opacity}
            width={PAGE_WIDTH}
            height={PAGE_HEIGHT}
          />
        </div>
      ) : null}

      {tool === "eraser" && eraserCursor && !panMode ? (
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute z-40 rounded-full border-2 shadow-[0_0_0_1px_rgba(15,23,42,0.4)]",
            eraserMode === "pixel"
              ? "border-white/90 bg-white/35"
              : "border-white/90 bg-white/15",
          )}
          style={{
            left: eraserCursor.x - eraserWidth / 2,
            top: eraserCursor.y - eraserWidth / 2,
            width: eraserWidth,
            height: eraserWidth,
          }}
        />
      ) : null}

      {draftShape ? (
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute border-2 border-violet-500/80 bg-violet-500/10",
            shapeKind === "ellipse" ? "rounded-full" : "rounded-[3px]",
          )}
          style={{
            left: draftShape.x,
            top: draftShape.y,
            width: draftShape.width,
            height: draftShape.height,
          }}
        >
          {shapeKind === "line" || shapeKind === "arrow" ? (
            <svg className="h-full w-full overflow-visible" aria-hidden="true">
              <line
                x1="0"
                y1="100%"
                x2="100%"
                y2="0"
                stroke="#7c3aed"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          ) : null}
        </div>
      ) : null}

      {!elements.length && (tool === "select" || tool === "ai") && !panMode ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="flex flex-col items-center gap-1.5 text-slate-300">
            <HugeiconsIcon
              icon={tool === "ai" ? AiSparklesIcon : Cursor01Icon}
              size={20}
              strokeWidth={1.4}
              className={tool === "ai" ? "text-violet-300" : undefined}
            />
            <p className="text-[10px]">
              {tool === "ai"
                ? "Select or drag around content, then explain it or ask AI."
                : "Pick a tool below — press P to draw, or T and N for notes."}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
