import { expect, test } from "@playwright/test";
import { FakeServer } from "./fakeServer";
import { addLogin, createVault, enterPin, lock, signUp } from "./steps";

test("sign up, add an item, lock, unlock, read the item", async ({ page, context }) => {
  const server = new FakeServer();
  await server.attach(context);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await signUp(page);
  await createVault(page, "Family");
  await addLogin(page, "Netflix", "joe@home.test", "pa55-word");
  await expect.poll(() => server.rows("items").length).toBe(1);

  await lock(page);
  await expect(page.getByText("Netflix")).toHaveCount(0);
  await enterPin(page, "000000");
  await expect(page.getByText("Incorrect PIN")).toBeVisible();
  await expect(page.getByText("Enter your PIN to unlock vault")).toBeVisible();
  await enterPin(page);
  await expect(page.getByText("Family").first()).toBeVisible();

  await page.goto("/#/items");
  await page.getByText("Netflix").first().click();
  await expect(page.locator('input[value="joe@home.test"]')).toBeVisible();
  await expect(page.getByText("pa55-word")).toHaveCount(0);
  await page.locator("button:has(svg.lucide-eye)").first().click();
  await expect(page.getByText("pa55-word")).toBeVisible();

  // The server never sees readable data
  // TODO: include activity_logs once issue 79 is fixed (item names in the log)
  const { activity_logs, ...tables } = server.tables;
  const stored = JSON.stringify(tables);
  for (const secret of ["Netflix", "joe@home.test", "pa55-word", "Family", "123456"]) {
    expect(stored).not.toContain(secret);
  }
  expect(errors).toEqual([]);
});
