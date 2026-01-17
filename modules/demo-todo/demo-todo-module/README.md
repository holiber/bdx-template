# @bdx/demo-todo-module

In-memory demo Todo module built on `@bdx/stc-components`.

It manages:
- projects (via STC `projectManager`)
- todos (via STC `taskManager`, stored as tasks with `taskType="demo-todo"`)

## Run via uni-cli (interactive)

Build first:

```bash
pnpm -C modules/stc/stc-components build
pnpm -C modules/demo-todo/demo-todo-module build
pnpm -C modules/cli/uni-cli build
```

Run:

```bash
node modules/cli/uni-cli/dist/index.js --interactive --app @bdx/demo-todo-module
```

Examples:

```text
/api demoTodo.createProject {"title":"My project","tags":["work"]}
/api demoTodo.setActiveProject {"id":"<projectId>"}
/api demoTodo.createTodo {"title":"Buy milk"}
/api demoTodo.listTodos {"projectId":"<projectId>"}
/api demoTodo.queueTodo {"id":"<todoId>"}
```

