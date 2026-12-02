import { useEffect, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  TAYLOR_A_MAX,
  TAYLOR_A_MIN,
  TAYLOR_MAX_DEGREE,
  TAYLOR_PRESETS,
  TAYLOR_VIEWPORT,
  TAYLOR_X_MAX,
  TAYLOR_X_MIN,
  buildTaylorPolynomialTex,
  clampTaylorInputs,
  evaluateTaylorComparison,
  getTaylorPreset,
  sampleTargetCurve,
  sampleTaylorCurve,
  type TaylorPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: TaylorPresetId;
  a: number;
  degree: number;
  x: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'sine-odd-jumps',
    title: '1. Odd-only jumps on sin(x)',
    description:
      'At a = 0, step n from 0 to 5: even terms contribute zero because sin(x) is odd, so T₂ = T₁ and T₄ = T₃ while odd steps snap dramatically onto the wave.',
    preset: 'sine',
    a: 0,
    degree: 5,
    x: 2.2,
  },
  {
    id: 'shift-center',
    title: '2. Shift the sweet spot by dragging center a',
    description:
      'Move center a to 1.6 on e^(0.7x). Even a cubic T₃(x) hugs the exponential tightly near x = 2.4 once the expansion is centered nearby.',
    preset: 'exp',
    a: 1.6,
    degree: 3,
    x: 2.4,
  },
  {
    id: 'runge-wall',
    title: '3. Why 1/(1+x²) breaks outside |x| = 1',
    description:
      'Centered at a = 0, 1/(1 + x²) looks smooth everywhere on R, yet hidden poles at ±i limit convergence strictly to |x| < 1—higher degrees explode outside.',
    preset: 'runge',
    a: 0,
    degree: 10,
    x: 1.45,
  },
];

