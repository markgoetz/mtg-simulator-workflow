type JsonObject = Record<string, unknown>;

/** Quotes and lists allowed values for an error message. */
export const quoteAll = (values: readonly string[]) => values.map((v) => `"${v}"`).join(", ");

/** Collects the errors found while checking a translation against the effect schema, each naming its path. */
export default class SchemaErrors {
  readonly list: string[] = [];

  add(error: string): void {
    this.list.push(error);
  }

  /** Whether the value is an object; records an error if not. */
  object(value: unknown, path: string): value is JsonObject {
    if (typeof value === "object" && value !== null && !Array.isArray(value)) return true;
    this.add(`${path} must be an object`);
    return false;
  }

  /** Whether the value is an array; records an error if not. */
  array(value: unknown, path: string): value is unknown[] {
    if (Array.isArray(value)) return true;
    this.add(`${path} must be an array`);
    return false;
  }

  /** Records an error for each key the object should not have. `owner` names the object in the message. */
  knownKeys({ value, allowed, owner }: { value: JsonObject; allowed: readonly string[]; owner: string }): void {
    for (const key of Object.keys(value)) {
      if (!allowed.includes(key)) this.add(`${owner} has an unknown key: ${key}`);
    }
  }

  oneOf<T extends string>({ value, allowed, path }: { value: unknown; allowed: readonly T[]; path: string }): void {
    if (!allowed.includes(value as T)) this.add(`${path} must be one of ${quoteAll(allowed)}`);
  }

  boolean(value: unknown, path: string): void {
    if (typeof value !== "boolean") this.add(`${path} must be true or false`);
  }

  positiveInteger(value: unknown, path: string): void {
    if (!Number.isInteger(value) || (value as number) < 1) this.add(`${path} must be a positive integer`);
  }

  nonEmptyString(value: unknown, path: string): void {
    if (typeof value !== "string" || value.trim() === "") this.add(`${path} must be a non-empty string`);
  }
}
