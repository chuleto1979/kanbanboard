import type { BoardData } from "@/lib/kanban";

type BoardOperation = "load" | "save";

export class BoardApiError extends Error {
  constructor(
    readonly status: number,
    operation: BoardOperation
  ) {
    const action = operation === "load" ? "load" : "save";
    const message =
      status === 401
        ? operation === "load"
          ? "Your sign-in has expired. Please sign in again."
          : "Your sign-in has expired. Sign in again to retry."
        : status === 404
          ? "Your board could not be found."
          : status === 422
            ? "The server rejected the board data. Reload the page and try again."
            : `Unable to ${action} your board (HTTP ${status}).`;
    super(message);
    this.name = "BoardApiError";
  }
}

export const fetchBoard = async (): Promise<BoardData> => {
  const response = await fetch("/api/board", { credentials: "same-origin" });
  if (!response.ok) {
    throw new BoardApiError(response.status, "load");
  }
  return (await response.json()) as BoardData;
};

export const saveBoard = async (board: BoardData): Promise<BoardData> => {
  const response = await fetch("/api/board", {
    method: "PUT",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(board),
  });
  if (!response.ok) {
    throw new BoardApiError(response.status, "save");
  }
  return (await response.json()) as BoardData;
};
