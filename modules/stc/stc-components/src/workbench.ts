import { z } from "zod";
import { defaultResolvedConfig, resolveModuleConfig, type TModuleConfig, type ResolvedConfig } from "./config.js";
import { coreModules } from "./core-modules/index.js";
import { WB_REF } from "./module-ref.js";
import type { STC } from "@bdx/stc-types";
import { InMemoryChannel, type ChannelCreateOptions, type ChannelMeta } from "./channel.js";
import {
  InMemoryCollection,
  InMemoryTreeCollection,
  type CollectionKey,
  type CollectionMeta,
  type CollectionOptions,
  type CollectionRecord,
  type TreeCollectionOptions
} from "./collection.js";
import type { CoreUtilsBase, IoEvent, IoFetchInit, IoFetchRequest, IoFetchResponse, IoFetchResult } from "./utils.js";
import {
  createSchemaRegistry as createTypedSchemaRegistry,
  type SchemaRegistry as TypedSchemaRegistry,
  type SchemaRegistryItemInput,
} from "./schema-registry.js";
import { createStatefulRegistry, type StatefulRegistry } from "./stateful-registry.js";

export type CoreUtils = CoreUtilsBase & {
  fetch(input: string, init?: { method?: string; headers?: Record<string, string>; body?: string | Uint8Array }): Promise<IoFetchResult>;
  setTimeout(handler: (...args: any[]) => void, timeout?: number, ...args: any[]): any;
  clearTimeout(id: any): void;
  setInterval(handler: (...args: any[]) => void, timeout?: number, ...args: any[]): any;
  clearInterval(id: any): void;
};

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
 * Procedure schema registry (push-based)
 * ========================= */

type ProcSchemaRegistry = {
  set(path: string[], node: ApiSchemaNode): void;
  delPrefix(path: string[]): void;
  snapshot(): ApiSchemaNode;
};

export type CreateApi = {
  /**
   * Recommended way to create collections.
   *
   * - Applies project defaults from ctx.config (e.g. collection limits).
   * - `new InMemoryCollection(...)` is allowed but not recommended in prod,
   *   because it won't automatically apply project default limits.
   */
  collection<
    T extends CollectionRecord<M>,
    K extends CollectionKey = CollectionKey,
    M extends CollectionMeta = CollectionMeta
  >(
    options?: CollectionOptions<K, M>,
    overrides?: { limits?: { maxItems?: STC.Config.Limit } }
  ): STC.Collection.Collection<T, K, M>;

  treeCollection<
    T extends CollectionRecord<M>,
    K extends CollectionKey = CollectionKey,
    M extends CollectionMeta = CollectionMeta
  >(
    options: TreeCollectionOptions<K, M>,
    overrides?: { limits?: { maxItems?: STC.Config.Limit } }
  ): STC.Collection.TreeCollection<T, K, M>;

  channel<T = unknown, M extends ChannelMeta = ChannelMeta>(
    options?: ChannelCreateOptions<T, M>
  ): STC.Channel.Channel<T, M>;
};

function makeCreateApi(args: {
  getConfig: () => ResolvedConfig;
  id: (prefix?: string) => string;
  statefulRegistry?: StatefulRegistry;
}): CreateApi {
  return {
    collection(options, overrides) {
      const cfg = args.getConfig();
      const maxItems = overrides?.limits?.maxItems ?? (cfg.limits as any)?.collection?.maxItems;
      const name = options?.name ?? args.id("collection");
      const inst = new InMemoryCollection({
        ...(options as any),
        name,
        limits: { maxItems }
      }) as any;
      args.statefulRegistry?.set({ id: name, kind: "collection", instance: inst });
      return inst;
    },

    treeCollection(options, overrides) {
      const cfg = args.getConfig();
      const maxItems = overrides?.limits?.maxItems ?? (cfg.limits as any)?.collection?.maxItems;
      const name = options?.name ?? args.id("treeCollection");
      const inst = new InMemoryTreeCollection({
        ...(options as any),
        name,
        limits: { maxItems }
      }) as any;
      args.statefulRegistry?.set({ id: name, kind: "collection", instance: inst, meta: { tree: true } });
      return inst;
    },

    channel(options) {
      const inst = new InMemoryChannel(options as any) as any;
      args.statefulRegistry?.set({ id: inst.id, kind: "channel", instance: inst });
      return inst;
    }
  };
}

