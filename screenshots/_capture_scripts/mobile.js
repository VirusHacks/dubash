// Screenshot every screen/state of the Dubash mobile app (Expo, rendered via react-native-web).
const { chromium } = require("playwright-core");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const APP = "http://localhost:8099";
const API = "http://api.dubash.test";
const OUT = process.argv[2];
const HERE = __dirname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");

const ME = { uid: "u-aarav", name: "Aarav Sharma", lang: "en", phone: "+919876543210" };
const CONTACTS = [
  { name: "Meenakshi Iyer", phone: "+919840012345", match: { uid: "u-meena", lang: "ta" } },
  { name: "Dr. Ramesh Reddy", phone: "+919849011122", match: { uid: "u-ramesh", lang: "te" } },
  { name: "Suresh Patel", phone: "+919825033344", match: { uid: "u-suresh", lang: "gu" } },
  { name: "Bablu Kumar", phone: "+919835055566", match: { uid: "u-bablu", lang: "hi" } },
  { name: "Anjali Singh", phone: "+919811077788" },
  { name: "Priya Nair", phone: "+919847099900" },
  { name: "Rohan Mehta", phone: "+919820044455" },
];
const MEENA = { uid: "u-meena", name: "Meenakshi Iyer", lang: "ta" };
const now = Date.now();
const RECENTS = [
  { id: "r1", peer: MEENA, video: true, direction: "out", outcome: "answered", at: now - 2 * 3600e3, durationMs: 12 * 60e3 },
  { id: "r2", peer: { uid: "u-ramesh", name: "Dr. Ramesh Reddy", lang: "te" }, video: false, direction: "in", outcome: "answered", at: now - 26 * 3600e3, durationMs: 6 * 60e3 },
  { id: "r3", peer: { uid: "u-suresh", name: "Suresh Patel", lang: "gu" }, video: false, direction: "in", outcome: "declined", at: now - 3 * 86400e3 },
  { id: "r4", peer: { uid: "u-bablu", name: "Bablu Kumar", lang: "hi" }, video: false, direction: "out", outcome: "no-answer", at: now - 9 * 86400e3 },
];
const SUMMARY = {
  en: "Rent stays at ₹15,000 a month. Meenakshi agreed to lower the deposit to ₹20,000. Aarav moves in on 5 December and pays the deposit before then.",
  ta: "மாத வாடகை ₹15,000 ஆகவே இருக்கும். டெபாசிட்டை ₹20,000 ஆகக் குறைக்க மீனாட்சி ஒப்புக்கொண்டார். ஆரவ் டிசம்பர் 5 அன்று குடிவருகிறார்.",
};

let n = {};
async function shot(page, folder, name) {
  const dir = path.join(OUT, folder);
  fs.mkdirSync(dir, { recursive: true });
  n[folder] = (n[folder] || 0) + 1;
  const f = path.join(dir, `${String(n[folder]).padStart(2, "0")}_${name}.png`);
  await steadyGreeting(page);
  await page.screenshot({ path: f });
  console.log("  ", path.relative(OUT, f));
}

