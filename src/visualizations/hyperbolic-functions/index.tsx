import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  HYPERBOLA_T_MAX,
  HYPERBOLA_T_MIN,
  LEFT_HYPERBOLA_VIEWPORT,
  PANE_HEIGHT,
  PANE_WIDTH,
  RIGHT_GRAPH_VIEWPORT,
  RIGHT_PANE_OFFSET_X,
  buildHyperbolicSectorPolygon,
  evaluateHyperbolic,
  hyperbolaYToParamT,
  sampleFunctionCurve,
  sampleUnitCircle,
  sampleUnitHyperbola,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = PANE_HEIGHT;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  t: number;
  showCatenary: boolean;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'sector-area',
    title: '1. Sector area equals t/2 (hyperbolic twin of radians)',
    description:
      'Just as θ radians sweeps area θ/2 inside x² + y² = 1, parameter t sweeps exact area t/2 inside x² − y² = 1! Drag P to watch Area = t/2 track t.',
    t: 1.2,
    showCatenary: false,
  },
  {
    id: 'catenary-sum',
    title: '2. Catenary sum ½(eᵗ + e⁻ᵗ) sits above y = 1',
    description:
      'Turn on ½eᵗ and ½e⁻ᵗ: adding the two exponential tails stacks cleanly to cosh(t), dipping to its minimum height 1 at t = 0 like a hanging cable.',
    t: 0.85,
    showCatenary: true,
  },
  {
    id: 'tanh-asymptotes',
    title: '3. tanh t trapped between ±1 asymptotes',
    description:
      'As |t| grows, sinh(t) and cosh(t) race toward the same magnitude—forcing their ratio tanh(t) = sinh(t)/cosh(t) to hug y = ±1 without ever crossing.',
    t: 1.65,
    showCatenary: false,
  },
];

