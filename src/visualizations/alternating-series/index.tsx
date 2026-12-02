import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import {
  ALTERNATING_PRESETS,
  MAX_ALT_N,
  computeAlternatingSteps,
  getAlternatingPreset,
  type AlternatingPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

// Top 1D number line region
const TOP_BOX = { x: 20, y: 14, w: 760, h: 186 };
const LINE_X_MIN = 54;
const LINE_X_MAX = 746;
const LINE_Y = 122;
const VAL_MIN = 0;
const VAL_MAX = 1.1;

// Bottom discrete partial sums region
const BOT_BOX = { x: 20, y: 212, w: 760, h: 324 };
const PLOT_RECT = { left: 68, right: 758, top: 242, bottom: 502 };

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: AlternatingPresetId;
  n: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'trap-escape',
    title: '1. Why S can never escape [S_N, S_{N+1}]',
    description:
      'Because steps shrink monotonically and flip direction every turn, each new hop stops short of the previous turn—pinning S inside [S_N, S_{N+1}] forever.',
    preset: 'leibniz',
    n: 5,
  },
  {
    id: 'harmonic-slow',
    title: '2. Alternating harmonic converges slowly to ln 2',
    description:
      'With b_n = 1/n, the error bound 1/(N+1) drops lazily. Even at N = 14, the bracket around ln 2 ≈ 0.6931 is still visibly wide.',
    preset: 'alt-harmonic',
    n: 14,
  },
  {
    id: 'p2-pinch',
    title: '3. Fast 1/n² pinch to π²/12',
    description:
      'Switching to (-1)^(n-1)/n² shrinks hop sizes quadratically: by N = 6, the odd and even envelopes pinch π²/12 ≈ 0.8225 to within 0.02!',
    preset: 'alt-p2',
    n: 6,
  },
];

function valToLineX(v: number): number {
  const t = (v - VAL_MIN) / (VAL_MAX - VAL_MIN);
  return LINE_X_MIN + t * (LINE_X_MAX - LINE_X_MIN);
}

function kToPlotX(k: number): number {
  const t = (k - 0.5) / (MAX_ALT_N + 0.3);
  return PLOT_RECT.left + t * (PLOT_RECT.right - PLOT_RECT.left);
}

function plotXToK(sx: number): number {
  const t = (sx - PLOT_RECT.left) / (PLOT_RECT.right - PLOT_RECT.left);
  const raw = 0.5 + t * (MAX_ALT_N + 0.3);
  return clamp(Math.round(raw), 1, MAX_ALT_N);
}

function valToPlotY(v: number): number {
  const t = (v - VAL_MIN) / (VAL_MAX - VAL_MIN);
  return PLOT_RECT.bottom - t * (PLOT_RECT.bottom - PLOT_RECT.top);
}

