import type { CoreModule, RootLike } from "./types.js";

import { executionModule } from "./execution-module.js";
import { deterministicModule } from "./deterministic-module.js";
import { deterministicGuards } from "./deterministic-guards.js";
import { appCoreModule } from "./app-core-module.js";
import { projectManagerModule } from "./project-manager-module.js";
import { taskManagerModule } from "./task-manager-module.js";
import { apiHostModule } from "./api-host-module.js";

export const coreModules: CoreModule[] = [
  executionModule,
  deterministicModule,
  deterministicGuards,
  appCoreModule,
  projectManagerModule,
  taskManagerModule,
  apiHostModule
];

export function applyCoreModules(root: RootLike): void {
  if (root.coreModulesInstalled) return;
  for (const m of coreModules) m.apply(root);
  root.coreModulesInstalled = true;
}

export { executionModule } from "./execution-module.js";
export { deterministicModule } from "./deterministic-module.js";
export { deterministicGuards } from "./deterministic-guards.js";
export { appCoreModule, createAppCore } from "./app-core-module.js";
export { projectManagerModule, InMemoryProjectManager } from "./project-manager-module.js";
export { taskManagerModule, InMemoryTaskManager } from "./task-manager-module.js";
export { apiHostModule, InMemoryApiHost } from "./api-host-module.js";

