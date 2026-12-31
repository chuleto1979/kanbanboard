import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AIChatSidebar } from "@/components/AIChatSidebar";

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

describe("AIChatSidebar", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows pending state and preserves completed conversation history", async () => {
    const resolveResponses: ((response: Response) => void)[] = [];
    const fetchMock = vi.fn().mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveResponses.push(resolve);
        })
    );
    vi.stubGlobal("fetch", fetchMock);
    const onBoardUpdate = vi.fn();
    const onPendingChange = vi.fn();
    const props = {
      disabled: false,
      onBoardUpdate,
      onClose: vi.fn(),
      onPendingChange,
    };
    const user = userEvent.setup();

    const { rerender } = render(<AIChatSidebar {...props} isOpen />);
    const messageInput = screen.getByLabelText("Message");
    await user.type(messageInput, "Summarize the board");
    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(screen.getByRole("status")).toHaveTextContent("Assistant is thinking...");
    expect(screen.getByRole("button", { name: "Thinking..." })).toBeDisabled();
    expect(onPendingChange).toHaveBeenLastCalledWith(true);

    resolveResponses[0](
      jsonResponse({ reply: "There are five columns.", board_update: null })
    );

    expect(
      await screen.findByText("There are five columns.")
    ).toBeVisible();
    expect(screen.getByRole("log", { name: "Conversation" })).toHaveTextContent(
      "Summarize the board"
    );
    expect(messageInput).toHaveValue("");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(onPendingChange).toHaveBeenLastCalledWith(false);
    expect(onBoardUpdate).not.toHaveBeenCalled();

    rerender(<AIChatSidebar {...props} isOpen={false} />);
    expect(screen.getByRole("dialog", { hidden: true })).toHaveAttribute(
      "aria-hidden",
      "true"
    );
    rerender(<AIChatSidebar {...props} isOpen />);
    expect(screen.getByText("There are five columns.")).toBeVisible();

    await user.type(messageInput, "Move a card");
    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledTimes(2)
    );
    const secondRequest = JSON.parse(fetchMock.mock.calls[1][1].body as string);
    expect(secondRequest.history).toEqual([
      { role: "user", content: "Summarize the board" },
      { role: "assistant", content: "There are five columns." },
    ]);
    resolveResponses[1](jsonResponse({ reply: "Moved.", board_update: null }));
    expect(await screen.findByText("Moved.")).toBeVisible();
  });

  it("keeps the draft on failure and clears the error after a successful retry", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ detail: "unavailable" }, 503))
      .mockResolvedValueOnce(
        jsonResponse({ reply: "Here is the summary.", board_update: null })
      );
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    render(
      <AIChatSidebar
        disabled={false}
        isOpen
        onBoardUpdate={vi.fn()}
        onClose={vi.fn()}
        onPendingChange={vi.fn()}
      />
    );
    const messageInput = screen.getByLabelText("Message");
    await user.type(messageInput, "Summarize the board");
    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The AI service is not configured or available."
    );
    expect(messageInput).toHaveValue("Summarize the board");

    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByText("Here is the summary.")).toBeVisible();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(messageInput).toHaveValue("");
  });

  it("requests close when Escape is pressed", () => {
    const onClose = vi.fn();

    render(
      <AIChatSidebar
        disabled={false}
        isOpen
        onBoardUpdate={vi.fn()}
        onClose={onClose}
        onPendingChange={vi.fn()}
      />
    );

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

    expect(onClose).toHaveBeenCalledOnce();
  });
});
