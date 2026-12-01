# dsh-evidence-gate

Laurel 集合内部模块。随控制中心一起安装与构建，不单独发布。

执行型请求的最后一条用户消息末尾会追加一段固定的验收契约：改了什么、怎么验的、没验到什么。创意型请求逐字节不动，历史消息永不改写，判定失败时原样放行。

- 宿主入口：`lib/index.js`（由 `src/` 生成，`node scripts/build.mjs`）。
- 没有设置页；配置来自模块行，缺省为 `enabled: true`、`appendContract: true`、`locale: zh`、`channel: auto`。
- 不提供客户端半边，因此不出现在控制中心的设置区，只在模块列表里开关。
