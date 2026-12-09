import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import effectSchemaVersion from "./effectSchemaVersion.js";
import translationSchema from "./translationSchema.js";

/** The version and the hash of the schema it was last bumped for. Update both together. */
const VERSION = 1;
const SCHEMA_HASH = "50e090748609eafa477412f11357b53c8948f53bb9bfe6f959420a95dcabbfda";

describe("effectSchemaVersion", () => {
  it("is bumped together with every change to the effect schema", () => {
    const hash = createHash("sha256")
      .update(JSON.stringify(z.toJSONSchema(translationSchema)))
      .digest("hex");

    // If this fails, the effect schema changed: bump effectSchemaVersion, then set VERSION and SCHEMA_HASH above.
    expect({ version: effectSchemaVersion, hash }).toEqual({ version: VERSION, hash: SCHEMA_HASH });
  });
});
