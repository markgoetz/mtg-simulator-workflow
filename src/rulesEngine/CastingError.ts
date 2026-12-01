/** Why a card cannot be cast now. The Game logs it as an illegal action rather than failing. */
export default class CastingError extends Error {
  override name = "CastingError";
}
