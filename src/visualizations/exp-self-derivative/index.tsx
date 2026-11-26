import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  EXP_BASE_MAX,
  EXP_BASE_MIN,
  EXP_VIEWPORT,
  EXP_X0_MAX,
  EXP_X0_MIN,
  LN_VIEWPORT,
  LN_X0_MAX,
  LN_X0_MIN,
  computeTangentEndpoints,
  evaluateExponential,
  evaluateNaturalLog,
  isBaseEuler,
  sampleExponentialCurves,
  sampleNaturalLogCurves,
  type ExpModeId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  base: number;
  x0: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'below-e',
    title: '1. Below e (b = 2): derivative lags beneath curve',
    description:
      'With b = 2, ln(2) ≈ 0.693 < 1. Every tangent slope on 2ˣ is only 69.3% of its height, so the derivative curve sits below 2ˣ.',
    base: 2,
    x0: 1.0,
  },
  {
    id: 'above-e',
    title: '2. Above e (b = 3.5): derivative shoots above',
    description:
      'With b = 3.5, ln(3.5) ≈ 1.253 > 1. The tangent slope outpaces the curve’s height, pushing (ln b)·bˣ above bˣ.',
    base: 3.5,
    x0: 0.9,
  },
  {
    id: 'at-e',
    title: '3. Snap to b = e: exact self-replication',
    description:
      'At b = e ≈ 2.718, ln(e) = 1. Height and slope lock together everywhere: d/dx[eˣ] = eˣ and both curves merge into one.',
    base: Math.E,
    x0: 1.0,
  },
];

