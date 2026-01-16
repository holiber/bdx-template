/* eslint-disable @typescript-eslint/no-unused-vars */

/**
 * STCjs AppCore public API.
 *
 * Provides minimal protocol discovery and command execution primitives.
 */

export declare namespace STC {
  export namespace AppCore {
    export type IOTransport = "stdio" | (string & {});

    export interface ProtocolInfo {
      /** App version */
      version: string;

      /** App/module name */
      name: string;

      /** Protocol name (STC) */
      protocolName: string;

      /** Protocol version */
      protocolVersion: string;

      /** Supported IO transports */
      io: IOTransport[];
    }

    export interface AppCore {
      /** Returns API schema (inspectable) */
      getApiSchema(): unknown;

      /** Returns protocol metadata */
      getProtocolInfo(): ProtocolInfo;

      /** Terminate app (best-effort graceful shutdown) */
      terminate(timeoutMs?: number): Promise<void>;

      /** Run public API method */
      runAPICommand(cmd: string, ...params: unknown[]): Promise<unknown>;
    }
  }
}

