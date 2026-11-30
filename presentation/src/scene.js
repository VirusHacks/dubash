// Image-relative anchor points, measured from the approved generated assets.
// Fractions (u, v) are relative to the placed image box; absolute values are inches.
module.exports = {
  idea: { a: [0.56, 0.8], b: [0.58, 0.05], t: [0.1, 0.27] },
  process: {
    img: { x: 1.55, y: 1.12, w: 6.9 },
    // Upper band: Aarav's phone (0.175,0.33) -> worker green lane (0.44,0.16) ; mint lane (0.56,0.16) -> Meenakshi's phone (0.82,0.33)
    up1: [[0.175, 0.29], [0.175, 0.06], [0.45, 0.06], [0.45, 0.15]],
    up2: [[0.555, 0.15], [0.555, 0.06], [0.82, 0.06], [0.82, 0.29]],
    // Lower band: Meenakshi's platform -> hub ; hub -> Aarav's platform
    dn1: [[0.84, 0.84], [0.84, 0.955], [0.56, 0.955], [0.56, 0.875]],
    dn2: [[0.44, 0.875], [0.44, 0.955], [0.16, 0.955], [0.16, 0.84]],
    chipUp: [0.31, 0.06], chipDn: [0.69, 0.955],
    markers: [[0.1, 0.2], [0.94, 0.2], [0.7, 0.55], [0.335, 0.66], [0.175, 0.17], [0.655, 0.42], [0.82, 0.17], [0.255, 0.36]],
    tags: [["LiveKit SFU", 0.4, 0.79, 1.0], ["Translation worker", 0.68, 0.2, 1.35]],
    stepsY: 4.24,
    steps: [
      ["Create & share", "Room created, link shared"],
      ["Guest joins", "Opens link, picks a language"],
      ["Permissions & consent", "Mic, camera and AI consent"],
      ["Independent tracks", "Separate track per person"],
      ["Continuous streaming", "Mic audio streams to worker"],
      ["Translation", "Gemini or Sarvam, both ways"],
      ["Selective playback", "Only the listener hears it"],
      ["Shared clarity", "Alerts and bilingual recap"],
    ],
    legend: { x: 6.5, y: 1.2 },
  },
  ui: { screens: [] },
  // plate rim right-corners measured from Dubash_Assets/stack.jpg
  stack: { x: 0.55, y: 1.18, h: 3.66, rx: 2.75, plates: [0.177, 0.334, 0.486, 0.618, 0.767, 0.913], plateRight: [0.87, 0.869, 0.87, 0.899, 0.887, 0.875] },
  closing: { y: 0, textY: 3.32, split: 0.503, splitH: 3.3 },
};
