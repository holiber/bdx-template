import { describe, expect, it } from "vitest";

import { resolveModuleConfig } from "../../../modules/stc/stc-components/src/config";

describe("STCjs config resolver", () => {
  it("resolves with defaults when no config is provided", () => {
    const cfg = resolveModuleConfig();
    expect(cfg.preset).toBe("DEFAULT");
    expect(cfg.resolved.replay?.mode).toBe("off");
    expect(cfg.resolved.deterministic).toBe(false);
    expect(cfg.resolved.limits).toBeDefined();
  });

  it("throws if replay mode is enabled without deterministic=true", () => {
    expect(() =>
      resolveModuleConfig({
        schema: {},
        resolved: {
          replay: { mode: "record" },
          deterministic: false
        }
      })
    ).toThrow(/requires deterministic=true/);
  });

  it("validates payload against JSON Schema when wrapper config is provided", () => {
    // Payload is the extra fields on resolved that are not part of ResolvedConfig keys.
    const schema = {
      type: "object",
      additionalProperties: false,
      required: ["foo"],
      properties: {
        foo: { type: "string" }
      }
    };

    expect(() =>
      resolveModuleConfig({
        schema,
        resolved: {
          foo: 123 as any
        }
      })
    ).toThrow(/validation failed/i);

    const ok = resolveModuleConfig({
      schema,
      resolved: {
        foo: "bar"
      }
    });

    expect((ok.resolved as any).foo).toBe("bar");
  });
});

