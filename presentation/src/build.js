// Dubash — Wispr Flow × Scaler hackathon submission deck.
// Build:  python src/process_assets.py && node src/build.js
// All typography/colour comes from Dubash_Design_System.json via ./lib helpers.
const path = require("path");
const fs = require("fs");
const pptxgen = require("pptxgenjs");
const JSZip = require("jszip");
const N = require("./notes");
const SCENE = require("./scene");
const {
  T, C, L, W, H, FONT, text, runs, header, footer, card, chip, num, line, path_, img, imgCover,
} = require("./lib");

const OUT = path.join(__dirname, "..", "Dubash_Final_Presentation.pptx");
const pres = new pptxgen();
pres.defineLayout({ name: "DUBASH_16x9", width: W, height: H });
pres.layout = "DUBASH_16x9";
pres.title = "Dubash — Your voice. Their language.";
pres.subject = "Wispr Flow × Scaler Hackathon idea submission";
pres.company = "Dubash";
pres.theme = { headFontFace: FONT.semibold, bodyFontFace: FONT.regular };
pres.defineSlideMaster({ title: "DUBASH_LIGHT", background: { color: C.canvas } });
pres.defineSlideMaster({ title: "DUBASH_DARK", background: { color: C.dark } });

const light = (sec) => pres.addSlide({ masterName: "DUBASH_LIGHT", sectionTitle: sec });
const dark = (sec) => pres.addSlide({ masterName: "DUBASH_DARK", sectionTitle: sec });
const S = pres.shapes;

// Arrow drawn as a shape (Poppins has no → glyph).
function arrowRight(slide, x, y, w = 0.16) {
  slide.addShape(S.LINE, { x, y, w, h: 0, line: { color: C.ink2, width: 1, endArrowType: "triangle" } });
}
function legend(s, x, y, kinds, labels, gap) {
  kinds.forEach((k, i) => {
    const lx = x + i * gap;
    line(s, pres, lx, y + 0.08, lx + 0.3, y + 0.08, k, { head: "none" });
    text(s, "caption", labels[i], { x: lx + 0.38, y, w: gap - 0.42, h: 0.16 });
  });
}
function dot(s, x, y, d = 0.07, color = C.green) {
  s.addShape(S.OVAL, { x: x - d / 2, y: y - d / 2, w: d, h: d, fill: { color }, line: { type: "none" } });
}

// =====================================================================================
// 01 — COVER
// =====================================================================================
function s01() {
  pres.addSection({ title: "Cover" });
  const s = dark("Cover");
  img(s, "cover_phones", { x: 0, y: 0, w: W, h: H, alt: "Two smartphones on a Dubash call, linked by a translated audio waveform (proposed UI)" });
  text(s, "sectionLabel", "WISPR FLOW × SCALER HACKATHON", { x: L.marginX, y: 0.5, w: 4, h: 0.22 }, { inverse: true });
  text(s, "coverName", "Dubash", { x: L.marginX, y: 1.48, w: 4, h: 0.66 }, { inverse: true });
  text(s, "coverTagline", "Your voice.\nTheir language.", { x: L.marginX, y: 2.16, w: 4, h: 0.9 }, { inverse: true });
  text(s, "body", "A FaceTime-inspired video call with simultaneous speech-to-speech translation, built for multilingual India.",
    { x: L.marginX, y: 3.24, w: 3.35, h: 0.66 }, { inverse: true });
  const cols = [["TEAM NAME", "Hustlrs", 1.2], ["TEAM LEADER", "Vinay Vora", 1.3], ["THEME", "India Runs on Voice", 1.7]];
  let x = L.marginX;
  cols.forEach(([k, v, w]) => {
    text(s, "caption", k, { x, y: 4.56, w, h: 0.16 }, { inverse: true, charSpacing: 0.5 });
    text(s, "label", v, { x, y: 4.76, w, h: 0.2 }, { inverse: true });
    x += w + 0.1;
  });
  text(s, "caption", "Phone screens are proposed UI mockups", { x: L.marginX, y: L.footerY, w: 3, h: 0.16 }, { inverse: true });
  s.addNotes(N.s01);
}

// =====================================================================================
// 02 — BRIEF ABOUT THE IDEA
// =====================================================================================
function s02() {
  pres.addSection({ title: "Idea" });
  const s = light("Idea");
  header(s, 2, "BRIEF ABOUT THE IDEA", "Language should never end a conversation.");
  const x = L.marginX, w = 3.5;
  text(s, "subheading", "The moment", { x, y: 1.3, w, h: 0.27 });
  text(s, "body", "A landlord explains rent, deposit and move-in dates in Tamil. The student follows half of it. Nodding along is how people lose money.",
    { x, y: 1.6, w, h: 0.66 });
  text(s, "subheading", "What Dubash does", { x, y: 2.44, w, h: 0.27 });
  text(s, "body", "A FaceTime-style video call where each person speaks naturally and hears the other in their own language.",
    { x, y: 2.74, w, h: 0.66 });
  text(s, "subheading", "Built for", { x, y: 3.58, w, h: 0.27 });
  const tags = [["Migrants & students", 1.62], ["Small businesses", 1.42], ["Clinics & offices", 1.42], ["Families", 0.92]];
  let cx = x, cy = 3.89;
  tags.forEach(([t, cw], i) => {
    if (i === 2) { cx = x; cy += 0.36; }
    chip(s, pres, t, { x: cx, y: cy, w: cw, h: 0.28 });
    cx += cw + 0.1;
  });
  text(s, "caption", "First release: one-to-one browser video calls in English, Hindi and Tamil. The guest joins from a link, with no install.",
    { x, y: 4.7, w, h: 0.32 });
  const d = img(s, "idea_diorama", { x: 4.2, y: 1.2, h: 3.95, alt: "3D diorama: a student and a Chennai landlord on a video call, linked by a translation layer" });
  const P = SCENE.idea;
  chip(s, pres, "Speaks English · hears Tamil", { x: d.x + d.w * P.a[0], y: d.y + d.h * P.a[1], w: 2.02, h: 0.28 });
  chip(s, pres, "Speaks Tamil · hears English", { x: d.x + d.w * P.b[0], y: d.y + d.h * P.b[1], w: 2.02, h: 0.28 });
  chip(s, pres, "Dubash translation layer", { x: d.x + d.w * P.t[0], y: d.y + d.h * P.t[1], w: 1.8, h: 0.28 }, { variant: "green" });
  s.addNotes(N.s02);
  footer(s, 2);
}

