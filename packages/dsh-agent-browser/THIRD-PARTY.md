# Third-party notices · dsh-agent-browser

本模块代码为 MIT。实现时参考了以下 MIT 项目的结构与 API 用法；没有内嵌其源码，
对它们的使用只发生在类型与调用契约层面。

## @deepseek-ai/dsh-client-ui-sidebar-browser

- 来源：DeepSeek Harness 自带包（MIT）。
- 用途：右侧栏浏览器标签类型的注册方式、`<webview>` 的 lease / `partition` /
  `about:blank#<lease>` 门禁写法、`keepMounted`、`sidebar.right.pane.tab` 座位契约，
  以及 `ctx.sidebarRightTabs.register` / `ctx.sidebarRight.openTab` /
  `ctx.layout.openRightbar` 的调用形态。

## oh-my-dsh · deepseek-workbench

- 来源：oh-my-dsh 插件集里的 `deepseek-workbench`（MIT）。
- 用途：早期 webview 适配层与打包脚本的思路参考；本模块最终采用手写
  `__ModuleLoader__` 工厂（与 DSH 官方模板同款），未使用其构建链。

## 其他

- 工具命名与参数语义对齐 `@playwright/mcp`（Apache-2.0）：只借名字与语义，不含其代码，
  也不走 CDP。
