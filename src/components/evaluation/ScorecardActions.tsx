/**
 * Export a privacy-bounded scorecard PNG and create an anonymous share link.
 * The share token is a base64url projection of the scorecard itself — there is
 * no database row, no auth, and no transcript in the link.
 */
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Copy, DownloadSimple } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { copyTextToClipboard } from "@/lib/clipboard";
import { INTERVIEW_TRACKS } from "@/ai/interview/types";
import type { EvaluationView } from "@/lib/eval-compat";
import { drawScorecard } from "@/lib/scorecard-canvas";
import { encodeScorecard, sanitizeScorecard, scorecardShareUrl, type ScorecardData } from "@/lib/scorecard";

interface Props {
  view: EvaluationView;
  trackLabel: string;
  demo?: boolean;
}

export function buildScorecardData(view: EvaluationView, trackLabel: string): ScorecardData | null {
  const sorted = [...view.dimensions].sort((a, b) => b.score100 - a.score100);
  const track = INTERVIEW_TRACKS.find((t) => t.id === trackLabel || t.name === trackLabel || t.nameZh === trackLabel);
  const highlight =
    (sorted[0]?.evidenceQuotes ?? sorted[0]?.evidence ?? [])[0] ??
    view.strengths[0] ??
    "本次练习尚未出现可引用的强证据。";
  const risk = sorted.length > 0 ? sorted[sorted.length - 1].improvement : (view.weaknesses[0] ?? "待补充可量化证据。");
  return sanitizeScorecard({
    v: 1,
    track: track?.id ?? "general",
    trackZh: track?.nameZh ?? trackLabel ?? "通用面试",
    score: view.average ?? 0,
    readiness: view.readinessLabel ?? "developing",
    dimensions: view.dimensions.map((d) => ({ id: d.id, name: d.name, score100: d.score100 })),
    highlight,
    risk,
  });
}

export function ScorecardActions({ view, trackLabel, demo = false }: Props) {
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const data = useMemo(() => buildScorecardData(view, trackLabel), [view, trackLabel]);

  if (!data) return null;

  const exportPng = async () => {
    setBusy(true);
    try {
      const canvas = drawScorecard(document.createElement("canvas"), data);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("Canvas export failed");
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `interve-scorecard-${data.track}.png`;
      link.click();
      URL.revokeObjectURL(objectUrl);
      toast.success("诊断卡已导出");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "导出失败，请重试");
    } finally {
      setBusy(false);
    }
  };

  const createLink = async () => {
    try {
      const token = encodeScorecard(data);
      const next = scorecardShareUrl(window.location.origin, token);
      setUrl(next);
      const copied = await copyTextToClipboard(next);
      toast[copied ? "success" : "error"](copied ? "分享链接已复制" : "请手动复制下方链接");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "链接生成失败");
    }
  };

  return (
    <div className="rounded-2xl border border-slate-100 bg-white/70 p-5" data-testid="scorecard-actions">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-800">Interview Readiness Scorecard</h3>
          <p className="mt-1 text-xs text-slate-500">
            一张图看懂准备度 · 分享链接只包含脱敏评分摘要，不含简历、原话全文或逐题复盘。
            {demo && " Demo 模式：全部在本地生成，无模型调用。"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={exportPng} disabled={busy} data-testid="export-scorecard" className="min-h-11 sm:min-h-0">
            <DownloadSimple className="h-4 w-4" /> Export Scorecard (PNG)
          </Button>
          <Button type="button" variant="outline" onClick={createLink} data-testid="copy-share-link" className="min-h-11 sm:min-h-0">
            <Copy className="h-4 w-4" /> Copy Share Link
          </Button>
        </div>
      </div>
      {url && (
        <input
          readOnly
          aria-label="脱敏分享链接"
          value={url}
          onFocus={(e) => e.currentTarget.select()}
          className="mt-3 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600"
        />
      )}
    </div>
  );
}