// =====================================================================================
// 03 — OPPORTUNITY, PROBLEM & USP
// =====================================================================================
function s03() {
  pres.addSection({ title: "Opportunity" });
  const s = light("Opportunity");
  header(s, 3, "OPPORTUNITY — HOW IT DIFFERS · HOW IT SOLVES THE PROBLEM · USP", "The problem isn't distance. It's understanding.");
  const iw = 4.35, ih = 2.3, y = 1.24;
  const cols = [
    { x: L.marginX, name: "problem_before", tag: "WITHOUT DUBASH", v: "surface", dot: C.ink2,
      pts: ["Half-understood terms", "Juggling translators", "Misheard numbers", "Stop-start calls"] },
    { x: W - L.marginX - iw, name: "problem_after", tag: "WITH DUBASH", v: "green", dot: C.green,
      pts: ["Natural conversation", "Live translated voice", "Details confirmed", "No install for guests"] },
  ];
  cols.forEach((c) => {
    imgCover(s, c.name, { x: c.x, y, w: iw, h: ih }, { alt: c.tag });
    chip(s, pres, c.tag, { x: c.x + 0.14, y: y + 0.14, w: 1.42, h: 0.26 }, { variant: c.v });
    c.pts.forEach((p, i) => {
      const px = c.x + (i % 2) * (iw / 2), py = y + ih + 0.16 + Math.floor(i / 2) * 0.27;
      dot(s, px + 0.035, py + 0.095, 0.07, c.dot);
      text(s, "body", p, { x: px + 0.16, y: py, w: iw / 2 - 0.2, h: 0.22 });
    });
  });
  const by = 4.3, bh = 0.84;
  card(s, pres, { x: L.marginX, y: by, w: W - 2 * L.marginX, h: bh });
  text(s, "caption", "PROPOSED DIFFERENTIATORS", { x: L.marginX + 0.2, y: by + 0.12, w: 3, h: 0.16 }, { color: "green", charSpacing: 0.5 });
  const usp = ["Indian languages first", "Code-mixed speech", "No receiver install", "Locked numbers", "Bilingual summaries", "Consented voice"];
  const uw = (W - 2 * L.marginX - 0.4) / usp.length;
  usp.forEach((u, i) => {
    const ux = L.marginX + 0.2 + i * uw;
    num(s, pres, i + 1, ux, by + 0.44, { d: 0.24 });
    text(s, "label", u, { x: ux + 0.31, y: by + 0.37, w: uw - 0.35, h: 0.38 }, { valign: "middle" });
  });
  s.addNotes(N.s03);
  footer(s, 3);
}

// =====================================================================================
// 04 — FEATURES
// =====================================================================================
function s04() {
  pres.addSection({ title: "Features" });
  const s = light("Features");
  header(s, 4, "FEATURES OFFERED BY THE SOLUTION", "One conversation. Two languages. No barriers.");
  const ph = img(s, "hero_phone", { cx: W / 2, y: 1.2, h: 3.8, alt: "Proposed Dubash live call interface on a smartphone" });
  text(s, "caption", "PROPOSED UI MOCKUP", { x: W / 2 - 1, y: 5.02, w: 2, h: 0.16 }, { align: "center", charSpacing: 0.5 });
  const F = [
    ["feat1_voice", "Live translation", "Simultaneous voice: hear them as they speak."],
    ["feat2_bidir", "Two-way calling", "Bidirectional: one session per direction."],
    ["feat3_polish", "Speech polishing", "Wispr Flow-inspired: fillers go, intent stays."],
    ["feat4_codemix", "Code-mixed speech", "Designed for Hinglish and Tanglish."],
    ["feat5_critical", "Critical details", "Amounts and dates confirmed on both screens."],
    ["feat6_summary", "Bilingual summary", "Optional recap in each person's language."],
  ];
  const rows = [1.32, 2.58, 3.84];
  const objW = 0.8, tw = 2.1, gap = 0.1, reach = 0.34;
  F.forEach(([a, t, b], i) => {
    const left = i < 3, r = rows[i % 3];
    const ox = left ? ph.x - reach - objW : ph.x + ph.w + reach;
    img(s, a, { x: ox, cy: r + 0.5, w: objW, alt: t });
    const tx = left ? ox - gap - tw : ox + objW + gap;
    const al = left ? "right" : "left";
    num(s, pres, i + 1, left ? tx + tw - 0.26 : tx, r, { d: 0.26 });
    text(s, "subheading", t, { x: tx, y: r + 0.33, w: tw, h: 0.27 }, { align: al });
    text(s, "body", b, { x: tx, y: r + 0.63, w: tw, h: 0.44 }, { align: al });
    // editable connector: object -> anchor dot on the phone frame
    // phone is rotated ~12°, so its frame edge shifts per row (measured from the render)
    const ly = r + 0.5;
    const px = left ? ph.x + [0.35, 0.4, 0.445][i % 3] : ph.x + ph.w - [0.28, 0.18, 0.13][i % 3];
    if (left) line(s, pres, ox + objW - 0.02, ly, px, ly, "leader", { head: "none" });
    else line(s, pres, px, ly, ox + 0.02, ly, "leader", { head: "none" });
    dot(s, px, ly, 0.08);
  });
  s.addNotes(N.s04);
  footer(s, 4);
}

