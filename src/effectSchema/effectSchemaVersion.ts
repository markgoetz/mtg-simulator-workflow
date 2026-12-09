/**
 * The version of the effect schema. Bump it whenever the schema changes in a way that makes an earlier translation
 * wrong or incomplete: cached translations made under another version are translated again (ADR 0001).
 * `effectSchemaVersion.test.ts` fails when the schema changes, as a reminder.
 */
const effectSchemaVersion = 1;

export default effectSchemaVersion;
