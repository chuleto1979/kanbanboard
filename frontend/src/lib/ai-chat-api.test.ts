import { afterEach, describe, expect, it, vi } from "vitest";
import { initialData } from "@/lib/kanban";
import { AIChatApiError, sendChatMessage } from "@/lib/ai-chat-api";

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

describe("AI chat API", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends the current question and history to the same-origin API", async () => {
    const responseBody = { reply: "Done.", board_update: initialData };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(responseBody));
    vi.stubGlobal("fetch", fetchMock);
    const history = [{ role: "user" as const, content: "Summarize the board" }];

    await expect(
      sendChatMessage("Move the roadmap card", history)
    ).resolves.toEqual(responseBody);

    expect(fetchMock).toHaveBeenCalledWith("/api/ai/chat", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question: "Move the roadmap card",
        history,
      }),
    });
  });

  it.each([
    [401, "Your sign-in has expired. Please sign in again."],
    [422, "Your message was rejected. Shorten it and try again."],
    [502, "The AI request failed. Your board was not changed. Try again."],
    [503, "The AI service is not configured or available."],
  ])("explains AI chat API status %s", async (status, message) => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse({ detail: "request failed" }, status))
    );

    await expect(sendChatMessage("Summarize the board", [])).rejects.toMatchObject({
      name: "AIChatApiError",
      status,
      message,
    } satisfies Partial<AIChatApiError>);
  });
});
