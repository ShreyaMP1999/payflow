import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
const password = "only-for-disposable-test-db";
const email = "counter" + Date.now() + "@example.test";
const api = "http://127.0.0.1:18080";
function sql(statement: string) {
  execFileSync("psql", [
    "-h",
    "127.0.0.1",
    "-p",
    "55482",
    "-U",
    "payflow",
    "-d",
    "payflow",
    "-v",
    "ON_ERROR_STOP=1",
    "-c",
    statement,
  ]);
}
test.beforeAll(async ({ request }) => {
  const result = await request.post(api + "/api/auth/register", {
    data: { email, password },
  });
  expect(result.ok()).toBeTruthy();
  sql(` update users set cashier=true where email='${email}';
 insert into products(name,price_cents,stock,barcode) values
 ('House blend',1450,12,'871201'),('Oat latte',525,18,'871202'),
 ('Ceramic mug',1800,8,'871203'),('Cold brew',475,9,'871204'),
 ('Matcha',850,16,'871205'),('Chai concentrate',1250,6,'871206')
 on conflict(barcode) do update set stock=excluded.stock;
 `);
});
test("register preserves cart, queues offline, syncs, prints, refunds and updates inventory", async ({
  page,
  context,
}) => {
  page.on("pageerror", (e) => console.error(e.message));
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  async function signIn() {
    await page.getByPlaceholder("Email").fill(email);
    await page.getByPlaceholder("Password").fill(password);
    await click("Open register");
    await expect(page.getByText("Products", { exact: true })).toBeVisible();
  }
  await page.goto("/");
  await signIn();
  await click("Add House blend");
  const barcode = page.getByPlaceholder("Search or enter barcode");
  await barcode.fill("871202");
  await barcode.press("Enter");
  await click("10%");
  await page.reload();
  await signIn();
  await expect(page.getByText("$17.78", { exact: true })).toBeVisible();
  if (process.env.SCREENSHOTS)
    await page.screenshot({ path: "../docs/register.png" });
  await click("Checkout");
  await click("Decline");
  await expect(page.getByText(/Simulation declined/)).toBeVisible();
  await context.setOffline(true);
  await click("Checkout");
  await click("Approve $17.78");
  await expect(page.getByText("1 pending", { exact: true })).toBeVisible();
  await context.setOffline(false);
  await click("Sync");
  await expect(page.getByText(/Simulation approved/)).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await click("Receipts");
  await click("Print simulation");
  await expect(page.getByText(/Printer simulation/)).toBeVisible();
  if (process.env.SCREENSHOTS)
    await page.screenshot({ path: "../docs/receipt.png" });
  await click("Close preview");
  await click("Refund");
  await click("Confirm full refund");
  await expect(page.getByText(/REFUNDED · SIMULATION/)).toBeVisible();
  await click("Inventory");
  const field = page.getByPlaceholder("Count House blend");
  await expect(field).toHaveValue("12");
  await field.fill("14");
  await page
    .getByRole("button", { name: "Save count", exact: true, disabled: false })
    .click();
  await expect(page.getByText("On hand · 14", { exact: true })).toBeVisible();
  await click("Sale");
  await click("Add Cold brew");
  sql("update products set stock=0 where barcode='871204'");
  await click("Checkout");
  await click("Approve $4.75");
  await expect(page.getByText(/Check stock/)).toBeVisible();
  await click("System");
  await click("Cancel rejected sale");
  await expect(page.getByText("0 pending", { exact: true })).toBeVisible();
});
test("storefront catalog, persisted subtotal and anonymous checkout guard", async ({
  page,
}) => {
  await page.goto("http://localhost:5173/products");
  await page
    .getByText("House blend", { exact: true })
    .locator("..")
    .getByRole("button")
    .click();
  await page.getByRole("link", { name: "Cart" }).click();
  await page.reload();
  await expect(page.getByText("Estimated subtotal: $14.50")).toBeVisible();
  await page.getByRole("button", { name: "Checkout" }).click();
  await expect(page.getByText("Please login first")).toBeVisible();
});