export function ExpSelfDerivativeViz() {
  const [mode, setMode] = useState<ExpModeId>('exp');
  const [base, setBase] = useState<number>(2);
  const [expX0, setExpX0] = useState<number>(1.0);
  const [lnX0, setLnX0] = useState<number>(1.0);
  const [dragging, setDragging] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('below-e');

  const svgRef = useRef<SVGSVGElement | null>(null);

  const viewport = mode === 'exp' ? EXP_VIEWPORT : LN_VIEWPORT;
  const transform = useMemo(
    () => createPlotTransform(viewport, SVG_WIDTH, SVG_HEIGHT),
    [viewport],
  );

  const isEuler = mode === 'exp' && isBaseEuler(base);
  const effectiveX0 = mode === 'exp' ? expX0 : lnX0;

  const evalData = useMemo(
    () =>
      mode === 'exp'
        ? evaluateExponential(base, expX0)
        : evaluateNaturalLog(lnX0),
    [mode, base, expX0, lnX0],
  );

  const sampled = useMemo(
    () =>
      mode === 'exp'
        ? sampleExponentialCurves(base, viewport.xMin, viewport.xMax, 220)
        : sampleNaturalLogCurves(viewport.xMin, viewport.xMax, 240),
    [mode, base, viewport.xMin, viewport.xMax],
  );

  const valuePath = useMemo(
    () => buildPolylinePath(sampled.valuePoints, transform),
    [sampled.valuePoints, transform],
  );
  const derivPath = useMemo(
    () => buildPolylinePath(sampled.derivativePoints, transform),
    [sampled.derivativePoints, transform],
  );

  const tangentSeg = useMemo(
    () =>
      computeTangentEndpoints(
        evalData.x0,
        evalData.y,
        evalData.derivative,
        viewport.xMin,
        viewport.xMax,
      ),
    [evalData, viewport.xMin, viewport.xMax],
  );

  const updateX0FromClient = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH);
    const wx = transform.toWorldX(sx);
    if (mode === 'exp') {
      setExpX0(clamp(wx, EXP_X0_MIN, EXP_X0_MAX));
    } else {
      const snapped = Math.abs(wx - 1) < 0.06 ? 1 : wx;
      setLnX0(clamp(snapped, LN_X0_MIN, LN_X0_MAX));
    }
  };

  const handleHandlePointerDown = (event: React.PointerEvent<SVGGElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  };

  const handleSvgPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
    updateX0FromClient(event.clientX);
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    updateX0FromClient(event.clientX);
  };

  const handleSvgPointerUp = () => {
    setDragging(false);
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setMode('exp');
    setBase(prompt.base);
    setExpX0(prompt.x0);
    setActivePromptId(prompt.id);
  };

  const snapToEuler = () => {
    setMode('exp');
    setBase(Math.E);
    setActivePromptId('at-e');
  };

  const pSx = transform.toScreenX(evalData.x0);
  const pSy = transform.toScreenY(evalData.y);
  const qSy = transform.toScreenY(evalData.derivative);

  const intuitionMessage = useMemo(() => {
    if (mode === 'ln') {
      return `At x₀ = ${formatNum(lnX0, 2)}, the tangent line to ln(x) has slope 1/${formatNum(lnX0, 2)} = ${formatNum(evalData.derivative, 3)}—the exact height of 1/x directly above it.`;
    }
    if (isEuler) {
      return 'Bingo! At b = e, ln(e) = 1 so the derivative curve (ln b)·bˣ snaps right on top of bˣ. At every x₀, height = slope!';
    }
    if (base < Math.E) {
      return `Since ${formatNum(base, 2)} < e, ln(b) = ${formatNum(Math.log(base), 3)} < 1. The tangent slope at P is smaller than P’s height, so the derivative lags below.`;
    }
    return `Since ${formatNum(base, 2)} > e, ln(b) = ${formatNum(Math.log(base), 3)} > 1. The tangent slope at P exceeds P’s height, so the derivative climbs above.`;
  }, [mode, lnX0, evalData.derivative, isEuler, base]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose exponential or log mode">
            <button
              type="button"
              className={`btn btn-sm ${mode === 'exp' ? 'is-selected' : ''}`}
              onClick={() => setMode('exp')}
            >
              Base b Slider (bˣ)
            </button>
            <button
              type="button"
              className={`btn btn-sm ${mode === 'ln' ? 'is-selected' : ''}`}
              onClick={() => {
                setMode('ln');
                setActivePromptId('');
              }}
            >
              Natural Log (ln x vs 1/x)
            </button>
          </div>

          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            {mode === 'exp' && (
              <button
                type="button"
                className={`btn btn-sm ${isEuler ? 'is-selected' : 'btn-primary'}`}
                onClick={snapToEuler}
              >
                Snap to b = e
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                if (mode === 'exp') {
                  setBase(2);
                  setExpX0(1.0);
                  setActivePromptId('below-e');
                } else {
                  setLnX0(1.0);
                }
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
            onPointerDown={handleSvgPointerDown}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            aria-label="Interactive exponential self-derivative and natural log explorer"
          >
            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {/* Reference point (0, 1) in exp mode or (1, 0) in ln mode */}
            {mode === 'exp' ? (
              <g>
                <circle
                  cx={transform.toScreenX(0)}
                  cy={transform.toScreenY(1)}
                  r={4.5}
                  fill="var(--bg-surface)"
                  stroke="var(--math-axis)"
                  strokeWidth={2}
                />
                <text
                  x={transform.toScreenX(0) + 8}
                  y={transform.toScreenY(1) + 14}
                  fontSize="11"
                  fill="var(--math-axis-label)"
                  fontFamily="var(--font-mono)"
                >
                  (0, 1) slope = ln b
                </text>
              </g>
            ) : (
              <g>
                <circle
                  cx={transform.toScreenX(1)}
                  cy={transform.toScreenY(0)}
                  r={4.5}
                  fill="var(--bg-surface)"
                  stroke="var(--math-axis)"
                  strokeWidth={2}
                />
                <text
                  x={transform.toScreenX(1) + 8}
                  y={transform.toScreenY(0) + 16}
                  fontSize="11"
                  fill="var(--math-axis-label)"
                  fontFamily="var(--font-mono)"
                >
                  (1, 0) slope = 1
                </text>
              </g>
            )}

            {/* Vertical height vs derivative comparison connector */}
            <line
              x1={pSx}
              y1={transform.toScreenY(0)}
              x2={pSx}
              y2={Math.min(pSy, qSy)}
              stroke="var(--math-axis-label)"
              strokeWidth={1.3}
              strokeDasharray="4 4"
              opacity={0.7}
            />

            {/* Tangent line to main curve at x0 */}
            <line
              x1={transform.toScreenX(tangentSeg.x1)}
              y1={transform.toScreenY(tangentSeg.y1)}
              x2={transform.toScreenX(tangentSeg.x2)}
              y2={transform.toScreenY(tangentSeg.y2)}
              stroke="var(--math-secant)"
              strokeWidth={2.2}
              strokeDasharray="7 5"
            />

            {/* Main curve: b^x or ln(x) */}
            <path
              d={valuePath}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth="var(--math-curve-width)"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ filter: 'var(--math-glow)' }}
            />

            {/* Derivative curve: (ln b)b^x or 1/x */}
            <path
              d={derivPath}
              fill="none"
              stroke="var(--math-tangent)"
              strokeWidth={2.6}
              strokeDasharray={isEuler ? '10 6' : undefined}
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Derivative value point Q on derivative curve */}
            {Number.isFinite(qSy) && (
              <g>
                <circle
                  cx={pSx}
                  cy={qSy}
                  r={6.5}
                  fill="var(--math-tangent)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
                {!isEuler && (
                  <g>
                    <rect
                      x={clamp(pSx + 12, 8, SVG_WIDTH - 122)}
                      y={clamp(qSy - 10, 8, SVG_HEIGHT - 28)}
                      width={110}
                      height={20}
                      rx={5}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-callout-border)"
                      strokeWidth={1}
                    />
                    <text
                      x={clamp(pSx + 12, 8, SVG_WIDTH - 122) + 55}
                      y={clamp(qSy - 10, 8, SVG_HEIGHT - 28) + 14}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fill="var(--math-tangent)"
                      fontFamily="var(--font-mono)"
                    >
                      slope = {formatNum(evalData.derivative, 2)}
                    </text>
                  </g>
                )}
              </g>
            )}

            {/* Draggable anchor point P on main curve */}
            <g
              onPointerDown={handleHandlePointerDown}
              style={{ cursor: dragging ? 'grabbing' : 'grab' }}
              role="slider"
              aria-label="Drag point P along the curve"
              aria-valuenow={Number(effectiveX0.toFixed(2))}
            >
              <circle cx={pSx} cy={pSy} r={22} fill="transparent" />
              <circle
                cx={pSx}
                cy={pSy}
                r={9}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.8}
              />
              <rect
                x={clamp(pSx - 116, 8, SVG_WIDTH - 120)}
                y={clamp(pSy - 26, 8, SVG_HEIGHT - 28)}
                width={106}
                height={20}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={clamp(pSx - 116, 8, SVG_WIDTH - 120) + 53}
                y={clamp(pSy - 26, 8, SVG_HEIGHT - 28) + 14}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="var(--math-curve)"
                fontFamily="var(--font-mono)"
              >
                y = {formatNum(evalData.y, 2)}
              </text>
            </g>

            {/* Euler match callout */}
            {isEuler && (
              <g transform={`translate(${SVG_WIDTH - 246}, 16)`}>
                <rect
                  width={230}
                  height={48}
                  rx={8}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-area)"
                  strokeWidth={1.6}
                />
                <text
                  x={12}
                  y={20}
                  fontSize="12"
                  fontWeight="700"
                  fill="var(--math-area)"
                >
                  b = e ≈ 2.7183 (ln e = 1)
                </text>
                <text
                  x={12}
                  y={37}
                  fontSize="11"
                  fill="var(--text-secondary)"
                  fontFamily="var(--font-mono)"
                >
                  height = slope everywhere!
                </text>
              </g>
            )}
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={mode === 'exp' ? String.raw`y = b^x` : String.raw`y = \ln x`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            <MathTex
              tex={
                mode === 'exp'
                  ? String.raw`\frac{d}{dx}[b^x] = (\ln b)\,b^x`
                  : String.raw`\frac{d}{dx}[\ln x] = \frac{1}{x}`
              }
            />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                background:
                  'repeating-linear-gradient(90deg, var(--math-secant) 0 5px, transparent 5px 8px)',
              }}
            />
            Tangent at <MathTex tex={String.raw`x_0`} />
          </span>
        </div>

        <div
          className="viz-controls-row"
          style={{ gridTemplateColumns: mode === 'exp' ? 'repeat(2, minmax(0, 1fr))' : '1fr' }}
        >
          {mode === 'exp' && (
            <label className="control-field">
              <div className="control-label-row">
                <span>Base b</span>
                <span className="mono-val">
                  b = {isEuler ? 'e ≈ 2.718' : formatNum(base, 3)}
                </span>
              </div>
              <input
                className="range-slider"
                type="range"
                min={EXP_BASE_MIN}
                max={EXP_BASE_MAX}
                step={0.01}
                value={base}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setBase(Math.abs(val - Math.E) < 0.018 ? Math.E : val);
                  setActivePromptId('');
                }}
              />
            </label>
          )}

          <label className="control-field">
            <div className="control-label-row">
              <span>Sample point x₀</span>
              <span className="mono-val">x₀ = {formatNum(effectiveX0, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={mode === 'exp' ? EXP_X0_MIN : LN_X0_MIN}
              max={mode === 'exp' ? EXP_X0_MAX : LN_X0_MAX}
              step={0.02}
              value={effectiveX0}
              onChange={(e) => {
                const val = Number(e.target.value);
                if (mode === 'exp') {
                  setExpX0(val);
                } else {
                  setLnX0(val);
                }
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">
            {mode === 'exp' ? 'Why eˣ Is Its Own Derivative' : 'Why d/dx[ln x] = 1/x'}
          </h2>
        </div>

        <div className="math-readout-box">
          {mode === 'exp' ? (
            <>
              <div className="readout-row">
                <span>Curve height</span>
                <MathTex
                  tex={String.raw`b^{x_0} = ${formatNum(base, 2)}^{${formatNum(expX0, 2)}} = ${formatNum(evalData.y, 3)}`}
                />
              </div>
              <div className="readout-row">
                <span>Tangent slope</span>
                <MathTex
                  tex={String.raw`(\ln b)b^{x_0} = ${formatNum(evalData.derivative, 3)}`}
                />
              </div>
              <div className="readout-row">
                <span>Slope / height ratio</span>
                <MathTex
                  tex={String.raw`\frac{\text{slope}}{\text{height}} = \ln(${formatNum(base, 3)}) = ${formatNum(evalData.ratio, 3)}`}
                />
              </div>
            </>
          ) : (
            <>
              <div className="readout-row">
                <span>Function value</span>
                <MathTex
                  tex={String.raw`\ln(${formatNum(lnX0, 2)}) = ${formatNum(evalData.y, 3)}`}
                />
              </div>
              <div className="readout-row">
                <span>Tangent slope</span>
                <MathTex
                  tex={String.raw`\frac{1}{x_0} = \frac{1}{${formatNum(lnX0, 2)}} = ${formatNum(evalData.derivative, 3)}`}
                />
              </div>
            </>
          )}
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
                className={`prompt-card ${mode === 'exp' && activePromptId === prompt.id ? 'is-active' : ''}`}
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

export default ExpSelfDerivativeViz;
