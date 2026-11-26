import { useId, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  NEWTON_BOUNDS,
  NEWTON_PRESETS,
  getNewtonPreset,
  runNewtonMethod,
  sampleNewtonCurve,
  type NewtonPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: NewtonPresetId;
  x0: number;
  steps: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'quadratic-sqrt2',
    title: '1. Quadratic convergence on x² − 2',
    description:
      'Starting at x₀ = 2.6, watch how fast the tangent slides snap onto √2 ≈ 1.41421: by x₃ the residual |f(x₃)| is already near zero!',
    preset: 'sqrt2',
    x0: 2.6,
    steps: 4,
  },
  {
    id: 'cycle-trap',
    title: '2. Cycle trap at x₀ = 0 on x³ − 2x + 2',
    description:
      'At x₀ = 0, the tangent lands at x₁ = 1, whose tangent bounces straight back to x₂ = 0! Newton’s method gets locked in an infinite 0 ↔ 1 ping-pong loop.',
    preset: 'cubic-trap',
    x0: 0,
    steps: 5,
  },
  {
    id: 'escape-cycle',
    title: '3. Escape the cycle at x₀ = −1.6',
    description:
      'Slide x₀ left of the local peak to −1.6. Now the tangent shoots onto the steep left branch and locks onto the real root near −1.7693 in just 3 steps.',
    preset: 'cubic-trap',
    x0: -1.6,
    steps: 4,
  },
];

