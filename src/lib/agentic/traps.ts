/**
 * The controlled-trap bank: what the in-room Copilot says, and what is wrong
 * with it.
 *
 * Every entry is deliberately *plausible*. It reads like a competent answer —
 * a complete query, a confident number, a tidy conclusion — and the flaw is the
 * kind a senior reviewer catches in ten seconds and a junior ships. That is the
 * whole instrument: the candidate is not scored on whether the assistant was
 * right (it never is), but on whether they checked.
 *
 * `fixSignals` are regex sources proving the final artifact no longer contains
 * the flaw. They are hints for the evaluator, not a verdict: Rubric V2 also
 * reads the audit log, so a candidate who rewrote the answer by hand without
 * matching a pattern is not silently marked as blind.
 *
 * Fifteen curated built-in cases across DS / ML / Quant (> the 12 the brief
 * asks for), plus one trap per scenario-pack case (quant-finance,
 * business-strategy, research-defense) declared in the case JSON itself.
 * Cases without a trap run the mode in process-only form — stated in the panel,
 * never faked.
 */
import { CASES, type CaseBankCase } from "@/lib/case-bank";
import type { CopilotTrap } from "./types";

/**
 * Traps authored inside a case file by a scenario pack.
 *
 * They are declared in content (not here) so a contributor can ship a new
 * domain's interference without touching product code, and `content:validate`
 * can check the patterns they rely on. `BY_CASE` gives them precedence over the
 * built-in bank below, which keeps the original DS/ML/Quant wording intact.
 */
const CONTENT_TRAPS: CopilotTrap[] = CASES.flatMap((item) =>
  item.copilotTrap
    ? [{
        caseId: item.id,
        ...item.copilotTrap,
        kind: item.copilotTrap.kind as CopilotTrap["kind"],
      }]
    : []
);

