import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  BASE_MAX,
  BASE_MIN,
  EXP_LOG_VIEWPORT,
  evaluateExp,
  evaluateLog,
  isNaturalBase,
  sampleExpPoints,
  sampleLogPoints,
  sanitizeBase,
  tangentSlopeAtZero,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  base: number;
  x0: number;
  showTangent: boolean;
  showAsymptotes: boolean;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'growth-decay',
    title: '1. Growth vs. decay (b > 1 vs 0 < b < 1)',
    description:
      'For b = 0.45 < 1, multiplying by b repeatedly shrinks bˣ—so both bˣ and log_b(x) decrease and actually cross on y = x.',
    base: 0.45,
    x0: -0.9,
    showTangent: true,
    showAsymptotes: true,
  },
  {
    id: 'natural-base-e',
    title: '2. Snap to b = e for unit slope at (0, 1)',
    description:
      'As you pivot base b, the tangent to bˣ at (0, 1) tilts with slope ln(b). At b = e ≈ 2.718, that slope equals exactly 1—parallel to y = x!',
    base: Math.E,
    x0: 0.85,
    showTangent: true,
    showAsymptotes: true,
  },
  {
    id: 'log-domain',
    title: '3. Why log_b(x) only accepts x > 0',
    description:
      'Slide P left toward x₀ = −2.2: bˣ approaches its asymptote y = 0 without ever hitting 0 or turning negative. Mirrored across y = x, Q hugs x = 0 from the right.',
    base: 2.0,
    x0: -2.2,
    showTangent: false,
    showAsymptotes: true,
  },
];

