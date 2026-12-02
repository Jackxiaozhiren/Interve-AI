'use client'

/**
 * S5 slice 5: interactive dashboard island. The list is delivered by the
 * server shell through `initial`; only a missing parallel session
 * (`unavailable`) falls back to the original browser read. An empty list is a
 * valid `ok` and renders the empty dashboard, never a fallback.
 */
import { useEffect, useState, useCallback } from "react";
import { ProtectedRoute } from "@/components/auth";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { buttonVariants } from "@/components/ui/button";
import { SpotlightCard } from "@/components/ui/spotlight-card";
import { db, type Interview } from "@/lib/db";
import type { ServerListRead } from "@/lib/supabase/server-reads";
import { sessionScore, toEvaluationView } from "@/lib/eval-compat";
import { radarSeries, summarizeReadiness } from "@/lib/dashboard-stats";
import { READINESS_META, type ReadinessLevel } from "@/ai/evaluation-contract";
import { bentoContainerVariant, bentoCardVariant, fadeUpVariant } from "@/lib/motion";

import { DashboardSkeleton } from "@/components/dashboard/DashboardSkeleton";
import { EmptyDashboardState } from "@/components/dashboard/EmptyDashboardState";
import { PageHeader, StatusBadge } from "@/components/data";
import { SessionDetailModal } from "@/components/dashboard/SessionDetailModal";
import { ContinuousLearning } from "@/components/dashboard/ContinuousLearning";
import { AchievementShowcase } from "@/components/dashboard/AchievementShowcase";
import { GrowthTrendChart, type TrendDataPoint } from "@/components/dashboard/GrowthTrendChart";
import { SkillBreakdownChart } from "@/components/dashboard/SkillBreakdownChart";
import { SystemTelemetry } from "@/components/dashboard/SystemTelemetry";
import { ProgressInsights } from "@/components/dashboard/ProgressInsights";

import {
  Plus,
  ChartLine,
  Trophy,
  ClockCountdown,
  Target,
  UserCircle,
  CalendarBlank,
  Play,
} from "@phosphor-icons/react";
import { format } from "date-fns";

type DashboardClientProps = {
  initial: ServerListRead<Interview>;
};

