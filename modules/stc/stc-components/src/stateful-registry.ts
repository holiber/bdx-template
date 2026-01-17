export type StatefulRegistryEntry = {
  id: string;
  kind: "collection" | "channel" | string;
  instance: unknown;
  meta?: Record<string, unknown>;
};

export type StatefulRegistry = {
  set(entry: StatefulRegistryEntry): void;
  get(id: string): StatefulRegistryEntry | undefined;
  list(): StatefulRegistryEntry[];
  snapshot(): Record<string, StatefulRegistryEntry>;
  clear(): void;
};

export function createStatefulRegistry(): StatefulRegistry {
  const byId = new Map<string, StatefulRegistryEntry>();

  const set: StatefulRegistry["set"] = (entry) => {
    byId.set(entry.id, entry);
  };

  const snapshot: StatefulRegistry["snapshot"] = () => {
    return Object.fromEntries(Array.from(byId.entries())) as Record<string, StatefulRegistryEntry>;
  };

  return {
    set,
    get: (id) => byId.get(id),
    list: () => Array.from(byId.values()),
    snapshot,
    clear: () => byId.clear(),
  };
}

