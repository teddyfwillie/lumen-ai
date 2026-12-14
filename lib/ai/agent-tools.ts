import { tool } from "ai";

import {
  addDiagramToolSchema,
  addElementToolSchema,
  createPageToolSchema,
  updateElementToolSchema,
} from "@/lib/notebooks/elements";

/**
 * Write-mode tools. Execution happens in the browser because only the client
 * owns the live notebook state; the server-side execute functions simply
 * acknowledge the queued edit so the model stream always has a valid result.
 */
export const agentTools = {
  add_element: tool({
    description:
      "Add one new element to a notebook page. Use one call per heading, paragraph, list, table, code block, equation, sticky note, or link. Set 'section' to the matching writing-region id from TEMPLATE FORMAT when the page has named sections. The client places it inside that template region and automatically continues onto a new page when the area is full. Text defaults to handwriting; set fontFamily ('hand', 'sans', 'serif', 'mono') only when the user asks for a different face. Do not use add_element to build diagrams; use add_diagram instead.",
    inputSchema: addElementToolSchema,
    execute: async () => ({ queued: true }),
  }),
  add_diagram: tool({
    description:
      "Draw a colorful, illustrated, well-explained diagram on the notebook page. Use this whenever the user asks to draw, sketch, map, visualize, or explain a diagram, flowchart, mind map, process, cycle, timeline, comparison, or hierarchy. Provide 2–10 nodes and the edges between them. Each node has a short label, an optional one-line detail that explains it, an optional palette color ('violet', 'sky', 'emerald', 'amber', 'rose', 'slate'), an optional shape, and an optional emoji icon. Set style to 'auto' unless a specific structure is clearly better: 'flow' for a process, 'mindmap' for a central idea, 'cycle' for repeating stages, 'timeline' for chronology, 'comparison' for two sides, or 'hierarchy' for a tree. Edges may carry a short label. Add a title and a caption that explains the takeaway. The client draws a title banner, colored nodes, icon badges, anchored arrows, edge-label chips, and a caption, and keeps the whole diagram on one page (adding a continuation page if needed). Never draw diagrams with add_element shape calls.",
    inputSchema: addDiagramToolSchema,
    execute: async () => ({ queued: true }),
  }),
  update_element: tool({
    description:
      "Update an existing element by id. Use ids from the PAGE ELEMENTS digest. Only pass the fields that should change; geometry is managed by the editor.",
    inputSchema: updateElementToolSchema,
    execute: async () => ({ queued: true }),
  }),
  create_page: tool({
    description:
      "Create a new page in the notebook. Follow it with add_element calls using target 'new' to fill the page.",
    inputSchema: createPageToolSchema,
    execute: async () => ({ queued: true }),
  }),
} as const;
