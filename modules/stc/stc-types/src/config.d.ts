/* eslint-disable @typescript-eslint/no-unused-vars */

/**
 * STCjs — Application / Module Configuration Model (Tier 1)
 *
 * Implementation detail of STCjs (not STC Workflow).
 */

export declare namespace STC {
  export namespace Config {
    export type ConfigPresetName = "DEV" | "DEFAULT" | "TESTING" | "PROD";

    export type LogLevel = "none" | "info" | "warning" | "error";
    export type ViolationAction = "ignore" | "log" | "throw" | "terminate";

    export type Limit =
      | number
      | {
          value: number;
          log?: LogLevel;
          onViolation?: ViolationAction;
        };

    export interface ReplayConfig {
      mode: "off" | "record" | "replay";
      path?: string;
      strict?: boolean;
    }

    export type ExecutionRuntime =
      | "nodejs"
      | "web"
      | "worker"
      | "serverless"
      | "deno"
      | (string & {});

    export type Isolation = "none" | "process" | "container" | "function";

    export interface ExecutionContext {
      runtime: ExecutionRuntime;
      isolation: Isolation;
      meta?: Record<string, unknown>;
    }

    export interface LimitsConfig {
      app?: {
        maxSubscriptions?: Limit;
        maxActiveModules?: Limit;
        maxRecursionDepth?: Limit;
      };

      collection?: {
        /** Default DEV-mode recommendation: 100 */
        maxItems?: Limit;
      };

      timer?: {
        maxIntervals?: Limit;
        maxTimeouts?: Limit;
      };

      channel?: {
        maxRps?: Limit;
        /** measured in characters */
        maxMessageSize?: number;
      };

      io?: {
        maxOpenHandles?: Limit;
      };

      queue?: {
        maxQueuedTasks?: Limit;
      };
    }

    export interface ResolvedConfig {
      args?: Record<string, unknown>;

      /** Non-secret environment variables */
      publicEnv?: Record<string, string>;

      /** Secret values (must never be serialized or logged) */
      secretEnv?: Record<string, string>;

      /** Deterministic execution flag */
      deterministic?: boolean;

      /** Record / replay configuration */
      replay?: ReplayConfig;

      /** Runtime execution context */
      execution?: ExecutionContext;

      /** Safety limits */
      limits?: LimitsConfig;
    }

    /**
     * Configuration wrapper passed into an application or module.
     *
     * Note: `schema` describes the payload config (TCfg), not this wrapper.
     */
    export interface TModuleConfig<TCfg = unknown> {
      /** JSON Schema describing the payload config (TCfg) */
      schema: object;

      /** Selected preset name */
      preset?: ConfigPresetName;

      /** Optional preset registry with overrides */
      presets?: Partial<Record<ConfigPresetName, Partial<ResolvedConfig>>>;

      /** Fully resolved configuration used at runtime (includes payload fields) */
      resolved: ResolvedConfig & TCfg;
    }
  }
}

