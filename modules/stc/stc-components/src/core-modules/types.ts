import type { ResolvedConfig } from "../config.js";
import type { STC } from "@bdx/stc-types";

export type RuntimeProviders = {
  now: () => number;
  id: (prefix?: string) => string;
  random: () => number;
};

export type RootLike = {
  config: ResolvedConfig;
  _disposeStack: Array<() => void>;
  runtime?: RuntimeProviders;
  coreModulesInstalled?: boolean;
  projectManager?: STC.ProjectManager.ProjectManager;
  taskManager?: STC.TaskManager.TaskManager;
  appCore?: STC.AppCore.AppCore;
  apiHost?: STC.ApiHost.ApiHost;
  schema?: { snapshot(): unknown };
};

export interface CoreModule {
  name: string;
  apply(root: RootLike): void;
}

