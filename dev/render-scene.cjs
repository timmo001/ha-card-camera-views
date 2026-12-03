// Renders the test scene as a wide and a telephoto frame.
const { chromium } = require("playwright");
const path = require("path");
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const file = "file://" + path.resolve(__dirname, "scene.svg");
  const data = "data:image/svg+xml;base64," + require("fs").readFileSync(path.resolve(__dirname, "scene.svg")).toString("base64");
  await page.goto(file);
  await page.screenshot({ path: path.resolve(__dirname, "img/wide.jpg"), type: "jpeg", quality: 80 });
  // The telephoto lens: the door and the car, closer
  await page.goto("about:blank");
  await page.setContent(`<body style="margin:0;overflow:hidden"><img src="${data}" style="width:4000px;height:2250px;margin:-850px 0 0 -1450px"></body>`);
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.resolve(__dirname, "img/tele.jpg"), type: "jpeg", quality: 80 });
  await page.goto("about:blank");
  await page.setContent(`<body style="margin:0;overflow:hidden"><img src="${data}" style="width:1600px;height:900px;filter:hue-rotate(40deg) brightness(.75) saturate(.6);transform:scaleX(-1)"></body>`);
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.resolve(__dirname, "img/garden.jpg"), type: "jpeg", quality: 80 });
  await browser.close();
})();