// =====================================================================================
// 05 — PROCESS FLOW
// =====================================================================================
function s05() {
  pres.addSection({ title: "Process" });
  const s = light("Process");
  header(s, 5, "PROCESS FLOW DIAGRAM — ONE TRANSLATED CALL", "From spoken words to shared understanding.");
  const P = SCENE.process;
  const box = img(s, "process_env", { x: P.img.x, y: P.img.y, w: P.img.w, alt: "Isometric scene: two callers, a media hub and a translation worker" });
  const at = (u, v) => [box.x + box.w * u, box.y + box.h * v];
  const pts = (arr) => arr.map(([u, v]) => at(u, v));
  path_(s, pres, pts(P.up1), "originalAudio");
  path_(s, pres, pts(P.up2), "translatedAudio");
  path_(s, pres, pts(P.dn1), "originalAudio");
  path_(s, pres, pts(P.dn2), "translatedAudio");
  const c1 = at(...P.chipUp), c2 = at(...P.chipDn);
  chip(s, pres, "English › Tamil", { x: c1[0] - 0.62, y: c1[1] - 0.13, w: 1.24, h: 0.26 });
  chip(s, pres, "Tamil › English", { x: c2[0] - 0.62, y: c2[1] - 0.13, w: 1.24, h: 0.26 });
  P.markers.forEach(([u, v], i) => { const [mx, my] = at(u, v); num(s, pres, i + 1, mx - 0.13, my - 0.13, { d: 0.26 }); });
  // name the two central systems so both paths read as entering the same media + worker platform
  P.tags.forEach(([t, u, v, w]) => { const [tx, ty] = at(u, v); chip(s, pres, t, { x: tx - w / 2, y: ty, w, h: 0.24 }, { variant: "tint" }); });
  const sw = (W - 2 * L.marginX) / 4;
  P.steps.forEach(([t, c], i) => {
    const sx = L.marginX + (i % 4) * sw, sy = P.stepsY + Math.floor(i / 4) * 0.47;
    num(s, pres, i + 1, sx, sy, { d: 0.26, variant: "surface" });
    text(s, "label", t, { x: sx + 0.34, y: sy - 0.01, w: sw - 0.4, h: 0.18 });
    text(s, "caption", c, { x: sx + 0.34, y: sy + 0.18, w: sw - 0.4, h: 0.16 });
  });
  // vertical legend in the empty top-left corner (clear of the drawn paths)
  [["originalAudio", "Original speech"], ["translatedAudio", "Translated speech"]].forEach(([k, lb], i) => {
    const ly = 1.2 + i * 0.19;
    line(s, pres, L.marginX, ly + 0.08, L.marginX + 0.3, ly + 0.08, k, { head: "none" });
    text(s, "caption", lb, { x: L.marginX + 0.38, y: ly, w: 1.08, h: 0.16 });
  });
  s.addNotes(N.s05);
  footer(s, 5);
}

// =====================================================================================
// 06 — PRODUCT UI / UX
// =====================================================================================
function s06() {
  pres.addSection({ title: "Experience" });
  const s = light("Experience");
  header(s, 6, "WIREFRAMES / MOCK DIAGRAMS — PROPOSED UI MOCKUPS", "Translation should feel invisible.");
  // Three stages; the in-call screen is the hero. Widths come from the real asset aspect ratios.
  const groups = [
    { k: "JOIN IN THREE STEPS", items: [
      ["ui_join", "Create or join", "Start a call or open\nan invite link"],
      ["ui_language", "Language", "Pick what you speak\nand hear"],
      ["ui_consent", "Consent check", "AI disclosure, mic\nand camera preview"]] },
    { k: "IN THE CALL", hero: true, items: [["ui_call", "Translated call", "Full-screen video, live\ntranslated voice"]] },
    { k: "CLARITY & RECORD", items: [
      ["ui_confirm", "Confirm amounts", "Shared check on\nnumbers and dates"],
      ["ui_summary", "Call summary", "Opt-in recap in\nboth languages"]] },
  ];
  const smallH = 2.45, heroH = 2.78, base = 4.1, inGap = 0.06;
  const ar = (n) => { try { const d = require("./lib").dims(n); return d.w / d.h; } catch (e) { return 0.556; } };
  const widths = groups.map((g) => g.items.map(([n]) => (g.hero ? heroH : smallH) * ar(n)));
  const used = widths.reduce((a, ws) => a + ws.reduce((x, y) => x + y, 0) + inGap * (ws.length - 1), 0);
  const between = (W - 2 * L.marginX - used) / (groups.length - 1);
  let x = L.marginX, n = 1;
  const ly = 4.2;
  groups.forEach((g, gi) => {
    const gx = x;
    g.items.forEach(([name, t, c], ii) => {
      const h = g.hero ? heroH : smallH, w = widths[gi][ii];
      img(s, name, { x, y: base - h, w, h, alt: `Proposed UI mockup: ${t}` });
      const cx = x + w / 2, lw = Math.max(w + 0.05, 1.3);
      num(s, pres, n, cx - 0.13, ly, { d: 0.26 });
      text(s, "label", t, { x: cx - lw / 2, y: ly + 0.32, w: lw, h: 0.18 }, { align: "center" });
      text(s, "caption", c, { x: cx - lw / 2, y: ly + 0.51, w: lw, h: 0.32 }, { align: "center" });
      x += w + inGap; n++;
    });
    x += between - inGap;
    const gw = x - between - gx;
    const top = 1.24; // one aligned stage-label row
    const kw = Math.max(gw, 1.8);
    text(s, "caption", g.k, { x: gx + gw / 2 - kw / 2, y: top, w: kw, h: 0.16 }, { color: "green", charSpacing: 0.5, align: "center" });
  });
  text(s, "caption", "Concept screens generated for this proposal, not a shipped product", { x: 4.3, y: L.footerY, w: 4.1, h: 0.16 }, { align: "right" });
  s.addNotes(N.s06);
  footer(s, 6);
}

