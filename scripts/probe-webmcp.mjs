// Prints which WebMCP entry points the bundled Chromium exposes for a few flag combinations.
import { chromium } from "@playwright/test";

const flagSets = [
  [],
  ["--enable-features=WebMCPTesting"],
  ["--enable-features=WebMCP"],
  ["--enable-blink-features=WebMCP"],
  ["--enable-blink-features=WebMCPTesting"],
  ["--enable-experimental-web-platform-features"],
  ["--enable-features=WebMCPTesting,WebMCP", "--enable-blink-features=WebMCP,WebMCPTesting"],
];
for (const args of flagSets) {
  const browser = await chromium.launch({ args });
  const page = await browser.newPage();
  // modelContext is only exposed in secure contexts, and http://localhost counts as one
  await page.route("http://localhost/", (route) => route.fulfill({ contentType: "text/html", body: "<html><body>probe</body></html>" }));
  await page.goto("http://localhost/");
  const info = await page.evaluate(() => ({
    secure: window.isSecureContext,
    documentModelContext: typeof document.modelContext,
    navigatorModelContext: typeof navigator.modelContext,
  }));
  console.log((args.join(" ") || "(no flags)").padEnd(95), JSON.stringify(info));
  await browser.close();
}
