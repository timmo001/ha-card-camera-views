// Takes the README screenshots from dev/demo.html, in light and dark mode.
// Serve the repository root first: python3 -m http.server 8765
const { chromium } = require("playwright");
const path = require("path");

const BASE = process.env.DEMO_URL || "http://127.0.0.1:8765/dev/";
const OUT = path.resolve(__dirname, "..", "docs");
const IMAGES = {
  "camera.driveway": "wide.jpg",
  "camera.driveway_telephoto": "tele.jpg",
  "camera.garden": "garden.jpg",
};

async function open(browser, page_, scheme, width) {
  const page = await browser.newPage({
    viewport: { width, height: 1000 },
    colorScheme: scheme,
    deviceScaleFactor: 2,
  });
  page.on("pageerror", (e) => console.log("pageerror", e.message));
  // The camera proxy of Home Assistant, which the mocked backend points at
  await page.route(/\/api\/camera_proxy(_stream)?\//, (route) => {
    const entity = /camera_proxy(?:_stream)?\/([^?&]+)/.exec(route.request().url())[1];
    route.fulfill({ path: path.resolve(__dirname, "img", IMAGES[entity] || "wide.jpg") });
  });
  await page.goto(BASE + page_);
  await page.waitForTimeout(5000);
  return page;
}

async function shoot(page, selector, file) {
  const el = page.locator(selector).first();
  await el.screenshot({ path: path.join(OUT, file) });
  console.log("wrote", file);
}

(async () => {
  const browser = await chromium.launch();
  for (const scheme of ["light", "dark"]) {
    const page = await open(browser, "demo.html", scheme, 600);
    // The controls show while the pointer is over the card; hovering a
    // button shows its tooltip
    await page.locator("camera-views-card .stage").hover();
    await page.locator('camera-views-card .group button[aria-label="Telephoto"]').hover();
    await page.waitForTimeout(800);
    await shoot(page, "#card", `card-${scheme}.png`);
    await page.locator('camera-views-card [aria-label="Move the camera"]').click();
    await page.locator('camera-views-card [aria-label="Pan left"]').hover();
    await page.waitForTimeout(800);
    await shoot(page, "#card", `card-move-${scheme}.png`);
    await page.close();

    const dash = await open(browser, "dashboard.html", scheme, 1280);
    await dash.locator("camera-views-card .stage").hover();
    await dash.waitForTimeout(400);
    await shoot(dash, "#dashboard", `dashboard-${scheme}.png`);
    await shoot(dash, "#editor", `dashboard-editor-${scheme}.png`);
    await dash.close();
  }
  await browser.close();
})();
