import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  MAX_POWER_N,
  POWER_SERIES_PRESETS,
  POWER_SERIES_VIEWPORT,
  evaluatePowerPartialSum,
  getPowerSeriesPreset,
  samplePowerPartialSum,
  samplePowerTargetSegments,
  type PowerSeriesPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: PowerSeriesPresetId;
  x: number;
  n: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'blowup-outside',
    title: '1. Watch S_N(x) blow up outside (-1, 1)',
    description:
      'Inside (-1, 1), ∑ xⁿ locks onto 1/(1−x). Drag x past ±1 or raise N to watch the polynomial tail whip wildly away!',
    preset: 'geometric',
    x: 1.15,
    n: 12,
  },
  {
    id: 'half-open-ln',
    title: '2. Half-open (-1, 1] on ln(1 + x)',
    description:
      'Snap to x = +1: alternating signs let S_N(1) converge to ln 2 ≈ 0.6931. Snap to x = −1: all terms turn negative and dive like −∑ 1/n!',
    preset: 'ln-series',
    x: 1,
    n: 16,
  },
  {
    id: 'exp-entire',
    title: '3. eˣ conquers the whole line (R = ∞)',
    description:
      'With n! in the denominator, S_N(x) flattens onto eˣ across the entire viewport—even at x = ±2.4 once N grows.',
    preset: 'exp-entire',
    x: 2.0,
    n: 10,
  },
];

