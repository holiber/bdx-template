<pre>
bdx-template/
  modules/                                  # Feature folders: portable modules (package + docs colocated)
    stc/
      stc-types/                            # @bdx/stc-types — declaration-only types (only .d.ts files)
        src/
          index.d.ts                        # main type exports
          ...
        package.json
        tsconfig.json                       # optional: typecheck / d.ts.map generation

      stc-components/                       # @bdx/stc-components — isomorphic implementations (browser + node)
        src/
          index.ts
          ...
        dist/                               # build output: JS + sourcemaps + d.ts (+ d.ts.map)
        package.json
        tsconfig.json

      stc-node/                             # @bdx/stc-node — node-only adapters (fs, node transports)
        src/
          index.ts
          ...
        dist/
        package.json
        tsconfig.json

    demo-todo/
      demo-todo-module/                     # @bdx/demo-todo-module — embeddable Todo feature (logic + React UI entry)
        src/
          index.ts                          # module entry / registration
        dist/
        package.json                        # exports: "." and "./ui"
        tsconfig.json

    cli/
      uni-cli/                              # universal minimal CLI (single entry, schema-driven)
        src/
          index.ts                          # CLI entry (builds commands from getApiSchema)
        dist/
        package.json                        # defines "bin" (for local exec now; for real npx later when published)
        tsconfig.json

    test-utils/                             # @bdx/test-utils — shared testing helpers (userSleep, scenario helpers)
      src/
        index.ts
        scenario/
          cli.ts
          web.ts
      package.json
      tsconfig.json

    configs/                                # shared configs as packages (can be reused across repos)
      tsconfig/
        base.json
        node.json
        browser.json
        react.json
        package.json
      eslint/
        index.js
        package.json
      prettier/
        index.cjs
        package.json

  apps/
    demo-todo-web/                          # Vite + React demo app (mobile-friendly shadcn/ui)
      src/
        app.tsx                             # top-level shell + tabs
        tabs/
          todo.tsx                          # embeds @bdx/demo-todo-module/ui
          web-cli.tsx                       # optional: “web CLI” tab
      index.html
      vite.config.ts
      tailwind.config.ts
      postcss.config.cjs
      package.json
      tsconfig.json

  tests/                                    # Feature-first tests: scale-friendly when adding more modules
    demo-todo/                              # Feature: demo-todo (module + web app + CLI UX)
      unit/
        crud.unit.test.ts                   # CRUD unit tests (pure logic, no external services)
      e2e/
        web.e2e.test.ts                     # Playwright E2E (internal only, no secrets)
      scenario/
        web.scenario.test.ts                # Web scenario test (smoke/userlike)
        cli.scenario.test.ts                # CLI scenario test (smoke/userlike)
      integration/                          # Gated external-services tests for this feature (placeholders initially)
        unit.integration.test.ts            # unit-style integration (real external services)
        e2e.integration.e2e.test.ts         # e2e integration (real flow + external services)
        scenario.integration.scenario.test.ts # scenario integration (real user flows + external services)

    stc/                                    # Feature: STC platform (optional now, useful later)
      unit/
        stc-components.unit.test.ts         # example unit test file (optional)
      integration/
        unit.integration.test.ts            # placeholder gated integration test (optional)

    README.md                               # Testing Strategy overview (paths + commands mapping)

  scripts/
    run-scenarios.mjs                       # scenario runner (smoke/userlike, web/cli, integration gating)
    ensure-env.mjs                          # validates secrets for integration suites
    build.mjs                               # optional build orchestration (or turbo)

  bootstrap/
    bootstrap.js                            # initializes repo (deps, tooling, first build/test, optional git hooks)
    unbootstrap.js                          # reverts bootstrap side effects (cleanup/reset)

  docs/
    ARCHITECTURE.md                         # architecture + repository tree

    generated/
      README.md                             # generated artifacts rules (kept as README for folder view)
    research/
      README.md
    policies/
      index.md                             # unified repo rules for AI agents
    tasks/
      README.md                             # AI agents attach task execution logs here

  .github/
    workflows/

  .cache/                                   # temporary logs/artifacts (gitignored)

  artifacts/                                # recorded userlike videos (usually gitignored)
    user-style-e2e/
      web/
      cli/

  AGENTS.md                                 # instructions for AI agents (repo conventions, commands, policies)
  CONTRIBUTING.md                           # contribution guide
  LICENSE                                   # license file
  README.md                                 # repo overview + quickstart

  package.json                              # root scripts (build/test/test:integration etc.)
  pnpm-workspace.yaml
  turbo.json                                # optional caching/task graph
  tsconfig.json                             # root references aggregator (if using tsc -b)
  eslint.config.js
  prettier.config.cjs
  vitest.workspace.ts
  playwright.config.ts
  .gitignore

</pre>