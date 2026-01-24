export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export function estimateMessageTokens(messages: Array<{ role: string; content: string }>): number {
  let total = 0;
  for (const msg of messages) {
    total += estimateTokens(msg.content) + 4;
  }
  return total;
}

export function getContextPercentage(tokens: number, contextLimit: number): number {
  if (contextLimit <= 0) return 0;
  return Math.min(100, Math.round((tokens / contextLimit) * 100));
}

export function formatTokenCount(tokens: number): string {
  if (tokens >= 1000000) {
    return `${(tokens / 1000000).toFixed(1)}M`;
  } else if (tokens >= 1000) {
    return `${(tokens / 1000).toFixed(1)}k`;
  }
  return tokens.toString();
}

export const DEFAULT_CONTEXT_LIMIT = 128000;
export const SUMMARIZE_THRESHOLD = 0.75;
