import { useRoomContext } from "@livekit/react-native";
import { useEffect, useState } from "react";

const TOPIC = "lk.translation"; // published by backend/translator (captions.py)
const KEEP = 3;

export interface Caption {
  id: string;
  speaker: string;
  text: string;
}

/** Last few translated captions for `myLang` (one line per utterance). */
export function useCaptions(myLang: string): Caption[] {
  const room = useRoomContext();
  const [lines, setLines] = useState<Caption[]>([]);

  useEffect(() => {
    const open = new Map<string, string>(); // speaker -> caption id still accumulating
    room.registerTextStreamHandler(TOPIC, async (reader) => {
      const attrs = reader.info.attributes ?? {};
      if (attrs.target_lang !== myLang) return;
      const speaker = attrs.source_identity ?? "";
      const text = (await reader.readAll()).trim();
      const final = attrs.final === "true";
      setLines((prev) => {
        const next = [...prev];
        const openId = open.get(speaker);
        const idx = openId ? next.findIndex((l) => l.id === openId) : -1;
        if (text) {
          if (idx >= 0) next[idx] = { ...next[idx], text: `${next[idx].text} ${text}`.trim() };
          else {
            const id = reader.info.id;
            next.push({ id, speaker, text });
            if (!final) open.set(speaker, id);
          }
        }
        if (final) open.delete(speaker);
        return next.slice(-KEEP);
      });
    });
    return () => room.unregisterTextStreamHandler(TOPIC);
  }, [room, myLang]);

  return lines;
}