// =====================================================================================
// 07 — SYSTEM ARCHITECTURE
// =====================================================================================
function s07() {
  pres.addSection({ title: "Architecture" });
  const s = light("Architecture");
  header(s, 7, "ARCHITECTURE DIAGRAM OF THE PROPOSED SOLUTION", "Keep video live. Translate audio independently.");
  legend(s, 2.35, 1.2, ["video", "originalAudio", "translatedAudio", "intelligence"],
    ["Video (no AI)", "Original mic audio", "Translated audio", "Parallel intelligence"], 1.75);

  // ---- Clients
  const pa = img(s, "arch_phoneA", { x: 0.6, y: 1.5, h: 1.05, alt: "Participant A phone" });
  text(s, "label", "Participant A", { x: L.marginX, y: 2.6, w: 1.6, h: 0.18 });
  text(s, "caption", "English · Next.js web app\nMicrophone + camera", { x: L.marginX, y: 2.79, w: 1.6, h: 0.32 });
  const pb = img(s, "arch_phoneB", { x: 0.6, y: 3.2, h: 1.05, alt: "Participant B phone in a browser" });
  text(s, "label", "Participant B", { x: L.marginX, y: 4.3, w: 1.6, h: 0.18 });
  text(s, "caption", "Hindi or Tamil\nGuest browser, no install", { x: L.marginX, y: 4.49, w: 1.6, h: 0.32 });

  // ---- Media layer
  const sfu = img(s, "arch_sfu", { cx: 3.05, cy: 2.9, w: 1.4, alt: "LiveKit SFU" });
  text(s, "label", "LiveKit SFU · WebRTC", { x: 2.0, y: sfu.y + sfu.h + 0.02, w: 2.1, h: 0.18 }, { align: "center" });
  text(s, "caption", "Forwards video directly\nIsolates each mic track\nSelective subscriptions", { x: 2.0, y: sfu.y + sfu.h + 0.21, w: 2.1, h: 0.48 }, { align: "center" });

  // ---- Orchestration
  const wk = img(s, "arch_worker", { cx: 5.25, cy: 2.95, w: 1.25, alt: "Python translation worker" });
  text(s, "label", "Python translation worker", { x: 4.1, y: 1.5, w: 2.3, h: 0.18 }, { align: "center" });
  text(s, "caption", "Session manager · provider layer\nA›B and B›A sessions, isolated\nQueues · echo · reconnect", { x: 4.1, y: 1.69, w: 2.3, h: 0.48 }, { align: "center" });

  // ---- Engines (alternatives)
  const ex = 6.5, ey = 1.5, ew = W - L.marginX - ex, eh = 2.4;
  s.addShape(S.ROUNDED_RECTANGLE, { x: ex, y: ey, w: ew, h: eh, rectRadius: T.shape.cardRadius, fill: { color: C.surface },
    line: { color: C.ink2, width: 0.75, dashType: "dash" } });
  text(s, "caption", "ALTERNATIVE ENGINES · ONE PER SESSION", { x: ex + 0.15, y: ey + 0.1, w: ew - 0.3, h: 0.16 }, { color: "green", charSpacing: 0.5 });
  img(s, "arch_gemini_w", { x: ex + 0.08, y: ey + 0.32, w: 0.86, alt: "Gemini engine" });
  text(s, "label", "Gemini Live Translate", { x: ex + 1.02, y: ey + 0.36, w: ew - 1.1, h: 0.18 });
  text(s, "caption", "Continuous audio in ›\nnative simultaneous\ntranslated audio out", { x: ex + 1.02, y: ey + 0.55, w: ew - 1.1, h: 0.48 });
  chip(s, pres, "OR", { x: ex + 0.15, y: ey + 1.15, w: 0.46, h: 0.22 }, { variant: "tint" });
  s.addShape(S.LINE, { x: ex + 0.7, y: ey + 1.26, w: ew - 0.85, h: 0, line: { color: C.divider, width: 0.75 } });
  img(s, "arch_sarvam_w", { x: ex + 0.04, y: ey + 1.55, w: 0.94, alt: "Sarvam pipeline" });
  text(s, "label", "Sarvam Flow", { x: ex + 1.02, y: ey + 1.42, w: ew - 1.1, h: 0.18 });
  text(s, "caption", "Saaras streaming STT ›\nstable prefix › READ/WRITE ›\nSarvam Translate ›\nBulbul streaming TTS", { x: ex + 1.02, y: ey + 1.61, w: ew - 1.1, h: 0.64 });

  // ---- Bottom band: intelligence + trust
  const by = 4.36, bh = 0.8;
  card(s, pres, { x: 2.15, y: by, w: 4.1, h: bh });
  img(s, "arch_intel_w", { x: 2.22, cy: by + bh / 2, h: 0.66, alt: "Parallel intelligence" });
  text(s, "label", "Parallel intelligence · off the audio path", { x: 3.05, y: by + 0.1, w: 3.1, h: 0.18 });
  text(s, "caption", "Amount & date extraction · validation\nConfirmations to both screens · summary\nAlerts cannot un-play audio already heard", { x: 3.05, y: by + 0.29, w: 3.15, h: 0.48 });
  card(s, pres, { x: ex, y: by, w: ew, h: bh });
  img(s, "arch_trust_w", { x: ex + 0.05, cy: by + bh / 2, h: 0.6, alt: "Trust" });
  img(s, "arch_monitor_w", { x: ex + 0.6, cy: by + bh / 2, h: 0.56, alt: "Monitoring" });
  text(s, "label", "Infrastructure & trust", { x: ex + 1.2, y: by + 0.1, w: ew - 1.25, h: 0.18 });
  text(s, "caption", "Scoped tokens · consent\nServer-side API keys\nMetrics · minimal retention", { x: ex + 1.2, y: by + 0.29, w: ew - 1.25, h: 0.48 });

  // ---- Connectors
  const sfuL = sfu.x + 0.1, sfuR = sfu.x + sfu.w - 0.08, sfuC = sfu.y + sfu.h / 2;
  const aR = pa.x + pa.w + 0.05, bR = pb.x + pb.w + 0.05;
  const aY = pa.y + pa.h / 2, bY = pb.y + pb.h / 2;
  const off = 0.1;
  line(s, pres, aR, aY - off, sfuL, sfuC - 0.2 - off, "video", { head: "both" });
  line(s, pres, aR, aY, sfuL, sfuC - 0.2, "originalAudio");
  line(s, pres, sfuL, sfuC - 0.2 + off, aR, aY + off, "translatedAudio");
  line(s, pres, bR, bY + off, sfuL, sfuC + 0.2 + off, "video", { head: "both" });
  line(s, pres, bR, bY, sfuL, sfuC + 0.2, "originalAudio");
  line(s, pres, sfuL, sfuC + 0.2 - off, bR, bY - off, "translatedAudio");
  const wkL = wk.x + 0.05, wkR = wk.x + wk.w - 0.05;
  line(s, pres, sfuR, sfuC - 0.07, wkL, sfuC - 0.07, "originalAudio");
  line(s, pres, wkL, sfuC + 0.07, sfuR, sfuC + 0.07, "translatedAudio");
  text(s, "caption", "mic tracks", { x: sfuR, y: sfuC - 0.27, w: wkL - sfuR, h: 0.16 }, { align: "center" });
  text(s, "caption", "translated", { x: sfuR, y: sfuC + 0.12, w: wkL - sfuR, h: 0.16 }, { align: "center" });
  line(s, pres, wkR, sfuC - 0.07, ex, sfuC - 0.07, "originalAudio");
  line(s, pres, ex, sfuC + 0.07, wkR, sfuC + 0.07, "translatedAudio");
  // worker -> intelligence (transcripts); intelligence -> SFU data channel (confirmations)
  const wx = wk.x + wk.w / 2;
  line(s, pres, wx, wk.y + wk.h - 0.04, wx, by, "intelligence");
  text(s, "caption", "transcripts", { x: wx + 0.07, y: by - 0.24, w: 0.8, h: 0.16 });
  s.addNotes(N.s07);
  footer(s, 7);
}

