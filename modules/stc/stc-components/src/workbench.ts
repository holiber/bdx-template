import { z } from "zod";
import { defaultResolvedConfig, resolveModuleConfig, type TModuleConfig, type ResolvedConfig } from "./config.js";
import { applyCoreModules } from "./core-modules/index.js";
import type { STC } from "@bdx/stc-types";


export type AnyZod = z.ZodTypeAny;

export type ApiSchemaNode =
  | {
      kind: "query" | "mutation";
      input: AnyZod;
      output?: AnyZod; // optional like tRPC
      meta?: Record<string, unknown>;
    }
  | {
      kind: "stream";
      input: AnyZod;
      chunk: AnyZod;
      meta?: Record<string, unknown>;
    }
  | { [key: string]: ApiSchemaNode };

/* =========================
 * Schema registry (push-based)
 * ========================= */

type SchemaRegistry = {
  set(path: string[], node: ApiSchemaNode): void;
  delPrefix(path: string[]): void;
  snapshot(): ApiSchemaNode;
};

function createSchemaRegistry(): SchemaRegistry {
  const root: Record<string, ApiSchemaNode> = {};

  const set = (path: string[], node: ApiSchemaNode) => {
    if (path.length === 0) throw new Error("schema.set: empty path");
    let cur: any = root;
    for (let i = 0; i < path.length - 1; i++) {
      const k = path[i];
      const next = cur[k];
      if (!next || typeof next !== "object" || "kind" in next) cur[k] = {};
      cur = cur[k];
    }
    cur[path[path.length - 1]] = node;
  };

  const delPrefix = (path: string[]) => {
    if (path.length === 0) {
      for (const k of Object.keys(root)) delete root[k];
      return;
    }
    let cur: any = root;
    for (let i = 0; i < path.length - 1; i++) {
      cur = cur?.[path[i]];
      if (!cur || typeof cur !== "object" || "kind" in cur) return;
    }
    delete cur[path[path.length - 1]];
  };

  const snapshot = (): ApiSchemaNode => root as ApiSchemaNode;

  return { set, delPrefix, snapshot };
}

/* =========================
 * Context + events
 * ========================= */

export type ModuleCtx = {
  readonly root: RootCtx;

  /** Fully resolved STCjs config for this module scope. */
  config: ResolvedConfig;

  projectManager?: STC.ProjectManager.ProjectManager;
  taskManager?: STC.TaskManager.TaskManager;
  apiHost?: STC.ApiHost.ApiHost;

  events: {
    sub(event: string, cb: (payload: unknown) => void): () => void;
    pub(event: string, payload?: unknown): void;
  };

  onDispose(fn: () => void): void;
  scope(): ModuleCtx;
};

export type RootCtx = {
  schema: SchemaRegistry;
  config: ResolvedConfig;
  coreModulesInstalled?: boolean;
  projectManager?: STC.ProjectManager.ProjectManager;
  taskManager?: STC.TaskManager.TaskManager;
  appCore?: STC.AppCore.AppCore;
  apiHost?: STC.ApiHost.ApiHost;

  _events: {
    sub(event: string, cb: (payload: unknown) => void): () => void;
    pub(event: string, payload?: unknown): void;
  };

  _disposeStack: Array<() => void>;
  disposeAll(): void;
};

function createRootCtx(): RootCtx {
  const listeners = new Map<string, Set<(p: unknown) => void>>();
  const schema = createSchemaRegistry();
  const disposeStack: Array<() => void> = [];

  const _events: RootCtx["_events"] = {
    sub(event, cb) {
      const set = listeners.get(event) ?? new Set();
      set.add(cb);
      listeners.set(event, set);
      return () => set.delete(cb);
    },
    pub(event, payload) {
      const set = listeners.get(event);
      if (!set) return;
      for (const cb of set) cb(payload);
    },
  };

  return {
    schema,
    config: defaultResolvedConfig("DEFAULT"),
    _events,
    _disposeStack: disposeStack,
    disposeAll() {
      for (let i = disposeStack.length - 1; i >= 0; i--) {
        try {
          disposeStack[i]();
        } catch {}
      }
      disposeStack.length = 0;
      schema.delPrefix([]);
    },
  };
}

