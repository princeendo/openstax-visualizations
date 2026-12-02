import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  TYPE1_BASE_VIEWPORT,
  TYPE2_VIEWPORT,
  computeImproperSummary,
  evaluatePowerLaw,
  samplePowerLawCurve,
  type ImproperMode,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  mode: ImproperMode;
  p: number;
  bound: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'tail-converge-vs-blowup',
    title: '1. p = 2 tail converges to 1 while p = 0.5 blows up',
    description:
      'At p = 2, x⁻² drops steeply below the dashed 1/x reference—area from 1 to T approaches 1.0000. Slide p down to 0.5 and watch the tail sit above 1/x and diverge!',
    mode: 'type1',
    p: 2.0,
    bound: 10,
  },
  {
    id: 'knife-edge-p1',
    title: '2. Knife-edge p = 1 diverges logarithmically in BOTH modes',
    description:
      'At p = 1, ∫₁ᵀ x⁻¹ dx = ln(T) and ∫_ε¹ x⁻¹ dx = ln(1/ε). Even though 1/x looks tiny at T = 12, ln(T) grows without bound in both Type I and Type II.',
    mode: 'type1',
    p: 1.0,
    bound: 12,
  },
  {
    id: 'type2-flip-sides',
    title: '3. Flip sides: p = 0.5 converges near 0!',
    description:
      'Switch to Type II (0, 1]. Here p = 0.5 sits BELOW 1/x near x = 0, so the vertical blow-up stays integrable with total area 1/(1 − 0.5) = 2.0000!',
    mode: 'type2',
    p: 0.5,
    bound: 0.05,
  },
];

function buildAreaPoints(
  p: number,
  xStart: number,
  xEnd: number,
  yClamp: number,
  transform: ReturnType<typeof createPlotTransform>,
  steps = 160,
): string {
  const lo = Math.min(xStart, xEnd);
  const hi = Math.max(xStart, xEnd);
  if (hi - lo < 1e-5) return '';

  const yZero = transform.toScreenY(0);
  const sxStart = transform.toScreenX(lo);
  const sxEnd = transform.toScreenX(hi);

  const pts: string[] = [`${sxStart.toFixed(2)},${yZero.toFixed(2)}`];
  for (let i = 0; i <= steps; i += 1) {
    const x = lo + (i / steps) * (hi - lo);
    const rawY = evaluatePowerLaw(p, x) ?? yClamp;
    const y = clamp(rawY, 0, yClamp);
    pts.push(`${transform.toScreenX(x).toFixed(2)},${transform.toScreenY(y).toFixed(2)}`);
  }
  pts.push(`${sxEnd.toFixed(2)},${yZero.toFixed(2)}`);
  return pts.join(' ');
}

