import Link from "next/link";
import { APP_MODE, FEATURES, selfHostAi } from "@/lib/app-mode";
import { CASES } from "@/lib/case-bank";
import { Button } from "@/components/ui/button";
import { CheckoutButton } from "@/components/billing/CheckoutButton";

/**
 * One page, two honest modes. Open-source mode sells nothing: it explains BYOK
 * and points at the repository. Cloud mode is the only surface that can call
 * Stripe, and the prices here match the env-owned Price IDs.
 */
export default function PricingPage() {
  if (APP_MODE === "opensource") {
    return (
      <main className="mx-auto flex min-h-screen max-w-4xl flex-col gap-8 px-6 py-20">
        <h1 className="text-ui-3xl font-medium text-[var(--interve-text-title)]">开源自托管：零订阅</h1>
        <p className="max-w-2xl text-ui-base leading-relaxed text-[var(--interve-text-secondary)]">
          克隆仓库、带上你自己的 OpenAI / Anthropic / Ollama 密钥即可运行完整面试闭环。
          语音、代码、白板与证据级复盘没有付费墙；{CASES.length} 个跨领域场景与评分标准都在仓库里，欢迎提 PR。
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/demo"><Button variant="primary">先试一段示例面试</Button></Link>
          <Link href="/setup"><Button variant="outline">进入完整训练</Button></Link>
        </div>
        <p className="text-ui-sm text-[var(--interve-text-secondary)]">
          当前模型后端：<code className="rounded bg-zinc-100 px-1 py-0.5">{selfHostAi().backend}</code>
          {" · "}
          <code className="rounded bg-zinc-100 px-1 py-0.5">{selfHostAi().model}</code>
          {" @ "}
          <code className="rounded bg-zinc-100 px-1 py-0.5">{selfHostAi().host}</code>
          {selfHostAi().isLocal ? "（本地推理，零调用成本）" : "（远程 OpenAI 兼容端点）"}
        </p>
        <p className="text-ui-sm text-[var(--interve-text-secondary)]">
          想要免配置托管、由服务端持有模型密钥并按额度计费？使用云端模式部署，或访问托管站点。
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-10 px-6 py-20">
      <header className="flex flex-col gap-3">
        <h1 className="text-ui-3xl font-medium text-[var(--interve-text-title)]">云端托管方案</h1>
        <p className="max-w-2xl text-ui-base text-[var(--interve-text-secondary)]">
          免配置、免本地模型下载：托管模式替你持有模型密钥并计量额度。四条赛道、证据级复盘与全部标杆 Case 在两种模式下一致。
        </p>
      </header>

      <p
        role="note"
        className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-ui-sm text-amber-900"
      >
        计费目前是骨架：未配置服务端 Stripe 价格编号与回调密钥前，订阅按钮只会返回 503，不会产生任何扣费。
        下列金额是占位示例，最终价格以服务端 Price ID 为准。
      </p>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <article className="rounded-2xl border border-[var(--interve-border)] bg-white p-6">
          <h2 className="text-ui-xl font-medium">免费版</h2>
          <p className="mt-2 text-ui-3xl font-semibold">¥0</p>
          <ul className="mt-4 flex flex-col gap-2 text-ui-sm text-[var(--interve-text-secondary)]">
            <li>托管环境体验一次</li>
            <li>语音、代码、白板与证据级复盘</li>
            <li>{CASES.length} 个开源场景</li>
          </ul>
          <Link href="/demo" className="mt-6 inline-block"><Button variant="outline">先试示例</Button></Link>
        </article>

        <article className="rounded-2xl border-2 border-[var(--interve-brand-accent)] bg-white p-6">
          <h2 className="text-ui-xl font-medium">专业版月卡</h2>
          <p className="mt-2 text-ui-3xl font-semibold">$29 / 月</p>
          <ul className="mt-4 flex flex-col gap-2 text-ui-sm text-[var(--interve-text-secondary)]">
            <li>托管模型调用，无需自备密钥</li>
            <li>额度按套餐计发，账本在服务端</li>
            <li>同一套四条赛道与证据级复盘</li>
          </ul>
          <div className="mt-6"><CheckoutButton plan="monthly" label="订阅月卡" /></div>
        </article>

        <article className="rounded-2xl border border-[var(--interve-border)] bg-white p-6">
          <h2 className="text-ui-xl font-medium">专业版季卡</h2>
          <p className="mt-2 text-ui-3xl font-semibold">$99 / 季</p>
          <ul className="mt-4 flex flex-col gap-2 text-ui-sm text-[var(--interve-text-secondary)]">
            <li>月卡全部权益</li>
            <li>季度结算，单价更低</li>
            <li>新赛道与 Case 随仓库同步</li>
          </ul>
          <div className="mt-6"><CheckoutButton plan="quarterly" label="订阅季卡" /></div>
        </article>
      </section>

      <p className="text-ui-xs text-[var(--interve-text-secondary)]">
        当前运行在 {APP_MODE} 模式；自带密钥自托管 {FEATURES.byok ? "可用" : "未开放"}。价格编号由服务端环境变量持有，页面金额为示例占位。
      </p>
    </main>
  );
}