function createScope(root: RootCtx): ModuleCtx {
  const localDisposables: Array<() => void> = [];

  const ctx: ModuleCtx = {
    root,
    config: root.config,
    projectManager: root.projectManager,
    taskManager: root.taskManager,
    apiHost: root.apiHost,

    events: {
      sub(event, cb) {
        const unsub = root._events.sub(event, cb);
        localDisposables.push(unsub); // auto-unsub for this scope
        return unsub;
      },
      pub: root._events.pub,
    },

    onDispose(fn) {
      localDisposables.push(fn);
    },

    scope() {
      return createScope(root);
    },
  };

  root._disposeStack.push(() => {
    for (let i = localDisposables.length - 1; i >= 0; i--) {
      try {
        localDisposables[i]();
      } catch {}
    }
    localDisposables.length = 0;
  });

  return ctx;
}

/* =========================
 * Procedure ops (tRPC-like)
 * ========================= */

export type QueryOp<I, O> = ((
  input: I,
  ctx: ModuleCtx
) => Promise<O> | O) & {
  kind: "query";
  input: z.ZodType<I>;
  output?: z.ZodType<O>;
  meta?: Record<string, unknown>;
};

export type MutationOp<I, O> = ((
  input: I,
  ctx: ModuleCtx
) => Promise<O> | O) & {
  kind: "mutation";
  input: z.ZodType<I>;
  output?: z.ZodType<O>;
  meta?: Record<string, unknown>;
};

export type StreamOp<I, C> = ((
  input: I,
  ctx: ModuleCtx
) => AsyncIterable<C>) & {
  kind: "stream";
  input: z.ZodType<I>;
  chunk: z.ZodType<C>;
  meta?: Record<string, unknown>;
};

type AnyOp = QueryOp<any, any> | MutationOp<any, any> | StreamOp<any, any>;

function isOp(x: any): x is AnyOp {
  if (typeof x !== "function") return false;
  if (!x?.kind || !x?.input) return false;

  // Stream ops must have a chunk schema.
  if (x.kind === "stream") return !!x.chunk;

  // Query/Mutation ops may omit output schema (tRPC-like).
  return x.kind === "query" || x.kind === "mutation";
}

const voidInputSchema = z.undefined();

type ProcState = {
  meta?: Record<string, unknown>;
  input?: AnyZod;
  output?: AnyZod;
  chunk?: AnyZod;
};

function makeOp<T extends AnyOp>(fn: any, props: Omit<T, keyof Function>): T {
  return Object.assign(fn, props) as T;
}

