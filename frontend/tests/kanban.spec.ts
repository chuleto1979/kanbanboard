import { expect, test, type Page } from "@playwright/test";

type TestBoard = {
  columns: { id: string; title: string; cardIds: string[] }[];
  cards: Record<string, { id: string; title: string; details: string }>;
};

const signIn = async (page: Page) => {
  await page.goto("/");
  await page.getByLabel("Username").fill("user");
  await page.getByLabel("Password").fill("password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Kanban Studio" })).toBeVisible();
};

const boardSave = (page: Page) =>
  page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/board") &&
      response.request().method() === "PUT"
  );

const moveCardToColumn = async (
  page: Page,
  cardId: string,
  columnId: string
) => {
  const card = page.getByTestId(`card-${cardId}`);
  const targetColumn = page.getByTestId(`column-${columnId}`);
  await card.scrollIntoViewIfNeeded();
  const targetCards = targetColumn.locator('[data-testid^="card-"]');
  const dropTarget =
    (await targetCards.count()) > 0
      ? targetCards.first()
      : targetColumn.getByText("Drop a card here");
  await dropTarget.scrollIntoViewIfNeeded();
  const cardBox = await card.boundingBox();
  const dropTargetBox = await dropTarget.boundingBox();
  if (!cardBox || !dropTargetBox) {
    throw new Error("Unable to resolve drag coordinates.");
  }

  await page.mouse.move(
    cardBox.x + cardBox.width / 2,
    cardBox.y + cardBox.height / 2
  );
  await page.mouse.down();
  await page.mouse.move(
    dropTargetBox.x + dropTargetBox.width / 2,
    dropTargetBox.y + dropTargetBox.height / 2,
    { steps: 12 }
  );
  await page.mouse.up();
};

test("requires sign-in and rejects incorrect credentials", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByText("Align roadmap themes")).not.toBeVisible();

  await page.getByLabel("Username").fill("user");
  await page.getByLabel("Password").fill("wrong");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page.getByText("Incorrect username or password.")).toBeVisible();
  await expect(page.getByText("Align roadmap themes")).not.toBeVisible();
});

test("signs in, restores the session after reload, and logs out", async ({
  page,
}) => {
  await signIn(page);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Kanban Studio" })).toBeVisible();

  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByText("Align roadmap themes")).not.toBeVisible();
});

test("loads five columns after sign-in", async ({ page }) => {
  await signIn(page);
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
});

test("adds a card to a column", async ({ page }) => {
  await signIn(page);
  const firstColumn = page.locator('[data-testid^="column-"]').first();
  await firstColumn.getByRole("button", { name: /add a card/i }).click();
  await firstColumn.getByPlaceholder("Card title").fill("Playwright card");
  await firstColumn.getByPlaceholder("Details").fill("Added via e2e.");
  await firstColumn.getByRole("button", { name: /add card/i }).click();
  await expect(firstColumn.getByText("Playwright card")).toBeVisible();

  const response = boardSave(page);
  await firstColumn
    .locator('[data-testid^="card-"]')
    .filter({ hasText: "Playwright card" })
    .getByRole("button", { name: "Delete Playwright card" })
    .click();
  await response;
  await expect(firstColumn.getByText("Playwright card")).not.toBeVisible();
});

test("moves a card between columns", async ({ page }) => {
  await signIn(page);
  const initialBoard = (await page.evaluate(async () => {
    const response = await fetch("/api/board");
    if (!response.ok) {
      throw new Error("Unable to load board for drag test.");
    }
    return response.json();
  })) as TestBoard;
  const sourceColumn = initialBoard.columns.find(
    (column) => column.cardIds.length > 1
  );
  const cardId = sourceColumn?.cardIds[0];
  const targetColumn = initialBoard.columns.find(
    (column) => column.id !== sourceColumn?.id && column.cardIds.length > 0
  );
  if (!sourceColumn || !cardId || !targetColumn) {
    throw new Error("The board needs two populated columns for the drag test.");
  }

  const target = page.getByTestId(`column-${targetColumn.id}`);
  const response = boardSave(page);
  await moveCardToColumn(page, cardId, targetColumn.id);
  await response;
  await expect(target.getByTestId(`card-${cardId}`)).toBeVisible();

  await page.reload();
  await expect(
    page
      .getByTestId(`column-${targetColumn.id}`)
      .getByTestId(`card-${cardId}`)
  ).toBeVisible();

  const restoreResponse = boardSave(page);
  await moveCardToColumn(page, cardId, sourceColumn.id);
  await restoreResponse;
  await expect(
    page
      .getByTestId(`column-${sourceColumn.id}`)
      .getByTestId(`card-${cardId}`)
  ).toBeVisible();
});

