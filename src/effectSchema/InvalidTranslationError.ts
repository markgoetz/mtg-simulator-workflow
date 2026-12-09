/** An effect translator's output did not match the effect schema (ADR 0001). `errors` each name the path at fault. */
export default class InvalidTranslationError extends Error {
  readonly errors: string[];

  constructor(errors: string[]) {
    super(errors.join("; "));
    this.name = "InvalidTranslationError";
    this.errors = errors;
  }
}
