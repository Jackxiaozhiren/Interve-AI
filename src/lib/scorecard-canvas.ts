/**
 * Pure Canvas 2D scorecard renderer.
 *
 * Canvas rather than html2canvas on purpose: the app uses Tailwind v4's
 * oklch tokens, which DOM-to-canvas libraries cannot rasterise reliably. No
 * CSS, no fonts to fetch, no network — the PNG is deterministic offline.
 */
import type { ScorecardData } from "./scorecard";

const WIDTH = 900;
const HEIGHT = 1280;
const BLUE = "#2563eb";
const INK = "#0f172a";
const MUTED = "#64748b";
const LINE = "#e2e8f0";
const AMBER = "#b45309";

function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const lines: string[] = [];
  let current = "";
  for (const char of text) {
    const next = current + char;
    if (ctx.measureText(next).width > maxWidth && current) {
      lines.push(current);
      current = char;
      if (lines.length === maxLines - 1) break;
    } else {
      current = next;
    }
  }
  if (lines.length < maxLines && current) {
    const remaining = text.slice(lines.join("").length);
    lines.push(current + (remaining.length > current.length ? "…" : ""));
  }
  return lines.slice(0, maxLines);
}

function paragraph(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  maxLines: number,
  lineHeight: number
): number {
  const lines = wrap(ctx, text, maxWidth, maxLines);
  lines.forEach((line, i) => ctx.fillText(line, x, y + i * lineHeight));
  return y + lines.length * lineHeight;
}

/** Draw a 900×1280 portrait scorecard. Returns the canvas for `toDataURL`. */
export function drawScorecard(canvas: HTMLCanvasElement, data: ScorecardData): HTMLCanvasElement {
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("当前浏览器不支持 Canvas 2D，无法导出诊断卡。");

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = BLUE;
  ctx.fillRect(0, 0, WIDTH, 250);
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.fillRect(0, 228, WIDTH, 22);

  ctx.fillStyle = "#bfdbfe";
  ctx.font = "600 20px system-ui, sans-serif";
  ctx.fillText("INTERVIEW READINESS SCORECARD", 64, 76);
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 46px system-ui, sans-serif";
  ctx.fillText(data.trackZh || "面试能力诊断卡", 64, 146);
  ctx.font = "400 22px system-ui, sans-serif";
  ctx.fillStyle = "#dbeafe";
  ctx.fillText(data.track, 64, 190);

  ctx.fillStyle = INK;
  ctx.font = "700 104px system-ui, sans-serif";
  ctx.fillText(String(data.score), 64, 364);
  const scoreWidth = ctx.measureText(String(data.score)).width;
  ctx.fillStyle = MUTED;
  ctx.font = "500 28px system-ui, sans-serif";
  ctx.fillText("/ 100", 78 + scoreWidth, 364);
  ctx.font = "500 24px system-ui, sans-serif";
  ctx.fillText(data.readiness || "Developing", 64, 412);

  ctx.strokeStyle = LINE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, 452);
  ctx.lineTo(WIDTH - 64, 452);
  ctx.stroke();

  ctx.fillStyle = INK;
  ctx.font = "700 24px system-ui, sans-serif";
  ctx.fillText("能力维度 · CAPABILITY BREAKDOWN", 64, 502);

  let y = 540;
  for (const dim of data.dimensions.slice(0, 5)) {
    ctx.fillStyle = INK;
    ctx.font = "500 22px system-ui, sans-serif";
    ctx.fillText(dim.name.length > 22 ? `${dim.name.slice(0, 21)}…` : dim.name, 64, y);
    ctx.fillStyle = MUTED;
    ctx.font = "600 20px system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(String(dim.score100), WIDTH - 64, y);
    ctx.textAlign = "left";
    ctx.fillStyle = "#eef2ff";
    rounded(ctx, 64, y + 16, WIDTH - 128, 14, 7);
    ctx.fill();
    ctx.fillStyle = BLUE;
    rounded(ctx, 64, y + 16, Math.max(8, (WIDTH - 128) * (dim.score100 / 100)), 14, 7);
    ctx.fill();
    y += 66;
  }

  y = Math.max(y + 18, 900);
  ctx.fillStyle = "#f8fafc";
  rounded(ctx, 64, y, WIDTH - 128, 122, 18);
  ctx.fill();
  ctx.strokeStyle = LINE;
  ctx.stroke();
  ctx.fillStyle = "#1d4ed8";
  ctx.font = "700 18px system-ui, sans-serif";
  ctx.fillText("最亮眼证据 · STRONGEST EVIDENCE", 88, y + 34);
  ctx.fillStyle = INK;
  ctx.font = "400 20px system-ui, sans-serif";
  paragraph(ctx, data.highlight || "本次回答中尚未出现可引用的强证据。", 88, y + 68, WIDTH - 176, 2, 28);

  y += 146;
  ctx.fillStyle = "#fffbeb";
  rounded(ctx, 64, y, WIDTH - 128, 122, 18);
  ctx.fill();
  ctx.strokeStyle = "#fde68a";
  ctx.stroke();
  ctx.fillStyle = AMBER;
  ctx.font = "700 18px system-ui, sans-serif";
  ctx.fillText("最致命失分点 · BIGGEST GAP", 88, y + 34);
  ctx.fillStyle = INK;
  ctx.font = "400 20px system-ui, sans-serif";
  paragraph(ctx, data.risk || "缺少可量化的结果与明确的取舍理由。", 88, y + 68, WIDTH - 176, 2, 28);

  ctx.fillStyle = MUTED;
  ctx.font = "400 16px system-ui, sans-serif";
  ctx.fillText("Evaluated by Interve-AI · Open-Source AI Interview Coach", 64, HEIGHT - 40);
  ctx.textAlign = "right";
  ctx.fillText("PRACTICE FEEDBACK · NOT A HIRING DECISION", WIDTH - 64, HEIGHT - 40);
  ctx.textAlign = "left";
  return canvas;
}
