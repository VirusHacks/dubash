/** Hand-off from the Face-to-face tab to the full-screen session (tokens stay out of URLs). */
export interface F2FSession {
  room: string;
  url: string;
  token: string;
  myLang: string;
  otherLang: string;
}

let current: F2FSession | null = null;

export function setF2FSession(s: F2FSession | null) {
  current = s;
}

export function getF2FSession(): F2FSession | null {
  return current;
}
