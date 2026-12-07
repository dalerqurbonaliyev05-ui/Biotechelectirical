// Edge Function'lar uchun yig'iladigan kirish nuqtasi (esbuild → shaxmat-server/.../_shared/shaxmat-core.js).
export { validateInitData, displayName } from "./telegram";
export type { TgUser, InitInfo } from "./telegram";
export {
  createRoom,
  joinRoom,
  makeMove,
  resignRoom,
  offerDraw,
  acceptDraw,
  declineDraw,
  settleClock,
  withRatings,
  roomView,
  colorOfUser,
  newRoomCode,
  normalizeCode,
  sanitizeOptions,
  newDraw,
} from "./room";
export type { Room, Player, Outcome, RoomError, Clock, DrawState } from "./room";
export { ratingEvents, sanitizeTime, RATING, DEFAULT_TIME } from "./rating";
export type { RatingEvent, RatingChange } from "./rating";
export { handleUpdate } from "./bot";
export type { BotEnv, BotIo, TgUpdate, TgCall, PlayerStats } from "./bot";
