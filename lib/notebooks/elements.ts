/**
 * Zod schemas shared by the notebook editor, the agent tool definitions, and
 * the streaming agent route.
 *
 * Keeping the schemas here means the model tools and the client-side staging
 * logic agree on the exact shape of every element payload.
 */

import { z } from "zod";

export const elementTypeSchema = z.enum([
  "text",
  "sticky",
  "shape",
  "stroke",
  "image",
  "file",
  "table",
  "link",
  "code",
  "equation",
  "list",
  "quicknote",
]);

export type NotebookElementType = z.infer<typeof elementTypeSchema>;

export const stickyColorSchema = z.enum([
  "amber",
  "rose",
  "sky",
  "emerald",
  "violet",
]);

export const shapeKindSchema = z.enum(["rectangle", "ellipse", "line", "arrow"]);

export const listKindSchema = z.enum(["bullet", "ordered", "checklist"]);

export const strokeToolSchema = z.enum(["pen", "pencil", "highlighter"]);

export const textFontSchema = z.enum(["hand", "sans", "serif", "mono"]);

export const diagramStyleSchema = z.enum([
  "auto",
  "flow",
  "mindmap",
  "cycle",
  "timeline",
  "comparison",
  "hierarchy",
]);

export const strokePointSchema = z.tuple([
  z.number().min(0).max(4_000),
  z.number().min(0).max(4_000),
  z.number().min(0).max(1),
]);

export const strokeErasureSchema = z.tuple([
  z.number().min(-4_000).max(4_000),
  z.number().min(-4_000).max(4_000),
  z.number().min(0).max(200),
]);

export const elementDataSchema = z
  .object({
    text: z.string().max(20_000).optional(),
    color: stickyColorSchema.optional(),
    shapeKind: shapeKindSchema.optional(),
    fill: z.string().max(64).optional(),
    stroke: z.string().max(64).optional(),
    strokeWidth: z.number().min(0).max(24).optional(),
    startX: z.number().min(0).max(100).optional(),
    startY: z.number().min(0).max(100).optional(),
    endX: z.number().min(0).max(100).optional(),
    endY: z.number().min(0).max(100).optional(),
    strokeTool: strokeToolSchema.optional(),
    width: z.number().min(0).max(120).optional(),
    points: z.array(strokePointSchema).max(20_000).optional(),
    erasures: z.array(strokeErasureSchema).max(8_000).optional(),
    opacity: z.number().min(0).max(1).optional(),
    url: z.string().max(4_096).optional(),
    key: z.string().max(1_024).optional(),
    name: z.string().max(255).optional(),
    contentType: z.string().max(200).optional(),
    size: z.number().min(0).max(100_000_000).optional(),
    rows: z
      .array(z.array(z.string().max(4_000)).max(40))
      .max(200)
      .optional(),
    items: z
      .array(
        z.object({
          id: z.string().min(1).max(80),
          text: z.string().max(4_000),
          checked: z.boolean().optional(),
        }),
      )
      .max(300)
      .optional(),
    listKind: listKindSchema.optional(),
    language: z.string().max(40).optional(),
    expression: z.string().max(8_000).optional(),
    fontSize: z.number().min(8).max(96).optional(),
    lineHeight: z.number().min(8).max(120).optional(),
    align: z.enum(["left", "center", "right"]).optional(),
    fontFamily: textFontSchema.optional(),
    sourceIds: z.array(z.string().min(1).max(80)).max(40).optional(),
    sourceLabel: z.string().max(120).optional(),
  })
  .passthrough();

export const pageElementSchema = z.object({
  id: z.string().min(1).max(80),
  type: elementTypeSchema,
  x: z.number(),
  y: z.number(),
  width: z.number().min(4).max(4_000),
  height: z.number().min(4).max(4_000),
  zIndex: z.number().int().min(0).max(100_000),
  rotation: z.number().min(-360).max(360).default(0),
  data: elementDataSchema,
});

export const pageElementsSchema = z.array(pageElementSchema).max(400);

export type NotebookElementDataInput = z.infer<typeof elementDataSchema>;

/**
 * List items can arrive as plain strings or as checklist objects. The factory
 * normalizes both shapes before building a list element.
 */
