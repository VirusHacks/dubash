const { chromium } = require("/Users/dakshjain/.npm/_npx/af752b90495482d7/node_modules/playwright-core");
const sfx = process.argv[2] || "";
(async () => {
  const b = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true,
    args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${process.cwd()}/audio/mic_aarav.wav${sfx}`] });
  const p = await (await b.newContext({ permissions: ["microphone"] })).newPage();
  await p.goto("https://d1vw26x9q7xvj1.cloudfront.net/");
  const r = await p.evaluate(async () => {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true });
    const ctx = new AudioContext(); const an = ctx.createAnalyser(); ctx.createMediaStreamSource(s).connect(an);
    const d = new Float32Array(2048); const out = [];
    for (let i = 0; i < 12; i++) { await new Promise(r => setTimeout(r, 500)); an.getFloatTimeDomainData(d); out.push(Math.sqrt(d.reduce((a, x) => a + x * x, 0) / d.length).toFixed(4)); }
    return out.join(" ");
  });
  console.log(sfx || "(loop)", r); await b.close();
})().catch(e => { console.error("ERR", sfx, e.message.slice(0, 200)); process.exit(1); });
