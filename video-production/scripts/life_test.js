const { chromium } = require("/Users/dakshjain/.npm/_npx/af752b90495482d7/node_modules/playwright-core");
const extra = process.argv.slice(2); const T0 = Date.now();
(async () => {
  const b = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: !process.env.HEADED, args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", ...extra] });
  b.on("disconnected", () => { console.log(extra.join(" ").slice(-40), "DISCONNECTED at", (Date.now() - T0) / 1000); process.exit(0); });
  const p = await (await b.newContext()).newPage(); await p.goto("about:blank");
  await new Promise(r => setTimeout(r, 45000)); console.log(extra.join(" ").slice(-40), "alive at 45s"); await b.close();
})();
