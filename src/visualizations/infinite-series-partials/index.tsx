import { useId, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  SERIES_MAX_N,
  SERIES_PRESETS,
  computeSeriesSummary,
  computeSeriesViewport,
  getSeriesPreset,
  type SeriesPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;
const PLOT_HEIGHT = 422;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: SeriesPresetId;
  n: number;
  r: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'geo-half',
    title: '1. Geometric r = 0.5 halves the remaining gap each step',
    description:
      'Watch each bar aₙ take half of the remaining distance to S∞ = 2. In the block strip below, the leftover gap shrinks by factor r = 0.5 every step.',
    preset: 'geometric',
    n: 6,
    r: 0.5,
  },
  {
    id: 'harmonic-trap',
    title: '2. Harmonic trap: aₙ → 0 is NOT enough!',
    description:
      'Even though 1/n drops toward zero, dyadic blocks (1/3 + 1/4 ≥ 1/2, 1/5 + … + 1/8 ≥ 1/2) keep adding at least 0.5 forever—pushing S_N past every ceiling.',
    preset: 'harmonic',
    n: 16,
    r: 0.5,
  },
  {
    id: 'geo-diverge',
    title: '3. Push r ≥ 1 to trigger divergence',
    description:
      'When r = 1.05, terms grow instead of shrinking (aₙ ↛ 0), so the partial sum staircase rockets upward with no finite limit.',
    preset: 'geometric',
    n: 14,
    r: 1.05,
  },
];

