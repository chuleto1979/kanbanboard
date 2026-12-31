import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthGate } from "@/components/AuthGate";

const authResponse = (authenticated: boolean, status = 200) =>
  new Response(JSON.stringify({ authenticated }), {
    status,
    headers: { "Content-Type": "application/json" },
  });

describe("AuthGate", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps the board hidden when the session is signed out", async () => {
    const fetchMock = vi.fn().mockResolvedValue(authResponse(false));
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AuthGate>
        <p>Private board</p>
      </AuthGate>
    );

    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeVisible();
    expect(screen.queryByText("Private board")).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/session");
  });

  it("does not submit when credentials are empty", async () => {
    const fetchMock = vi.fn().mockResolvedValue(authResponse(false));
    vi.stubGlobal("fetch", fetchMock);

    render(<AuthGate />);
    await userEvent.click(
      await screen.findByRole("button", { name: "Sign in" })
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("shows a recoverable error when the session cannot be checked", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("Network unavailable"))
      .mockResolvedValueOnce(authResponse(false));
    vi.stubGlobal("fetch", fetchMock);

    render(<AuthGate><p>Private board</p></AuthGate>);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to verify your sign-in. Please try again."
    );
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeVisible();
    expect(screen.queryByText("Private board")).not.toBeInTheDocument();
  });

  it("shows an error for rejected credentials", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(authResponse(false))
      .mockResolvedValueOnce(authResponse(false, 401));
    vi.stubGlobal("fetch", fetchMock);

    render(<AuthGate><p>Private board</p></AuthGate>);
    await userEvent.type(await screen.findByLabelText("Username"), "user");
    await userEvent.type(screen.getByLabelText("Password"), "wrong");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Incorrect username or password."
    );
    expect(screen.queryByText("Private board")).not.toBeInTheDocument();
  });

  it("shows the board after sign-in and returns to the form on logout", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(authResponse(false))
      .mockResolvedValueOnce(authResponse(true))
      .mockResolvedValueOnce(authResponse(false));
    vi.stubGlobal("fetch", fetchMock);

    render(<AuthGate><p>Private board</p></AuthGate>);
    await userEvent.type(await screen.findByLabelText("Username"), "user");
    await userEvent.type(screen.getByLabelText("Password"), "password");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Private board")).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Log out" }));

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Sign in" })).toBeVisible()
    );
    expect(screen.queryByText("Private board")).not.toBeInTheDocument();
  });
});
