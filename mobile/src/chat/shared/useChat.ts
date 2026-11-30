/**
 * React binding for ChatClient. Shared verbatim by web and Android (see client.ts).
 * Lives at call level so chat state survives opening and closing the chat view.
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import { ChatClient, type ChatOptions, type ChatState, type RoomLike } from "./client";

const EMPTY: ChatState = { me: "", messages: [], unread: 0, typing: {}, status: "waiting", lastSeq: 0 };
const noop = () => () => {};

export function useChat(room: RoomLike | undefined, options: ChatOptions): { chat: ChatClient | null; state: ChatState } {
  const [chat, setChat] = useState<ChatClient | null>(null);
  const { isAgent } = options;

  useEffect(() => {
    if (!room) return;
    const client = new ChatClient(room, { isAgent });
    // Publish after mount; the client is created in an effect so StrictMode's
    // double mount can't leave a second text-stream handler registered.
    const id = setTimeout(() => setChat(client), 0);
    return () => {
      clearTimeout(id);
      client.destroy();
      setChat(null);
    };
  }, [room, isAgent]);

  const state = useSyncExternalStore(chat?.subscribe ?? noop, chat?.getSnapshot ?? (() => EMPTY), () => EMPTY);
  return { chat, state };
}
