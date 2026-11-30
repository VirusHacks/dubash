// Dubash deck helpers. Every colour, size and font comes from Dubash_Design_System.json.
// Nothing in the slide code may hard-code a font, size or hex value — use these helpers.
const path = require("path");
const fs = require("fs");
const T = require("../Dubash_Design_System.json");

const ROOT = path.join(__dirname, "..");
const ASSETS = path.join(ROOT, "Dubash_Assets");
const DIMS = fs.existsSync(path.join(ASSETS, "manifest_dims.json"))
  ? JSON.parse(fs.readFileSync(path.join(ASSETS, "manifest_dims.json"), "utf8"))
  : {};

const C = T.colors;
const L = T.layout;
const W = T.canvas.widthIn, H = T.canvas.heightIn;
const TOTAL = 11;

const FONT = {
  display: T.fonts.display.family,
  regular: T.fonts.text.regular,
  medium: T.fonts.text.medium,
  semibold: T.fonts.text.semibold,
  bold: T.fonts.text.bold.family,
};

function roleFont(role) {
  const f = T.type[role].font;
  if (f === "display") return { fontFace: FONT.display, bold: false };
  if (f === "text.bold") return { fontFace: FONT.bold, bold: true };
  if (f === "text.semibold") return { fontFace: FONT.semibold, bold: false };
  if (f === "text.medium") return { fontFace: FONT.medium, bold: false };
  return { fontFace: FONT.regular, bold: false };
}

// Text style for a semantic role. `inverse` swaps to the approved on-dark tokens.
function style(role, { inverse = false, color } = {}) {
  const r = T.type[role];
  let col = C[r.color];
  if (inverse) {
    col = { headline: C.white, coverName: C.white, subheading: C.white, label: C.white, metric: C.mint,
            coverTagline: C.mint, sectionLabel: C.mint, body: C.onDark2, bullet: C.onDark2, caption: C.onDark2 }[role];
  }
  if (color) col = C[color];
  const o = { ...roleFont(role), fontSize: r.size, color: col, lineSpacingMultiple: r.lineSpacingMultiple || 1.0 };
  if (r.charSpacing) o.charSpacing = r.charSpacing;
  if (r.paraSpaceAfter) o.paraSpaceAfter = r.paraSpaceAfter;
  return o;
}

// Add a text box in a role. Shrink-to-fit is disabled (fit: 'none') and margins are zero so
// text aligns to the grid exactly.
function text(slide, role, content, box, extra = {}) {
  const { inverse, color, ...rest } = extra;
  const s = style(role, { inverse, color });
  if (T.type[role].caps && typeof content === "string") content = content.toUpperCase();
  slide.addText(content, {
    ...box, ...s, margin: 0, valign: "top", fit: "none", isTextBox: true, ...rest,
  });
}

// Rich runs: [{t:'..', role:'body'}, ...] -> pptxgenjs run array with role styles.
function runs(list, { inverse = false } = {}) {
  return list.map((r, i) => {
    const s = style(r.role, { inverse, color: r.color });
    const o = { ...s };
    delete o.lineSpacingMultiple;
    if (r.br || (i < list.length - 1 && list[i + 1].nl)) o.breakLine = true;
    if (r.bullet) o.bullet = { indent: 9 };
    return { text: r.t, options: o };
  });
}

function header(slide, num, label, headline, { inverse = false } = {}) {
  text(slide, "sectionLabel", `${String(num).padStart(2, "0")}   ${label}`,
    { x: L.marginX, y: L.sectionLabelY, w: W - 2 * L.marginX, h: 0.22 }, { inverse });
  text(slide, "headline", headline, { x: L.marginX, y: L.headlineY, w: W - 2 * L.marginX, h: L.headlineH }, { inverse });
}

function footer(slide, num, { inverse = false } = {}) {
  text(slide, "caption", "DUBASH  ·  WISPR FLOW × SCALER HACKATHON",
    { x: L.marginX, y: L.footerY, w: 4, h: 0.16 }, { inverse, charSpacing: 0.5 });
  text(slide, "caption", `${String(num).padStart(2, "0")} / ${TOTAL}`,
    { x: W - L.marginX - 1, y: L.footerY, w: 1, h: 0.16 }, { inverse, align: "right" });
}

function shadow() {
  const s = T.shape.cardShadow;
  return { type: s.type, color: s.color, opacity: s.opacity, blur: s.blur, offset: s.offset, angle: s.angle };
}

function card(slide, pres, box, { fill = "surface", border = true, shadowed = true, radius } = {}) {
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
    ...box, fill: { color: C[fill] }, rectRadius: radius ?? T.shape.cardRadius,
    line: border ? { color: C[T.shape.cardBorder.color], width: T.shape.cardBorder.width } : { type: "none" },
    shadow: shadowed ? shadow() : undefined,
  });
}

