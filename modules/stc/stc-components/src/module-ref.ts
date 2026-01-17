import type { ModuleRef, RootCtx } from "./workbench.js";

/**
 * Branding symbol for Workbench module refs.
 *
 * Kept in a standalone module to avoid ESM circular import issues between
 * workbench <-> core-modules.
 */
export const WB_REF = Symbol("wb.moduleRef");

export function coreModuleRef(setup: (root: RootCtx) => void): ModuleRef<{}> {
  return {
    [WB_REF]: true,
    setupAsRootModule: setup,
    activate() {
      throw new Error("Core module ref cannot be activated directly");
    },
  } as any;
}

