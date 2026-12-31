"use client";

import { useState, type FormEvent } from "react";
import {
  AIChatApiError,
  sendChatMessage,
  type ChatMessage,
} from "@/lib/ai-chat-api";
import type { BoardData } from "@/lib/kanban";

type AIChatSidebarProps = {
  disabled: boolean;
  onBoardUpdate: (board: BoardData) => void;
  onPendingChange: (isPending: boolean) => void;
};

const MAX_HISTORY_MESSAGES = 20;

export const AIChatSidebar = ({
  disabled,
  onBoardUpdate,
  onPendingChange,
}: AIChatSidebarProps) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const question = draft.trim();
    if (!question || disabled || isPending) {
      return;
    }

    setError(null);
    setIsPending(true);
    setPendingQuestion(question);
    onPendingChange(true);

    try {
      const response = await sendChatMessage(
        question,
        messages.slice(-MAX_HISTORY_MESSAGES)
      );
      if (response.board_update) {
        onBoardUpdate(response.board_update);
      }
      const nextMessages: ChatMessage[] = [
        { role: "user", content: question },
        { role: "assistant", content: response.reply },
      ];
      setMessages((current) =>
        [...current, ...nextMessages].slice(-MAX_HISTORY_MESSAGES)
      );
      setDraft("");
    } catch (requestError) {
      setError(
        requestError instanceof AIChatApiError
          ? requestError.message
          : "Unable to reach the AI service. Check your connection and try again."
      );
    } finally {
      setPendingQuestion(null);
      setIsPending(false);
      onPendingChange(false);
    }
  };

  return (
    <aside
      aria-label="AI board assistant"
      aria-busy={isPending}
      className="flex min-h-[520px] flex-col rounded-3xl border border-[var(--stroke)] bg-white/90 p-5 shadow-[var(--shadow)]"
    >
      <header className="border-b border-[var(--stroke)] pb-4">
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[var(--gray-text)]">
          Board assistant
        </p>
        <h2 className="mt-2 font-display text-xl font-semibold text-[var(--navy-dark)]">
          AI chat
        </h2>
        <p className="mt-1 text-sm leading-5 text-[var(--gray-text)]">
          Ask a question or request a board change.
        </p>
      </header>

      <div
        role="log"
        aria-label="Conversation"
        className="mt-4 flex-1 space-y-3 overflow-y-auto"
      >
        {messages.length === 0 && !pendingQuestion && (
          <p className="rounded-2xl bg-[var(--surface)] p-3 text-sm text-[var(--gray-text)]">
            Your conversation will appear here.
          </p>
        )}
        {messages.map((message, index) => (
          <div
            key={`${index}-${message.role}`}
            className={
              message.role === "user"
                ? "ml-5 rounded-2xl bg-[var(--primary-blue)] p-3 text-sm text-white"
                : "mr-5 rounded-2xl bg-[var(--surface)] p-3 text-sm text-[var(--navy-dark)]"
            }
          >
            <p className="mb-1 text-xs font-semibold">
              {message.role === "user" ? "You" : "Assistant"}
            </p>
            <p className="whitespace-pre-wrap">{message.content}</p>
          </div>
        ))}
        {pendingQuestion && (
          <div className="ml-5 rounded-2xl bg-[var(--primary-blue)] p-3 text-sm text-white">
            <p className="mb-1 text-xs font-semibold">You</p>
            <p className="whitespace-pre-wrap">{pendingQuestion}</p>
          </div>
        )}
        {isPending && (
          <p role="status" className="text-sm text-[var(--gray-text)]">
            Assistant is thinking...
          </p>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <form onSubmit={handleSubmit} className="mt-4 border-t border-[var(--stroke)] pt-4">
        <label
          htmlFor="ai-chat-message"
          className="mb-2 block text-sm font-semibold text-[var(--navy-dark)]"
        >
          Message
        </label>
        <textarea
          id="ai-chat-message"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={4000}
          rows={3}
          disabled={disabled || isPending}
          placeholder="Ask about your board..."
          className="w-full resize-y rounded-xl border border-[var(--stroke)] bg-white px-3 py-2 text-sm text-[var(--navy-dark)] outline-none focus:border-[var(--primary-blue)] disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={disabled || isPending || !draft.trim()}
          className="mt-3 w-full rounded-full bg-[var(--secondary-purple)] px-5 py-3 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
        >
          {isPending ? "Thinking..." : "Send"}
        </button>
      </form>
    </aside>
  );
};
