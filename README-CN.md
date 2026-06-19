# StudyCatch · 简体中文

> 随时收集，持续学习。

[English](./README.md) · 简体中文

把桌面、手机和纸面上的学习碎片，养成你自己的互动式学习项目脑。

```text
Catch anywhere. Learn continuously.
```

StudyCatch 是一个**本地优先、Markdown 优先、可组合 Agent Adapter** 的互动式学习系统。所有学习数据只存在于你显式指定的 workspace 中，绝不上传，绝不联网，绝不调用大模型。

---

## 1. StudyCatch 是什么

StudyCatch 是一个跑在你本机（macOS / Linux / Windows WSL）的命令行学习管理工具。它做的事很简单：

- 把**零散的学习输入**（文字笔记、语音转写、手写照片、PDF/Markdown/TXT 资料等）按 Topic 归档。
- 对每条 Capture 打标签、做 Digest 阶段总结、生成思维导图（Markmap）。
- 用费曼模式（自问自答 + 自我反馈）帮你复习已有材料。
- 让你按自己的节奏设定回顾时间表。
- 所有产出都是纯 Markdown 文件，可被任何编辑器、Git、AI 工具读取。

它不是 SaaS、不是云笔记、不是课程平台。它是你**自己硬盘上的一个学习仓库**，可被你完全控制。

核心命令行入口：

```bash
studycatch --help
studycatch init --workspace <WORKSPACE_ROOT>
studycatch topic create --title "我的学习主题"
studycatch capture add --text "今天看到的一段话"
studycatch digest prepare
studycatch feynman start
```

如果你只想试用、不想全局安装，也可以直接：

```bash
node src/cli.mjs --help
```

---

## 2. StudyCatch 不是什么

为了让你心里有数，先把"它不是什么"说清楚：

```text
StudyCatch 不是云服务         —— 没有服务器，没有同步
StudyCatch 不是 SaaS         —— 没有账号，没有订阅
StudyCatch 不是 App          —— 没有手机端 App，没有桌面 GUI
StudyCatch 不内置大模型      —— 不调用 GPT、Claude、Gemini，不消耗任何 token
StudyCatch 不上传任何数据    —— 没有任何网络请求
StudyCatch 不读取你全盘文件  —— 只读写你显式指定的 workspace
StudyCatch 不读取你的 OPC    —— 不碰 OPC 私有研发目录
StudyCatch 不读取你的 Learning System / Wiki / 私有知识库
StudyCatch 不实现 WorkBuddy / Claude Code / Codex / OpenClaw Adapter
                              —— 这些是 spec-only，由你按需外部组合
StudyCatch 不做小红书 / 微信 / 飞书 挂载
                              —— 平台集成显式不在 v0.1 范围内
```

v0.1 也不内置 PDF / PNG / HTML 渲染器。这些导出格式会返回 `EXPORT_FORMAT_INVALID`，等你后续按需扩展。

---

## 3. 适合谁

适合：

- **自学者 / 终身学习者** —— 想把碎片输入沉淀成结构化学习仓库
- **研究者 / 学生** —— 想把论文、笔记、灵感按主题归档，并定期回顾
- **内容创作者** —— 想把日常灵感、采访、阅读积累整理成可发布素材
- **AI-Augmented 用户** —— 已经在用 WorkBuddy / Claude Code / Codex 等外部 Agent，希望有一个统一的本地学习仓库供这些工具读写
- **隐私敏感用户** —— 不愿意把学习记录上传到任何云服务

不太适合：

- 想要 GUI、移动端 App、多人协作的人（v0.1 不提供）
- 想要 AI 自动整理笔记的人（v0.1 不内置大模型，可由外部 Agent 触发）
- 想要云端同步的人（v0.1 不提供，未来也不会强制云化）

---

## 4. 核心原则

1. **Local-first** —— 数据在你自己机器上，绝不上传
2. **Markdown-first** —— 每条 Capture / Material / Digest 都是 `.md` 文件，可被任何工具读取
3. **Headless-first** —— 命令行是规范接口，GUI 是后续衍生物
4. **User-controlled** —— 标签、文件夹、时间表由你定义，不预设
5. **Source-derived vs. agent-derived must stay distinguishable** —— 你写的和 AI 建议的永远区分开
6. **Handwritten OCR needs review** —— 拍照识别必须人工确认才能进入 Digest
7. **Private learning data never enters the public repository** —— 这是发布前自动扫描强制的
8. **Research Search / Wiki Promotion are deferred** —— v0.1 不做，留给后续版本