// =====================================================================================
// 08 — TECHNOLOGY STACK
// =====================================================================================
function s08() {
  pres.addSection({ title: "Technology" });
  const s = light("Technology");
  header(s, 8, "TECHNOLOGIES TO BE USED IN THE SOLUTION", "Two intelligence engines. One seamless experience.");
  const P = SCENE.stack;
  const st = img(s, "stack", { x: P.x, y: P.y, h: P.h, alt: "Exploded six-layer technology stack" });
  const rows = [
    ["Experience", "Next.js · React · TypeScript · Tailwind CSS", ["nextdotjs", "react", "typescript", "tailwindcss"]],
    ["Real-time communication", "LiveKit SFU · WebRTC media transport", ["livekit"]],
    ["Native speech translation", "Gemini Live Translate · gemini-3.5-live-translate-preview", ["googlegemini"]],
    ["Adaptive Indian-language intelligence", "Saaras streaming STT · Sarvam Translate · Bulbul streaming TTS", ["sarvam-wordmark"]],
    ["Orchestration", "Python workers · persistent streaming connections · provider routing", ["python"]],
    ["Trust, deployment & observability", "Scoped guest tokens · secrets · consent · latency monitoring · regional deployment", []],
  ];
  const rx = P.rx, rw = W - L.marginX - rx;
  // rows evenly spaced between the first and last plate; leaders angle to each plate corner
  const y0 = st.y + st.h * P.plates[0], y5 = st.y + st.h * P.plates[5];
  rows.forEach(([t, d, logos], i) => {
    const py = st.y + st.h * P.plates[i];
    const cy = y0 + (y5 - y0) * (i / (rows.length - 1));
    const ry = cy - 0.27;
    line(s, pres, st.x + st.w * P.plateRight[i] + 0.04, py, rx - 0.14, cy, "leader", { head: "none" });
    dot(s, st.x + st.w * P.plateRight[i] + 0.04, py, 0.06);
    dot(s, rx - 0.14, cy);
    const tileW = (lg) => (lg === "sarvam-wordmark" ? 0.96 : 0.36);
    const lw = logos.length ? logos.reduce((a, lg) => a + tileW(lg) + 0.06, 0) + 0.1 : 0;
    text(s, "label", String(i + 1).padStart(2, "0"), { x: rx, y: ry + 0.05, w: 0.3, h: 0.18 }, { color: "green" });
    text(s, "subheading", t, { x: rx + 0.36, y: ry, w: rw - 0.36 - lw, h: 0.27 });
    text(s, "caption", d, { x: rx + 0.36, y: ry + 0.3, w: rw - 0.36 - lw, h: 0.16 });
    let tx = W - L.marginX;
    [...logos].reverse().forEach((lg) => {
      const tw = tileW(lg);
      tx -= tw;
      s.addShape(S.ROUNDED_RECTANGLE, { x: tx, y: cy - 0.18, w: tw, h: 0.36, rectRadius: 0.07, fill: { color: C.surface }, line: { color: C.divider, width: 0.75 } });
      if (lg === "sarvam-wordmark") s.addImage({ path: path.join(__dirname, "../Dubash_Assets/logos", lg + ".png"), x: tx + 0.12, y: cy - 0.055, w: 0.72, h: 0.114, altText: "Sarvam logo" });
      else s.addImage({ path: path.join(__dirname, "../Dubash_Assets/logos", lg + ".png"), x: tx + 0.07, y: cy - 0.11, w: 0.22, h: 0.22, altText: lg + " logo" });
      tx -= 0.06;
    });
  });
  text(s, "caption", "Only Gemini and Sarvam act as AI model providers.\nBuilt on the MIT-licensed LiveKit Gemini Live Translate example (fork, subject to reuse checks).",
    { x: rx, y: 4.88, w: rw, h: 0.3 });
  s.addNotes(N.s08);
  footer(s, 8);
}