export function HyperbolicFunctionsViz() {
  const [tParam, setTParam] = useState<number>(1.2);
  const [showCatenary, setShowCatenary] = useState<boolean>(false);
  const [showCircle, setShowCircle] = useState<boolean>(true);
  const [dragging, setDragging] = useState<'left' | 'right' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('sector-area');

  const svgRef = useRef<SVGSVGElement | null>(null);

  const leftTransform = useMemo(
    () => createPlotTransform(LEFT_HYPERBOLA_VIEWPORT, PANE_WIDTH, PANE_HEIGHT),
    [],
  );
  const rightTransform = useMemo(
    () => createPlotTransform(RIGHT_GRAPH_VIEWPORT, PANE_WIDTH, PANE_HEIGHT),
    [],
  );

  const evalData = useMemo(() => evaluateHyperbolic(tParam), [tParam]);

  // Left pane curves
  const hyperbolaPath = useMemo(
    () => buildPolylinePath(sampleUnitHyperbola(-1.92, 1.92, 180), leftTransform),
    [leftTransform],
  );
  const circlePath = useMemo(
    () => buildPolylinePath(sampleUnitCircle(160), leftTransform),
    [leftTransform],
  );
  const sectorPoints = useMemo(() => {
    const pts = buildHyperbolicSectorPolygon(evalData.t, 64);
    return pts
      .map(
        (p) =>
          `${leftTransform.toScreenX(p.x).toFixed(2)},${leftTransform.toScreenY(p.y).toFixed(2)}`,
      )
      .join(' ');
  }, [evalData.t, leftTransform]);

  // Right pane curves
  const coshPath = useMemo(
    () =>
      buildPolylinePath(
        sampleFunctionCurve((u) => Math.cosh(u), -2.15, 2.15, 200),
        rightTransform,
      ),
    [rightTransform],
  );
  const sinhPath = useMemo(
    () =>
      buildPolylinePath(
        sampleFunctionCurve((u) => Math.sinh(u), -2.15, 2.15, 200),
        rightTransform,
      ),
    [rightTransform],
  );
  const tanhPath = useMemo(
    () =>
      buildPolylinePath(
        sampleFunctionCurve((u) => Math.tanh(u), -2.15, 2.15, 200),
        rightTransform,
      ),
    [rightTransform],
  );
  const halfExpPosPath = useMemo(
    () =>
      buildPolylinePath(
        sampleFunctionCurve((u) => 0.5 * Math.exp(u), -2.15, 2.15, 200),
        rightTransform,
      ),
    [rightTransform],
  );
  const halfExpNegPath = useMemo(
    () =>
      buildPolylinePath(
        sampleFunctionCurve((u) => 0.5 * Math.exp(-u), -2.15, 2.15, 200),
        rightTransform,
      ),
    [rightTransform],
  );

  const toSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { sx: 0, sy: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      sx: clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH),
      sy: clamp(((clientY - rect.top) / rect.height) * SVG_HEIGHT, 0, SVG_HEIGHT),
    };
  };

  const updateFromPointer = (pane: 'left' | 'right', clientX: number, clientY: number) => {
    const { sx, sy } = toSvgCoords(clientX, clientY);
    if (pane === 'left') {
      const wy = leftTransform.toWorldY(sy);
      const nextT = hyperbolaYToParamT(wy);
      setTParam(Math.abs(nextT) < 0.04 ? 0 : nextT);
    } else {
      const localX = clamp(sx - RIGHT_PANE_OFFSET_X, 0, PANE_WIDTH);
      const wt = rightTransform.toWorldX(localX);
      const clampedT = clamp(wt, HYPERBOLA_T_MIN, HYPERBOLA_T_MAX);
      setTParam(Math.abs(clampedT) < 0.04 ? 0 : clampedT);
    }
  };

  const handleHandlePointerDown =
    (pane: 'left' | 'right') => (event: React.PointerEvent<SVGGElement>) => {
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(pane);
      setActivePromptId('');
    };

  const handleSvgPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    const { sx } = toSvgCoords(event.clientX, event.clientY);
    const pane: 'left' | 'right' = sx < 400 ? 'left' : 'right';
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(pane);
    setActivePromptId('');
    updateFromPointer(pane, event.clientX, event.clientY);
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    updateFromPointer(dragging, event.clientX, event.clientY);
  };

  const handleSvgPointerUp = () => {
    setDragging(null);
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setTParam(prompt.t);
    setShowCatenary(prompt.showCatenary);
    setActivePromptId(prompt.id);
  };

  // Left pane geometry for P = (cosh t, sinh t)
  const originSx = leftTransform.toScreenX(0);
  const originSy = leftTransform.toScreenY(0);
  const pSx = leftTransform.toScreenX(evalData.cosh);
  const pSy = leftTransform.toScreenY(evalData.sinh);

  const pPillW = 128;
  const pPillX = clamp(pSx > 240 ? pSx - pPillW - 12 : pSx + 12, 8, PANE_WIDTH - pPillW - 8);
  const pPillY = clamp(evalData.sinh >= 0 ? pSy - 34 : pSy + 12, 42, PANE_HEIGHT - 32);

  const midSectorT = evalData.t * 0.55;
  const sectorLabelSx = clamp(
    leftTransform.toScreenX(0.68 * Math.cosh(midSectorT)) - 48,
    12,
    PANE_WIDTH - 116,
  );
  const sectorLabelSy = clamp(
    leftTransform.toScreenY(0.68 * Math.sinh(midSectorT)) - 11,
    46,
    PANE_HEIGHT - 34,
  );

  // Right pane geometry for t scrubber
  const rTSx = rightTransform.toScreenX(evalData.t);
  const rZeroSy = rightTransform.toScreenY(0);
  const rCoshSy = rightTransform.toScreenY(evalData.cosh);
  const rSinhSy = rightTransform.toScreenY(evalData.sinh);
  const rTanhSy = rightTransform.toScreenY(evalData.tanh);
  const rHalfNegSy = rightTransform.toScreenY(evalData.halfExpNeg);

  const tPillW = 86;
  const tPillX = clamp(rTSx - tPillW / 2, 8, PANE_WIDTH - tPillW - 8);
  const tPillY = rZeroSy + 16;

  const intuitionMessage = useMemo(() => {
    if (showCatenary) {
      return `At t = ${formatNum(evalData.t, 2)}, ½eᵗ = ${formatNum(evalData.halfExpPos, 2)} and ½e⁻ᵗ = ${formatNum(evalData.halfExpNeg, 2)} add vertically to cosh(t) = ${formatNum(evalData.cosh, 3)} ≥ 1.`;
    }
    if (Math.abs(evalData.t) < 0.08) {
      return 'At t = 0, P sits at the vertex (1, 0): sector area is 0, cosh(0) = 1, sinh(0) = 0, and tanh(0) = 0.';
    }
    return `At t = ${formatNum(evalData.t, 2)}, P = (${formatNum(evalData.cosh, 2)}, ${formatNum(evalData.sinh, 2)}) satisfies cosh²t − sinh²t = 1, sweeping signed sector area t/2 = ${formatNum(evalData.sectorAreaSigned, 3)}.`;
  }, [showCatenary, evalData]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Hyperbolic overlays">
            <button
              type="button"
              className={`btn btn-sm ${showCatenary ? 'is-selected' : ''}`}
              aria-label="Toggle catenary sum components one half e to the t and one half e to the minus t"
              onClick={() => {
                setShowCatenary((v) => !v);
                setActivePromptId('');
              }}
            >
              Catenary <MathTex tex={String.raw`\tfrac{1}{2}e^t + \tfrac{1}{2}e^{-t}`} />
            </button>
            <button
              type="button"
              className={`btn btn-sm ${showCircle ? 'is-selected' : ''}`}
              onClick={() => setShowCircle((v) => !v)}
            >
              Unit Circle <MathTex tex={String.raw`x^2+y^2=1`} />
            </button>
          </div>

          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setTParam(1.2);
              setShowCatenary(false);
              setShowCircle(true);
              setActivePromptId('sector-area');
            }}
          >
            Reset
          </button>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            style={{ aspectRatio: `${SVG_WIDTH} / ${SVG_HEIGHT}` }}
            onPointerDown={handleSvgPointerDown}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            role="img"
            aria-label="Unit hyperbola sector area and hyperbolic functions graph"
          >
            <defs>
              <clipPath id="hyp-left-clip">
                <rect x={0} y={0} width={PANE_WIDTH} height={PANE_HEIGHT} />
              </clipPath>
              <clipPath id="hyp-right-clip">
                <rect x={0} y={0} width={PANE_WIDTH} height={PANE_HEIGHT} />
              </clipPath>
            </defs>

            {/* LEFT PANE: Unit Hyperbola x^2 - y^2 = 1 */}
            <g clipPath="url(#hyp-left-clip)">
              <PlotGrid transform={leftTransform} xLabel="x" yLabel="y" />

              {/* Asymptotes y = x and y = -x */}
              <line
                x1={leftTransform.toScreenX(-2)}
                y1={leftTransform.toScreenY(-2)}
                x2={leftTransform.toScreenX(3.4)}
                y2={leftTransform.toScreenY(3.4)}
                stroke="var(--math-grid-major)"
                strokeWidth={1.3}
                strokeDasharray="4 4"
              />
              <line
                x1={leftTransform.toScreenX(-2)}
                y1={leftTransform.toScreenY(2)}
                x2={leftTransform.toScreenX(3.4)}
                y2={leftTransform.toScreenY(-3.4)}
                stroke="var(--math-grid-major)"
                strokeWidth={1.3}
                strokeDasharray="4 4"
              />

              {/* Comparison dashed unit circle x^2 + y^2 = 1 */}
              {showCircle && (
                <path
                  d={circlePath}
                  fill="none"
                  stroke="var(--math-grid-major)"
                  strokeWidth={2}
                  strokeDasharray="6 4"
                />
              )}

              {/* Shaded hyperbolic sector of area t/2 */}
              {Math.abs(evalData.t) > 0.02 && (
                <polygon
                  points={sectorPoints}
                  fill="var(--math-area)"
                  fillOpacity={0.25}
                  stroke="var(--math-area)"
                  strokeWidth={1.5}
                />
              )}

              {/* Rays bounding the sector */}
              <line
                x1={originSx}
                y1={originSy}
                x2={leftTransform.toScreenX(1)}
                y2={originSy}
                stroke="var(--math-area)"
                strokeWidth={1.6}
              />
              <line
                x1={originSx}
                y1={originSy}
                x2={pSx}
                y2={pSy}
                stroke="var(--math-area)"
                strokeWidth={1.8}
              />

              {/* Right branch of unit hyperbola */}
              <path
                d={hyperbolaPath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth="var(--math-curve-width)"
                strokeLinecap="round"
                style={{ filter: 'var(--math-glow)' }}
              />

              {/* Coordinate projections from P = (cosh t, sinh t) */}
              <line
                x1={originSx}
                y1={originSy}
                x2={pSx}
                y2={originSy}
                stroke="var(--math-curve)"
                strokeWidth={2.5}
              />
              <line
                x1={pSx}
                y1={originSy}
                x2={pSx}
                y2={pSy}
                stroke="var(--math-tangent)"
                strokeWidth={2.4}
              />

              {/* Sector area badge */}
              {Math.abs(evalData.t) >= 0.25 && (
                <g>
                  <rect
                    x={sectorLabelSx}
                    y={sectorLabelSy}
                    width={106}
                    height={22}
                    rx={5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-area)"
                    strokeWidth={1.1}
                  />
                  <text
                    x={sectorLabelSx + 53}
                    y={sectorLabelSy + 15}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                    fill="var(--math-area)"
                  >
                    area = {formatNum(evalData.sectorAreaAbs, 2)}
                  </text>
                </g>
              )}

              {/* Draggable handle P on unit hyperbola */}
              <g
                onPointerDown={handleHandlePointerDown('left')}
                style={{ cursor: dragging === 'left' ? 'grabbing' : 'grab' }}
                role="slider"
                aria-label="Drag point P along the unit hyperbola"
                aria-valuemin={HYPERBOLA_T_MIN}
                aria-valuemax={HYPERBOLA_T_MAX}
                aria-valuenow={Number(evalData.t.toFixed(2))}
              >
                <circle cx={pSx} cy={pSy} r={22} fill="transparent" />
                <circle
                  cx={pSx}
                  cy={pSy}
                  r={8.5}
                  fill="var(--math-handle-p)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2.6}
                />
                <rect
                  x={pPillX}
                  y={pPillY}
                  width={pPillW}
                  height={22}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-handle-p)"
                  strokeWidth={1.2}
                />
                <text
                  x={pPillX + pPillW / 2}
                  y={pPillY + 15}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-handle-p)"
                >
                  ({formatNum(evalData.cosh, 2)}, {formatNum(evalData.sinh, 2)})
                </text>
              </g>

              {/* Left pane label (bottom-left, clear of y-axis ticks) */}
              <g transform="translate(10, 484)">
                <rect
                  width={142}
                  height={24}
                  rx={6}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-callout-border)"
                  strokeWidth={1}
                />
                <text
                  x={71}
                  y={16}
                  textAnchor="middle"
                  fontSize="11.5"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--text-primary)"
                >
                  Unit Hyperbola
                </text>
              </g>
            </g>

            {/* Pane divider */}
            <line
              x1={400}
              y1={14}
              x2={400}
              y2={SVG_HEIGHT - 14}
              stroke="var(--border-color)"
              strokeWidth={1.6}
            />

            {/* RIGHT PANE: cosh(t), sinh(t), tanh(t) */}
            <g
              transform={`translate(${RIGHT_PANE_OFFSET_X}, 0)`}
              clipPath="url(#hyp-right-clip)"
            >
              <PlotGrid transform={rightTransform} xLabel="t" yLabel="y" />

              {/* Asymptotes y = 1 and y = -1 for tanh(t) */}
              <line
                x1={0}
                y1={rightTransform.toScreenY(1)}
                x2={PANE_WIDTH}
                y2={rightTransform.toScreenY(1)}
                stroke="var(--math-axis)"
                strokeWidth={1.2}
                strokeDasharray="5 4"
                opacity={0.5}
              />
              <line
                x1={0}
                y1={rightTransform.toScreenY(-1)}
                x2={PANE_WIDTH}
                y2={rightTransform.toScreenY(-1)}
                stroke="var(--math-axis)"
                strokeWidth={1.2}
                strokeDasharray="5 4"
                opacity={0.5}
              />

              {/* Optional catenary component curves (1/2)e^t and (1/2)e^-t */}
              {showCatenary && (
                <>
                  <path
                    d={halfExpPosPath}
                    fill="none"
                    stroke="var(--math-secant)"
                    strokeWidth={2}
                    strokeDasharray="6 4"
                  />
                  <path
                    d={halfExpNegPath}
                    fill="none"
                    stroke="var(--text-secondary)"
                    strokeWidth={1.9}
                    strokeDasharray="3 3"
                  />
                  {/* Stacked bar showing (1/2)e^-t + (1/2)e^t = cosh(t) */}
                  <line
                    x1={rTSx + 4}
                    y1={rZeroSy}
                    x2={rTSx + 4}
                    y2={rHalfNegSy}
                    stroke="var(--text-secondary)"
                    strokeWidth={4}
                    opacity={0.7}
                  />
                  <line
                    x1={rTSx + 4}
                    y1={rHalfNegSy}
                    x2={rTSx + 4}
                    y2={rCoshSy}
                    stroke="var(--math-secant)"
                    strokeWidth={4}
                    opacity={0.8}
                  />
                </>
              )}

              {/* Main hyperbolic function curves */}
              <path
                d={tanhPath}
                fill="none"
                stroke="var(--math-area)"
                strokeWidth={2.4}
                strokeLinecap="round"
              />
              <path
                d={sinhPath}
                fill="none"
                stroke="var(--math-tangent)"
                strokeWidth={2.4}
                strokeLinecap="round"
              />
              <path
                d={coshPath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth="var(--math-curve-width)"
                strokeLinecap="round"
                style={{ filter: 'var(--math-glow)' }}
              />

              {/* Scrubber vertical guide at t */}
              <line
                x1={rTSx}
                y1={0}
                x2={rTSx}
                y2={PANE_HEIGHT}
                stroke="var(--math-axis-label)"
                strokeWidth={1.2}
                strokeDasharray="4 4"
                opacity={0.7}
              />

              {/* Dots on cosh, sinh, tanh */}
              <circle
                cx={rTSx}
                cy={rCoshSy}
                r={5.5}
                fill="var(--math-curve)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
              />
              <circle
                cx={rTSx}
                cy={rSinhSy}
                r={5.5}
                fill="var(--math-tangent)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
              />
              <circle
                cx={rTSx}
                cy={rTanhSy}
                r={5.5}
                fill="var(--math-area)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
              />

              {/* Draggable t-axis scrubber handle */}
              <g
                onPointerDown={handleHandlePointerDown('right')}
                style={{ cursor: dragging === 'right' ? 'grabbing' : 'grab' }}
                role="slider"
                aria-label="Drag parameter t on the hyperbolic function graphs"
                aria-valuemin={HYPERBOLA_T_MIN}
                aria-valuemax={HYPERBOLA_T_MAX}
                aria-valuenow={Number(evalData.t.toFixed(2))}
              >
                <circle cx={rTSx} cy={rZeroSy} r={22} fill="transparent" />
                <circle
                  cx={rTSx}
                  cy={rZeroSy}
                  r={8}
                  fill="var(--math-handle-q)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2.4}
                />
                <rect
                  x={tPillX}
                  y={tPillY}
                  width={tPillW}
                  height={22}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-handle-q)"
                  strokeWidth={1.2}
                />
                <text
                  x={tPillX + tPillW / 2}
                  y={tPillY + 15}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-handle-q)"
                >
                  t = {formatNum(evalData.t, 2)}
                </text>
              </g>

              {/* Right pane label */}
              <g transform="translate(10, 10)">
                <rect
                  width={186}
                  height={24}
                  rx={6}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-callout-border)"
                  strokeWidth={1}
                />
                <text
                  x={93}
                  y={16}
                  textAnchor="middle"
                  fontSize="11.5"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--text-primary)"
                >
                  cosh t · sinh t · tanh t
                </text>
              </g>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={String.raw`\cosh t`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            <MathTex tex={String.raw`\sinh t`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <span>
              <MathTex tex={String.raw`\tanh t`} /> &amp; sector area
            </span>
          </span>
          {showCatenary && (
            <>
              <span className="legend-item">
                <span
                  className="legend-swatch"
                  style={{
                    background:
                      'repeating-linear-gradient(90deg, var(--math-secant) 0 5px, transparent 5px 8px)',
                  }}
                />
                <MathTex tex={String.raw`\tfrac{1}{2}e^t`} />
              </span>
              <span className="legend-item">
                <span
                  className="legend-swatch"
                  style={{
                    background:
                      'repeating-linear-gradient(90deg, var(--text-secondary) 0 3px, transparent 3px 6px)',
                  }}
                />
                <MathTex tex={String.raw`\tfrac{1}{2}e^{-t}`} />
              </span>
            </>
          )}
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: '1fr' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Hyperbolic parameter t</span>
              <span className="mono-val">t = {formatNum(evalData.t, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={HYPERBOLA_T_MIN}
              max={HYPERBOLA_T_MAX}
              step={0.01}
              value={evalData.t}
              onChange={(e) => {
                setTParam(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Hyperbolic Functions &amp; Unit Hyperbola</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Point on hyperbola</span>
            <MathTex
              tex={String.raw`(\cosh t, \sinh t) = (${formatNum(evalData.cosh, 3)}, ${formatNum(evalData.sinh, 3)})`}
            />
          </div>
          <div className="readout-row">
            <span>Hyperbolic identity</span>
            <MathTex
              tex={String.raw`\cosh^2 t - \sinh^2 t = ${formatNum(evalData.cosh * evalData.cosh - evalData.sinh * evalData.sinh, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Sector area</span>
            <MathTex
              tex={String.raw`\text{Area} = \frac{|t|}{2} = ${formatNum(evalData.sectorAreaAbs, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Hyperbolic tangent</span>
            <MathTex
              tex={String.raw`\tanh t = \frac{\sinh t}{\cosh t} = ${formatNum(evalData.tanh, 3)}`}
            />
          </div>
          {showCatenary && (
            <div className="readout-row">
              <span>Catenary sum</span>
              <MathTex
                tex={String.raw`\tfrac{1}{2}e^t + \tfrac{1}{2}e^{-t} = ${formatNum(evalData.halfExpPos, 2)} + ${formatNum(evalData.halfExpNeg, 2)} = ${formatNum(evalData.cosh, 2)}`}
              />
            </div>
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

export default HyperbolicFunctionsViz;