function createProcSchemaRegistry(): ProcSchemaRegistry {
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

function registerCoreSchemas(registry: TypedSchemaRegistry): void {
  const items = [
    {
      name: "Event",
      kind: "app.activated.done",
      schema: z.unknown(),
      visibility: "internal",
    },
    {
      name: "StatefulCollection",
      schema: z
        .object({
          name: z.string().optional(),
          keyField: z.string().optional(),
          meta: z.record(z.unknown()).optional(),
        })
        .passthrough(),
      visibility: "visible",
    },
    {
      name: "Channel",
      schema: z
        .object({
          id: z.string().optional(),
          caps: z
            .object({
              canRead: z.boolean().optional(),
              canWrite: z.boolean().optional(),
            })
            .optional(),
          meta: z.record(z.unknown()).optional(),
        })
        .passthrough(),
      visibility: "visible",
    },
  ] satisfies readonly SchemaRegistryItemInput[];

  registry.register(items);
}

/* =========================
 * Context + events
 * ========================= */

export type ModuleCtx = {
  readonly root: RootCtx;

  /** Fully resolved STCjs config for this module scope. */
  config: ResolvedConfig;

  /** Activated modules internal methods registry (debug/extension API). */
  modules: Record<string, any>;

  /** Core modules and utilities (stable entrypoint). */
  core: {
    projectManager?: STC.ProjectManager.ProjectManager;
    taskManager?: STC.TaskManager.TaskManager;
    userManager?: STC.UserManager.UserManager;
    apiHost?: STC.ApiHost.ApiHost;
    appCore?: STC.AppCore.AppCore;
    io: STC.Channel.Channel<IoEvent>;
    utils: CoreUtils;
  };

  /** Shortcut to core utils (ctx.core.utils). */
  utils: CoreUtils;

  /** Recommended constructors that apply project defaults (limits/config). */
  create: CreateApi;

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
  /** Procedure schema tree (from `procedure.*`). */
  schema: ProcSchemaRegistry;
  /** Typed schema registry (events/types/etc) with visibility. */
  schemaRegistry: TypedSchemaRegistry;
  /** Instances of stateful runtime objects (collections/channels/etc). */
  statefulRegistry: StatefulRegistry;
  config: ResolvedConfig;
  coreModulesInstalled?: boolean;
  utils: CoreUtilsBase;
  io: STC.Channel.Channel<IoEvent>;
  /** Recommended constructors that apply project defaults (limits/config). */
  create: CreateApi;
  core: {
    projectManager?: STC.ProjectManager.ProjectManager;
    taskManager?: STC.TaskManager.TaskManager;
    userManager?: STC.UserManager.UserManager;
    appCore?: STC.AppCore.AppCore;
    apiHost?: STC.ApiHost.ApiHost;
  };
  modules: Record<string, any>;

  _events: {
    sub(event: string, cb: (payload: unknown) => void): () => void;
    pub(event: string, payload?: unknown): void;
  };

  _disposeStack: Array<() => void>;
  disposeAll(): void;
};

function applyCoreModules(root: RootCtx): void {
  if (root.coreModulesInstalled) return;
  for (const m of coreModules) m.setupAsRootModule?.(root);
  root.coreModulesInstalled = true;
}

function bytesToBase64(bytes: Uint8Array): string {
  const B: any = (globalThis as any).Buffer;
  if (B && typeof B.from === "function") return B.from(bytes).toString("base64");
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]!);
  // eslint-disable-next-line no-undef
  return btoa(s);
}

