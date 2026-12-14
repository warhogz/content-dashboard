/** Screenshots with statistics that people attach to a reel, post or System Carousel. */

/** "card" = a row of cards (reel or post), "carousel" = a System Carousel. */
export type CardShotKind = "card" | "carousel";

export type CardShot = {
  /** File name, also used to delete it. */
  name: string;
  /** ISO time it was added. */
  added_at: string;
  url: string;
  small: string;
};

export const MAX_CARD_SHOTS = 12;
/** Vercel does not accept bigger requests (4.5 MB); the browser compresses pictures before sending. */
export const MAX_SHOT_BYTES = 4_200_000;