// Pill/chip with label text (label role). variant: 'surface' | 'tint' | 'green' | 'dark' | 'glass'
function chip(slide, pres, label, box, { variant = "surface", role = "label", align = "center" } = {}) {
  const v = {
    surface: { fill: C.surface, line: C.divider, color: "ink" },
    tint: { fill: C.tint, line: C.tint, color: "green" },
    green: { fill: C.green, line: C.green, color: "white" },
    dark: { fill: C.dark, line: C.dark, color: "white" },
    mint: { fill: C.mint, line: C.mint, color: "ink" },
  }[variant];
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
    ...box, fill: { color: v.fill }, rectRadius: box.h / 2, line: { color: v.line, width: 0.75 },
  });
  text(slide, role, label, { ...box }, { color: v.color, align, valign: "middle" });
}

// Numbered green chip.
function num(slide, pres, n, x, y, { d = T.shape.numberChip.diameter, variant = "green" } = {}) {
  const fill = variant === "green" ? C.green : variant === "dark" ? C.dark : C.surface;
  const col = variant === "surface" ? "green" : "white";
  slide.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: fill },
    line: variant === "surface" ? { color: C.green, width: 1 } : { type: "none" } });
  slide.addText(String(n).padStart(2, "0"), {
    x, y, w: d, h: d, fontFace: FONT.semibold, fontSize: T.shape.numberChip.size, color: C[col],
    align: "center", valign: "middle", margin: 0, fit: "none", isTextBox: true,
  });
}

// Semantic connector line. kind: originalAudio | translatedAudio | video | intelligence | leader
function line(slide, pres, x1, y1, x2, y2, kind, { head = "end", tail = false } = {}) {
  const s = T.semanticLines[kind];
  const x = Math.min(x1, x2), y = Math.min(y1, y2);
  const w = Math.abs(x2 - x1), h = Math.abs(y2 - y1);
  const o = {
    x, y, w: Math.max(w, 0.0001), h: Math.max(h, 0.0001),
    line: {
      color: C[s.color], width: s.width, dashType: s.dash,
      endArrowType: head === "end" || head === "both" ? "triangle" : undefined,
      beginArrowType: head === "start" || head === "both" ? "triangle" : undefined,
    },
    flipH: x2 < x1, flipV: y2 < y1,
  };
  slide.addShape(pres.shapes.LINE, o);
}

// Polyline through points made of straight segments; arrow on the final segment only.
function path_(slide, pres, pts, kind, { head = "end" } = {}) {
  for (let i = 0; i < pts.length - 1; i++) {
    const last = i === pts.length - 2, first = i === 0;
    let h = "none";
    if (head === "end" && last) h = "end";
    if (head === "both") h = first && last ? "both" : first ? "start" : last ? "end" : "none";
    line(slide, pres, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], kind, { head: h });
  }
}

function dims(name) {
  if (!DIMS[name]) throw new Error("Asset not processed: " + name);
  return DIMS[name];
}

// Place an asset by width (keeps aspect ratio). Returns the placed box.
const MISSING = new Set();
function img(slide, name, { x, y, w, h, alt, cx, cy }) {
  if (!DIMS[name]) { // dev-only placeholder so layout can be reviewed before every asset exists
    MISSING.add(name);
    const ar = { hero_phone: 0.62, cover_phones: 16 / 9, problem_after: 16 / 9, waveform: 5, waveform_src: 5, stack: 0.75 }[name] || 1;
    if (w && !h) h = w / ar; if (h && !w) w = h * ar;
    if (cx !== undefined) x = cx - w / 2; if (cy !== undefined) y = cy - h / 2;
    slide.addShape("rect", { x, y, w, h, fill: { color: C.divider }, line: { color: C.red, width: 1, dashType: "dash" } });
    return { x, y, w, h };
  }
  const d = dims(name);
  const ar = d.w / d.h;
  if (w && !h) h = w / ar;
  if (h && !w) w = h * ar;
  if (cx !== undefined) x = cx - w / 2;
  if (cy !== undefined) y = cy - h / 2;
  slide.addImage({ path: path.join(ASSETS, d.file), x, y, w, h, altText: alt || name });
  return { x, y, w, h };
}

// Place an asset cropped to a box (cover). Uses sizing.crop.
function imgCover(slide, name, box, { alt, focusX = 0.5, focusY = 0.5 } = {}) {
  if (!DIMS[name]) return img(slide, name, { ...box, alt });
  const d = dims(name);
  const ar = d.w / d.h, bar = box.w / box.h;
  let cw, ch; // crop size in inches of the image scaled to cover
  let sw, sh;
  if (ar > bar) { sh = box.h; sw = sh * ar; } else { sw = box.w; sh = sw / ar; }
  const cx = (sw - box.w) * focusX, cy = (sh - box.h) * focusY;
  slide.addImage({
    path: path.join(ASSETS, d.file), x: box.x, y: box.y, w: sw, h: sh, altText: alt || name,
    sizing: { type: "crop", x: cx, y: cy, w: box.w, h: box.h },
  });
}

module.exports = { MISSING, T, C, L, W, H, FONT, TOTAL, style, text, runs, header, footer, card, chip, num, line, path_, img, imgCover, dims, shadow, ASSETS };