export function InfiniteSeriesPartialsViz() {
  const [preset, setPreset] = useState<SeriesPresetId>('geometric');
  const [n, setN] = useState<number>(6);
  const [r, setR] = useState<number>(0.5);
  const [dragging, setDragging] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('geo-half');

  const uid = useId().replace(/:/g, '');
  const mainClipId = `series-main-clip-${uid}`;
  const stripClipId = `series-strip-clip-${uid}`;
  const svgRef = useRef<SVGSVGElement | null>(null);

  const presetMeta = getSeriesPreset(preset);

  const summary = useMemo(
    () => computeSeriesSummary(preset, n, r, SERIES_MAX_N),
    [preset, n, r],
  );

  const viewport = useMemo(() => computeSeriesViewport(summary), [summary]);

  const transform = useMemo(
    () => createPlotTransform(viewport, SVG_WIDTH, PLOT_HEIGHT),
    [viewport],
  );

  const updateNFromClientX = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH);
    const wx = transform.toWorldX(sx);
    const nextN = clamp(Math.round(wx), 1, SERIES_MAX_N);
    setN(nextN);
    setActivePromptId('');
  };

  const handleStagePointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const sy = ((event.clientY - rect.top) / rect.height) * SVG_HEIGHT;
    if (sy > PLOT_HEIGHT + 16) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
    updateNFromClientX(event.clientX);
  };

  const handleStagePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    updateNFromClientX(event.clientX);
  };

  const handleStagePointerUp = () => {
    setDragging(false);
  };

  const selectPreset = (nextPreset: SeriesPresetId) => {
    setPreset(nextPreset);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setN(prompt.n);
    setR(prompt.r);
    setActivePromptId(prompt.id);
  };

  const yZero = transform.toScreenY(0);
  const nScreenX = transform.toScreenX(summary.n);
  const handlePillX = clamp(nScreenX, 42, SVG_WIDTH - 42);
  const handleLabelY = clamp(yZero + 12, 24, PLOT_HEIGHT - 24);

  const activePathD = useMemo(() => {
    const pts = summary.terms.slice(0, summary.n);
    return pts
      .map((item, idx) => {
        const sx = transform.toScreenX(item.index).toFixed(2);
        const sy = transform.toScreenY(item.partialSum).toFixed(2);
        return `${idx === 0 ? 'M' : 'L'} ${sx} ${sy}`;
      })
      .join(' ');
  }, [summary.terms, summary.n, transform]);

  const futurePathD = useMemo(() => {
    if (summary.n >= SERIES_MAX_N) return '';
    const pts = summary.terms.slice(summary.n - 1);
    return pts
      .map((item, idx) => {
        const sx = transform.toScreenX(item.index).toFixed(2);
        const sy = transform.toScreenY(item.partialSum).toFixed(2);
        return `${idx === 0 ? 'M' : 'L'} ${sx} ${sy}`;
      })
      .join(' ');
  }, [summary.terms, summary.n, transform]);

  const intuitionMessage = useMemo(() => {
    if (preset === 'geometric') {
      if (Math.abs(r) >= 1) {
        return `Since |r| = ${formatNum(Math.abs(r), 2)} ≥ 1, terms aₙ = rⁿ⁻¹ do not go to 0. Even a slight push past 1 makes the partial sums diverge.`;
      }
      if (r > 0) {
        return `Each term aₖ = rᵏ⁻¹ eats (1 − r) = ${formatNum(1 - r, 2)} of the remaining gap to S∞ = ${formatNum(summary.limitSum ?? 0, 3)}, leaving fraction r = ${formatNum(r, 2)} of the gap.`;
      }
      return `With negative r = ${formatNum(r, 2)}, terms alternate sign and partial sums zigzag closer and closer around S∞ = ${formatNum(summary.limitSum ?? 0, 3)}.`;
    }
    if (preset === 'telescoping') {
      return `Notice how −1/2 cancels +1/2, −1/3 cancels +1/3, and every middle fraction vanishes—leaving only S_N = 1 − 1/(N+1) = ${formatNum(summary.currentPartialSum, 4)}.`;
    }
    return `At N = ${summary.n}, terms have shrunk to 1/${summary.n} = ${formatNum(summary.currentTerm, 3)}, yet grouping powers of 2 guarantees S_N keeps climbing without bound!`;
  }, [preset, r, summary]);

  const limitLineY =
    summary.limitSum !== null ? transform.toScreenY(summary.limitSum) : null;

  // Dyadic grouping summary for harmonic bottom strip
  const harmonicGroups = useMemo(() => {
    const groups: Array<{ label: string; sum: number; count: number; complete: boolean }> = [
      { label: '1', sum: 1, count: 1, complete: summary.n >= 1 },
      { label: '1/2', sum: 0.5, count: 1, complete: summary.n >= 2 },
    ];
    let start = 3;
    let size = 2;
    while (start <= SERIES_MAX_N) {
      const end = start + size - 1;
      let partial = 0;
      const limit = Math.min(summary.n, end);
      for (let k = start; k <= limit; k += 1) {
        partial += 1 / k;
      }
      groups.push({
        label: `1/${start}..1/${end}`,
        sum: partial,
        count: size,
        complete: summary.n >= end,
      });
      start = end + 1;
      size *= 2;
    }
    return groups;
  }, [summary.n]);

  const barWidth = Math.max(8, (SVG_WIDTH / (viewport.xMax - viewport.xMin)) * 0.44);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose an infinite series preset">
            {SERIES_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${preset === item.id ? 'is-selected' : ''}`}
                onClick={() => selectPreset(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="preset-pills" role="group" aria-label="Quick partial sum index">
            {[4, 8, 16, 24].map((val) => (
              <button
                key={val}
                type="button"
                className={`btn btn-sm ${summary.n === val ? 'is-selected' : ''}`}
                onClick={() => {
                  setN(val);
                  setActivePromptId('');
                }}
              >
                N = {val}
              </button>
            ))}
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={handleStagePointerUp}
            onPointerCancel={handleStagePointerUp}
            style={{ cursor: dragging ? 'grabbing' : 'ew-resize' }}
            aria-label="Interactive plot comparing individual series terms a_n and cumulative partial sums S_N"
          >
            <defs>
              <clipPath id={mainClipId}>
                <rect x={0} y={0} width={SVG_WIDTH} height={PLOT_HEIGHT} />
              </clipPath>
              <clipPath id={stripClipId}>
                <rect x={16} y={434} width={SVG_WIDTH - 32} height={104} rx={8} />
              </clipPath>
            </defs>

            <PlotGrid transform={transform} xLabel="n" yLabel="value" />

            <g clipPath={`url(#${mainClipId})`}>
              {/* Limit target dashed line when convergent */}
              {limitLineY !== null &&
                limitLineY >= 6 &&
                limitLineY <= PLOT_HEIGHT - 6 && (
                  <g>
                    <line
                      x1={0}
                      y1={limitLineY}
                      x2={SVG_WIDTH}
                      y2={limitLineY}
                      stroke="var(--math-area)"
                      strokeWidth={2}
                      strokeDasharray="7 5"
                    />
                    <rect
                      x={SVG_WIDTH - 134}
                      y={clamp(limitLineY - 26, 8, PLOT_HEIGHT - 28)}
                      width={122}
                      height={22}
                      rx={5}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-callout-border)"
                      strokeWidth={1}
                    />
                    <text
                      x={SVG_WIDTH - 73}
                      y={clamp(limitLineY - 11, 23, PLOT_HEIGHT - 13)}
                      textAnchor="middle"
                      fontSize="11.5"
                      fontWeight="700"
                      fill="var(--math-area)"
                      fontFamily="var(--font-mono)"
                    >
                      S∞ = {formatNum(summary.limitSum ?? 0, 3)}
                    </text>
                  </g>
                )}

              {/* Individual term bars a_k */}
              {summary.terms.map((item) => {
                const sx = transform.toScreenX(item.index);
                const sy = transform.toScreenY(item.term);
                const top = Math.min(yZero, sy);
                const barH = Math.max(1.5, Math.abs(sy - yZero));
                const isIncluded = item.index <= summary.n;
                const isPositive = item.term >= 0;
                const colorVar = isPositive ? 'var(--math-secant)' : 'var(--math-tangent)';

                return (
                  <rect
                    key={`bar-${item.index}`}
                    x={sx - barWidth / 2}
                    y={top}
                    width={barWidth}
                    height={barH}
                    rx={2}
                    fill={colorVar}
                    fillOpacity={isIncluded ? 0.42 : 0.08}
                    stroke={colorVar}
                    strokeOpacity={isIncluded ? 0.9 : 0.25}
                    strokeWidth={isIncluded ? 1.3 : 0.9}
                  />
                );
              })}

              {/* Future partial sum continuation */}
              {futurePathD && (
                <path
                  d={futurePathD}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth={1.8}
                  strokeOpacity={0.28}
                  strokeDasharray="4 4"
                />
              )}

              {/* Active partial sum curve S_1 .. S_N */}
              <path
                d={activePathD}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth="var(--math-curve-width)"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ filter: 'var(--math-glow)' }}
              />

              {/* Partial sum markers */}
              {summary.terms.map((item) => {
                const sx = transform.toScreenX(item.index);
                const sy = transform.toScreenY(item.partialSum);
                const isIncluded = item.index <= summary.n;
                return (
                  <circle
                    key={`pt-${item.index}`}
                    cx={sx}
                    cy={sy}
                    r={item.index === summary.n ? 6 : isIncluded ? 3.5 : 2.3}
                    fill={isIncluded ? 'var(--math-curve)' : 'var(--math-canvas-bg)'}
                    stroke="var(--math-curve)"
                    strokeOpacity={isIncluded ? 1 : 0.35}
                    strokeWidth={1.6}
                  />
                );
              })}

              {/* Vertical guide at current N */}
              <line
                x1={nScreenX}
                y1={12}
                x2={nScreenX}
                y2={PLOT_HEIGHT - 4}
                stroke="var(--math-handle-p)"
                strokeWidth={1.5}
                strokeDasharray="4 3"
                strokeOpacity={0.7}
              />

              {/* Draggable N handle on x-axis */}
              <g role="slider" aria-label="Drag partial sum cutoff N" aria-valuenow={summary.n}>
                <circle cx={nScreenX} cy={yZero} r={20} fill="transparent" />
                <circle
                  cx={nScreenX}
                  cy={yZero}
                  r={8}
                  fill="var(--math-handle-p)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2.5}
                />
                <rect
                  x={handlePillX - 36}
                  y={handleLabelY}
                  width={72}
                  height={20}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-callout-border)"
                  strokeWidth={1}
                />
                <text
                  x={handlePillX}
                  y={handleLabelY + 14}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill="var(--math-curve)"
                  fontFamily="var(--font-mono)"
                >
                  N = {summary.n}
                </text>
              </g>
            </g>

            {/* Bottom Intuition Strip */}
            <rect
              x={16}
              y={434}
              width={SVG_WIDTH - 32}
              height={104}
              rx={8}
              fill="var(--math-callout-bg)"
              stroke="var(--math-callout-border)"
              strokeWidth={1.1}
            />

            <g clipPath={`url(#${stripClipId})`}>
              {preset === 'geometric' && r > 0 && r < 1 && summary.limitSum !== null && (
                <g>
                  <text
                    x={30}
                    y={455}
                    fontSize="12"
                    fontWeight="700"
                    fill="var(--text-primary)"
                    fontFamily="var(--font-sans)"
                  >
                    Geometric Block Strip (0 → S∞ = {formatNum(summary.limitSum, 3)}): each slice leaves fraction r = {formatNum(r, 2)} of the remaining gap
                  </text>

                  {(() => {
                    const barX = 30;
                    const barY = 470;
                    const totalW = SVG_WIDTH - 60;
                    const barH = 34;
                    const sInf = summary.limitSum;
                    let cursorX = barX;

                    const slices = summary.terms.slice(0, summary.n).map((item, idx) => {
                      const w = (item.term / sInf) * totalW;
                      const x0 = cursorX;
                      cursorX += w;
                      return (
                        <g key={`tile-${item.index}`}>
                          <rect
                            x={x0}
                            y={barY}
                            width={Math.max(0.4, w)}
                            height={barH}
                            fill={idx % 2 === 0 ? 'var(--math-curve)' : 'var(--math-secant)'}
                            fillOpacity={0.38}
                            stroke="var(--math-callout-border)"
                            strokeWidth={0.8}
                          />
                          {w > 34 && (
                            <text
                              x={x0 + w / 2}
                              y={barY + 21}
                              textAnchor="middle"
                              fontSize="10.5"
                              fontWeight="600"
                              fill="var(--text-primary)"
                              fontFamily="var(--font-mono)"
                            >
                              {formatNum(item.term, 2)}
                            </text>
                          )}
                        </g>
                      );
                    });

                    const gapW = Math.max(0, barX + totalW - cursorX);
                    return (
                      <g>
                        <rect
                          x={barX}
                          y={barY}
                          width={totalW}
                          height={barH}
                          rx={4}
                          fill="var(--bg-subtle)"
                          stroke="var(--math-area)"
                          strokeWidth={1.4}
                          strokeDasharray="5 3"
                        />
                        {slices}
                        {gapW > 58 && (
                          <text
                            x={cursorX + gapW / 2}
                            y={barY + 21}
                            textAnchor="middle"
                            fontSize="10.5"
                            fontWeight="700"
                            fill="var(--math-area)"
                            fontFamily="var(--font-mono)"
                          >
                            gap {formatNum(summary.remainingGap ?? 0, 3)}
                          </text>
                        )}
                        <text
                          x={barX}
                          y={524}
                          fontSize="11"
                          fill="var(--text-secondary)"
                          fontFamily="var(--font-mono)"
                        >
                          S_{summary.n} = {formatNum(summary.currentPartialSum, 4)}
                        </text>
                        <text
                          x={barX + totalW}
                          y={524}
                          textAnchor="end"
                          fontSize="11"
                          fill="var(--math-area)"
                          fontWeight="600"
                          fontFamily="var(--font-mono)"
                        >
                          remaining = S∞ − S_{summary.n} = {formatNum(summary.remainingGap ?? 0, 4)}
                        </text>
                      </g>
                    );
                  })()}
                </g>
              )}

              {preset === 'geometric' && (r <= 0 || r >= 1) && (
                <g>
                  <text
                    x={30}
                    y={457}
                    fontSize="12"
                    fontWeight="700"
                    fill="var(--text-primary)"
                    fontFamily="var(--font-sans)"
                  >
                    {r >= 1
                      ? 'Divergence Condition (|r| ≥ 1): Terms do NOT shrink to 0'
                      : 'Alternating Geometric Series (r < 0): Partial sums zigzag around S∞'}
                  </text>
                  <text
                    x={30}
                    y={484}
                    fontSize="11.5"
                    fill="var(--text-secondary)"
                    fontFamily="var(--font-mono)"
                  >
                    {r >= 1
                      ? `a_${summary.n} = ${formatNum(r, 2)}^${summary.n - 1} = ${formatNum(summary.currentTerm, 3)} ≥ 1  →  S_${summary.n} = ${formatNum(summary.currentPartialSum, 2)} → ∞`
                      : `a_1..a_4 = 1, ${formatNum(r, 2)}, ${formatNum(r * r, 2)}, ${formatNum(r * r * r, 2)}  →  S_N oscillates toward 1/(1−r) = ${formatNum(summary.limitSum ?? 0, 3)}`}
                  </text>
                  <text
                    x={30}
                    y={516}
                    fontSize="11"
                    fill={r >= 1 ? 'var(--math-tangent)' : 'var(--math-area)'}
                    fontWeight="600"
                    fontFamily="var(--font-sans)"
                  >
                    {r >= 1
                      ? 'Slide r strictly below 1 (e.g. 0.5) to restore the shrinking block strip.'
                      : 'Notice odd N overshoots S∞ while even N undershoots S∞ by shrinking amounts.'}
                  </text>
                </g>
              )}

              {preset === 'telescoping' && (
                <g>
                  <text
                    x={30}
                    y={456}
                    fontSize="12"
                    fontWeight="700"
                    fill="var(--text-primary)"
                    fontFamily="var(--font-sans)"
                  >
                    Telescoping Cancellation Chain (up to N = {summary.n})
                  </text>
                  <text
                    x={30}
                    y={486}
                    fontSize="12.5"
                    fill="var(--text-secondary)"
                    fontFamily="var(--font-mono)"
                  >
                    {summary.n <= 4
                      ? Array.from({ length: summary.n }, (_, i) => `(1/${i + 1} − 1/${i + 2})`).join(' + ')
                      : `(1 − 1/2) + (1/2 − 1/3) + … + (1/${summary.n} − 1/${summary.n + 1})`}
                  </text>
                  <text
                    x={30}
                    y={518}
                    fontSize="12"
                    fontWeight="700"
                    fill="var(--math-area)"
                    fontFamily="var(--font-mono)"
                  >
                    Surviving ends: 1 − 1/{summary.n + 1} = {formatNum(summary.currentPartialSum, 4)} (gap to 1 is 1/{summary.n + 1} = {formatNum(1 / (summary.n + 1), 4)})
                  </text>
                </g>
              )}

              {preset === 'harmonic' && (
                <g>
                  <text
                    x={30}
                    y={455}
                    fontSize="12"
                    fontWeight="700"
                    fill="var(--text-primary)"
                    fontFamily="var(--font-sans)"
                  >
                    Dyadic Grouping Proof: Each power-of-2 block adds ≥ 0.50 forever
                  </text>
                  {harmonicGroups.map((grp, idx) => {
                    const boxW = 132;
                    const gap = 12;
                    const x0 = 30 + idx * (boxW + gap);
                    return (
                      <g key={grp.label}>
                        <rect
                          x={x0}
                          y={468}
                          width={boxW}
                          height={54}
                          rx={6}
                          fill={grp.complete ? 'var(--math-delta-fill)' : 'var(--bg-subtle)'}
                          stroke={grp.complete ? 'var(--math-secant)' : 'var(--math-callout-border)'}
                          strokeWidth={1.1}
                        />
                        <text
                          x={x0 + boxW / 2}
                          y={488}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="700"
                          fill="var(--text-primary)"
                          fontFamily="var(--font-mono)"
                        >
                          {grp.label}
                        </text>
                        <text
                          x={x0 + boxW / 2}
                          y={508}
                          textAnchor="middle"
                          fontSize="11"
                          fill={grp.complete ? 'var(--math-secant)' : 'var(--text-muted)'}
                          fontFamily="var(--font-mono)"
                        >
                          sum = {formatNum(grp.sum, 3)}
                        </text>
                      </g>
                    );
                  })}
                </g>
              )}
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Partial sums <MathTex tex="S_N" />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{ height: 10, background: 'var(--math-secant)', opacity: 0.65 }}
            />
            Terms <MathTex tex="a_n" />
          </span>
          {summary.converges && (
            <span className="legend-item">
              <span
                className="legend-swatch"
                style={{
                  background: 'transparent',
                  borderTop: '2px dashed var(--math-area)',
                  height: 0,
                }}
              />
              Limit <MathTex tex="S_\infty" />
            </span>
          )}
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Partial sum index N</span>
              <span className="mono-val">N = {summary.n}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={1}
              max={SERIES_MAX_N}
              step={1}
              value={summary.n}
              onChange={(e) => {
                setN(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          {preset === 'geometric' ? (
            <label className="control-field">
              <div className="control-label-row">
                <span>Common ratio r</span>
                <span className="mono-val">r = {formatNum(r, 2)}</span>
              </div>
              <input
                className="range-slider"
                type="range"
                min={-0.85}
                max={1.15}
                step={0.05}
                value={r}
                onChange={(e) => {
                  setR(Number(e.target.value));
                  setActivePromptId('');
                }}
              />
            </label>
          ) : (
            <div className="control-field">
              <div className="control-label-row">
                <span>Active series</span>
                <span className="mono-val">{presetMeta.label}</span>
              </div>
              <div className="zoom-presets">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setN((prev) => clamp(prev - 1, 1, SERIES_MAX_N));
                    setActivePromptId('');
                  }}
                >
                  N − 1
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setN((prev) => clamp(prev + 1, 1, SERIES_MAX_N));
                    setActivePromptId('');
                  }}
                >
                  N + 1
                </button>
              </div>
            </div>
          )}

          <div className="control-field">
            <div className="control-label-row">
              <span>{preset === 'geometric' ? 'Ratio presets' : 'Inspect tail'}</span>
              <span className="mono-val">n = 1..{SERIES_MAX_N}</span>
            </div>
            <div className="zoom-presets">
              {preset === 'geometric' ? (
                <>
                  <button
                    type="button"
                    className={`btn btn-sm ${Math.abs(r + 0.6) < 0.01 ? 'is-selected' : ''}`}
                    onClick={() => {
                      setR(-0.6);
                      setActivePromptId('');
                    }}
                  >
                    r = −0.6
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${Math.abs(r - 0.5) < 0.01 ? 'is-selected' : ''}`}
                    onClick={() => {
                      setR(0.5);
                      setActivePromptId('');
                    }}
                  >
                    r = 0.5
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${Math.abs(r - 1.0) < 0.01 ? 'is-selected' : ''}`}
                    onClick={() => {
                      setR(1.0);
                      setActivePromptId('');
                    }}
                  >
                    r = 1.0
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      setN(1);
                      setActivePromptId('');
                    }}
                  >
                    Start (1)
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      setN(SERIES_MAX_N);
                      setActivePromptId('');
                    }}
                  >
                    Tail (24)
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Terms aₙ vs. Partial Sums S_N</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Series</span>
            <MathTex tex={presetMeta.formulaTex} />
          </div>
          <div className="readout-row">
            <span>Current term</span>
            <MathTex tex={String.raw`a_{${summary.n}} = ${formatNum(summary.currentTerm, 4)}`} />
          </div>
          <div className="readout-row">
            <span>Partial sum</span>
            <MathTex tex={String.raw`S_{${summary.n}} = ${formatNum(summary.currentPartialSum, 4)}`} />
          </div>
          <div className="readout-row">
            <span>Series fate</span>
            {summary.converges && summary.limitSum !== null ? (
              <MathTex
                tex={String.raw`S_\infty = ${formatNum(summary.limitSum, 4)}\;(\text{gap } ${formatNum(Math.abs(summary.remainingGap ?? 0), 4)})`}
              />
            ) : (
              <MathTex tex={String.raw`\text{Diverges }(\to \infty)`} />
            )}
          </div>
        </div>

        <div className="insight-callout">{intuitionMessage}</div>

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>
            Try These Discoveries
          </h3>
          <div className="prompt-list">
            {DISCOVERY_PROMPTS.map((prompt) => (
              <button
                key={prompt.id}
                type="button"
                className={`prompt-card ${activePromptId === prompt.id ? 'is-active' : ''}`}
                onClick={() => applyPrompt(prompt)}
              >
                <span className="prompt-title">{prompt.title}</span>
                <span className="prompt-desc">{prompt.description}</span>
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}

export default InfiniteSeriesPartialsViz;
