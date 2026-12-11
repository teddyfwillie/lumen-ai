export type NotebookCover =
  | "violet"
  | "ocean"
  | "sunset"
  | "forest"
  | "rose"
  | "midnight"
  | "sand"
  | "lavender"
  | "ember"
  | "mint";

export type NotebookSummary = {
  id: string;
  title: string;
  category: string;
  sourceCount: number;
  updatedLabel: string;
  cover: NotebookCover;
  /** Public URL for an uploaded cover; null for built-in gradient covers. */
  coverImageUrl: string | null;
  pageTemplate: string;
};

/** A page row as rendered by the workspace and page sidebar. */
export type NotebookPageSummary = {
  id: string;
  template: string;
  position: number;
};

export type CoverPreset = {
  id: NotebookCover;
  label: string;
  /** Tailwind gradient classes used by the shelf cards and the picker. */
  gradient: string;
};

export const COVER_PRESETS: CoverPreset[] = [
  {
    id: "violet",
    label: "Violet haze",
    gradient: "from-violet-600 via-indigo-500 to-blue-600",
  },
  {
    id: "ocean",
    label: "Ocean depth",
    gradient: "from-sky-500 via-cyan-500 to-teal-500",
  },
  {
    id: "sunset",
    label: "Sunset road",
    gradient: "from-orange-400 via-rose-500 to-pink-600",
  },
  {
    id: "forest",
    label: "Forest floor",
    gradient: "from-emerald-500 via-teal-500 to-cyan-600",
  },
  {
    id: "rose",
    label: "Rose quartz",
    gradient: "from-rose-500 via-pink-500 to-fuchsia-600",
  },
  {
    id: "midnight",
    label: "Midnight ink",
    gradient: "from-slate-800 via-slate-700 to-indigo-900",
  },
  {
    id: "sand",
    label: "Warm sand",
    gradient: "from-amber-500 via-orange-500 to-rose-500",
  },
  {
    id: "lavender",
    label: "Lavender field",
    gradient: "from-purple-400 via-violet-400 to-fuchsia-400",
  },
  {
    id: "ember",
    label: "Ember glow",
    gradient: "from-red-600 via-orange-500 to-amber-400",
  },
  {
    id: "mint",
    label: "Fresh mint",
    gradient: "from-teal-500 via-emerald-500 to-green-600",
  },
];

export const DEFAULT_COVER: NotebookCover = "violet";

export const MAX_COVER_BYTES = 3 * 1024 * 1024;
export const MAX_COVER_MB = MAX_COVER_BYTES / (1024 * 1024);

export const COVER_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
] as const;

export function isCoverImageType(contentType: string): boolean {
  return (COVER_IMAGE_TYPES as readonly string[]).includes(contentType);
}

export type TemplateCategory =
  | "Basic"
  | "Planners"
  | "Creators"
  | "Learning"
  | "Developers";

export type PageTemplate = {
  id: string;
  label: string;
  description: string;
  category: TemplateCategory;
};

export const TEMPLATE_CATEGORIES: TemplateCategory[] = [
  "Basic",
  "Planners",
  "Creators",
  "Learning",
  "Developers",
];

export const PAGE_TEMPLATES: PageTemplate[] = [
  {
    id: "blank",
    label: "Blank",
    description: "A clean canvas with room to think.",
    category: "Basic",
  },
  {
    id: "lined",
    label: "Lined",
    description: "Classic ruled paper for everyday writing.",
    category: "Basic",
  },
  {
    id: "grid",
    label: "Grid",
    description: "Squared pages for diagrams and layout.",
    category: "Basic",
  },
  {
    id: "dotted",
    label: "Dotted",
    description: "Low-key dot grid for sketches and lists.",
    category: "Basic",
  },
  {
    id: "daily-planner",
    label: "Daily planner",
    description: "Hourly schedule, priorities, and a daily note.",
    category: "Planners",
  },
  {
    id: "weekly-planner",
    label: "Weekly planner",
    description: "Seven day columns with a focus for the week.",
    category: "Planners",
  },
  {
    id: "monthly-planner",
    label: "Monthly planner",
    description: "Calendar overview with goals and key dates.",
    category: "Planners",
  },
  {
    id: "content-planner",
    label: "Content planning",
    description: "Ideas, drafts, and a publishing pipeline.",
    category: "Creators",
  },
  {
    id: "brainstorm",
    label: "Brainstorming",
    description: "A mind-map layout for connecting loose ideas.",
    category: "Creators",
  },
  {
    id: "idea-journal",
    label: "Idea journal",
    description: "Prompt cards and space to capture sparks.",
    category: "Creators",
  },
  {
    id: "study-notes",
    label: "Study notes",
    description: "Topic outline, key terms, and recall prompts.",
    category: "Learning",
  },
  {
    id: "cornell-notes",
    label: "Cornell notes",
    description: "Cues, notes, and a summary in one spread.",
    category: "Learning",
  },
  {
    id: "research",
    label: "Research",
    description: "Question, sources, findings, and next steps.",
    category: "Learning",
  },
  {
    id: "project-plan",
    label: "Project planning",
    description: "Milestones, tasks, and a simple timeline.",
    category: "Developers",
  },
  {
    id: "technical-notes",
    label: "Technical notes",
    description: "Decisions, snippets, and system sketches.",
    category: "Developers",
  },
];

export const DEFAULT_TEMPLATE = PAGE_TEMPLATES[0];

export function isCoverPreset(value: unknown): value is NotebookCover {
  return COVER_PRESETS.some((preset) => preset.id === value);
}

export function getCoverPreset(cover: NotebookCover): CoverPreset {
  return (
    COVER_PRESETS.find((preset) => preset.id === cover) ?? COVER_PRESETS[0]
  );
}

export function getPageTemplate(id: string): PageTemplate {
  return PAGE_TEMPLATES.find((template) => template.id === id) ?? DEFAULT_TEMPLATE;
}

export function formatUpdatedLabel(date: Date): string {
  const diffMs = Date.now() - date.getTime();
  const minutes = Math.floor(diffMs / 60_000);

  if (minutes < 1) {
    return "Just now";
  }

  if (minutes < 60) {
    return `${minutes} min ago`;
  }

  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  }

  const days = Math.floor(hours / 24);
  if (days < 7) {
    return `${days} day${days === 1 ? "" : "s"} ago`;
  }

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}
