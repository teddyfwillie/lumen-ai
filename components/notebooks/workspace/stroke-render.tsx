"use client";

import { useId, useMemo } from "react";
import type { StrokeErasure, StrokeTool } from "@/lib/notebook-elements";
import {
  buildRibbonPath,
  buildSmoothPath,
  simplifyStroke,
  strokeEndpoints,
  type DrawPoint,
} from "@/lib/drawing";
import { cn } from "@/lib/utils";

type StrokeArtworkProps = {
  points: DrawPoint[];
  tool: StrokeTool;
  color: string;
  strokeWidth: number;
  opacity?: number;
  erasures?: StrokeErasure[];
  width: number;
  height: number;
  className?: string;
};

function safeId(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, "");
}

/**
 * Renders one saved stroke. Pressure becomes a tapered ribbon for the pen and
 * pencil, the highlighter stays flat and translucent, and pixel erasures punch
 * transparent holes through a mask that travels with the element.
 */
export function StrokeArtwork({
  points,
  tool,
  color,
  strokeWidth,
  opacity = 1,
  erasures,
  width,
  height,
  className,
}: StrokeArtworkProps) {
  const rawId = useId();
  const maskId = `stroke-mask-${safeId(rawId)}`;
  const grainId = `stroke-grain-${safeId(rawId)}`;
  const path = useMemo(() => simplifyStroke(points), [points]);
  const smoothPath = useMemo(() => buildSmoothPath(path), [path]);
  const ribbonPath = useMemo(
    () => (tool === "highlighter" ? "" : buildRibbonPath(path, strokeWidth)),
    [path, strokeWidth, tool],
  );
  const endpoints = useMemo(
    () => (tool === "highlighter" ? null : strokeEndpoints(path, strokeWidth)),
    [path, strokeWidth, tool],
  );

  const hasErasures = Boolean(erasures && erasures.length > 0);
  const alpha = Math.min(1, Math.max(0.05, opacity));

  return (
    <svg
      viewBox={`0 0 ${Math.max(1, width)} ${Math.max(1, height)}`}
      width={width}
      height={height}
      preserveAspectRatio="none"
      className={cn("h-full w-full overflow-visible", className)}
      aria-hidden="true"
    >
      <defs>
        {hasErasures ? (
          <mask
            id={maskId}
            maskUnits="userSpaceOnUse"
            x={0}
            y={0}
            width={Math.max(1, width)}
            height={Math.max(1, height)}
          >
            <rect width={width} height={height} fill="white" />
            {erasures?.map(([x, y, radius], index) => (
              <circle
                key={`${index}-${x}-${y}`}
                cx={x}
                cy={y}
                r={Math.max(1, radius)}
                fill="black"
              />
            ))}
          </mask>
        ) : null}

        {tool === "pencil" ? (
          <filter
            id={grainId}
            x="-20%"
            y="-20%"
            width="140%"
            height="140%"
            colorInterpolationFilters="sRGB"
          >
            <feTurbulence
              type="fractalNoise"
              baseFrequency="1.35"
              numOctaves="2"
              seed="7"
              result="grain"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="grain"
              scale={Math.min(2.4, 1 + strokeWidth * 0.22)}
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        ) : null}
      </defs>

      <g mask={hasErasures ? `url(#${maskId})` : undefined}>
        {path.length === 1 ? (
          <circle
            cx={path[0].x}
            cy={path[0].y}
            r={Math.max(0.8, (strokeWidth / 2) * (0.35 + 0.65 * path[0].p))}
            fill={color}
            opacity={alpha}
          />
        ) : tool === "highlighter" ? (
          <path
            d={smoothPath}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={alpha}
          />
        ) : (
          <g filter={tool === "pencil" ? `url(#${grainId})` : undefined}>
            <path d={ribbonPath} fill={color} opacity={alpha} />
            {endpoints ? (
              <>
                <circle
                  cx={endpoints.first.x}
                  cy={endpoints.first.y}
                  r={endpoints.first.r}
                  fill={color}
                  opacity={alpha}
                />
                <circle
                  cx={endpoints.last.x}
                  cy={endpoints.last.y}
                  r={endpoints.last.r}
                  fill={color}
                  opacity={alpha}
                />
              </>
            ) : null}
            {tool === "pencil" ? (
              <path
                d={smoothPath}
                fill="none"
                stroke={color}
                strokeWidth={Math.max(0.7, strokeWidth * 0.32)}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="0.7 2.7"
                opacity={Math.min(1, alpha * 0.45)}
              />
            ) : null}
          </g>
        )}
      </g>
    </svg>
  );
}