export function ImproperIntegralsViz() {
  const [mode, setMode] = useState<ImproperMode>('type1');
  const [p, setP] = useState<number>(2.0);
  const [boundT, setBoundT] = useState<number>(10);
  const [boundEps, setBoundEps] = useState<number>(0.08);
  const [wideTailZoom, setWideTailZoom] = useState<boolean>(false);
  const [draggingBound, setDraggingBound] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('tail-converge-vs-blowup');

  const svgRef = useRef<SVGSVGElement | null>(null);

  const activeViewport = useMemo(() => {
    if (mode === 'type1') {
      return wideTailZoom
        ? { ...TYPE1_BASE_VIEWPORT, xMax: 28.5 }
        : TYPE1_BASE_VIEWPORT;
    }
    return TYPE2_VIEWPORT;
  }, [mode, wideTailZoom]);

  const transform = useMemo(
    () => createPlotTransform(activeViewport, SVG_WIDTH, SVG_HEIGHT),
    [activeViewport],
  );

  const currentBound = mode === 'type1' ? boundT : boundEps;

  const summary = useMemo(
    () => computeImproperSummary(mode, p, currentBound),
    [mode, p, currentBound],
  );

  const mainCurvePath = useMemo(() => {
    const xMin = mode === 'type1' ? 0.4 : 0.008;
    const xMax = activeViewport.xMax;
    const yClamp = mode === 'type1' ? 4.5 : 14;
    const pts = samplePowerLawCurve(p, xMin, xMax, 260, yClamp);
    return buildPolylinePath(pts, transform);
  }, [mode, p, activeViewport.xMax, transform]);

  const referenceCurvePath = useMemo(() => {
    const xMin = mode === 'type1' ? 0.4 : 0.008;
    const xMax = activeViewport.xMax;
    const yClamp = mode === 'type1' ? 4.5 : 14;
    const pts = samplePowerLawCurve(1.0, xMin, xMax, 220, yClamp);
    return buildPolylinePath(pts, transform);
  }, [mode, activeViewport.xMax, transform]);

  const shadedAreaPoints = useMemo(() => {
    const yClamp = mode === 'type1' ? 4.5 : 12;
    if (mode === 'type1') {
      return buildAreaPoints(p, 1, boundT, yClamp, transform, 160);
    }
    return buildAreaPoints(p, boundEps, 1, yClamp, transform, 160);
  }, [mode, p, boundT, boundEps, transform]);

  const remainderAreaPoints = useMemo(() => {
    const yClamp = mode === 'type1' ? 4.5 : 12;
    if (mode === 'type1') {
      return buildAreaPoints(p, boundT, activeViewport.xMax, yClamp, transform, 100);
    }
    return buildAreaPoints(p, 0.005, boundEps, yClamp, transform, 80);
  }, [mode, p, boundT, boundEps, activeViewport.xMax, transform]);

  const toWorldX = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return 0;
    const rect = svg.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH);
    return transform.toWorldX(sx);
  };

  const handleBoundDown = (event: React.PointerEvent<SVGGElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraggingBound(true);
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingBound) return;
    const wx = toWorldX(event.clientX);
    setActivePromptId('');
    if (mode === 'type1') {
      setBoundT(clamp(wx, 2, 16));
    } else {
      setBoundEps(clamp(wx, 0.02, 0.8));
    }
  };

  const handleSvgPointerUp = () => {
    setDraggingBound(false);
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setMode(prompt.mode);
    setP(prompt.p);
    if (prompt.mode === 'type1') {
      setBoundT(clamp(prompt.bound, 2, 16));
    } else {
      setBoundEps(clamp(prompt.bound, 0.02, 0.8));
    }
    setActivePromptId(prompt.id);
  };

  const yZeroScreen = transform.toScreenY(0);
  const oneSx = transform.toScreenX(1);
  const boundSx = transform.toScreenX(currentBound);
  const boundVal = evaluatePowerLaw(p, currentBound) ?? activeViewport.yMax;
  const boundTopSy = transform.toScreenY(clamp(boundVal, 0, activeViewport.yMax));

  const areaColor = summary.converges ? 'var(--math-area)' : 'var(--math-tangent)';
  const showRefCurve = Math.abs(p - 1) >= 0.015;

  const intuitionText = useMemo(() => {
    if (summary.isKnifeEdge) {
      return `Right on the p = 1 knife-edge! Both ∫₁^∞ x⁻¹ dx = lim ln(T) and ∫₀¹ x⁻¹ dx = lim ln(1/ε) grow logarithmically to +∞.`;
    }
    if (mode === 'type1') {
      return summary.converges
        ? `Because p = ${formatNum(p, 2)} > 1, x⁻ᵖ drops below 1/x for x > 1—the remaining tail beyond T = ${formatNum(boundT, 2)} contributes only ${formatNum(summary.remainingTail ?? 0, 4)} toward the finite limit ${formatNum(summary.limitValue ?? 0, 4)}.`
        : `Because p = ${formatNum(p, 2)} < 1, x⁻ᵖ stays above 1/x on [1, ∞). Dragging T rightward keeps adding unbounded area (+∞).`;
    }
    return summary.converges
      ? `Flipped sides! Near x = 0, p = ${formatNum(p, 2)} < 1 sits BELOW 1/x, so the vertical spike is thin enough to converge to ${formatNum(summary.limitValue ?? 0, 4)}.`
      : `Because p = ${formatNum(p, 2)} > 1, x⁻ᵖ blows up faster than 1/x as x → 0⁺—shrinking ε sends the shaded area to +∞.`;
  }, [summary, mode, p, boundT]);

  const statusText = summary.converges
    ? `CONVERGES -> ${formatNum(summary.limitValue ?? 0, 3)}`
    : summary.isKnifeEdge
      ? 'p = 1 KNIFE-EDGE (DIVERGES)'
      : 'DIVERGES (+inf)';

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose improper integral type">
            <button
              type="button"
              className={`btn btn-sm ${mode === 'type1' ? 'is-selected' : ''}`}
              onClick={() => {
                setMode('type1');
                setActivePromptId('');
              }}
            >
              Type I: Infinite Tail [1, ∞)
            </button>
            <button
              type="button"
              className={`btn btn-sm ${mode === 'type2' ? 'is-selected' : ''}`}
              onClick={() => {
                setMode('type2');
                setActivePromptId('');
              }}
            >
              Type II: Vertical Blow-up (0, 1]
            </button>
          </div>

          <div className="preset-pills">
            {mode === 'type1' && (
              <button
                type="button"
                className={`btn btn-sm ${wideTailZoom ? 'is-selected' : ''}`}
                onClick={() => setWideTailZoom((prev) => !prev)}
              >
                {wideTailZoom ? 'Zoom: x ≤ 28' : 'Zoom Out Tail'}
              </button>
            )}
            <button
              type="button"
              className={`btn btn-sm ${summary.isKnifeEdge ? 'is-selected' : 'btn-primary'}`}
              onClick={() => {
                setP(1.0);
                setActivePromptId('');
              }}
            >
              Snap p = 1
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
            aria-label="Interactive improper integrals p = 1 knife-edge canvas"
          >
            <defs>
              <clipPath id="ii-plot-clip">
                <rect x={0} y={0} width={SVG_WIDTH} height={SVG_HEIGHT} />
              </clipPath>
            </defs>

            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            <g clipPath="url(#ii-plot-clip)">
              {/* Unbounded remainder tail / blow-up sliver preview */}
              <polygon
                points={remainderAreaPoints}
                fill={areaColor}
                fillOpacity={0.09}
              />

              {/* Active integrated area */}
              <polygon
                points={shadedAreaPoints}
                fill={areaColor}
                fillOpacity={0.28}
              />

              {/* Type II vertical asymptote at x = 0 */}
              {mode === 'type2' && (
                <line
                  x1={transform.toScreenX(0)}
                  y1={0}
                  x2={transform.toScreenX(0)}
                  y2={SVG_HEIGHT}
                  stroke="var(--math-tangent)"
                  strokeWidth={1.6}
                  strokeDasharray="6 5"
                  opacity={0.75}
                />
              )}

              {/* Reference p = 1 curve y = 1/x */}
              {showRefCurve && (
                <path
                  d={referenceCurvePath}
                  fill="none"
                  stroke="var(--math-secant)"
                  strokeWidth={1.8}
                  strokeDasharray="6 5"
                  opacity={0.72}
                />
              )}

              {/* Primary curve y = x^{-p} */}
              <path
                d={mainCurvePath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth={3.1}
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ filter: 'var(--math-glow)' }}
              />

              {/* Fixed x = 1 boundary guide */}
              <line
                x1={oneSx}
                y1={yZeroScreen}
                x2={oneSx}
                y2={transform.toScreenY(1)}
                stroke="var(--math-axis)"
                strokeWidth={1.6}
                strokeDasharray="4 3"
              />

              {/* Draggable bound guide */}
              <line
                x1={boundSx}
                y1={yZeroScreen}
                x2={boundSx}
                y2={boundTopSy}
                stroke="var(--math-handle-q)"
                strokeWidth={1.9}
                strokeDasharray="4 3"
              />
            </g>

            {/* Fixed x = 1 anchor marker */}
            <g>
              <circle
                cx={oneSx}
                cy={yZeroScreen}
                r={5}
                fill="var(--math-axis)"
                stroke="var(--math-handle-ring)"
                strokeWidth={1.8}
              />
              <rect
                x={oneSx - 22}
                y={yZeroScreen + 12}
                width={44}
                height={20}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={oneSx}
                y={yZeroScreen + 26}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="700"
                fill="var(--text-secondary)"
                fontFamily="var(--font-mono)"
              >
                x=1
              </text>
            </g>

            {/* Top-right convergence badge */}
            <g>
              <rect
                x={SVG_WIDTH - 238}
                y={12}
                width={224}
                height={28}
                rx={7}
                fill="var(--math-callout-bg)"
                stroke={areaColor}
                strokeWidth={1.3}
              />
              <text
                x={SVG_WIDTH - 126}
                y={30}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="700"
                fill={areaColor}
                fontFamily="var(--font-mono)"
              >
                {statusText}
              </text>
            </g>

            {/* Draggable bound handle (T or eps) */}
            <g
              onPointerDown={handleBoundDown}
              style={{ cursor: draggingBound ? 'grabbing' : 'ew-resize' }}
              role="slider"
              aria-label={
                mode === 'type1'
                  ? 'Drag upper bound T along the x-axis'
                  : 'Drag lower bound ε along the x-axis'
              }
              aria-valuenow={Number(currentBound.toFixed(2))}
            >
              <circle cx={boundSx} cy={yZeroScreen} r={22} fill="transparent" />
              <circle
                cx={boundSx}
                cy={yZeroScreen}
                r={8.5}
                fill="var(--math-handle-q)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
              />
              <rect
                x={clamp(boundSx - 44, 8, SVG_WIDTH - 96)}
                y={yZeroScreen - 36}
                width={88}
                height={22}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={clamp(boundSx, 52, SVG_WIDTH - 52)}
                y={yZeroScreen - 21}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="var(--math-secant)"
                fontFamily="var(--font-mono)"
              >
                {mode === 'type1'
                  ? `T = ${formatNum(boundT, 2)}`
                  : `eps = ${formatNum(boundEps, 2)}`}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={String.raw`y = x^{-${formatNum(p, 2)}}`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            Knife-edge <MathTex tex={String.raw`y = x^{-1}`} />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{ height: 10, background: 'var(--math-area)', opacity: 0.45 }}
            />
            Convergent area
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{ height: 10, background: 'var(--math-tangent)', opacity: 0.45 }}
            />
            Divergent area
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Exponent p</span>
              <span className="mono-val">p = {formatNum(p, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0.4}
              max={2.8}
              step={0.02}
              value={p}
              onChange={(e) => {
                setP(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          {mode === 'type1' ? (
            <label className="control-field">
              <div className="control-label-row">
                <span>Upper bound T</span>
                <span className="mono-val">T = {formatNum(boundT, 2)}</span>
              </div>
              <input
                className="range-slider"
                type="range"
                min={2}
                max={16}
                step={0.1}
                value={boundT}
                onChange={(e) => {
                  setBoundT(Number(e.target.value));
                  setActivePromptId('');
                }}
              />
            </label>
          ) : (
            <label className="control-field">
              <div className="control-label-row">
                <span>Lower bound ε</span>
                <span className="mono-val">ε = {formatNum(boundEps, 2)}</span>
              </div>
              <input
                className="range-slider"
                type="range"
                min={0.02}
                max={0.8}
                step={0.01}
                value={boundEps}
                onChange={(e) => {
                  setBoundEps(Number(e.target.value));
                  setActivePromptId('');
                }}
              />
            </label>
          )}

          <div className="control-field">
            <div className="control-label-row">
              <span>Quick p presets</span>
              <span className="mono-val">p ≷ 1</span>
            </div>
            <div className="zoom-presets">
              {[0.5, 1.0, 2.0].map((val) => (
                <button
                  key={val}
                  type="button"
                  className={`btn btn-sm ${Math.abs(p - val) < 0.015 ? 'is-selected' : ''}`}
                  onClick={() => {
                    setP(val);
                    setActivePromptId('');
                  }}
                >
                  {val === 1 ? '1' : val}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Improper Integrals: The p = 1 Knife-Edge</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Partial integral</span>
            <MathTex
              tex={
                mode === 'type1'
                  ? String.raw`\int_{1}^{${formatNum(boundT, 2)}} x^{-${formatNum(p, 2)}}\,dx = ${formatNum(summary.partialIntegral, 4)}`
                  : String.raw`\int_{${formatNum(boundEps, 2)}}^{1} x^{-${formatNum(p, 2)}}\,dx = ${formatNum(summary.partialIntegral, 4)}`
              }
            />
          </div>
          <div className="readout-row">
            <span>Improper limit</span>
            <MathTex
              tex={
                summary.converges && summary.limitValue !== null
                  ? mode === 'type1'
                    ? String.raw`\int_1^\infty x^{-p}\,dx = \frac{1}{p - 1} = ${formatNum(summary.limitValue, 4)}`
                    : String.raw`\int_0^1 x^{-p}\,dx = \frac{1}{1 - p} = ${formatNum(summary.limitValue, 4)}`
                  : String.raw`\text{Diverges to } +\infty`
              }
            />
          </div>
          <div className="readout-row">
            <span>Convergence rule</span>
            <MathTex
              tex={
                mode === 'type1'
                  ? String.raw`\text{Type I converges iff } p > 1`
                  : String.raw`\text{Type II converges iff } p < 1`
              }
            />
          </div>
          {summary.converges && summary.remainingTail !== null && (
            <div className="readout-row">
              <span>{mode === 'type1' ? 'Tail beyond T' : 'Sliver inside (0, ε)'}</span>
              <MathTex tex={String.raw`\Delta = ${formatNum(summary.remainingTail, 4)}`} />
            </div>
          )}
        </div>

        <div className="insight-callout">{intuitionText}</div>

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

export default ImproperIntegralsViz;
