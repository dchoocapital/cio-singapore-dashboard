import { useMemo, useRef, useState, type MutableRefObject } from 'react';
import type { ChartData, ChartOptions, Plugin } from 'chart.js';
import { Scatter } from 'react-chartjs-2';
import { BASELINE_ANCHORS, formatShortAsOf } from '../../../data/baselineDec2026';
import type { RegimeHorizon } from '../../../data/regimeIndicatorsDec2026';
import {
  classifyRegime,
  type QuadrantPoint,
  type RegimeModelOutput,
} from '../model';

interface RegimeQuadrantCardProps {
  regime: RegimeModelOutput;
}

interface QuadrantDatum {
  x: number;
  y: number;
  id: string;
  label: string;
  shortLabel: string;
  dateLabel: string;
  regime: string;
  narrative: string;
  isBaselineGhost?: boolean;
}

function drawArrowhead(
  ctx: CanvasRenderingContext2D,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  color: string,
  size = 6
) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const dist = Math.hypot(dx, dy);
  if (dist < 18) return;

  const midX = fromX + dx * 0.56;
  const midY = fromY + dy * 0.56;
  const angle = Math.atan2(dy, dx);

  ctx.save();
  ctx.translate(midX, midY);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(size * 0.65, 0);
  ctx.lineTo(-size * 0.55, -size * 0.48);
  ctx.lineTo(-size * 0.3, 0);
  ctx.lineTo(-size * 0.55, size * 0.48);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function getLabelOffset(id: string): { dx: number; dy: number; align: CanvasTextAlign } {
  switch (id) {
    case '3y':
      return { dx: -8, dy: 0, align: 'right' };
    case '2y':
      return { dx: 9, dy: 2, align: 'left' };
    case '1y':
      return { dx: -8, dy: 12, align: 'right' };
    case '6m':
      return { dx: 10, dy: 2, align: 'left' };
    case 'baseline':
      return { dx: -9, dy: -11, align: 'right' };
    case 'today':
    default:
      return { dx: -4, dy: -14, align: 'center' };
  }
}

interface QuadrantPluginState {
  visiblePoints: QuadrantPoint[];
  hasOverrides: boolean;
  baselinePoint: { x: number; y: number };
}