export const procedure = (() => {
  const start = (st: ProcState = {}) => ({
    meta(meta: Record<string, unknown>) {
      return start({ ...st, meta: { ...(st.meta ?? {}), ...meta } });
    },

    input<I>(input: z.ZodType<I>) {
      return start({ ...st, input });
    },

    output<O>(output: z.ZodType<O>) {
      return start({ ...st, output });
    },

    chunk<C>(chunk: z.ZodType<C>) {
      return start({ ...st, chunk });
    },

    query<I = undefined, O = unknown>(
      resolver: (args: { input: I; ctx: ModuleCtx }) => Promise<O> | O
    ): QueryOp<I, O> {
      const inSchema = (st.input ?? voidInputSchema) as z.ZodType<I>;
      const outSchema = st.output as z.ZodType<O> | undefined;

      const fn = async (raw: I, ctx: ModuleCtx) => resolver({ input: raw, ctx });

      return makeOp<QueryOp<I, O>>(fn, {
        kind: "query",
        input: inSchema,
        output: outSchema,
        meta: st.meta,
      });
    },

    mutate<I = undefined, O = unknown>(
      resolver: (args: { input: I; ctx: ModuleCtx }) => Promise<O> | O
    ): MutationOp<I, O> {
      const inSchema = (st.input ?? voidInputSchema) as z.ZodType<I>;
      const outSchema = st.output as z.ZodType<O> | undefined;

      const fn = async (raw: I, ctx: ModuleCtx) => resolver({ input: raw, ctx });

      return makeOp<MutationOp<I, O>>(fn, {
        kind: "mutation",
        input: inSchema,
        output: outSchema,
        meta: st.meta,
      });
    },

    stream<I = undefined, C = unknown>(
      resolver: (args: { input: I; ctx: ModuleCtx }) => AsyncIterable<C>
    ): StreamOp<I, C> {
      const inSchema = (st.input ?? voidInputSchema) as z.ZodType<I>;
      const chunkSchema = (st.chunk ?? z.unknown()) as z.ZodType<C>;

      const fn = (raw: I, ctx: ModuleCtx) => resolver({ input: raw, ctx });

      return makeOp<StreamOp<I, C>>(fn, {
        kind: "stream",
        input: inSchema,
        chunk: chunkSchema,
        meta: st.meta,
      });
    },
  });

  return start();
})();

/* =========================
 * Module: def / activation
 * ========================= */

const WB_REF = Symbol("wb.moduleRef");

export interface ApiDef {
  [key: string]: AnyOp | ApiDef | ModuleRef<any>;
}
export type ModuleFactory<D extends ApiDef> = (ctx: ModuleCtx) => { api: D };

type ApiFromDef<D> =
  D extends QueryOp<infer I, infer O>
    ? (input: I) => Promise<O>
    : D extends MutationOp<infer I, infer O>
      ? (input: I) => Promise<O>
      : D extends StreamOp<infer I, infer C>
        ? (input: I) => AsyncIterable<C>
        : D extends ModuleRef<infer TApi>
          ? TApi
          : D extends Record<string, any>
            ? { [K in keyof D]: ApiFromDef<D[K]> }
            : never;

export type BuiltModule<TApi> = TApi & {
  getApiSchema(): ApiSchemaNode;
  getConfig(): ResolvedConfig;
  getProjectManager(): STC.ProjectManager.ProjectManager | undefined;
  getTaskManager(): STC.TaskManager.TaskManager | undefined;
  getApiHost(): STC.ApiHost.ApiHost | undefined;
  dispose(): void;
};

export type ModuleRef<TApi> = {
  [WB_REF]: true;
  activate(
    ctx?: ModuleCtx,
    path?: string[],
    config?: Partial<TModuleConfig<Record<string, unknown>>> | Record<string, unknown>
  ): BuiltModule<TApi>;
};

function isModuleRef(x: any): x is ModuleRef<any> {
  return !!x?.[WB_REF];
}

function mount(node: any, ctx: ModuleCtx, path: string[]): any {
  if (isOp(node)) {
    if (node.kind === "stream") {
      ctx.root.schema.set(path, {
        kind: "stream",
        input: node.input as AnyZod,
        chunk: (node as any).chunk as AnyZod,
        meta: node.meta,
      });

      return (raw: unknown) => {
        const parsedIn = node.input.parse(raw);
        const iter = (node as any)(parsedIn, ctx) as AsyncIterable<unknown>;

        return (async function* () {
          for await (const c of iter) yield (node as any).chunk.parse(c);
        })();
      };
    }

    ctx.root.schema.set(path, {
      kind: node.kind,
      input: node.input as AnyZod,
      output: (node as any).output as AnyZod | undefined,
      meta: node.meta,
    });

    return async (raw: unknown) => {
      const parsedIn = node.input.parse(raw);
      const out = await (node as any)(parsedIn, ctx);
      return (node as any).output ? (node as any).output.parse(out) : out;
    };
  }

  if (isModuleRef(node)) {
    return node.activate(ctx, path);
  }

  // Only treat plain objects as nested routers.
  // This prevents accidental deep recursion into non-router objects (e.g. class instances).
  const isPlainObject =
    node !== null &&
    typeof node === "object" &&
    (Object.getPrototypeOf(node) === Object.prototype || Object.getPrototypeOf(node) === null);

  if (!isPlainObject) {
    throw new Error(
      `Invalid ApiDef node at "${path.join(".") || "<root>"}": expected operation, module ref, or plain object router`
    );
  }

  const out: any = {};
  for (const k of Object.keys(node)) out[k] = mount(node[k], ctx, [...path, k]);
  return out;
}