---

## 5. 安装方式

### 前置条件

- **Node.js ≥ 20**（在终端运行 `node --version` 检查）。StudyCatch 是 Node.js
  ESM CLI，运行时强制 `MINIMUM_NODE_MAJOR = 20`，Node 18 及以下不支持。
- **一个终端 AI Host**（WorkBuddy、Claude Code CLI、Codex，或任何能起子进程
  的终端 Agent）。StudyCatch 不分发自己的 Host，Core 只暴露 CLI。
- **macOS / Linux / Windows WSL**（Windows 原生未验证）
- **对仓库外的某个 data root 有写权限**。Topics / Captures / Materials /
  Digests / exports 全部存放在该 data root；本仓库本身永远不是 data root。

### 运行时可用性

StudyCatch Core 完全在本地运行。v0.1.1 **没有云组件、没有离线队列、没有
retry/replay 层**。Host（WorkBuddy、Claude Code CLI 等）必须本地在线才能
实时接收消息；Host 离线时能从聊天平台恢复多少内容，取决于该平台的服务端
保留期（通常几小时到几天）。离线可靠性是后续阶段的工作。

### 直接试用（推荐首次用户）

clone 仓库到本地任意位置：

```bash
git clone <your-fork-or-mirror-url> study-catch
cd study-catch
npm install                 # 只会装 yaml@2.9.0，没有其它依赖
```

然后直接用 `node src/cli.mjs` 即可，无需全局安装。

### 全局安装（可选）

如果你希望直接使用 `studycatch` 命令：

```bash
# 在 repo 根目录内执行
npm link
```

撤销：

```bash
npm unlink -g studycatch
```

> 本文档**不**要求你执行 `npm link`。直接 `node src/cli.mjs` 已经足够。

---

## 6. 10 分钟本地 demo

仓库内置一个**纯合成数据**的端到端 demo，跑完整个生命周期，不读写你任何真实数据：

```bash
npm run demo:e2e
```

这个脚本会：

- 在 `/tmp/studycatch-demo-*` 下创建一个临时 workspace
- 用 `demo/synthetic-materials/` 下的合成材料跑完整流程
- 走完 init → topic → capture → material → digest → schedule → feynman → export 全部 20 步
- 把临时 workspace 路径打印出来，你可以打开看看产出的 Markdown 和 Markmap

跑完后想清理：

```bash
npm run demo:e2e -- --cleanup
```

**demo 永远只在 `/tmp` 下读写**。它不会碰你的家目录、不会读你的真实学习资料、不会联网。

---

## 7. 首次创建自己的 workspace

### 步骤 1：选一个 workspace 目录

```bash
# 你可以放在任何位置，例如：
WORKSPACE_ROOT="$HOME/my-studycatch-data"
mkdir -p "$WORKSPACE_ROOT"
```

### 步骤 2：初始化 workspace

```bash
node src/cli.mjs init --workspace "$WORKSPACE_ROOT"
```

或者用环境变量：

```bash
export STUDYCATCH_WORKSPACE="$WORKSPACE_ROOT"
node src/cli.mjs init
```

初始化会在 workspace 下创建如下目录骨架：

```text
<WORKSPACE_ROOT>/
├── topics/                       # 你的学习主题
├── materials/                    # 导入的源资料
├── state/                        # 调度、活跃主题等内部状态
├── reports/                      # Digest 源数据包、导出文件
└── study-catch.config.yaml       # workspace 配置
```

### 步骤 3：跑一遍完整流程

