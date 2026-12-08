import React from "react";
import Link from "next/link";
import { CASES, casesForDomain } from "@/lib/case-bank";
import { SCENARIO_PACKS, packToolsLabel } from "@/lib/scenario-packs";

/**
 * The scenario-pack strip: the one place the homepage says out loud that the
 * engine is not a single-vertical interview tool.
 *
 * Counts come from CASES and SCENARIO_PACKS rather than being written into the
 * copy, so adding a pack cannot leave the homepage quoting an old total. No
 * literal digits live in this file for the same reason the other home sections
 * have none: `tests/unit/user-facing-numbers.test.ts` requires every visible
 * number to have an owner in code.
 */
export function ScenarioPacksSection() {
  return (
    <section id="packs" className="flex flex-col items-center gap-10">
      <div className="text-center">
        <h2 className="text-3xl font-semibold text-[var(--interve-text-title)] mb-4">一套引擎，四个实战领域</h2>
        <p className="text-[var(--interve-text-secondary)]">
          {CASES.length} 个场景包内场景共用浏览器真沙盒、白板、语音与 Agentic 协作陷阱；评分标尺按领域校准。
        </p>
      </div>

      <div className="grid w-full grid-cols-1 gap-6 md:grid-cols-2">
        {SCENARIO_PACKS.map((pack) => (
          <Link
            key={pack.id}
            href={`/cases?domain=${pack.domain}`}
            data-testid={`home-pack-${pack.domain}`}
            className="interve-glass flex flex-col gap-3 rounded-xl p-7 transition-transform hover:-translate-y-1 hover:interve-shadow-md duration-[var(--motion-moderate)]"
          >
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--interve-text-secondary)]">
              <span className="rounded-full bg-[var(--interve-brand-surface)] px-2 py-0.5 text-[var(--interve-brand-accent)]">{pack.nameZh}</span>
              <span>{casesForDomain(pack.domain).length} 个场景</span>
            </div>
            <h3 className="text-lg font-semibold text-[var(--interve-text-title)]">{pack.name}</h3>
            <p className="text-ui-base leading-relaxed text-[var(--interve-text-secondary)]">{pack.tagline}</p>
            <p className="mt-auto text-xs text-[var(--interve-text-placeholder)]">{packToolsLabel(pack)}</p>
          </Link>
        ))}
      </div>

      <p className="text-center text-sm leading-6 text-[var(--interve-text-secondary)]">
        想把 Agentic 陷阱直接当评测题做？公开协议与陷阱分类在{" "}
        <Link href="/benchmarks" className="text-[var(--interve-brand-accent)] underline-offset-4 hover:underline">
          Agentic 陷阱对抗评测榜
        </Link>
        ，同款陷阱可在免费沙盒里现场挑战。
      </p>
    </section>
  );
}
