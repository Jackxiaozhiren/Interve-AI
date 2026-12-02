"use client";

import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip } from "recharts";
import type { MouseHandlerDataParam } from "recharts";

export interface TrendDataPoint {
  name: string;
  /**
   * null when this session has no renderable evaluation. The line gaps over it
   * (`connectNulls={false}`) and the tooltip says so, because plotting it as 0
   * told the candidate they scored nothing on a session that was never scored.
   */
  score: number | null;
  sessionId?: string;
}

interface GrowthTrendChartProps {
  trendData: TrendDataPoint[];
  isCalmMode?: boolean;
  onSessionClick?: (sessionId: string) => void;
}

export function GrowthTrendChart({ trendData, isCalmMode = false, onSessionClick }: GrowthTrendChartProps) {
  // Recharts v3 types omit the runtime `activePayload` on click data —
  // intersect the official param type instead of `any` (no disable needed).
  type ChartClickData = MouseHandlerDataParam & {
    activePayload?: { payload?: { sessionId?: unknown } }[];
  };
  const handleClick = (data?: ChartClickData) => {
    const sessionId = data?.activePayload?.[0]?.payload?.sessionId;
    if (typeof sessionId === "string" && onSessionClick) {
      onSessionClick(sessionId);
    }
  };

  return (
    <ResponsiveContainer width="100%" height={280}>
      <AreaChart
        data={trendData}
        margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
        onClick={handleClick}
        style={{ cursor: onSessionClick ? 'pointer' : 'default' }}
      >
        <XAxis dataKey="name" tick={{ fill: '#6B6459', fontSize: 11, fontFamily: 'var(--font-mono)' }} axisLine={false} tickLine={false} />
        <YAxis domain={['dataMin - 5', 100]} tick={{ fill: '#6B6459', fontSize: 11, fontFamily: 'var(--font-mono)' }} axisLine={false} tickLine={false} />
        <Tooltip
          cursor={{ stroke: '#B9BEC8', strokeWidth: 1, strokeDasharray: '4 4' }}
          contentStyle={{ borderRadius: '10px', border: '1px solid rgba(28,26,23,0.09)', boxShadow: '0 4px 12px rgba(28,26,23,0.07)', backgroundColor: '#FFFFFF' }}
          itemStyle={{ fontFamily: 'var(--font-mono)', fontWeight: 500, color: '#165DFF' }}
          labelStyle={{ color: '#575248', fontSize: '12px' }}
          formatter={(value: unknown) => (value === null || value === undefined ? "未评分" : Number(value))}
        />
        <Area
          type="monotone"
          dataKey="score"
          stroke="#165DFF"
          strokeWidth={2}
          fillOpacity={0.06}
          fill="#165DFF"
          isAnimationActive={!isCalmMode}
          connectNulls={false}
          activeDot={{ r: 4, fill: '#165DFF', stroke: '#FFFFFF', strokeWidth: 2 }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