export function AlternatingSeriesViz() {
  const [preset, setPreset] = useState<AlternatingPresetId>('leibniz');
  const [n, setN] = useState<number>(5);
  const [dragging, setDragging] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('trap-escape');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const meta = getAlternatingPreset(preset);

  const steps = useMemo(() => computeAlternatingSteps(preset, MAX_ALT_N), [preset]);
  const current = steps[n - 1];

  const oddSteps = useMemo(() => steps.filter((s) => s.isOdd), [steps]);
  const evenSteps = useMemo(() => steps.filter((s) => !s.isOdd), [steps]);

  const pinchPolygonPoints = useMemo(() => {
    const upper = oddSteps.map((s) => `${kToPlotX(s.k).toFixed(1)},${valToPlotY(s.partialSum).toFixed(1)}`);
    const lowerRev = [...evenSteps]
      .reverse()
      .map((s) => `${kToPlotX(s.k).toFixed(1)},${valToPlotY(s.partialSum).toFixed(1)}`);
    return [...upper, ...lowerRev].join(' ');
  }, [oddSteps, evenSteps]);

  const oddEnvelopePath = useMemo(
    () =>
      oddSteps
        .map((s, idx) => `${idx === 0 ? 'M' : 'L'} ${kToPlotX(s.k).toFixed(1)} ${valToPlotY(s.partialSum).toFixed(1)}`)
        .join(' '),
    [oddSteps],
  );

  const evenEnvelopePath = useMemo(
    () =>
      evenSteps
        .map((s, idx) => `${idx === 0 ? 'M' : 'L'} ${kToPlotX(s.k).toFixed(1)} ${valToPlotY(s.partialSum).toFixed(1)}`)
        .join(' '),
    [evenSteps],
  );

  const clientXToSvgX = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return 0;
    const rect = svg.getBoundingClientRect();
    return clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH);
  };

  const handlePlotPointerDown = (event: React.PointerEvent<SVGGElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
    const sx = clientXToSvgX(event.clientX);
    setN(plotXToK(sx));
    setActivePromptId('');
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const sx = clientXToSvgX(event.clientX);
    setN(plotXToK(sx));
    setActivePromptId('');
  };

  const handleSvgPointerUp = () => {
    setDragging(false);
  };

  const selectPreset = (nextId: AlternatingPresetId) => {
    setPreset(nextId);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setN(prompt.n);
    setActivePromptId(prompt.id);
  };

  const lineTicks = [0, 0.2, 0.4, 0.6, 0.8, 1.0];
  const plotYTicks = [0, 0.25, 0.5, 0.75, 1.0];
  const plotKTicks = [2, 4, 6, 8, 10, 12, 14, 16, 18];

  const trueSumLineX = valToLineX(meta.trueSum);
  const trueSumPlotY = valToPlotY(meta.trueSum);
  const curLineX = valToLineX(current.partialSum);
  const nextLineX = valToLineX(current.nextPartialSum);
  const bracketLeftX = valToLineX(current.intervalMin);
  const bracketRightX = valToLineX(current.intervalMax);

  const curPlotX = kToPlotX(n);
  const curPlotY = valToPlotY(current.partialSum);
  const nextPlotY = valToPlotY(current.nextPartialSum);

  const intuitionMessage = useMemo(() => {
    const direction = current.isOdd ? 'above' : 'below';
    const nextDir = current.isOdd ? 'left' : 'right';
    return `At N = ${n}, S_${n} = ${formatNum(current.partialSum, 4)} sits ${direction} the true sum S = ${formatNum(meta.trueSum, 4)}. The next hop swings ${nextDir} by b_${n + 1} = ${formatNum(current.nextBk, 4)}, guaranteeing |S − S_${n}| ≤ ${formatNum(current.nextBk, 4)}.`;
  }, [n, current, meta.trueSum]);

  // Keep true sum badge inside top box horizontally
  const trueBadgeX = clamp(trueSumLineX, TOP_BOX.x + 88, TOP_BOX.x + TOP_BOX.w - 88);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose an alternating series">
            {ALTERNATING_PRESETS.map((item) => (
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

          <div className="preset-pills" role="group" aria-label="Step controls">
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => {
                setN((prev) => Math.min(MAX_ALT_N, prev + 1));
                setActivePromptId('');
              }}
              disabled={n >= MAX_ALT_N}
            >
              Step +1
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setN(1);
                setActivePromptId('');
              }}
            >
              Reset
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            aria-label="Alternating series ping-pong number line and partial sum envelope"
          >
            <defs>
              <clipPath id="alt-top-clip">
                <rect x={TOP_BOX.x + 2} y={TOP_BOX.y + 2} width={TOP_BOX.w - 4} height={TOP_BOX.h - 4} rx={8} />
              </clipPath>
              <clipPath id="alt-bottom-clip">
                <rect
                  x={PLOT_RECT.left}
                  y={PLOT_RECT.top}
                  width={PLOT_RECT.right - PLOT_RECT.left}
                  height={PLOT_RECT.bottom - PLOT_RECT.top}
                />
              </clipPath>
            </defs>

            {/* TOP PANEL: 1D Ping-Pong Number Line */}
            <rect
              x={TOP_BOX.x}
              y={TOP_BOX.y}
              width={TOP_BOX.w}
              height={TOP_BOX.h}
              rx={10}
              fill="var(--bg-subtle)"
              fillOpacity={0.35}
              stroke="var(--math-grid-major)"
              strokeWidth={1}
            />
            <text
              x={TOP_BOX.x + 14}
              y={TOP_BOX.y + 20}
              fill="var(--text-secondary)"
              fontSize="11.5"
              fontWeight="700"
              fontFamily="var(--font-mono)"
            >
              1D PING-PONG NUMBER LINE (S_0 = 0 to S_{n})
            </text>

            <g clipPath="url(#alt-top-clip)">
              {/* Bracketed error interval [S_N, S_{N+1}] */}
              <rect
                x={bracketLeftX}
                y={LINE_Y - 22}
                width={Math.max(2, bracketRightX - bracketLeftX)}
                height={44}
                fill="var(--math-delta-fill)"
                stroke="var(--math-delta-stroke)"
                strokeWidth={1.3}
                rx={4}
              />

              {/* Number line axis */}
              <line
                x1={LINE_X_MIN - 14}
                y1={LINE_Y}
                x2={LINE_X_MAX + 14}
                y2={LINE_Y}
                stroke="var(--math-axis)"
                strokeWidth={1.6}
              />

              {lineTicks.map((t) => {
                const tx = valToLineX(t);
                return (
                  <g key={`ltick-${t}`}>
                    <line
                      x1={tx}
                      y1={LINE_Y - 5}
                      x2={tx}
                      y2={LINE_Y + 5}
                      stroke="var(--math-axis)"
                      strokeWidth={1.2}
                    />
                    <text
                      x={tx}
                      y={LINE_Y + 20}
                      textAnchor="middle"
                      fill="var(--math-axis-label)"
                      fontSize="10.5"
                      fontFamily="var(--font-mono)"
                    >
                      {t.toFixed(1)}
                    </text>
                  </g>
                );
              })}

              {/* Alternating hop arcs from 0 -> S_1 -> ... -> S_N */}
              {steps.slice(0, n).map((step, idx) => {
                const prevSum = idx === 0 ? 0 : steps[idx - 1].partialSum;
                const x1 = valToLineX(prevSum);
                const x2 = valToLineX(step.partialSum);
                const midX = (x1 + x2) / 2;
                const span = Math.abs(x2 - x1);
                const arch = clamp(span * 0.24 + 14, 14, 58);
                const ctrlY = step.isOdd ? LINE_Y - arch : LINE_Y + arch;
                const isLatest = step.k === n;

                return (
                  <path
                    key={`hop-${step.k}`}
                    d={`M ${x1.toFixed(2)} ${LINE_Y} Q ${midX.toFixed(2)} ${ctrlY.toFixed(2)} ${x2.toFixed(2)} ${LINE_Y}`}
                    fill="none"
                    stroke={step.isOdd ? 'var(--math-curve)' : 'var(--math-secant)'}
                    strokeWidth={isLatest ? 2.8 : 1.5}
                    strokeOpacity={isLatest ? 1 : Math.max(0.28, 0.8 - (n - step.k) * 0.04)}
                  />
                );
              })}

              {/* Next candidate hop dashed to show [S_N, S_{N+1}] */}
              {(() => {
                const midX = (curLineX + nextLineX) / 2;
                const span = Math.abs(nextLineX - curLineX);
                const arch = clamp(span * 0.24 + 14, 14, 54);
                const nextIsOdd = (n + 1) % 2 === 1;
                const ctrlY = nextIsOdd ? LINE_Y - arch : LINE_Y + arch;
                return (
                  <path
                    d={`M ${curLineX.toFixed(2)} ${LINE_Y} Q ${midX.toFixed(2)} ${ctrlY.toFixed(2)} ${nextLineX.toFixed(2)} ${LINE_Y}`}
                    fill="none"
                    stroke="var(--math-tangent)"
                    strokeWidth={1.8}
                    strokeDasharray="4 4"
                  />
                );
              })()}

              {/* True sum S vertical guide */}
              <line
                x1={trueSumLineX}
                y1={TOP_BOX.y + 34}
                x2={trueSumLineX}
                y2={LINE_Y + 34}
                stroke="var(--math-area)"
                strokeWidth={2}
                strokeDasharray="5 4"
              />
              <rect
                x={trueBadgeX - 66}
                y={TOP_BOX.y + 30}
                width={132}
                height={22}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-area)"
                strokeWidth={1.2}
              />
              <text
                x={trueBadgeX}
                y={TOP_BOX.y + 45}
                textAnchor="middle"
                fill="var(--math-area)"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                S = {formatNum(meta.trueSum, 4)}
              </text>

              {/* Current S_N and S_{N+1} markers on number line */}
              <circle
                cx={nextLineX}
                cy={LINE_Y}
                r={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-tangent)"
                strokeWidth={2}
              />
              <circle
                cx={curLineX}
                cy={LINE_Y}
                r={7}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.2}
              />

              {/* Interval label below line */}
              <rect
                x={clamp((bracketLeftX + bracketRightX) / 2, TOP_BOX.x + 110, TOP_BOX.x + TOP_BOX.w - 110) - 96}
                y={TOP_BOX.y + TOP_BOX.h - 32}
                width={192}
                height={22}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={clamp((bracketLeftX + bracketRightX) / 2, TOP_BOX.x + 110, TOP_BOX.x + TOP_BOX.w - 110)}
                y={TOP_BOX.y + TOP_BOX.h - 17}
                textAnchor="middle"
                fill="var(--text-primary)"
                fontSize="10.5"
                fontWeight="600"
                fontFamily="var(--font-mono)"
              >
                Trap width b_{n + 1} = {formatNum(current.nextBk, 4)}
              </text>
            </g>

            {/* BOTTOM PANEL: Discrete Partial Sums S_k */}
            <rect
              x={BOT_BOX.x}
              y={BOT_BOX.y}
              width={BOT_BOX.w}
              height={BOT_BOX.h}
              rx={10}
              fill="var(--math-canvas-bg)"
              stroke="var(--math-grid-major)"
              strokeWidth={1}
            />
            <text
              x={BOT_BOX.x + 14}
              y={BOT_BOX.y + 20}
              fill="var(--text-secondary)"
              fontSize="11.5"
              fontWeight="700"
              fontFamily="var(--font-mono)"
            >
              PARTIAL SUMS S_k vs STEP k (Drag or click to scrub N)
            </text>

            {/* Gridlines & axes for bottom plot */}
            {plotYTicks.map((yv) => {
              const py = valToPlotY(yv);
              return (
                <g key={`py-${yv}`}>
                  <line
                    x1={PLOT_RECT.left}
                    y1={py}
                    x2={PLOT_RECT.right}
                    y2={py}
                    stroke="var(--math-grid-major)"
                    strokeWidth={1}
                  />
                  <text
                    x={PLOT_RECT.left - 8}
                    y={py + 4}
                    textAnchor="end"
                    fill="var(--math-axis-label)"
                    fontSize="10.5"
                    fontFamily="var(--font-mono)"
                  >
                    {yv.toFixed(2)}
                  </text>
                </g>
              );
            })}

            {plotKTicks.map((kv) => {
              const px = kToPlotX(kv);
              return (
                <g key={`pk-${kv}`}>
                  <line
                    x1={px}
                    y1={PLOT_RECT.top}
                    x2={px}
                    y2={PLOT_RECT.bottom}
                    stroke="var(--math-grid-major)"
                    strokeWidth={1}
                  />
                  <text
                    x={px}
                    y={PLOT_RECT.bottom + 16}
                    textAnchor="middle"
                    fill="var(--math-axis-label)"
                    fontSize="10.5"
                    fontFamily="var(--font-mono)"
                  >
                    {kv}
                  </text>
                </g>
              );
            })}

            <line
              x1={PLOT_RECT.left}
              y1={PLOT_RECT.bottom}
              x2={PLOT_RECT.right}
              y2={PLOT_RECT.bottom}
              stroke="var(--math-axis)"
              strokeWidth={1.4}
            />
            <line
              x1={PLOT_RECT.left}
              y1={PLOT_RECT.top}
              x2={PLOT_RECT.left}
              y2={PLOT_RECT.bottom}
              stroke="var(--math-axis)"
              strokeWidth={1.4}
            />
            <text
              x={PLOT_RECT.right}
              y={PLOT_RECT.bottom + 26}
              textAnchor="end"
              fill="var(--math-axis-label)"
              fontSize="11"
              fontWeight="600"
              fontFamily="var(--font-mono)"
            >
              step k
            </text>

            {/* Clipped curves & points inside bottom plot */}
            <g clipPath="url(#alt-bottom-clip)">
              {/* Shaded pinch region between odd and even envelopes */}
              <polygon points={pinchPolygonPoints} fill="var(--math-area)" fillOpacity={0.11} />

              {/* True limit horizontal line */}
              <line
                x1={PLOT_RECT.left}
                y1={trueSumPlotY}
                x2={PLOT_RECT.right}
                y2={trueSumPlotY}
                stroke="var(--math-area)"
                strokeWidth={1.8}
                strokeDasharray="6 4"
              />

              {/* Upper odd & lower even envelopes */}
              <path
                d={oddEnvelopePath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth={1.7}
                strokeDasharray="4 4"
              />
              <path
                d={evenEnvelopePath}
                fill="none"
                stroke="var(--math-secant)"
                strokeWidth={1.7}
                strokeDasharray="4 4"
              />

              {/* Connecting zig-zag polyline up to N */}
              <path
                d={steps
                  .slice(0, n)
                  .map(
                    (s, i) =>
                      `${i === 0 ? 'M' : 'L'} ${kToPlotX(s.k).toFixed(1)} ${valToPlotY(s.partialSum).toFixed(1)}`,
                  )
                  .join(' ')}
                fill="none"
                stroke="var(--text-muted)"
                strokeOpacity={0.55}
                strokeWidth={1.4}
              />

              {/* Error bracket bar at k = N from S_N to S_{N+1} */}
              <line
                x1={curPlotX}
                y1={curPlotY}
                x2={curPlotX}
                y2={nextPlotY}
                stroke="var(--math-tangent)"
                strokeWidth={3}
              />
              <line
                x1={curPlotX - 6}
                y1={nextPlotY}
                x2={curPlotX + 6}
                y2={nextPlotY}
                stroke="var(--math-tangent)"
                strokeWidth={2}
              />

              {/* Discrete dots for k = 1..18 */}
              {steps.map((s) => {
                const px = kToPlotX(s.k);
                const py = valToPlotY(s.partialSum);
                const isActive = s.k === n;
                const isVisited = s.k <= n;
                const fill = s.isOdd ? 'var(--math-curve)' : 'var(--math-secant)';
                return (
                  <g key={`dot-${s.k}`}>
                    <circle
                      cx={px}
                      cy={py}
                      r={isActive ? 7.5 : 4.5}
                      fill={fill}
                      fillOpacity={isVisited ? 1 : 0.28}
                      stroke={isActive ? 'var(--math-handle-ring)' : 'none'}
                      strokeWidth={isActive ? 2.2 : 0}
                    />
                  </g>
                );
              })}
            </g>

            {/* S_N pill readout inside bottom plot, kept clear of axes */}
            {(() => {
              const pillX = clamp(curPlotX, PLOT_RECT.left + 84, PLOT_RECT.right - 84);
              const pillY = clamp(
                curPlotY < trueSumPlotY ? curPlotY - 32 : curPlotY + 14,
                PLOT_RECT.top + 8,
                PLOT_RECT.bottom - 28,
              );
              return (
                <g>
                  <rect
                    x={pillX - 72}
                    y={pillY}
                    width={144}
                    height={22}
                    rx={6}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-callout-border)"
                    strokeWidth={1}
                  />
                  <text
                    x={pillX}
                    y={pillY + 15}
                    textAnchor="middle"
                    fill="var(--text-primary)"
                    fontSize="11"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                  >
                    S_{n} = {formatNum(current.partialSum, 4)}
                  </text>
                </g>
              );
            })()}

            {/* Interactive pointer capture overlay over bottom plot */}
            <g
              onPointerDown={handlePlotPointerDown}
              style={{ cursor: dragging ? 'grabbing' : 'ew-resize' }}
              role="slider"
              aria-label="Drag across partial sum steps N"
              aria-valuemin={1}
              aria-valuemax={MAX_ALT_N}
              aria-valuenow={n}
            >
              <rect
                x={PLOT_RECT.left}
                y={PLOT_RECT.top}
                width={PLOT_RECT.right - PLOT_RECT.left}
                height={PLOT_RECT.bottom - PLOT_RECT.top}
                fill="transparent"
              />
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Odd sums (upper)
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            Even sums (lower)
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            True limit <MathTex tex={meta.limitTex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Error trap <MathTex tex={String.raw`b_{N+1}`} />
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field" style={{ gridColumn: 'span 3' }}>
            <div className="control-label-row">
              <span>Partial sum index N</span>
              <span className="mono-val">N = {n}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={1}
              max={MAX_ALT_N}
              step={1}
              value={n}
              onChange={(e) => {
                setN(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Alternating Series &amp; Error Bounds</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Series</span>
            <MathTex tex={meta.formulaTex} />
          </div>
          <div className="readout-row">
            <span>Partial sum</span>
            <MathTex tex={String.raw`S_{${n}} = ${formatNum(current.partialSum, 5)}`} />
          </div>
          <div className="readout-row">
            <span>True error</span>
            <MathTex tex={String.raw`|S - S_{${n}}| = ${formatNum(current.absError, 5)}`} />
          </div>
          <div className="readout-row">
            <span>Guaranteed bound</span>
            <MathTex tex={String.raw`b_{${n + 1}} = ${formatNum(current.nextBk, 5)}`} />
          </div>
          <div className="readout-row">
            <span>Trap interval</span>
            <MathTex
              tex={String.raw`[${formatNum(current.intervalMin, 4)},\; ${formatNum(current.intervalMax, 4)}]`}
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

export default AlternatingSeriesViz;
