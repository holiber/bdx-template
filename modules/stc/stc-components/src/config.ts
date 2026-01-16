import Ajv from "ajv";
import type { STC } from "@bdx/stc-types";

export type ConfigPresetName = STC.Config.ConfigPresetName;
export type ResolvedConfig = STC.Config.ResolvedConfig;
export type TModuleConfig<TCfg = unknown> = STC.Config.TModuleConfig<TCfg>;
export type LimitsConfig = STC.Config.LimitsConfig;
export type Limit = STC.Config.Limit;
export type LogLevel = STC.Config.LogLevel;
export type ViolationAction = STC.Config.ViolationAction;

export type NormalizedLimit = {
  value: number;
  log: LogLevel;
  onViolation: ViolationAction;
};

export type ResolvedLimitsConfig = {
  app: {
    maxSubscriptions: NormalizedLimit;
    maxActiveModules: NormalizedLimit;
    maxRecursionDepth: NormalizedLimit;
  };
  timer: {
    maxIntervals: NormalizedLimit;
    maxTimeouts: NormalizedLimit;
  };
  channel: {
    maxRps: NormalizedLimit;
    maxMessageSize: number;
  };
  io: {
    maxOpenHandles: NormalizedLimit;
  };
  queue: {
    maxQueuedTasks: NormalizedLimit;
  };
};

const DEFAULT_LIMIT: NormalizedLimit = { value: 500, log: "warning", onViolation: "log" };
const DEV_LIMIT: NormalizedLimit = { value: 100, log: "error", onViolation: "log" };
const TEST_LIMIT: NormalizedLimit = { value: 100, log: "error", onViolation: "throw" };

export const presets: Record<ConfigPresetName, Partial<ResolvedConfig>> = {
  DEFAULT: {
    limits: {
      app: {
        maxSubscriptions: DEFAULT_LIMIT,
        maxActiveModules: DEFAULT_LIMIT,
        maxRecursionDepth: DEFAULT_LIMIT
      },
      collection: {
        maxItems: DEFAULT_LIMIT
      },
      timer: {
        maxIntervals: DEFAULT_LIMIT,
        maxTimeouts: DEFAULT_LIMIT
      },
      channel: {
        maxRps: DEFAULT_LIMIT,
        maxMessageSize: 2000
      },
      io: {
        maxOpenHandles: DEFAULT_LIMIT
      },
      queue: {
        maxQueuedTasks: DEFAULT_LIMIT
      }
    }
  },
  PROD: {
    // Intentionally identical to DEFAULT
    limits: {
      app: {
        maxSubscriptions: DEFAULT_LIMIT,
        maxActiveModules: DEFAULT_LIMIT,
        maxRecursionDepth: DEFAULT_LIMIT
      },
      collection: {
        maxItems: DEFAULT_LIMIT
      },
      timer: {
        maxIntervals: DEFAULT_LIMIT,
        maxTimeouts: DEFAULT_LIMIT
      },
      channel: {
        maxRps: DEFAULT_LIMIT,
        maxMessageSize: 2000
      },
      io: {
        maxOpenHandles: DEFAULT_LIMIT
      },
      queue: {
        maxQueuedTasks: DEFAULT_LIMIT
      }
    }
  },
  DEV: {
    limits: {
      app: {
        maxSubscriptions: DEV_LIMIT,
        maxActiveModules: DEV_LIMIT,
        maxRecursionDepth: DEV_LIMIT
      },
      collection: {
        maxItems: DEV_LIMIT
      },
      timer: {
        maxIntervals: DEV_LIMIT,
        maxTimeouts: DEV_LIMIT
      },
      channel: {
        maxRps: DEV_LIMIT,
        maxMessageSize: 2000
      },
      io: {
        maxOpenHandles: DEV_LIMIT
      },
      queue: {
        maxQueuedTasks: DEV_LIMIT
      }
    }
  },
  TESTING: {
    limits: {
      app: {
        maxSubscriptions: TEST_LIMIT,
        maxActiveModules: TEST_LIMIT,
        maxRecursionDepth: TEST_LIMIT
      },
      collection: {
        maxItems: TEST_LIMIT
      },
      timer: {
        maxIntervals: TEST_LIMIT,
        maxTimeouts: TEST_LIMIT
      },
      channel: {
        maxRps: TEST_LIMIT,
        maxMessageSize: 2000
      },
      io: {
        maxOpenHandles: TEST_LIMIT
      },
      queue: {
        maxQueuedTasks: TEST_LIMIT
      }
    }
  }
};

function isPlainObject(x: unknown): x is Record<string, unknown> {
  if (!x || typeof x !== "object") return false;
  const proto = Object.getPrototypeOf(x);
  return proto === Object.prototype || proto === null;
}

function deepMerge<T extends Record<string, any>>(base: T, patch: Partial<T> | undefined): T {
  if (!patch) return base;
  const out: any = { ...base };
  for (const k of Object.keys(patch)) {
    const pv = (patch as any)[k];
    const bv = (base as any)[k];
    if (isPlainObject(bv) && isPlainObject(pv)) out[k] = deepMerge(bv, pv);
    else if (pv !== undefined) out[k] = pv;
  }
  return out;
}