```bash
WS="$WORKSPACE_ROOT"

# 创建主题
node src/cli.mjs topic create --workspace "$WS" --title "我的第一个主题"

# 切换到该主题
node src/cli.mjs topic switch --workspace "$WS" --topic-id <TOPIC_ID>

# 添加一条文字笔记
node src/cli.mjs capture add --workspace "$WS" --text "今天看到的一句话"

# 导入一份 Markdown 资料
node src/cli.mjs material import --workspace "$WS" \
  --material-type markdown \
  --file-path /path/to/your/note.md

# 准备 Digest 源数据
node src/cli.mjs digest prepare --workspace "$WS"

# 生成 Digest
node src/cli.mjs digest create --workspace "$WS" \
  --packet-id <PACKET_ID> \
  --profile topic-summary

# 审批 Digest
node src/cli.mjs digest approve --workspace "$WS" --digest-id <DIGEST_ID>

# 设定回顾时间表
node src/cli.mjs schedule add --workspace "$WS" --cadence daily

# 启动费曼复习
node src/cli.mjs feynman start --workspace "$WS"

# 回答问题
node src/cli.mjs feynman answer --workspace "$WS" \
  --interaction-id <INTERACTION_ID> \
  --text "我的回答"

# 记录自我反馈
node src/cli.mjs feynman feedback --workspace "$WS" \
  --interaction-id <INTERACTION_ID> \
  --text "我哪里讲不清楚"

# 完成费曼回合
node src/cli.mjs feynman complete --workspace "$WS" \
  --interaction-id <INTERACTION_ID>

# 导出
node src/cli.mjs export digest-markdown --workspace "$WS" --digest-id <DIGEST_ID>
node src/cli.mjs export markmap --workspace "$WS" --topic-id <TOPIC_ID>
node src/cli.mjs export feynman-markdown --workspace "$WS" \
  --interaction-id <INTERACTION_ID>
```

> 上面所有 `<...>` 占位符都会由前一步命令打印出来。第一次跑可以慢慢看每一步的输出。

---

## 8. 如何配合 WorkBuddy / Claude / Codex 使用

StudyCatch **本身不内置任何大模型 Adapter**。它的设计意图是：

```text
StudyCatch 是你的本地学习仓库
WorkBuddy / Claude Code / Codex / OpenClaw / 其它 AI 是外部执行入口
你让 AI 读 / 写 StudyCatch workspace 里的 Markdown 文件即可
```

### 典型组合

| 你想做的事 | 你可以让外部 AI 怎么做 |
|---|---|
| 让 AI 帮你总结最近一周的 Capture | 让 AI 读 `<WORKSPACE_ROOT>/topics/<topic>/captures/*.md`，写一个总结 |
| 让 AI 帮你生成 Digest 草稿 | 让 AI 调用 `studycatch digest prepare` 拿到 packet，再写一份 markdown |
| 让 AI 监督你做费曼复习 | 让 AI 调用 `studycatch feynman start`，把它的问题转述给你 |
| 让 AI 帮你打标签 | 让 AI 读 Capture markdown，把建议标签写回 `tags/` 目录 |
| 让 WorkBuddy 帮你从手机收集灵感 | WorkBuddy 把 voice 转写传给 `studycatch capture add --type voice` |

### 边界

StudyCatch v0.1 **不会**：

- 主动调用任何外部 AI API
- 把 workspace 内容上传到任何云端
- 替你执行 AI 调用
- 内置 WorkBuddy / Claude Code / Codex / OpenClaw Adapter 实现

这些都是**显式延后**的，详见 `docs/ADAPTER_MATRIX.md` 和 `docs/FUTURE_COMMERCIAL_INTERFACE_RESERVATION.md`。

---

## 9. 常用命令

完整命令清单见 `docs/COMMAND_CONTRACT.md`。常用的：

```text
studycatch init                       初始化 workspace
studycatch topic create               创建主题
studycatch topic switch               切换活跃主题
studycatch topic list                 列出主题
studycatch capture add                添加 Capture（text/voice/handwritten-photo）
studycatch capture list               列出 Capture
studycatch material import            导入资料（markdown/txt/pdf/image）
studycatch material list              列出资料
studycatch tag add                    添加标签
studycatch tag list                   列出标签
studycatch digest prepare             准备 Digest 源数据包
studycatch digest create              创建 Digest
studycatch digest approve             审批 Digest
studycatch digest list                列出 Digest
studycatch schedule add               添加回顾时间表
studycatch schedule due               查看到期的回顾
studycatch schedule complete          完成回顾
studycatch feynman start              开始费曼回合
studycatch feynman answer             回答
studycatch feynman feedback           记录反馈
studycatch feynman complete           完成回合
studycatch export digest-markdown     导出 Digest 为 Markdown
studycatch export markmap             导出 Topic 为 Markmap
studycatch export feynman-markdown    导出费曼回合为 Markdown
studycatch doctor                     体检 workspace
```

每个命令的详细参数请运行：

```bash
studycatch <command> --help
```

---

## 10. Markdown / Markmap 导出

v0.1 支持的导出格式：

