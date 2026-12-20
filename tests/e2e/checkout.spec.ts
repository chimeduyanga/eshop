// Phase 5: checkout → QPay (Verify.MN mock) → paid, through the real callback route, signature check and status GET.
// Needs VERIFY_MN_MODE=mock and Neon Auth (see helpers.ts).
import { createHmac } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { signIn, testDb, userId, USERS } from "./helpers";

const SECRET = process.env.VERIFY_MN_CALLBACK_SECRET!;
const signed = (pathAndQuery: string, t = Math.floor(Date.now() / 1000)) => ({
  "x-verify-signature": `t=${t},s=${createHmac("sha256", SECRET).update(`${t}.${pathAndQuery}`).digest("hex")}`,
});

/** Removes user A's orders, giving back any stock they still hold, and empties their cart. */
async function resetUserA() {
  const pool = testDb();
  try {
    const id = await userId(USERS.a.email).catch(() => null);
    if (!id) return;
    await pool.query(
      `update product_variants v set stock = v.stock + (oi.qty - oi.restocked_qty)
       from order_items oi join orders o on o.id = oi.order_id
       where o.user_id = $1 and oi.variant_id = v.id and oi.qty > oi.restocked_qty`,
      [id],
    );
    await pool.query(`delete from email_messages where order_id in (select id from orders where user_id = $1)`, [id]);
    await pool.query(`delete from payment_events where order_id in (select id from orders where user_id = $1)`, [id]);
    await pool.query(`delete from payments where order_id in (select id from orders where user_id = $1)`, [id]);
    await pool.query(`delete from orders where user_id = $1`, [id]);
    await pool.query(`delete from carts where user_id = $1`, [id]);
    await pool.query(`delete from rate_limits where key like $1`, [`%${id}`]);
  } finally {
    await pool.end();
  }
}

async function addMugAndCheckout(page: Page) {
  await signIn(page, USERS.a, "/products/speckled-mug-set");
  await expect(page.getByRole("banner").getByRole("link", { name: /Миний бүртгэл/ })).toBeVisible();
  await page.waitForLoadState("networkidle").catch(() => {});
  const answered = page.waitForResponse((r) => r.request().method() === "POST" && !!r.request().headers()["next-action"]);
  await page.getByRole("button", { name: "Сагсанд нэмэх" }).click();
  await answered;
  await page.getByRole("dialog", { name: "Таны сагс" }).getByRole("link", { name: "Төлбөр төлөх" }).click();
  await expect(page.getByRole("heading", { name: "Захиалга баталгаажуулах" })).toBeVisible();
}

async function fillAddress(page: Page) {
  await page.getByLabel("Хүлээн авагчийн нэр").fill("Бат-Эрдэнэ Д.");
  await page.getByLabel("Утас").fill("9911 2233");
  await page.getByLabel("Дүүрэг").selectOption("Хан-Уул");
  await page.getByLabel("Хороо").fill("15");
  await page.getByLabel("Дэлгэрэнгүй хаяг").fill("Зайсан, 21-р байр, 2-р орц, 45 тоот");
}

async function orderOfUserA() {
  const pool = testDb();
  try {
    const r = await pool.query<{ id: number; status: string; total_mnt: number; paid_events: string; payment: string }>(
      `select o.id, o.status, o.total_mnt,
              (select count(*) from order_events e where e.order_id = o.id and e.status = 'paid') as paid_events,
              (select p.status from payments p where p.order_id = o.id order by p.id desc limit 1) as payment
       from orders o where o.user_id = $1 order by o.id desc limit 1`,
      [await userId(USERS.a.email)],
    );
    return r.rows[0];
  } finally {
    await pool.end();
  }
}

