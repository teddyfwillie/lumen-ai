import {
  BookOpen,
  Compass,
  Flame,
  Flower2,
  Layers,
  Leaf,
  Moon,
  Rocket,
  Sparkles,
  Sun,
  type LucideIcon,
} from "lucide-react";

import { getCoverPreset, type NotebookCover } from "@/lib/notebooks";
import { cn } from "@/lib/utils";

const coverIcons: Record<NotebookCover, LucideIcon> = {
  violet: Sparkles,
  ocean: BookOpen,
  sunset: Compass,
  forest: Layers,
  rose: Rocket,
  midnight: Moon,
  sand: Sun,
  lavender: Flower2,
  ember: Flame,
  mint: Leaf,
};

/**
 * Shared cover artwork for shelf cards and the cover picker. Uploaded covers
 * render as an image with a legibility scrim; presets render as a gradient
 * with a faint grid and a large decorative icon.
 */
export function NotebookCoverArt({
  cover,
  imageUrl,
  variant = "card",
}: {
  cover: NotebookCover;
  imageUrl?: string | null;
  variant?: "card" | "swatch";
}) {
  const preset = getCoverPreset(cover);
  const Icon = coverIcons[cover];

  if (imageUrl) {
    return (
      <>
        {/* Uploaded covers are served from Neon Object Storage. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageUrl}
          alt=""
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <span className="absolute inset-0 bg-gradient-to-t from-black/45 via-black/5 to-black/10" />
      </>
    );
  }

  return (
    <>
      <span
        className={cn(
          "absolute inset-0 bg-gradient-to-br",
          preset.gradient,
        )}
      />
      <span className="absolute inset-0 bg-[radial-gradient(circle_at_25%_15%,rgba(255,255,255,0.4),transparent_55%)]" />
      <span
        className={cn(
          "absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.09)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.09)_1px,transparent_1px)]",
          variant === "card" ? "bg-[size:26px_26px]" : "bg-[size:16px_16px]",
        )}
      />
      <span className="absolute inset-0 bg-gradient-to-b from-black/10 via-transparent to-black/20" />
      <Icon
        className={cn(
          "absolute text-white/15 transition-transform duration-500 group-hover:rotate-0 group-hover:scale-105",
          variant === "card"
            ? "-right-4 -bottom-5 size-24 rotate-[-8deg] sm:size-32"
            : "-right-2 -bottom-2 size-9 rotate-[-8deg]",
        )}
        strokeWidth={1}
      />
    </>
  );
}