// =====================================================================================
// 09 — SIMULTANEOUS TRANSLATION & LATENCY
// =====================================================================================
function s09() {
  pres.addSection({ title: "Innovation" });
  const s = light("Innovation");
  header(s, 9, "SIMULTANEOUS TRANSLATION & LOW-LATENCY INNOVATION", "Translate meaning, not arbitrary word counts.");
  const x0 = 1.45, x1 = 5.3, sec = (x1 - x0) / 8;
  const X = (t) => x0 + t * sec;
  const th = 0.24;
  const blocks = [
    { y: 1.26, tag: "A", t: "Traditional translation", c: "Speak › finish › process › then hear", tr: [6.5, 8], v: "dark" },
    { y: 2.56, tag: "B", t: "Dubash simultaneous translation", c: "Speak › translate stable meaning › stream", tr: [1.5, 6.5], v: "green" },
  ];
  blocks.forEach((b, bi) => {
    chip(s, pres, b.tag, { x: L.marginX, y: b.y + 0.01, w: 0.3, h: 0.24 }, { variant: b.v });
    text(s, "subheading", b.t, { x: L.marginX + 0.42, y: b.y - 0.01, w: 4.3, h: 0.27 });
    text(s, "caption", b.c, { x: L.marginX + 0.42, y: b.y + 0.29, w: X(5) - L.marginX - 0.5, h: 0.16 });
    const sy = b.y + 0.54, ty = sy + 0.32;
    text(s, "caption", "Source", { x: L.marginX, y: sy + 0.04, w: 0.9, h: 0.16 });
    text(s, "caption", "Translated", { x: L.marginX, y: ty + 0.04, w: 0.9, h: 0.16 });
    [sy, ty].forEach((yy) => s.addShape(S.ROUNDED_RECTANGLE, { x: x0, y: yy, w: x1 - x0, h: th, rectRadius: th / 2, fill: { color: C.surface }, line: { color: C.divider, width: 0.5 } }));
    imgCover(s, "waveform_src_long", { x: X(0) + 0.04, y: sy + 0.02, w: X(5) - X(0) - 0.08, h: th - 0.04 }, { alt: "Source speech, 0 to 5 seconds", focusX: 0.08 + bi * 0.1 });
    imgCover(s, "waveform_long", { x: X(b.tr[0]) + 0.04, y: ty + 0.02, w: X(b.tr[1]) - X(b.tr[0]) - 0.08, h: th - 0.04 }, { alt: "Translated speech", focusX: 0.3 + bi * 0.2 });
    // "speaker finishes" marker drawn per block so it never crosses a heading
    s.addShape(S.LINE, { x: X(5), y: sy - 0.06, w: 0, h: ty + th + 0.06 - (sy - 0.06), line: { color: C.ink2, width: 0.75, dashType: "dash" } });
    if (bi === 0) {
      text(s, "caption", "processing", { x: X(5), y: ty + 0.04, w: X(6.5) - X(5), h: 0.16 }, { align: "center" });
      text(s, "caption", "still playing at 8 s ›", { x: X(8) - 1.4, y: ty + th + 0.03, w: 1.4, h: 0.16 }, { align: "right" });
    } else {
      text(s, "caption", "begins mid-sentence", { x: X(1.5) + 0.04, y: ty + th + 0.04, w: 1.6, h: 0.16 }, { color: "green" });
    }
  });
  const ay = 3.9;
  s.addShape(S.LINE, { x: x0, y: ay, w: x1 - x0, h: 0, line: { color: C.divider, width: 0.75 } });
  for (let t = 0; t <= 8; t++) {
    s.addShape(S.LINE, { x: X(t), y: ay, w: 0, h: 0.05, line: { color: C.ink2, width: 0.5 } });
    text(s, "caption", `${t}s`, { x: X(t) - 0.2, y: ay + 0.07, w: 0.4, h: 0.16 }, { align: "center" });
  }
  text(s, "caption", "speaker finishes", { x: X(5) + 0.06, y: 1.55, w: 1.1, h: 0.16 });
  text(s, "caption", "Illustrative timing only: 5 s of speech, 1.5 s hypothetical processing. Not measured.",
    { x: L.marginX, y: 4.2, w: 4.8, h: 0.16 });

  // ---- Engines
  const rx = 5.85, rw = W - L.marginX - rx;
  text(s, "subheading", "Gemini Instant", { x: rx, y: 1.25, w: rw, h: 0.27 });
  const gsteps = ["Continuous mic audio", "Native translation", "Translated audio"];
  const gg = 0.22, gw = (rw - 2 * gg) / 3;
  gsteps.forEach((g, i) => {
    const gx = rx + i * (gw + gg);
    card(s, pres, { x: gx, y: 1.57, w: gw, h: 0.46 }, { fill: i === 1 ? "tint" : "surface", shadowed: false });
    text(s, "label", g, { x: gx + 0.05, y: 1.57, w: gw - 0.1, h: 0.46 }, { align: "center", valign: "middle" });
    if (i < 2) arrowRight(s, gx + gw + 0.03, 1.8, 0.16);
  });
  text(s, "subheading", "Sarvam Flow", { x: rx, y: 2.2, w: rw, h: 0.27 });
  const ss = [
    ["Streaming STT", "Saaras partial transcripts"],
    ["Stable-prefix analysis", "compare revisions"],
    ["Adaptive READ/WRITE", "commit stable meaning"],
    ["Incremental translation", "translate with context"],
    ["Streaming TTS", "Bulbul streaming audio"],
  ];
  ss.forEach(([a, b], i) => {
    const yy = 2.52 + i * 0.29;
    if (i < ss.length - 1) s.addShape(S.LINE, { x: rx + 0.11, y: yy + 0.22, w: 0, h: 0.07, line: { color: C.green, width: 1 } });
    num(s, pres, i + 1, rx, yy, { d: 0.22, variant: "surface" });
    text(s, "label", a, { x: rx + 0.32, y: yy + 0.02, w: 1.7, h: 0.18 });
    text(s, "caption", b, { x: rx + 2.05, y: yy + 0.03, w: rw - 2.05, h: 0.16 });
  });
  text(s, "body", "Commits only stable, meaningful segments, never a fixed two- or three-word window.",
    { x: rx, y: 3.95, w: rw, h: 0.62 });

  // ---- Targets band
  const by = 4.6, bh = 0.56;
  card(s, pres, { x: L.marginX, y: by, w: W - 2 * L.marginX, h: bh }, { fill: "tint", border: false, shadowed: false });
  text(s, "caption", "ENGINEERING TARGETS\nPENDING BENCHMARK VALIDATION", { x: L.marginX + 0.18, y: by + 0.12, w: 1.9, h: 0.32 }, { color: "green", charSpacing: 0.5 });
  // metric box widths measured from Poppins Bold 27pt so each caption hugs its own number
  const M = [["< 1 s", "first audio,\nwhere possible", 0.8], ["< 1.5 s", "median\nsemantic lag", 1.15], ["< 2.5 s", "P95\nsemantic lag", 1.22]];
  M.forEach(([m, c, mw], i) => {
    const mx = 2.45 + i * 2.38;
    if (i > 0) s.addShape(S.LINE, { x: mx - 0.2, y: by + 0.12, w: 0, h: bh - 0.24, line: { color: C.mint, width: 0.75 } });
    text(s, "metric", m, { x: mx, y: by + 0.03, w: mw, h: 0.5 }, { valign: "middle" });
    text(s, "caption", c, { x: mx + mw + 0.08, y: by + 0.12, w: 0.95, h: 0.32 });
  });
  s.addNotes(N.s09);
  footer(s, 9);
}

