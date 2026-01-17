export type CoreUtilsBase = {
  now: () => number;
  id: (prefix?: string) => string;
  random: () => number;
};

/**
 * Internal Workbench IO fetch protocol types.
 *
 * These types describe the shape of messages flowing through `root.io` (a Channel)
 * that power `ctx.core.utils.fetch(...)`. They intentionally live in stc-components
 * (not stc-types) because the protocol is an implementation detail of Workbench.
 */
export type IoFetchInit = {
  method?: string;
  headers?: Record<string, string>;
  body?: { kind: "text"; text: string } | { kind: "base64"; base64: string };
};

export type IoFetchRequest = {
  url: string;
  init?: IoFetchInit;
};

export type IoFetchResponse = {
  ok: boolean;
  status: number;
  headers: Record<string, string>;
  body?: { kind: "text"; text: string } | { kind: "base64"; base64: string };
};

export type IoEvent =
  | { type: "fetch.request"; id: string; atMs: number; request: IoFetchRequest }
  | { type: "fetch.response"; id: string; atMs: number; response?: IoFetchResponse; error?: { message: string } };

export type IoFetchResult = {
  readonly ok: boolean;
  readonly status: number;
  readonly headers: Record<string, string>;
  text(): Promise<string>;
  bytes(): Promise<Uint8Array>;
  json<T = unknown>(): Promise<T>;
};

