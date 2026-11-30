import { useRoomContext } from "@livekit/react-native";
import { useEffect, useState } from "react";

const TOPIC = "lk.translation"; // published by backend/translator (captions.py)
const KEEP = 3;

export interface Caption {
  id: string;
  speaker: string;
  text: string;
}

/**
 * Last few translated captions per target language (one line per utterance).
 * A call listens to one language; face-to-face listens to both sides.
 */
export function useCaptionsByLang(langs: string[]): Record<string, Caption[]> {
  const room = useRoomContext();
  const key = langs.join(",");
  const [lines, setLines] = useState<Record<string, Caption[]>>({});

  useEffect(() => {
    const wanted = new Set(key.split(","));
    const open = new Map<string, string>(); // `${lang}|${speaker}` -> caption id still accumulating
    room.registerTextStreamHandler(TOPIC, async (reader) => {
      const attrs = reader.info.attributes ?? {};
      const lang = attrs.target_lang ?? "";
      if (!wanted.has(lang)) return;
      const speaker = attrs.source_identity ?? "";
      const text = (await reader.readAll()).trim();
      const final = attrs.final === "true";
      const slot = `${lang}|${speaker}`;
      setLines((prev) => {
        const list = [...(prev[lang] ?? [])];
        const openId = open.get(slot);
        const idx = openId ? list.findIndex((l) => l.id === openId) : -1;
        if (text) {
          if (idx >= 0) list[idx] = { ...list[idx], text: `${list[idx].text} ${text}`.trim() };
          else {
            list.push({ id: reader.info.id, speaker, text });
            if (!final) open.set(slot, reader.info.id);
          }
        }
        if (final) open.delete(slot);
        return { ...prev, [lang]: list.slice(-KEEP) };
      });
    });
    return () => room.unregisterTextStreamHandler(TOPIC);
  }, [room, key]);

  return lines;
}

/** Captions for a single listening language (calls). */
export function useCaptions(myLang: string): Caption[] {
  return useCaptionsByLang([myLang])[myLang] ?? [];
}
