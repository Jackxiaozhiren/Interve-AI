# Interve AI

**开源的零订阅自托管平台：多模态实战能力仿真 + Agentic 评估引擎，执行发生在浏览器里。**

Interve AI 最初是一个面试训练工具。现在它是一个**声明式场景包引擎**：同一套浏览器真沙盒、白板、语音、Agentic 协作陷阱与证据化 Rubric，靠 JSON 内容驱动四个领域的实战演练——技术与数据、量化与金融、商业与咨询、学术与研究答辩。新增一个领域是内容 PR，不是分叉代码。

每个分数都带着它来自的那句原话、置信度，以及下一次可以照着做的动作。不从面部、语气或性格里推断任何东西。

> **使用边界**：仅用于练习与能力评估，永远不做招聘筛选、淘汰工具或对人的自动评判。不做受保护属性推断，不参与雇佣决策。

---

## 差异点

| | |
|---|---|
| **引擎与领域解耦** | 场景包 = 元数据 + 场景。新增一个行业领域是 JSON PR，不用改产品代码。 |
| **代码在浏览器里真跑** | DuckDB-Wasm 执行 SQL、Pyodide 执行 Python，各自跑在 Web Worker 里。没有服务端往返，代码不离开标签页。 |
| **被评估的是"你怎么用 AI"** | Agentic 模式给候选人一个自信但错误的 Copilot。评分看的是你有没有抓出问题，而不是你能不能背得比它多。 |
| **评分被证据约束** | 没有本场转录中的原话就不能打分；证据不足是合法的弃评结果。 |
| **真的零订阅** | `docker compose -f docker-compose.opensource.yml up` 配本地 Ollama。不需要 Supabase、不需要 Stripe、没有席位费。 |
| **评测榜公开可复现** | 陷阱分类、完整提示词与确定性打分器都在仓库里；没有真实运行就不出现分数。 |

## 四个场景包，一套引擎

共 61 个场景。每个都有真实决策背景、样本数据、隐蔽失效模式、Staff 级重写与一个 Copilot 陷阱。

| 场景包 | domain | 场景数 | 练什么 | 启用的工具 |
|---|---|---|---|---|
| **技术与数据** | `tech-data` | 52 | 指标异动、A/B 设计、因果混杂、排序与 LLM 系统、SWE 设计、研究生级科研答辩 | SQL · Python · 白板 · 语音 · Agentic |
| **量化与金融** | `quant-finance` | 3 | 对冲腿是唯一流动性来源时的期望损失、藏在不可成交隔夜跳空里的 alpha、冻结在过期校准上的 IFRS 9 拨备 | Python · SQL · 白板 · 语音 · Agentic |
| **商业与咨询** | `business-strategy` | 3 | 用问卷意图建模的涨价、掩盖渠道衰退的混合 CAC、在泄漏 GMV 基数上提的 take rate | SQL · Python · 白板 · 语音 · Agentic |
| **学术与研究答辩** | `research-defense` | 3 | 落在种子方差内的消融、41 次提交选出的 SOTA、既不满足功效也不满足多重比较的 p 值 | Python · 白板 · 语音 · Agentic |

原有 52 个场景保留四条校准评分道（`ds-strategy`、`ml-ai-systems`、`quant-stats`、`swe-grad`）与"每道 13 个"的结构，历史会话与报告不会解析到另一套标准。三个新包各自使用 `content/rubrics/` 下的领域 Rubric——商业案例不会用量化风险维度打分。

在 `/cases` 按场景包 / 评分道 / 难度 / 公司风格筛选，或在 `/demo` 免费沙盒里直接打开一个。

## 引擎

