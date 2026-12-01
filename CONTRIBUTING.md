# 参与开发

欢迎 Issue 和 PR。这个仓库是「一个控制中心 + 七个模块」的单一开发仓库，每个包独立版本，模块的增删与登记步骤见 [MODULES.md](MODULES.md)。

## 环境

- **Node.js** `^22.19.0 || >=24.0.0`。CI 用 Node 22。
- **pnpm 11.28.3**（根 `package.json` 的 `packageManager` 已指定）。装依赖用
  `pnpm install --frozen-lockfile --ignore-scripts`；`--ignore-scripts` 是为了跳过
  Playwright 的浏览器下载，跑浏览器用例时再单独装。
- **开发与验收以 Windows 原生 + PowerShell 7 为主**，Linux 由 CI 的 `ubuntu-latest`
  作业覆盖。两边都跑同一套用例；依赖符号链接和执行位的断言会自动跳过（见下）。
- **不要只在 WSL / Linux 里跑测试。** 文件名大小写、路径分隔符这些确实需要 Linux 才能发现，
  但反过来 Windows 有一批语义 Linux 根本没有：`rename` 覆盖被打开的文件会 `EPERM`、
  `fsync` 目录会 `EPERM`、NTFS 不保存 POSIX 执行位。只在 Linux 里跑绿，这些一条都测不到。
- **不要**对着你正在使用的 DSH profile 跑 `pnpm install`。开发只在仓库里做；要试装，
  装打包出来的 tgz，或者用一个独立的 profile。
- **目录分层**：建议只在 `<workspace>\source` 放 Git 仓库；`<workspace>\private` 放本机说明和
  启动脚本，`<workspace>\runtime` 放独立测试 DSH 的数据，`<workspace>\builds` 放 tgz、`.lmod`
  和检查报告。外层目录不建 Git 仓库，Windows 与 Linux 不共用 `node_modules` 或构建缓存。

## 常用命令

在 PowerShell 7 里：

```powershell
pnpm install --frozen-lockfile --ignore-scripts
node --test tests/*.test.mjs         # 单元测试，不需要宿主
pnpm run build:client                # 重新生成 lib/client.js
pnpm run build:client:check          # 只比对产物与源码是否一致（CI 用这个）
pnpm run build:particle              # 重新生成粒子文档（需要素材别名表）
pnpm pack --pack-destination builds  # 打安装包
pnpm run check:package               # 检查 builds 里的 tgz 成员（不依赖 Python/Gitleaks）
```

`tests/portability.mjs` 里的两条探测决定哪些断言在这个平台上成立：能不能免提权建
符号链接、文件系统存不存 POSIX 执行位。做不到时对应用例自动 skip，其余照跑 ——
所以 Windows 上不开开发者模式也能得到一条干净的绿色结果。想真的跑到那两条，
开 Windows 开发者模式（或管理员终端），或用 WSL2 / Linux。

## 独立测试 DSH（Windows）

不要拿日常 DSH 的 `%USERPROFILE%\.dsh` 或 `%APPDATA%\@deepseek-ai\dsh-desktop` 做试验。
用独立的目录启动测试实例：

```powershell
$dshHome = Join-Path $env:TEMP 'laurel-test-dsh-home'
$agentsHome = Join-Path $env:TEMP 'laurel-test-agents'
$userData = Join-Path $env:TEMP 'laurel-test-userdata'
New-Item -ItemType Directory -Force -Path $dshHome, $agentsHome, $userData | Out-Null

# 从 DSH 的 shell 工具里启动时，环境里可能带着 ELECTRON_RUN_AS_NODE=1；
# 不清掉的话 Electron 会按 Node 解释参数并直接退出。
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
$env:DSH_HOME = $dshHome
$env:DSH_AGENTS_HOME = $agentsHome
$env:DSH_TELEMETRY_DISABLED = '1'

& '<DSH 安装目录>\DeepSeek Harness.exe' --user-data-dir=$userData
```

- `DSH_HOME` 隔离会话、profile 和模块数据；`DSH_AGENTS_HOME` 隔离共享 AGENTS.md /
  skills；`--user-data-dir` 隔离 Electron 缓存和单实例锁。三个都不同，测试实例才不会
  唤起或写入日常实例。
- 首次启动后确认 `$dshHome\sessions` 是空的（或只有你在测试实例里新建的会话），
  再安装本次构建的 tgz。不要把日常数据库、历史或完整配置复制进去。
