/** Quotes and lists allowed values for an error message. */
export default function quoteAll(values: readonly string[]): string {
  return values.map((v) => `"${v}"`).join(", ");
}
