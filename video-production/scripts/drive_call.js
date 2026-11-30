// Drives a real two-person Dubash call on the live site and records both screens.
// Each Chrome gets its own fake mic (a scripted line) and stand-in camera image.
const { chromium } = require("/Users/dakshjain/.npm/_npx/af752b90495482d7/node_modules/playwright-core");
const path = require("path"), fs = require("fs");
const SITE = "https://d1vw26x9q7xvj1.cloudfront.net";
const ROOM = process.argv[2], OUT = process.argv[3];
const HERE = path.resolve(__dirname, "..");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T0 = Date.now(); const marks = [];
const mark = (m) => { const t = (Date.now() - T0) / 1000; marks.push({ t, m }); console.log(t.toFixed(2), m); };
const W = { width: 1440, height: 900 };
async function person(name, mic, cam) {
  const b = await chromium.launch({ executablePath: CHROME, headless: false, args: [
    "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
    `--use-file-for-fake-audio-capture=${path.join(HERE, mic)}`,
    `--use-file-for-fake-video-capture=${path.join(HERE, cam)}`,
    "--autoplay-policy=no-user-gesture-required", "--mute-audio", "--disable-features=AudioServiceOutOfProcess"], handleSIGINT: false, handleSIGHUP: false, handleSIGTERM: false });
  const c = await b.newContext({ viewport: W, deviceScaleFactor: 1, permissions: ["microphone", "camera", "clipboard-read", "clipboard-write"] });
  const p = await c.newPage();
  p.on("crash", () => mark(name + " PAGE CRASH")); p.on("close", () => mark(name + " page close"));
  b.on("disconnected", () => mark(name + " BROWSER DISCONNECTED"));
  p.on("console", (m) => { if (m.type() === "error") console.log(name, "console", m.type(), m.text().slice(0, 200)); });
  p.on("pageerror", (e) => console.log(name, "pageerror", e.message.slice(0, 300)));
  const dir = path.join(OUT, name); fs.mkdirSync(dir, { recursive: true });
  const cdp = await c.newCDPSession(p); const frames = []; let n = 0;
  cdp.on("Page.screencastFrame", async (f) => {
    const file = path.join(dir, `f${String(n++).padStart(5, "0")}.jpg`);
    fs.writeFileSync(file, Buffer.from(f.data, "base64"));
    frames.push({ file, ts: f.metadata.timestamp });
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88, maxWidth: 1440, maxHeight: 900, everyNthFrame: 1 });
  return { b, c, p, frames, dir };
}
async function join(p, name, langSearch, langName) {
  await p.goto(`${SITE}/call/?room=${ROOM}`, { waitUntil: "networkidle" });
  await sleep(1500);
  await p.click("#display-name"); await p.type("#display-name", name, { delay: 90 });
  await sleep(500);
  await p.click(".picker-trigger"); await sleep(900);
  await p.type("input[placeholder^='Search']", langSearch, { delay: 110 }); await sleep(700);
  await p.getByRole("radio", { name: new RegExp(langName) }).first().click(); await sleep(1200);
}
(async () => {
  const A = await person("aarav", process.env.MICA || "audio/mic_aarav.wav", "assets/cam_aarav.y4m");
  const B = await person("meena", process.env.MICB || "audio/mic_meena.wav", "assets/cam_meena.y4m");
  mark("browsers up");
  await join(A.p, "Aarav", "Eng", "English");
  await A.p.getByRole("button", { name: /Copy invite link/ }).first().click().catch(() => {}); await sleep(1200);
  mark("A join click"); await A.p.click("#join-btn");
  await A.p.waitForSelector("[aria-label='Call controls']", { timeout: 40000 }); mark("A in call"); fs.writeFileSync(path.join(OUT, "A_IN_CALL"), String(Date.now()));
  await sleep(1500);
  await join(B.p, "Meenakshi", "Tamil", "Tamil");
  mark("B join click"); await B.p.click("#join-btn");
  await B.p.waitForSelector("[aria-label='Call controls']", { timeout: 40000 }); mark("B in call");
  for (const X of [A, B]) await X.p.getByRole("button", { name: "Turn camera on" }).click().catch((e) => console.log("cam", e.message));
  await sleep(2500);
  for (const X of [A, B]) await X.p.getByRole("button", { name: "Show captions" }).click().catch((e) => console.log("cap", e.message));
  if (process.env.ENGINE) {
    await A.p.getByRole("button", { name: /Call settings/ }).first().click(); await sleep(1500);
    await A.p.screenshot({ path: path.join(OUT, "settings.png") });
    await A.p.getByRole("radio", { name: new RegExp(process.env.ENGINE) }).first().click(); mark("engine -> " + process.env.ENGINE);
    await sleep(2500); await A.p.keyboard.press("Escape"); await sleep(400);
    await A.p.getByRole("button", { name: /Close|Done/ }).first().click({ timeout: 1500 }).catch(() => {});
    await sleep(1500);
  } else await sleep(6000);
  // Unmute both at once: each fake mic file starts when the mic opens.
  await Promise.all([A, B].map((X) => X.p.getByRole("button", { name: "Unmute microphone" }).click()));
  mark("UNMUTE both (mic files start ~here)");
  await sleep(Number(process.env.TALK_MS || 64000));
  for (const [n, X] of [["aarav", A], ["meena", B]]) await X.p.screenshot({ path: path.join(OUT, `${n}_end.png`) });
  mark("end");
  for (const X of [A, B]) { fs.writeFileSync(path.join(X.dir, "frames.json"), JSON.stringify(X.frames)); await X.c.close(); await X.b.close(); }
  fs.writeFileSync(path.join(OUT, "marks.json"), JSON.stringify({ t0: T0, marks }, null, 1));
})().catch((e) => { console.error(e); process.exit(1); });
