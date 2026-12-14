/**
 * Template-aware writing regions for the notebook agent.
 *
 * A page template is drawn behind every element, so "free space" is not the
 * same as "writing space". These profiles tell the client where agent content
 * belongs on each template and give the prompt enough structure to return
 * notes in the shape that template expects.
 *
 * This module is isomorphic: the client uses it for placement and the server
 * uses it to build the model prompt.
 */

export type AgentTemplateZone = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type AgentTemplateSection = {
  id: string;
  label: string;
  /** Extra headings that should route to this section. */
  aliases?: string[];
  zone: AgentTemplateZone;
  hint?: string;
  /** Override the template's vertical/horizontal gap for this section. */
  gap?: number;
  /** Printed rows already provide the marker/checkbox; write plain lines. */
  plainList?: boolean;
  /**
   * Optional time-row metadata. Lists whose items start with a time are split
   * into one element per row and snapped to the matching printed hour.
   */
  timeRows?: {
    startY: number;
    step: number;
    startHour: number;
  };
  /**
   * Optional per-section text metrics. Printed rows (checklists, schedule
   * lines, task lines) are taller than ruled paper, so their text has to use
   * the row height instead of the template's default line height.
   */
  text?: Partial<AgentTextLayout>;
};

export type AgentTextLayout = {
  fontSize: number;
  /**
   * Pixel line height. When set, text elements use zero vertical padding and
   * their height is a whole number of line-height units.
   */
  lineHeight?: number;
  /** Ruled/grid spacing used to snap text tops. */
  spacing?: number;
  /** Keep wide templates from stretching short notes across the page. */
  maxWidth?: number;
};

export type AgentTemplateLayout = {
  template: string;
  label: string;
  sections: AgentTemplateSection[];
  defaultSection: string;
  text: AgentTextLayout;
  gap: number;
  /** Instructions appended to the agent system prompt. */
  guidance: string;
};

const zone = (
  x: number,
  y: number,
  width: number,
  height: number,
): AgentTemplateZone => ({ x, y, width, height });

