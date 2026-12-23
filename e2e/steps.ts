import { expect, type Page } from "@playwright/test";

export async function enterPin(page: Page, pin = "123456") {
  for (const digit of pin) {
    await page.getByRole("button", { name: digit, exact: true }).click();
  }
}

export async function signUp(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Sign Up" }).click();
  await page.getByPlaceholder("Email").fill("a@example.com");
  await page.getByPlaceholder("Password").fill("Passw0rd!x");
  await page.getByRole("button", { name: "Create Account" }).click();
  await page.getByPlaceholder("Your name").fill("Ann");
  await page.getByRole("button", { name: "Continue" }).click();
  await enterPin(page);
  await expect(page.getByText("Confirm your PIN")).toBeVisible();
  await enterPin(page);
  await page.getByText("PIN Only").click();
  await page.getByRole("button", { name: "Finish Setup" }).click();
  await expect(page.getByText("Your Vaults")).toBeVisible({ timeout: 15_000 });
}

export async function createVault(page: Page, name: string) {
  await page.goto("/#/vaults");
  await page.getByText("Create New Vault").first().click();
  await page.getByPlaceholder("e.g. Personal, Work, Family").fill(name);
  await page.getByRole("button", { name: "Create Vault", exact: true }).last().click();
  await expect(page.getByText(name).first()).toBeVisible();
}

export async function addLogin(
  page: Page,
  name: string,
  username: string,
  password: string,
  file?: { name: string; mimeType: string; buffer: Buffer }
) {
  await page.goto("/#/items/new?type=LOGIN");
  // The form resets once, when the vaults arrive
  await expect(page.locator("select").first()).not.toHaveValue("");
  await page.getByPlaceholder("Description").fill(name);
  await page.getByPlaceholder("e.g. user@example.com").fill(username);
  await page.getByPlaceholder("Enter password").fill(password);
  if (file) await page.locator('input[type="file"]').last().setInputFiles(file);
  await page.getByRole("button", { name: "Save Item" }).click();
  await expect(page).not.toHaveURL(/items\/new/);
}

export async function lock(page: Page) {
  await page.getByTitle("Lock Vault").click();
  await expect(page.getByText("Enter your PIN to unlock vault")).toBeVisible();
}
