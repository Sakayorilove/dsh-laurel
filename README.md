# Laurel 套件

Laurel 是 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的一套模块化扩展：一个控制中心，加八个可各自安装、启停、更新的功能模块——通知、源石（记忆与上下文）、自动继续、长等待看门狗、验收契约、草稿锻造台、侧栏浏览器、思考滚动窗。先装控制中心，再在模块列表里按需下载；模块彼此独立，配置与数据在更新、重装后保留。

当前版本 **1.10.2**，是 Laurel 的首次开源发布。控制中心和模块分别检测更新：启动后检查，此后每六小时检查，也可手动检查。发现更新时显示常驻提示，点击进入「模块商店与更新」。模块支持独立更新、回退与卸载，保留既有配置和数据；控制中心更新成功后需要完全退出并重新打开 DSH。

## 八个模块

| 模块 | 出厂 | 做什么 |
|---|---|---|
| **Laurel 通知** | 关 | 你不在窗口前时，提问、审批、完成各推一条系统通知 |
| **源石** | 关 | 有来源的经历、任务接续与可修订经验；同一个数据仓承担记忆与上下文 |
| **自动继续** | 关 | 超时或网络报错中断后自动续跑，可限定生效时段；有推荐项时替你选 |
| **长等待看门狗** | 关 | 按 CPU、输出、进度三条硬信号判断卡死：等待类工具到点收束，长命令只告警 |
| **验收契约** | 关 | 执行型请求末尾追加「改了什么 / 怎么验的 / 没验到什么」，创意型请求不动 |
| **草稿锻造台** | 关 | 把输入框里的草稿按模板改写或重组，逐条接受或拒绝，保留原稿与撤销记录 |
| **侧栏浏览器** | 关 | 右侧栏里可被 Agent 操作的浏览器：打开、快照、点击、输入、截图与标注 |
| **思考滚动窗** | 关 | 把「思考」收成限高滚动窗：渐变淡出、流式贴底、结束收起 |

模块之间互不依赖。源石同时负责记忆与当前会话的上下文。

## 界面 0.6「基石」

控制中心使用 **0.6 基石**设计，包含 1600×900 舞台、视频人物背景、左侧模块目录和右侧悬停详情浮层。16:9 舞台在控制中心面板内自动等比缩放并居中，DSH 外壳保持原比例。DSH 设置中的 Laurel 页面也可以浏览、下载、启停、卸载模块并检查更新。Harness 外壳随原生日夜模式切换，可调整侧栏印纹、选中颜色与强调色外发光。

原生设置里的「Laurel」和控制中心打开同一个「UI 设置」。窗口可居中显示，也可悬浮、拖动和拉伸。调整时实时预览，点「保存」写入配置。功能模块继续由控制中心管理。

0.1 集成工业 / 0.2 丹青入境 / 0.5 原初工业与祀（含四套流墨、丹青纸与粒子）已移除；旧主题 id 即使仍写在配置里，读写时一律归一为 0.6，不再有第二套外壳。

「壁纸与阴影」支持全局或分栏壁纸，以及侧栏边缘和会话顶栏阴影。「输入框」支持独立的底色、不透明度、背景模糊、描边、外发光和整框阴影。配色及输入框外观可分日夜保存，由 Harness 原生模式决定当前显示。

「样式分享」支持复制分享码或下载 JSON。粘贴分享码或选择文件可以实时预览，点击「保存」后应用。壁纸图片留在本机。

界面不播放声音：0.6 没有音效、音乐或音量设置，随包素材只含画面资源。

## 安装

前提：Node.js `^22.19.0 || >=24.0.0`；当前源码声明兼容 Harness **0.2.1-rc.5 / 0.2.2-rc.1 / 0.2.2-rc.3 / 0.2.2-rc.5**，其他版本需先验证。发行包实际适配哪些宿主以目录里的 `hostVersions` 为准；自己从当前源码构建的包包含当前清单。

**方式一：客户端原生插件页（推荐）**

安装 tgz 可从 Release 获取，也可自行构建打包：

```sh
npx --yes pnpm@11.28.3 install --frozen-lockfile --ignore-scripts
npx --yes pnpm@11.28.3 run build:client
npx --yes pnpm@11.28.3 pack          # 得到 laurel-center-1.10.2.tgz
```

然后在 Harness 里「插件 → 添加插件 → 安装第三方插件」，选这个 tgz，装完**完全退出**（含托盘）再打开。

