# 仓库体检与瘦身删减清单（路线 A，2026-11-30）

> 只读审计产物。审计时 HEAD 为 `a5edd77`（`main`），工作区另有 22 个已修改文件（约 +537/-1195 行，主要为首页/落地页/背景/按钮的视觉收口）。**审计阶段未删除或修改任何文件。**
> 方法：目录与 `git ls-files` 清点、`package.json` 脚本核对、全量 import 引用扫描、路由/API/Supabase migration 逐项查看、Vitest/Playwright 配置核对、核心引擎关键字符串定位。

## 1. 基线与体检结论

| 项目 | 实测结果 |
|---|---|
| `npm run lint` | exit 0，0 errors / 13 warnings |
| `npm run typecheck` | exit 0 |
| `npm test` | **exit 1：12 文件失败 / 15 用例失败，171 文件 1615 用例通过（共 183 文件 1630 用例）** |
| `npm run build` | 未在本阶段运行（按铁律留到 Phase 1 变更后） |
| 包管理 | npm + `package-lock.json`（无 pnpm lock）；Node 24 / npm ≥10 |
| 应用入口 | `src/app/` 61 文件，含 19 个页面路由、17 个 API route、2 个 layout |
| 组件 / 引擎 | `src/components/` 153 文件；`src/lib/` 65；`src/ai/` 32；`src/hooks/` 8；`src/workers/` 2 |
| 测试资产 | `tests/` 216 文件（含 4 张视觉基线 PNG）；`evals/` 13；`rater-pack/` 38 |
| Side app | `apps/dsa-web` + `services/dsa-api`：86 个 tracked 文件，独立 lockfile/CI（`dsa.yml`），**非死代码** |

**结论：** 工程门禁当前是红灯，根因不是本次重构，而是工作区已有的视觉收口改动与 12 组“真实性守卫”静态断言脱钩（版本号文案、登录持久化文案、数字清单、CSS token 计数、archive 路径声明、accent 判别守卫等）。这些失败必须在 Phase 1 先行修复，否则无法满足“每阶段零报错”。

## 2. 确认可删（无引用、无测试依赖）

| 路径 | 行数 | 证据 | 删除理由 |
|---|---:|---|---|
| `src/components/interview/audio-visualizer.tsx` | 39 | 全仓 import 扫描 0 命中 | 旧音频波形组件，`LiveWaveform` / `WaveformVisualizer` 已覆盖该职责 |
| `src/components/motion-wrapper.tsx` | 37 | 0 命中 | 早期 motion 包装器，现由 `framer-motion` 直接调用与 `src/lib/motion.ts` 承担 |
| `src/components/ui/scroll-reveal.tsx` | 124 | 0 命中 | 未挂载的滚动动效组件；与当前首屏的静态/轻量交付策略冲突 |
| `lint.txt` | 57 | 2026-09-03 遗留输出，无脚本/文档引用 | 过期 lint 快照，误导当前门禁状态 |
| `check.ps1` | 98 | 2026-09-03 遗留脚本，`package.json` 与 CI 均未调用 | 无人维护的 Windows 检查脚本，与 `npm run verify` 重复 |

**暂缓删除（有未提交改动或类型依赖，先保护用户工作）：**

- `src/components/ui/ambient-background.tsx`（23 行，0 import）：工作区有未提交改动，保留至本次视觉收口落地后由用户确认。
- `src/types/pdf-parse.d.ts`（15 行）：`pdf-parse` 在服务端路由使用，删除前需单独验证 `@types/pdf-parse` 是否完全覆盖，避免 typecheck 回归。

## 3. 结构性瘦身（不删文件，收敛入口）

1. **11 个泛化面试类型 → 4 条核心赛道。** `src/ai/interview/types.ts` 的 11 项（`recruiter-screen / behavioral / technical / coding / system-design / data-ml / product-case / business-case / salary-negotiation / leadership / custom`）保留为历史数据的兼容映射；`src/app/setup/page.tsx` 的前台入口收拢为 DS/Strategy、ML/AI Systems、Quant/Stats、SWE & Grad Mock 四条。理由：直接删除 type id 会让已存 session/report 失去 rubric 映射，违反“不破坏核心闭环”。
2. **docker-compose 职责纠偏。** 当前 `docker-compose.yml` 只启动内部 `dsa-api/dsa-web`（:8000/:3001），不启动主产品；改为以主应用 + BYOK 为核心，DSA 放入可选 profile。理由：开源版“一键启动”承诺必须与 compose 实际行为一致。
3. **`docs/audit/archive/`（9 文件，约 100 KB）保留。** `tests/unit/audit-archive-is-declared.test.ts` 明确校验归档可达性；删除会破坏历史可追溯性守卫。
4. **`apps/dsa-web` + `services/dsa-api` 保留但降级为开发/评测工具。** 它们有独立 86 个 tracked 文件、OpenAPI 契约、单测与 CI，并非“死代码”；产品门面不再暴露它们。
5. **`artifacts/`（4.1 MB）为 ignored 本地产物，不入仓库统计**，不做删除动作。

## 4. 核心引擎保护清单（严禁删改结构）

- 语音流式对话/打断：`src/lib/audio/{stt,vad,delivery,mic-analyser,decode-recording}.ts`、`src/hooks/useVADInterruption.ts`、`src/hooks/useSendFailureRecovery.ts`、`src/components/interview/room/useRecordingLoop.ts`、`src/workers/{whisper,kokoro}.worker.ts`。
- Monaco 代码区：`src/components/interview/TechnicalScratchpad.tsx` + `src/app/api/analyze-code/route.ts`。
- tldraw 白板：`src/components/interview/SystemDesignBoard.tsx` + `src/lib/tldraw-extractor.ts` + `src/app/api/analyze-vision/route.ts`。
- Rubric V2 评估闭环：`src/ai/rubrics/index.ts`、`src/ai/evaluation-contract.ts`、`src/app/api/analyze-interview/route.ts`、报告/回放页。

## 5. Phase 1 执行顺序

1. 修复 15 个基线失败（守卫与当前 UI 对齐，真实违规则改 UI）。
2. 删除第 2 节 5 个确认项，跑 lint / typecheck / test。
3. 落地 4 赛道入口、15 秒示例入口与 compose 纠偏，再跑 lint / typecheck / test / build。

> 所有删除均可通过 git 恢复；未触碰 `.workbuddy/`、`.env.local` 与任何用户未提交的视觉改动。
