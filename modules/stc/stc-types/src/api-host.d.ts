/* eslint-disable @typescript-eslint/no-unused-vars */

/**
 * STCjs ApiHost API (proposal, minimal).
 *
 * ApiHost is the STCjs edge module responsible for API IO. It manages connection methods (gates),
 * established connections, and routes API calls through the global app.io Channel to preserve
 * determinism, auditing, and record/replay capability.
 *
 * Notes:
 * - ApiHost uses StatefulCollection for gates and connections.
 * - Default DEV-mode collection limits are expressed via `STC.Config.LimitsConfig.collection.maxItems`.
 */

export declare namespace STC {
  export namespace ApiHost {
    export type ApiGateId = string;
    export type ApiConnectionId = string;

    export type ApiTransport = "stdio" | "http" | "ws" | "ipc";
    export type ApiProtocol = "rpc" | "rest" | "graphql";

    export type ApiGateStatus = "open" | "closed";

    export interface ApiGateDescriptor {
      id: ApiGateId;
      title: string;

      transport: ApiTransport;
      protocol: ApiProtocol;

      status: ApiGateStatus;

      /** Transport-specific binding info (implementation-defined). */
      bind?: Record<string, unknown>;

      tags?: string[];
      meta?: Record<string, unknown>;
    }

    export interface CreateGateInput {
      id?: ApiGateId;
      title: string;

      transport: ApiTransport;
      protocol: ApiProtocol;

      bind?: Record<string, unknown>;
      tags?: string[];
      meta?: Record<string, unknown>;

      /**
       * If true, gate is opened immediately after creation.
       * If omitted, implementation may choose a sensible default.
       */
      autoOpen?: boolean;
    }

    export interface UpdateGateInput {
      title?: string;
      bind?: Record<string, unknown>;
      tags?: string[];
      meta?: Record<string, unknown>;
    }

    export interface ApiConnectionDescriptor {
      id: ApiConnectionId;

      gateId: ApiGateId;
      transport: ApiTransport;
      protocol: ApiProtocol;

      /** epoch ms (recommended to be derived from deterministic clock) */
      connectedAtMs: number;
      userId?: string;
      projectId?: string;

      meta?: Record<string, unknown>;
    }

    export interface ApiCall {
      connectionId: ApiConnectionId;
      requestId: string;

      /**
       * Canonical method identifier.
       * Examples:
       * - rpc: "taskManager.queue"
       * - rest: "GET /tasks/:id"
       * - graphql: "query GetTasks"
       */
      method: string;

      /** Protocol-specific input payload (should be serializable for record/replay) */
      params?: unknown;

      /** Optional request metadata */
      meta?: Record<string, unknown>;

      /** epoch ms (recommended to be derived from deterministic clock) */
      atMs?: number;
    }

    export interface ApiResult {
      connectionId: ApiConnectionId;
      requestId: string;

      ok: boolean;
      result?: unknown;

      error?: {
        code?: string;
        title?: string;
        message?: string;
        details?: Record<string, unknown>;
      };

      atMs?: number;
    }

    export type ApiHostEvent =
      | { type: "gate.created"; gate: ApiGateDescriptor; atMs?: number }
      | { type: "gate.updated"; gate: ApiGateDescriptor; atMs?: number }
      | { type: "gate.opened"; gateId: ApiGateId; atMs?: number }
      | { type: "gate.closed"; gateId: ApiGateId; atMs?: number }
      | { type: "connection.opened"; connection: ApiConnectionDescriptor; atMs?: number }
      | { type: "connection.closed"; connectionId: ApiConnectionId; reason?: string; atMs?: number }
      | { type: "api.call"; call: ApiCall; atMs?: number }
      | { type: "api.result"; result: ApiResult; atMs?: number }
      | {
          type: "limits.violation";
          code: string;
          title: string;
          details?: Record<string, unknown>;
          atMs?: number;
        };

    /**
     * ApiHost public API.
     *
     * Invariant:
     * - Every API call MUST be emitted into the global app.io Channel (directly or indirectly).
     * - ApiHost also exposes its own events Channel for API-specific observability.
     */
    export interface ApiHost {
      /** Available connection methods */
      readonly gates: STC.Collection.StatefulCollection<ApiGateDescriptor>;

      /** Established connections */
      readonly connections: STC.Collection.StatefulCollection<ApiConnectionDescriptor>;

      /** One shared event stream for everything ApiHost does */
      readonly events: STC.Channel.Channel<ApiHostEvent>;

      /** Create a new gate (optionally auto-open) */
      createGate(input: CreateGateInput): Promise<ApiGateDescriptor>;

      /** Update an existing gate */
      updateGate(gateId: ApiGateId, patch: UpdateGateInput): Promise<ApiGateDescriptor>;

      /** Open a gate to accept connections */
      openGate(gateId: ApiGateId): Promise<void>;

      /** Close a gate */
      closeGate(gateId: ApiGateId): Promise<void>;

      /** Disconnect an established connection */
      disconnect(connectionId: ApiConnectionId, reason?: string): Promise<void>;
    }
  }
}