/** scene: { user, profile (null => 404), meError, perms, permsDone, contactsGranted, recents, callStatus } */
async function open(browser, scene, route = "/") {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: "en-IN", timezoneId: "Asia/Kolkata" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("   [pageerror]", e.message.slice(0, 200)));
  const state = { ...scene };
  page.state = state;
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "GET,POST,PUT,DELETE,OPTIONS" };
  await ctx.route(`${API}/**`, async (r) => {
    const req = r.request();
    if (req.method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
    const u = new URL(req.url());
    const j = (status, body) => r.fulfill({ status, headers: { ...cors, "content-type": "application/json" }, body: JSON.stringify(body) });
    const p = u.pathname;
    if (p === "/me" && req.method() === "GET") {
      if (state.meError) return j(503, { error: "Can't reach the Dubash server at api.dubash.in" });
      return state.profile ? j(200, state.profile) : j(404, { error: "not found" });
    }
    if (p === "/me" && req.method() === "PUT") { const b = req.postDataJSON(); state.profile = { ...ME, ...b }; return j(200, state.profile); }
    if (p === "/me/push") return j(200, { ok: true });
    if (p === "/contacts/match") {
      const want = new Set(req.postDataJSON().hashes);
      const matches = CONTACTS.filter((c) => c.match && want.has(sha(c.phone))).map((c) => ({ uid: c.match.uid, name: c.name, lang: c.match.lang, hash: sha(c.phone) }));
      return j(200, { matches });
    }
    if (p === "/calls" && req.method() === "POST") {
      const b = req.postDataJSON();
      const c = CONTACTS.find((x) => x.match && x.match.uid === b.calleeUid);
      state.callN = (state.callN || 0) + 1;
      return j(200, { callId: `call-${state.callN}`, room: `call-${state.callN}`, url: "wss://livekit.example", token: "t", video: b.video, peer: { uid: b.calleeUid, name: c.name, lang: c.match.lang } });
    }
    if (/^\/calls\/[^/]+$/.test(p)) return j(200, { status: state.callStatus || "ringing" });
    if (/^\/calls\/.+\/(end|decline|accept)$/.test(p)) return j(200, { ok: true });
    if (p === "/f2f") return j(200, { room: "f2f-1", url: "wss://livekit.example", token: "t" });
    return j(404, { error: "unknown" });
  });
  await ctx.route("http://img.dubash.test/**", (r) => r.fulfill({ path: path.join(HERE, path.basename(new URL(r.request().url()).pathname)) }));
  const init = {
    user: scene.user ? { uid: ME.uid, phoneNumber: scene.phoneUser ? ME.phone : null, displayName: ME.name } : null,
    contactsGranted: !!scene.contactsGranted,
    perms: scene.perms || {},
    contacts: CONTACTS.map((c) => ({ fullName: c.name, phones: [{ number: c.phone }] })),
  };
  await page.addInitScript(([init, permsDone, recents]) => {
    window.__dubash = init;
    window.__lk = { peerImg: "http://img.dubash.test/meena_p.jpg", selfImg: "http://img.dubash.test/aarav_p.jpg" };
    try {
      if (permsDone) localStorage.setItem("dubash.permissionsDone", "1");
      if (recents) localStorage.setItem("dubash.recents", JSON.stringify(recents));
    } catch {}
  }, [init, !!scene.permsDone, scene.recents || null]);
  await page.goto(APP + route, { waitUntil: "networkidle", timeout: 180000 });
  await sleep(1800);
  return page;
}