export function TaylorPolynomialsViz() {
  const [preset, setPreset] = useState<TaylorPresetId>('sine');
  const [a, setA] = useState<number>(0);
  const [degree, setDegree] = useState<number>(3);
  const [x, setX] = useState<number>(2.2);
  const [isAnimating, setIsAnimating] = useState<boolean>(false);
  const [dragging, setDragging] = useState<'a' | 'x' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const presetMeta = getTaylorPreset(preset);

  const transform = useMemo(
    () => createPlotTransform(TAYLOR_VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const ev = useMemo(
    () => evaluateTaylorComparison(preset, a, degree, x),
    [preset, a, degree, x],
  );

  const targetPath = useMemo(() => {
    const pts = sampleTargetCurve(preset, TAYLOR_VIEWPORT, 260);
    return buildPolylinePath(pts, transform);
  }, [preset, transform]);

  const taylorPath = useMemo(() => {
    const pts = sampleTaylorCurve(ev.coeffs, ev.a, ev.degree, TAYLOR_VIEWPORT, 280);
    return buildPolylinePath(pts, transform);
  }, [ev.coeffs, ev.a, ev.degree, transform]);

  const polyTex = useMemo(
    () => buildTaylorPolynomialTex(ev.coeffs, ev.a, ev.degree),
    [ev.coeffs, ev.a, ev.degree],
  );

  useEffect(() => {
    if (!isAnimating) return;
    const timer = window.setInterval(() => {
      setDegree((prev) => {
        if (prev >= TAYLOR_MAX_DEGREE) {
          setIsAnimating(false);
          return TAYLOR_MAX_DEGREE;
        }
        return prev + 1;
      });
    }, 550);
    return () => window.clearInterval(timer);
  }, [isAnimating]);

  const toggleAnimate = () => {
    setActivePromptId('');
    if (isAnimating) {
      setIsAnimating(false);
      return;
    }
    if (degree >= TAYLOR_MAX_DEGREE) {
      setDegree(0);
    }
    setIsAnimating(true);
  };

  const selectPreset = (nextPreset: TaylorPresetId) => {
    const meta = getTaylorPreset(nextPreset);
    setIsAnimating(false);
    setPreset(nextPreset);
    setA(meta.defaultA);
    setDegree(meta.defaultDegree);
    setX(meta.defaultX);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setIsAnimating(false);
    setPreset(prompt.preset);
    setA(prompt.a);
    setDegree(prompt.degree);
    setX(prompt.x);
    setActivePromptId(prompt.id);
  };

  const clientToWorldX = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return ev.a;
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    return transform.toWorldX(sx);
  };

  const handlePointerDown =
    (which: 'a' | 'x') => (event: React.PointerEvent<SVGGElement>) => {
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      setIsAnimating(false);
      setDragging(which);
      setActivePromptId('');
    };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const wx = clientToWorldX(event.clientX);
    if (dragging === 'a') {
      setA(clampTaylorInputs(wx, degree, x).a);
    } else {
      setX(clampTaylorInputs(a, degree, wx).x);
    }
  };

  const handleSvgPointerUp = () => setDragging(null);

  const aSx = transform.toScreenX(ev.a);
  const aSy = transform.toScreenY(ev.fa);
  const xSx = transform.toScreenX(ev.x);
  const fxSy = transform.toScreenY(ev.fx);
  const tnxClampedY = clamp(ev.tnx, TAYLOR_VIEWPORT.yMin - 2, TAYLOR_VIEWPORT.yMax + 2);
  const tnxSy = transform.toScreenY(tnxClampedY);
  const tnxInPlot =
    ev.tnx >= TAYLOR_VIEWPORT.yMin - 0.1 && ev.tnx <= TAYLOR_VIEWPORT.yMax + 0.1;

  // Convergence band geometry for 1 / (1 + x^2)
  const leftConv = ev.a - ev.convergenceRadius;
  const rightConv = ev.a + ev.convergenceRadius;
  const convBandLeftSx = clamp(transform.toScreenX(leftConv), 0, SVG_WIDTH);
  const convBandRightSx = clamp(transform.toScreenX(rightConv), 0, SVG_WIDTH);

  const insightMessage = useMemo(() => {
    if (preset === 'runge' && !ev.insideConvergence) {
      return `Outside the radius of convergence R = ${formatNum(ev.convergenceRadius, 2)} (|x − a| = ${formatNum(Math.abs(ev.x - ev.a), 2)} ≥ R). Adding terms makes Tₙ(x) oscillate wildly because 1/(1+x²) has complex poles at x = ±i!`;
    }
    if ((preset === 'sine' || preset === 'cosine') && ev.isZeroTerm && ev.degree > 0) {
      return `Zero term at n = ${ev.degree}! Because f^(${ev.degree})(${formatNum(ev.a, 2)}) = 0 by symmetry, T_${ev.degree}(x) is identical to T_${ev.degree - 1}(x). Step to n = ${ev.degree + 1} for the next jump.`;
    }
    if (ev.error < 0.005) {
      return `Degree ${ev.degree} matches f(x) to within ${formatNum(ev.error, 5)} at x = ${formatNum(ev.x, 2)}—matching the first ${ev.degree} derivatives at a locks the curve tightly nearby.`;
    }
    return `At x = ${formatNum(ev.x, 2)}, the vertical gap |f(x) − T_${ev.degree}(x)| is ${formatNum(ev.error, 4)}. Increase degree n or drag center a closer to x to shrink the remainder.`;
  }, [preset, ev]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Function presets">
            {TAYLOR_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`btn btn-sm ${preset === p.id ? 'is-selected' : ''}`}
                aria-label={`Select function ${p.label}`}
                onClick={() => selectPreset(p.id)}
              >
                <MathTex tex={p.formulaTex.replace('f(x) = ', '')} />
              </button>
            ))}
          </div>

          <button
            type="button"
            className={`btn btn-sm ${isAnimating ? 'btn-primary' : ''}`}
            onClick={toggleAnimate}
          >
            {isAnimating ? 'Pause Degree' : 'Animate Degree'}
          </button>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            role="img"
            aria-label={`Taylor polynomial approximation of degree ${ev.degree} for ${presetMeta.label} centered at a = ${formatNum(ev.a, 2)}`}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
          >
            <defs>
              <clipPath id="taylor-plot-clip">
                <rect x={0} y={0} width={SVG_WIDTH} height={SVG_HEIGHT} />
              </clipPath>
            </defs>

            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            <g clipPath="url(#taylor-plot-clip)">
              {/* Convergence region highlight for Runge 1/(1+x^2) */}
              {preset === 'runge' && Number.isFinite(ev.convergenceRadius) && (
                <g>
                  <rect
                    x={convBandLeftSx}
                    y={0}
                    width={Math.max(0, convBandRightSx - convBandLeftSx)}
                    height={SVG_HEIGHT}
                    fill="var(--math-area)"
                    opacity={0.07}
                  />
                  {leftConv > TAYLOR_VIEWPORT.xMin && leftConv < TAYLOR_VIEWPORT.xMax && (
                    <line
                      x1={transform.toScreenX(leftConv)}
                      y1={0}
                      x2={transform.toScreenX(leftConv)}
                      y2={SVG_HEIGHT}
                      stroke="var(--math-area)"
                      strokeWidth={1.5}
                      strokeDasharray="6 4"
                    />
                  )}
                  {rightConv > TAYLOR_VIEWPORT.xMin && rightConv < TAYLOR_VIEWPORT.xMax && (
                    <line
                      x1={transform.toScreenX(rightConv)}
                      y1={0}
                      x2={transform.toScreenX(rightConv)}
                      y2={SVG_HEIGHT}
                      stroke="var(--math-area)"
                      strokeWidth={1.5}
                      strokeDasharray="6 4"
                    />
                  )}
                </g>
              )}

              {/* True function curve f(x) */}
              <path
                d={targetPath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth="var(--math-curve-width)"
                strokeLinecap="round"
                style={{ filter: 'var(--math-glow)' }}
              />

              {/* Taylor polynomial T_n(x; a) */}
              <path
                d={taylorPath}
                fill="none"
                stroke="var(--math-tangent)"
                strokeWidth={2.5}
                strokeDasharray="8 4"
                strokeLinecap="round"
              />

              {/* Vertical approximation error segment at test x */}
              {Math.abs(x - a) > 0.01 && (
                <line
                  x1={xSx}
                  y1={fxSy}
                  x2={xSx}
                  y2={tnxSy}
                  stroke="var(--math-secant)"
                  strokeWidth={2.4}
                />
              )}

              {/* Point (x, T_n(x)) */}
              {tnxInPlot && (
                <circle
                  cx={xSx}
                  cy={tnxSy}
                  r={5.5}
                  fill="var(--math-tangent)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
              )}
            </g>

            {/* Convergence radius badge for Runge */}
            {preset === 'runge' && (
              <g transform="translate(14, 14)">
                <rect
                  width={236}
                  height={28}
                  rx={6}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-area)"
                  strokeWidth={1.1}
                />
                <text
                  x={118}
                  y={18}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--text-primary)"
                >
                  Converges on |x - a| &lt; {formatNum(ev.convergenceRadius, 2)}
                </text>
              </g>
            )}

            {/* Top-right SVG HUD */}
            <g transform={`translate(${SVG_WIDTH - 256}, 14)`}>
              <rect
                width={242}
                height={54}
                rx={8}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1.2}
              />
              <text
                x={12}
                y={22}
                fontSize="11.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-secant)"
              >
                |f(x) - T_{ev.degree}(x)| = {ev.error < 100 ? formatNum(ev.error, 4) : '> 100'}
              </text>
              <text
                x={12}
                y={41}
                fontSize="11"
                fontFamily="var(--font-mono)"
                fill="var(--text-secondary)"
              >
                a = {formatNum(ev.a, 2)}  |  x = {formatNum(ev.x, 2)}
              </text>
            </g>

            {/* Draggable test point handle x on curve */}
            <g onPointerDown={handlePointerDown('x')} style={{ cursor: 'ew-resize' }}>
              <circle cx={xSx} cy={fxSy} r={22} fill="transparent" />
              <circle
                cx={xSx}
                cy={fxSy}
                r={8.5}
                fill="var(--math-handle-q)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
              />
              {(() => {
                const placeRight = ev.x >= ev.a;
                const badgeX = clamp(xSx + (placeRight ? 16 : -120), 12, SVG_WIDTH - 116);
                const badgeY = clamp(fxSy + (fxSy > SVG_HEIGHT * 0.5 ? -34 : 14), 12, SVG_HEIGHT - 34);
                return (
                  <g transform={`translate(${badgeX}, ${badgeY})`}>
                    <rect
                      width={104}
                      height={22}
                      rx={5}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-handle-q)"
                      strokeWidth={1.1}
                    />
                    <text
                      x={52}
                      y={15}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                      fill="var(--text-primary)"
                    >
                      x = {formatNum(ev.x, 2)}
                    </text>
                  </g>
                );
              })()}
            </g>

            {/* Draggable expansion center handle a on curve */}
            <g onPointerDown={handlePointerDown('a')} style={{ cursor: 'grab' }}>
              <circle cx={aSx} cy={aSy} r={24} fill="transparent" />
              <circle
                cx={aSx}
                cy={aSy}
                r={9.5}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.8}
              />
              {(() => {
                const placeLeft = ev.x >= ev.a;
                const badgeX = clamp(aSx + (placeLeft ? -118 : 16), 12, SVG_WIDTH - 116);
                const badgeY = clamp(aSy - 34, 12, SVG_HEIGHT - 34);
                return (
                  <g transform={`translate(${badgeX}, ${badgeY})`}>
                    <rect
                      width={104}
                      height={22}
                      rx={5}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-handle-p)"
                      strokeWidth={1.1}
                    />
                    <text
                      x={52}
                      y={15}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                      fill="var(--text-primary)"
                    >
                      a = {formatNum(ev.a, 2)}
                    </text>
                  </g>
                );
              })()}
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={presetMeta.formulaTex} />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                background:
                  'repeating-linear-gradient(90deg, var(--math-tangent) 0 6px, transparent 6px 9px)',
              }}
            />
            Taylor <MathTex tex={String.raw`T_{${ev.degree}}(x)`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            Error <MathTex tex={String.raw`|f(x) - T_n(x)|`} />
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Degree n</span>
              <span className="mono-val">{ev.degree}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={TAYLOR_MAX_DEGREE}
              step={1}
              value={ev.degree}
              onChange={(e) => {
                setIsAnimating(false);
                setDegree(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Expansion center a</span>
              <span className="mono-val">{formatNum(ev.a, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={TAYLOR_A_MIN}
              max={TAYLOR_A_MAX}
              step={0.05}
              value={ev.a}
              onChange={(e) => {
                setIsAnimating(false);
                setA(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Test point x</span>
              <span className="mono-val">{formatNum(ev.x, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={TAYLOR_X_MIN}
              max={TAYLOR_X_MAX}
              step={0.05}
              value={ev.x}
              onChange={(e) => {
                setIsAnimating(false);
                setX(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Matching Derivatives Builds Local Clones</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row" style={{ flexWrap: 'wrap' }}>
            <span>Polynomial</span>
            <MathTex tex={polyTex} />
          </div>
          <div className="readout-row">
            <span>Exact value</span>
            <MathTex tex={String.raw`f(${formatNum(ev.x, 2)}) = ${formatNum(ev.fx, 5)}`} />
          </div>
          <div className="readout-row">
            <span>Taylor value</span>
            <MathTex
              tex={String.raw`T_{${ev.degree}}(${formatNum(ev.x, 2)}) = ${Math.abs(ev.tnx) < 1000 ? formatNum(ev.tnx, 5) : String.raw`\text{large}`}`}
            />
          </div>
          <div className="readout-row">
            <span>Latest n-th term</span>
            <MathTex
              tex={String.raw`c_{${ev.degree}}(x-a)^{${ev.degree}} = ${formatNum(ev.lastTermValue, 5)}`}
            />
          </div>
          <div className="readout-row">
            <span>Approximation error</span>
            <MathTex
              tex={String.raw`|f(x) - T_{${ev.degree}}(x)| = ${ev.error < 1000 ? formatNum(ev.error, 5) : String.raw`\text{diverging}`}`}
            />
          </div>
        </div>

        <div className="insight-callout">{insightMessage}</div>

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

export default TaylorPolynomialsViz;
