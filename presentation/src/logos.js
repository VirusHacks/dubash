// Rasterise official technology glyphs as monochrome PNGs in the locked ink colour.
// Sources: Simple Icons (CC0) and Sarvam's own brand asset CDN.
const fs = require("fs"), path = require("path"), sharp = require("sharp");
const T = require("../Dubash_Design_System.json");
const SRC = path.join(__dirname, "../work/logos_dl"), OUT = path.join(__dirname, "../Dubash_Assets/logos");
const names = ["nextdotjs","react","typescript","tailwindcss","livekit","webrtc","googlegemini","python","sarvam-logo-white"];
(async () => {
  for (const n of names) {
    let svg = fs.readFileSync(path.join(SRC, n + ".svg"), "utf8");
    const ink = "#" + T.colors.ink;
    svg = svg.replace(/<title>.*?<\/title>/, "").replace(/fill="#[0-9A-Fa-f]{3,6}"/g, `fill="${ink}"`);
    if (!/fill="#/.test(svg)) svg = svg.replace("<svg ", `<svg fill="${ink}" `);
    const out = path.join(OUT, (n === "sarvam-logo-white" ? "sarvam" : n) + ".png");
    await sharp(Buffer.from(svg), { density: 600 }).resize(256, 256, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile(out);
    console.log("ok", out);
  }
  // Sarvam wordmark (wide) for an unambiguous provider mark
  let wm = fs.readFileSync(path.join(SRC, "sarvam-wordmark-black.svg"), "utf8").replace(/fill="#[0-9A-Fa-f]{3,6}"/g, `fill="#${T.colors.ink}"`);
  await sharp(Buffer.from(wm), { density: 600 }).resize({ width: 1010 }).png().toFile(path.join(OUT, "sarvam-wordmark.png"));
  console.log("ok sarvam-wordmark");
})();