// =====================================================================================
// 10 — IMPACT, COMMERCIAL MODEL & SCALABILITY
// =====================================================================================
function s10() {
  pres.addSection({ title: "Impact" });
  const s = light("Impact");
  header(s, 10, "IMPACT, COMMERCIAL MODEL & ESTIMATED IMPLEMENTATION COST", "A more connected multilingual India.");
  const P = [
    ["impact_students", "Migrants & students", "Landlords, local services\nand employers"],
    ["impact_traders", "Small businesses", "Prices, quantities and\ndelivery dates"],
    ["impact_exporters", "Exporters & suppliers", "Buyers and suppliers\nacross states"],
    ["impact_clinics", "Clinics & offices", "Access across languages,\nconfirmed details"],
    ["impact_families", "Families", "Everyday calls across\nregional languages"],
  ];
  const tw = 1.64, gap = (W - 2 * L.marginX - 5 * tw) / 4, th = 1.58, ty = 1.22;
  P.forEach(([a, t, c], i) => {
    const x = L.marginX + i * (tw + gap);
    imgCover(s, a, { x, y: ty, w: tw, h: th }, { alt: t, focusY: 0.35 });
    text(s, "label", t, { x, y: ty + th + 0.08, w: tw, h: 0.18 });
    text(s, "caption", c, { x, y: ty + th + 0.27, w: tw, h: 0.32 });
  });
  const by = 3.52, bh = 1.64;
  card(s, pres, { x: L.marginX, y: by, w: 4.4, h: bh });
  text(s, "subheading", "Commercial direction", { x: L.marginX + 0.2, y: by + 0.14, w: 4, h: 0.27 });
  text(s, "body", runs([
    { t: "Free entry point for individual users", role: "bullet", bullet: true, br: true },
    { t: "Paid plans for traders, exporters, clinics", role: "bullet", bullet: true, br: true },
    { t: "Usage or subscription model, to validate", role: "bullet", bullet: true },
  ]), { x: L.marginX + 0.2, y: by + 0.46, w: 4.0, h: 0.72 });
  text(s, "caption", "Cost drivers: managed API minutes · media transport · worker compute. Self-hosting only if profiling proves an advantage.",
    { x: L.marginX + 0.2, y: by + 1.2, w: 4.0, h: 0.32 });
  const px = 5.1, pw = W - L.marginX - px;
  card(s, pres, { x: px, y: by, w: pw, h: bh });
  text(s, "caption", "PROJECTIONS · PLANNING ASSUMPTIONS, NOT TRACTION", { x: px + 0.2, y: by + 0.15, w: pw - 0.4, h: 0.16 }, { color: "green", charSpacing: 0.5 });
  [["YEAR-ONE EXIT", "10,000", "~500K"], ["YEAR-TWO EXIT", "100,000", "~5M"]].forEach(([k, u, m], i) => {
    const cx = px + 0.2 + i * (pw / 2);
    text(s, "caption", k, { x: cx, y: by + 0.42, w: 1.8, h: 0.16 }, { charSpacing: 0.5 });
    text(s, "metric", u, { x: cx, y: by + 0.58, w: 1.9, h: 0.5 });
    text(s, "caption", "users", { x: cx, y: by + 1.03, w: 1.9, h: 0.16 });
    text(s, "subheading", m, { x: cx, y: by + 1.2, w: 1.9, h: 0.27 }, { color: "green" });
    text(s, "caption", "translated minutes / month", { x: cx, y: by + 1.44, w: 1.9, h: 0.16 });
  });
  s.addShape(S.LINE, { x: px + pw / 2 - 0.05, y: by + 0.45, w: 0, h: 1.12, line: { color: C.divider, width: 0.75 } });
  s.addNotes(N.s10);
  footer(s, 10);
}

