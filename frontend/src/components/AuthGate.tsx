"use client";

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";

type AuthGateProps = {
  children: ReactNode;
};

type AuthResponse = {
  authenticated: boolean;
};

type AuthState = "checking" | "signed-out" | "signed-in" | "error";

export const AuthGate = ({ children }: AuthGateProps) => {
  const [authState, setAuthState] = useState<AuthState>("checking");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const checkSession = useCallback(async () => {
    setAuthState("checking");
    setError("");

    try {
      const response = await fetch("/api/auth/session");
      if (!response.ok) {
        throw new Error("Session check failed");
      }
      const result: AuthResponse = await response.json();
      setAuthState(result.authenticated ? "signed-in" : "signed-out");
    } catch {
      setError("Unable to verify your sign-in. Please try again.");
      setAuthState("error");
    }
  }, []);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      if (response.status === 401) {
        setError("Incorrect username or password.");
        return;
      }
      if (!response.ok) {
        throw new Error("Sign-in failed");
      }

      const result: AuthResponse = await response.json();
      if (!result.authenticated) {
        throw new Error("Sign-in response was not authenticated");
      }
      setAuthState("signed-in");
    } catch {
      setError("Unable to sign in. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLogout = async () => {
    setError("");
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) {
        throw new Error("Sign-out failed");
      }
      setUsername("");
      setPassword("");
      setAuthState("signed-out");
    } catch {
      setError("Unable to sign out. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (authState === "checking") {
    return (
      <main className="flex min-h-screen items-center justify-center text-sm text-[var(--gray-text)]">
        <p role="status">Checking sign-in status...</p>
      </main>
    );
  }

  if (authState === "error") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6">
        <p role="alert" className="text-sm text-[var(--gray-text)]">
          {error}
        </p>
        <button
          type="button"
          onClick={() => void checkSession()}
          className="rounded-full bg-[var(--secondary-purple)] px-5 py-3 text-sm font-semibold text-white"
        >
          Try again
        </button>
      </main>
    );
  }

  if (authState === "signed-in") {
    return (
      <>
        <div className="mx-auto flex max-w-[1500px] justify-end px-6 pt-4">
          {error && (
            <p role="alert" className="mr-4 self-center text-sm text-red-700">
              {error}
            </p>
          )}
          <button
            type="button"
            onClick={() => void handleLogout()}
            disabled={isSubmitting}
            className="rounded-full border border-[var(--stroke)] px-4 py-2 text-sm font-semibold text-[var(--navy-dark)] transition hover:border-[var(--primary-blue)] disabled:opacity-60"
          >
            {isSubmitting ? "Signing out..." : "Log out"}
          </button>
        </div>
        {children}
      </>
    );
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[var(--surface)] px-6 py-12">
      <div className="pointer-events-none absolute left-0 top-0 h-[420px] w-[420px] -translate-x-1/3 -translate-y-1/3 rounded-full bg-[radial-gradient(circle,_rgba(32,157,215,0.25)_0%,_rgba(32,157,215,0.05)_55%,_transparent_70%)]" />
      <form
        onSubmit={handleLogin}
        className="relative w-full max-w-md rounded-[32px] border border-[var(--stroke)] bg-white/90 p-8 shadow-[var(--shadow)]"
      >
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[var(--gray-text)]">
          Kanban Studio
        </p>
        <h1 className="mt-3 font-display text-3xl font-semibold text-[var(--navy-dark)]">
          Sign in
        </h1>
        <p className="mt-2 text-sm text-[var(--gray-text)]">
          Sign in to view your project board.
        </p>
        <div className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="username"
              className="mb-1 block text-sm font-semibold text-[var(--navy-dark)]"
            >
              Username
            </label>
            <input
              id="username"
              name="username"
              autoComplete="username"
              required
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className="w-full rounded-xl border border-[var(--stroke)] bg-white px-3 py-2.5 text-sm text-[var(--navy-dark)] outline-none focus:border-[var(--primary-blue)]"
            />
          </div>
          <div>
            <label
              htmlFor="password"
              className="mb-1 block text-sm font-semibold text-[var(--navy-dark)]"
            >
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded-xl border border-[var(--stroke)] bg-white px-3 py-2.5 text-sm text-[var(--navy-dark)] outline-none focus:border-[var(--primary-blue)]"
            />
          </div>
        </div>
        {error && (
          <p role="alert" className="mt-4 text-sm text-red-700">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={isSubmitting}
          className="mt-6 w-full rounded-full bg-[var(--secondary-purple)] px-5 py-3 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
        >
          {isSubmitting ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </main>
  );
};