const agentListItemSchema = z.union([
  z.string().max(2_000),
  z.object({
    text: z.string().max(2_000),
    checked: z.boolean().optional(),
  }),
]);

/**
 * Content fields an agent can fill in. Geometry is deliberately absent: the
 * client places every new element in free space so the model cannot overlap
 * existing work.
 */
export const agentElementContentSchema = z.object({
  text: z.string().max(20_000).optional(),
  headingLevel: z.number().int().min(1).max(6).optional(),
  items: z.array(agentListItemSchema).min(1).max(60).optional(),
  listKind: listKindSchema.optional(),
  rows: z
    .array(z.array(z.string().max(2_000)).min(1).max(8))
    .min(2)
    .max(30)
    .optional(),
  language: z.string().max(40).optional(),
  expression: z.string().max(4_000).optional(),
  color: stickyColorSchema.optional(),
  fontSize: z.number().min(10).max(48).optional(),
  align: z.enum(["left", "center", "right"]).optional(),
  shapeKind: shapeKindSchema.optional(),
  url: z.string().max(2_048).optional(),
  fontFamily: textFontSchema.optional(),
});

export const agentAddableTypeSchema = z.enum([
  "text",
  "sticky",
  "shape",
  "list",
  "table",
  "code",
  "equation",
  "link",
]);

export type AgentAddableType = z.infer<typeof agentAddableTypeSchema>;

export const addElementToolSchema = agentElementContentSchema.extend({
  type: agentAddableTypeSchema,
  /** A named writing region from the current page template. */
  section: z.string().max(60).optional(),
  /** "new" targets the page created earlier in the same run. */
  target: z.enum(["current", "new"]).default("current"),
});

export type AddElementToolInput = z.infer<typeof addElementToolSchema>;

export const updateElementToolSchema = agentElementContentSchema
  .partial()
  .extend({
    elementId: z.string().min(1).max(80),
    target: z.enum(["current", "new"]).default("current"),
  });

export type UpdateElementToolInput = z.infer<typeof updateElementToolSchema>;

export const createPageToolSchema = z.object({
  template: z.string().max(60).optional(),
  title: z.string().max(200).optional(),
});

export type CreatePageToolInput = z.infer<typeof createPageToolSchema>;

export const diagramColorSchema = z.enum([
  "violet",
  "sky",
  "emerald",
  "amber",
  "rose",
  "slate",
]);

export type DiagramColor = z.infer<typeof diagramColorSchema>;

export const diagramNodeSchema = z.object({
  id: z.string().min(1).max(40),
  label: z.string().min(1).max(120),
  /** One short explanatory line rendered under the label. */
  detail: z.string().max(180).optional(),
  color: diagramColorSchema.optional(),
  shape: z.enum(["rectangle", "ellipse"]).optional(),
  /** A single emoji or two, shown in a small badge on the node. */
  icon: z.string().max(8).optional(),
});

export type DiagramNodeInput = z.infer<typeof diagramNodeSchema>;

export const diagramEdgeSchema = z.object({
  from: z.string().min(1).max(40),
  to: z.string().min(1).max(40),
  label: z.string().max(80).optional(),
});

export type DiagramEdgeInput = z.infer<typeof diagramEdgeSchema>;

/**
 * A structured diagram request. The client lays this out as real notebook
 * elements (colored shapes, labels, connectors, title, and caption) so the
 * model never has to guess pixel coordinates.
 */
export const addDiagramToolSchema = z.object({
  title: z.string().max(160).optional(),
  /** One-sentence explanation shown below the diagram. */
  caption: z.string().max(600).optional(),
  /**
   * Overall layout. `auto` picks a sensible shape from the nodes and edges;
   * the rest force a process, mind map, cycle, timeline, comparison, or tree.
   */
  style: diagramStyleSchema.default("auto"),
  direction: z.enum(["horizontal", "vertical", "auto"]).default("auto"),
  nodes: z.array(diagramNodeSchema).min(2).max(10),
  edges: z.array(diagramEdgeSchema).max(20).default([]),
  /** A named writing region from the current page template. */
  section: z.string().max(60).optional(),
  /** "new" targets the page created earlier in the same run. */
  target: z.enum(["current", "new"]).default("current"),
});

export type AddDiagramToolInput = z.infer<typeof addDiagramToolSchema>;