test.describe("checkout (signed in)", () => {
  test.beforeEach(resetUserA);
  test.afterAll(resetUserA);

  test("cart → checkout → QPay (mock) → signed callback → paid", async ({ page }) => {
    await addMugAndCheckout(page);
    await expect(page.getByTestId("checkout-total")).toHaveText("154,000₮"); // 147,000 + standard 7,000
    await page.getByLabel(/Шуурхай хүргэлт/).check();
    await expect(page.getByTestId("checkout-total")).toHaveText("162,000₮");
    await page.getByLabel(/Стандарт хүргэлт/).check();
    await fillAddress(page);
    await page.getByRole("button", { name: "QPay-аар төлөх" }).click();

    await expect(page).toHaveURL(/\/checkout\/pay\/\d+$/);
    await expect(page.getByTestId("pay-amount")).toHaveText("154,000₮");
    await expect(page.getByText("«БАТУ МАЙНД»")).toBeVisible();
    await expect(page.getByRole("img", { name: /QR/ })).toBeVisible();

    await page.getByRole("button", { name: "Туршилтын төлбөр хийх" }).click();
    await expect(page).toHaveURL(/\/checkout\/success\?order=\d+/, { timeout: 15_000 });
    await expect(page.getByRole("heading", { name: "Баярлалаа!" })).toBeVisible();

    const o = await orderOfUserA();
    expect(o).toMatchObject({ status: "paid", total_mnt: 154_000, paid_events: "1", payment: "paid" });
    // Phase 9: the confirmation email is recorded once — and not sent, the e2e address being @example.com.
    const pool = testDb();
    try {
      await expect
        .poll(async () => (await pool.query(`select kind, status from email_messages where order_id = $1 and kind = 'confirmation'`, [o.id])).rows)
        .toEqual([{ kind: "confirmation", status: "skipped" }]);
    } finally {
      await pool.end();
    }
    // The bought line left the cart.
    await page.goto("/cart");
    await expect(page.getByText("Таны сагс хоосон байна")).toBeVisible();
  });

  test("the form explains what's wrong, in Mongolian, and keeps what was typed", async ({ page }) => {
    await addMugAndCheckout(page);
    await page.getByLabel("Хүлээн авагчийн нэр").fill("Бат");
    await page.getByLabel("Утас").fill("12345");
    await page.getByLabel("Байгууллага", { exact: true }).check();
    await page.getByRole("button", { name: "QPay-аар төлөх" }).click();
    await expect(page.getByText("Утасны дугаар 8 оронтой байна")).toBeVisible();
    await expect(page.getByText("Дүүргээ сонгоно уу")).toBeVisible();
    await expect(page.getByText(/Байгууллагын регистрийн дугаар \(7 орон\) шаардлагатай/)).toBeVisible();
    await expect(page.getByLabel("Хүлээн авагчийн нэр")).toHaveValue("Бат");
    expect(await orderOfUserA()).toBeUndefined();
  });

  test("no callback: the pay page's polling finds the payment", async ({ page }) => {
    await addMugAndCheckout(page);
    await fillAddress(page);
    await page.getByRole("button", { name: "QPay-аар төлөх" }).click();
    await expect(page).toHaveURL(/\/checkout\/pay\/\d+$/);
    await page.getByRole("button", { name: "Callback-гүйгээр төлөх" }).click();
    await expect(page).toHaveURL(/\/checkout\/success\?order=\d+/, { timeout: 20_000 });
    expect(await orderOfUserA()).toMatchObject({ status: "paid", paid_events: "1" });
  });

  test("cancel on the pay page: order cancelled, stock back, items still in the cart", async ({ page }) => {
    const pool = testDb();
    const stock = async () => (await pool.query<{ stock: number }>(`select stock from product_variants where sku = 'SMS'`)).rows[0].stock;
    try {
      const before = await stock();
      await addMugAndCheckout(page);
      await fillAddress(page);
      await page.getByRole("button", { name: "QPay-аар төлөх" }).click();
      await expect(page).toHaveURL(/\/checkout\/pay\/\d+$/);
      expect(await stock()).toBe(before - 1);

      page.once("dialog", (d) => d.accept());
      await page.getByRole("button", { name: "Цуцлах" }).click();
      await expect(page).toHaveURL(/\/checkout\/cancel\?order=\d+/);
      await expect(page.getByRole("heading", { name: "Захиалга цуцлагдлаа" })).toBeVisible();
      expect(await stock()).toBe(before);
      expect(await orderOfUserA()).toMatchObject({ status: "cancelled" });
      await page.goto("/cart");
      await expect(page.getByTestId("cart-line")).toHaveCount(1);
    } finally {
      await pool.end();
    }
  });
});

test.describe("payment endpoints", () => {
  test("callback: bad, missing or 6-minute-old signature → 401", async ({ request }) => {
    const path = "/api/verify/qpay/callback?order=1&invoiceId=nope&status=PAID&amount=100";
    expect((await request.get(path)).status()).toBe(401);
    expect((await request.get(path, { headers: { "x-verify-signature": `t=${Math.floor(Date.now() / 1000)},s=${"0".repeat(64)}` } })).status()).toBe(401);
    expect((await request.get(path, { headers: signed(path, Math.floor(Date.now() / 1000) - 360) })).status()).toBe(401);
  });

  test("callback: the query is verified exactly as sent — encoded or not (R9)", async ({ request }) => {
    // Unknown invoice → 200 "ok" once the signature passes. Next.js re-serializes the query for route handlers
    // (":" → "%3A", "%20" → "+"), so without proxy.ts passing the raw URL these would all be 401.
    for (const path of [
      // The shape of Verify.MN's own example: raw colons in paidAt.
      "/api/verify/qpay/callback?order=1&invoiceId=e2e-unknown&status=PAID&amount=100&paidAt=2026-12-18T06:31:02.000Z",
      "/api/verify/qpay/callback?order=1&note=%D0%B0%20b%2Fc%2B&invoiceId=e2e-unknown&status=PAID&amount=100&paidAt=2026-12-18T06%3A31%3A02.000Z",
      // Not covered: a raw "'" (WHATWG URL turns it into %27 before any app code runs). Verify.MN only appends
      // invoiceId (uuid), status, amount and an ISO date, and our own callback params are digits.
      "/api/verify/qpay/callback?order=1&note=%d0%b0(x)!~,@&invoiceId=e2e-unknown&status=PAID",
    ]) {
      const res = await request.get(path, { headers: signed(path) });
      expect(res.status(), path).toBe(200);
      expect(await res.text()).toBe("ok");
    }
  });

  test("callback: a client can't supply the raw URL itself", async ({ request }) => {
    const signedPath = "/api/verify/qpay/callback?order=1&invoiceId=e2e-unknown&status=PAID";
    const res = await request.get("/api/verify/qpay/callback?order=1&invoiceId=other&status=PAID", {
      headers: { ...signed(signedPath), "x-maison-raw-url": signedPath },
    });
    expect(res.status()).toBe(401);
  });

  test("cron: refuses without the secret, runs with it", async ({ request }) => {
    expect((await request.get("/api/cron/reconcile")).status()).toBe(401);
    expect((await request.get("/api/cron/reconcile", { headers: { authorization: "Bearer wrong" } })).status()).toBe(401);
    const res = await request.get("/api/cron/reconcile", { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
    expect(res.status()).toBe(200);
    expect(await res.json()).toMatchObject({ errors: expect.any(Number), holdsExpired: expect.any(Number) });
  });

  test("status endpoint and mock-pay need a signed-in owner", async ({ request }) => {
    expect((await request.get("/api/payments/1001/status")).status()).toBe(401);
    expect((await request.post("/api/dev/mock-pay/whatever")).status()).toBe(401);
  });
});
