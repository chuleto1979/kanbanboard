import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { KanbanBoard } from "@/components/KanbanBoard";
import { initialData, type BoardData } from "@/lib/kanban";

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const copyBoard = (board: BoardData): BoardData =>
  JSON.parse(JSON.stringify(board)) as BoardData;

describe("KanbanBoard", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("loads the board from the API instead of using frontend defaults", async () => {
    const remoteBoard = copyBoard(initialData);
    remoteBoard.columns[0].title = "Loaded from server";
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(remoteBoard));
    vi.stubGlobal("fetch", fetchMock);

    render(<KanbanBoard />);

    expect(screen.getByRole("status")).toHaveTextContent("Loading your board...");
    expect(await screen.findByRole("heading", { name: "Kanban Studio" })).toBeVisible();
    expect(
      within(screen.getByTestId("column-col-backlog")).getByLabelText(
        "Column title"
      )
    ).toHaveValue("Loaded from server");
    expect(fetchMock).toHaveBeenCalledWith("/api/board", {
      credentials: "same-origin",
    });
  });

  it("renames columns and persists adding and removing cards", async () => {
    const fetchMock = vi.fn().mockImplementation(
      (_url: string, options?: RequestInit) =>
        Promise.resolve(
          options?.method === "PUT"
            ? jsonResponse(JSON.parse(options.body as string))
            : jsonResponse(initialData)
        )
    );
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    render(<KanbanBoard />);
    let firstColumn = await screen.findByTestId("column-col-backlog");
    const columnTitle = within(firstColumn).getByLabelText("Column title");
    await user.clear(columnTitle);
    await user.type(columnTitle, "Ideas");
    fireEvent.keyDown(columnTitle, { key: "Enter" });

    await waitFor(() => expect(columnTitle).toHaveValue("Ideas"));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/board",
        expect.objectContaining({ method: "PUT" })
      )
    );
    await waitFor(() =>
      expect(screen.getByRole("main")).toHaveAttribute("aria-busy", "false")
    );
    firstColumn = screen.getByTestId("column-col-backlog");
    const renameRequest = fetchMock.mock.calls.find(
      ([, options]) => options?.method === "PUT"
    );
    expect(JSON.parse(renameRequest?.[1]?.body as string).columns[0].title).toBe(
      "Ideas"
    );

    await user.click(within(firstColumn).getByRole("button", { name: /add a card/i }));
    await user.type(within(firstColumn).getByPlaceholderText("Card title"), "New card");
    await user.type(within(firstColumn).getByPlaceholderText("Details"), "Notes");
    await user.click(within(firstColumn).getByRole("button", { name: /add card/i }));
    expect(await within(firstColumn).findByText("New card")).toBeVisible();

    await user.click(
      within(firstColumn).getByRole("button", { name: "Delete New card" })
    );
    await waitFor(() =>
      expect(within(firstColumn).queryByText("New card")).not.toBeInTheDocument()
    );
    expect(fetchMock.mock.calls.filter(([, options]) => options?.method === "PUT"))
      .toHaveLength(3);
  });

  it("keeps failed additions unsaved and preserves the form for retry", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(initialData))
      .mockResolvedValueOnce(jsonResponse({ detail: "database unavailable" }, 500))
      .mockImplementationOnce((_url: string, options?: RequestInit) =>
        Promise.resolve(jsonResponse(JSON.parse(options?.body as string)))
      );
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    render(<KanbanBoard />);
    const firstColumn = await screen.findByTestId("column-col-backlog");
    await user.click(within(firstColumn).getByRole("button", { name: /add a card/i }));
    const titleInput = within(firstColumn).getByPlaceholderText("Card title");
    await user.type(titleInput, "Retry this card");
    await user.click(within(firstColumn).getByRole("button", { name: /add card/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Changes were not saved."
    );
    expect(within(firstColumn).queryByText("Retry this card")).not.toBeInTheDocument();
    expect(titleInput).toHaveValue("Retry this card");

    await user.click(within(firstColumn).getByRole("button", { name: /add card/i }));
    expect(await within(firstColumn).findByText("Retry this card")).toBeVisible();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows a recoverable load error", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ detail: "unavailable" }, 503))
      .mockResolvedValueOnce(jsonResponse(initialData));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    render(<KanbanBoard />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to load your board (HTTP 503)."
    );
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByTestId("column-col-backlog")).toBeVisible();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("applies a board update returned by the AI chat API", async () => {
    const updatedBoard = copyBoard(initialData);
    updatedBoard.columns[0].cardIds = updatedBoard.columns[0].cardIds.filter(
      (cardId) => cardId !== "card-1"
    );
    updatedBoard.columns[2].cardIds.push("card-1");
    updatedBoard.cards["card-1"].title = "Roadmap themes prioritized";
    const fetchMock = vi.fn().mockImplementation(
      (url: string) =>
        Promise.resolve(
          url === "/api/ai/chat"
            ? jsonResponse({
                reply: "I moved the roadmap card to In Progress.",
                board_update: updatedBoard,
              })
            : jsonResponse(initialData)
        )
    );
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    render(<KanbanBoard />);

    await screen.findByTestId("column-col-backlog");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Open AI chat" }));
    expect(
      screen.getByRole("dialog", { name: "AI board assistant" })
    ).toBeVisible();
    await user.type(
      screen.getByLabelText("Message"),
      "Move the roadmap card to In Progress"
    );
    await user.click(screen.getByRole("button", { name: "Send" }));

    const progressColumn = screen.getByTestId("column-col-progress");
    expect(
      await within(progressColumn).findByText("Roadmap themes prioritized")
    ).toBeVisible();
    expect(screen.getByText("I moved the roadmap card to In Progress.")).toBeVisible();
    expect(
      within(screen.getByTestId("column-col-backlog")).queryByTestId(
        "card-card-1"
      )
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Close AI chat" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Open AI chat" }));
    expect(screen.getByText("I moved the roadmap card to In Progress.")).toBeVisible();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/ai/chat",
      expect.objectContaining({ method: "POST" })
    );
  });
});