**浏览器执行。** `src/lib/sandbox/` 在独立 Web Worker 中运行 DuckDB-Wasm 与 Pyodide，引擎在第一次点 Run 时才从静态 worker 加载，从不进入页面 chunk——所以首页、`/cases` 与所有非编码页面打包体积与引入沙盒前一致。单次运行有硬上限：超时直接终止 worker 并重建。没有 Wasm、CDN 被 CSP 拒绝、离线 CI：调用方拿到 `unavailable` 并回落到结构化校验器，断网不会让候选人失去作答能力。

可测的说法是架构性的：**执行发生在标签页内，延迟是引擎进程内时间而不是网络往返**，上限是运行器强制的超时。自己验证：打开 `/demo` 点 Run，看网络面板是否为空。

**Agentic Copilot。** 房间里的助手是确定性模拟器：同一个问题永远给出同一个"看起来完整、实则错了"的产物——净额化的风险数字、对事件而非会话的 `COUNT(*)`、用 `label_ts` 造出的特征、用 74 个 epoch 的基线对比 120 个 epoch 的完整模型。每一次提问、插入、运行、编辑与验证备注都写入 `copilot_audit_log`，由仅在该模式下存在的 `ai_collaboration_and_audit` 维度评分。不消耗 token，转录不出本机。

**证据化 Rubric。** `DimensionSchema` 要求每个被打分的维度至少带一条本场原话、一个置信度，并为低置信结论指名"哪句追问能定案"。回答过薄时输出 `abstention_flag: "insufficient_evidence"`，而不是编一个分数。

## Agentic 陷阱对抗评测榜（`/benchmarks`）

产品用来训练人的陷阱，同时是评估模型的公开仪器。`/benchmarks` 公开三件事：

- **协议**：模型角色、temperature、token 上限、完整提示词模板、打分规则。
- **分类**：14 类，横跨四个包——从辛普森合并、事件粒度错误，到流动性错配、分母替换、消融混杂与功效不足。
- **结果表**：`trap_catch_rate`、`blind_copy_rate`、`staff_correction_rate`，以及产生它们的样本数。

**没跑过就不公布。** 新克隆的仓库里每个模型都显示 `PENDING`，因为占位分数正是这个榜要抓的失效。`content:validate` 会拒绝 `status` 不是 `measured` 的结果文件。

```bash
npm run eval:agentic-traps:dry     # 零网络调用：校验仪器本身
npm run eval:agentic-traps -- --models=deepseek-chat \
  --base-url=https://api.deepseek.com/v1 --api-key=$KEY
npm run eval:agentic-traps -- --models=llama3.1 \
  --base-url=http://localhost:11434/v1          # 本地，零成本
```

dry-run 不是冒烟测试：它要证明 Copilot 自己的结论会被判成"盲抄"（否则仪器对它要测的失效是瞎的），并证明没有任何 catch 信号会误命中该结论。真实运行写出 `content/benchmarks/results/agentic-traps-<日期>.json`，这是唯一能填表的来源。

## 零订阅自托管

```bash
git clone https://github.com/Jackxiaozhiren/Interve-AI.git
cd Interve-AI
docker compose -f docker-compose.opensource.yml up --build
# → http://localhost:3000
```

一条命令，对着本地 Ollama 的 `llama3.1` 起来。不需要 Supabase、不需要 Stripe、不需要账号。61 个场景、浏览器沙盒、白板、语音与 Agentic 模式全部可用。

想把 Ollama 也放进同一个 compose：

```bash
docker compose -f docker-compose.opensource.yml --profile ollama up --build
docker compose -f docker-compose.opensource.yml exec ollama ollama pull llama3.1
# 然后把 OPENAI_BASE_URL 设为 http://ollama:11434/v1
```

任何 OpenAI 兼容端点都可以——DeepSeek、vLLM、LiteLLM、OpenRouter、OpenAI 本身：

```bash
AI_BACKEND=openai-compatible
OPENAI_BASE_URL=https://api.deepseek.com/v1
OPENAI_MODEL=deepseek-chat
OPENAI_API_KEY=sk-...
```