| 命令 | 输出 | 说明 |
|---|---|---|
| `export digest-markdown` | `.md` 文件 | 阶段总结，包含 observations / hypotheses / questions / agent_suggestions / next_actions |
| `export markmap` | `.md`（兼容 markmap.js） | 主题级思维导图源，可在 [markmap.js.org](https://markmap.js.org/repl) 直接渲染 |
| `export feynman-markdown` | `.md` 文件 | 费曼回合完整记录（问题/回答/反馈/总结） |

> **markmap 永远是 shareable-safe**：`private_notes` 字段不会被写入 markmap 导出，这是发布前自动扫描强制的契约。

未来会支持但 v0.1 暂不实现：

```text
PDF 导出    → 返回 EXPORT_FORMAT_INVALID
PNG 导出    → 返回 EXPORT_FORMAT_INVALID
HTML 导出   → 返回 EXPORT_FORMAT_INVALID
DOCX 导出   → 返回 EXPORT_FORMAT_INVALID
```

如果你需要这些格式，可以：

1. 用任何 Markdown → PDF / HTML 工具（如 pandoc）转换 `.md` 文件
2. 在你的 AI 工具中让 Agent 直接读 `.md` 并按需渲染

---

## 11. 隐私与本地数据边界

StudyCatch 的隐私承诺是**结构性**的，靠代码边界和发布前扫描强制，不是嘴上说说：

```text
1. 不联网              —— src/ 下没有任何 fetch / http / https 调用
                        发布前 release-scan 自动扫描强制
2. 不调用大模型         —— src/ 下没有任何 OpenAI / Anthropic / Gemini SDK
                        发布前 release-scan 自动扫描强制
3. 不读取全盘           —— 只读写你显式指定的 workspace
4. 不读取 OPC           —— 见下一节
5. 不读取 Learning System / Wiki / 私有知识库
6. 不读取真实学习资料   —— 仓库内只有 demo/synthetic-materials/ 合成材料
7. 不上传任何字节       —— 没有任何出站网络代码
8. 不安装定时器         —— 没有 cron / launchd / setInterval
9. 你的 workspace 数据 100% 在你自己手里
```

你随时可以用任何文件工具（Finder / `ls` / VS Code）查看 workspace 内容，确认 StudyCatch 没有偷藏什么。

### 验证清单

```bash
# 1. 仓库里没有任何 forbidden pattern
npm run scan:privacy      # 必须 exit 0
npm run scan:release      # 必须 exit 0

# 2. fresh-clone 用户首次体验
npm run check:fresh-clone # 必须 RESULT: PASS
```

---

## 12. 不会读取 OPC / Learning System / 私有 wiki 的说明

很多用户会问："StudyCatch 会不会偷偷读我电脑里的其它东西？"

**不会。** 具体说明：

```text
StudyCatch 不读取你的 OPC 私有研发目录
StudyCatch 不读取你的 OPC Learning System / Wiki / 私有知识库
StudyCatch 不读取你的 OPC Research&Development 私有项目
StudyCatch 不读取你的私有学习循环原型 workspace
StudyCatch 不读取任何外部 Wiki / LLM 工具的本地数据
StudyCatch 不读取你的浏览器历史、通讯录、相册、iCloud
```

**它只读写你显式指定的 workspace**：

```bash
# 通过 --workspace 参数
studycatch init --workspace <WORKSPACE_ROOT>

# 或通过 --config 参数指定的 yaml 文件中的 data_root
studycatch init --config /path/to/study-catch.config.yaml

# 或通过环境变量
export STUDYCATCH_WORKSPACE=<WORKSPACE_ROOT>
studycatch init
```

任何 workspace 路径之外的文件，StudyCatch 都**不会**触碰。

### 这一切是靠什么保证的？

- **代码层**：所有文件操作都经过一个统一的 wrapper，强制限定在 workspace data_root 之内
- **测试层**：`npm test` 包含 path-traversal 防御测试
- **扫描层**：发布前 `scan:privacy` 和 `scan:release` 自动检查 forbidden pattern
- **fresh-clone 层**：`check:fresh-clone` 模拟公开用户首次 clone 后跑完整 release gate

---

## 13. 常见问题 FAQ

### Q1：StudyCatch 是免费的吗？

是。Apache-2.0 开源，永久免费。未来不会有"Pro 版"或"订阅版"。

### Q2：我没有 Node.js，能用吗？

不能直接用。需要先装 Node.js ≥ 20。如果你不想装 Node，可以让外部 AI（如 Claude Code、Codex）替你跑 StudyCatch 命令，但它们也需要 Node 环境。

### Q3：我有手机端吗？

v0.1 没有。手机端"低摩擦学习入口"的设计是 WorkBuddy Adapter 的职责，但 WorkBuddy Adapter 实现显式不在 v0.1 范围内。

### Q4：我可以把 workspace 放在 iCloud / Dropbox / 坚果云里吗？

可以。StudyCatch 只读写文件，不关心文件在哪个目录。但你要自己承担云同步带来的冲突风险（建议把 workspace 加入 `.gitignore` 后用 Git 管理，而不是用云盘）。

### Q5：StudyCatch 会把我的学习数据拿去训练模型吗？

**永远不会**。原因有二：
1. v0.1 不内置任何大模型，没有调用任何 AI API
2. v0.1 不联网，连上传一个字节的能力都没有

### Q6：我想让 AI 帮我整理 Capture，怎么做？

StudyCatch 不内置 AI。你可以：
- 让外部 AI（Claude Code / Codex / WorkBuddy）读 workspace 里的 `.md` 文件，自己整理后再让 Studycatch 接收
- 或等你自己实现一个 Adapter（v0.1 不提供）

### Q7：我的数据丢了怎么办？

你的 workspace 是普通文件夹。备份策略你自己决定：
- 推荐用 Git 管理（workspace 里都是 Markdown）
- 或用 rsync / 时间机器定期备份
- StudyCatch 不内置云同步，未来也不会强制云化

### Q8：我可以贡献代码吗？

可以，见第 14 节。

---

## 14. 开发者 / 贡献说明

### 本地开发

```bash
git clone <your-fork-url>
cd study-catch
npm install                  # 只装 yaml@2.9.0
npm test                     # 必须全绿
npm run scan:privacy         # 必须 exit 0
npm run scan:release         # 必须 exit 0
npm run check:fresh-clone    # 必须 RESULT: PASS
```

### 提交前必跑的 gate

```bash
npm run test:release-scan    # Phase 6F.1A forbidden-dir 覆盖测试
npm run test:review-loop     # Review Loop 测试
npm run test:feynman-export  # 费曼导出测试
npm test                     # 全量
npm run demo:e2e             # 端到端 demo
npm run scan:privacy         # 隐私扫描
npm run scan:release         # 发布扫描
npm run check:fresh-clone    # fresh-clone 模拟
```

### 冻结 Runtime

以下目录在 v0.1 release window 内**禁止修改**：

```text
src/capture/
src/material/
src/tag/
src/digest/
src/schedule/
src/feynman/
src/export/
```

如果你需要修改这些目录，请先开 issue 讨论。

### 添加新功能

新功能必须：
- 不引入新依赖（除非经过 architecture review）
- 不在 `src/` 下调用网络 / 大模型 / 定时器 / 消息发送
- 通过 `scan:privacy` 和 `scan:release`
- 不读取 workspace 外的任何文件
- 不修改冻结 Runtime

### 边界测试

所有新增测试必须：
- 使用 `/tmp` 合成数据
- 不读取真实学习资料
- 不读取任何私有目录（OPC / Learning System / Research&Development / 私有学习循环原型 / Wiki / LLM）

---

## 15. License

StudyCatch 以 **Apache License 2.0** 开源。

```text
Copyright 2026 Havis Huang

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0
```

完整 license 文本见仓库根目录的 `LICENSE` 文件。

没有商业附加条款，没有 source-available 限制，没有 Apache-2.0 之外的任何额外限制。

---

## 相关文档

- [English README](./README.md)
- [`SKILL.md`](./SKILL.md) —— 把 StudyCatch 当 Skill 使用
- [`docs/RELEASE_CHECKLIST.md`](./docs/RELEASE_CHECKLIST.md) —— 发布 gate 清单
- [`docs/STANDALONE_REPO_EXTRACTION.md`](./docs/STANDALONE_REPO_EXTRACTION.md) —— 独立 repo 抽离流程
- [`docs/DEMO_STORYBOARD.md`](./docs/DEMO_STORYBOARD.md) —— demo 故事板
- [`docs/COMMAND_CONTRACT.md`](./docs/COMMAND_CONTRACT.md) —— 完整命令契约
- [`docs/PRIVACY_BOUNDARY.md`](./docs/PRIVACY_BOUNDARY.md) —— 隐私边界设计
- [`docs/ADAPTER_MATRIX.md`](./docs/ADAPTER_MATRIX.md) —— Adapter 矩阵

---

> 反馈、issue、PR 都欢迎。请先读 `docs/RELEASE_CHECKLIST.md` 第 H 节（Boundary Compliance）和第 I 节（Frozen Runtime Discipline）再开工。