const LAYOUTS: Record<string, AgentTemplateLayout> = {
  blank: {
    template: "blank",
    label: "Blank",
    sections: [{ id: "page", label: "Page", zone: zone(58, 94, 644, 908) }],
    defaultSection: "page",
    text: { fontSize: 16 },
    gap: 14,
    guidance:
      "Use normal, compact Markdown: short headings, paragraphs, lists, tables, or code when useful.",
  },

  lined: {
    template: "lined",
    label: "Lined",
    sections: [
      { id: "page", label: "Page", zone: zone(70, 67, 618, 950) },
    ],
    defaultSection: "page",
    text: {
      fontSize: 16,
      lineHeight: 28,
      spacing: 28,
    },
    gap: 14,
    guidance:
      "This is ruled writing paper. Write plain prose in short paragraphs (roughly 3–4 lines each). Do not use Markdown headings, tables, code fences, or bullet lists unless the user explicitly asks for them. Every paragraph is placed above a ruled line.",
  },

  grid: {
    template: "grid",
    label: "Grid",
    sections: [{ id: "page", label: "Page", zone: zone(77, 43, 611, 960) }],
    defaultSection: "page",
    text: { fontSize: 16, lineHeight: 28, spacing: 28 },
    gap: 14,
    guidance:
      "This is squared graph paper. Keep notes structured and compact, and align short headings, lists, and sketches to the grid. Avoid long paragraphs.",
  },

  dotted: {
    template: "dotted",
    label: "Dotted",
    sections: [{ id: "page", label: "Page", zone: zone(58, 46, 644, 983) }],
    defaultSection: "page",
    text: { fontSize: 16 },
    gap: 14,
    guidance:
      "This is a dot-grid page. Use compact headings, short lists, and small blocks; leave room for sketches.",
  },

  "daily-planner": {
    template: "daily-planner",
    label: "Daily planner",
    sections: [
      {
        id: "notes",
        label: "Notes",
        zone: zone(470, 303, 225, 578),
        hint: "Use the blank notes box; keep to a few short paragraphs or bullets.",
      },
      {
        id: "reflections",
        label: "Notes & reflections",
        aliases: ["notes and reflections", "reflections"],
        zone: zone(58, 634, 370, 395),
        hint: "Longer reflections on the ruled lines.",
      },
      {
        id: "priorities",
        label: "Top priorities",
        aliases: ["priorities"],
        zone: zone(478, 146, 217, 117),
        hint: "Exactly three short priorities (a few words each), one per line.",
        gap: 0,
        plainList: true,
        text: { fontSize: 11, lineHeight: 37, spacing: 37.5 },
      },
      {
        id: "schedule",
        label: "Schedule",
        aliases: ["hours", "timeline"],
        zone: zone(106, 150, 322, 444),
        hint: "Time-prefixed lines such as 09:00 — Deep work. The time picks the printed hour row; in write mode use one text add_element per task.",
        gap: 0,
        plainList: true,
        text: { lineHeight: 37, spacing: 37 },
        timeRows: { startY: 150, step: 37, startHour: 7 },
      },
      {
        id: "gratitude",
        label: "Gratitude",
        zone: zone(470, 925, 225, 104),
        hint: "One to three short lines.",
      },
    ],
    defaultSection: "notes",
    text: { fontSize: 14, lineHeight: 26, spacing: 26 },
    gap: 12,
    guidance:
      "This is a daily planner. Respond in the planner's sections: Schedule (time-prefixed lines such as 09:00 — Deep work; the time picks the printed hour row), Top priorities (three short lines, a few words each), Notes (a few concise paragraphs or bullets), Notes & reflections (longer ruled notes), and Gratitude (one to three short lines). Do not write outside those regions.",
  },

  "weekly-planner": {
    template: "weekly-planner",
    label: "Weekly planner",
    sections: [
      {
        id: "wins",
        label: "Wins of the week",
        aliases: ["wins", "highlights"],
        zone: zone(58, 929, 312, 78),
        hint: "Up to three short wins.",
      },
      {
        id: "carry",
        label: "Carry into next week",
        aliases: ["next week", "carry over"],
        zone: zone(390, 929, 312, 78),
        hint: "Up to three short carry-over items.",
      },
      {
        id: "focus",
        label: "Focus",
        zone: zone(74, 128, 628, 38),
        hint: "One sentence describing the week's single outcome.",
        text: { maxWidth: 600 },
      },
      ...["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].map(
        (day, index): AgentTemplateSection => ({
          id: day,
          label: day[0].toUpperCase() + day.slice(1),
          aliases: [day.slice(0, 3)],
          zone: zone(59 + index * 92, 249.5, 88, 338),
          hint: "Two to four very short tasks for this day.",
        }),
      ),
    ],
    defaultSection: "wins",
    text: { fontSize: 12, lineHeight: 26, spacing: 26, maxWidth: 300 },
    gap: 0,
    guidance:
      "This is a weekly planner. When planning specific days, put very short items under the matching day section (monday…sunday). Otherwise summarise in Focus, Wins of the week, or Carry into next week. Keep everything to short lines.",
  },

  "monthly-planner": {
    template: "monthly-planner",
    label: "Monthly planner",
    sections: [
      {
        id: "notes",
        label: "Notes",
        zone: zone(498, 411, 204, 580),
        hint: "A few concise notes or bullets.",
      },
      {
        id: "goals",
        label: "Goals",
        zone: zone(512, 146, 183, 117),
        hint: "Three short goals (a few words each), one per line.",
        gap: 0,
        plainList: true,
        text: { fontSize: 11, lineHeight: 37, spacing: 37.5 },
      },
      {
        id: "key-dates",
        label: "Key dates",
        aliases: ["dates"],
        zone: zone(558, 296, 137, 90),
        hint: "One or two words for the printed date rows; do not repeat the date.",
        gap: 0,
        plainList: true,
      },
    ],
    defaultSection: "notes",
    text: { fontSize: 13, lineHeight: 26, spacing: 26 },
    gap: 12,
    guidance:
      "This is a monthly planner. Keep the response short and use the page's sections: Goals (up to three short goals, one per line), Key dates (the event text for the printed date rows; don't repeat the date), and Notes (very concise).",
  },

  "content-planner": {
    template: "content-planner",
    label: "Content planning",
    sections: [
      {
        id: "ideas",
        label: "Ideas",
        aliases: ["idea"],
        zone: zone(58, 460, 204, 440),
        hint: "Short idea cards or bullets.",
      },
      {
        id: "in-progress",
        label: "In progress",
        aliases: ["drafts", "in progress"],
        zone: zone(278, 460, 204, 440),
      },
      {
        id: "published",
        label: "Published",
        aliases: ["done", "published"],
        zone: zone(498, 460, 204, 440),
      },
    ],
    defaultSection: "ideas",
    text: { fontSize: 13, maxWidth: 220 },
    gap: 10,
    guidance:
      "This is a content-planning board. Use short card-style bullets and route them to Ideas, In progress, or Published. If the user asks for a publishing checklist, add it as a short heading and list under In progress. Do not write long paragraphs.",
  },

  brainstorm: {
    template: "brainstorm",
    label: "Brainstorming",
    sections: [
      {
        id: "map",
        label: "Mind map",
        aliases: ["branches", "ideas"],
        zone: zone(58, 122, 644, 907),
        hint: "Short branch labels; one idea per element.",
      },
      {
        id: "big-idea",
        label: "Big idea",
        aliases: ["central idea"],
        zone: zone(312, 508, 136, 136),
        hint: "One sentence, no hedging.",
      },
    ],
    defaultSection: "map",
    text: { fontSize: 14, maxWidth: 200 },
    gap: 18,
    guidance:
      "This is a mind-map page. Return one central Big idea and several very short branch labels, one per element. Prefer phrases over paragraphs and use shapes for diagram nodes.",
  },

  "idea-journal": {
    template: "idea-journal",
    label: "Idea journal",
    sections: [
      {
        id: "prompt-1",
        label: "Prompt 01",
        aliases: ["prompt 1", "first prompt"],
        zone: zone(78, 202, 274, 310),
      },
      {
        id: "prompt-2",
        label: "Prompt 02",
        aliases: ["prompt 2", "second prompt"],
        zone: zone(408, 220, 274, 290),
      },
      {
        id: "prompt-3",
        label: "Prompt 03",
        aliases: ["prompt 3", "third prompt"],
        zone: zone(78, 643.5, 274, 290),
      },
      {
        id: "prompt-4",
        label: "Prompt 04",
        aliases: ["prompt 4", "fourth prompt"],
        zone: zone(408, 625.5, 274, 310),
      },
    ],
    defaultSection: "prompt-1",
    text: { fontSize: 14, lineHeight: 26, spacing: 26 },
    gap: 12,
    guidance:
      "This is an idea-journal page with four prompt cards. Answer inside one prompt card at a time with a short paragraph or two to four bullets. Choose the prompt card the user is responding to; otherwise use Prompt 01.",
  },

  "study-notes": {
    template: "study-notes",
    label: "Study notes",
    sections: [
      {
        id: "notes",
        label: "Notes",
        zone: zone(321, 199, 381, 416),
        hint: "Bullets or short paragraphs, one idea per line.",
      },
      {
        id: "key-terms",
        label: "Key terms",
        aliases: ["terms"],
        zone: zone(58, 380, 231, 450),
        hint: "Term — definition pairs in the blank area below the printed terms.",
      },
      {
        id: "recall",
        label: "Recall check",
        aliases: ["recall"],
        zone: zone(88, 936, 280, 75),
        hint: "Questions only, one per line.",
        gap: 0,
        plainList: true,
        text: { fontSize: 12, lineHeight: 37, spacing: 37.5 },
      },
    ],
    defaultSection: "notes",
    text: { fontSize: 14, lineHeight: 26, spacing: 26 },
    gap: 12,
    guidance:
      "This is a study-notes page. Put definitions under Key terms, the main explanation under Notes, and questions under Recall check. Keep notes structured and concise.",
  },

  "cornell-notes": {
    template: "cornell-notes",
    label: "Cornell notes",
    sections: [
      {
        id: "notes",
        label: "Notes",
        zone: zone(280, 164, 406, 720),
        hint: "Main notes as short bullets or paragraphs.",
      },
      {
        id: "cues",
        label: "Cues & questions",
        aliases: ["cues and questions", "cues", "questions"],
        zone: zone(74, 164, 174, 720),
        hint: "Questions and cues only, one per line.",
      },
      {
        id: "summary",
        label: "Summary",
        zone: zone(74, 960, 600, 52),
        hint: "Two sentences at most.",
      },
    ],
    defaultSection: "notes",
    text: { fontSize: 14, lineHeight: 26, spacing: 26 },
    gap: 12,
    guidance:
      "This is a Cornell-notes page. Put the main explanation under Notes, questions/cues under Cues & questions, and a two-sentence recap under Summary.",
  },

  research: {
    template: "research",
    label: "Research",
    sections: [
      {
        id: "findings",
        label: "Findings",
        zone: zone(58, 461, 327, 400),
        hint: "Short evidence-led bullets.",
      },
      {
        id: "question",
        label: "Research question",
        aliases: ["question"],
        zone: zone(74, 145, 628, 42),
        hint: "One precise question.",
      },
      {
        id: "next-steps",
        label: "Next steps",
        aliases: ["next steps", "next"],
        zone: zone(431, 220.5, 271, 113),
        hint: "Up to three actions.",
        gap: 0,
        plainList: true,
        text: { lineHeight: 37, spacing: 37.5 },
      },
      {
        id: "loose-threads",
        label: "Loose threads",
        aliases: ["threads"],
        zone: zone(417, 381, 285, 400),
        hint: "Open questions or follow-ups.",
      },
    ],
    defaultSection: "findings",
    text: { fontSize: 13, lineHeight: 26, spacing: 26 },
    gap: 12,
    guidance:
      "This is a research page. Use the page's sections: Research question, Findings, Next steps, and Loose threads. Put source references inside Findings instead of the printed Sources table. Keep findings evidence-led and concise.",
  },

  "project-plan": {
    template: "project-plan",
    label: "Project planning",
    sections: [
      {
        id: "tasks",
        label: "Tasks",
        zone: zone(58, 520, 368, 490),
        hint: "Additional tasks below the printed rows; one per line.",
      },
      {
        id: "objective",
        label: "Objective",
        zone: zone(74, 145, 628, 42),
        hint: "One sentence describing done.",
      },
      {
        id: "risks",
        label: "Risks & unknowns",
        aliases: ["risks and unknowns", "risks"],
        zone: zone(458, 294, 244, 130),
      },
      {
        id: "done",
        label: "Definition of done",
        aliases: ["done"],
        zone: zone(458, 472, 244, 500),
      },
    ],
    defaultSection: "tasks",
    text: { fontSize: 13, lineHeight: 26, spacing: 26 },
    gap: 12,
    guidance:
      "This is a project-planning page. Use Objective (one sentence), Tasks (short actionable lines), Risks & unknowns, and Definition of done. Avoid long prose.",
  },

  "technical-notes": {
    template: "technical-notes",
    label: "Technical notes",
    sections: [
      {
        id: "context",
        label: "Context",
        zone: zone(58, 215, 354, 130),
        hint: "A few lines of background.",
      },
      {
        id: "decision",
        label: "Decision",
        zone: zone(70, 385, 342, 58),
        hint: "One concise decision statement.",
      },
      {
        id: "open-questions",
        label: "Open questions",
        aliases: ["questions"],
        zone: zone(72, 479.5, 340, 150),
        hint: "Questions only, one per line.",
        gap: 0,
        plainList: true,
        text: { lineHeight: 37, spacing: 37.5 },
      },
      {
        id: "snippet",
        label: "Snippet",
        aliases: ["code"],
        zone: zone(456, 245, 230, 570),
        hint: "A short code block.",
      },
      {
        id: "sketch",
        label: "Sketch",
        aliases: ["diagram"],
        zone: zone(456, 884, 230, 140),
      },
    ],
    defaultSection: "context",
    text: { fontSize: 13, lineHeight: 26, spacing: 26 },
    gap: 12,
    guidance:
      "This is a technical-notes page. Put background under Context, one crisp statement under Decision, unanswered items under Open questions, and code under Snippet. Keep prose short.",
  },
};

export function getAgentTemplateLayout(templateId: string): AgentTemplateLayout {
  return LAYOUTS[templateId] ?? LAYOUTS.blank;
}

function normalizeSectionName(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function findTemplateSection(
  layout: AgentTemplateLayout,
  name: string | null | undefined,
): AgentTemplateSection | null {
  if (!name) {
    return null;
  }

  const normalized = normalizeSectionName(name);

  if (!normalized) {
    return null;
  }

  return (
    layout.sections.find(
      (section) =>
        normalizeSectionName(section.id) === normalized ||
        normalizeSectionName(section.label) === normalized ||
        (section.aliases ?? []).some(
          (alias) => normalizeSectionName(alias) === normalized,
        ),
    ) ?? null
  );
}

export function getTemplateSection(
  layout: AgentTemplateLayout,
  sectionId?: string | null,
): AgentTemplateSection {
  return (
    findTemplateSection(layout, sectionId) ??
    layout.sections.find((section) => section.id === layout.defaultSection) ??
    layout.sections[0]
  );
}

/** Merge a template's default text metrics with a section's row metrics. */
export function getSectionText(
  layout: AgentTemplateLayout,
  section: AgentTemplateSection,
): AgentTextLayout {
  return { ...layout.text, ...section.text };
}
