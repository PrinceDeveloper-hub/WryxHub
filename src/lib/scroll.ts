export const ROOM_IMAGE = "/images/room.jpg";

export const STATEMENT_START = 0.56;
export const STATEMENT_SPAN = 2.03;

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/** Letter-reveal progress for the pinned statement, from scroll / viewport height. */
export function statementProgress(q: number) {
  return clamp((q - STATEMENT_START) / STATEMENT_SPAN);
}

/** Rise progress for the pinned statement. */
export function statementRise(q: number) {
  return clamp((q - 0.69) / 0.74);
}
