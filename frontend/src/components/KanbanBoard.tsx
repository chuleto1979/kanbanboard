"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { KanbanColumn } from "@/components/KanbanColumn";
import { KanbanCardPreview } from "@/components/KanbanCardPreview";
import { AIChatSidebar } from "@/components/AIChatSidebar";
import { BoardApiError, fetchBoard, saveBoard } from "@/lib/board-api";
import { createId, moveCard, type BoardData } from "@/lib/kanban";

export const KanbanBoard = () => {
  const [board, setBoard] = useState<BoardData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isChatPending, setIsChatPending] = useState(false);
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const boardRef = useRef<BoardData | null>(null);
  const isSavingRef = useRef(false);
  const isChatPendingRef = useRef(false);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    })
  );

  const loadBoard = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);

    try {
      const loadedBoard = await fetchBoard();
      boardRef.current = loadedBoard;
      setBoard(loadedBoard);
    } catch (error) {
      boardRef.current = null;
      setBoard(null);
      setLoadError(
        error instanceof BoardApiError
          ? error.message
          : "Unable to load your board. Check your connection and try again."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBoard();
  }, [loadBoard]);

  const persistBoardChange = async (
    update: (current: BoardData) => BoardData
  ): Promise<boolean> => {
    const currentBoard = boardRef.current;
    if (!currentBoard || isSavingRef.current || isChatPendingRef.current) {
      return false;
    }

    const updatedBoard = update(currentBoard);
    if (updatedBoard === currentBoard) {
      return true;
    }

    isSavingRef.current = true;
    setIsSaving(true);
    setSaveError(null);

    try {
      const savedBoard = await saveBoard(updatedBoard);
      boardRef.current = savedBoard;
      setBoard(savedBoard);
      return true;
    } catch (error) {
      setSaveError(
        `Changes were not saved. ${
          error instanceof BoardApiError
            ? error.message
            : "Check your connection and try again."
        }`
      );
      return false;
    } finally {
      isSavingRef.current = false;
      setIsSaving(false);
    }
  };

  const cardsById = useMemo(() => board?.cards ?? {}, [board?.cards]);

  const handleDragStart = (event: DragStartEvent) => {
    if (isSavingRef.current || isChatPendingRef.current) {
      return;
    }
    setActiveCardId(event.active.id as string);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveCardId(null);

    if (
      isSavingRef.current ||
      isChatPendingRef.current ||
      !over ||
      active.id === over.id
    ) {
      return;
    }

    void persistBoardChange((current) => {
      const columns = moveCard(
        current.columns,
        active.id as string,
        over.id as string
      );
      return columns === current.columns ? current : { ...current, columns };
    });
  };

  const handleRenameColumn = (columnId: string, title: string) =>
    persistBoardChange((current) => ({
      ...current,
      columns: current.columns.map((column) =>
        column.id === columnId ? { ...column, title } : column
      ),
    }));

  const handleAddCard = (columnId: string, title: string, details: string) => {
    const id = createId("card");
    return persistBoardChange((current) => ({
      ...current,
      cards: {
        ...current.cards,
        [id]: { id, title, details: details || "No details yet." },
      },
      columns: current.columns.map((column) =>
        column.id === columnId
          ? { ...column, cardIds: [...column.cardIds, id] }
          : column
      ),
    }));
  };

  const handleDeleteCard = (columnId: string, cardId: string) =>
    persistBoardChange((current) => {
      if (!current.cards[cardId]) {
        return current;
      }
      return {
        ...current,
        cards: Object.fromEntries(
          Object.entries(current.cards).filter(([id]) => id !== cardId)
        ),
        columns: current.columns.map((column) =>
          column.id === columnId
            ? {
                ...column,
                cardIds: column.cardIds.filter((id) => id !== cardId),
              }
            : column
        ),
      };
    });

  const handleChatPendingChange = (pending: boolean) => {
    isChatPendingRef.current = pending;
    setIsChatPending(pending);
  };

  const handleAIUpdate = (updatedBoard: BoardData) => {
    boardRef.current = updatedBoard;
    setBoard(updatedBoard);
    setSaveError(null);
  };

  if (!board) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-sm text-[var(--gray-text)]">
        <p role={loadError ? "alert" : "status"}>
          {loadError ?? "Loading your board..."}
        </p>
        {loadError && (
          <button
            type="button"
            onClick={() => void loadBoard()}
            disabled={isLoading}
            className="rounded-full bg-[var(--secondary-purple)] px-5 py-3 font-semibold text-white disabled:opacity-60"
          >
            {isLoading ? "Loading..." : "Try again"}
          </button>
        )}
      </main>
    );
  }

  const activeCard = activeCardId ? cardsById[activeCardId] : null;

  return (
    <div className="relative overflow-hidden">
      <div className="pointer-events-none absolute left-0 top-0 h-[420px] w-[420px] -translate-x-1/3 -translate-y-1/3 rounded-full bg-[radial-gradient(circle,_rgba(32,157,215,0.25)_0%,_rgba(32,157,215,0.05)_55%,_transparent_70%)]" />
      <div className="pointer-events-none absolute bottom-0 right-0 h-[520px] w-[520px] translate-x-1/4 translate-y-1/4 rounded-full bg-[radial-gradient(circle,_rgba(117,57,145,0.18)_0%,_rgba(117,57,145,0.05)_55%,_transparent_75%)]" />

      <main
        aria-busy={isSaving || isChatPending}
        className="relative mx-auto flex min-h-screen max-w-[1500px] flex-col gap-10 px-6 pb-16 pt-12"
      >
        {isSaving && (
          <p role="status" className="text-sm text-[var(--gray-text)]">
            Saving board changes...
          </p>
        )}
        {saveError && (
          <p role="alert" className="text-sm text-red-700">
            {saveError}
          </p>
        )}
        <header className="flex flex-col gap-6 rounded-[32px] border border-[var(--stroke)] bg-white/80 p-8 shadow-[var(--shadow)] backdrop-blur">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.35em] text-[var(--gray-text)]">
                Single Board Kanban
              </p>
              <h1 className="mt-3 font-display text-4xl font-semibold text-[var(--navy-dark)]">
                Kanban Studio
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-6 text-[var(--gray-text)]">
                Keep momentum visible. Rename columns, drag cards between stages,
                and capture quick notes without getting buried in settings.
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--stroke)] bg-[var(--surface)] px-5 py-4">
              <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[var(--gray-text)]">
                Focus
              </p>
              <p className="mt-2 text-lg font-semibold text-[var(--primary-blue)]">
                One board. Five columns. Zero clutter.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {board.columns.map((column) => (
              <div
                key={column.id}
                className="flex items-center gap-2 rounded-full border border-[var(--stroke)] px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[var(--navy-dark)]"
              >
                <span className="h-2 w-2 rounded-full bg-[var(--accent-yellow)]" />
                {column.title}
              </div>
            ))}
          </div>
        </header>

        <div className="grid items-start gap-6 2xl:grid-cols-[minmax(0,1fr)_360px]">
          <DndContext
            sensors={sensors}
            collisionDetection={closestCorners}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
          >
            <section className="grid gap-6 lg:grid-cols-5">
              {board.columns.map((column) => (
                <KanbanColumn
                  key={`${column.id}:${column.title}`}
                  column={column}
                  cards={column.cardIds.map((cardId) => board.cards[cardId])}
                  onRename={handleRenameColumn}
                  onAddCard={handleAddCard}
                  onDeleteCard={handleDeleteCard}
                  disabled={isSaving || isChatPending}
                />
              ))}
            </section>
            <DragOverlay>
              {activeCard ? (
                <div className="w-[260px]">
                  <KanbanCardPreview card={activeCard} />
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
          <AIChatSidebar
            disabled={isSaving}
            onBoardUpdate={handleAIUpdate}
            onPendingChange={handleChatPendingChange}
          />
        </div>
      </main>
    </div>
  );
};
