/**
 * One collapsed, ten-second feedback row for /demo and the report page.
 *
 * No account, no email, no analytics SDK. Three bounded fields only; the route
 * owns validation, rate limiting and the decision of whether a store exists.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { outboundRequest } from "@/lib/api/outbound";
import {
  FRICTION_TAGS,
  MAX_FEEDBACK_COMMENT_CHARS,
  type FrictionTag,
} from "@/lib/feedback";

const RATING_VALUES = [1, 2, 3, 4, 5] as const;

interface Props {
  surface: "demo" | "report";
}

export function BetaFeedbackBar({ surface }: Props) {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [tag, setTag] = useState<FrictionTag>(FRICTION_TAGS[0]);
  const [comment, setComment] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "done" | "error">("idle");

  const submit = async () => {
    if (!rating || status === "sending") return;
    setStatus("sending");
    const result = await outboundRequest<{ stored?: boolean }>("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        rating,
        friction_tag: tag,
        comment: comment.slice(0, MAX_FEEDBACK_COMMENT_CHARS),
      }),
    });
    setStatus(result.ok ? "done" : "error");
  };

  return (
    <section
      className="rounded-2xl border border-slate-100 bg-white/60 p-4"
      data-testid="beta-feedback-bar"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-ui-xs font-bold uppercase tracking-wider text-indigo-600">体验反馈</p>
          <p className="mt-1 text-ui-sm text-slate-600">哪一步最卡，或最不像真面试官？十秒就够。</p>
        </div>
        <Button
          type="button"
          variant="text"
          size="sm"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          data-testid="beta-feedback-toggle"
        >
          {open ? "收起" : "给个反馈"}
        </Button>
      </div>

      {open && status !== "done" && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label="整体评分">
            {RATING_VALUES.map((value) => (
              <Button
                key={value}
                type="button"
                size="sm"
                variant={rating === value ? "primary" : "outline"}
                aria-pressed={rating === value}
                aria-label={`${value} 星`}
                onClick={() => setRating(value)}
              >
                {`${value} 星`}
              </Button>
            ))}
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-ui-sm font-medium text-slate-700" htmlFor={`feedback-tag-${surface}`}>
              最明显的卡点
            </label>
            <select
              id={`feedback-tag-${surface}`}
              value={tag}
              onChange={(event) => setTag(event.target.value as FrictionTag)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-ui-sm text-slate-700 outline-none focus:border-indigo-500"
            >
              {FRICTION_TAGS.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-ui-sm font-medium text-slate-700" htmlFor={`feedback-comment-${surface}`}>
              补充一句（可选）
            </label>
            <textarea
              id={`feedback-comment-${surface}`}
              rows={2}
              value={comment}
              maxLength={MAX_FEEDBACK_COMMENT_CHARS}
              onChange={(event) => setComment(event.target.value)}
              placeholder="直接说哪一步最卡，不用润色。"
              className="w-full rounded-lg border border-slate-200 bg-white p-3 text-ui-sm text-slate-700 outline-none focus:border-indigo-500"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-ui-xs text-[var(--interve-text-secondary)]">
              {comment.length} / {MAX_FEEDBACK_COMMENT_CHARS}
            </span>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={submit}
              disabled={!rating || status === "sending"}
              data-testid="beta-feedback-submit"
            >
              {status === "sending" ? "提交中" : "提交反馈"}
            </Button>
          </div>

          {status === "error" && (
            <p role="status" className="text-ui-sm text-rose-700">提交失败，稍后再试即可。</p>
          )}
        </div>
      )}

      {status === "done" && (
        <p role="status" className="mt-3 text-ui-sm text-emerald-700">
          已收到，谢谢。我们会先看最卡的那一步。
        </p>
      )}
    </section>
  );
}
