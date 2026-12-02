import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  MAX_OPS_N,
  POWER_OPS_PRESETS,
  POWER_OPS_VIEWPORT,
  evaluatePowerOpPartialSum,
  getPowerOpPreset,
  samplePowerOpPartialSum,
  samplePowerOpTargetSegments,
  type PowerOpModeId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  mode: PowerOpModeId;
  x: number;
  n: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'atan-edge',
    title: '1. arctan(x) hugs inside (-1, 1), then flips past |x| = 1',
    description:
      'Substituting −t² and integrating keeps R = 1: inside [-1, 1] S_N(x) locks onto arctan(x), yet outside |x| > 1 it bends violently away!',
    mode: 'sub-atan',
    x: 1.2,
    n: 10,
  },
  {
    id: 'diff-keeps-r',
    title: '2. Differentiating keeps R = 1 even as 1/(1−x)² climbs faster',
    description:
      'Multiplying terms by k accelerates growth near x = ±1, yet the open interval (-1, 1) retains the exact same radius R = 1.',
    mode: 'diff-sq',
    x: 0.6,
    n: 12,
  },
  {
    id: 'integrate-catches-minus-one',
    title: '3. Integrating 1/(1−t) catches x = −1 (−ln 2)',
    description:
      'Snap to x = −1: dividing each xⁿ by n tames the divergent alternating seed into −∑ (-1)ⁿ⁻¹/n = −ln 2 ≈ −0.6931!',
    mode: 'integrate-ln',
    x: -1,
    n: 16,
  },
];

