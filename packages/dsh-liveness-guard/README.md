# dsh-liveness-guard

Laurel 集合内部模块。随控制中心一起安装与构建，不单独发布。

长等待的客观存活看门狗：对等待类工具（`wait_agent`、`job_output`、`workflow`）按
CPU / 输出 / 进度三条硬信号判断是否真的卡死，到上限就收束；对长命令类工具
（`pwsh`、`terminal_send`）只告警、不误杀。判定结果会作为工具结果里的可见文本
通报给会话里的模型。

- 宿主只有入口 `lib/index.mjs`，没有客户端半边，也没有设置页。
- 模块由控制中心挂载，不传 config，因此使用 `lib/config.mjs` 里的保守默认值：
  `idleMs: 45000`、`clampMs: 600000`、`waitClampMs: 60000`、侧边模型复判关闭。
- 依赖宿主提供的 `@deepseek-ai/schemastery`（DSH 的共享包），不在安装时执行 npm。
- 数据只有一个可选日志 `<DSH_HOME>/liveness-guard.log`，仅在 `debug` 或
  `LIVENESS_GUARD_TRACE=1` 时写入。