function base64ToBytes(base64: string): Uint8Array {
  const B: any = (globalThis as any).Buffer;
  if (B && typeof B.from === "function") return new Uint8Array(B.from(base64, "base64"));
  // eslint-disable-next-line no-undef
  const s = atob(base64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

function decodeIoBody(body?: IoFetchInit["body"]): string | Uint8Array | undefined {
  if (!body) return undefined;
  if (body.kind === "text") return body.text;
  return base64ToBytes(body.base64);
}

function encodeIoBodyFromText(text: string): IoFetchResponse["body"] {
  return { kind: "text", text };
}

function encodeIoBodyFromBytes(bytes: Uint8Array): IoFetchResponse["body"] {
  return { kind: "base64", base64: bytesToBase64(bytes) };
}

function normalizeHeaders(h?: HeadersInit): Record<string, string> {
  if (!h) return {};
  if (Array.isArray(h)) return Object.fromEntries(h.map(([k, v]) => [String(k), String(v)]));
  if (typeof (h as any).entries === "function") return Object.fromEntries(Array.from((h as any).entries()).map(([k, v]: any) => [String(k), String(v)]));
  return Object.fromEntries(Object.entries(h as any).map(([k, v]) => [String(k), String(v)]));
}

function installDefaultIoHandlers(root: RootCtx): void {
  const fetchFn: any = (globalThis as any).fetch;
  if (typeof fetchFn !== "function") return;

  const unsub = root.io.subscribe((evt: STC.Channel.Event<IoEvent>) => {
    if (evt.kind !== "data") return;
    const msg = evt.data;
    if (msg.type !== "fetch.request") return;

    void (async () => {
      try {
        const { url, init } = msg.request;
        const res = await fetchFn(url, {
          method: init?.method,
          headers: init?.headers,
          body: decodeIoBody(init?.body) as any,
        });

        const headers = normalizeHeaders(res.headers);
        const status = Number(res.status ?? 0);
        const ok = Boolean(res.ok);

        // Prefer bytes to preserve data; caller can decode.
        let body: IoFetchResponse["body"] | undefined = undefined;
        if (typeof res.arrayBuffer === "function") {
          const ab = (await res.arrayBuffer()) as ArrayBuffer;
          body = encodeIoBodyFromBytes(new Uint8Array(ab));
        } else if (typeof res.text === "function") {
          const t = await res.text();
          body = encodeIoBodyFromText(t);
        }

        root.io.send({ type: "fetch.response", id: msg.id, atMs: root.utils.now?.() ?? Date.now(), response: { ok, status, headers, body } });
      } catch (err) {
        root.io.send({
          type: "fetch.response",
          id: msg.id,
          atMs: root.utils.now?.() ?? Date.now(),
          error: { message: (err as any)?.message ?? String(err) }
        });
      }
    })();
  });

  root._disposeStack.push(unsub);
}

function createRootCtx(): RootCtx {
  const listeners = new Map<string, Set<(p: unknown) => void>>();
  const schema = createProcSchemaRegistry();
  const schemaRegistry = createTypedSchemaRegistry();
  const statefulRegistry = createStatefulRegistry();
  // Ensure core schemas exist as early as possible (before core modules install).
  registerCoreSchemas(schemaRegistry);
  const disposeStack: Array<() => void> = [];
  const io = new InMemoryChannel<IoEvent>({ id: "app.io", caps: { canRead: true, canWrite: true } });
  // Capture originals in case deterministic guards patch globals later.
  const origDateNow = Date.now;
  const origMathRandom = Math.random;
  const utils: CoreUtilsBase = {
    now: () => origDateNow(),
    id: (prefix: string = "id") => `${prefix}_${origMathRandom().toString(16).slice(2)}_${origDateNow().toString(16)}`,
    random: () => origMathRandom()
  };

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

  const root: RootCtx = {
    schema,
    schemaRegistry,
    statefulRegistry,
    config: defaultResolvedConfig("DEFAULT"),
    modules: {},
    io,
    utils,
    create: undefined as any,
    core: {},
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
      schemaRegistry.clear();
      statefulRegistry.clear();
    },
  };

  root.create = makeCreateApi({ getConfig: () => root.config, id: (p?: string) => root.utils.id(p), statefulRegistry });
  // Track root io channel as a stateful instance (system).
  root.statefulRegistry.set({ id: root.io.id, kind: "channel", instance: root.io, meta: { system: true } });
  installDefaultIoHandlers(root);
  return root;
}

function makeIoFetch(root: RootCtx): CoreUtils["fetch"] {
  return async (input: string, init?: { method?: string; headers?: Record<string, string>; body?: string | Uint8Array }) => {
    const id = root.utils.id?.("io") ?? `io_${Math.random().toString(16).slice(2)}_${Date.now().toString(16)}`;
    const atMs = root.utils.now?.() ?? Date.now();

    const body =
      init?.body === undefined
        ? undefined
        : typeof init.body === "string"
          ? ({ kind: "text", text: init.body } as const)
          : ({ kind: "base64", base64: bytesToBase64(init.body) } as const);

    const request: IoFetchRequest = { url: input, init: { method: init?.method, headers: init?.headers, body } };

    return await new Promise<IoFetchResult>((resolve, reject) => {
      const unsub = root.io.subscribe((evt: STC.Channel.Event<IoEvent>) => {
        if (evt.kind !== "data") return;
        const msg = evt.data;
        if (msg.type !== "fetch.response") return;
        if (msg.id !== id) return;
        unsub();

        if (msg.error) {
          reject(new Error(msg.error.message));
          return;
        }
        const r = msg.response!;
        const body = r.body;

        const result: IoFetchResult = {
          ok: r.ok,
          status: r.status,
          headers: r.headers,
          async bytes() {
            if (!body) return new Uint8Array();
            if (body.kind === "base64") return base64ToBytes(body.base64);
            const enc: any = (globalThis as any).TextEncoder;
            if (typeof enc === "function") return new enc().encode(body.text);
            const B: any = (globalThis as any).Buffer;
            if (B && typeof B.from === "function") return new Uint8Array(B.from(body.text, "utf8"));
            // Fallback: lossy latin1-ish
            const out = new Uint8Array(body.text.length);
            for (let i = 0; i < body.text.length; i++) out[i] = body.text.charCodeAt(i) & 0xff;
            return out;
          },
          async text() {
            if (!body) return "";
            if (body.kind === "text") return body.text;
            const bytes = base64ToBytes(body.base64);
            const dec: any = (globalThis as any).TextDecoder;
            if (typeof dec === "function") return new dec().decode(bytes);
            const B: any = (globalThis as any).Buffer;
            if (B && typeof B.from === "function") return B.from(bytes).toString("utf8");
            let s = "";
            for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]!);
            return s;
          },
          async json<T = unknown>() {
            return JSON.parse(await result.text()) as T;
          }
        };

        resolve(result);
      });

      // Ensure we don't leak subscription if root is disposed.
      root._disposeStack.push(unsub);

      root.io.send({ type: "fetch.request", id, atMs, request });
    });
  };
}

