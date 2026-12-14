/**
 * Shared intent detection for agent requests.
 *
 * Diagram requests must use the write tools even when the panel is in chat
 * mode. Both the browser (to stage events) and the route (to enable tools)
 * use this helper so the behavior stays in sync.
 */

const DRAW_VERB = /\b(draw|sketch|visuali[sz]e)\b/i;
const CREATE_DIAGRAM =
  /\b(create|make|add|generate|design|build|map out)\b[^.!?]{0,48}\b(diagram|flow ?chart|mind ?map|concept map|infographic|chart|graph|timeline|process map|relationship map)\b/i;

export function wantsNotebookDiagram(text: string): boolean {
  if (DRAW_VERB.test(text)) {
    return true;
  }

  return CREATE_DIAGRAM.test(text);
}