export function ExpLogDualityViz() {
  const [base, setBase] = useState<number>(2.0);
  const [x0, setX0] = useState<number>(1.0);
  const [showTangent, setShowTangent] = useState<boolean>(true);
  const [showAsymptotes, setShowAsymptotes] = useState<boolean>(true);
  const [dragging, setDragging] = useState<'p' | 'q' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);

  const transform = useMemo(
    () => createPlotTransform(EXP_LOG_VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const px = x0;
  const py = evaluateExp(base, px) ?? 1;
  // Reflected point Q = (b^{x0}, x0) on log_b(x)
  const qx = py;
  const qy = px;

  const slopeAtZero = tangentSlopeAtZero(base) ?? 0;
  const atNaturalE = isNaturalBase(base);
  const isGrowth = base > 1;

  const expPath = useMemo(() => {
    const pts = sampleExpPoints(base, EXP_LOG_VIEWPORT.xMin, EXP_LOG_VIEWPORT.xMax, 220);
    return buildPolylinePath(pts, transform);
  }, [base, transform]);

  const logPath = useMemo(() => {
    const pts = sampleLogPoints(
      base,
      EXP_LOG_VIEWPORT.xMax,
      EXP_LOG_VIEWPORT.yMin,
      EXP_LOG_VIEWPORT.yMax,
      240,
    );
    return buildPolylinePath(pts, transform);
  }, [base, transform]);

  const toWorldCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { wx: x0, wy: py };
    const rect = svg.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH);
    const sy = clamp(((clientY - rect.top) / rect.height) * SVG_HEIGHT, 0, SVG_HEIGHT);
    return {
      wx: transform.toWorldX(sx),
      wy: transform.toWorldY(sy),
    };
  };

  const handlePointerDown = (which: 'p' | 'q') => (event: React.PointerEvent<SVGGElement>) => {
    event.stopPropagation();
    setActivePromptId('');
    svgRef.current?.setPointerCapture(event.pointerId);
    setDragging(which);
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const { wx } = toWorldCoords(event.clientX, event.clientY);
    if (dragging === 'p') {
      setX0(clamp(wx, -3.4, 2.8));
    } else {
      const safeLogInput = clamp(wx, 0.03, 5.4);
      const nextX0 = evaluateLog(base, safeLogInput);
      if (nextX0 !== null && Number.isFinite(nextX0)) {
        setX0(clamp(nextX0, -3.4, 2.8));
      }
    }
  };

  const handleSvgPointerUp = () => {
    setDragging(null);
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setBase(prompt.base);
    setX0(prompt.x0);
    setShowTangent(prompt.showTangent);
    setShowAsymptotes(prompt.showAsymptotes);
    setActivePromptId(prompt.id);
  };

  const pSx = transform.toScreenX(px);
  const pSy = transform.toScreenY(py);
  const qSx = transform.toScreenX(qx);
  const qSy = transform.toScreenY(qy);
  const midWorld = 0.5 * (px + py);
  const midSx = transform.toScreenX(midWorld);
  const midSy = transform.toScreenY(midWorld);

  // Tangent line at (0, 1): y = 1 + ln(b) * x
  const tanX1 = EXP_LOG_VIEWPORT.xMin;
  const tanX2 = EXP_LOG_VIEWPORT.xMax;
  const tanY1 = 1 + slopeAtZero * tanX1;
  const tanY2 = 1 + slopeAtZero * tanX2;

  const mirrorX1 = transform.toScreenX(EXP_LOG_VIEWPORT.yMin);
  const mirrorY1 = transform.toScreenY(EXP_LOG_VIEWPORT.yMin);
  const mirrorX2 = transform.toScreenX(EXP_LOG_VIEWPORT.yMax);
  const mirrorY2 = transform.toScreenY(EXP_LOG_VIEWPORT.yMax);

  const intuitionMessage = useMemo(() => {
    if (atNaturalE) {
      return 'At b = e ≈ 2.718, the tangent at (0, 1) has slope ln(e) = 1.000—making it run parallel to the mirror line y = x!';
    }
    if (!isGrowth) {
      return `With 0 < b = ${formatNum(base)} < 1, both bˣ and log_b(x) decay downward. Notice the inverse mirror across y = x still holds point-for-point!`;
    }
    if (x0 <= -1.6) {
      return `Even at x₀ = ${formatNum(x0)}, bˣ = ${formatNum(py, 3)} stays strictly positive (> 0), so its mirror Q = (${formatNum(qx, 3)}, ${formatNum(qy)}) never crosses x = 0.`;
    }
    return `Every output bˣ > 0 becomes an input to log_b(x): P = (${formatNum(px)}, ${formatNum(py)}) mirrors across y = x to Q = (${formatNum(qx)}, ${formatNum(qy)}).`;
  }, [atNaturalE, isGrowth, base, x0, py, qx, qy, px]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Base presets">
            {[
              { label: 'b = 0.5', val: 0.5 },
              { label: 'b = 2', val: 2.0 },
              { label: 'Snap to b = e', val: Math.E },
              { label: 'b = 3.5', val: 3.5 },
            ].map((item) => {
              const isE = item.label.includes('e');
              const selected = isE ? atNaturalE : Math.abs(base - item.val) < 0.02;
              return (
                <button
                  key={item.label}
                  type="button"
                  className={`btn btn-sm ${
                    isE && selected ? 'btn-primary' : selected ? 'is-selected' : ''
                  }`}
                  onClick={() => {
                    setBase(item.val);
                    setActivePromptId('');
                  }}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="preset-pills">
            <button
              type="button"
              className={`btn btn-sm ${showTangent ? 'is-selected' : ''}`}
              onClick={() => setShowTangent((v) => !v)}
            >
              Tangent at (0, 1)
            </button>
            <button
              type="button"
              className={`btn btn-sm ${showAsymptotes ? 'is-selected' : ''}`}
              onClick={() => setShowAsymptotes((v) => !v)}
            >
              Asymptotes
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
            role="img"
            aria-label="Exponential and logarithmic functions mirrored across y = x"
          >
            {/* Subtle forbidden x <= 0 region cue for log_b(x) when exploring domain */}
            {showAsymptotes && activePromptId === 'log-domain' && (
              <rect
                x={0}
                y={0}
                width={transform.toScreenX(0)}
                height={SVG_HEIGHT}
                fill="var(--math-delta-fill)"
              />
            )}

            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {/* Asymptote Highlights */}
            {showAsymptotes && (
              <g>
                {/* Horizontal asymptote y = 0 for b^x */}
                <line
                  x1={0}
                  y1={transform.toScreenY(0)}
                  x2={SVG_WIDTH}
                  y2={transform.toScreenY(0)}
                  stroke="var(--math-secant)"
                  strokeWidth={1.8}
                  strokeDasharray="6 4"
                  opacity={0.75}
                />
                <text
                  x={isGrowth ? 14 : SVG_WIDTH - 14}
                  y={transform.toScreenY(0) + 16}
                  textAnchor={isGrowth ? 'start' : 'end'}
                  fontSize="10.5"
                  fontWeight="600"
                  fill="var(--math-secant)"
                  fontFamily="var(--font-mono)"
                >
                  Asymptote y = 0 (bˣ &gt; 0)
                </text>

                {/* Vertical asymptote x = 0 for log_b(x) */}
                <line
                  x1={transform.toScreenX(0)}
                  y1={0}
                  x2={transform.toScreenX(0)}
                  y2={SVG_HEIGHT}
                  stroke="var(--math-area)"
                  strokeWidth={1.8}
                  strokeDasharray="6 4"
                  opacity={0.75}
                />
                <text
                  x={transform.toScreenX(0) - 8}
                  y={SVG_HEIGHT - 14}
                  textAnchor="end"
                  fontSize="10.5"
                  fontWeight="600"
                  fill="var(--math-area)"
                  fontFamily="var(--font-mono)"
                >
                  Asymptote x = 0 (x &gt; 0)
                </text>
              </g>
            )}

            {/* Mirror line y = x */}
            <line
              x1={mirrorX1}
              y1={mirrorY1}
              x2={mirrorX2}
              y2={mirrorY2}
              stroke="var(--math-axis)"
              strokeWidth={1.7}
              strokeDasharray="6 5"
            />
            <text
              x={mirrorX2 - 42}
              y={mirrorY2 + 22}
              fontSize="12"
              fontWeight="700"
              fill="var(--math-axis-label)"
              fontFamily="var(--font-mono)"
            >
              y = x
            </text>

            {/* Exponential curve y = b^x */}
            <path
              d={expPath}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth="var(--math-curve-width)"
              style={{ filter: 'var(--math-glow)' }}
            />

            {/* Logarithm curve y = log_b(x) */}
            <path
              d={logPath}
              fill="none"
              stroke="var(--math-area)"
              strokeWidth="var(--math-curve-width)"
            />

            {/* Tangent at (0, 1) with slope ln(b) */}
            {showTangent && (
              <g>
                <line
                  x1={transform.toScreenX(tanX1)}
                  y1={transform.toScreenY(tanY1)}
                  x2={transform.toScreenX(tanX2)}
                  y2={transform.toScreenY(tanY2)}
                  stroke="var(--math-tangent)"
                  strokeWidth={2.2}
                />
                <circle
                  cx={transform.toScreenX(0)}
                  cy={transform.toScreenY(1)}
                  r={5.5}
                  fill="var(--math-tangent)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
                <circle
                  cx={transform.toScreenX(1)}
                  cy={transform.toScreenY(0)}
                  r={4.5}
                  fill="var(--math-area)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={1.8}
                />
              </g>
            )}

            {/* Mirror chord P <-> Q */}
            <line
              x1={pSx}
              y1={pSy}
              x2={qSx}
              y2={qSy}
              stroke="var(--math-delta-stroke)"
              strokeWidth={1.8}
              strokeDasharray="5 4"
            />
            <circle cx={midSx} cy={midSy} r={3.5} fill="var(--math-axis)" />

            {/* Draggable Q = (b^{x0}, x0) on log_b(x) */}
            <g
              onPointerDown={handlePointerDown('q')}
              style={{ cursor: dragging === 'q' ? 'grabbing' : 'grab' }}
              role="slider"
              aria-label="Drag point Q along log_b(x)"
              aria-valuenow={Number(qx.toFixed(2))}
            >
              <circle cx={qSx} cy={qSy} r={20} fill="transparent" />
              <circle
                cx={qSx}
                cy={qSy}
                r={8.5}
                fill="var(--math-handle-q)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
              />
              <rect
                x={qSx + 11}
                y={qSy + 6}
                width={108}
                height={21}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={qSx + 65}
                y={qSy + 20}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="var(--math-secant)"
                fontFamily="var(--font-mono)"
              >
                Q({formatNum(qx)}, {formatNum(qy)})
              </text>
            </g>

            {/* Draggable P = (x0, b^{x0}) on b^x */}
            <g
              onPointerDown={handlePointerDown('p')}
              style={{ cursor: dragging === 'p' ? 'grabbing' : 'grab' }}
              role="slider"
              aria-label="Drag point P along b^x"
              aria-valuenow={Number(px.toFixed(2))}
            >
              <circle cx={pSx} cy={pSy} r={22} fill="transparent" />
              <circle
                cx={pSx}
                cy={pSy}
                r={9.5}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.8}
              />
              <rect
                x={pSx - 118}
                y={pSy - 28}
                width={108}
                height={21}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={pSx - 64}
                y={pSy - 14}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="var(--math-curve)"
                fontFamily="var(--font-mono)"
              >
                P({formatNum(px)}, {formatNum(py)})
              </text>
            </g>

            {/* Natural Base e Unit Slope Callout */}
            {atNaturalE && (
              <g transform={`translate(${SVG_WIDTH - 318}, 16)`}>
                <rect
                  width={302}
                  height={48}
                  rx={8}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-tangent)"
                  strokeWidth={1.6}
                />
                <text x={12} y={20} fontSize="12" fontWeight="700" fill="var(--math-tangent)">
                  b = e ≈ 2.718: Natural Base!
                </text>
                <text
                  x={12}
                  y={37}
                  fontSize="11"
                  fill="var(--text-secondary)"
                  fontFamily="var(--font-mono)"
                >
                  Tangent slope at (0, 1) = ln(e) = 1.000
                </text>
              </g>
            )}
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={String.raw`y = ${formatNum(base)}^x`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <MathTex tex={String.raw`y = \log_{${formatNum(base)}}(x)`} />
          </span>
          {showTangent && (
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
              <MathTex tex={String.raw`\text{Tangent at }(0,1)\text{, slope }\ln(b)`} />
            </span>
          )}
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                background:
                  'repeating-linear-gradient(90deg, var(--math-axis) 0 5px, transparent 5px 8px)',
              }}
            />
            Mirror y = x
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Base b</span>
              <span className="mono-val">
                {atNaturalE ? 'e ≈ 2.72' : formatNum(base, 2)}
              </span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={BASE_MIN}
              max={BASE_MAX}
              step={0.01}
              value={base}
              onChange={(e) => {
                setActivePromptId('');
                setBase((prev) => sanitizeBase(Number(e.target.value), prev));
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Exponent x₀ (Point P)</span>
              <span className="mono-val">{formatNum(x0)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-3.0}
              max={2.6}
              step={0.02}
              value={x0}
              onChange={(e) => {
                setActivePromptId('');
                setX0(Number(e.target.value));
              }}
            />
          </label>

          <div className="control-field">
            <div className="control-label-row">
              <span>Special Base</span>
              <span className="mono-val">{isGrowth ? 'Growth (b > 1)' : 'Decay (b < 1)'}</span>
            </div>
            <div className="zoom-presets">
              <button
                type="button"
                className={`btn btn-sm ${atNaturalE ? 'btn-primary' : ''}`}
                onClick={() => {
                  setBase(Math.E);
                  setActivePromptId('');
                }}
              >
                Snap to b = e
              </button>
            </div>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Why e Is the Natural Base</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Exponential point</span>
            <MathTex
              tex={String.raw`P = (${formatNum(px)},\, ${formatNum(base)}^{${formatNum(px)}}) = (${formatNum(px)},\, ${formatNum(py)})`}
            />
          </div>
          <div className="readout-row">
            <span>Logarithm mirror</span>
            <MathTex
              tex={String.raw`Q = (${formatNum(qx)},\, \log_{${formatNum(base)}}(${formatNum(qx)})) = (${formatNum(qx)},\, ${formatNum(qy)})`}
            />
          </div>
          <div className="readout-row">
            <span>Slope at (0, 1)</span>
            <MathTex
              tex={String.raw`\left.\frac{d}{dx}(b^x)\right|_{x=0} = \ln(${formatNum(base)}) = ${formatNum(slopeAtZero, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Asymptotes</span>
            <span className="mono-val">bˣ &gt; 0 (y=0) | log_b x: x &gt; 0</span>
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

export default ExpLogDualityViz;
