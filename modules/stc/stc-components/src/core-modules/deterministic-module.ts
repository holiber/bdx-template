import type { CoreModule, RootLike, RuntimeProviders } from "./types.js";

function createNonDeterministicRuntime(): RuntimeProviders {
  return {
    now: () => Date.now(),
    id: (prefix = "id") => `${prefix}_${Math.random().toString(16).slice(2)}_${Date.now().toString(16)}`,
    random: () => Math.random()
  };
}

function createDeterministicRuntime(seed = 1): RuntimeProviders {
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

export const deterministicModule: CoreModule = {
  name: "deterministic-module",
  apply(root: RootLike) {
    if (root.runtime) return;

    const deterministic = root.config.deterministic === true;
    root.runtime = deterministic ? createDeterministicRuntime(1) : createNonDeterministicRuntime();
  }
};