export function normalizeLimit(
  limit: Limit | undefined,
  defaults: NormalizedLimit
): NormalizedLimit {
  if (typeof limit === "number") return { ...defaults, value: limit };
  if (!limit) return { ...defaults };
  return {
    value: limit.value,
    log: limit.log ?? defaults.log,
    onViolation: limit.onViolation ?? defaults.onViolation
  };
}

export function resolveLimitsConfig(
  preset: ConfigPresetName,
  limits?: LimitsConfig,
  presetOverrides?: Partial<ResolvedConfig>["limits"]
): ResolvedLimitsConfig {
  const presetBase = (presets.DEFAULT.limits ?? {}) as any;
  const presetSelected = (presets[preset].limits ?? {}) as any;

  // Merge: DEFAULT preset -> selected preset -> presetOverrides -> explicit limits
  const merged = deepMerge(
    deepMerge(presetBase, presetSelected),
    deepMerge(presetOverrides ?? {}, limits ?? {})
  ) as any;

  const defaultLimit =
    preset === "DEV" ? DEV_LIMIT : preset === "TESTING" ? TEST_LIMIT : DEFAULT_LIMIT;

  return {
    app: {
      maxSubscriptions: normalizeLimit(merged.app?.maxSubscriptions, defaultLimit),
      maxActiveModules: normalizeLimit(merged.app?.maxActiveModules, defaultLimit),
      maxRecursionDepth: normalizeLimit(merged.app?.maxRecursionDepth, defaultLimit)
    },
    timer: {
      maxIntervals: normalizeLimit(merged.timer?.maxIntervals, defaultLimit),
      maxTimeouts: normalizeLimit(merged.timer?.maxTimeouts, defaultLimit)
    },
    channel: {
      maxRps: normalizeLimit(merged.channel?.maxRps, defaultLimit),
      maxMessageSize: merged.channel?.maxMessageSize ?? 2000
    },
    io: {
      maxOpenHandles: normalizeLimit(merged.io?.maxOpenHandles, defaultLimit)
    },
    queue: {
      maxQueuedTasks: normalizeLimit(merged.queue?.maxQueuedTasks, defaultLimit)
    }
  };
}

export function defaultResolvedConfig(preset: ConfigPresetName = "DEFAULT"): ResolvedConfig {
  return {
    deterministic: false,
    replay: { mode: "off" },
    limits: (presets[preset].limits ?? presets.DEFAULT.limits) as any
  };
}

const ajv = new Ajv({ allErrors: true, strict: false });

function validatePayload(schema: object, payload: unknown): void {
  const validate = ajv.compile(schema as any);
  const ok = validate(payload);
  if (!ok) {
    const details = validate.errors ?? [];
    const msg = details
      .map((e) => `${e.instancePath || "<root>"} ${e.message ?? "invalid"}`.trim())
      .join("; ");
    throw new Error(`Config payload validation failed: ${msg}`);
  }
}

export function resolveModuleConfig<TCfg extends Record<string, unknown> = Record<string, unknown>>(
  input?: Partial<TModuleConfig<TCfg>> | (TCfg & Record<string, unknown>),
  options?: { preset?: ConfigPresetName }
): TModuleConfig<TCfg> {
  const selectedPreset = (options?.preset ?? "DEFAULT") as ConfigPresetName;

  // Wrapper-style config
  if (input && typeof (input as any).schema === "object" && "resolved" in (input as any)) {
    const wrapper = input as Partial<TModuleConfig<TCfg>>;
    const preset = (wrapper.preset ?? selectedPreset) as ConfigPresetName;

    const base = defaultResolvedConfig(preset);
    const presetOverride = wrapper.presets?.[preset];
    const resolvedBase = deepMerge(base as any, presetOverride as any) as ResolvedConfig;

    const resolved = deepMerge(resolvedBase as any, (wrapper.resolved ?? {}) as any) as ResolvedConfig & TCfg;

    // Determinism rules
    if (resolved.replay?.mode && resolved.replay.mode !== "off" && resolved.deterministic !== true) {
      throw new Error(`Config invalid: replay.mode=${resolved.replay.mode} requires deterministic=true`);
    }

    // Validate payload (TCfg) against schema. Payload = resolved without known ResolvedConfig keys.
    // We intentionally keep this heuristic lightweight; payloads should avoid colliding keys.
    const payload: Record<string, unknown> = { ...(resolved as any) };
    for (const k of ["args", "publicEnv", "secretEnv", "deterministic", "replay", "execution", "limits"]) {
      delete (payload as any)[k];
    }
    validatePayload((wrapper.schema ?? {}) as object, payload);

    return {
      schema: (wrapper.schema ?? {}) as object,
      preset,
      presets: wrapper.presets,
      resolved
    };
  }

  // Payload-only config (no schema, no validation)
  const payload = (input ?? {}) as TCfg & Record<string, unknown>;
  const base = defaultResolvedConfig(selectedPreset);
  const resolved = deepMerge(base as any, payload as any) as ResolvedConfig & TCfg;

  if (resolved.replay?.mode && resolved.replay.mode !== "off" && resolved.deterministic !== true) {
    throw new Error(`Config invalid: replay.mode=${resolved.replay.mode} requires deterministic=true`);
  }

  return {
    schema: {},
    preset: selectedPreset,
    presets: undefined,
    resolved
  };
}