function createScope(root: RootCtx): ModuleCtx {
  const localDisposables: Array<() => void> = [];
  const utils: CoreUtils = {
    ...root.utils,
    fetch: makeIoFetch(root),
    setTimeout(handler: (...args: any[]) => void, timeout?: number, ...args: any[]) {
      const fn: any = (globalThis as any).setTimeout;
      if (typeof fn !== "function") throw new Error("setTimeout is not available in this runtime");
      return fn(handler, timeout, ...args);
    },
    clearTimeout(id: any) {
      const fn: any = (globalThis as any).clearTimeout;
      if (typeof fn !== "function") return;
      return fn(id);
    },
    setInterval(handler: (...args: any[]) => void, timeout?: number, ...args: any[]) {
      const fn: any = (globalThis as any).setInterval;
      if (typeof fn !== "function") throw new Error("setInterval is not available in this runtime");
      return fn(handler, timeout, ...args);
    },
    clearInterval(id: any) {
      const fn: any = (globalThis as any).clearInterval;
      if (typeof fn !== "function") return;
      return fn(id);
    },
  };

  let ctx!: ModuleCtx;
  ctx = {
    root,
    config: root.config,
    modules: root.modules,
    core: {
      projectManager: root.core.projectManager,
      taskManager: root.core.taskManager,
      userManager: root.core.userManager,
      apiHost: root.core.apiHost,
      appCore: root.core.appCore,
      io: root.io,
      utils
    },
    utils,
    create: makeCreateApi({
      getConfig: () => ctx.config,
      id: (p?: string) => root.utils.id(p),
      statefulRegistry: root.statefulRegistry,
    }),
    projectManager: root.core.projectManager,
    taskManager: root.core.taskManager,
    apiHost: root.core.apiHost,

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

// WB_REF is defined in a standalone module to avoid ESM cycles with core modules.

export interface ApiDef {
  [key: string]: AnyOp | ApiDef | ModuleRef<any>;
}
export type ModuleOutput<D extends ApiDef = ApiDef> = { api: D } & Record<string, any>;
export type ModuleFactory<D extends ApiDef> = (ctx: ModuleCtx) => ModuleOutput<D>;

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
  dispose(): void;
};

export type ModuleRef<TApi> = {
  [WB_REF]: true;
  /**
   * Optional hook for core/root modules.
   * Called only during root activation (before mounting API).
   */
  setupAsRootModule?(root: RootCtx): void;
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

  const getOut = (ctx: ModuleCtx): ModuleOutput<ApiDef> =>
    (typeof arg === "function" ? arg(ctx) : { api: arg }) as ModuleOutput<ApiDef>;

  const setModulesAtPath = (root: RootCtx, path: string[], value: any) => {
    if (path.length === 0) return;
    let cur: any = root.modules;
    for (let i = 0; i < path.length - 1; i++) {
      const k = path[i]!;
      cur[k] = cur[k] ?? {};
      cur = cur[k];
    }
    cur[path[path.length - 1]!] = value;
  };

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
        // Ensure core schemas are registered before any core modules load.
        registerCoreSchemas(root.schemaRegistry);
        applyCoreModules(root as any);
        // Let app-core read schema even before API is mounted (snapshot will become useful after mount).
        (root as any).schema = root.schema;
        (root as any).schemaRegistry = root.schemaRegistry;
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

      const out = getOut(scope);

      // Register internal module methods (everything except `api`) under ctx.modules.<path>.
      const internal: any = { ...out };
      delete internal.api;
      if (Object.keys(internal).length > 0) {
        setModulesAtPath(root, path, internal);
      }

      const apiObj: any = mount(out.api, scope, path);

      // Bind API to app-core (if present).
      (root.core.appCore as any)?.__bindApi?.(apiObj);

      Object.defineProperty(apiObj, "getApiSchema", {
        value: () => ({ ...(root.schema.snapshot() as any), $schemaRegistry: root.schemaRegistry.publicSnapshot() }),
        enumerable: false,
      });

      Object.defineProperty(apiObj, "getConfig", {
        value: () => root.config,
        enumerable: false,
      });

      Object.defineProperty(apiObj, "dispose", {
        value: () => root.disposeAll(),
        enumerable: false,
      });

      // Expose AppCore public methods on the activated app object.
      if (root.core.appCore) {
        Object.defineProperty(apiObj, "getProtocolInfo", {
          value: () => root.core.appCore!.getProtocolInfo(),
          enumerable: false,
        });
        Object.defineProperty(apiObj, "runAPICommand", {
          value: (cmd: string, ...params: unknown[]) => root.core.appCore!.runAPICommand(cmd, ...params),
          enumerable: false,
        });
        Object.defineProperty(apiObj, "terminate", {
          value: (timeoutMs?: number) => root.core.appCore!.terminate(timeoutMs),
          enumerable: false,
        });
      }

      // Standardized core access from the activated app: app.core.*
      Object.defineProperty(apiObj, "core", {
        value: root.core,
        enumerable: false,
      });

      // Backwards-compatible getters (used by unit tests + convenient in apps).
      Object.defineProperty(apiObj, "getProjectManager", {
        value: () => root.core.projectManager,
        enumerable: false,
      });
      Object.defineProperty(apiObj, "getTaskManager", {
        value: () => root.core.taskManager,
        enumerable: false,
      });
      Object.defineProperty(apiObj, "getApiHost", {
        value: () => root.core.apiHost,
        enumerable: false,
      });
      Object.defineProperty(apiObj, "getUserManager", {
        value: () => root.core.userManager,
        enumerable: false,
      });

      // After root module activation finishes mounting the whole tree, emit a single event.
      if (!ctx) {
        root._events.pub("modules.activate:done", scope);
        root._events.pub("app.activated.done", scope);
      }

      byPath.set(pathKey, apiObj);
      return apiObj;
    },
  };

  return ref;
}
