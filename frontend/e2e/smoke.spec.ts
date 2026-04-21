import { expect, test } from "@playwright/test"

test("profiles page renders", async ({ page }) => {
  await page.goto("/")
  await expect(page.getByRole("heading", { name: "Safety profiles" })).toBeVisible()
})

test("model browser page renders", async ({ page }) => {
  await page.goto("/models")
  await expect(page.getByRole("heading", { name: "Model browser" })).toBeVisible()
})
