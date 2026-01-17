import type { z } from "zod";

export type SchemaVisibility = "internal" | "visible";

export type SchemaRegistryItemInput = {
  name: string;
  /**
   * Optional discriminator, e.g. event kind: "app.activated.done".
   * If provided, id will be `${name}:${kind}`.
   */
  kind?: string;
  schema: z.ZodTypeAny;
  visibility: SchemaVisibility;
};

export type SchemaRegistryItem = SchemaRegistryItemInput & {
  id: string;
};

export type SchemaRegistryPublicItem = SchemaRegistryItem;

export type SchemaRegistry = {
  register(items: readonly SchemaRegistryItemInput[]): void;
  get(id: string): SchemaRegistryItem | undefined;
  snapshot(): Record<string, SchemaRegistryItem>;
  publicSnapshot(): Record<string, SchemaRegistryPublicItem>;
  clear(): void;
};

function itemId(item: { name: string; kind?: string }): string {
  return item.kind ? `${item.name}:${item.kind}` : item.name;
}

export function createSchemaRegistry(): SchemaRegistry {
  const byId = new Map<string, SchemaRegistryItem>();

  const register: SchemaRegistry["register"] = (items) => {
    for (const it of items) {
      const id = itemId(it);
      byId.set(id, { ...it, id });
    }
  };

  const snapshot: SchemaRegistry["snapshot"] = () => {
    return Object.fromEntries(Array.from(byId.entries())) as Record<string, SchemaRegistryItem>;
  };

  const publicSnapshot: SchemaRegistry["publicSnapshot"] = () => {
    const out: Record<string, SchemaRegistryPublicItem> = {};
    for (const [id, it] of byId.entries()) {
      if (it.visibility !== "visible") continue;
      out[id] = it;
    }
    return out;
  };

  return {
    register,
    get: (id) => byId.get(id),
    snapshot,
    publicSnapshot,
    clear: () => byId.clear(),
  };
}