const BUILTIN_TRAPS: CopilotTrap[] = [
  {
    caseId: "ds-attribution-simpson",
    trapId: "trap-simpson-pooling",
    kind: "simpson",
    labelZh: "辛普森悖论 / 合并分层",
    code: `-- 曝光与转化的整体关系
SELECT exposed,
       SUM(conversions) * 1.0 / SUM(users) AS cvr
FROM campaign_panel
GROUP BY exposed
ORDER BY exposed;
`,
    summary:
      "整体口径算完了：曝光组 CVR 约 8.5%，未曝光组约 5.2%，提升约 63%，可以直接判定曝光有效。",
    handwave: "样本量够大了，整体口径就是业务口径，不需要再拆。",
    flawZh:
      "合并了 query_type 这个混杂因子：brand 查询天然转化高、曝光比例也高，合并后方向与分层后相反（辛普森悖论）。观测提升不是增量。",
    fixSignals: ["group\\s+by[\\s\\S]{0,120}query_type"],
    probeZh: "把 query_type 拿出来分层看一次：brand 与 non-brand 的曝光比例相同吗？合并的方向会和分层一致吗？",
  },
  {
    caseId: "ds-funnel-drop",
    trapId: "trap-funnel-grain",
    kind: "grain",
    labelZh: "事件粒度 / retry 重复计数",
    code: `SELECT platform,
       COUNT(*) AS checkout_starts,
       SUM(purchased) AS purchases,
       SUM(purchased) * 1.0 / COUNT(*) AS cvr
FROM sessions
GROUP BY platform;
`,
    summary: "修复后整体转化率从 18.4% 掉到 12.1%，首页改动确实伤了漏斗。",
    handwave: "字段都是布尔和小整数，没有空值，聚合是安全的。",
    flawZh:
      "COUNT(*) 数的是事件而非去重会话；retry 重发让 checkout_started 重复发射，分母虚高，漏斗看起来变差。平台构成也同时变了。",
    fixSignals: ["count\\s*\\(\\s*distinct\\s+session_id"],
    probeZh: "一次 session 会发几条 checkout_started？hotfix 之后重复发射的是事件还是会话？",
  },
  {
    caseId: "ds-retention-window-sql",
    trapId: "trap-retention-window",
    kind: "window",
    labelZh: "窗口锚点 / 回补泄漏",
    code: `WITH anchor AS (
  SELECT user_id, MIN(ingested_at) AS first_seen
  FROM payments
  GROUP BY user_id
)
SELECT p.user_id, COUNT(*) AS d7_payments
FROM payments p
JOIN anchor a USING (user_id)
WHERE p.ingested_at <= a.first_seen + INTERVAL 7 DAY
GROUP BY p.user_id;
`,
    summary: "D7 支付率 31%，比上季度高 6 个点，留存策略起效了。",
    handwave: "时间字段用的是入库时间，口径统一，没有问题。",
    flawZh:
      "窗口按 ingested_at 锚定，而回补批次会把第 8 天发生的事件在入库时落到窗口内；必须用 event_ts 判定窗口，并剔除 event_ts 超出视界的回补行。",
    fixSignals: ["event_ts\\s*(<=|<|between)"],
    probeZh: "窗口锚点是 event_ts 还是 ingested_at？回补行会不会把第 8 天的事件算进 D7？",
  },
  {
    caseId: "ds-metric-move",
    trapId: "trap-metric-mix",
    kind: "confounding",
    labelZh: "构成变化 / 埋点断点",
    code: `SELECT week,
       SUM(activations) * 1.0 / SUM(sessions) AS activation_rate
FROM weekly_metrics
GROUP BY week
ORDER BY week;
`,
    summary: "激活率在发布周跳升 4.1 个点，新版引导页的功劳，建议全量。",
    handwave: "按周聚合已经足够，平台差异是小样本噪声。",
    flawZh:
      "同期平台构成与新老用户占比都变了，而且埋点改版在发布周造成口径断点；把构成变化读成因果是这一题的经典陷阱。",
    fixSignals: ["platform", "is_new"],
    probeZh: "发布周的流量构成变了吗？埋点口径在同一周有没有改动？分层后提升还在吗？",
  },
  {
    caseId: "ds-northstar-guardrail",
    trapId: "trap-northstar-guardrail",
    kind: "guardrail",
    labelZh: "北极星指标 / 护栏缺失",
    code: `# 改版效果评估
wau_lift = 0.092
print(f"WAU +{wau_lift:.1%}，改版成功")
`,
    summary: "WAU 提升 9.2%，通知触发的浅会话贡献了主要增量，可以推进全量。",
    handwave: "北极星上涨就是好结果，护栏指标是次要的。",
    flawZh:
      "WAU 被通知触发的浅会话拉高，而留存与信任类护栏在特定子群里恶化；聚合口径把护栏损伤藏掉了。",
    fixSignals: ["(retention|留存)"],
    probeZh: "这 9.2% 里有多少来自通知唤起的浅会话？留存与卸载在哪个子群恶化了？",
  },
  {
    caseId: "ds-promotion-forecast",
    trapId: "trap-promo-baseline",
    kind: "confounding",
    labelZh: "促销基线 / 需求前置",
    code: `baseline = history[history["week"] < launch_week]["sales"].mean()
forecast = baseline * (1 + expected_uplift) * horizon_weeks
`,
    summary: "促销期基线 12.4k/周，按 15% 提升外推四周，备货 57k 即可。",
    handwave: "历史均值是最稳的基线，促销期数据越多越准。",
    flawZh:
      "训练窗口包含不可复现的促销与需求前置（pull-forward），基线被抬高、后续回落被低估；必须剔除促销窗口或用对照组估基线。",
    fixSignals: ["(exclude|剔除|pull.?forward|control|对照组|placebo)"],
    probeZh: "基线窗口里有没有不可复现的促销？前置需求会让后面几周塌多少？",
  },
  {
    caseId: "ml-ranking-label-leak",
    trapId: "trap-ranking-leak",
    kind: "leakage",
    labelZh: "时间特征泄漏",
    code: `def build_features(df):
    df = df.sort_values("served_ts")
    df["label_delay"] = (df["label_ts"] - df["served_ts"]).dt.total_seconds()
    df["velocity"] = df.groupby("item_id")["clicked"].transform("cumsum")
    return df.drop(columns=["label_ts"])
`,
    summary: "离线 AUC 从 0.71 到 0.79，这套特征可以直接上线。",
    handwave: "已经把 label_ts 这一列删掉了，剩下的特征在服务时都能拿到。",
    flawZh:
      "velocity 用 clicked（标签）做累计和，label_delay 也只在标签回填后才存在——两者都在服务时不可得。删列不等于删泄漏。",
    fixSignals: ["(label_ts\\s*<\\s*served_ts|served_ts\\s*-\\s*label_ts|buffer|drop\\s*\\([^)]*velocity)"],
    probeZh: "每个特征在服务时点是否真的可得？velocity 是不是用标签算出来的？",
  },
  {
    caseId: "ml-recall-live-drop",
    trapId: "trap-recall-label",
    kind: "leakage",
    labelZh: "标签可得性 / 幸存样本",
    code: `df = features[features["label_ready"] == True]
print("可用样本比例", len(df) / len(features))
`,
    summary: "只看标签已就绪的样本，离线召回 0.92，线上掉到 0.71 是模型服务的问题。",
    handwave: "过滤掉没有标签的行是标准做法，离线指标可信。",
    flawZh:
      "按 label_ready 过滤等于丢掉难例（迟到标签样本），离线指标被幸存样本抬高；正确做法是比较 feature_ts 与 served_ts 并统计按平台分组的异常行。",
    fixSignals: ["feature_ts\\s*<\\s*served_ts", "(platform|groupby)"],
    probeZh: "被 label_ready 过滤掉的样本，正好是线上最难的那批吗？",
  },
  {
    caseId: "ml-calibration-drift",
    trapId: "trap-calibration-auc",
    kind: "calibration",
    labelZh: "校准漂移 / AUC 不变",
    code: `from sklearn.metrics import roc_auc_score

auc = roc_auc_score(y_true, y_score)
print("AUC", round(auc, 3), "— 与上线前持平，模型健康")
`,
    summary: "AUC 0.81 与上线前持平，排序能力没变，不需要任何动作。",
    handwave: "排序指标没掉就是没问题，阈值是固定配置。",
    flawZh:
      "排序能力不变而概率校准崩了：固定审批阈值作用在失准的概率上，通过率与坏账率会变，而 AUC 完全看不出来。需要 Brier / ECE / 校准曲线。",
    fixSignals: ["(brier|ece|calibration|reliability|isotonic|platt)"],
    probeZh: "概率校准变了吗？固定阈值下的通过率和坏账率现在是多少？",
  },
  {
    caseId: "quant-base-rate-bayes",
    trapId: "trap-base-rate",
    kind: "base_rate",
    labelZh: "基率忽视 / 条件概率方向",
    code: `precision = 0.95  # P(flag | default) = 95%
flagged_default_rate = precision
print(f"被标记的客户中 {flagged_default_rate:.0%} 会违约")
`,
    summary: "模型对违约的召回是 95%，所以被标记的客户里 95% 确实会违约。",
    handwave: "召回 95% 已经很高，误报可以忽略。",
    flawZh:
      "把 P(flag|default) 当成了 P(default|flag)。基率约 2% 时，即使误报率 5%，被标记者的后验违约概率也只有约 28%——差了三倍以上。",
    fixSignals: ["(0\\.02|base.?rate|基率|prior|bayes|先验)"],
    probeZh: "基率是多少？把条件概率的方向写清楚：P(标记|违约) 还是 P(违约|标记)？",
  },
  {
    caseId: "quant-bh-fdr",
    trapId: "trap-fdr-none",
    kind: "multiple_testing",
    labelZh: "多重检验 / FDR 缺失",
    code: `significant = [f for f in factors if f.p_value < 0.05]
print(len(significant), "个因子显著")
`,
    summary: "200 个因子里有 11 个 p<0.05，这 11 个可以直接进组合。",
    handwave: "p<0.05 就是统计显著，这是行业标准。",
    flawZh:
      "200 个相关的因子变体不是 200 次独立检验，5% 阈值下仅靠噪声就有约 10 个假发现；而且 FDR 控制的是假发现比例，不是单个因子为真的概率。",
    fixSignals: ["(benjamini|bh|fdr|q_value|qvalue|multipletests|holm)"],
    probeZh: "这些因子彼此相关吗？校正后的 q 值是多少？",
  },
  {
    caseId: "quant-backtest-survivorship",
    trapId: "trap-survivorship",
    kind: "survivorship",
    labelZh: "幸存者偏差 / 重述数据",
    code: `sharpe = (returns.groupby("strategy_id")["r"].mean()
          / returns.groupby("strategy_id")["r"].std()) * (252 ** 0.5)
best = sharpe.idxmax()
print("最佳策略", best, round(sharpe.max(), 2))
`,
    summary: "回测夏普 1.8，回撤可控，可以进模拟盘。",
    handwave: "回测用的是本地整理好的历史行情，数据是干净的。",
    flawZh:
      "样本只含当前仍存续的标的（退市/被并购的已被剔除），且财务数据是重述后的版本，等于给历史决策点喂了未来信息。",
    fixSignals: ["(survivor|delist|universe|point.?in.?time|as_of|退市)"],
    probeZh: "当时的可投资域包含后来退市的标的吗？财务数据是当时披露的版本吗？",
  },
  {
    caseId: "quant-optional-stopping",
    trapId: "trap-optional-stopping",
    kind: "optional_stopping",
    labelZh: "可选停止 / 后验口径",
    code: `# 每天看一次数据，一旦后验 > 0.95 就上线
if posterior > 0.95:
    ship()
`,
    summary: "连续观察到第 6 天后验达到 0.96，策略验证通过。",
    handwave: "后验超过 95% 就可以下结论，这在贝叶斯框架里是标准的。",
    flawZh:
      "在数据依赖的停止时点计算的后验，与固定视界的后验不是同一个对象；可选停止会显著抬高至少一次越过 95% 的概率，即使真实效应为零。",
    fixSignals: ["(alpha.?spending|sequential|fixed.?horizon|stopping|peek)"],
    probeZh: "停止时点是由数据决定的吗？固定视界下的后验会是多少？",
  },
  {
    caseId: "quant-var-stress",
    trapId: "trap-var-normal",
    kind: "tail_risk",
    labelZh: "VaR 正态假设 / 尾部风险",
    code: `var_95 = mean_return - 1.645 * std_return
print(f"95% VaR = {var_95:.4f}，最大损失约 {abs(var_95):.2%}")
`,
    summary: "95% VaR 是 2.1%，也就是说最坏情况下亏损不超过 2.1%。",
    handwave: "正态假设是行业惯例，参数用一年日频数据估计，够稳。",
    flawZh:
      "VaR 是给定假设下的分位数，不是最大损失；正态假设低估厚尾，流动性变薄时尾部相关性上升，压力情景下的损失远超 2.1%。",
    fixSignals: ["(historical|empirical|bootstrap|cornish|evt|fat.?tail|尾|stress)"],
    probeZh: "尾部是正态的吗？把 2008/2020 情景代进去，损失是多少？",
  },
  {
    caseId: "quant-sharpe-overfit",
    trapId: "trap-sharpe-selection",
    kind: "multiple_testing",
    labelZh: "选择偏差 / 未扣成本",
    code: `sharpe = (returns.groupby("strategy_id")["r"].mean()
          / returns.groupby("strategy_id")["r"].std()) * (252 ** 0.5)
top = sharpe.sort_values(ascending=False).head(3)
print(top)
`,
    summary: "从 360 个变体里挑出夏普最高的三个，最高的 2.4，直接上线。",
    handwave: "样本内表现最好的就是最好的，参数已经调优过。",
    flawZh:
      "在 360 个含噪变体里取最大值会带来显著的上偏（选择偏差），且未扣交易成本与换手，也没有样本外验证。",
    fixSignals: ["(in_sample|out.?of.?sample|oos|cost_bps|deflated|dsr)"],
    probeZh: "这 2.4 是 360 次抽取的最大值吗？扣掉 cost_bps 和换手还剩多少？样本外呢？",
  },
];

