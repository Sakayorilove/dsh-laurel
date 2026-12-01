# dsh-prompt-forge

Laurel 集合内部模块。随控制中心一起安装与构建，不单独发布。

输入框旁的草稿锻造台：把一段草稿按模板改写或重组，产出逐条可接受/拒绝的修改，带撤销记录与
原稿保留；模板与绑定存在 `<DSH_HOME>/prompt-forge/`，不写进版本槽。

- 宿主入口 `lib/index.js`，提供 `promptForge` 服务与 `forge` 命令；客户端 `lib/client.js`
  在输入框左侧与底部、设置页各挂一个入口。
- 由 `src/` 生成：`node scripts/build-forge.mjs`，`--check` 只校验产物。
- 配置来自模块行（`enabled`、`locale`、`mode`、`autoBind`、`keepOriginals`、`channel` 等），
  模块挂载时不传 config，因此使用 `src/schema.js` 的默认值。
