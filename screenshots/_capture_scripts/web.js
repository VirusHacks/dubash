// Screenshot every screen of the live Dubash website (desktop + phone width).
const { chromium } = require("playwright-core");
const fs = require("fs");
const path = require("path");

const SITE = process.env.SITE || "https://d1vw26x9q7xvj1.cloudfront.net";
const OUT = process.argv[2];
const HERE = __dirname;
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const VIEWS = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
};

async function launch(feed) {
  return chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-video-capture=${path.join(HERE, feed)}`,
      "--autoplay-policy=no-user-gesture-required",
    ],
  });
}

async function ctx(browser, view) {
  const c = await browser.newContext({ ...VIEWS[view], permissions: ["camera", "microphone", "clipboard-read", "clipboard-write"] });
  return c;
}

async function camOn(p) {
  for (let i = 0; i < 20; i++) {
    if (await p.getByRole("button", { name: /^Camera on$/ }).count()) return;
    await p.getByRole("button", { name: /^Camera off$/ }).click({ timeout: 2000 }).catch(() => {});
    await sleep(1000);
  }
}

async function shot(page, dir, name, opts = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, `${name}.png`);
  await page.screenshot({ path: f, ...opts });
  console.log("  ", path.relative(OUT, f));
}

async function landing(browser, view) {
  const dir = path.join(OUT, view, "01_landing");
  const c = await browser.newContext({ ...VIEWS[view], reducedMotion: "reduce" });
  const p = await c.newPage();
  await p.goto(SITE, { waitUntil: "networkidle" });
  await sleep(1500);
  const H = VIEWS[view].viewport.height;
  const total = await p.evaluate(() => document.documentElement.scrollHeight);
  let i = 1;
  for (let y = 0; y < total; y += H) {
    await p.evaluate((yy) => window.scrollTo(0, yy), y);
    await sleep(700);
    await shot(p, dir, `landing_${String(i).padStart(2, "0")}`);
    i++;
    if (y + H >= total) break;
  }
  await p.evaluate(() => window.scrollTo(0, 0));
  await sleep(500);
  await shot(p, dir, "landing_full_page", { fullPage: true });
  await c.close();
}

async function preflight(page, dir, name, lang, prefix) {
  await page.goto(`${SITE}/call/?room=dubash-screens-${prefix}`, { waitUntil: "networkidle" });
  await sleep(1200);
  await shot(page, dir, "01_join_the_call_empty");
  await page.fill("input[type=text]", name);
  await page.selectOption("select", lang);
  await sleep(400);
  await shot(page, dir, "02_join_the_call_filled");
  await page.getByRole("button", { name: /Copy invite link/ }).click();
  await sleep(300);
  await shot(page, dir, "03_invite_link_copied");
}

async function call(view) {
  const dir = path.join(OUT, view, "02_call");
  const room = `screens-${view}-${Date.now()}`;
  const bA = await launch("aarav.y4m");
  const bB = await launch("meena.y4m");
  const cA = await ctx(bA, view);
  const cB = await ctx(bB, view);
  const a = await cA.newPage();
  const b = await cB.newPage();

  // Pre-call screen (Aarav, English)
  await a.goto(`${SITE}/call/?room=${room}`, { waitUntil: "networkidle" });
  await sleep(1200);
  await shot(a, dir, "01_join_the_call_empty");
  await a.fill("input[type=text]", "Aarav");
  await a.selectOption("select", "en");
  await shot(a, dir, "02_join_the_call_filled");
  await a.getByRole("button", { name: /Copy invite link/ }).click();
  await sleep(250);
  await shot(a, dir, "03_invite_link_copied");

  // Connecting state: hold the token request briefly
  let release;
  const gate = new Promise((r) => (release = r));
  await a.route(/token/, async (route) => { await gate; await route.continue(); });
  await a.getByRole("button", { name: /^Join the call$/ }).click();
  await sleep(1500);
  await shot(a, dir, "04_connecting");
  release();
  await a.waitForSelector(".room-shell", { timeout: 30000 });
  await sleep(3000);
  await shot(a, dir, "05_in_call_waiting_alone");

  // Camera on
  await camOn(a);
  await sleep(3000);
  await shot(a, dir, "06_in_call_alone_camera_on");

  // Meenakshi joins (Tamil)
  await b.goto(`${SITE}/call/?room=${room}`, { waitUntil: "networkidle" });
  await b.fill("input[type=text]", "Meenakshi");
  await b.selectOption("select", "ta");
  await b.getByRole("button", { name: /^Join the call$/ }).click();
  await b.waitForSelector(".room-shell", { timeout: 30000 });
  await camOn(b);
  await sleep(7000);
  await shot(a, dir, "07_in_call_two_people_aarav_view");
  await shot(b, dir, "08_in_call_two_people_meenakshi_view");

  // Captions panel
  await a.getByRole("button", { name: /^Captions$/ }).click();
  await sleep(1200);
  await shot(a, dir, "09_captions_panel_open");
  await a.getByRole("button", { name: /Close captions/ }).click().catch(() => {});
  await sleep(600);

  // Invite button copied state
  await a.getByRole("button", { name: /^Invite$/ }).click().catch(() => {});
  await sleep(300);
  await shot(a, dir, "10_invite_copied_in_call");

  // Mic on state (only for the screenshot, then off)
  await a.getByRole("button", { name: /Mic off/ }).click().catch(() => {});
  await sleep(1500);
  await shot(a, dir, "11_mic_and_camera_on");
  await a.getByRole("button", { name: /Mic on/ }).click().catch(() => {});

  // Leave
  await b.getByRole("button", { name: /^Leave$/ }).click().catch(() => {});
  await sleep(4000);
  await shot(a, dir, "12_other_person_left");
  await a.getByRole("button", { name: /^Leave$/ }).click().catch(() => {});
  await sleep(2500);
  await shot(a, dir, "13_after_leaving_back_home");

  // Error state: token request fails
  const e = await cA.newPage();
  await e.goto(`${SITE}/call/?room=${room}-err`, { waitUntil: "networkidle" });
  await e.fill("input[type=text]", "Aarav");
  await e.route(/token/, (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "The call service is unavailable right now. Please try again." }) }));
  await e.getByRole("button", { name: /^Join the call$/ }).click();
  await sleep(2500);
  await shot(e, dir, "14_error_could_not_join");

  await Promise.race([Promise.all([bA.close(), bB.close()]), sleep(5000)]);

}

(async () => {
  const views = (process.env.VIEWS || "desktop,phone").split(",");
  for (const v of views) {
    console.log("==", v);
    const br = await launch("aarav.y4m");
    await landing(br, v);
    await br.close();
    if (!process.env.ONLY_LANDING) await call(v);
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