export function PowerSeriesOperationsViz() {
  const [mode, setMode] = useState<PowerOpModeId>('sub-atan');
  const [probeX, setProbeX] = useState<number>(0.5);
  const [n, setN] = useState<number>(8);
  const [dragging, setDragging] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const meta = getPowerOpPreset(mode);

  const transform = useMemo(
    () => createPlotTransform(POWER_OPS_VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const targetPaths = useMemo(() => {
    const segments = samplePowerOpTargetSegments(
      mode,
      POWER_OPS_VIEWPORT.xMin,
      POWER_OPS_VIEWPORT.xMax,
      260,
    );
    return segments.map((seg) => buildPolylinePath(seg, transform));
  }, [mode, transform]);

  const partialSumPath = useMemo(() => {
    const pts = samplePowerOpPartialSum(
      mode,
      POWER_OPS_VIEWPORT.xMin,
      POWER_OPS_VIEWPORT.xMax,
      n,
      260,
    );
    return buildPolylinePath(pts, transform);
  }, [mode, n, transform]);

  const probeEval = useMemo(
    () => evaluatePowerOpPartialSum(mode, probeX, n),
    [mode, probeX, n],
  );

  const clientXToWorldX = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return probeX;
    const rect = svg.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH);
    return clamp(transform.toWorldX(sx), -1.5, 1.5);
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

  const selectMode = (nextMode: PowerOpModeId) => {
    setMode(nextMode);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setMode(prompt.mode);
    setProbeX(prompt.x);
    setN(prompt.n);
    setActivePromptId(prompt.id);
  };

  const yZeroScreen = transform.toScreenY(0);
  const leftBoundSx = transform.toScreenX(-1);
  const rightBoundSx = transform.toScreenX(1);
  const probeSx = transform.toScreenX(probeX);

  const exactVisible =
    Number.isFinite(probeEval.exact) &&
    probeEval.exact >= POWER_OPS_VIEWPORT.yMin - 1 &&
    probeEval.exact <= POWER_OPS_VIEWPORT.yMax + 1;
  const exactSy = exactVisible ? transform.toScreenY(probeEval.exact) : 0;

  const partialVisible =
    Number.isFinite(probeEval.partialSum) &&
    probeEval.partialSum >= POWER_OPS_VIEWPORT.yMin - 1 &&
    probeEval.partialSum <= POWER_OPS_VIEWPORT.yMax + 1;
  const partialSy = partialVisible ? transform.toScreenY(probeEval.partialSum) : 0;

  const intuitionMessage = useMemo(() => {
    if (mode === 'sub-atan' && Math.abs(probeX) > 1.02) {
      return `At x = ${formatNum(probeX, 2)} (|x| > 1), arctan(x) stays bounded near ±1.57, while S_${n}(x) whips violently away—R = 1 still governs the substituted series!`;
    }
    if (mode === 'integrate-ln' && Math.abs(probeX + 1) < 0.03) {
      return `At x = −1, integrating 1/(1−t) creates −∑ (-1)ⁿ⁻¹/n, which converges to −ln(2) ≈ −0.6931 (magnitude ln 2). Integration gained the left endpoint!`;
    }
    if (mode === 'diff-sq') {
      return `Differentiating ∑ xⁿ multiplies term n by n, preserving R = 1 while losing convergence at x = ±1. Inside (-1, 1) at x = ${formatNum(probeX, 2)}, error is ${formatNum(probeEval.absError, 4)}.`;
    }
    if (probeEval.convergesAtX) {
      return `At x = ${formatNum(probeX, 2)}, the derived series converges to ${formatNum(probeEval.exact, 4)} (S_${n} = ${formatNum(probeEval.partialSum, 4)}, error = ${formatNum(probeEval.absError, 4)}).`;
    }
    return `At x = ${formatNum(probeX, 2)}, the term-by-term series diverges because R = 1 is preserved across substitution, differentiation, and integration.`;
  }, [mode, probeX, n, probeEval]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose power series operation">
            {POWER_OPS_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${mode === item.id ? 'is-selected' : ''}`}
                onClick={() => selectMode(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="preset-pills" role="group" aria-label="Snap probe x to boundary or interior">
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
            aria-label="Term-by-term power series operations visualization"
          >
            <defs>
              <clipPath id="ps-ops-clip">
                <rect x={0} y={0} width={SVG_WIDTH} height={SVG_HEIGHT} />
              </clipPath>
            </defs>

            {/* Shaded R = 1 convergence strip (-1, 1) */}
            <rect
              x={leftBoundSx}
              y={0}
              width={rightBoundSx - leftBoundSx}
              height={SVG_HEIGHT}
              fill="var(--math-area)"
              fillOpacity={0.09}
            />

            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {/* Highlighted boundary lines x = -1 and x = +1 */}
            <line
              x1={leftBoundSx}
              y1={0}
              x2={leftBoundSx}
              y2={SVG_HEIGHT}
              stroke="var(--math-area)"
              strokeWidth={1.9}
              strokeDasharray="6 5"
            />
            <line
              x1={rightBoundSx}
              y1={0}
              x2={rightBoundSx}
              y2={SVG_HEIGHT}
              stroke="var(--math-area)"
              strokeWidth={1.9}
              strokeDasharray="6 5"
            />

            {/* Clipped target and partial sum curves */}
            <g clipPath="url(#ps-ops-clip)">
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

            {/* Open/closed endpoint circles on x-axis */}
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

            {/* Top-right radius badge clear of axes and x = 1 line */}
            <g>
              <rect
                x={SVG_WIDTH - 196}
                y={14}
                width={182}
                height={26}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-area)"
                strokeWidth={1.2}
              />
              <text
                x={SVG_WIDTH - 105}
                y={31}
                textAnchor="middle"
                fill="var(--math-area)"
                fontSize="11.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                R = 1 preserved
              </text>
            </g>

            {/* Draggable probe handle on x-axis */}
            <g
              onPointerDown={handlePointerDown}
              style={{ cursor: dragging ? 'grabbing' : 'ew-resize' }}
              role="slider"
              aria-label="Drag probe x along the horizontal axis"
              aria-valuemin={-1.5}
              aria-valuemax={1.5}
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
            Target <MathTex tex={meta.targetTex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Derived sum <MathTex tex={String.raw`S_{${n}}(x)`} />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{ height: 10, background: 'var(--math-area)', opacity: 0.35 }}
            />
            Preserved <MathTex tex={String.raw`x = \pm 1\;(R=1)`} />
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field" style={{ gridColumn: 'span 2' }}>
            <div className="control-label-row">
              <span>Series degree index N</span>
              <span className="mono-val">N = {n}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={1}
              max={MAX_OPS_N}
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
              min={-1.5}
              max={1.5}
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
          <h2 className="panel-heading">Term-by-Term Power Series Operations</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Seed</span>
            <MathTex tex={String.raw`\frac{1}{1-x} = \sum_{n=0}^{\infty} x^n`} />
          </div>
          <div className="readout-row">
            <span>Operation</span>
            <MathTex tex={meta.operationStepTex} />
          </div>
          <div className="readout-row">
            <span>Derived series</span>
            <MathTex tex={meta.seriesTex} />
          </div>
          <div className="readout-row">
            <span>Interval</span>
            <MathTex tex={meta.intervalTex} />
          </div>
          <div className="readout-row">
            <span>Comparison at x</span>
            <MathTex
              tex={
                Number.isFinite(probeEval.exact)
                  ? String.raw`S_{${n}} = ${formatNum(probeEval.partialSum, 4)},\; f = ${formatNum(probeEval.exact, 4)}`
                  : String.raw`S_{${n}} = ${formatNum(probeEval.partialSum, 4)},\; f\text{ undef.}`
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

export default PowerSeriesOperationsViz;