**方式二：命令行装进 profile**

```sh
cd ~/.dsh/profiles/desktop          # Windows: %USERPROFILE%\.dsh\profiles\desktop
pnpm add "file:/绝对路径/laurel-center-1.10.2.tgz"
```

装完同样要完全退出再打开。不要用比客户端更新的 pnpm 大版本，那可能重写整个 profile 的 lockfile。

## 模块商店与更新

打开控制中心的「模块商店与更新」，可以查看已装版本、适配版本、安装、更新、回退或卸载模块。正在执行任务时拒绝代码变更，等任务结束再操作。下载失败或校验失败保留原版本；断网时已安装模块仍可使用，新增安装与更新需重新检查成功。卸载保留用户数据和代码缓存，便于重新安装。

仅使用 Laurel 官方目录与固定 GitHub Release 包，当前不支持第三方商店源。候选目录中的未发布版本不提供安装按钮；维护者完成发布物上传、远端哈希校验和目录发布后，公众才能下载安装。架构、首次迁移与发布流程见 [模块商店设计](docs/module-store.md)。

## 数据存在哪

下载代码、安装记录和新模块开关位于当前 `<profile>/.laurel-modules/`；它们不跟随控制中心包的覆盖而丢失。每个模块在 `$DSH_HOME` 下各有自己的目录（默认 `~/.dsh`）：`laurel/`、`laurel-continue/`、`liveness-guard.log`、`laurel-reasoning-scroll/`、`prompt-forge/`、`agent-browser/`、`origin-stone/`、`laurel-center/`。这些目录用于本机存储；可选模型功能可能通过宿主把相关正文交给所选 provider，详见 [SECURITY.md](SECURITY.md)。

## 外观素材

控制中心 0.6 的外观随包提供：视频人物背景、侧栏印纹、贴图、图标与字体都在 `lib/client/center-v06/assets/`，按内容 hash 白名单读取，装好即完整。中英文字体是 Saira 与 Noto Sans SC 的子集，均为 SIL OFL。

接口只允许白名单内、hash 匹配的 GET/HEAD，不提供任意文件访问。

## 目录结构

```text
.
├── package.json          # laurel-center：唯一挂进 profile 的包
├── cordis.patch.yml      # 总闸：只插「控制中心」一行，模块由它在运行时挂载
├── lib/                  # 控制中心宿主半边 + 客户端半边（client/ 是源码，client.js 是产物）
├── packages/             # 八个模块，各自独立版本
│   ├── laurel/                     # 通知
│   ├── dsh-origin-stone/           # 源石（记忆 + 上下文）
│   ├── laurel-continue/            # 自动继续
│   ├── dsh-liveness-guard/         # 长等待看门狗
│   ├── dsh-evidence-gate/          # 验收契约
│   ├── dsh-prompt-forge/           # 草稿锻造台
│   ├── dsh-agent-browser/          # 侧栏浏览器
│   └── laurel-reasoning-scroll/    # 思考滚动窗
├── locale/               # 控制中心的中英文案
├── scripts/              # 构建与产物一致性检查
└── tests/                # 回归测试
```

内置模块元数据和构建输入由 `lib/registry.js` 登记，运行时以通过校验的官方目录为准；模块级说明见 [MODULES.md](MODULES.md)。

## 开发

开发和验收以 **Windows 原生 + PowerShell 7** 为主。使用仓库声明的 pnpm 11.28.3：

```powershell
pnpm install --frozen-lockfile --ignore-scripts
node --test tests/*.test.mjs
pnpm run build:client:check       # 客户端产物与源码是否一致
pnpm run check:package            # 检查 pnpm pack 生成的 tgz 成员（默认 builds）
```

Linux 由 CI 用同一套源码跑单元测试、产物一致性和安装包成员检查；需要本地复现时再用
WSL2 的独立副本，不要把主开发目录搬进去。

`tests/portability.mjs` 会探测平台能力：需要符号链接或 POSIX 执行位的用例在做不到的
平台上自动跳过，Windows 不开开发者模式也能跑出干净结果。想真的跑到它们，用 WSL2 /
Linux，或在 Windows 上开启开发者模式。

环境约定、隔离测试 DSH 和提交流程见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 许可

代码采用 MIT，见 [LICENSE](LICENSE)。第三方依赖与字体的归属见 [THIRD-PARTY.md](THIRD-PARTY.md)。

可选的外观素材不属于本项目代码的 MIT 许可范围，也不随本仓库再分发。
