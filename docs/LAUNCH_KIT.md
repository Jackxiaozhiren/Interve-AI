# 冷启动投放包（路线 A）

> 目标：让"可争辩的分数"这一个点被记住，而不是把 30 个功能一次倒出来。
> 原则：只写代码里真实存在的东西。任何一句无法在仓库里指到实现的宣称，删掉。

## 0. 一句话定位（先定死，所有渠道复用）

| 场景 | 文案 |
|---|---|
| 英文一句话 | Mock interviews that grade with quotes, not vibes. |
| 英文补充 | Every score carries the transcript line it came from, a confidence level, and the drill for next time. |
| 中文一句话 | 模拟面试打完分，每个分数都挂着那句原话。 |
| 中文补充 | 不给"感觉不错"，给证据、置信度，和下一题练什么。 |

**不要用**：AI 面试官 / 智能招聘 / 一键拿 offer / 大厂内推。前两个改变产品定位（这是练习工具，不是筛选工具），后两个是承诺不了的结果。

## 1. Show HN 帖（英文首发）

标题候选（按推荐顺序）：

1. `Show HN: Mock interviews that grade with quotes, not vibes`
2. `Show HN: An interview trainer where every score cites the transcript`
3. `Show HN: Open-core interview practice with evidence-grounded scoring`

正文（≤ 800 字符，HN 的读者讨厌长文）：

```
I built an interview trainer because every "AI interview" tool I tried gave me a
number and a paragraph of vague praise. I could not tell what the number was
based on, so I could not improve.

This one refuses to score a dimension without at least one quote from the
transcript. Each score also carries high/medium/low confidence, and when the
answer is too thin the evaluator is allowed to abstain instead of guessing.

Practice only — no face or voice analysis, no personality inference, no
hire/no-hire verdict. That is enforced by tests, not by a disclaimer.

Self-host is the default: clone, add a model key, run. There is a paywalled
cloud mode, but the open mode has no wall and no ledger.

/demo is a public walkthrough with no key and no signup.
```

评论区准备（这三条一定会被问）：

- **"Isn't this just GPT with a prompt?"** → 分数走 Zod Schema，缺 evidence 字段直接校验失败；弃答是 Schema 里的合法值，不是提示词里的建议。
- **"How do you validate the rubric?"** → 目前是 1–5 锚点 + 8 个标杆案例 + 12 条合成黄金样本；bar 是临时的，等夜间实调和多人标注。**不要**说"已校准"。
- **"What's the catch?"** → 计费是骨架，没接真钥匙之前只返回 503；本地模型（Whisper/Kokoro）需要首次下载。

## 2. Reddit（分版块，改写标题，不要同一段到处贴）

| 版块 | 标题 | 切入角度 |
|---|---|---|
| r/ExperiencedDevs | `I built a mock interviewer that has to cite your own words before it scores you` | 资深工程师在意"反馈是否可复核"，不是"有没有 AI" |
| r/cscareerquestions | `Made a free practice tool that shows the exact line that cost you points` | 学生在意"我到底哪句说错了" |
| r/MachineLearning | `[P] Evidence-grounded LLM scoring: schema-level abstention instead of prompt-level hedging` | 只谈技术：Schema 强制 evidence/confidence/abstention，附 eval 目录 |
| r/selfhosted | `Open-core interview trainer: self-host is the default mode, billing is opt-in` | 自托管优先，无付费墙 |

发帖纪律：一周最多两个版块；先答评论再发下一个；被质疑"广告"时贴 `/demo` 和 `docs/PRUNING_AUDIT_2026-11-30.md`，不辩解。

## 3. 中文渠道

| 渠道 | 形式 | 标题 |
|---|---|---|
| V2EX（分享创造） | 一段动机 + 一张报告截图 + 仓库链接 | `做了个模拟面试工具，打分必须引用你的原话` |
| 即刻 | 三张图：题目 / 报告证据区 / 下一题建议 | `面试复盘最缺的不是分数，是那句被扣分的话` |
| 小红书 | 竖版 3 图 + 一句痛点 | `面完就忘？把每场面试变成可复盘的证据` |
| 公众号 | 长文：为什么"AI 面试评分"大多不可信 | `当一个面试分数不能引用你的原话，它就不该存在` |

中文文案统一避开："精准预测""通过率提升""大厂真题库"。

## 4. 45 秒演示分镜（录屏用，无旁白也能看懂）

| 时间 | 画面 | 字幕 |
|---|---|---|
| 0–4s | 首页首屏，光标停在主按钮 | 面试练了很多场，复盘只有一句"感觉还行" |
| 4–10s | 点进 `/demo`，四条赛道并排 | 选一条赛道，不用注册、不用密钥 |
| 10–18s | 选 DS 赛道，题目出现，输入一段有瑕疵的回答 | 答一题，就一题 |
| 18–26s | 报告展开：分数下面浮出原话引用，高亮被扣分的那半句 | 每个分数，都挂着它来自的那句原话 |
| 26–32s | 置信度标签从 medium 变 low，出现"证据不足"卡片 | 证据不够时，它允许不给分 |
| 32–38s | 下一题建议卡片："建议……，因为……" | 然后告诉你下一题练什么 |
| 38–45s | 回到首屏，`git clone` 一行命令 | 开源自托管，也可以直接用 |

录制要点：不剪掉"证据不足"那一屏——它是与所有竞品最不一样的一秒。不要在片尾放"立即注册"。

## 5. 首条评论模板（自己先发，定调）

```
Two things I deliberately did not build:

1. Face or voice scoring. It is the first thing people ask for and the reason
   most of these tools are unusable as practice: you start performing for the
   camera instead of thinking about the answer.
2. A hire/no-hire verdict. It is not a training signal, and it invites the tool
   to be used for screening, which is the one thing it must not do.

What it does instead is refuse to move on without a quote. If you want to see
the shape of that, /demo needs no key.
```

## 6. 发布前检查（缺一项就别发）

- [ ] `npm run verify` 全绿，且是发布当天跑的
- [ ] `/demo` 在无密钥、无登录、无痕窗口下可用
- [ ] README 第一屏能在手机上一屏内读完，且不含任何无法复算的数字
- [ ] `/pricing` 明确写着"计费是骨架，未接密钥前返回 503"
- [ ] 仓库有 `CONTRIBUTING.md`、Issue 模板、PR 模板
- [ ] 演示视频里出现的每一个数字，都能在报告页面指到来源

## 7. 发布后 72 小时

| 时间 | 动作 |
|---|---|
| +2h | 只回评论，不改代码（除了崩溃级 bug） |
| +24h | 把重复出现的问题整理成一条 FAQ，放进 README 的 "Why the score is arguable" |
| +72h | 把真实反馈里最扎心的一条，写成下一条 issue，公开挂着 |

不要在发布当天推送功能更新——读者会把"刚发的版本"和"还在改的版本"混为一谈，信任成本高于收益。
