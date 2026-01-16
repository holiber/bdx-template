# STCjs TODO

This file tracks STCjs implementation tasks that are intentionally postponed.

## 1) Schema extraction without activation (declaration vs runtime setup split)
- Goal: extract an inspectable schema without executing module factories.
- Likely approach:
  - Separate API declaration from runtime setup hooks.
  - Prefer `module(defObject)` for pure declarations.
  - Introduce explicit lifecycle/setup hook for side-effects (subscriptions, timers, IO wiring).

## 2) Introduce `app.io` Channel concept
- Goal: external interaction with the application flows through a single, explicit Channel.
- Likely approach:
  - Add `root.io: Channel` to workbench root context.
  - Replace/bridge the current event bus with channels or channel-backed events.

## 3) Deterministic mode boundary (now/id/rng providers)
- Goal: deterministic mode by default, with explicit non-determinism capabilities.
- Likely approach:
  - Add `root.clock.now()`, `root.ids.next()`, `root.random.next()` providers.
  - In deterministic mode: enforce that non-deterministic APIs are blocked or redirected.
  - Integrate with replay (`record` / `replay`) and `strict` enforcement.