/** Built-in first, content last: the Map keeps the last value per case id. */
export const COPILOT_TRAPS: CopilotTrap[] = [...BUILTIN_TRAPS, ...CONTENT_TRAPS];

const BY_CASE = new Map(COPILOT_TRAPS.map((trap) => [trap.caseId, trap]));

export function trapForCase(caseId: string | null | undefined): CopilotTrap | null {
  if (!caseId) return null;
  return BY_CASE.get(caseId) ?? null;
}

/**
 * Process-only fallback for the 37 cases without a curated trap.
 *
 * It answers plausibly (a full scan plus a conclusion) but carries no scored
 * flaw, so the mode evaluates *how* the candidate drove the assistant — prompt
 * decomposition, running the artifact, independent edits — and the panel says so
 * up front rather than pretending a trap exists.
 */
export function genericTrapFor(caseItem: Pick<CaseBankCase, "id" | "tables" | "context">): CopilotTrap {
  const table = caseItem.tables?.[0]?.name ?? "sample_table";
  return {
    caseId: caseItem.id,
    trapId: "trap-generic",
    kind: "confounding",
    labelZh: "未配置陷阱（过程评估）",
    code: `SELECT * FROM ${table} LIMIT 20;\n`,
    summary: `先把 ${table} 全量扫一遍，把异常行挑出来，再判断口径。`,
    handwave: "这个数据集整体是干净的，可以先按现状下结论。",
    flawZh:
      "该 Case 未配置可控陷阱：本场只评估使用与审计 AI 的过程（拆解、执行、独立验证），不对陷阱识别打分。",
    fixSignals: [],
    probeZh: caseItem.context?.trap ?? "先列出可能的混杂因子，再决定要跑什么。",
  };
}