export default function DashboardPage({ initial }: DashboardClientProps) {
  const [sessions, setSessions] = useState<Interview[]>(
    initial.status === "ok" ? initial.value : []
  );
  const [isLoading, setIsLoading] = useState(initial.status === "unavailable");
  const [selectedSession, setSelectedSession] = useState<Interview | null>(null);
  const router = useRouter();

  const loadSessions = useCallback(async () => {
    try {
      const data = await db.interviews.orderBy('createdAt').reverse().toArray();
      setSessions(data);
    } catch (error) {
      console.error("Failed to load sessions:", error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    // S5: a valid server session already delivered the list. Only the
    // "unavailable" case falls back to the original browser read, so a failed
    // parallel session degrades instead of blocking the page.
    if (initial.status !== "unavailable") return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadSessions();
  }, [initial.status, loadSessions]);

  const completedSessions = sessions.filter(s => s.status === 'completed');
  const totalSessions = sessions.length;
  // One owner for the headline and the trend: average over the sessions that
  // actually have a renderable evaluation, with that count surfaced next to the
  // number. `sessionScore(s) ?? 0` here used to count an unevaluated session as
  // a zero, while `progress.ts` beside it excluded the same row from its own
  // averages — two answers to one question on one screen.
  const readiness = summarizeReadiness(sessions);
  const trendData: TrendDataPoint[] = readiness.trend;

  // Radar data from latest and first session
  const latestCompleted = completedSessions.length > 0
    ? completedSessions.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0]
    : null;
  const firstCompleted = completedSessions.length > 0
    ? completedSessions.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())[0]
    : null;

  // Radar data: V2 dimensions when available, else legacy subjects. The axes
  // themselves come from `radarSeries`, which drops any subject nobody scored —
  // the card used to `?? 0` every absent axis, so a candidate with three
  // dimensions saw three invented ones, and a first session that predates an
  // axis was shown as having scored 0 on it.
  const latestView = latestCompleted ? toEvaluationView(latestCompleted) : null;
  const firstView = firstCompleted ? toEvaluationView(firstCompleted) : null;
  const radarSubjects: { id: string; name: string }[] =
    latestView && latestView.dimensions.length > 0
      ? latestView.dimensions.slice(0, 6).map((d) => ({ id: d.id, name: d.name }))
      : [
          { id: "logic", name: "Logic" },
          { id: "expression", name: "Expression" },
          { id: "confidence", name: "Confidence" },
          { id: "pressure", name: "Pressure" },
          { id: "bodyLanguage", name: "Body Lang" },
          { id: "professionalism", name: "Professional" },
        ];
  const scoresOf = (
    view: { dimensions: { id: string; score100?: number }[] } | null,
    legacy: Interview["radarScores"] | undefined
  ): Record<string, number | null | undefined> | undefined =>
    view && view.dimensions.length > 0
      ? Object.fromEntries(view.dimensions.map((d) => [d.id, d.score100]))
      : legacy;
  const radar = radarSeries(
    scoresOf(latestView, latestCompleted?.radarScores),
    scoresOf(firstView, firstCompleted?.radarScores),
    radarSubjects
  );

  const handleStartMock = () => router.push("/setup");

  if (isLoading) {
    return (
      <ProtectedRoute>
        <DashboardSkeleton />
      </ProtectedRoute>
    );
  }

  if (totalSessions === 0) {
    return (
      <ProtectedRoute>
        <EmptyDashboardState onStartMock={handleStartMock} />
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="space-y-12 pb-20">
        {/* Header：全站统一 PageHeader（Step 3 · Review 叙事） */}
        <motion.div
          initial="hidden"
          animate="visible"
          variants={fadeUpVariant}
        >
          <PageHeader
            eyebrow="面试成长"
            title="控制台"
            description={`${completedSessions.length} 次已完成的模拟面试`}
            actions={
              <Link
                href="/setup"
                className={buttonVariants({ variant: "primary", className: "gap-2" })}
              >
                <Plus weight="regular" className="h-4 w-4" />
                开始一场练习
              </Link>
            }
          />
        </motion.div>

        {/* Stats Bento Grid */}
        <motion.div
          initial="hidden"
          animate="visible"
          variants={bentoContainerVariant}
          className="grid grid-cols-1 md:grid-cols-12 gap-6"
        >
          {/* Total Sessions Card */}
          <motion.div variants={bentoCardVariant} className="md:col-span-4">
            <SpotlightCard className="h-full p-5">
              <div className="mb-4 flex items-center gap-2 text-[var(--interve-text-secondary)]">
                <ChartLine weight="regular" className="h-4 w-4" />
                <span className="text-ui-sm">模拟面试</span>
              </div>
              <div className="mb-2 text-ui-2xl font-medium leading-none tabular-nums text-[var(--interve-text-title)]">
                {totalSessions}
              </div>
              <p className="text-xs text-[var(--interve-text-secondary)]">累计 · 已完成 {completedSessions.length} 场</p>
            </SpotlightCard>
          </motion.div>

          {/* Average Score Card */}
          <motion.div variants={bentoCardVariant} className="md:col-span-4">
            <SpotlightCard className="h-full p-5">
              <div className="mb-4 flex items-center gap-2 text-[var(--interve-text-secondary)]">
                <Target weight="regular" className="h-4 w-4" />
                <span className="text-ui-sm">平均得分</span>
                <span className="ml-auto text-xs tabular-nums">{readiness.scoredCount}/{readiness.totalCount} 已评分</span>
              </div>
              <div className="mb-2 text-ui-2xl font-medium leading-none tabular-nums text-[var(--interve-text-title)]">
                {readiness.average === null ? (
                  <span aria-label="尚无已评分的面试">—</span>
                ) : (
                  <>{readiness.average}<span className="ml-1 text-base text-[var(--interve-text-secondary)]">/100</span></>
                )}
              </div>
              <div className="mt-4 h-1 w-full overflow-hidden rounded-full bg-[var(--interve-bg-accent)]">
                <div
                  className="h-full rounded-full bg-[var(--interve-brand-accent)]"
                  style={{ width: `${readiness.average ?? 0}%` }}
                />
              </div>
            </SpotlightCard>
          </motion.div>

          {/* Latest Session Quick Card */}
          <motion.div variants={bentoCardVariant} className="md:col-span-4">
            <SpotlightCard className="h-full p-5">
              <div className="mb-4 flex items-center gap-2 text-[var(--interve-text-secondary)]">
                <ClockCountdown weight="regular" className="h-4 w-4" />
                <span className="text-ui-sm">最近一场</span>
                <span className="ml-auto text-xs tabular-nums">
                  {sessions[0]?.createdAt ? format(new Date(sessions[0].createdAt), "yyyy-MM-dd") : "—"}
                </span>
              </div>
              <h4 className="mb-3 text-base font-medium leading-snug text-[var(--interve-text-title)] line-clamp-2">
                {sessions[0]?.title || "未命名面试"}
              </h4>
              {/* Phase 4: readiness (V2) or badged legacy verdict. */}
              {(() => {
                const v = sessions[0] ? toEvaluationView(sessions[0]) : null;
                if (!v || v.kind === "none") return null;
                const label = v.legacy
                  ? v.readinessLabel ?? "Legacy"
                  : v.readinessLabel
                    ? READINESS_META[v.readinessLabel as ReadinessLevel]?.label ?? v.readinessLabel
                    : "Pending";
                return (
                  <StatusBadge
                    status={v.legacy ? "legacy" : v.readinessLabel}
                    label={v.legacy ? label : `${label}${v.readinessLabel && v.readinessLabel in READINESS_META ? ` (${READINESS_META[v.readinessLabel as ReadinessLevel].labelZh})` : ""}`}
                  />
                );
              })()}
            </SpotlightCard>
          </motion.div>
        </motion.div>

        {/* Growth Trend & Radar Charts */}
        {completedSessions.length > 0 && (
          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: "-50px" }}
            variants={bentoContainerVariant}
            className="grid grid-cols-1 lg:grid-cols-2 gap-6"
          >
            {/* Growth Trend */}
            <motion.div variants={bentoCardVariant}>
              <SpotlightCard className="p-5">
                <div className="mb-6">
                  <h3 className="text-base font-medium text-[var(--interve-text-title)]">得分趋势</h3>
                  <p className="mt-1 text-xs text-[var(--interve-text-secondary)]">每次练习的得分变化</p>
                </div>
                {trendData.length > 1 ? (
                  <GrowthTrendChart
                    trendData={trendData}
                    onSessionClick={(sessionId) => {
                      const session = sessions.find(s => String(s.id) === sessionId);
                      if (session) setSelectedSession(session);
                    }}
                  />
                ) : (
                  <div className="h-[280px] flex items-center justify-center text-muted-foreground text-sm">
                    Complete at least 2 sessions to see your growth trend
                  </div>
                )}
              </SpotlightCard>
            </motion.div>

            {/* Skill Radar */}
            <motion.div variants={bentoCardVariant}>
              <SpotlightCard className="p-5">
                <div className="mb-6">
                  <h3 className="text-base font-medium text-[var(--interve-text-title)]">能力维度</h3>
                  <p className="mt-1 text-xs text-[var(--interve-text-secondary)]">
                    {radar.axes.length === 0
                      ? "尚无已评分的维度"
                      : radar.comparable
                        ? "最近一场与首场对比"
                        : "最近一场"}
                  </p>
                </div>
                {radar.axes.length > 0 ? (
                  <SkillBreakdownChart
                    radarData={radar.axes}
                    showFirst={radar.comparable}
                  />
                ) : (
                  <div className="h-[280px] flex items-center justify-center text-muted-foreground text-sm px-6 text-center">
                    {completedSessions.length > 0
                      ? "This session has no scored dimensions yet — the breakdown appears once an evaluation lands."
                      : "Complete a session to see your skill breakdown"}
                  </div>
                )}
              </SpotlightCard>
            </motion.div>
          </motion.div>
        )}

        {/* Delivery Telemetry Trends */}
        <ContinuousLearning />

        {/* Progress Pulse (Phase 7: beyond averages) */}
        <ProgressInsights sessions={sessions} />

        {/* System Telemetry */}
        <SystemTelemetry />

        {/* Achievements */}
        <AchievementShowcase />

        {/* Session History */}
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-50px" }}
          variants={fadeUpVariant}
          className="pt-4"
        >
          <div className="mb-6">
            <h2 className="text-2xl font-medium text-[var(--interve-text-title)]">练习记录</h2>
            <p className="mt-1 text-sm text-[var(--interve-text-secondary)]">点开任意一场，查看完整复盘</p>
          </div>

          <motion.div
            className="flex flex-col gap-5"
            variants={bentoContainerVariant}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
          >
            {sessions.map((session) => (
              <motion.div
                key={session.id}
                variants={bentoCardVariant}
                onClick={() => setSelectedSession(session)}
                // Phase 9: keyboard-operable session cards (was mouse-only).
                role="button"
                tabIndex={0}
                aria-label={`查看面试详情：${session.title || "Untitled Session"}`}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedSession(session);
                  }
                }}
                className="rounded-xl border border-[var(--interve-border)] bg-white p-5 transition-colors duration-150 ease-[var(--ease-primary)] hover:bg-[var(--interve-bg-secondary)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--interve-brand-accent)]"
              >
                <div className="flex items-center gap-4">
                  {/* Score Circle (Phase 4: unified V2/legacy score). At 390px
                      an 80px circle plus 32px gutters left the title 87px wide
                      and pushed the readiness badge past the clipped edge. */}
                  <div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-full border border-[var(--interve-border)] bg-[var(--interve-bg-secondary)]">
                    {sessionScore(session) !== null ? (
                      <span className="text-xl font-medium leading-none tabular-nums text-[var(--interve-text-title)]">
                        {sessionScore(session)}
                      </span>
                    ) : (
                      <UserCircle weight="regular" className="h-6 w-6 text-[var(--interve-text-placeholder)]" />
                    )}
                  </div>

                  {/* Session Info */}
                  <div className="flex-1 min-w-0">
                    <h3 className="truncate text-base font-medium text-[var(--interve-text-title)]">
                      {session.title || "未命名面试"}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2 sm:gap-4 mt-2">
                      <span className="flex items-center gap-1.5 text-sm text-slate-500">
                        <CalendarBlank weight="regular" className="w-4 h-4" />
                        {format(new Date(session.createdAt), "yyyy-MM-dd HH:mm")}
                      </span>
                      <StatusBadge status={session.status} />
                      {(() => {
                        const v = toEvaluationView(session);
                        if (v.kind === "none" || !v.readinessLabel) return null;
                        const label = v.legacy
                          ? v.readinessLabel
                          : READINESS_META[v.readinessLabel as ReadinessLevel]?.label ?? v.readinessLabel;
                        return (
                          <span className="inline-flex items-center gap-1.5 text-xs text-[var(--interve-text-secondary)]">
                            <Trophy weight="regular" className="h-3.5 w-3.5" />
                            {label}
                          </span>
                        );
                      })()}
                    </div>
                  </div>

                  {/* Action */}
                  <div className="shrink-0 text-[var(--interve-text-secondary)]">
                    <Play weight="regular" className="h-5 w-5" />
                  </div>
                </div>
              </motion.div>
            ))}
          </motion.div>
        </motion.div>

        {/* Session Detail Modal */}
        <AnimatePresence>
          {selectedSession && (
            <SessionDetailModal
              session={selectedSession}
              onClose={() => setSelectedSession(null)}
            />
          )}
        </AnimatePresence>
      </div>
    </ProtectedRoute>
  );
}
