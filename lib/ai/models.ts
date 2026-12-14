/**
 * OpenRouter models offered by the notebook agent. The first entry is the
 * default and is also used when no model is supplied to the API route.
 */

export type AgentModel = {
  id: string;
  label: string;
  hint: string;
};

export const AGENT_MODELS: AgentModel[] = [
  {
    id: "anthropic/claude-sonnet-4.5",
    label: "Claude Sonnet 4.5",
    hint: "Latest Sonnet · recommended",
  },
  {
    id: "anthropic/claude-haiku-4.5",
    label: "Claude Haiku 4.5",
    hint: "Fast · lower cost",
  },
  {
    id: "openai/gpt-5",
    label: "GPT-5",
    hint: "Long-form reasoning",
  },
  {
    id: "google/gemini-2.5-pro",
    label: "Gemini 2.5 Pro",
    hint: "Large context",
  },
  {
    id: "deepseek/deepseek-chat-v3.1",
    label: "DeepSeek V3.1",
    hint: "Open-weight",
  },
];

export const DEFAULT_AGENT_MODEL = AGENT_MODELS[0].id;

export function isKnownAgentModel(id: string): boolean {
  return AGENT_MODELS.some((model) => model.id === id);
}

/**
 * Whether the model accepts image parts. Vision snapshots of handwriting and
 * drawings are only attached for providers that can read them; text-only
 * models still receive the full textual selection description.
 */
export function agentModelSupportsImages(modelId: string): boolean {
  return /^(anthropic|openai|google)\//i.test(modelId);
}

export function resolveAgentModel(id: string | undefined): string {
  const envModel = process.env.OPENROUTER_MODEL;

  if (id && isKnownAgentModel(id)) {
    return id;
  }

  if (envModel && envModel.trim()) {
    return envModel.trim();
  }

  return DEFAULT_AGENT_MODEL;
}
