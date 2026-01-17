import { executionModule } from "./execution-module.js";
import { deterministicModule } from "./deterministic-module.js";
import { deterministicGuards } from "./deterministic-guards.js";
import { appCoreModule } from "./app-core-module.js";
import { userManagerModule } from "./user-manager-module.js";
import { projectManagerModule } from "./project-manager-module.js";
import { taskManagerModule } from "./task-manager-module.js";
import { apiHostModule } from "./api-host-module.js";

export const coreModules = [
  executionModule,
  deterministicModule,
  deterministicGuards,
  appCoreModule,
  userManagerModule,
  projectManagerModule,
  taskManagerModule,
  apiHostModule
];

export { executionModule } from "./execution-module.js";
export { deterministicModule } from "./deterministic-module.js";
export { deterministicGuards } from "./deterministic-guards.js";
export { appCoreModule, createAppCore } from "./app-core-module.js";
export { userManagerModule, InMemoryUserManager } from "./user-manager-module.js";
export { projectManagerModule, InMemoryProjectManager } from "./project-manager-module.js";
export { taskManagerModule, InMemoryTaskManager } from "./task-manager-module.js";
export { apiHostModule, InMemoryApiHost } from "./api-host-module.js";

