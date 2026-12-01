# dsh-agent-browser

Laurel 集合内部模块。随控制中心一起安装与构建，不单独发布。

右侧栏里的浏览器：Agent 用一组 Playwright-MCP 风格的页面工具操作一个租借的
Electron `<webview>`，页面留在侧栏里，会话继续往下跑。

- 宿主入口 `lib/index.mjs`：提供 `/agent-browser/api` 前缀路由与 18 个 `browser_*` 工具
  （状态、标签页、打开/切换/关闭、导航、快照、点击、输入、按键、滚动、等待、求值、截图、
  标注、本地静态服务、本地文件预览）。
- 客户端 `lib/client.js`：注册右侧栏标签类型 `agent-browser`、标签面板座位与标注动作。
- 截图落在 `<DSH_HOME>/agent-browser/shots/`；没有设置页，配置由工具参数给出。
- 无运行时 npm 依赖：宿主只用 Node 内置，客户端只 `require('react')`。
- 测试：`node --test test/*.test.mjs`（客户端在 `vm` 沙箱里加载，不启动 Electron）。
