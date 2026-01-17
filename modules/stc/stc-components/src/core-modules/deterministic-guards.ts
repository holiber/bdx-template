import { coreModuleRef } from "../module-ref.js";

type AnyFn = (...args: any[]) => any;

function getLimitValue(limit: any): number | undefined {
  if (typeof limit === "number") return limit;
  if (limit && typeof limit === "object" && typeof limit.value === "number") return limit.value;
  return undefined;
}

function getViolationAction(limit: any, fallback: "ignore" | "log" | "throw" | "terminate"): string {
  if (limit && typeof limit === "object" && typeof limit.onViolation === "string") return limit.onViolation;
  return fallback;
}

function handleViolation(action: string, message: string): void {
  if (action === "ignore") return;
  if (action === "log") {
    // eslint-disable-next-line no-console
    console.error(message);
    return;
  }
  if (action === "terminate") {
    throw new Error(`Deterministic guard termination: ${message}`);
  }
  // default: throw
  throw new Error(message);
}

export const deterministicGuards = coreModuleRef((root) => {
  if (root.config.deterministic !== true) return;
  if ((root as any).__stcDeterministicGuardsInstalled) return;
  (root as any).__stcDeterministicGuardsInstalled = true;

  const rt = root.utils;
  if (!rt) return;

  const g: any = globalThis as any;

  const origRandom = Math.random;
  const origDateNow = Date.now;
  const origFetch: AnyFn | undefined = g.fetch;
  const origSetTimeout: AnyFn | undefined = g.setTimeout;
  const origClearTimeout: AnyFn | undefined = g.clearTimeout;
  const origSetInterval: AnyFn | undefined = g.setInterval;
  const origClearInterval: AnyFn | undefined = g.clearInterval;

  const timerLimits = root.config.limits?.timer as any;
  const maxTimeoutsLimit = timerLimits?.maxTimeouts;
  const maxIntervalsLimit = timerLimits?.maxIntervals;

  const maxTimeouts = getLimitValue(maxTimeoutsLimit);
  const maxIntervals = getLimitValue(maxIntervalsLimit);

  const timeouts = new Map<any, true>();
  const intervals = new Map<any, true>();

  const violationFallback = "throw"; // deterministic mode wants explicit failures by default
  const onTimeoutViolation = getViolationAction(maxTimeoutsLimit, violationFallback);
  const onIntervalViolation = getViolationAction(maxIntervalsLimit, violationFallback);

  // Patch random/time
  Math.random = () => rt.random();
  Date.now = () => rt.now();

  // Patch fetch (force IO through app.io helpers for determinism/auditing).
  if (typeof origFetch === "function") {
    g.fetch = (() => {
      handleViolation("throw", "Non-deterministic API is disabled: use ctx.utils.fetch() / ctx.core.utils.fetch()");
    }) as any;
  }

  // Patch timers (best-effort, Node-focused)
  if (typeof origSetTimeout === "function" && typeof origClearTimeout === "function") {
    g.setTimeout = ((handler: any, timeout?: any, ...args: any[]) => {
      if (maxTimeouts !== undefined && timeouts.size + 1 > maxTimeouts) {
        handleViolation(onTimeoutViolation, `Timer limit exceeded: maxTimeouts=${maxTimeouts}`);
      }
      const id = origSetTimeout(handler, timeout, ...args);
      timeouts.set(id, true);
      return id;
    }) as any;

    g.clearTimeout = ((id: any) => {
      if (timeouts.delete(id)) {
        // ok
      }
      return origClearTimeout(id);
    }) as any;
  }

  if (typeof origSetInterval === "function" && typeof origClearInterval === "function") {
    g.setInterval = ((handler: any, timeout?: any, ...args: any[]) => {
      if (maxIntervals !== undefined && intervals.size + 1 > maxIntervals) {
        handleViolation(onIntervalViolation, `Timer limit exceeded: maxIntervals=${maxIntervals}`);
      }
      const id = origSetInterval(handler, timeout, ...args);
      intervals.set(id, true);
      return id;
    }) as any;

    g.clearInterval = ((id: any) => {
      intervals.delete(id);
      return origClearInterval(id);
    }) as any;
  }

  // Restore on dispose
  root._disposeStack.push(() => {
    Math.random = origRandom;
    Date.now = origDateNow;
    if (origFetch) g.fetch = origFetch;
    if (origSetTimeout) g.setTimeout = origSetTimeout;
    if (origClearTimeout) g.clearTimeout = origClearTimeout;
    if (origSetInterval) g.setInterval = origSetInterval;
    if (origClearInterval) g.clearInterval = origClearInterval;
    timeouts.clear();
    intervals.clear();
    (root as any).__stcDeterministicGuardsInstalled = false;
  });
});

