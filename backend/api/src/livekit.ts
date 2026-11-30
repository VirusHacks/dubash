import {
  AccessToken,
  RoomAgentDispatch,
  RoomConfiguration,
  RoomServiceClient,
} from "livekit-server-sdk";

// Must match agent_name in backend/translator/src/agent.py (and the web token route).
export const TRANSLATOR_AGENT_NAME = "gemini-translator";
const TOKEN_TTL_SECONDS = 4 * 60 * 60;

export interface LiveKit {
  url: string;
  mintToken(room: string, identity: string, name: string, lang: string, extra?: Record<string, string>): Promise<string>;
  deleteRoom(room: string): Promise<void>;
}

/**
 * `url` is how this server reaches LiveKit (in Docker: ws://livekit:7880);
 * `publicUrl` is what phones and browsers connect to (defaults to `url`).
 */
export function createLiveKit(cfg: { url: string; publicUrl?: string; apiKey: string; apiSecret: string }): LiveKit {
  const httpUrl = cfg.url.replace(/^ws/, "http");
  const rooms = new RoomServiceClient(httpUrl, cfg.apiKey, cfg.apiSecret);
  return {
    url: cfg.publicUrl || cfg.url,
    async mintToken(room, identity, name, lang, extra) {
      const at = new AccessToken(cfg.apiKey, cfg.apiSecret, {
        identity,
        name,
        ttl: TOKEN_TTL_SECONDS,
        attributes: { lang, ...extra }, // the translator reads these before the app sets them
      });
      at.addGrant({
        roomJoin: true,
        room,
        canPublish: true,
        canPublishData: true,
        canSubscribe: true,
        canUpdateOwnMetadata: true,
      });
      at.roomConfig = new RoomConfiguration({
        agents: [new RoomAgentDispatch({ agentName: TRANSLATOR_AGENT_NAME, metadata: JSON.stringify({ sessionId: room }) })],
        emptyTimeout: 60,
        departureTimeout: 20,
        maxParticipants: 3, // two people + the translator
      });
      return at.toJwt();
    },
    async deleteRoom(room) {
      await rooms.deleteRoom(room);
    },
  };
}
