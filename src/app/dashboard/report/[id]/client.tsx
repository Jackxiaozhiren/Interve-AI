"use client";

/**
 * S5 slice 4: interactive report island. The row is delivered by the server
 * shell through `initial`; only a missing parallel session (`unavailable`)
 * falls back to the original browser read. `not_found` is a real answer and
 * renders the error state without a second fetch.
 */
import React, { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { db, type Interview } from "@/lib/db";
import type { ServerRead } from "@/lib/supabase/server-reads";
import { motion } from "framer-motion";
import { 
  ArrowLeft, FileText, CheckCircle, XCircle,
  Lightbulb, ShieldCheck, UsersThree, ChartLineUp, Clock,
  Quotes, Code
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/data";
import { ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, Radar, Tooltip as RechartsTooltip } from "recharts";
import { DynamicLoader } from "@/components/ui/DynamicLoader";
import { ReplayTimeline } from "@/components/interview/ReplayTimeline";
import { BookOpen, ChatTeardropText, Compass, Users } from "@phosphor-icons/react";
import { toEvaluationView } from "@/lib/eval-compat";
import { WPM_REFERENCE_BAND } from "@/lib/interview/delivery-metrics";
import { retryPracticeHref } from "@/lib/retry-link";
import { ReadinessBadge, ReadinessDisclaimer, LegacyBanner, DimensionsSection, StrengthsDrills, DrillPlan } from "@/components/patterns/EvaluationView";
import { StaffRewriteSection } from "@/components/patterns/StaffRewriteSection";
import { ScorecardActions } from "@/components/evaluation/ScorecardActions";
import { TopImprovements } from "@/components/evaluation/TopImprovements";
import { FairnessCard } from "@/components/evaluation/FairnessCard";
import fairnessAudit from "@/data/fairness-audit.json";
import { DisputePanel } from "@/components/evaluation/DisputePanel";
import { ShareReportButton } from "@/components/evaluation/ShareReportButton";
import { CohortCard } from "@/components/evaluation/CohortCard";
import { topImprovements } from "@/lib/report-improvements";
import { readReportCodeValidation } from "@/lib/interview/board-state";
import type { StoredCodeValidation } from "@/lib/code-check/types";
import { CodeValidationEvidenceCard } from "@/components/evaluation/CodeValidationEvidenceCard";
import { CopilotAuditCard } from "@/components/evaluation/CopilotAuditCard";
import { BetaFeedbackBar } from "@/components/evaluation/BetaFeedbackBar";

const renderFlawsWithSTAR = (flawsText: string) => {
  if (!flawsText) return null;
  const starRegex = /\[(S|T|A|R):\s*([^\]]+)\]/g;
  const stars: { letter: string, status: string, isSuccess: boolean }[] = [];
  
  const cleanText = flawsText.replace(starRegex, '').trim();
  const matches = [...flawsText.matchAll(starRegex)];
  
  matches.forEach(m => {
    const statusStr = m[2].trim();
    const isSuccess = ['✔️', '✅', '✓', 'yes', 'true', 'ok', '1'].includes(statusStr.toLowerCase());
    stars.push({ letter: m[1], status: statusStr, isSuccess });
  });

  const getStarLabel = (letter: string) => {
    switch(letter) {
      case 'S': return 'Situation (情境)';
      case 'T': return 'Task (任务)';
      case 'A': return 'Action (行动)';
      case 'R': return 'Result (结果)';
      default: return letter;
    }
  };

  if (stars.length === 0) {
    return (
      <div className="text-sm text-rose-700">
        <span className="font-bold mr-2">发现的问题 (Flaws):</span>
        {flawsText}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {stars.map((star, i) => (
          <div key={i} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border ${star.isSuccess ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'}`}>
            <span>{getStarLabel(star.letter)}:</span>
            {star.isSuccess ? <CheckCircle weight="fill" className="w-4 h-4" /> : <XCircle weight="fill" className="w-4 h-4" />}
          </div>
        ))}
      </div>
      {cleanText && (
         <div className="text-sm text-slate-700 bg-white/60 p-4 rounded-xl border border-slate-100">
           <span className="font-bold text-slate-800 mr-2">STAR 深度解析:</span>
           {cleanText}
         </div>
      )}
    </div>
  );
};

const fadeIn = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6 } }
};

