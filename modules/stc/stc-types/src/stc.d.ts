/* eslint-disable @typescript-eslint/no-unused-vars */

/**
 * Light STC type aggregator.
 *
 * The individual light spec files under `src/*.d.ts` export `namespace STC`,
 * but each file is its own module. This file stitches them into a single importable
 * surface so implementations can type against a unified `STC` shape.
 */
import type { STC as ChannelSTC } from "./channel.js";
import type { STC as CollectionSTC } from "./collection.js";
import type { STC as ChatSTC } from "./chat.js";
import type { STC as TransportSTC } from "./transport.js";
import type { STC as CerebellumSTC } from "./cerebellum.js";
import type { STC as ApiClientSTC } from "./api-client.js";
import type { STC as DiagnosticsSTC } from "./diagnostic.js";
import type { STC as ConfigSTC } from "./config.js";
import type { STC as ProjectManagerSTC } from "./project-manager.js";
import type { STC as TaskManagerSTC } from "./task-manager.js";
import type { STC as UserManagerSTC } from "./user-manager.js";
import type { STC as AppCoreSTC } from "./app-core.js";
import type { STC as ApiHostSTC } from "./api-host.js";

export declare namespace STC {
  export import Channel = ChannelSTC.Channel;
  export import Collection = CollectionSTC.Collection;
  export import Chat = ChatSTC.Chat;
  export import Transport = TransportSTC.Transport;
  export import World = CerebellumSTC.World;

  // Cross-spec dependencies referenced by light specs.
  export import ApiClient = ApiClientSTC.ApiClient;
  export import Diagnostics = DiagnosticsSTC.Diagnostics;
  export import Config = ConfigSTC.Config;
  export import ProjectManager = ProjectManagerSTC.ProjectManager;
  export import TaskManager = TaskManagerSTC.TaskManager;
  export import UserManager = UserManagerSTC.UserManager;
  export import AppCore = AppCoreSTC.AppCore;
  export import ApiHost = ApiHostSTC.ApiHost;
}

