import { useId, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  COMPARISON_MAX_N,
  COMPARISON_PRESETS,
  computeComparisonSummary,
  computeComparisonViewport,
  type ComparisonFocusMode,
  type ComparisonPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: ComparisonPresetId;
  n: number;
  focusMode: ComparisonFocusMode;
  tailZoom: boolean;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'direct-sandwich',
    title: '1. Direct sandwich under 1/n²',
    description:
      'Every term aₙ = 1/(n²+2) sits strictly beneath the convergent benchmark bₙ = 1/n², trapping ∑aₙ ≤ ∑bₙ.',
    preset: 'direct-converge',
    n: 6,
    focusMode: 'terms-inset',
    tailZoom: false,
  },
  {
    id: 'direct-push',
    title: '2. Direct push above 1/√n',
    description:
      'Every term aₙ = 1/(√n − 0.3) rises above the divergent p-series bₙ = 1/√n (p = 0.5), forcing ∑aₙ to diverge.',
    preset: 'direct-diverge',
    n: 8,
    focusMode: 'terms-inset',
    tailZoom: false,
  },
  {
    id: 'lct-rescue-prompt',
    title: '3. LCT rescues 1/(n² − 0.5n) when aₙ > bₙ!',
    description:
      'Here aₙ > 1/n² everywhere so Direct Comparison fails! Yet in the Ratio panel, aₙ/bₙ → 1 ∈ (0, ∞)—proving ∑aₙ shares 1/n²’s convergence.',
    preset: 'lct-rescue',
    n: 10,
    focusMode: 'terms-inset',
    tailZoom: true,
  },
];