const staggerContainer = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1 }
  }
};

type ReportClientProps = {
  id: string;
  initial: ServerRead<Interview>;
};

// The local evidence mirror is written once at settlement, before this route
// is opened. useSyncExternalStore reads it with a stable snapshot identity so
// hydration starts from `null` on the server and never re-renders in a loop.
const noopSubscribe = () => () => {};
const validationCache = new Map<string, StoredCodeValidation | null>();
function reportValidationSnapshot(id: string): StoredCodeValidation | null {
  if (!validationCache.has(id)) validationCache.set(id, readReportCodeValidation(id));
  return validationCache.get(id) ?? null;
}

export default function InterviewReportPage({ id, initial }: ReportClientProps) {
  const router = useRouter();
  const [interview, setInterview] = useState<Interview | null>(
    initial.status === "ok" ? initial.value : null
  );
  const [isLoading, setIsLoading] = useState(initial.status === "unavailable");
  const [error, setError] = useState(
    initial.status === "not_found" ? "Interview not found" : ""
  );
  const [currentTimelineTime, setCurrentTimelineTime] = useState(0);
  // P0-2: which turn the reader just asked to see, so the citation lands on
  // something instead of merely scrolling near it.
  const [citedMessageId, setCitedMessageId] = useState<string | null>(null);
  // V3: code-validation evidence is a bounded local mirror written at
  // settlement. A report without a challenge has no mirror and renders no box.
  const codeValidation = useSyncExternalStore(
    noopSubscribe,
    () => reportValidationSnapshot(id),
    () => null
  );

  useEffect(() => {
    // S5: a valid server session already delivered the row. Only the
    // "unavailable" case falls back to the original browser read, so a failed
    // parallel session degrades instead of blocking the page; a real
    // "not_found" answer must not trigger a second fetch.
    if (initial.status !== "unavailable" || !id) return;
    async function loadInterview() {
      try {
        const data = await db.interviews.get(Number(id));
        if (data) {
          setInterview(data);
        } else {
          setError("Interview not found");
        }
      } catch {
        setError("Failed to load interview report");
      } finally {
        setIsLoading(false);
      }
    }
    void loadInterview();
  }, [id, initial.status]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <DynamicLoader phrases={["正在生成深度分析报告..."]} />
      </div>
    );
  }

  if (error || !interview) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 px-4">
        <ErrorState
          title="报告加载失败"
          message={error || "未找到对应的面试记录"}
          backHref="/dashboard"
          backLabel="返回控制台"
        />
      </div>
    );
  }

  const { radarScores, qaReview, verdictRationale, culturalTraits, timelineEvents, transcript } = interview;
  // Phase 4: single view model over V2 (evidence-grounded) and legacy rows.
  const view = toEvaluationView(interview);

  // Where the roadmap actually lives depends on which model produced the row. Legacy
  // rows carry it at the top level; V2 rows keep it inside `evaluationV2`, because that
  // is where the contract puts it (evaluation-contract.ts:91) and where the settlement
  // writes it (useInterviewSettlement.ts:112). Reading only the top-level field meant
  // "next steps" — the section a candidate opens the report for — was never rendered on
  // any V2 report at all. The fallback is the fix, not a new copy of the data.
  const trainingRoadmap = interview.trainingRoadmap ?? interview.evaluationV2?.trainingRoadmap;

  const timelineDuration = timelineEvents && timelineEvents.length > 0 
    ? timelineEvents[timelineEvents.length - 1].timestamp + 10000 // Add 10s buffer
    : 600000;

  const handleSeek = (timestamp: number) => {
    setCurrentTimelineTime(timestamp);
    // Attempt to scroll to the corresponding transcript message if it exists
    const element = document.getElementById(`transcript-time-${timestamp}`);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  // P0-2: the three improvements the report opens with, each derived from a
  // dimension's own improvement + evidence (never invented), with the round it
  // came from located in the transcript.
  const firstScreen = topImprovements(view, transcript ?? []);

  const handleCite = (messageId: string) => {
    setCitedMessageId(messageId);
    // Matched through the dataset rather than a selector: message ids are
    // caller-supplied strings, and interpolating one into a CSS selector is how
    // a quote mark turns a jump into a crash.
    const target = Array.from(document.querySelectorAll<HTMLElement>("[data-transcript-id]")).find(
      (el) => el.dataset.transcriptId === messageId,
    );
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  // Radar: V2 dimensions (up to 6) or legacy 5-subject scores. Historical
  // bodyLanguage values render if present; nothing new is written (Phase 3).
  const radarData = view.kind === "v2"
    ? view.dimensions.slice(0, 6).map((d) => ({ subject: d.name, A: d.score100, fullMark: 100 }))
    : radarScores ? [
      { subject: '逻辑思维 (Logic)', A: radarScores.logic || 0, fullMark: 100 },
      { subject: '表达沟通 (Expression)', A: radarScores.expression || 0, fullMark: 100 },
      { subject: '专业度 (Professionalism)', A: radarScores.professionalism || 0, fullMark: 100 },
      { subject: '自信心 (Confidence)', A: radarScores.confidence || 0, fullMark: 100 },
      { subject: '抗压能力 (Pressure)', A: radarScores.pressure || 0, fullMark: 100 },
    ] : [];

  return (
    <div className="min-h-screen bg-[#FAFAFA] font-sans selection:bg-indigo-100 selection:text-indigo-900 pb-20">
      {/* Background Decor */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-indigo-500/5 blur-[120px] rounded-full" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-violet-500/5 blur-[120px] rounded-full" />
        <div 
          className="absolute inset-0 opacity-[0.015]"
          style={{ backgroundImage: 'radial-gradient(#000 1px, transparent 1px)', backgroundSize: '32px 32px' }}
        />
      </div>

      {/* The shell's <main> already carries `p-5` at phone width; a second
          `px-6` here stacked 44px of gutter on each side and left the whole
          report in a 302px column. From sm up, keep the original inset. */}
      <main className="max-w-6xl mx-auto px-0 sm:px-6 pt-8 relative z-10">
        <motion.div initial="hidden" animate="visible" variants={staggerContainer} className="space-y-8">
          
          {/* Header */}
          {/* Below sm the badge moves under the heading instead of competing for
              the same row: at 390px the row split 302px between them and left
              the title a 124px column, so eight characters at 30px stacked into
              three lines. */}
          <motion.div variants={fadeIn} className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              {/* The ghost button is 36px tall; on a phone that is below the
                  44px touch target every other dashboard control now meets.
                  sm: restores the desktop height so the visual baselines do not move. */}
              <Button variant="ghost" onClick={() => router.push("/dashboard")} className="mb-2 min-h-11 text-slate-500 hover:text-slate-900 -ml-2 sm:min-h-0">
                <ArrowLeft className="w-4 h-4 mr-2" /> 返回控制台
              </Button>
              <p className="mb-2 font-mono text-ui-2xs font-bold uppercase tracking-[0.18em] text-muted-foreground">
                Step 3 · Review
              </p>
              <h1 className="text-3xl font-serif font-bold text-slate-900 tracking-tight">面试综合评估报告</h1>
              <p className="text-slate-500 mt-2 flex items-center gap-2">
                <Clock className="w-4 h-4" /> 
                {new Date(interview.createdAt).toLocaleString()} | 职位: {interview.title || '未知'}
              </p>
            </div>
            
            {/* Phase 4: readiness for V2 rows, badged legacy verdicts for history. No hire decisions are produced anymore. */}
            <div>
              <ReadinessBadge view={view} />
              {!view.legacy && <ReadinessDisclaimer />}
            </div>
          </motion.div>

          {/* P0-2: the first screen — what to change, and the words it came from. */}
          <motion.div variants={fadeIn}>
            <TopImprovements items={firstScreen} onCite={handleCite} />
          </motion.div>

          {/* Training Roadmap */}
          {trainingRoadmap && (
            <motion.div variants={fadeIn} className="bg-white/70 backdrop-blur-xl border border-white rounded-3xl p-8 interve-shadow-card col-span-1 lg:col-span-2">
              <h3 className="text-xl font-bold text-slate-800 mb-6 flex items-center gap-3">
                <Compass className="w-6 h-6 text-indigo-500" />
                下一步练什么
              </h3>
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* 技术重点 */}
                <div className="bg-white/50 rounded-2xl p-6 border border-white/60">
                  <h4 className="font-semibold text-slate-800 flex items-center gap-2 mb-4">
                    <Code className="w-5 h-5 text-blue-500" />
                    技术重点
                  </h4>
                  <div className="space-y-3">
                    {trainingRoadmap.technical.map((item) => (
                      <p key={item} className="text-sm text-slate-600 leading-relaxed">
                        {item}
                      </p>
                    ))}
                  </div>
                </div>

                {/* 行为与表达 */}
                <div className="bg-white/50 rounded-2xl p-6 border border-white/60">
                  <h4 className="font-semibold text-slate-800 flex items-center gap-2 mb-4">
                    <Users className="w-5 h-5 text-emerald-500" />
                    行为与表达
                  </h4>
                  <div className="space-y-3">
                    {trainingRoadmap.behavioral.map((item) => (
                      <p key={item} className="text-sm text-slate-600 leading-relaxed">
                        {item}
                      </p>
                    ))}
                  </div>
                </div>

                {/* 推荐资源 */}
                <div className="bg-white/50 rounded-2xl p-6 border border-white/60">
                  <h4 className="font-semibold text-slate-800 flex items-center gap-2 mb-4">
                    <BookOpen className="w-5 h-5 text-purple-500" />
                    推荐资源
                  </h4>
                  <div className="space-y-3">
                    {trainingRoadmap.resources.map((item) => (
                      <p key={item} className="text-sm text-slate-600 leading-relaxed">
                        {item}
                      </p>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* Fairness: the measured flip rate, or a plain statement that the
              audit has not run. A zero produced by absence is not evidence. */}
          <motion.div variants={fadeIn}>
            <FairnessCard audit={fairnessAudit} />
          </motion.div>

          {/* The link a candidate would actually send someone, placed after the
              read rather than before it: it carries the report without the
              verbatim evidence or the per-question review. */}
          <motion.div variants={fadeIn}>
            <ShareReportButton
              interviewId={typeof interview.id === "number" ? interview.id : null}
              view={view}
              roadmap={trainingRoadmap}
            />
          </motion.div>

          {/* Replay Timeline */}
          {timelineEvents && timelineEvents.length > 0 && (
            <motion.div variants={fadeIn} className="bg-white/70 backdrop-blur-xl border border-white rounded-3xl p-8 interve-shadow-card mb-8">
              <div className="flex items-center gap-3 mb-6">
                <div className="p-2.5 bg-sky-50 text-sky-600 rounded-xl">
                  <Clock className="w-5 h-5" weight="fill" />
                </div>
                <h2 className="text-xl font-bold text-slate-800">面试时间轴 (Replay Timeline)</h2>
              </div>
              <div className="bg-slate-50/50 rounded-2xl p-6 border border-slate-100">
                <ReplayTimeline 
                  events={timelineEvents} 
                  currentTime={currentTimelineTime} 
                  duration={timelineDuration} 
                  onSeek={handleSeek} 
                />
              </div>
            </motion.div>
          )}

          {/* Rationale & Radar */}
          <motion.div variants={staggerContainer} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            
            <motion.div variants={fadeIn} className="lg:col-span-2 bg-white/70 backdrop-blur-xl border border-white rounded-3xl p-8 interve-shadow-card">
              <div className="flex items-center gap-3 mb-6">
                <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                  <FileText className="w-5 h-5" weight="fill" />
                </div>
                <h2 className="text-xl font-bold text-slate-800">总评分析 (Readiness Rationale)</h2>
              </div>
              {view.legacy && <div className="mb-4"><LegacyBanner text={view.disclaimer} /></div>}
              <p className="text-slate-700 leading-relaxed text-lg">
                {view.readinessRationale || verdictRationale || "暂无总评数据。"}
              </p>

              <DeliveryCoach stats={interview.deliveryStats} />
            </motion.div>

            <motion.div variants={fadeIn} className="bg-white/70 backdrop-blur-xl border border-white rounded-3xl p-8 interve-shadow-card flex flex-col items-center">
              <div className="w-full flex items-center gap-3 mb-2">
                <div className="p-2.5 bg-violet-50 text-violet-600 rounded-xl">
                  <ChartLineUp className="w-5 h-5" weight="fill" />
                </div>
                <h2 className="text-xl font-bold text-slate-800">能力雷达图</h2>
              </div>
              
              {/* `svg:not(:root)` is `overflow: hidden` by UA stylesheet. At
                  390px a long axis name such as `star_completeness` is drawn
                  past the viewBox and silently cut, even though the text is
                  still inside the viewport. Let it paint into the card's own
                  padding instead; from sm up the chart is wide enough that
                  nothing reaches the edge. */}
              <div className="w-full h-[280px] -mt-4 [&_.recharts-surface]:overflow-visible">
                {radarData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={280}>
                    <RadarChart cx="50%" cy="50%" outerRadius="70%" data={radarData}>
                      <PolarGrid stroke="#e2e8f0" />
                      <PolarAngleAxis dataKey="subject" tick={{ fill: '#64748b', fontSize: 11, fontWeight: 600 }} />
                      <Radar name="Candidate" dataKey="A" stroke="#8b5cf6" fill="#8b5cf6" fillOpacity={0.3} />
                      <RechartsTooltip 
                        contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)' }}
                        itemStyle={{ color: '#8b5cf6', fontWeight: 'bold' }}
                      />
                    </RadarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-muted-foreground">雷达图数据不可用</div>
                )}
              </div>
            </motion.div>
          </motion.div>

          {/* Dimensions (evidence-grounded for V2; transparency notes for legacy) */}
          <motion.div variants={fadeIn} className="bg-white/70 backdrop-blur-xl border border-white rounded-3xl p-8 interve-shadow-card">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2.5 bg-violet-50 text-violet-600 rounded-xl">
                <ChartLineUp className="w-5 h-5" weight="fill" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-800">能力维度评估 (Rubric Dimensions)</h2>
                <p className="text-sm text-slate-500">每个分数都附带原文证据与评估置信度</p>
              </div>
            </div>
            {view.dimensions.length > 0 ? (
              <DimensionsSection view={view} />
            ) : (
              <p className="text-muted-foreground">暂无维度数据。</p>
            )}
          </motion.div>

          {/* Local code check, shown only for cases that carried one. */}
          {codeValidation && (
            <motion.div variants={fadeIn}>
              <CodeValidationEvidenceCard evidence={codeValidation} />
            </motion.div>
          )}

          {/* 2026 Agentic mode: the assistant log, rendered for agentic rows only. */}
          {interview.interviewMode === "agentic" && (
            <motion.div variants={fadeIn}>
              <CopilotAuditCard
                entries={interview.copilotAudit ?? []}
                audit={interview.evaluationV2?.copilot_audit}
              />
            </motion.div>
          )}

          {/* V2 coaching layer: weakest dimensions rewritten at Staff bar. */}
          {view.kind === "v2" && view.dimensions.length > 0 && (
            <motion.div variants={fadeIn} className="bg-white/70 backdrop-blur-xl border border-white rounded-3xl p-8 interve-shadow-card">
              <StaffRewriteSection view={view} />
            </motion.div>
          )}

          {/* Exportable, privacy-bounded scorecard + anonymous share link. */}
          {view.kind === "v2" && view.dimensions.length > 0 && (
            <motion.div variants={fadeIn}>
              <ScorecardActions
                view={view}
                trackLabel={interview.interviewType ?? "General"}
              />
            </motion.div>
          )}

          {/* Same-track distribution. It only ever renders aggregates: the SQL
              hard-codes the 10-report floor and the 180-day window, and the
              component re-checks the floor before showing anything. */}
          {view.dimensions.length > 0 && (
            <motion.div variants={fadeIn}>
              <CohortCard
                interviewType={interview.interviewType ?? null}
                rubricId={view.rubricId}
                dimensions={view.dimensions}
                enabled={typeof interview.id === "number"}
              />
            </motion.div>
          )}

          {/* The report states a level about a person, so the person gets a
              recorded way to disagree. A local-only row has no id to write
              against, and the panel says so instead of offering a dead button. */}
          {view.dimensions.length > 0 && (
            <motion.div variants={fadeIn}>
              <DisputePanel
                interviewId={typeof interview.id === "number" ? interview.id : null}
                dimensions={view.dimensions.map((dim) => ({ id: dim.id, name: dim.name }))}
                existing={interview.reportDisputes}
              />
            </motion.div>
          )}

          {/* Strengths / gaps / drills (V2 only) */}
          {(view.strengths.length > 0 || view.weaknesses.length > 0 || view.nextDrills.length > 0) && (
            <motion.div variants={fadeIn} className="bg-white/70 backdrop-blur-xl border border-white rounded-3xl p-8 interve-shadow-card">
              <StrengthsDrills view={view} />
            </motion.div>
          )}

          {/* Drill plan from the curated bank (Phase 7 practice loop) */}
          <motion.div variants={fadeIn}>
            <DrillPlan view={view} />
          </motion.div>

          {/* Council Debate (legacy rows only — preserved history, not produced anymore) */}
          {/* The council verdict block was removed here. An advisor stance is a hire
              judgement about a person, which N2 forbids the product to display; the
              evaluation contract stopped producing these keys, and the display kept
              rendering whatever an old row held. */}

          {/* Cultural Traits */}
          {culturalTraits && culturalTraits.length > 0 && (
            <motion.div variants={fadeIn} className="bg-white/70 backdrop-blur-xl border border-white rounded-3xl p-8 interve-shadow-card">
              <div className="flex items-center gap-3 mb-6">
                <div className="p-2.5 bg-orange-50 text-orange-600 rounded-xl">
                  <ShieldCheck className="w-5 h-5" weight="fill" />
                </div>
                <h2 className="text-xl font-bold text-slate-800">行为与文化契合度 (Cultural Traits) <span className="text-xs font-bold text-muted-foreground align-middle">· 历史评估</span></h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {culturalTraits.map((trait, idx) => (
                  <div key={idx} className="p-5 border border-slate-100 rounded-2xl bg-white/50">
                    <div className="flex justify-between items-center mb-2">
                      <span className="font-bold text-slate-800">{trait.trait}</span>
                      <span className="text-sm font-black text-orange-500">{trait.score}/100</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full mb-3 overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-orange-400 to-rose-400 rounded-full" style={{ width: `${trait.score}%` }} />
                    </div>
                    <p className="text-sm text-slate-600 italic">&quot;{trait.evidence}&quot;</p>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {/* QA Review */}
          {qaReview && qaReview.length > 0 && (
            <motion.div variants={fadeIn} className="space-y-6 pt-4">
              <div className="flex items-center gap-3 px-2">
                <div className="p-2.5 bg-sky-50 text-sky-600 rounded-xl">
                  <Quotes className="w-5 h-5" weight="fill" />
                </div>
                <h2 className="text-2xl font-bold text-slate-800">QA 深度解析 (Q&A Review)</h2>
              </div>

              {qaReview.map((qa, index) => (
                <div key={index} className="bg-white/80 backdrop-blur-xl border border-slate-200/60 rounded-3xl p-8 shadow-sm">
                  <div className="mb-6">
                    <span className="inline-block px-3 py-1 bg-slate-100 text-slate-600 text-xs font-bold rounded-lg mb-3">Question {index + 1}</span>
                    <h3 className="text-lg font-semibold text-slate-900">{qa.question}</h3>
                    {/* Phase 7: QA → Retry */}
                    <a
                      href={retryPracticeHref(qa.question)}
                      className="inline-block mt-2 text-xs font-bold text-sky-600 hover:text-sky-500 hover:underline"
                    >
                      Retry this question →
                    </a>
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                    <div className="p-5 bg-slate-50/80 rounded-2xl border border-slate-100">
                      <div className="flex items-center gap-2 mb-3 text-slate-500">
                        <UsersThree className="w-4 h-4" />
                        <span className="text-xs font-bold uppercase">你的回答</span>
                      </div>
                      <p className="text-slate-700 text-sm leading-relaxed">{qa.userAnswer}</p>
                    </div>
                    <div className="p-5 bg-indigo-50/50 rounded-2xl border border-indigo-100/50">
                      <div className="flex items-center gap-2 mb-3 text-indigo-500">
                        <Lightbulb className="w-4 h-4" weight="fill" />
                        <span className="text-xs font-bold uppercase">完美重写参考</span>
                      </div>
                      <p className="text-slate-700 text-sm leading-relaxed">{qa.perfectRewrite}</p>
                    </div>
                  </div>

                  <div className="p-4 bg-slate-50/50 rounded-xl border border-slate-100/50">
                    {renderFlawsWithSTAR(qa.flaws)}
                  </div>
                </div>
              ))}
            </motion.div>
          )}

          {/* Transcript View */}
          {transcript && transcript.length > 0 && (
            <motion.div variants={fadeIn} className="bg-white/70 backdrop-blur-xl border border-white rounded-3xl p-8 interve-shadow-card mb-8">
              <div className="flex items-center gap-3 mb-6">
                <div className="p-2.5 bg-slate-100 text-slate-600 rounded-xl">
                  <ChatTeardropText className="w-5 h-5" weight="fill" />
                </div>
                <h2 className="text-xl font-bold text-slate-800">完整对话记录 (Transcript)</h2>
              </div>
              <div className="space-y-6 max-h-[500px] overflow-y-auto pr-4 scrollbar-thin scrollbar-thumb-slate-200">
                {transcript.map((msg, index) => {
                  const isUser = msg.role === 'user';
                  // Find if there's a timeline event near this message
                  const relatedEvent = timelineEvents?.find(e => e.messageId === msg.id || e.title.includes(msg.content.substring(0, 10)));
                  
                  return (
                    <div 
                      key={msg.id || index} 
                      id={relatedEvent ? `transcript-time-${relatedEvent.timestamp}` : undefined}
                      data-transcript-id={msg.id || undefined}
                      data-cited={citedMessageId && citedMessageId === msg.id ? "true" : undefined}
                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} transition-shadow duration-300 ${
                        citedMessageId && citedMessageId === msg.id
                          ? 'rounded-2xl ring-2 ring-indigo-300 ring-offset-4 ring-offset-white/70'
                          : ''
                      }`}
                    >
                      <span className="text-ui-2xs font-bold text-muted-foreground mb-1 uppercase tracking-wider">
                        {isUser ? 'You' : 'Interviewer'}
                      </span>
                      <div className={`px-5 py-3.5 rounded-2xl max-w-[85%] ${isUser ? 'bg-indigo-600 text-white rounded-tr-sm' : 'bg-slate-100 text-slate-800 rounded-tl-sm'}`}>
                        <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}

          <BetaFeedbackBar surface="report" />
        </motion.div>
      </main>
    </div>
  );
}

function DeliveryCoach({ stats }: {
  stats?: {
    wpm: number; fillerWords: number; interruptions?: number;
    avgAnswerSec?: number; avgRoundTripMs?: number; sttAvgConfidence?: number;
    ttftMs?: number; whisperMs?: number; ttsStartupMs?: number;
  }
}) {
  if (!stats) return null;

  const wpm = stats.wpm || 0;
  const filler = stats.fillerWords || 0;

  const advices = [];

  // Phase 8 (19.3): observable delivery notes only. WPM/filler counts are
  // measurements against a conventional 100–160 band — never evidence of
  // nervousness, confidence, or authority.
  const band = `${WPM_REFERENCE_BAND.low}–${WPM_REFERENCE_BAND.high}`;
  if (wpm > WPM_REFERENCE_BAND.high) {
    advices.push(`语速 ${wpm}，高于 ${band} 参考带。关键论点处有意停顿，听众更容易跟上。`);
  } else if (wpm > 0 && wpm < WPM_REFERENCE_BAND.low) {
    advices.push(`语速 ${wpm}，低于 ${band} 参考带。检查是否有过长停顿或断句，必要时做模拟录音对比。`);
  } else if (wpm > 0) {
    advices.push(`语速 ${wpm}，落在 ${band} 参考带内，节奏稳定。`);
  }

  // Filler Words Evaluation
  if (filler > 10) {
    advices.push(`口头禅共 ${filler} 次（参考带 ≤5）。试着用短暂停顿替代无意识的填充词。`);
  } else if (filler > 5) {
    advices.push(`口头禅 ${filler} 次，略高于参考带（≤5），仍有精进空间。`);
  } else {
    advices.push("口头禅控制在参考带内，表达连贯。");
  }

  return (
    <div className="mt-8 pt-6 border-t border-slate-100">
      {/* Phase 8 (19.3): measured values only; "—" when unmeasured. */}
      <div className="flex flex-wrap gap-8 mb-6">
        <div>
          <p className="text-xs text-muted-foreground font-bold uppercase mb-1">语速（字或词 / 分钟）</p>
          <p className="text-2xl font-serif text-slate-800">{wpm}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground font-bold uppercase mb-1">口头禅 (Filler Words)</p>
          <p className="text-2xl font-serif text-slate-800">{filler}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground font-bold uppercase mb-1">打断 (Interruptions)</p>
          <p className="text-2xl font-serif text-slate-800">{stats.interruptions ?? "—"}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground font-bold uppercase mb-1">平均作答 (Avg Answer)</p>
          <p className="text-2xl font-serif text-slate-800">{stats.avgAnswerSec !== undefined ? `${stats.avgAnswerSec}s` : "—"}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground font-bold uppercase mb-1">STT 置信度</p>
          <p className="text-2xl font-serif text-slate-800">{stats.sttAvgConfidence !== undefined ? stats.sttAvgConfidence.toFixed(2) : "—"}</p>
        </div>
      </div>
      
      {/* Four numbers were removed from this strip: round trip, TTFT, Whisper
          duration and TTS startup. They measure this product's stack, not the person
          who sat the interview, and the strip presented them in the same type as the
          two numbers that are about the candidate. What remains is behaviour. */}
      <div className="bg-slate-50 rounded-xl p-4 border border-slate-100">
        <h4 className="text-sm font-bold text-slate-700 mb-2 flex items-center gap-2">
          <Lightbulb className="w-4 h-4 text-amber-500" weight="fill" />
          交付与表达反馈
        </h4>
        <ul className="space-y-2">
          {advices.map((adv, idx) => (
            <li key={idx} className="text-sm text-slate-600 flex items-start gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-indigo-400 mt-1.5 flex-shrink-0" />
              <span>{adv}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

