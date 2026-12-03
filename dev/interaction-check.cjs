// Drives the card and the dashboard editor in the real frontend (the demo
// embed) and checks what they do. Serve the repository root on port 8765.
const { chromium } = require("playwright");
const assert = require("assert/strict");
const BASE = process.env.DEMO_URL || "http://127.0.0.1:8765/dev/";

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 600, height: 1000 } });
  await page.route(/\/api\/camera_proxy/, (r) => r.fulfill({ path: __dirname + "/img/wide.jpg" }));
  await page.goto(BASE + "demo.html");
  await page.waitForTimeout(4000);

  const card = page.locator("camera-views-card");
  const chip = card.locator(".name-chip");
  const pressed = () => card.locator('.group button[aria-pressed="true"]').getAttribute("aria-label");

  // Record the actions the card performs
  await page.evaluate(() => {
    window.__calls = [];
    const find = (root) => { const r = root.querySelector("camera-views-card"); if (r) return r;
      for (const e of root.querySelectorAll("*")) if (e.shadowRoot) { const f = find(e.shadowRoot); if (f) return f; } };
    const c = find(document);
    const wrap = (hass) => ({ ...hass, callService: (d, s, data) => { window.__calls.push(`${d}.${s}`); return Promise.resolve(); } });
    let h = wrap(c.hass);
    Object.defineProperty(c, "hass", { get: () => h, set: (v) => { h = wrap(v); c.requestUpdate(); }, configurable: true });
  });

  assert.equal(await chip.innerText(), "Wide");
  await card.locator(".slot.inset").click();
  assert.equal(await chip.innerText(), "Telephoto", "inset click swaps");
  assert.equal(await pressed(), "Telephoto");
  console.log("ok: inset click swaps the views");

  await card.locator(".stage").focus();
  await page.keyboard.press("l");
  assert.equal(await chip.innerText(), "Wide", "L swaps back");
  console.log("ok: L swaps back");

  await card.locator('.group button[aria-label="Telephoto"]').click();
  assert.equal(await chip.innerText(), "Telephoto");
  assert.equal(await card.locator('[aria-label="Move the camera"]').count(), 0, "no Move for a view without PTZ");
  await card.locator('.group button[aria-label="Wide"]').click();
  console.log("ok: view buttons; Move only where the view has PTZ");

  // Tooltips: the name of each icon button, on hover
  const tele = card.locator('.group button[aria-label="Telephoto"]');
  await tele.hover();
  await page.waitForTimeout(700);
  const tip = await tele.evaluate((b) => {
    const s = getComputedStyle(b, "::after");
    return { content: s.content, opacity: s.opacity };
  });
  assert.equal(tip.content, '"Telephoto"');
  assert.equal(tip.opacity, "1");
  console.log("ok: icon buttons show their name as a tooltip on hover");

  // The controls hide when idle, and come back
  await page.mouse.move(5, 900);
  await page.waitForTimeout(3600);
  assert.equal(await card.locator(".stage.controls-shown").count(), 0, "controls hide when idle");
  await card.locator(".stage").hover();
  assert.equal(await card.locator(".stage.controls-shown").count(), 1, "controls come back on hover");
  console.log("ok: controls hide after a while, and come back on hover");

  await card.locator(".stage").focus();
  await page.keyboard.press("m");
  assert.equal(await card.locator(".dpad").count(), 1, "M opens Move");
  await page.keyboard.down("ArrowLeft");
  await page.waitForTimeout(100);
  await page.keyboard.up("ArrowLeft");
  await page.waitForTimeout(100);
  let calls = await page.evaluate(() => window.__calls.splice(0));
  assert.deepEqual(calls, ["script.ptz", "script.ptz"], "arrow key: move, then stop");
  console.log("ok: M opens Move; a held arrow key moves and stops");

  const up = card.locator('.pad[aria-label="Tilt up"]');
  const box = await up.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(150);
  assert.equal(await up.evaluate((b) => b.classList.contains("held")), true);
  await page.mouse.up();
  await page.waitForTimeout(100);
  calls = await page.evaluate(() => window.__calls.splice(0));
  assert.deepEqual(calls, ["script.ptz", "script.ptz"], "held d-pad: move, then stop on release");
  console.log("ok: holding a d-pad button moves; release stops");

  await card.locator('[aria-label="Go to the home position"]').click();
  calls = await page.evaluate(() => window.__calls.splice(0));
  assert.deepEqual(calls, ["script.ptz"]);
  await page.keyboard.press("Escape");
  console.log("ok: home");

  // Accessible names for every control
  const unnamed = await card.locator("button, [role=button]").evaluateAll((els) =>
    els.filter((e) => !(e.getAttribute("aria-label") || e.textContent.trim())).length
  );
  assert.equal(unnamed, 0, "every control has a name");
  console.log("ok: every control has an accessible name");

  // The dashboard editor
  const dash = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  const changes = [];
  dash.on("console", (m) => m.text().startsWith("config-changed") && changes.push(JSON.parse(m.text().slice(15))));
  await dash.goto(BASE + "dashboard.html");
  await dash.waitForTimeout(4000);
  const editor = dash.locator("camera-views-strategy-editor");
  await editor.locator(".camera").nth(1).locator("label.radio", { hasText: "Camera views card" }).click();
  assert.equal(changes.at(-1).cameras[1].card, "camera-views");
  await editor.locator('[aria-label="Remove the view Driveway telephoto"]').click();
  assert.deepEqual(changes.at(-1).cameras[0].views, []);
  await editor.locator('[aria-label="Move Garden up"]').click();
  assert.equal(changes.at(-1).cameras[0].entity, "camera.garden");
  await editor.locator('input[type="text"]').fill("Outside");
  await editor.locator('input[type="text"]').press("Tab");
  assert.equal(changes.at(-1).title, "Outside");
  console.log("ok: dashboard editor: card type, views, order and title");

  await browser.close();
  console.log("all interaction checks passed");
})().catch((e) => { console.error(e); process.exit(1); });