export function ComparisonTestsViz() {
  const [preset, setPreset] = useState<ComparisonPresetId>('direct-converge');
  const [n, setN] = useState<number>(8);
  const [focusMode, setFocusMode] = useState<ComparisonFocusMode>('terms-inset');
  const [tailZoom, setTailZoom] = useState<boolean>(false);
  const [dragging, setDragging] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('direct-sandwich');

  const uid = useId().replace(/:/g, '');
  const mainClipId = `cmp-main-clip-${uid}`;
  const insetClipId = `cmp-inset-clip-${uid}`;
  const svgRef = useRef<SVGSVGElement | null>(null);

  const summary = useMemo(() => computeComparisonSummary(preset, n), [preset, n]);

  const viewport = useMemo(
    () => computeComparisonViewport(summary, focusMode, tailZoom),
    [summary, focusMode, tailZoom],
  );

  const transform = useMemo(
    () => createPlotTransform(viewport, SVG_WIDTH, SVG_HEIGHT),
    [viewport],
  );

  const minSelectableN = focusMode === 'terms-inset' && tailZoom ? 3 : 1;

  const updateNFromClientX = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH);
    const wx = transform.toWorldX(sx);
    setN(clamp(Math.round(wx), minSelectableN, COMPARISON_MAX_N));
    setActivePromptId('');
  };

  const handleSvgPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
    updateNFromClientX(event.clientX);
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    updateNFromClientX(event.clientX);
  };

  const handleSvgPointerUp = () => {
    setDragging(false);
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setN(prompt.n);
    setFocusMode(prompt.focusMode);
    setTailZoom(prompt.tailZoom);
    setActivePromptId(prompt.id);
  };

  const yZero = transform.toScreenY(0);
  const nScreenX = transform.toScreenX(summary.n);
  const pillX = clamp(nScreenX, 42, SVG_WIDTH - 42);

  // Ratio inset coordinates
  const insetBox = { x: 426, y: 18, w: 358, h: 208 };
  const insetPlot = { x: 468, y: 54, w: 300, h: 146 };
  const insetToX = (idx: number) =>
    insetPlot.x + ((idx - 1) / (COMPARISON_MAX_N - 1)) * insetPlot.w;
  const insetToY = (val: number) =>
    insetPlot.y + insetPlot.h - (clamp(val, 0, 2.2) / 2.2) * insetPlot.h;

  const insetRatioPath = useMemo(() => {
    return summary.rows
      .map((row, idx) => {
        const sx = (insetPlot.x + ((row.index - 1) / (COMPARISON_MAX_N - 1)) * insetPlot.w).toFixed(2);
        const sy = (
          insetPlot.y +
          insetPlot.h -
          (clamp(row.ratio, 0, 2.2) / 2.2) * insetPlot.h
        ).toFixed(2);
        return `${idx === 0 ? 'M' : 'L'} ${sx} ${sy}`;
      })
      .join(' ');
  }, [summary.rows]);

  const fullRatioPath = useMemo(() => {
    return summary.rows
      .map((row, idx) => {
        const sx = transform.toScreenX(row.index).toFixed(2);
        const sy = transform.toScreenY(row.ratio).toFixed(2);
        return `${idx === 0 ? 'M' : 'L'} ${sx} ${sy}`;
      })
      .join(' ');
  }, [summary.rows, transform]);

  const gapColor =
    summary.meta.directConclusion === 'converges'
      ? 'var(--math-area)'
      : summary.meta.directConclusion === 'diverges'
        ? 'var(--math-secant)'
        : 'var(--math-tangent)';

  const intuitionMessage = useMemo(() => {
    if (preset === 'direct-converge') {
      return `Every bar aₙ sits below bₙ = 1/n² (shaded teal gap). Because ∑bₙ converges and 0 ≤ aₙ ≤ bₙ, Direct Comparison immediately guarantees ∑aₙ converges!`;
    }
    if (preset === 'direct-diverge') {
      return `Every bar aₙ exceeds bₙ = 1/√n. Since ∑bₙ diverges (p = 0.5 ≤ 1), pushing aₙ above a divergent floor forces ∑aₙ to diverge too!`;
    }
    return `Direct Comparison is INCONCLUSIVE because aₙ > bₙ = 1/n² (coral gap). Yet Limit Comparison succeeds: aₙ/bₙ = ${formatNum(summary.currentRow.ratio, 3)} → L = 1 ∈ (0, ∞), so ∑aₙ converges!`;
  }, [preset, summary.currentRow.ratio]);

  const visibleRows = useMemo(
    () => summary.rows.filter((row) => !(focusMode === 'terms-inset' && tailZoom && row.index < 3)),
    [summary.rows, focusMode, tailZoom],
  );

  const unitWidthPx = SVG_WIDTH / (viewport.xMax - viewport.xMin);
  const subBarW = clamp(unitWidthPx * 0.28, 4, 14);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose a comparison test preset">
            {COMPARISON_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${preset === item.id ? 'is-selected' : ''}`}
                onClick={() => {
                  setPreset(item.id);
                  setActivePromptId('');
                }}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="preset-pills" role="group" aria-label="Choose view mode">
            <button
              type="button"
              className={`btn btn-sm ${focusMode === 'terms-inset' ? 'is-selected' : ''}`}
              onClick={() => {
                setFocusMode('terms-inset');
                setActivePromptId('');
              }}
            >
              Terms + Ratio Inset
            </button>
            <button
              type="button"
              className={`btn btn-sm ${focusMode === 'ratio-full' ? 'is-selected' : ''}`}
              onClick={() => {
                setFocusMode('ratio-full');
                setActivePromptId('');
              }}
            >
              Full Ratio aₙ/bₙ
            </button>
            <button
              type="button"
              className={`btn btn-sm ${focusMode === 'terms-inset' && tailZoom ? 'is-selected' : ''}`}
              onClick={() => {
                setFocusMode('terms-inset');
                setTailZoom((prev) => {
                  const next = !prev;
                  if (next && n < 3) setN(3);
                  return next;
                });
                setActivePromptId('');
              }}
            >
              Tail Zoom (n ≥ 3)
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            onPointerDown={handleSvgPointerDown}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            style={{ cursor: dragging ? 'grabbing' : 'ew-resize' }}
            aria-label="Interactive comparison plot of target sequence a_n, benchmark b_n, and ratio a_n/b_n"
          >
            <defs>
              <clipPath id={mainClipId}>
                <rect x={0} y={0} width={SVG_WIDTH} height={SVG_HEIGHT} />
              </clipPath>
              <clipPath id={insetClipId}>
                <rect
                  x={insetPlot.x - 4}
                  y={insetPlot.y - 6}
                  width={insetPlot.w + 8}
                  height={insetPlot.h + 12}
                />
              </clipPath>
            </defs>

            <PlotGrid
              transform={transform}
              xLabel="n"
              yLabel={focusMode === 'ratio-full' ? 'a_n/b_n' : 'term'}
            />

            <g clipPath={`url(#${mainClipId})`}>
              {/* Vertical guide at selected N */}
              <line
                x1={nScreenX}
                y1={12}
                x2={nScreenX}
                y2={SVG_HEIGHT - 12}
                stroke="var(--math-handle-p)"
                strokeWidth={1.5}
                strokeDasharray="4 3"
                strokeOpacity={0.6}
              />

              {focusMode === 'terms-inset' ? (
                <>
                  {/* Paired bars and shaded comparison gap */}
                  {visibleRows.map((row) => {
                    const cx = transform.toScreenX(row.index);
                    const syA = transform.toScreenY(row.a);
                    const syB = transform.toScreenY(row.b);
                    const isSelected = row.index === summary.n;

                    const gapTop = Math.min(syA, syB);
                    const gapH = Math.max(1, Math.abs(syA - syB));

                    return (
                      <g key={`pair-${row.index}`}>
                        {/* Gap band between a_n and b_n */}
                        <rect
                          x={cx - subBarW * 1.15}
                          y={gapTop}
                          width={subBarW * 2.3}
                          height={gapH}
                          fill={gapColor}
                          fillOpacity={isSelected ? 0.34 : 0.18}
                          stroke={gapColor}
                          strokeOpacity={isSelected ? 0.85 : 0.35}
                          strokeWidth={1}
                        />

                        {/* Benchmark b_n bar (left half) */}
                        <rect
                          x={cx - subBarW - 1}
                          y={syB}
                          width={subBarW}
                          height={Math.max(1, yZero - syB)}
                          rx={2}
                          fill="var(--math-secant)"
                          fillOpacity={isSelected ? 0.72 : 0.35}
                          stroke="var(--math-secant)"
                          strokeWidth={isSelected ? 1.6 : 1}
                        />

                        {/* Target a_n bar (right half) */}
                        <rect
                          x={cx + 1}
                          y={syA}
                          width={subBarW}
                          height={Math.max(1, yZero - syA)}
                          rx={2}
                          fill="var(--math-curve)"
                          fillOpacity={isSelected ? 0.85 : 0.48}
                          stroke="var(--math-curve)"
                          strokeWidth={isSelected ? 1.6 : 1}
                        />

                        {/* Top markers for extra clarity */}
                        <circle
                          cx={cx - subBarW / 2 - 1}
                          cy={syB}
                          r={isSelected ? 4.5 : 3}
                          fill="var(--math-secant)"
                        />
                        <circle
                          cx={cx + subBarW / 2 + 1}
                          cy={syA}
                          r={isSelected ? 4.5 : 3}
                          fill="var(--math-curve)"
                        />
                      </g>
                    );
                  })}

                  {/* Ratio Inset Box */}
                  <g>
                    <rect
                      x={insetBox.x}
                      y={insetBox.y}
                      width={insetBox.w}
                      height={insetBox.h}
                      rx={8}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-callout-border)"
                      strokeWidth={1.2}
                    />
                    <text
                      x={insetBox.x + 14}
                      y={insetBox.y + 22}
                      fontSize="12"
                      fontWeight="700"
                      fill="var(--text-primary)"
                      fontFamily="var(--font-sans)"
                    >
                      Ratio Panel: aₙ / bₙ → L = 1.00
                    </text>

                    {/* Inset grid ticks (0, 1, 2) */}
                    {[0, 1, 2].map((tickVal) => {
                      const ty = insetToY(tickVal);
                      return (
                        <g key={`inset-tick-${tickVal}`}>
                          <line
                            x1={insetPlot.x}
                            y1={ty}
                            x2={insetPlot.x + insetPlot.w}
                            y2={ty}
                            stroke={tickVal === 1 ? 'var(--math-area)' : 'var(--math-grid-major)'}
                            strokeWidth={tickVal === 1 ? 1.8 : 1}
                            strokeDasharray={tickVal === 1 ? '5 4' : undefined}
                          />
                          <text
                            x={insetPlot.x - 8}
                            y={ty + 4}
                            textAnchor="end"
                            fontSize="10.5"
                            fontWeight={tickVal === 1 ? '700' : '500'}
                            fill={tickVal === 1 ? 'var(--math-area)' : 'var(--math-axis-label)'}
                            fontFamily="var(--font-mono)"
                          >
                            {tickVal}
                          </text>
                        </g>
                      );
                    })}

                    <g clipPath={`url(#${insetClipId})`}>
                      <path
                        d={insetRatioPath}
                        fill="none"
                        stroke="var(--math-curve)"
                        strokeWidth={2.2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      {summary.rows.map((row) => {
                        const ix = insetToX(row.index);
                        const iy = insetToY(row.ratio);
                        const isSel = row.index === summary.n;
                        return (
                          <circle
                            key={`inset-pt-${row.index}`}
                            cx={ix}
                            cy={iy}
                            r={isSel ? 5.2 : 2.6}
                            fill={isSel ? 'var(--math-handle-q)' : 'var(--math-curve)'}
                            stroke={isSel ? 'var(--math-handle-ring)' : 'none'}
                            strokeWidth={isSel ? 2 : 0}
                          />
                        );
                      })}
                    </g>

                    <text
                      x={insetBox.x + insetBox.w - 14}
                      y={insetBox.y + insetBox.h - 8}
                      textAnchor="end"
                      fontSize="11"
                      fontWeight="700"
                      fill="var(--math-secant)"
                      fontFamily="var(--font-mono)"
                    >
                      at n = {summary.n}: aₙ/bₙ = {formatNum(summary.currentRow.ratio, 3)}
                    </text>
                  </g>
                </>
              ) : (
                /* Full Ratio Focus Mode */
                <>
                  {/* Finite positive target band around L = 1 */}
                  <rect
                    x={0}
                    y={transform.toScreenY(1.15)}
                    width={SVG_WIDTH}
                    height={transform.toScreenY(0.85) - transform.toScreenY(1.15)}
                    fill="var(--math-area)"
                    fillOpacity={0.11}
                  />
                  <line
                    x1={0}
                    y1={transform.toScreenY(1)}
                    x2={SVG_WIDTH}
                    y2={transform.toScreenY(1)}
                    stroke="var(--math-area)"
                    strokeWidth={2}
                    strokeDasharray="7 5"
                  />
                  <rect
                    x={SVG_WIDTH - 156}
                    y={transform.toScreenY(1) - 28}
                    width={142}
                    height={22}
                    rx={5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-callout-border)"
                    strokeWidth={1}
                  />
                  <text
                    x={SVG_WIDTH - 85}
                    y={transform.toScreenY(1) - 13}
                    textAnchor="middle"
                    fontSize="11.5"
                    fontWeight="700"
                    fill="var(--math-area)"
                    fontFamily="var(--font-mono)"
                  >
                    L = 1.00 ∈ (0, ∞)
                  </text>

                  <path
                    d={fullRatioPath}
                    fill="none"
                    stroke="var(--math-curve)"
                    strokeWidth="var(--math-curve-width)"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{ filter: 'var(--math-glow)' }}
                  />

                  {summary.rows.map((row) => {
                    const sx = transform.toScreenX(row.index);
                    const sy = transform.toScreenY(row.ratio);
                    const isSel = row.index === summary.n;
                    return (
                      <circle
                        key={`full-ratio-${row.index}`}
                        cx={sx}
                        cy={sy}
                        r={isSel ? 7 : 4}
                        fill={isSel ? 'var(--math-handle-q)' : 'var(--math-curve)'}
                        stroke="var(--math-handle-ring)"
                        strokeWidth={isSel ? 2.5 : 1.2}
                      />
                    );
                  })}
                </>
              )}

              {/* Draggable N handle on x-axis */}
              <g role="slider" aria-label="Drag to inspect index n" aria-valuenow={summary.n}>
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
                  x={pillX - 34}
                  y={clamp(yZero + 12, 20, SVG_HEIGHT - 26)}
                  width={68}
                  height={20}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-callout-border)"
                  strokeWidth={1}
                />
                <text
                  x={pillX}
                  y={clamp(yZero + 26, 34, SVG_HEIGHT - 12)}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill="var(--math-curve)"
                  fontFamily="var(--font-mono)"
                >
                  n = {summary.n}
                </text>
              </g>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Target <MathTex tex={summary.meta.aTex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            Benchmark <MathTex tex={summary.meta.bTex} />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                height: 10,
                background: gapColor,
                opacity: 0.4,
              }}
            />
            {summary.meta.directConclusion === 'converges'
              ? 'Safe under benchmark (aₙ ≤ bₙ)'
              : summary.meta.directConclusion === 'diverges'
                ? 'Pushed above divergent floor (aₙ ≥ bₙ)'
                : 'Direct inconclusive (aₙ > bₙ) → LCT rescues'}
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Inspect index n</span>
              <span className="mono-val">n = {summary.n}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={minSelectableN}
              max={COMPARISON_MAX_N}
              step={1}
              value={summary.n}
              onChange={(e) => {
                setN(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <div className="control-field">
            <div className="control-label-row">
              <span>Quick jump</span>
              <span className="mono-val">n = 1..{COMPARISON_MAX_N}</span>
            </div>
            <div className="zoom-presets">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setTailZoom(false);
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
                  setN(10);
                  setActivePromptId('');
                }}
              >
                Mid (10)
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setN(20);
                  setActivePromptId('');
                }}
              >
                Tail (20)
              </button>
            </div>
          </div>

          <div className="control-field">
            <div className="control-label-row">
              <span>Test status</span>
              <span className="mono-val">L = 1.00</span>
            </div>
            <div className="zoom-presets">
              <span className="mono-val">
                Direct: {summary.meta.directConclusion} | LCT: {summary.meta.lctConclusion}
              </span>
            </div>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Direct &amp; Limit Comparison Tests</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Target term</span>
            <MathTex
              tex={String.raw`a_{${summary.n}} = ${formatNum(summary.currentRow.a, 4)}`}
            />
          </div>
          <div className="readout-row">
            <span>Benchmark term</span>
            <MathTex
              tex={String.raw`b_{${summary.n}} = ${formatNum(summary.currentRow.b, 4)}`}
            />
          </div>
          <div className="readout-row">
            <span>Inequality</span>
            <MathTex
              tex={
                summary.currentRow.a <= summary.currentRow.b
                  ? String.raw`a_{${summary.n}} \le b_{${summary.n}}\;(\text{gap } ${formatNum(summary.currentRow.b - summary.currentRow.a, 4)})`
                  : String.raw`a_{${summary.n}} > b_{${summary.n}}\;(+${formatNum(summary.currentRow.a - summary.currentRow.b, 4)})`
              }
            />
          </div>
          <div className="readout-row">
            <span>Term ratio</span>
            <MathTex
              tex={String.raw`\frac{a_{${summary.n}}}{b_{${summary.n}}} = ${formatNum(summary.currentRow.ratio, 4)} \to 1`}
            />
          </div>
          <div className="readout-row">
            <span>Verdict</span>
            <MathTex
              tex={
                summary.meta.lctConclusion === 'converges'
                  ? String.raw`\sum a_n\;\text{converges}`
                  : String.raw`\sum a_n\;\text{diverges}`
              }
            />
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

export default ComparisonTestsViz;