export function PowerSeriesConvergenceViz() {
  const [preset, setPreset] = useState<PowerSeriesPresetId>('geometric');
  const [probeX, setProbeX] = useState<number>(0.5);
  const [n, setN] = useState<number>(8);
  const [dragging, setDragging] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const meta = getPowerSeriesPreset(preset);

  const transform = useMemo(
    () => createPlotTransform(POWER_SERIES_VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const targetPaths = useMemo(() => {
    const segments = samplePowerTargetSegments(
      preset,
      POWER_SERIES_VIEWPORT.xMin,
      POWER_SERIES_VIEWPORT.xMax,
      260,
    );
    return segments.map((seg) => buildPolylinePath(seg, transform));
  }, [preset, transform]);

  const partialSumPath = useMemo(() => {
    const pts = samplePowerPartialSum(
      preset,
      POWER_SERIES_VIEWPORT.xMin,
      POWER_SERIES_VIEWPORT.xMax,
      n,
      280,
    );
    return buildPolylinePath(pts, transform);
  }, [preset, n, transform]);

  const probeEval = useMemo(
    () => evaluatePowerPartialSum(preset, probeX, n),
    [preset, probeX, n],
  );

  const clientXToWorldX = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return probeX;
    const rect = svg.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH);
    return clamp(transform.toWorldX(sx), -2.4, 2.4);
  };

  const handlePointerDown = (event: React.PointerEvent<SVGGElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
    setProbeX(Number(clientXToWorldX(event.clientX).toFixed(2)));
    setActivePromptId('');
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    setProbeX(Number(clientXToWorldX(event.clientX).toFixed(2)));
    setActivePromptId('');
  };

  const handleSvgPointerUp = () => {
    setDragging(false);
  };

  const selectPreset = (nextId: PowerSeriesPresetId) => {
    setPreset(nextId);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setProbeX(prompt.x);
    setN(prompt.n);
    setActivePromptId(prompt.id);
  };

  const yZeroScreen = transform.toScreenY(0);
  const leftBoundSx = transform.toScreenX(-1);
  const rightBoundSx = transform.toScreenX(1);
  const probeSx = transform.toScreenX(probeX);
  const partialSy = transform.toScreenY(probeEval.partialSum);
  const exactVisible =
    Number.isFinite(probeEval.exact) &&
    probeEval.exact >= POWER_SERIES_VIEWPORT.yMin - 1 &&
    probeEval.exact <= POWER_SERIES_VIEWPORT.yMax + 1;
  const exactSy = exactVisible ? transform.toScreenY(probeEval.exact) : 0;

  const partialVisible =
    Number.isFinite(probeEval.partialSum) &&
    probeEval.partialSum >= POWER_SERIES_VIEWPORT.yMin - 1 &&
    probeEval.partialSum <= POWER_SERIES_VIEWPORT.yMax + 1;

  const statusText = (() => {
    switch (probeEval.status) {
      case 'converges-interior':
        return 'Converges (inside interval)';
      case 'converges-endpoint':
        return 'Converges at endpoint';
      case 'diverges-endpoint':
        return 'Diverges at endpoint';
      case 'diverges-outside':
        return 'Diverges (|x| > R)';
    }
  })();

  const intuitionMessage = useMemo(() => {
    if (preset === 'exp-entire') {
      return `At x = ${formatNum(probeX, 2)} with degree N = ${n}, S_${n}(x) = ${formatNum(probeEval.partialSum, 4)} vs eˣ = ${formatNum(probeEval.exact, 4)}. Factorial denominators eventually beat any fixed x!`;
    }
    if (probeEval.status === 'converges-endpoint') {
      return `At x = +1, ln(1+x) produces the alternating harmonic series! Each term shrinks and flips sign, converging gently to ln 2 ≈ ${formatNum(Math.LN2, 4)}.`;
    }
    if (probeEval.status === 'diverges-endpoint') {
      return `Right on the boundary x = ${formatNum(probeX, 0)}, the Ratio Test gives L = 1 and the terms fail to shrink to 0 (or sum like harmonic −1/n)—diverging!`;
    }
    if (probeEval.status === 'diverges-outside') {
      return `At x = ${formatNum(probeX, 2)} (|x| > 1), |x|ⁿ grows exponentially! Increasing degree N makes S_N(x) explode further away from f(x).`;
    }
    return `Inside (-1, 1) at x = ${formatNum(probeX, 2)}, |x|ⁿ → 0 geometrically. Raising N pulls S_N(x) tightly onto f(x) (error = ${formatNum(probeEval.absError, 4)}).`;
  }, [preset, probeX, n, probeEval]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose a power series">
            {POWER_SERIES_PRESETS.map((item) => (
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

          <div className="preset-pills" role="group" aria-label="Snap probe x to key points">
            {[
              { x: -1, label: 'x = −1' },
              { x: 0.5, label: 'x = 0.5' },
              { x: 1, label: 'x = +1' },
            ].map((snap) => (
              <button
                key={snap.label}
                type="button"
                className={`btn btn-sm ${Math.abs(probeX - snap.x) < 0.02 ? 'is-selected' : ''}`}
                onClick={() => {
                  setProbeX(snap.x);
                  setActivePromptId('');
                }}
              >
                {snap.label}
              </button>
            ))}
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
            aria-label="Power series partial sum and interval of convergence explorer"
          >
            <defs>
              <clipPath id="ps-conv-clip">
                <rect x={0} y={0} width={SVG_WIDTH} height={SVG_HEIGHT} />
              </clipPath>
            </defs>

            {/* Shaded interval of convergence */}
            {Number.isFinite(meta.radius) ? (
              <rect
                x={leftBoundSx}
                y={0}
                width={rightBoundSx - leftBoundSx}
                height={SVG_HEIGHT}
                fill="var(--math-area)"
                fillOpacity={0.1}
              />
            ) : (
              <rect
                x={0}
                y={0}
                width={SVG_WIDTH}
                height={SVG_HEIGHT}
                fill="var(--math-area)"
                fillOpacity={0.07}
              />
            )}

            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {/* Interval boundary vertical dashed lines for finite R */}
            {Number.isFinite(meta.radius) && (
              <g>
                <line
                  x1={leftBoundSx}
                  y1={0}
                  x2={leftBoundSx}
                  y2={SVG_HEIGHT}
                  stroke="var(--math-area)"
                  strokeWidth={1.8}
                  strokeDasharray="6 5"
                />
                <line
                  x1={rightBoundSx}
                  y1={0}
                  x2={rightBoundSx}
                  y2={SVG_HEIGHT}
                  stroke="var(--math-area)"
                  strokeWidth={1.8}
                  strokeDasharray="6 5"
                />
              </g>
            )}

            {/* Clipped curves */}
            <g clipPath="url(#ps-conv-clip)">
              {targetPaths.map((d, idx) => (
                <path
                  key={`target-${idx}`}
                  d={d}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth={2.5}
                  strokeDasharray="7 5"
                  style={{ filter: 'var(--math-glow)' }}
                />
              ))}

              <path
                d={partialSumPath}
                fill="none"
                stroke="var(--math-tangent)"
                strokeWidth={2.8}
              />

              {/* Vertical probe line at x */}
              <line
                x1={probeSx}
                y1={0}
                x2={probeSx}
                y2={SVG_HEIGHT}
                stroke="var(--text-muted)"
                strokeWidth={1.3}
                strokeDasharray="4 4"
              />

              {/* Error bar between exact f(x) and S_N(x) */}
              {exactVisible && partialVisible && (
                <line
                  x1={probeSx}
                  y1={exactSy}
                  x2={probeSx}
                  y2={partialSy}
                  stroke="var(--math-secant)"
                  strokeWidth={2.4}
                />
              )}

              {exactVisible && (
                <circle
                  cx={probeSx}
                  cy={exactSy}
                  r={5.5}
                  fill="var(--math-curve)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
              )}

              {partialVisible && (
                <circle
                  cx={probeSx}
                  cy={partialSy}
                  r={6}
                  fill="var(--math-tangent)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
              )}
            </g>

            {/* Open/closed endpoint circles on x-axis for finite R */}
            {Number.isFinite(meta.radius) && (
              <g>
                <circle
                  cx={leftBoundSx}
                  cy={yZeroScreen}
                  r={5.5}
                  fill={meta.leftClosed ? 'var(--math-area)' : 'var(--math-canvas-bg)'}
                  stroke="var(--math-area)"
                  strokeWidth={2.2}
                />
                <circle
                  cx={rightBoundSx}
                  cy={yZeroScreen}
                  r={5.5}
                  fill={meta.rightClosed ? 'var(--math-area)' : 'var(--math-canvas-bg)'}
                  stroke="var(--math-area)"
                  strokeWidth={2.2}
                />
              </g>
            )}

            {/* Top-right interval badge, safely clear of y-axis */}
            <g>
              <rect
                x={SVG_WIDTH - 216}
                y={14}
                width={200}
                height={26}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-area)"
                strokeWidth={1.2}
              />
              <text
                x={SVG_WIDTH - 116}
                y={31}
                textAnchor="middle"
                fill="var(--math-area)"
                fontSize="11.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                {preset === 'geometric'
                  ? 'Interval: (-1, 1)  R = 1'
                  : preset === 'ln-series'
                    ? 'Interval: (-1, 1]  R = 1'
                    : 'Interval: (-inf, inf)  R = inf'}
              </text>
            </g>

            {/* Draggable x handle */}
            <g
              onPointerDown={handlePointerDown}
              style={{ cursor: dragging ? 'grabbing' : 'ew-resize' }}
              role="slider"
              aria-label="Drag probe x along the horizontal axis"
              aria-valuemin={-2.4}
              aria-valuemax={2.4}
              aria-valuenow={Number(probeX.toFixed(2))}
            >
              <circle cx={probeSx} cy={yZeroScreen} r={24} fill="transparent" />
              <circle
                cx={probeSx}
                cy={yZeroScreen}
                r={8.5}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
              />
              <rect
                x={clamp(probeSx, 50, SVG_WIDTH - 50) - 34}
                y={yZeroScreen + 14}
                width={68}
                height={20}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={clamp(probeSx, 50, SVG_WIDTH - 50)}
                y={yZeroScreen + 28}
                textAnchor="middle"
                fill="var(--math-handle-p)"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                x={formatNum(probeX, 2)}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Exact <MathTex tex={meta.targetTex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Partial sum <MathTex tex={String.raw`S_{${n}}(x)`} />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{ height: 10, background: 'var(--math-area)', opacity: 0.35 }}
            />
            Convergence interval ({meta.radiusLabel})
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field" style={{ gridColumn: 'span 2' }}>
            <div className="control-label-row">
              <span>Polynomial degree N</span>
              <span className="mono-val">N = {n}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={1}
              max={MAX_POWER_N}
              step={1}
              value={n}
              onChange={(e) => {
                setN(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Probe x</span>
              <span className="mono-val">{formatNum(probeX, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-2.4}
              max={2.4}
              step={0.05}
              value={probeX}
              onChange={(e) => {
                setProbeX(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Power Series &amp; Interval of Convergence</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Series</span>
            <MathTex tex={meta.seriesTex} />
          </div>
          <div className="readout-row">
            <span>Interval</span>
            <MathTex tex={meta.intervalTex} />
          </div>
          <div className="readout-row">
            <span>Partial sum</span>
            <MathTex
              tex={String.raw`S_{${n}}(${formatNum(probeX, 2)}) = ${formatNum(probeEval.partialSum, 4)}`}
            />
          </div>
          <div className="readout-row">
            <span>Exact target</span>
            <MathTex
              tex={
                Number.isFinite(probeEval.exact)
                  ? String.raw`f(${formatNum(probeX, 2)}) = ${formatNum(probeEval.exact, 4)}`
                  : String.raw`\text{Undefined at } x = ${formatNum(probeX, 2)}`
              }
            />
          </div>
          <div className="readout-row">
            <span>Behavior</span>
            <span className="mono-val">{statusText}</span>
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

export default PowerSeriesConvergenceViz;
