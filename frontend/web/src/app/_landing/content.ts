/**
 * Landing-page copy and data. Every product claim here is checked against the
 * code: engines and coverage come from lib/languages.json, privacy statements
 * from backend/translator (transcript.py, summary.py) and backend/api (db.ts).
 */

/** "Language" in Indian scripts, for the hero ticker. */
export const LANGUAGE_WORD = [
  { text: "भाषा", lang: "hi", name: "Hindi" },
  { text: "மொழி", lang: "ta", name: "Tamil" },
  { text: "భాష", lang: "te", name: "Telugu" },
  { text: "ভাষা", lang: "bn", name: "Bengali" },
  { text: "ಭಾಷೆ", lang: "kn", name: "Kannada" },
  { text: "ഭാഷ", lang: "ml", name: "Malayalam" },
  { text: "ભાષા", lang: "gu", name: "Gujarati" },
  { text: "ਭਾਸ਼ਾ", lang: "pa", name: "Punjabi" },
  { text: "ଭାଷା", lang: "or", name: "Odia" },
  { text: "زبان", lang: "ur", name: "Urdu" },
];

/** The running example: Aarav (English) and Meenakshi (Tamil), from the deck. */
export const LINE_EN = "Can the deposit come down a little?";
export const LINE_TA = "டெபாசிட்டைக் கொஞ்சம் குறைக்க முடியுமா?";
export const REPLY_TA = "சரி, இருபதாயிரம் ரூபாய் போதும்.";
export const REPLY_EN = "Okay, twenty thousand rupees is enough.";

export const STEPS = [
  {
    n: "01",
    title: "Choose your language",
    body: "Any of India’s 22 languages, English, or one of 14 world languages. It’s what you speak, and what you’ll hear.",
    shot: "/images/app/step-language.webp",
    alt: "Language picker with Indian languages shown in their own scripts",
  },
  {
    n: "02",
    title: "Start a call or share a link",
    body: "Ring a contact from the Android app, or open a browser call and send the link on WhatsApp.",
    shot: "/images/app/step-share.webp",
    alt: "Waiting room with the invite link ready to copy",
  },
  {
    n: "03",
    title: "They join in their language",
    body: "The link opens in any browser. They type a name, pick their language and join. No account, nothing to install.",
    shot: "/images/app/step-join.webp",
    alt: "Join screen asking for a name and a language",
  },
  {
    n: "04",
    title: "Speak the way you always do",
    body: "No push-to-talk, no turn-taking. Dubash listens to each of you and works out what to translate for whom.",
    shot: "/images/app/step-speak.webp",
    alt: "Video call between Aarav and Meenakshi",
  },
  {
    n: "05",
    title: "Hear them in your language",
    body: "A natural voice speaks their words in your language, with live captions on screen if you want them.",
    shot: "/images/app/step-hear.webp",
    alt: "Voice call with live captions translated into English",
  },
  {
    n: "06",
    title: "Keep what you agreed",
    body: "On the Android app, a call that ran longer than 15 seconds ends with a short summary in both languages, ready to share.",
    shot: "/images/app/step-summary.webp",
    alt: "End-of-call summary in English and Tamil",
  },
];

export const SHOWCASE = [
  { kind: "laptop", src: "/images/app/web-call.webp", title: "Browser call", body: "Edge-to-edge video, a glass control dock, captions beside the call." },
  { kind: "phone", src: "/images/app/home.webp", title: "Home", body: "Recent conversations and your language, one tap from a call." },
  { kind: "phone", src: "/images/app/contacts.webp", title: "Contacts", body: "See who’s on Dubash. Invite the rest on WhatsApp." },
  { kind: "phone", src: "/images/app/video.webp", title: "Video call", body: "Your face in a corner you choose; theirs fills the screen." },
  { kind: "phone", src: "/images/app/interpreter.webp", title: "Interpreter", body: "One phone on the table, one half for each of you." },
  { kind: "phone", src: "/images/app/summary.webp", title: "Summary", body: "What you agreed, in both languages." },
];

export const IMPACT = [
  { src: "/images/impact-student.webp", who: "Students", line: "Hostel wardens, landlords and clinics in a new city.", place: "Bengaluru" },
  { src: "/images/impact-landlord.webp", who: "Landlords", line: "Rent, repairs and deposits, settled without a go-between.", place: "Chennai" },
  { src: "/images/impact-migrant.webp", who: "Migrant workers", line: "Wages and joining dates, understood the first time.", place: "Pune" },
  { src: "/images/impact-trader.webp", who: "Traders", line: "Prices and quantities with buyers from other states.", place: "Ahmedabad" },
  { src: "/images/impact-supplier.webp", who: "Suppliers", line: "Orders and delivery dates, agreed and written down.", place: "Tiruppur" },
  { src: "/images/impact-clinic.webp", who: "Clinics", line: "Symptoms and medicines, explained in the patient’s language.", place: "Hyderabad" },
  { src: "/images/impact-family.webp", who: "Families", line: "Grandparents and grandchildren who grew up apart.", place: "Guwahati" },
];

export const TRUST = [
  {
    icon: "shield",
    title: "Calls aren’t recorded",
    body: "Dubash never records audio or video. The translator keeps the call’s captions in memory only while the call runs, to write the summary, and nothing is written to disk.",
  },
  {
    icon: "audio",
    title: "Your voice goes to the translation engine",
    body: "To translate, your speech is sent to the engine serving your language pair: Gemini Live, Bhashini or Sarvam. That’s the only place it goes.",
  },
  {
    icon: "users",
    title: "Contacts stay on your phone",
    body: "The app turns each number into a one-way code on your phone and only asks the server which codes are on Dubash. Your address book is never uploaded.",
  },
  {
    icon: "lock",
    title: "You decide what’s on",
    body: "In the browser, camera and microphone stay off until you turn them on. The app explains every permission before asking, and you can change them in Android settings.",
  },
  {
    icon: "user",
    title: "What the server keeps",
    body: "Your name, phone number, language and a push token so your phone can ring, plus a record of who called whom and when. No audio, no transcripts.",
  },
  {
    icon: "summary",
    title: "Summaries are machine-made",
    body: "The summary is written by an AI model from the captions when you hang up. Double-check amounts and dates before you rely on them.",
  },
] as const;
