/**
 * Interview-mode selector (2026.2).
 *
 * Extracted from `/setup` for two reasons that are both real: the page had
 * crossed the repo's 1,100-line ceiling for a single source file, and the mode is
 * a product decision that deserves its own named surface rather than a block
 * inside a 1,000-line form.
 *
 * Only Chinese copy is rendered here — the English `label` in `INTERVIEW_MODE_META`
 * exists for programmatic/report use, not for the page — and the cards are the
 * shared `Button` primitive, which is the repo's rule for business surfaces.
 */
import { Button } from "@/components/ui/button";
import { INTERVIEW_MODES, INTERVIEW_MODE_META, type InterviewMode } from "@/lib/interview/mode";

interface InterviewModeSectionProps {
  value: InterviewMode;
  onChange: (mode: InterviewMode) => void;
}

export function InterviewModeSection({ value, onChange }: InterviewModeSectionProps) {
  return (
    <div className="mt-6" data-testid="interview-mode-section">
      <p className="mb-2 text-ui-sm font-semibold text-slate-500">面试模式 · 是否允许使用 AI 助手</p>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {INTERVIEW_MODES.map((mode) => {
          const meta = INTERVIEW_MODE_META[mode];
          const isSelected = value === mode;
          return (
            <Button
              key={mode}
              type="button"
              variant={isSelected ? "primary" : "outline"}
              aria-pressed={isSelected}
              onClick={() => onChange(mode)}
              data-testid={`interview-mode-${mode}`}
              className="h-auto flex-col items-start gap-1 whitespace-normal p-4 text-left"
            >
              <span className="block text-ui-base font-semibold">{meta.labelZh}</span>
              <span className="block text-ui-xs leading-snug opacity-90">{meta.descriptionZh}</span>
            </Button>
          );
        })}
      </div>
      {value === "agentic" && (
        <p className="mt-2 text-ui-xs leading-relaxed text-amber-700">
          助手是受控模拟器，答案稳定可复现但可能包含刻意注入的缺陷；评分会考察你的提问拆解、独立执行与审计过程。
        </p>
      )}
    </div>
  );
}
