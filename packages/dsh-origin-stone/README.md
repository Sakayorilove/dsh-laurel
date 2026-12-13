# dsh-origin-stone

Laurel 集合内部模块。通过控制中心安装和更新；随控制中心一起构建，不单独发布。

源石保存「有依据的经历」：带来源的会话记录、任务接续、可修订的认识与方法。它把记忆与当前会话
上下文放在同一个数据仓里。

- 宿主入口 `lib/index.mjs`：提供 `sakayoriloveOriginStone` 服务、`dsh_origin_stone` 工具
  （knowledge / search / read / propose / task / checkpoint / recall / skill 等动作）、
  系统提示里的记忆合同，以及 `/api/plugins/sakayorilove-origin-stone` 管理端点。
- 客户端 `lib/client.js`：右侧栏原生标签、监控浮层、会话用量视图与设置分区。
- 数据在 `<DSH_HOME>/origin-stone`（SQLite 仓）；启停与卸载不删除数据。
- 上下文：包装宿主的原生 compaction 服务抑制自动压缩，压缩规划与原文回读由源石自己的
  上下文工具完成；不替换宿主 provider，不另配模型密钥。
- 依赖宿主共享包 `@deepseek-ai/schemastery` 与 `@deepseek-ai/dsh-compaction-basic`，
  安装时不执行 npm。
- 客户端只 `require('react')` 与 `require('react-dom')`。
