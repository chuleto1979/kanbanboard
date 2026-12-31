import { afterEach, describe, expect, it, vi } from "vitest";
import { initialData } from "@/lib/kanban";
import { BoardApiError, fetchBoard, saveBoard } from "@/lib/board-api";

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

describe("board API", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("loads the authenticated board from the same origin", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(initialData));
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchBoard()).resolves.toEqual(initialData);
    expect(fetchMock).toHaveBeenCalledWith("/api/board", {
      credentials: "same-origin",
    });
  });

  it("saves board changes and returns the persisted board", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(initialData));
    vi.stubGlobal("fetch", fetchMock);

    await expect(saveBoard(initialData)).resolves.toEqual(initialData);
    expect(fetchMock).toHaveBeenCalledWith("/api/board", {
      method: "PUT",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(initialData),
    });
  });

  it.each([
    [401, "Your sign-in has expired. Please sign in again."],
    [404, "Your board could not be found."],
    [
      422,
      "The server rejected the board data. Reload the page and try again.",
    ],
  ])("explains board API status %s", async (status, message) => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse({ detail: "request failed" }, status))
    );

    await expect(fetchBoard()).rejects.toMatchObject({
      name: "BoardApiError",
      status,
      message,
    } satisfies Partial<BoardApiError>);
  });

  it("reports rejected saves without returning an unsaved board", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse({ detail: "invalid board" }, 422))
    );

    await expect(saveBoard(initialData)).rejects.toMatchObject({
      name: "BoardApiError",
      status: 422,
      message: "The server rejected the board data. Reload the page and try again.",
    });
  });
});