export function NewtonsMethodViz() {
  const uid = useId().replace(/:/g, '');
  const clipId = `nm-clip-${uid}`;

  const [presetId, setPresetId] = useState<NewtonPresetId>('sqrt2');
  const [x0, setX0] = useState<number>(getNewtonPreset('sqrt2').defaultX0);
  const [steps, setSteps] = useState<number>(getNewtonPreset('sqrt2').defaultSteps);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const meta = getNewtonPreset(presetId);
  const clampedX0 = clamp(x0, meta.xDragMin, meta.xDragMax);

  const transform = useMemo(
    () => createPlotTransform(NEWTON_BOUNDS, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const curvePath = useMemo(() => {
    const pts = sampleNewtonCurve(presetId, 220);
    return buildPolylinePath(pts, transform);
  }, [presetId, transform]);

  const trace = useMemo(
    () => runNewtonMethod(presetId, clampedX0, steps),
    [presetId, clampedX0, steps],
  );

  const clientToWorldX = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return clampedX0;
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    return clamp(transform.toWorldX(sx), meta.xDragMin, meta.xDragMax);
  };

  const handlePointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);
    setActivePromptId('');
    setX0(clientToWorldX(event.clientX));
  };

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!isDragging) return;
    setX0(clientToWorldX(event.clientX));
  };

  const handlePointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    if (isDragging) {
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore if already released
      }
    }
    setIsDragging(false);
  };

  const handleSelectPreset = (nextId: NewtonPresetId) => {
    const nextMeta = getNewtonPreset(nextId);
    setPresetId(nextId);
    setX0(nextMeta.defaultX0);
    setSteps(nextMeta.defaultSteps);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPresetId(prompt.preset);
    setX0(prompt.x0);
    setSteps(prompt.steps);
    setActivePromptId(prompt.id);
  };

  const zeroYScreen = transform.toScreenY(0);

  // De-overlap x_k pill badges on the x-axis
  const visibleBadgeIndices = useMemo(() => {
    const labeledSx: number[] = [];
    const badges: Array<{ index: number; sx: number; row: number }> = [];
    trace.iterates.forEach((val, idx) => {
      const sx = transform.toScreenX(val);
      if (sx < 14 || sx > SVG_WIDTH - 14) return;
      const tooCloseSameRow = labeledSx.some((prev) => Math.abs(prev - sx) < 34);
      if (idx === 0 || !tooCloseSameRow) {
        labeledSx.push(sx);
        badges.push({ index: idx, sx, row: idx % 2 });
      }
    });
    return badges;
  }, [trace.iterates, transform]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Newton method function presets">
            {NEWTON_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-label={`Preset ${p.label}`}
                className={`btn btn-sm ${presetId === p.id ? 'is-selected' : ''}`}
                onClick={() => handleSelectPreset(p.id)}
              >
                <MathTex tex={p.shortTex} />
              </button>
            ))}
          </div>

          <div className="preset-pills">
            <button
              type="button"
              className="btn btn-sm btn-primary"
              disabled={steps >= 6}
              onClick={() => {
                setSteps((s) => Math.min(6, s + 1));
                setActivePromptId('');
              }}
            >
              Step +1
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setSteps(1);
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
            role="img"
            aria-label="Newton's method tangent cobweb diagram showing iterates x_k converging or cycling"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            <defs>
              <clipPath id={clipId}>
                <rect x={0} y={0} width={SVG_WIDTH} height={SVG_HEIGHT} />
              </clipPath>
            </defs>

            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            <g clipPath={`url(#${clipId})`}>
              {/* Function curve f(x) */}
              <path
                d={curvePath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth="var(--math-curve-width)"
                style={{ filter: 'var(--math-glow)' }}
              />

              {/* Cobweb tangent slides and vertical drops */}
              {trace.steps.map((step) => {
                const xkSx = transform.toScreenX(step.xk);
                const ykSy = transform.toScreenY(step.fxk);
                const opacity = Math.max(0.42, 1 - step.k * 0.08);

                return (
                  <g key={`step-${step.k}`} opacity={opacity}>
                    {/* Vertical segment from (x_k, 0) to (x_k, f(x_k)) */}
                    <line
                      x1={xkSx}
                      y1={zeroYScreen}
                      x2={xkSx}
                      y2={ykSy}
                      stroke="var(--math-secant)"
                      strokeWidth={1.7}
                      strokeDasharray="4 3"
                    />

                    {/* Tangent line down to (x_{k+1}, 0) or horizontal warning */}
                    {step.xNext !== null ? (
                      <line
                        x1={xkSx}
                        y1={ykSy}
                        x2={transform.toScreenX(step.xNext)}
                        y2={zeroYScreen}
                        stroke="var(--math-tangent)"
                        strokeWidth={2.2}
                      />
                    ) : step.isFlatTangent ? (
                      <line
                        x1={0}
                        y1={ykSy}
                        x2={SVG_WIDTH}
                        y2={ykSy}
                        stroke="var(--math-tangent)"
                        strokeWidth={2.2}
                        strokeDasharray="7 5"
                      />
                    ) : null}

                    {/* Point on curve (x_k, f(x_k)) */}
                    <circle
                      cx={xkSx}
                      cy={ykSy}
                      r={4.5}
                      fill="var(--math-curve)"
                      stroke="var(--math-handle-ring)"
                      strokeWidth={1.6}
                    />
                  </g>
                );
              })}

              {/* Iterate dots along the x-axis */}
              {trace.iterates.map((val, idx) => {
                if (idx === 0) return null;
                const sx = transform.toScreenX(val);
                if (sx < -20 || sx > SVG_WIDTH + 20) return null;
                return (
                  <circle
                    key={`dot-${idx}`}
                    cx={sx}
                    cy={zeroYScreen}
                    r={5.2}
                    fill="var(--math-handle-q)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={1.8}
                  />
                );
              })}

              {/* Pill badges for non-overlapping x_k */}
              {visibleBadgeIndices.map(({ index, sx, row }) => {
                const isZero = index === 0;
                const badgeY = isZero
                  ? zeroYScreen + 16
                  : row === 0
                    ? zeroYScreen + 16
                    : zeroYScreen - 34;
                const pillW = 36;
                const pillX = clamp(sx - pillW / 2, 6, SVG_WIDTH - pillW - 6);
                return (
                  <g key={`badge-${index}`}>
                    <rect
                      x={pillX}
                      y={badgeY}
                      width={pillW}
                      height={20}
                      rx={5}
                      fill="var(--math-callout-bg)"
                      stroke={isZero ? 'var(--math-handle-p)' : 'var(--math-handle-q)'}
                    />
                    <text
                      x={pillX + pillW / 2}
                      y={badgeY + 14}
                      textAnchor="middle"
                      fill={isZero ? 'var(--math-handle-p)' : 'var(--math-handle-q)'}
                      fontSize="11"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                    >
                      {`x${index}`}
                    </text>
                  </g>
                );
              })}

              {/* Draggable x_0 handle on x-axis */}
              <circle
                cx={transform.toScreenX(clampedX0)}
                cy={zeroYScreen}
                r={9.5}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
                style={{ cursor: 'ew-resize' }}
              />

              {/* Status pill in top-left */}
              <rect
                x={14}
                y={14}
                width={318}
                height={28}
                rx={7}
                fill="var(--math-callout-bg)"
                stroke={
                  trace.stoppedReason === 'flat-tangent' || trace.isCyclicTrap
                    ? 'var(--math-tangent)'
                    : 'var(--math-callout-border)'
                }
              />
              <text
                x={26}
                y={32}
                fill={
                  trace.stoppedReason === 'flat-tangent' || trace.isCyclicTrap
                    ? 'var(--math-tangent)'
                    : 'var(--text-primary)'
                }
                fontSize="12"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                {trace.stoppedReason === 'flat-tangent'
                  ? "Warning: |f'(x_k)| < 1e-4 (flat tangent!)"
                  : trace.isCyclicTrap
                    ? 'Trap: iterates locked in oscillation cycle'
                    : `Latest: x${trace.iterates.length - 1} = ${formatNum(
                        trace.iterates[trace.iterates.length - 1],
                        5,
                      )}`}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={meta.fTex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Tangent slides to <MathTex tex="x_{k+1}" />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-handle-p)' }} />
            Initial guess <MathTex tex="x_0" /> (drag on x-axis)
          </span>
        </div>

        <div className="viz-controls-row">
          <div className="control-field" style={{ gridColumn: 'span 2' }}>
            <div className="control-label-row">
              <label htmlFor="nm-x0-slider">
                Starting guess <MathTex tex="x_0" />
              </label>
              <span className="mono-val">{formatNum(clampedX0, 3)}</span>
            </div>
            <input
              id="nm-x0-slider"
              className="range-slider"
              type="range"
              min={meta.xDragMin}
              max={meta.xDragMax}
              step={0.02}
              value={clampedX0}
              onChange={(e) => {
                setX0(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </div>

          <div className="control-field">
            <div className="control-label-row">
              <label htmlFor="nm-steps-slider">Iterations</label>
              <span className="mono-val">{steps} steps</span>
            </div>
            <input
              id="nm-steps-slider"
              className="range-slider"
              type="range"
              min={1}
              max={6}
              step={1}
              value={steps}
              onChange={(e) => {
                setSteps(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Newton’s Method Tangent Cobweb</h2>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Update rule</span>
            <MathTex tex={String.raw`x_{k+1} = x_k - \frac{f(x_k)}{f'(x_k)}`} />
          </div>
          <div className="readout-row">
            <span>Function</span>
            <MathTex tex={meta.fTex} />
          </div>
          {trace.steps.map((step) => (
            <div key={`row-${step.k}`} className="readout-row">
              <MathTex tex={String.raw`x_{${step.k}} = ${formatNum(step.xk, 5)}`} />
              <MathTex
                tex={
                  step.isFlatTangent
                    ? String.raw`|f'(x_{${step.k}})| < 10^{-4}`
                    : String.raw`|f(x_{${step.k}})| = ${formatNum(step.absF, 5)}`
                }
              />
            </div>
          ))}
          {trace.stoppedReason === 'completed' && (
            <div className="readout-row">
              <MathTex
                tex={String.raw`x_{${trace.iterates.length - 1}} = ${formatNum(
                  trace.iterates[trace.iterates.length - 1],
                  5,
                )}`}
              />
              <span className="mono-val">final guess</span>
            </div>
          )}
        </div>

        <div className="insight-callout">
          {trace.stoppedReason === 'flat-tangent' ? (
            <>
              <strong>Flat-Peak Breakdown:</strong> Near a horizontal tangent (
              <MathTex tex="f'(x_k) \approx 0" />), the tangent line runs nearly parallel to the
              x-axis and shoots <MathTex tex="x_{k+1}" /> off toward infinity!
            </>
          ) : trace.isCyclicTrap ? (
            <>
              <strong>Oscillation Trap:</strong> Newton’s method isn’t guaranteed to converge from
              every seed—if a tangent lands at a point whose tangent points right back, iterates
              cycle forever.
            </>
          ) : (
            <>
              <strong>Quadratic Speed:</strong> Each tangent slide roughly doubles the number of
              correct digits once <MathTex tex="x_k" /> is near a simple root!
            </>
          )}
        </div>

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
      </aside>
    </div>
  );
}

export default NewtonsMethodViz;