function createQuadrantPlugin(
  stateRef: MutableRefObject<QuadrantPluginState>
): Plugin<'scatter'> {
  return {
    id: 'quadrantTrajectory',
    beforeDraw(chart) {
      const {
        ctx,
        chartArea,
        scales: { x, y },
      } = chart;
      if (!chartArea || !x || !y) return;

      const { left, right, top, bottom } = chartArea;
      const midX = x.getPixelForValue(50);
      const midY = y.getPixelForValue(50);

      ctx.save();
      // Shaded 2x2 regime zones
      ctx.fillStyle = 'rgba(244, 63, 94, 0.06)';
      ctx.fillRect(left, top, midX - left, midY - top);

      ctx.fillStyle = 'rgba(245, 158, 11, 0.08)';
      ctx.fillRect(midX, top, right - midX, midY - top);

      ctx.fillStyle = 'rgba(100, 116, 139, 0.07)';
      ctx.fillRect(left, midY, midX - left, bottom - midY);

      ctx.fillStyle = 'rgba(16, 185, 129, 0.07)';
      ctx.fillRect(midX, midY, right - midX, bottom - midY);

      // (50, 50) threshold crosshairs
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(midX, top);
      ctx.lineTo(midX, bottom);
      ctx.moveTo(left, midY);
      ctx.lineTo(right, midY);
      ctx.stroke();

      // Quadrant titles
      ctx.setLineDash([]);
      ctx.font = '600 9.5px Inter, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#be123c';
      ctx.fillText('STAGFLATION', left + 8, top + 13);
      ctx.fillStyle = '#475569';
      ctx.fillText('SLOWDOWN', left + 8, bottom - 6);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#b45309';
      ctx.fillText('REFLATION / LATE-CYCLE', right - 8, top + 13);
      ctx.fillStyle = '#047857';
      ctx.fillText('GOLDILOCKS', right - 8, bottom - 6);
      ctx.restore();
    },
    afterDatasetsDraw(chart) {
      const {
        ctx,
        chartArea,
        scales: { x, y },
      } = chart;
      if (!chartArea || !x || !y) return;

      const { visiblePoints, hasOverrides, baselinePoint } = stateRef.current;

      ctx.save();

      // Draw directional arrowheads along consecutive checkpoints
      for (let i = 0; i < visiblePoints.length - 1; i++) {
        const curr = visiblePoints[i];
        const next = visiblePoints[i + 1];
        const x1 = x.getPixelForValue(curr.x);
        const y1 = y.getPixelForValue(curr.y);
        const x2 = x.getPixelForValue(next.x);
        const y2 = y.getPixelForValue(next.y);
        const isHistorical = curr.id === '3y' || curr.id === '2y';
        drawArrowhead(
          ctx,
          x1,
          y1,
          x2,
          y2,
          isHistorical ? '#64748b' : '#0f172a',
          isHistorical ? 5.5 : 6.5
        );
      }

      // Draw subtle halo ring around Today node
      const today = visiblePoints[visiblePoints.length - 1];
      let todayPx: number | null = null;
      let todayPy: number | null = null;
      if (today) {
        const tx = x.getPixelForValue(today.x);
        const ty = y.getPixelForValue(today.y);
        todayPx = tx;
        todayPy = ty;
        ctx.beginPath();
        ctx.arc(tx, ty, 12, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(220, 38, 38, 0.28)';
        ctx.lineWidth = 2;
        ctx.stroke();

        // If What-If overrides are active, draw dashed shift arrow from Baseline Ghost -> What-If Today
        if (hasOverrides) {
          const bx = x.getPixelForValue(baselinePoint.x);
          const by = y.getPixelForValue(baselinePoint.y);
          ctx.save();
          ctx.strokeStyle = 'rgba(220, 38, 38, 0.55)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(tx, ty);
          ctx.stroke();
          ctx.setLineDash([]);
          drawArrowhead(ctx, bx, by, tx, ty, '#dc2626', 6);
          ctx.restore();
        }
      }

      // Draw crisp on-canvas milestone labels with dynamic edge-flip & measureText bounds
      const drawMilestoneLabel = (
        px: number,
        py: number,
        dataX: number,
        dataY: number,
        text: string,
        id: string,
        variant: 'today' | 'trail' | 'ghost'
      ) => {
        ctx.font =
          variant === 'today'
            ? '700 10.5px Inter, sans-serif'
            : '600 9.5px Inter, sans-serif';
        const textWidth = ctx.measureText(text).width;
        const padX = 6;
        const topSafeY = chartArea.top + 24;
        const bottomSafeY = chartArea.bottom - 20;

        let { dx, dy, align } = getLabelOffset(id);

        // Flip vertical offset downward near top edge (y > 85 or colliding with quadrant headers)
        if ((dataY > 85 || py + dy < topSafeY) && dy < 0) {
          dy = variant === 'today' ? 17 : Math.max(14, Math.abs(dy));
        } else if ((dataY < 12 || py + dy > bottomSafeY) && dy > 0) {
          dy = -(variant === 'today' ? 17 : Math.max(14, Math.abs(dy)));
        }

        let lx = px + dx;
        let ly = py + dy;

        // Dynamically adjust horizontal alignment using measured text width near left/right edges
        if (align === 'right' && (dataX < 10 || lx - textWidth < chartArea.left + padX)) {
          align = 'left';
          lx = px + Math.max(10, Math.abs(dx));
        } else if (align === 'left' && (dataX > 90 || lx + textWidth > chartArea.right - padX)) {
          align = 'right';
          lx = px - Math.max(10, Math.abs(dx));
        } else if (align === 'center') {
          if (dataX < 10 || lx - textWidth / 2 < chartArea.left + padX) {
            align = 'left';
            lx = Math.max(chartArea.left + padX, px - 2);
          } else if (dataX > 90 || lx + textWidth / 2 > chartArea.right - padX) {
            align = 'right';
            lx = Math.min(chartArea.right - padX, px + 2);
          }
        }

        // Final measured-width clamp inside chartArea so labels never clip off canvas
        const minLx =
          align === 'left'
            ? chartArea.left + padX
            : align === 'center'
            ? chartArea.left + padX + textWidth / 2
            : chartArea.left + padX + textWidth;
        const maxLx =
          align === 'right'
            ? chartArea.right - padX
            : align === 'center'
            ? chartArea.right - padX - textWidth / 2
            : chartArea.right - padX - textWidth;

        lx = Math.max(minLx, Math.min(maxLx, lx));
        ly = Math.max(topSafeY, Math.min(bottomSafeY, ly));

        ctx.textAlign = align;
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.strokeText(text, lx, ly);
        ctx.fillStyle =
          variant === 'today'
            ? '#b91c1c'
            : variant === 'ghost'
            ? '#94a3b8'
            : '#334155';
        ctx.fillText(text, lx, ly);
      };

      for (const pt of visiblePoints) {
        const px = x.getPixelForValue(pt.x);
        const py = y.getPixelForValue(pt.y);
        drawMilestoneLabel(
          px,
          py,
          pt.x,
          pt.y,
          pt.shortLabel,
          pt.id,
          pt.id === 'today' ? 'today' : 'trail'
        );
      }

      if (hasOverrides) {
        const bx = x.getPixelForValue(baselinePoint.x);
        const by = y.getPixelForValue(baselinePoint.y);
        const distToToday =
          todayPx !== null && todayPy !== null
            ? Math.hypot(bx - todayPx, by - todayPy)
            : Infinity;
        if (distToToday >= 26) {
          drawMilestoneLabel(
            bx,
            by,
            baselinePoint.x,
            baselinePoint.y,
            `${formatShortAsOf()} Base`,
            'baseline',
            'ghost'
          );
        }
      }

      ctx.restore();
    },
  };
}

export function RegimeQuadrantCard({ regime }: RegimeQuadrantCardProps) {
  const [horizon, setHorizon] = useState<RegimeHorizon>('3y');

  const visiblePoints = useMemo(() => {
    if (horizon === '1y') {
      return regime.trajectory.filter(
        (pt) => pt.id === '1y' || pt.id === '6m' || pt.id === 'today'
      );
    }
    return regime.trajectory;
  }, [regime.trajectory, horizon]);

  const toDatum = (pt: QuadrantPoint): QuadrantDatum => ({
    x: pt.x,
    y: pt.y,
    id: pt.id,
    label: pt.label,
    shortLabel: pt.shortLabel,
    dateLabel: pt.dateLabel,
    regime: pt.regime,
    narrative: pt.narrative,
  });

  const data = useMemo<ChartData<'scatter', QuadrantDatum[]>>(() => {
    const datasets: ChartData<'scatter', QuadrantDatum[]>['datasets'] = [];

    if (horizon === '3y') {
      // Layer 1: Historical Macro Arc (3Y Ago -> 2Y Ago -> 1Y Ago)
      const histArc = visiblePoints
        .filter((pt) => pt.id === '3y' || pt.id === '2y' || pt.id === '1y')
        .map(toDatum);

      datasets.push({
        label: '3Y Macro Arc',
        data: histArc,
        showLine: true,
        clip: false,
        borderColor: 'rgba(100, 116, 139, 0.72)',
        borderWidth: 1.75,
        borderDash: [4, 4],
        pointBackgroundColor: ['#cbd5e1', '#94a3b8', '#64748b'],
        pointRadius: [4.5, 5, 5.5],
        pointHoverRadius: 7,
        pointBorderColor: '#ffffff',
        pointBorderWidth: 1.5,
      });

      // Layer 2: Recent Trajectory (1Y Ago -> 6M Ago -> Today)
      const recentTrail = visiblePoints
        .filter((pt) => pt.id === '1y' || pt.id === '6m' || pt.id === 'today')
        .map(toDatum);

      datasets.push({
        label: 'Recent Trail',
        data: recentTrail,
        showLine: true,
        clip: false,
        borderColor: '#0f172a',
        borderWidth: 2.25,
        pointBackgroundColor: ['#64748b', '#334155', '#dc2626'],
        pointRadius: [5.5, 6.5, 8.5],
        pointHoverRadius: [7, 8, 10],
        pointBorderColor: '#ffffff',
        pointBorderWidth: 2,
      });
    } else {
      datasets.push({
        label: '1Y Regime Trail',
        data: visiblePoints.map(toDatum),
        showLine: true,
        clip: false,
        borderColor: '#0f172a',
        borderWidth: 2.25,
        pointBackgroundColor: ['#64748b', '#334155', '#dc2626'],
        pointRadius: [5.5, 6.5, 8.5],
        pointHoverRadius: [7, 8, 10],
        pointBorderColor: '#ffffff',
        pointBorderWidth: 2,
      });
    }

    if (regime.hasOverrides) {
      const baselineRegime = classifyRegime(
        regime.baselinePoint.x,
        regime.baselinePoint.y
      ).label;
      const shortAsOf = formatShortAsOf();
      datasets.push({
        label: `${shortAsOf} Baseline`,
        data: [
          {
            x: regime.baselinePoint.x,
            y: regime.baselinePoint.y,
            id: 'baseline',
            label: `${BASELINE_ANCHORS.asOf} Baseline`,
            shortLabel: 'Baseline',
            dateLabel: BASELINE_ANCHORS.asOf,
            regime: baselineRegime,
            narrative: 'Observed baseline before CIO What-If indicator adjustments.',
            isBaselineGhost: true,
          },
        ],
        showLine: false,
        clip: false,
        pointBackgroundColor: '#ffffff',
        pointBorderColor: '#dc2626',
        pointBorderWidth: 2,
        pointRadius: 6,
        pointHoverRadius: 8,
      });
    }

    return { datasets };
  }, [visiblePoints, horizon, regime.hasOverrides, regime.baselinePoint]);

  const pluginStateRef = useRef<QuadrantPluginState>({
    visiblePoints,
    hasOverrides: regime.hasOverrides,
    baselinePoint: regime.baselinePoint,
  });
  pluginStateRef.current = {
    visiblePoints,
    hasOverrides: regime.hasOverrides,
    baselinePoint: regime.baselinePoint,
  };

  const plugin = useMemo(() => createQuadrantPlugin(pluginStateRef), []);

  const options = useMemo<ChartOptions<'scatter'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 220 },
      layout: {
        padding: { top: 16, right: 16, bottom: 14, left: 16 },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#0f172a',
          titleFont: { family: 'Inter, sans-serif', size: 11, weight: 'bold' },
          bodyFont: { family: 'Inter, sans-serif', size: 11 },
          padding: 10,
          displayColors: false,
          filter: (tooltipItem, index, tooltipItems) => {
            const currentId = (tooltipItem.raw as QuadrantDatum | undefined)?.id;
            if (!currentId) return true;
            return (
              tooltipItems.findIndex(
                (item) => (item.raw as QuadrantDatum | undefined)?.id === currentId
              ) === index
            );
          },
          callbacks: {
            title: (items) => {
              const raw = items[0]?.raw as QuadrantDatum | undefined;
              return raw ? `${raw.label} — ${raw.regime}` : '';
            },
            label: (ctx) => {
              const raw = ctx.raw as QuadrantDatum;
              return `Growth Momentum: ${raw.x}/100  |  Inflation Pressure: ${raw.y}/100`;
            },
            afterLabel: (ctx) => {
              const raw = ctx.raw as QuadrantDatum;
              return raw.narrative ? `\n${raw.narrative}` : '';
            },
          },
        },
      },
      scales: {
        x: {
          min: 0,
          max: 100,
          title: {
            display: true,
            text: 'Growth Momentum (Macro Growth Score) →',
            font: { family: 'Inter, sans-serif', size: 10.5, weight: 500 },
            color: '#475569',
          },
          grid: { display: false },
          ticks: {
            stepSize: 25,
            font: { family: 'Inter, sans-serif', size: 9.5 },
            color: '#94a3b8',
            callback: (val) => (val === 50 ? '50' : ''),
          },
        },
        y: {
          min: 0,
          max: 100,
          title: {
            display: true,
            text: 'Inflation Pressure (100 − Policy Comfort) →',
            font: { family: 'Inter, sans-serif', size: 10.5, weight: 500 },
            color: '#475569',
          },
          grid: { display: false },
          ticks: {
            stepSize: 25,
            font: { family: 'Inter, sans-serif', size: 9.5 },
            color: '#94a3b8',
            callback: (val) => (val === 50 ? '50' : ''),
          },
        },
      },
    }),
    []
  );

  const today = regime.trajectory[regime.trajectory.length - 1];
  const probs = regime.regimeProbabilities;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <span className="font-semibold text-slate-700">
          Sub-Section 1A • 2×2 Regime Quadrant (3Y → 2Y → 1Y → 6M → Today)
        </span>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-md bg-slate-100 p-0.5 text-[10px]">
            <button
              type="button"
              onClick={() => setHorizon('3y')}
              className={`px-2 py-0.5 rounded transition ${
                horizon === '3y'
                  ? 'bg-white text-slate-900 font-semibold shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              3Y Cycle
            </button>
            <button
              type="button"
              onClick={() => setHorizon('1y')}
              className={`px-2 py-0.5 rounded transition ${
                horizon === '1y'
                  ? 'bg-white text-slate-900 font-semibold shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              1Y Trail
            </button>
          </div>

          <span className="tabular-nums font-medium text-slate-600">
            Today: ({today?.x ?? 0}, {today?.y ?? 0})
          </span>
        </div>
      </div>

      <div
        data-testid="p1-quadrant-chart"
        className="relative h-64 bg-slate-50/50 rounded-lg border border-slate-100 p-2"
      >
        <Scatter data={data} options={options} plugins={[plugin]} />
      </div>

      {/* Compact 3Y Shift, 6M Velocity & Soft Regime Probability Strip */}
      <div className="rounded-lg bg-slate-50 border border-slate-100 px-3 py-2 space-y-2 text-[11px] tabular-nums">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <span className="text-slate-600">
            <strong className="text-slate-800">3Y Arc:</strong>{' '}
            {regime.velocity3Y.fromRegime} → {regime.activeRegime}{' '}
            <span className="text-slate-500">
              ({regime.velocity3Y.dx >= 0 ? '+' : ''}
              {regime.velocity3Y.dx}G / {regime.velocity3Y.dy >= 0 ? '+' : ''}
              {regime.velocity3Y.dy}I)
            </span>
          </span>
          <span className="text-slate-500">{regime.velocity6M.summary}</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-200/70">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
            Regime Odds
          </span>
          <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200/70 font-medium">
            Reflation {probs.reflation}%
          </span>
          <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200/70 font-medium">
            Goldilocks {probs.goldilocks}%
          </span>
          <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200/70 font-medium">
            Stagflation {probs.stagflation}%
          </span>
          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 font-medium">
            Slowdown {probs.slowdown}%
          </span>
          {regime.isBorderline && (
            <span
              data-testid="p1-quadrant-borderline-pill"
              className="ml-auto px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200/80 text-[10px] font-medium"
              title="Within ±3 pts of the (50, 50) regime boundary"
            >
              Borderline (50 ± 3)
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
