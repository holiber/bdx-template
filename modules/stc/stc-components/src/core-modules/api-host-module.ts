import type { STC } from "@bdx/stc-types";

import { InMemoryChannel } from "../channel.js";
import { InMemoryCollection } from "../collection.js";
import { coreModuleRef } from "../module-ref.js";
import type { RootLike } from "./types.js";

type ApiGateId = STC.ApiHost.ApiGateId;
type ApiConnectionId = STC.ApiHost.ApiConnectionId;
type ApiGateDescriptor = STC.ApiHost.ApiGateDescriptor;
type ApiConnectionDescriptor = STC.ApiHost.ApiConnectionDescriptor;
type CreateGateInput = STC.ApiHost.CreateGateInput;
type UpdateGateInput = STC.ApiHost.UpdateGateInput;
type ApiHostEvent = STC.ApiHost.ApiHostEvent;

function mkId(root: RootLike, prefix: string): string {
  return root.utils?.id(prefix) ?? `${prefix}_${Math.random().toString(16).slice(2)}_${Date.now().toString(16)}`;
}

function nowMs(root: RootLike): number {
  // If deterministic runtime is installed, its now() is a monotonic counter; that's fine for ordering.
  return root.utils?.now() ?? Date.now();
}

export class InMemoryApiHost implements STC.ApiHost.ApiHost {
  public readonly gates: STC.Collection.StatefulCollection<ApiGateDescriptor>;
  public readonly connections: STC.Collection.StatefulCollection<ApiConnectionDescriptor>;
  public readonly events: STC.Channel.Channel<ApiHostEvent>;

  private readonly root: RootLike;

  public constructor(root: RootLike) {
    this.root = root;

    const maxItems = (root.config.limits as any)?.collection?.maxItems;

    this.gates = root.create
      ? (root.create.collection<ApiGateDescriptor, ApiGateId>({
          name: "api.gates",
          keyField: "id",
        }) as STC.Collection.StatefulCollection<ApiGateDescriptor>)
      : (new InMemoryCollection<ApiGateDescriptor, ApiGateId>({
          name: "api.gates",
          keyField: "id",
          limits: { maxItems },
        } as any) as STC.Collection.StatefulCollection<ApiGateDescriptor>);

    this.connections = root.create
      ? (root.create.collection<ApiConnectionDescriptor, ApiConnectionId>({
          name: "api.connections",
          keyField: "id",
        }) as STC.Collection.StatefulCollection<ApiConnectionDescriptor>)
      : (new InMemoryCollection<ApiConnectionDescriptor, ApiConnectionId>({
          name: "api.connections",
          keyField: "id",
          limits: { maxItems },
        } as any) as STC.Collection.StatefulCollection<ApiConnectionDescriptor>);

    this.events = root.create
      ? root.create.channel<ApiHostEvent>({
          id: "api-host.events",
          caps: { canRead: true, canWrite: true },
        })
      : new InMemoryChannel<ApiHostEvent>({
          id: "api-host.events",
          caps: { canRead: true, canWrite: true },
        });

    // Default opened stdio gate + default opened stdio connection.
    const gateId: ApiGateId = "gate.stdio";
    const gate: ApiGateDescriptor = {
      id: gateId,
      title: "stdio",
      transport: "stdio",
      protocol: "rpc",
      status: "open",
      bind: { kind: "stdio" },
      tags: ["default"],
      meta: { isDefault: true }
    };

    this.gates.upsert(gate);
    this.events.send({ type: "gate.created", gate, atMs: nowMs(root) });
    this.events.send({ type: "gate.opened", gateId, atMs: nowMs(root) });

    const connId: ApiConnectionId = "conn.stdio";
    const conn: ApiConnectionDescriptor = {
      id: connId,
      gateId,
      transport: "stdio",
      protocol: "rpc",
      connectedAtMs: nowMs(root),
      meta: { isDefault: true }
    };

    this.connections.upsert(conn);
    this.events.send({ type: "connection.opened", connection: conn, atMs: nowMs(root) });
  }

  public async createGate(input: CreateGateInput): Promise<ApiGateDescriptor> {
    const id = input.id ?? (mkId(this.root, "gate") as ApiGateId);
    const gate: ApiGateDescriptor = {
      id,
      title: input.title,
      transport: input.transport,
      protocol: input.protocol,
      status: input.autoOpen === false ? "closed" : "open",
      bind: input.bind
    };

    this.gates.upsert(gate, id);
    this.events.send({ type: "gate.created", gate, atMs: nowMs(this.root) });
    if (gate.status === "open") this.events.send({ type: "gate.opened", gateId: id, atMs: nowMs(this.root) });
    return gate;
  }

  public async updateGate(gateId: ApiGateId, patch: UpdateGateInput): Promise<ApiGateDescriptor> {
    const prev = this.gates.get(gateId);
    if (!prev) throw new Error(`Gate not found: ${gateId}`);
    const next: ApiGateDescriptor = {
      ...prev,
      title: patch.title ?? prev.title,
      bind: patch.bind ?? prev.bind
    };
    this.gates.upsert(next, gateId);
    this.events.send({ type: "gate.updated", gate: next, atMs: nowMs(this.root) });
    return next;
  }

  public async openGate(gateId: ApiGateId): Promise<void> {
    const prev = this.gates.get(gateId);
    if (!prev) throw new Error(`Gate not found: ${gateId}`);
    if (prev.status === "open") return;
    const next: ApiGateDescriptor = { ...prev, status: "open" };
    this.gates.upsert(next, gateId);
    this.events.send({ type: "gate.opened", gateId, atMs: nowMs(this.root) });
  }

  public async closeGate(gateId: ApiGateId): Promise<void> {
    const prev = this.gates.get(gateId);
    if (!prev) throw new Error(`Gate not found: ${gateId}`);
    if (prev.status === "closed") return;
    const next: ApiGateDescriptor = { ...prev, status: "closed" };
    this.gates.upsert(next, gateId);
    this.events.send({ type: "gate.closed", gateId, atMs: nowMs(this.root) });
  }

  public async disconnect(connectionId: ApiConnectionId, reason?: string): Promise<void> {
    const existed = this.connections.has(connectionId);
    if (!existed) return;
    this.connections.delete(connectionId);
    this.events.send({ type: "connection.closed", connectionId, reason, atMs: nowMs(this.root) });
  }
}

export const apiHostModule = coreModuleRef((root) => {
  if (root.core.apiHost) return;
  root.core.apiHost = new InMemoryApiHost(root as any);
});