test("persists column renames and card creation across reloads", async ({
  page,
}) => {
  await signIn(page);
  const column = page.getByTestId("column-col-backlog");
  const title = column.getByLabel("Column title");
  await title.fill("Persisted backlog");
  const renameResponse = boardSave(page);
  await title.press("Enter");
  await renameResponse;
  await expect(title).toHaveValue("Persisted backlog");

  await column.getByRole("button", { name: /add a card/i }).click();
  await column.getByPlaceholder("Card title").fill("Persistence test card");
  await column.getByPlaceholder("Details").fill("Saved through the board API.");
  const addResponse = boardSave(page);
  await column.getByRole("button", { name: /add card/i }).click();
  await addResponse;
  await expect(column.getByText("Persistence test card")).toBeVisible();

  await page.reload();
  const reloadedColumn = page.getByTestId("column-col-backlog");
  await expect(reloadedColumn.getByLabel("Column title")).toHaveValue(
    "Persisted backlog"
  );
  await expect(reloadedColumn.getByText("Persistence test card")).toBeVisible();

  const deleteResponse = boardSave(page);
  await reloadedColumn
    .locator('[data-testid^="card-"]')
    .filter({ hasText: "Persistence test card" })
    .getByRole("button", { name: "Delete Persistence test card" })
    .click();
  await deleteResponse;

  const restoreTitleResponse = boardSave(page);
  const restoredTitle = reloadedColumn.getByLabel("Column title");
  await restoredTitle.fill("Backlog");
  await restoredTitle.press("Enter");
  await restoreTitleResponse;
  await expect(restoredTitle).toHaveValue("Backlog");
});

test("sends AI chat and applies its returned board update", async ({ page }) => {
  await signIn(page);
  const board = (await page.evaluate(async () => {
    const response = await fetch("/api/board");
    if (!response.ok) {
      throw new Error("Unable to load board for the AI chat test.");
    }
    return response.json();
  })) as TestBoard;
  const updatedBoard = JSON.parse(JSON.stringify(board)) as TestBoard;
  const backlog = updatedBoard.columns.find(
    (column) => column.id === "col-backlog"
  );
  const inProgress = updatedBoard.columns.find(
    (column) => column.id === "col-progress"
  );
  if (!backlog || !inProgress || !updatedBoard.cards["card-1"]) {
    throw new Error("Expected board data is missing.");
  }
  backlog.cardIds = backlog.cardIds.filter((cardId) => cardId !== "card-1");
  inProgress.cardIds.push("card-1");
  updatedBoard.cards["card-1"].title = "Roadmap themes prioritized";

  let requestBody: unknown;
  await page.route("**/api/ai/chat", async (route) => {
    requestBody = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        reply: "I moved the roadmap card to In Progress.",
        board_update: updatedBoard,
      }),
    });
  });

  const chatPanel = page.locator("#ai-chat-popup");
  await expect(chatPanel).toBeHidden();
  await page.getByRole("button", { name: "Open AI chat" }).click();
  const chat = page.getByRole("dialog", { name: "AI board assistant" });
  await expect(chatPanel).toBeVisible();
  await chat
    .getByLabel("Message")
    .fill("Move the roadmap card to In Progress");
  await chat.getByRole("button", { name: "Send" }).click();

  await expect(
    chat.getByText("I moved the roadmap card to In Progress.")
  ).toBeVisible();
  await expect(
    page
      .getByTestId("column-col-progress")
      .getByTestId("card-card-1")
      .getByText("Roadmap themes prioritized")
  ).toBeVisible();
  expect(requestBody).toEqual({
    question: "Move the roadmap card to In Progress",
    history: [],
  });
  await chat.getByRole("button", { name: "Close chat window" }).click();
  await expect(chatPanel).toBeHidden();
  await expect(page.getByRole("button", { name: "Open AI chat" })).toBeFocused();
  await page.getByRole("button", { name: "Open AI chat" }).click();
  await expect(
    chat.getByText("I moved the roadmap card to In Progress.")
  ).toBeVisible();
});
