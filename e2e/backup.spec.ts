import { expect, test, type Browser } from "@playwright/test";
import { FakeServer } from "./fakeServer";
import { addLogin, createVault, signUp } from "./steps";

async function newAccount(browser: Browser) {
  const server = new FakeServer();
  const context = await browser.newContext({ serviceWorkers: "block" });
  await server.attach(context);
  const page = await context.newPage();
  await signUp(page);
  return { server, page };
}

for (const format of ["HushKey Backup", "Encrypted ZIP"]) {
  test(`${format}: download, then import into a new account`, async ({ browser }) => {
    const secret = "246813-backup";
    const old = await newAccount(browser);
    await createVault(old.page, "Family");
    await addLogin(old.page, "Netflix", "joe@home.test", "pa55-word", {
      name: "letter.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Dear Ann\n".repeat(100)),
    });
    await expect.poll(() => old.server.rows("file_attachments").length).toBe(1);

    await old.page.goto("/#/settings/backup");
    await old.page.getByText(format, { exact: true }).click();
    await old.page.getByPlaceholder(/Enter (PIN|password)/).fill(secret);
    const download = old.page.waitForEvent("download");
    await old.page.getByRole("button", { name: "Download Backup" }).click();
    const file = await download;
    await expect(old.page.getByText("Backup created successfully!")).toBeVisible();

    const fresh = await newAccount(browser);
    // The app opens the vault list once more just after sign-up
    await expect(async () => {
      await fresh.page.goto("/#/import");
      await expect(fresh.page.getByText("Drag & drop backup file")).toBeVisible({ timeout: 1000 });
      await fresh.page.waitForTimeout(500);
      await expect(fresh.page).toHaveURL(/import/);
    }).toPass();
    await fresh.page.locator('input[type="file"]').setInputFiles({
      name: file.suggestedFilename(),
      mimeType: "application/octet-stream",
      buffer: await (await import("node:fs/promises")).readFile(await file.path()),
    });
    await fresh.page.locator('input[type="password"]').fill(secret);
    await fresh.page.getByRole("button", { name: "Unlock Backup" }).click();
    await fresh.page.getByRole("button", { name: "Import Selected" }).click();
    await expect(
      fresh.page.getByText("Added 1 items, 1 vaults, 0 categories and 1 attachments.")
    ).toBeVisible();

    await fresh.page.goto("/#/items");
    await fresh.page.getByText("Netflix").first().click();
    await expect(fresh.page.locator('input[value="joe@home.test"]')).toBeVisible();
    await expect(fresh.page.getByText("Family").first()).toBeVisible();
    await expect(fresh.page.getByText("letter.txt")).toBeVisible();
  });
}