`AI_BACKEND` 是显式开关。不设置时历史默认（智谱）行为完全不变；只有你要求时自托管通道才生效。开源模式下 `/pricing` 会打印当前后端、模型与主机地址，配错了能看见，而不是悄悄调用一个你没有密钥的厂商。

## 与商业仿真平台的结构性差异

只比较结构，不比较价格。不点名任何厂商——它们的条款会变，这张表不该跟着腐烂。

| 维度 | 典型托管式仿真平台 | Interve AI（自托管） |
|---|---|---|
| 付费模型 | 按席位 / 按场次 / 按额度 | 无。你只为模型供应商付费，本地模型则为零 |
| 代码在哪执行 | 厂商服务器 | 候选人浏览器内的 Web Worker |
| 转录去哪 | 厂商数据库 | 你的机器；Supabase 可选 |
| 模型选择 | 厂商路由到哪就是哪 | 任意 OpenAI 兼容端点，包括本地 |
| 新增领域 | 提需求 | 一个 JSON 场景包 + `npm run content:validate` |
| 评分透明度 | 一个综合分 | 分维度锚点、原话、置信度、弃评 |
| 榜单声明 | 厂商自报 | 公开协议、确定性打分器、未跑即 `PENDING` |
| 退出成本 | 看有没有导出 | 代码本来就在你手里 |

这张表**不**声称本地模型在每个场景上都追平前沿模型。它追不平，`/benchmarks` 存在的意义就是测出来，而不是嘴上说。

## 三分钟贡献一个场景

```bash
npm run pack:create -- --slug=my-case --domain=quant-finance
# 替换所有 FILL_ME 标记
npm run content:validate && npm run eval:agentic-traps:dry
```

脚手架会写出符合 Schema 的场景、自动注册到类型化导入表，并且**不允许半成品通过**：每个占位符都带 `FILL_ME` 哨兵，`content:validate` 会拒绝仍含哨兵的文件。`.github/workflows/validate-case-pr.yml` 在任何触及 `content/`、case bank 或场景包注册表的 PR 上跑同样两道门禁，并检查每个新场景文件确实被 `src/lib/case-bank.ts` 引用。

一个好场景要有：一个真有人负责的决策、8–15 行粒度明确的样本数据、一个资深评审十秒能看出的隐蔽缺陷、一个看似合理但错误的 Copilot 产物，以及每个等级都有锚点的 Rubric。详见 [`CONTRIBUTING.md`](CONTRIBUTING.md)。

## 不用 Docker 的本地启动

```bash
git clone https://github.com/Jackxiaozhiren/Interve-AI.git
cd Interve-AI
npm ci
cp .env.example .env.local     # 填 ZHIPU_API_KEY，或设 AI_BACKEND=openai-compatible
npm run verify                 # 内容 + 密钥 + 事实 + lint + 类型 + 测试 + 构建（无密钥亦可）
npm run dev                    # http://localhost:3000
```

生成会话密钥：`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`。

公开路由：`/cases`、`/cases/[slug]`、`/benchmarks`、`/demo`。`/` 与 `/landing` 处于私域试点首页门控之下，设 `ALLOW_PUBLIC_HOME=1` 才能匿名渲染。

## 环境变量

