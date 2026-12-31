import type { BoardData } from "@/lib/kanban";

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export type AIChatResponse = {
  reply: string;
  board_update: BoardData | null;
};

export class AIChatApiError extends Error {
  constructor(readonly status: number) {
    const message =
      status === 401
        ? "Your sign-in has expired. Please sign in again."
        : status === 422
          ? "Your message was rejected. Shorten it and try again."
          : status === 502
            ? "The AI request failed. Your board was not changed. Try again."
            : status === 503
              ? "The AI service is not configured or available."
              : `Unable to send your message (HTTP ${status}).`;
    super(message);
    this.name = "AIChatApiError";
  }
}

export const sendChatMessage = async (
  question: string,
  history: ChatMessage[]
): Promise<AIChatResponse> => {
  const response = await fetch("/api/ai/chat", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, history }),
  });
  if (!response.ok) {
    throw new AIChatApiError(response.status);
  }
  return (await response.json()) as AIChatResponse;
};