export function module<D extends ApiDef>(def: D): ModuleRef<ApiFromDef<D>>;
export function module<D extends ApiDef>(factory: ModuleFactory<D>): ModuleRef<ApiFromDef<D>>;
export function module(arg: any): ModuleRef<any> {
  const cache = new WeakMap<RootCtx, Map<string, BuiltModule<any>>>();

  const getDef = (ctx: ModuleCtx): ApiDef => (typeof arg === "function" ? arg(ctx).api : arg);

  const ref: ModuleRef<any> = {
    [WB_REF]: true,

    activate(
      ctx?: ModuleCtx,
      path: string[] = [],
      config?: Partial<TModuleConfig<Record<string, unknown>>> | Record<string, unknown>
    ) {
      const root = ctx?.root ?? createRootCtx();
      if (!ctx) {
        // Only the root activation can provide config; nested activations reuse the same root config.
        // Config is optional; when absent we keep default behavior.
        if (config !== undefined) {
          const resolved = resolveModuleConfig(config as any).resolved;
          root.config = resolved;
        }
        applyCoreModules(root as any);
        // Let app-core read schema even before API is mounted (snapshot will become useful after mount).
        (root as any).schema = root.schema;
      }
      const host = ctx ?? createScope(root);

      const pathKey = path.join(".");
      let byPath = cache.get(root);
      if (!byPath) {
        byPath = new Map();
        cache.set(root, byPath);
      }
      const cached = byPath.get(pathKey);
      if (cached) return cached;

      const scope = host.scope();

      if (path.length > 0) {
        scope.onDispose(() => root.schema.delPrefix(path));
      }

      const def = getDef(scope);
      const apiObj: any = mount(def, scope, path);

      // Bind API to app-core (if present).
      (root.appCore as any)?.__bindApi?.(apiObj);

      Object.defineProperty(apiObj, "getApiSchema", {
        value: () => root.schema.snapshot(),
        enumerable: false,
      });

      Object.defineProperty(apiObj, "getConfig", {
        value: () => root.config,
        enumerable: false,
      });

      Object.defineProperty(apiObj, "getProjectManager", {
        value: () => root.projectManager,
        enumerable: false,
      });

      Object.defineProperty(apiObj, "getTaskManager", {
        value: () => root.taskManager,
        enumerable: false,
      });

      Object.defineProperty(apiObj, "getApiHost", {
        value: () => root.apiHost,
        enumerable: false,
      });

      Object.defineProperty(apiObj, "dispose", {
        value: () => root.disposeAll(),
        enumerable: false,
      });

      // Expose AppCore public methods on the activated app object.
      if (root.appCore) {
        Object.defineProperty(apiObj, "getProtocolInfo", {
          value: () => root.appCore!.getProtocolInfo(),
          enumerable: false,
        });
        Object.defineProperty(apiObj, "runAPICommand", {
          value: (cmd: string, ...params: unknown[]) => root.appCore!.runAPICommand(cmd, ...params),
          enumerable: false,
        });
        Object.defineProperty(apiObj, "terminate", {
          value: (timeoutMs?: number) => root.appCore!.terminate(timeoutMs),
          enumerable: false,
        });
      }

      byPath.set(pathKey, apiObj);
      return apiObj;
    },
  };

  return ref;
}
