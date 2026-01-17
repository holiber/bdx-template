import type { ResolvedConfig } from "../config.js";
import type { STC } from "@bdx/stc-types";
import type { CoreUtilsBase } from "../utils.js";
import type { CreateApi } from "../workbench.js";

export type RootLike = {
  config: ResolvedConfig;
  create?: CreateApi;
  _disposeStack: Array<() => void>;
  utils?: CoreUtilsBase;
  coreModulesInstalled?: boolean;
  core: {
    projectManager?: STC.ProjectManager.ProjectManager;
    taskManager?: STC.TaskManager.TaskManager;
    userManager?: STC.UserManager.UserManager;
    appCore?: STC.AppCore.AppCore;
    apiHost?: STC.ApiHost.ApiHost;
  };
  schema?: { snapshot(): unknown };
  schemaRegistry?: { publicSnapshot(): unknown };
  statefulRegistry?: { snapshot(): unknown };
};

