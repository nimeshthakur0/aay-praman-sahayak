import { expect, test, type Page } from "@playwright/test";

/** Live Claude calls take seconds; the rule-based fallback is instant. */
const AI = { timeout: 60_000 };

/** One application, end to end, through all three officers. Each run starts by resetting the demo data. */

test.beforeEach(async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "डेमो डेटा रीसेट करें" }).click();
  await expect(page.getByText("डेमो डेटा फिर से तैयार")).toBeVisible();
});

const APP = "AAY-2026-04121";
const shot = (page: Page, name: string) =>
  process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }) : Promise.resolve();

async function loginAs(page: Page, role: "लेखपाल" | "राजस्व निरीक्षक" | "तहसीलदार") {
  await page.goto("/login");
  await page.getByRole("button", { name: new RegExp(`^${role}`) }).click();
  await expect(page.getByRole("heading", { name: /नमस्ते/ })).toBeVisible();
}

async function logout(page: Page) {
  await page.getByRole("button", { name: "लॉग आउट" }).click();
  await expect(page).toHaveURL(/\/login/);
}

test("an income certificate moves from Lekhpal to Tehsildar and is issued", async ({ page }) => {
  await loginAs(page, "लेखपाल");
  await shot(page, "01-lekhpal-queue");
  const cards = page.locator("main a[href^='/a/']");
  await expect(cards.first()).toContainText("दिन विलंब");

  await cards.filter({ hasText: "सीता देवी" }).click();
  await page.getByRole("button", { name: /जाँच बिंदु बनवाएँ/ }).click();
  await expect(page.getByText("स्थल पर जाँचें")).toBeVisible(AI);
  await page.getByRole("textbox", { name: /स्थल पर क्या देखा/ }).fill("पति रामलाल ईंट भट्ठे पर मज़दूरी करते हैं, कच्चा मकान, कोई भूमि नहीं।");
  await page.getByRole("button", { name: /AI से आख्या लिखवाएँ/ }).click();
  const report = page.getByRole("textbox", { name: /आख्या \(राजस्व निरीक्षक/ });
  await expect(report).not.toBeEmpty(AI);
  await shot(page, "02-lekhpal-step");
  await page.getByRole("button", { name: "आख्या सहित राजस्व निरीक्षक को भेजें" }).click();
  await expect(page.getByRole("status")).toContainText(APP);
  await logout(page);

  await loginAs(page, "राजस्व निरीक्षक");
  await page.goto(`/a/${APP}`);
  await page.getByRole("button", { name: /AI सारांश/ }).click();
  await page.getByRole("button", { name: /नोट संस्तुति में डालें/ }).click(AI);
  await page.getByRole("button", { name: "स्वीकृति संस्तुति", exact: true }).click();
  await shot(page, "03-ri-step");
  await page.getByRole("button", { name: "संस्तुति सहित तहसीलदार को भेजें" }).click();
  await expect(page.getByRole("status")).toContainText(APP);
  await logout(page);

  await loginAs(page, "तहसीलदार");
  await page.goto(`/a/${APP}`);
  await page.getByRole("button", { name: /निर्णय सारांश/ }).click();
  await page.getByRole("button", { name: /^स्वीकृति आदेश का मसौदा लें/ }).click(AI);
  await page.getByRole("button", { name: "स्वीकृत कर प्रमाण पत्र जारी करें" }).click();
  await shot(page, "04-tehsildar-confirm");
  await page.getByRole("button", { name: "हाँ, पुष्टि करें" }).click();
  await expect(page.getByRole("status")).toContainText(APP);

  await page.goto(`/a/${APP}`);
  await expect(page.getByText("स्वीकृत").first()).toBeVisible();
  const history = page.locator("ol li", { has: page.locator("time") });
  await expect(history).toHaveCount(4);
  await expect(page.getByText("✦ AI ड्राफ़्ट से")).toHaveCount(3);
  await shot(page, "05-approved");
  await page.getByRole("link", { name: /प्रमाण पत्र देखें/ }).click();
  await expect(page.getByRole("heading", { name: "आय प्रमाण पत्र" })).toBeVisible();
  await expect(page.getByText("₹60,000")).toBeVisible();
  await shot(page, "06-certificate");
});

test("an officer cannot act on a stage they do not own", async ({ page }) => {
  await loginAs(page, "लेखपाल");
  await page.goto("/a/AAY-2026-04031");
  await expect(page.getByText("आप केवल देख सकते हैं")).toBeVisible();
  await expect(page.getByRole("button", { name: /स्वीकृत/ })).toHaveCount(0);
});
