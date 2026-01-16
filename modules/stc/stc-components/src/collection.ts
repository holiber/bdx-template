import type { STC } from "@bdx/stc-types";

export type CollectionMeta<M extends Record<string, unknown> = Record<string, unknown>> = STC.Collection.Meta<M>;
export type CollectionKey = STC.Collection.Key;
export type CollectionRecord<M extends CollectionMeta = CollectionMeta> = STC.Collection.Record<M>;
export type CollectionKind = STC.Collection.Kind;
export type CollectionOptions<
  K extends CollectionKey = CollectionKey,
  M extends CollectionMeta = CollectionMeta
> = STC.Collection.Options<K, M>;
export type TreeCollectionOptions<
  K extends CollectionKey = CollectionKey,
  M extends CollectionMeta = CollectionMeta
> = STC.Collection.TreeOptions<K, M>;
export type UpsertOp = STC.Collection.UpsertOp;
export type UpsertResult<K extends CollectionKey> = STC.Collection.UpsertResult<K>;
export type ICollection<
  T extends CollectionRecord<M>,
  K extends CollectionKey = CollectionKey,
  M extends CollectionMeta = CollectionMeta
> = STC.Collection.Collection<T, K, M>;
export type ITreeCollection<
  T extends CollectionRecord<M>,
  K extends CollectionKey = CollectionKey,
  M extends CollectionMeta = CollectionMeta
> = STC.Collection.TreeCollection<T, K, M>;

type CollectionLimits = {
  maxItems?: STC.Config.Limit;
};

function limitValue(limit: STC.Config.Limit | undefined): number | undefined {
  if (typeof limit === "number") return limit;
  if (limit && typeof limit === "object") return limit.value;
  return undefined;
}

function limitOnViolation(limit: STC.Config.Limit | undefined): STC.Config.ViolationAction {
  if (typeof limit === "object" && limit?.onViolation) return limit.onViolation;
  return "log";
}

function limitLogLevel(limit: STC.Config.Limit | undefined): STC.Config.LogLevel {
  if (typeof limit === "object" && limit?.log) return limit.log;
  return "warning";
}

function logWithLevel(level: STC.Config.LogLevel, message: string) {
  if (level === "none") return;
  if (level === "info") {
    // eslint-disable-next-line no-console
    console.info(message);
    return;
  }
  if (level === "warning") {
    // eslint-disable-next-line no-console
    console.warn(message);
    return;
  }
  // eslint-disable-next-line no-console
  console.error(message);
}

function inferKey<K extends CollectionKey>(record: Record<string, unknown>, keyField: string): K | undefined {
  const v = record[keyField] as K | undefined;
  if (v === undefined || v === null) return undefined;
  return v;
}

export class InMemoryCollection<
  T extends CollectionRecord<M>,
  K extends CollectionKey = CollectionKey,
  M extends CollectionMeta = CollectionMeta
> implements STC.Collection.Collection<T, K, M>
{
  public readonly kind: CollectionKind = "flat";
  public readonly meta?: M;

  protected readonly options: Readonly<CollectionOptions<K, M>>;
  protected readonly map = new Map<K, T>();
  protected readonly keyField?: string;
  protected readonly limits?: CollectionLimits;

  public constructor(options?: CollectionOptions<K, M> & { limits?: CollectionLimits }) {
    this.options = {
      name: options?.name,
      keyField: options?.keyField,
      meta: options?.meta
    };
    this.meta = options?.meta;
    this.keyField = options?.keyField;
    this.limits = (options as any)?.limits;
  }

  public get size(): number {
    return this.map.size;
  }

  public get(key: K): T | undefined {
    return this.map.get(key);
  }

  public has(key: K): boolean {
    return this.map.has(key);
  }

  public upsert(record: T, key?: K): UpsertResult<K> {
    const resolvedKey =
      key ??
      (this.keyField ? inferKey<K>(record as Record<string, unknown>, this.keyField) : undefined);

    if (resolvedKey === undefined) {
      const name = this.options.name ? ` (${this.options.name})` : "";
      throw new Error(`Cannot upsert without key${name}`);
    }

    const existed = this.map.has(resolvedKey);

    // Enforce maxItems on create (StatefulCollection size cap).
    if (!existed) {
      const max = limitValue(this.limits?.maxItems);
      if (max !== undefined && this.map.size >= max) {
        const action = limitOnViolation(this.limits?.maxItems);
        const name = this.options.name ? ` (${this.options.name})` : "";
        const msg = `Collection maxItems exceeded${name}: maxItems=${max}, size=${this.map.size + 1}`;

        if (action === "throw" || action === "terminate") {
          throw new Error(msg);
        }

        // For ignore/log: evict oldest items until there's space.
        if (action === "log") {
          logWithLevel(limitLogLevel(this.limits?.maxItems), msg);
        }
        while (this.map.size >= max) {
          const first = this.map.keys().next().value as K | undefined;
          if (first === undefined) break;
          this.map.delete(first);
        }
      }
    }

    this.map.set(resolvedKey, record);
    return { key: resolvedKey, op: existed ? "update" : "create" };
  }

  public delete(key: K): boolean {
    return this.map.delete(key);
  }

  public clear(): void {
    this.map.clear();
  }

  public list(): T[] {
    return Array.from(this.map.values());
  }

  public values(): Iterable<T> {
    return this.map.values();
  }

  public keys(): Iterable<K> {
    return this.map.keys();
  }
}

export class InMemoryTreeCollection<
  T extends CollectionRecord<M>,
  K extends CollectionKey = CollectionKey,
  M extends CollectionMeta = CollectionMeta
> extends InMemoryCollection<T, K, M> implements STC.Collection.TreeCollection<T, K, M> {
  public override readonly kind: "tree" = "tree";
  private readonly parentField: string;

  public constructor(options: TreeCollectionOptions<K, M>) {
    super(options);
    this.parentField = options.parentField;
  }

  public childrenOf(parentKey: K): T[] {
    const out: T[] = [];
    for (const r of this.values()) {
      const parent = (r as any)[this.parentField] as K | undefined;
      if (parent === parentKey) out.push(r);
    }
    return out;
  }

  public parentOf(key: K): T | undefined {
    const self = this.get(key);
    if (!self) return undefined;
    const parent = (self as any)[this.parentField] as K | undefined;
    if (parent === undefined) return undefined;
    return this.get(parent);
  }
}

export class CollectionFactory {
  public create<T extends CollectionRecord<M>, K extends CollectionKey = CollectionKey, M extends CollectionMeta = CollectionMeta>(
    options?: CollectionOptions<K, M>
  ): STC.Collection.Collection<T, K, M> {
    return new InMemoryCollection<T, K, M>(options as any);
  }

  public createTree<
    T extends CollectionRecord<M>,
    K extends CollectionKey = CollectionKey,
    M extends CollectionMeta = CollectionMeta
  >(options: TreeCollectionOptions<K, M>): InMemoryTreeCollection<T, K, M> {
    return new InMemoryTreeCollection<T, K, M>(options);
  }
}