- DSH 的 CLI 不允许 `dsh plugin --profile desktop` 改桌面 profile；桌面端请用客户端
  「插件 → 添加插件」安装 tgz。自动化验收可以用独立 profile + 真实 Loader，或直接
  调用测试实例中心自己的 HTTP API（见 `scripts/qa-*.mjs` 的做法）。
- 测试完只关闭测试实例的进程；不要批量结束日常 DSH 的任务。

## 改代码时的约定

- **内置种子与发布输入**：`lib/registry.js`。加模块、改标题在这里登记并保持模块 locale 一致；
  运行时目录可以新增模块，所有新下载模块默认关闭。
- **文案中英双写**：控制中心的 `title`/`desc` 必须与模块 `locale/*.json` 逐字一致，
  客户端面板和宿主原生插件页读的是同一份文案。
- **客户端产物要重建**：改 `lib/client/**` 后跑 `pnpm run build:client`，并确认
  `build:client:check` 通过，别手改 `lib/client.js`。
- **不要引入未声明的运行时 npm 依赖**：根包 `dependencies` 保持 `{}`，模块通过商店独立下载。
  公共库使用目录内的精确依赖；其他代码在构建时内联或使用已验证的宿主服务。
- **数据目录**：一律经 `$DSH_HOME` 解析，不要写死绝对路径。

## 提交前

仓库自带隐私扫描器（零依赖）：

```sh
node .github/privacy-guard/privacy-guard.mjs scan --all --fail-on medium
```

也可以装成本地钩子，提交时自动跑：

```sh
node .github/privacy-guard/privacy-guard.mjs install-hooks --repo .
```

它检查本机用户名与绝对路径、密钥、私钥、邮箱、内网地址、手机号、身份证号。CI 上同样会跑
（`.github/workflows/privacy-guard.yml`）。严格发布检查不读取宽泛 `.privacy-allow` 或按位置冻结的基线；确认为示例时才新增精确的文件／规则／内容哈希例外，并写明理由。真实隐私应移出仓库。

## PR

- 说明改动范围与理由；涉及行为的，写清楚前后差别。
- 附上你实际跑过的命令与结果（`node --test`、`build:client:check`）。
- 一次 PR 只做一件事；模块边界相关的改动请同时更新 [MODULES.md](MODULES.md)。

## 安全

发现安全问题不要开公开 Issue，按 [SECURITY.md](SECURITY.md) 的私密渠道报告。


## 私人资料与发布

- 新克隆后运行 `pnpm run privacy:setup`；钩子不会自动随 Git 克隆安装。
- 具体私有根、源码路径和运行安装记录写到仓库外的项目登记及本机 `AGENTS.local.md`，不写入公开文档。会话原文、截图、原始日志和个人素材保存在仓库外。
- 默认提交钩子扫描 index；推送钩子运行完整发布检查。CI 检查发生在上传之后，不能作为防止首次上传的措施。
- `pnpm run privacy:release` 检查当前源码、Git可达历史、构建一致性、单元测试、真正的 tgz 成员和解包内容；跳过关键文件、未审核的 medium/high 命中或成员异常都会失败。
- 发布检查依赖 Python 3、项目声明的 pnpm 和 Gitleaks。输出目录必须在仓库外；可通过 `LAUREL_RELEASE_OUTPUT` 指定。不要上传整个报告目录，其中包含本机路径和审计身份。
- Windows 上 `python3` 常是应用商店占位程序；`scripts/run-python.mjs` 会依次探测 `py -3`、`python`、`python3`，找不到就明确失败。Gitleaks 请用官方 Windows `gitleaks.exe`，并在当前 PowerShell 会话里指定：

  ```powershell
  $env:GITLEAKS_BIN = '<tools>\gitleaks.exe'
  $env:LAUREL_RELEASE_OUTPUT = '<workspace>\builds\release-check'
  pnpm run privacy:release
  ```

  `GITLEAKS_BIN` 只影响本次进程，不修改全局工具。`pnpm run check:package` 是不需要
  Python/Gitleaks 的快速成员检查，不能替代 `privacy:release`。
- 修改隐私工具后运行 `pnpm run privacy:test`，包括真实 Git 提交／推送和 worktree 反例。扫描通过不能替代新素材的许可审核或截图内容检查。
- 控制中心 tgz、独立模块 `.lmod`、旧版迁移包和版本目录分别构建；发布字节不可原地修改。
  仅模块更新和远端校验的命令见 [模块商店设计](docs/module-store.md)。构建不执行远程发布。
