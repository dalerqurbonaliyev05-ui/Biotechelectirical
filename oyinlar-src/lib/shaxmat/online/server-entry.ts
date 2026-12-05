// Edge Function'lar uchun yig'iladigan kirish nuqtasi (esbuild → shaxmat-server/.../_shared/shaxmat-core.js).
export { validateInitData, displayName } from "./telegram";
export type { TgUser, InitInfo } from "./telegram";
export {
  createRoom,
  joinRoom,
  makeMove,
  resignRoom,
  roomView,
  colorOfUser,
  newRoomCode,
  normalizeCode,
  sanitizeOptions,
} from "./room";
export type { Room, Player, Outcome, RoomError } from "./room";
export { handleUpdate } from "./bot";
export type { BotEnv, BotIo, TgUpdate, TgCall } from "./bot";