| 变量 | 是否必需 | 说明 |
|---|---|---|
| `ZHIPU_API_KEY` | AI 功能（免费额度） | 仅服务端。免费额度覆盖日常练习与 eval 冒烟 |
| `OPENAI_BASE_URL` | 智谱兼容 | 默认 `https://open.bigmodel.cn/api/paas/v4/`，与自托管通道共用 |
| `AI_BACKEND` | 可选 | 留空保持智谱；`openai-compatible` 把默认解析的调用全部指向 `OPENAI_BASE_URL` + `OPENAI_MODEL` |
| `OPENAI_MODEL` / `OPENAI_COMPAT_MODEL` | 自托管 | 兼容通道的模型 id，如 `llama3.1`、`deepseek-chat` |
| `OPENAI_COMPAT_API_KEY` | 自托管 | 网关密钥；本地 Ollama 可填 `local` |
| `SESSION_SECRET` | 生产必需 | ≥16 字符，建议 64 位 hex；生产缺失即 fail-closed |
| `NEXT_PUBLIC_SUPABASE_URL` / `_ANON_KEY` | 可选 | 不填则本地会话；填了先跑 `001`+`002`，再 `npm run verify:supabase-free` |
| `APP_MODE` | 可选 | `opensource`（默认）或 `cloud`（权益 + Stripe 骨架） |
| `BYOK_PROVIDER` + 对应密钥 | 仅 BYOK | `openai` / `anthropic` / `ollama`，各自独立密钥变量 |
| `STRIPE_*` | 仅云端 | 未配置时 checkout 返回 503，默认不产生任何扣费 |

完整注释版：[`.env.example`](.env.example) 与 [`.env.opensource.example`](.env.opensource.example)。

## 架构

```
content/packs/*.json   →  场景包（domain、工具、Rubric、首发场景）
content/cases/*.json   →  场景 + 数据表 + 代码题 + Copilot 陷阱
content/rubrics/*.json →  每维度 1–5 级行为锚点
content/benchmarks/    →  陷阱套件（协议、分类、条目）+ 真实运行结果

/cases → /demo 或 /interview?caseId=… → 房间（语音 + Monaco + tldraw + Agentic 面板）
       → 评估（Rubric + 证据）→ dashboard / report / replay / drills
```

更细的说明：[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)、[`docs/audit/ARCHITECTURE_CURRENT.md`](docs/audit/ARCHITECTURE_CURRENT.md)、[`docs/audit/REPOSITORY_TRUTH.md`](docs/audit/REPOSITORY_TRUTH.md)。

## 测试

| 通道 | 命令 |
|---|---|
| 全量无密钥 | `npm run verify`（内容 → 密钥 → 事实 → lint → 类型 → 单测+集成 → 构建） |
| 内容与场景包 | `npm run content:validate`（61 场景 / 7 Rubric / 4 场景包 / 17 个公开陷阱，含陷阱套件） |
| 评测仪器 | `npm run eval:agentic-traps:dry`（零调用） |
| E2E | `npm run test:e2e:smoke`、`npm run test:a11y`（Chromium：`npm run e2e:install-browser`） |
| Rubric 校准 | `npm run rubric:calibrate:dry`（零调用）、`npm run rubric:calibrate`（真实） |

CI 还会跑 `npm run falsify`——每个守卫都必须能变红——加上依赖审计、Docker/Vercel 一致性检查与 Playwright。PR 红即阻断合并。

## 安全与负责任 AI

- 所有 AI 路由：会话校验、Zod 输入输出、字节上限、按 IP 限流、`x-request-id`、不含 PII 的日志。
- 上传：5MB / 6 万字符上限、拒绝 SVG、MIME 与大小双重校验。
- 不做面部、语气、口音或受保护属性推断。这由测试禁止，不是靠文档承诺。
- `npm run secrets:scan` 与 `npm run audit:deps` 把关；开发者树的 critical 必须与 `docs/audit/deps-critical.json` 完全一致。
- 模型与输出局限：[`docs/ai-governance/LIMITATIONS.md`](docs/ai-governance/LIMITATIONS.md)。

## 关于本文中的数字

上面每个数字要么能用一条命令复现，要么是能直接观察到的架构属性。没有增长指标、没有用户数、没有满意度、没有未经实测的延迟声明。这是刻意的：本仓库把过期或编造的说法当作缺陷，`content:validate`、`facts:check`、`tests/unit/user-facing-numbers.test.ts` 等守卫就是为此存在。

## 开源协议

本项目采用 [Apache License 2.0](LICENSE) 开源协议。Copyright © 2026 Zhiren Xiao.