/** Scroll the main scroll container one viewport at a time, shooting each. */
async function scrollShots(page, folder, base, anchor) {
  const info = await page.evaluate((anchor) => {
    document.querySelectorAll("[data-shot-scroller]").forEach((e) => e.removeAttribute("data-shot-scroller"));
    const scrollable = (e) => { const s = getComputedStyle(e); return /(auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 20 && e.clientHeight > 200; };
    let el = null;
    if (anchor) {
      const hits = [...document.querySelectorAll("div")].filter((d) => d.textContent === anchor);
      let a = hits[hits.length - 1];
      while (a && !scrollable(a)) a = a.parentElement;
      el = a;
    } else {
      const els = [...document.querySelectorAll("*")].filter(scrollable);
      els.sort((a, b) => b.clientHeight - a.clientHeight);
      el = els[0];
    }
    if (!el) return null;
    el.setAttribute("data-shot-scroller", "1");
    return { sh: el.scrollHeight, ch: el.clientHeight };
  }, anchor);
  if (!info) return shot(page, folder, `${base}_1`);
  let i = 1;
  for (let y = 0; ; y += info.ch - 80) {
    await page.evaluate((yy) => (document.querySelector("[data-shot-scroller]").scrollTop = yy), y);
    await sleep(500);
    await shot(page, folder, `${base}_${i++}`);
    if (y + info.ch >= info.sh) break;
  }
  await page.evaluate(() => (document.querySelector("[data-shot-scroller]").scrollTop = 0));
}
async function steadyGreeting(page) {
  for (let i = 0; i < 40; i++) {
    const ok = await page.evaluate(() => { const t = [...document.querySelectorAll("div")].find((d) => /^Hello in /.test(d.textContent)); if (!t) return true; let e = t; for (let k = 0; k < 3 && e; k++) { if (getComputedStyle(e).opacity !== "1") return false; e = e.parentElement; } return true; });
    if (ok) return;
    await sleep(100);
  }
}
const lk = (page, p) => page.evaluate((p) => window.__lk.set(p), p);
const cap = (page, lang, text, speaker = "u-meena") => page.evaluate(([l, t, s]) => window.__lk.caption(l, t, s), [lang, text, speaker]);
const click = async (page, text, opts = {}) => { await page.getByText(text, { exact: true, ...opts }).first().click(); await sleep(900); };

(async () => {
  const browser = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
  const SIGNED = { user: true, profile: ME, permsDone: true, contactsGranted: true, perms: { mic: true, camera: true, notifications: true }, recents: RECENTS };

  console.log("== 01 sign in");
  let p = await open(browser, { user: false }, "/");
  await steadyGreeting(p);
  await shot(p, "01_sign_in", "sign_in_google");
  await click(p, "Testers: sign in with a code");
  await shot(p, "01_sign_in", "tester_phone_number");
  await p.getByPlaceholder("Tester phone number").fill("98765 43210");
  await sleep(300);
  await shot(p, "01_sign_in", "tester_phone_number_filled");
  await click(p, "Send code");
  await p.getByPlaceholder("6-digit code").fill("123456");
  await sleep(300);
  await shot(p, "01_sign_in", "tester_verify_code");
  await p.context().close();

  console.log("== 02 onboarding");
  p = await open(browser, { user: true, profile: null }, "/");
  await shot(p, "02_onboarding", "about_you_empty");
  await p.getByPlaceholder("Your name").fill("Aarav Sharma");
  await p.getByPlaceholder("Your mobile number").fill("98765 43210");
  await click(p, "English");
  await sleep(300);
  await shot(p, "02_onboarding", "about_you_filled");
  await p.context().close();
  p = await open(browser, { user: true, profile: ME, permsDone: false }, "/");
  await shot(p, "02_onboarding", "permissions_before_first_call");
  await click(p, "Allow");
  await sleep(600);
  await shot(p, "02_onboarding", "permissions_allowed");
  await p.context().close();

  console.log("== 03 home");
  p = await open(browser, SIGNED, "/");
  await steadyGreeting(p);
  await scrollShots(p, "03_home", "home");
  await p.getByLabel("Your profile").first().click();
  await sleep(1000);
  await shot(p, "08_profile", "your_profile_edit");
  await scrollShots(p, "08_profile", "your_profile_language_list", "Hindi");

  console.log("== 04 calls");
  await p.goto(APP + "/calls", { waitUntil: "networkidle" });
  await sleep(2000);
  await scrollShots(p, "04_calls", "calls_list");
  await p.getByPlaceholder("Search").fill("me");
  await sleep(600);
  await shot(p, "04_calls", "search_contacts");
  await p.getByPlaceholder("Search").fill("");
  await click(p, "Voice call");
  await shot(p, "04_calls", "new_voice_call_picker");
  await click(p, "Cancel");
  await click(p, "Video call");
  await shot(p, "04_calls", "new_video_call_picker");
  await click(p, "Cancel");

  console.log("== 05 voice call");
  await lk(p, { peer: null, peerVideo: false, cam: false, mic: true, agent: true, summary: SUMMARY });
  await p.getByLabel("Voice call Meenakshi Iyer").first().click();
  await sleep(1500);
  await shot(p, "05_voice_call", "ringing");
  await lk(p, { peer: { identity: "u-meena", name: "Meenakshi Iyer", lang: "ta" } });
  await sleep(4200);
  await shot(p, "05_voice_call", "connected");
  await cap(p, "en", "Hello Aarav, the flat is ready.");
  await cap(p, "en", "The deposit is usually two months' rent.");
  await cap(p, "en", "Okay, twenty thousand rupees is enough.");
  await sleep(700);
  await shot(p, "05_voice_call", "live_captions");
  await p.getByLabel("Mute", { exact: true }).first().click(); await sleep(900);
  await shot(p, "05_voice_call", "muted");
  await p.getByLabel("Unmute", { exact: true }).first().click(); await sleep(600);
  await p.getByText(/you hear English/).first().click();
  await sleep(1000);
  await shot(p, "05_voice_call", "choose_listening_language");
  await scrollShots(p, "05_voice_call", "choose_listening_language_scroll", "Hindi");
  await p.getByText(/^English/).last().click().catch(() => {});
  await sleep(800);

  console.log("== 06 video call");
  await lk(p, { peerVideo: true, cam: true });
  await sleep(1200);
  await shot(p, "06_video_call", "video_call_with_captions");
  await p.getByLabel("Move your preview").first().click().catch(() => {});
  await sleep(500);
  await shot(p, "06_video_call", "self_preview_moved_left");
  await lk(p, { peerVideo: false });
  await sleep(600);
  await shot(p, "06_video_call", "their_camera_off");
  await lk(p, { peerVideo: true });

  console.log("== 07 end of call");
  await sleep(9000); // summary needs >= 15 s of talk
  const endBtns = p.getByRole("button").filter({ has: p.locator('text=""') });
  await p.evaluate(() => {
    // the red end button is the last round button in the frosted bar
    const btns = [...document.querySelectorAll('[role="button"]')].filter((b) => getComputedStyle(b).backgroundColor === "rgb(229, 72, 77)");
    btns[btns.length - 1].click();
  });
  await sleep(1200);
  await shot(p, "07_call_ended", "writing_summary");
  await p.evaluate(() => window.__lk.rpcRelease && window.__lk.rpcRelease());
  await sleep(1500);
  await shot(p, "07_call_ended", "call_summary_what_you_agreed");
  await click(p, "Done");
  await sleep(1200);

  // declined call
  p.state.callStatus = "declined";
  await p.goto(APP + "/calls", { waitUntil: "networkidle" });
  await sleep(1500);
  await lk(p, { peer: null, peerVideo: false, cam: false });
  await p.getByLabel("Voice call Suresh Patel").first().click();
  await sleep(2600);
  await shot(p, "07_call_ended", "call_declined");
  await sleep(2500);
  p.state.callStatus = "ringing";
  await p.goto(APP + "/calls", { waitUntil: "networkidle" });
  await sleep(1500);
  await shot(p, "04_calls", "recents_after_calls");

  // video call start (ringing, own camera)
  await lk(p, { peer: null, cam: false, peerVideo: false });
  await p.getByLabel("Video call Meenakshi Iyer").first().click();
  await sleep(1200);
  await lk(p, { cam: true });
  await sleep(1000);
  await shot(p, "06_video_call", "video_call_ringing");
  await lk(p, { peer: { identity: "u-meena", name: "Meenakshi Iyer", lang: "ta" }, peerVideo: true });
  await sleep(3000);
  await shot(p, "06_video_call", "video_call_connected");

  console.log("== 09 interpreter");
  await p.context().close();
  p = await open(browser, SIGNED, "/interpreter");
  await shot(p, "09_interpreter", "interpreter_setup");
  await p.getByText(/They speak/).first().click();
  await sleep(1000);
  await shot(p, "09_interpreter", "they_speak_language_picker");
  await p.getByText(/^Tamil/).last().click().catch(() => {});
  await sleep(800);
  await click(p, "Start interpreter");
  await sleep(1500);
  await shot(p, "09_interpreter", "face_to_face_ready");
  await cap(p, "ta", "டெபாசிட்டைக் கொஞ்சம் குறைக்க முடியுமா?", "me");
  await cap(p, "en", "Okay, twenty thousand rupees is enough.", "me");
  await sleep(600);
  await shot(p, "09_interpreter", "face_to_face_captions");
  await p.getByText("Tap here, then speak").first().click().catch(() => {});
  await sleep(600);
  await shot(p, "09_interpreter", "face_to_face_their_turn");
  await p.context().close();

  console.log("== 10 states");
  p = await open(browser, { user: true, profile: ME, meError: true }, "/");
  await shot(p, "10_other_states", "cant_reach_server");
  await p.context().close();
  p = await open(browser, { ...SIGNED, contactsGranted: false, recents: [] }, "/calls");
  await shot(p, "10_other_states", "calls_contacts_permission_needed");
  await p.context().close();

  await browser.close();
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
