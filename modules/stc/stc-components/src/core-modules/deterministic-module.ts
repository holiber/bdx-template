import type { CoreUtilsBase } from "../utils.js";
import { coreModuleRef } from "../module-ref.js";

function createNonDeterministicRuntime(): CoreUtilsBase {
  // Capture originals in case deterministic guards patch globals later.
  const origDateNow = Date.now;
  const origMathRandom = Math.random;
  return {
    now: () => origDateNow(),
    id: (prefix = "id") => `${prefix}_${origMathRandom().toString(16).slice(2)}_${origDateNow().toString(16)}`,
    random: () => origMathRandom()
  };
}

function createDeterministicRuntime(seed = 1): CoreUtilsBase {
  // Simple xorshift32; deterministic and fast.
  let s = seed >>> 0;
  let t = 0;
  let seq = 0;

  const nextU32 = () => {
    // xorshift32
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return s >>> 0;
  };

  return {
    now: () => {
      t += 1;
      return t;
    },
    id: (prefix = "id") => {
      seq += 1;
      return `${prefix}_${seq}`;
    },
    random: () => {
      const u = nextU32();
      // 0..1
      return u / 0xffffffff;
    }
  };
}

export const deterministicModule = coreModuleRef((root) => {
  const deterministic = root.config.deterministic === true;
  if (deterministic) {
    // In deterministic mode, always override to avoid accidental recursion
    // if a previous non-deterministic utils was installed.
    root.utils = createDeterministicRuntime(1);
    return;
  }

  if (!root.utils) root.utils = createNonDeterministicRuntime();
});

