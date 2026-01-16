/**
 * Public entrypoint for @bdx/stc-types.
 *
 * We intentionally export only the aggregated `STC` namespace for the "light" spec.
 * Consumers (e.g. @bdx/stc-components) should `import type { STC } from "@bdx/stc-types"`.
 */
export type { STC } from "./types/light/stc.js";
export type { STC } from "./stc.js";