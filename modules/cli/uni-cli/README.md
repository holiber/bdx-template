# @bdx/uni-cli

Universal minimal CLI for STC apps.

## Interactive mode

Runs a slash-command REPL and keeps the process alive until you exit with **Ctrl+C**.

### Usage

Build first:

```bash
pnpm -C modules/cli/uni-cli build
```

Run:

```bash
node modules/cli/uni-cli/dist/index.js --interactive --app <module-specifier>
```

`--app` must be either:
- a module whose **default export** is a Workbench `ModuleRef` (has `activate()`), or
- a module exporting `createApp()` that returns an activated app instance.

Examples:

```bash
node modules/cli/uni-cli/dist/index.js --interactive --app ./path/to/my-app.js
node modules/cli/uni-cli/dist/index.js --interactive --app @my-scope/my-app
```

## Slash commands

### `/api <method> <json>`

Calls `app.runAPICommand(method, input)` where `input` is parsed from JSON.

Example:

```text
/api issueTracker.getTasks {"q":"search text"}
```

### `/help`

Prints help.

