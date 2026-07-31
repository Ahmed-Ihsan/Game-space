import { chromium } from "playwright";

const URL = "http://localhost:3100";
const VIEWPORTS = [
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "laptop-1024", width: 1024, height: 768 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "mobile-375", width: 375, height: 812 },
];

const browser = await chromium.launch({
  args: [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
  ],
});

const problems = [];

for (const vp of VIEWPORTS) {
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();

  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.type() === "warning") {
      problems.push(`[${vp.name}] console.${msg.type()}: ${msg.text()}`);
    }
  });
  page.on("pageerror", (err) => problems.push(`[${vp.name}] pageerror: ${err.message}`));

  await page.goto(URL, { waitUntil: "networkidle" });
  await page.waitForTimeout(3500);

  const webgl = await page.evaluate(() => {
    const canvas = document.querySelector("canvas");
    if (!canvas) return { present: false };
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    return {
      present: true,
      width: canvas.width,
      height: canvas.height,
      hasContext: Boolean(gl),
    };
  });
  console.log(`${vp.name} canvas:`, JSON.stringify(webgl));

  await page.screenshot({ path: `.devin/shot-${vp.name}-hero.png`, timeout: 60000 });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight * 0.22));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `.devin/shot-${vp.name}-mid.png`, timeout: 60000 });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight * 0.55));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `.devin/shot-${vp.name}-lower.png`, timeout: 60000 });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `.devin/shot-${vp.name}-end.png`, timeout: 60000 });

  await context.close();
}

await browser.close();

console.log("\n--- console problems ---");
console.log(problems.length ? problems.join("\n") : "none");