// =====================================================================================
// 11 — CLOSING / HACKATHON ALIGNMENT
// =====================================================================================
function s11() {
  pres.addSection({ title: "Closing" });
  const s = dark("Closing");
  const P = SCENE.closing;
  const ci = img(s, "closing", { x: 0, y: P.y, w: W, alt: "Aarav and Meenakshi smiling on the same translated video call, in two different homes" });
  // make the split-screen explicit: two homes, one call
  s.addShape(S.RECTANGLE, { x: ci.w * P.split - 0.02, y: 0, w: 0.04, h: P.splitH, fill: { color: C.dark }, line: { type: "none" } });
  chip(s, pres, "Aarav · speaks English", { x: L.marginX, y: 0.32, w: 1.75, h: 0.28 });
  chip(s, pres, "Meenakshi · speaks Tamil", { x: W - L.marginX - 1.85, y: 0.32, w: 1.85, h: 0.28 });
  const ty = P.textY;
  text(s, "sectionLabel", "11   HACKATHON ALIGNMENT", { x: L.marginX, y: ty, w: 5, h: 0.22 }, { inverse: true });
  text(s, "headline", "The world speaks differently.\nWe can still understand each other.", { x: L.marginX, y: ty + 0.27, w: 5.6, h: 0.8 }, { inverse: true });
  text(s, "coverName", "Dubash", { x: L.marginX, y: ty + 1.16, w: 2.5, h: 0.62 }, { inverse: true });
  text(s, "coverTagline", "Your voice. Their language.", { x: L.marginX, y: ty + 1.74, w: 5.6, h: 0.42 }, { inverse: true });
  const rx = 6.45, rw = W - L.marginX - rx;
  text(s, "subheading", "Why Dubash fits Wispr Flow", { x: rx, y: ty + 0.02, w: rw, h: 0.27 }, { inverse: true });
  text(s, "body", "Wispr Flow turns natural, imperfect speech into clean, useful output. Dubash extends that voice-first principle across languages, and its controlled Sarvam path polishes speech while preserving intent. No Wispr API integration is assumed.",
    { x: rx, y: ty + 0.34, w: rw, h: 1.75 }, { inverse: true });
  s.addNotes(N.s11);
}

// Bullets: pptxgenjs writes <a:buChar> with no bullet font, so renderers fall back to a symbol
// font. Pin bullets to Poppins (which has U+2022) to keep a single type family.
async function postProcess(file) {
  const zip = await JSZip.loadAsync(fs.readFileSync(file));
  for (const name of Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))) {
    let xml = await zip.file(name).async("string");
    xml = xml.replace(/<a:buChar /g, `<a:buFont typeface="${FONT.regular}" pitchFamily="2" charset="0"/><a:buChar `);
    zip.file(name, xml);
  }
  // Re-pack file entries only: folder entries break some cloud viewers. (JSZip's remove() on a
  // folder deletes its children, so copy files into a fresh archive instead.) Keep
  // [Content_Types].xml first, as Office writes it.
  const out = new JSZip();
  const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir)
    .sort((a, b) => (a === "[Content_Types].xml" ? -1 : b === "[Content_Types].xml" ? 1 : 0));
  for (const n of names) out.file(n, await zip.file(n).async("nodebuffer"), { createFolders: false });
  fs.writeFileSync(file, await out.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
}

(async () => {
  [s01, s02, s03, s04, s05, s06, s07, s08, s09, s10, s11].forEach((f) => f());
  await pres.writeFile({ fileName: OUT });
  await postProcess(OUT);
  const { MISSING } = require("./lib");
  if (MISSING.size) console.warn("MISSING ASSETS (placeholders drawn):", [...MISSING].join(", "));
  console.log("wrote", OUT);
})();
