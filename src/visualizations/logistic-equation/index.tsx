import { useId, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  K_MAX,
  K_MIN,
  PHASE_VIEWPORT,
  R_MAX,
  R_MIN,
  SOLUTION_VIEWPORT,
  T_MAX,
  Y0_MAX,
  Y0_MIN,
  classifyRegime,
  computeInflectionInfo,
  evaluateLogisticRate,
  sampleLogisticCurve,
  samplePhaseParabola,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 540;
const PANE_Y = 18;
const PANE_HEIGHT = 502;
const PHASE_X = 16;
const PHASE_WIDTH = 246;
const SOL_X = 282;
const SOL_WIDTH = 502;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  y0: number;
  K: number;
  r: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'inflection-peak',
    title: '1. Peak growth hits at y = K/2',
    description:
      'Set y₀ = 0.5, K = 6.0, r = 0.8. On the left, dy/dt bulges furthest right at y = K/2 = 3.0; on the right, y(t) hits its steepest inflection slope at that exact height.',
    y0: 0.5,
    K: 6.0,
    r: 0.8,
  },
  {
    id: 'above-capacity',
    title: '2. Start above carrying capacity (y₀ > K)',
    description:
      'With y₀ = 7.2 > K = 4.5, the phase parabola turns negative (dy/dt < 0), flipping phase arrows downward so population decays smoothly toward K.',
    y0: 7.2,
    K: 4.5,
    r: 0.75,
  },
  {
    id: 'slow-lag-start',
    title: '3. Tiny seed y₀ = 0.2 lingers before takeoff',
    description:
      'Near y₀ = 0.2 with K = 6.0 and r = 0.7, both y and dy/dt start tiny—producing a long flat lag before explosive mid-curve growth.',
    y0: 0.2,
    K: 6.0,
    r: 0.7,
  },
];

const FAMILY_FRACTIONS = [0.08, 0.28, 0.72, 1.32];

export function LogisticEquationViz() {
  const uid = useId().replace(/:/g, '');
  const phaseClipId = `le-phase-${uid}`;
  const solClipId = `le-sol-${uid}`;

  const [y0, setY0] = useState<number>(0.5);
  const [K, setK] = useState<number>(6.0);
  const [r, setR] = useState<number>(0.8);
  const [dragging, setDragging] = useState<'y0' | 'K' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('inflection-peak');

  const svgRef = useRef<SVGSVGElement | null>(null);

  const phaseTransform = useMemo(
    () => createPlotTransform(PHASE_VIEWPORT, PHASE_WIDTH, PANE_HEIGHT),
    [],
  );
  const solTransform = useMemo(
    () => createPlotTransform(SOLUTION_VIEWPORT, SOL_WIDTH, PANE_HEIGHT),
    [],
  );

  const inflection = useMemo(() => computeInflectionInfo(y0, r, K, T_MAX), [y0, r, K]);
  const regime = useMemo(() => classifyRegime(y0, K), [y0, K]);
  const initialRate = useMemo(() => evaluateLogisticRate(y0, r, K), [y0, r, K]);

  const phasePath = useMemo(() => {
    const pts = samplePhaseParabola(r, K);
    return buildPolylinePath(pts, phaseTransform);
  }, [r, K, phaseTransform]);

  const phasePositiveFillPath = useMemo(() => {
    const steps = 80;
    const axisX = phaseTransform.toScreenX(0);
    const parts: string[] = [`M ${axisX.toFixed(2)} ${phaseTransform.toScreenY(0).toFixed(2)}`];
    for (let i = 0; i <= steps; i += 1) {
      const y = (i / steps) * K;
      const rate = evaluateLogisticRate(y, r, K);
      parts.push(
        `L ${phaseTransform.toScreenX(rate).toFixed(2)} ${phaseTransform.toScreenY(y).toFixed(2)}`,
      );
    }
    parts.push(`L ${axisX.toFixed(2)} ${phaseTransform.toScreenY(K).toFixed(2)} Z`);
    return parts.join(' ');
  }, [r, K, phaseTransform]);

  const solutionPath = useMemo(() => {
    const pts = sampleLogisticCurve(y0, r, K);
    return buildPolylinePath(pts, solTransform);
  }, [y0, r, K, solTransform]);

  const familyPaths = useMemo(
    () =>
      FAMILY_FRACTIONS.map((frac) => {
        const seed = clamp(frac * K, Y0_MIN, Y0_MAX);
        return buildPolylinePath(sampleLogisticCurve(seed, r, K), solTransform);
      }),
    [K, r, solTransform],
  );

  const clientToPaneY = (clientY: number): number => {
    const svg = svgRef.current;
    if (!svg) return y0;
    const rect = svg.getBoundingClientRect();
    const sy = ((clientY - rect.top) / rect.height) * SVG_HEIGHT;
    const localY = clamp(sy - PANE_Y, 0, PANE_HEIGHT);
    return solTransform.toWorldY(localY);
  };

  const clientToSvgX = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return SOL_X;
    const rect = svg.getBoundingClientRect();
    return ((clientX - rect.left) / rect.width) * SVG_WIDTH;
  };

  const handleHandlePointerDown =
    (which: 'y0' | 'K') => (event: React.PointerEvent<SVGGElement>) => {
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(which);
      setActivePromptId('');
    };

  const handleSvgPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    const svgX = clientToSvgX(event.clientX);
    const wy = clientToPaneY(event.clientY);
    event.currentTarget.setPointerCapture(event.pointerId);
    setActivePromptId('');

    // Clicking right side near the K line drags K; otherwise sets y0
    if (svgX > SOL_X + SOL_WIDTH * 0.72 && Math.abs(wy - K) < 1.1) {
      setDragging('K');
      setK(clamp(wy, K_MIN, K_MAX));
    } else {
      setDragging('y0');
      setY0(clamp(wy, Y0_MIN, Y0_MAX));
    }
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const wy = clientToPaneY(event.clientY);
    if (dragging === 'y0') {
      setY0(clamp(wy, Y0_MIN, Y0_MAX));
    } else if (dragging === 'K') {
      setK(clamp(wy, K_MIN, K_MAX));
    }
  };

  const handleSvgPointerUp = () => setDragging(null);

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setY0(prompt.y0);
    setK(prompt.K);
    setR(prompt.r);
    setActivePromptId(prompt.id);
  };

  // Shared vertical screen positions (identical across both panes!)
  const kLocalY = solTransform.toScreenY(K);
  const halfKLocalY = solTransform.toScreenY(inflection.yInflect);
  const y0LocalY = solTransform.toScreenY(y0);
  const zeroLocalY = solTransform.toScreenY(0);

  // Phase pane coordinates
  const phaseZeroX = phaseTransform.toScreenX(0);
  const phasePeakX = phaseTransform.toScreenX(inflection.maxRate);
  const phaseInitX = clamp(phaseTransform.toScreenX(initialRate), 6, PHASE_WIDTH - 6);

  // Solution pane coordinates
  const solZeroX = solTransform.toScreenX(0);
  const solKHandleX = solTransform.toScreenX(9.45);
  const inflectSx =
    inflection.tInflect !== null ? solTransform.toScreenX(inflection.tInflect) : null;

  // Tangent segment at inflection point (slope = maxRate = rK/4)
  const inflectSlope = inflection.maxRate;
  const tanDt = 0.85;
  const tanX1 = inflection.tInflect !== null ? inflection.tInflect - tanDt : 0;
  const tanX2 = inflection.tInflect !== null ? inflection.tInflect + tanDt : 0;
  const tanY1 = inflection.yInflect - inflectSlope * tanDt;
  const tanY2 = inflection.yInflect + inflectSlope * tanDt;

  // Flow arrow Y positions on phase line
  const upArrowYs = [0.22 * K, 0.5 * K, 0.78 * K];
  const downArrowYs = [K + 0.65, K + 1.55, K + 2.45].filter((yv) => yv < 7.85);

  const insightMessage = useMemo(() => {
    switch (regime) {
      case 'below-half':
        return inflection.isVisible
          ? `Starting at y₀ = ${formatNum(y0)} < K/2, growth accelerates until y(t) crosses K/2 = ${formatNum(inflection.yInflect)} at t* = ${formatNum(inflection.tInflect!)}—where slope hits its maximum ${formatNum(inflection.maxRate)}.`
          : `At y₀ = ${formatNum(y0)}, initial growth dy/dt = ${formatNum(initialRate)} is slow, so the curve lingers in its lag phase before reaching K/2 = ${formatNum(inflection.yInflect)}.`;
      case 'above-half':
        return `Since y₀ = ${formatNum(y0)} already starts between K/2 and K, the curve skips the accelerating phase and immediately bends concave-down toward carrying capacity K = ${formatNum(K)}.`;
      case 'equilibrium':
        return `Right on the carrying capacity equilibrium y₀ = K = ${formatNum(K)}: dy/dt = 0, so the population stays flat forever.`;
      case 'decay-above':
        return `Overcrowding (y₀ = ${formatNum(y0)} > K = ${formatNum(K)}): (1 − y/K) turns negative, so dy/dt = ${formatNum(initialRate)} < 0 and population decays smoothly down to K.`;
    }
  }, [regime, inflection, y0, K, initialRate]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
            Drag <span style={{ color: 'var(--math-handle-p)' }}>y₀</span> on the left edge or{' '}
            <span style={{ color: 'var(--math-handle-q)' }}>K</span> on the dashed capacity line
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => applyPrompt(DISCOVERY_PROMPTS[0])}
          >
            Reset
          </button>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            style={{ aspectRatio: '800 / 540' }}
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            onPointerDown={handleSvgPointerDown}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            aria-label="Interactive logistic equation phase diagram and solution curves"
          >
            <defs>
              <clipPath id={phaseClipId}>
                <rect x={0} y={0} width={PHASE_WIDTH} height={PANE_HEIGHT} />
              </clipPath>
              <clipPath id={solClipId}>
                <rect x={0} y={0} width={SOL_WIDTH} height={PANE_HEIGHT} />
              </clipPath>
            </defs>

            {/* Shared horizontal alignment connectors across the 20px pane gutter */}
            <g>
              <line
                x1={PHASE_X + PHASE_WIDTH}
                y1={PANE_Y + kLocalY}
                x2={SOL_X}
                y2={PANE_Y + kLocalY}
                stroke="var(--math-secant)"
                strokeWidth={1.4}
                strokeDasharray="3 3"
                opacity={0.75}
              />
              <line
                x1={PHASE_X + PHASE_WIDTH}
                y1={PANE_Y + halfKLocalY}
                x2={SOL_X}
                y2={PANE_Y + halfKLocalY}
                stroke="var(--math-tangent)"
                strokeWidth={1.4}
                strokeDasharray="3 3"
                opacity={0.75}
              />
              <line
                x1={PHASE_X + phaseInitX}
                y1={PANE_Y + y0LocalY}
                x2={SOL_X}
                y2={PANE_Y + y0LocalY}
                stroke="var(--math-handle-p)"
                strokeWidth={1.3}
                strokeDasharray="4 4"
                opacity={0.7}
              />
            </g>

            {/* LEFT PANE: Phase Diagram (dy/dt vs y) */}
            <g transform={`translate(${PHASE_X}, ${PANE_Y})`}>
              <rect
                x={0}
                y={0}
                width={PHASE_WIDTH}
                height={PANE_HEIGHT}
                rx={6}
                fill="var(--math-canvas-bg)"
                stroke="var(--border-color)"
                strokeWidth={1}
              />

              <g clipPath={`url(#${phaseClipId})`}>
                <PlotGrid transform={phaseTransform} xLabel="dy/dt" yLabel="y" />

                {/* Shaded positive growth lobe */}
                <path d={phasePositiveFillPath} fill="var(--math-area)" opacity={0.13} />

                {/* Carrying capacity & K/2 horizontal guides */}
                <line
                  x1={0}
                  y1={kLocalY}
                  x2={PHASE_WIDTH}
                  y2={kLocalY}
                  stroke="var(--math-secant)"
                  strokeWidth={1.5}
                  strokeDasharray="6 4"
                />
                <line
                  x1={0}
                  y1={halfKLocalY}
                  x2={PHASE_WIDTH}
                  y2={halfKLocalY}
                  stroke="var(--math-tangent)"
                  strokeWidth={1.4}
                  strokeDasharray="5 4"
                />

                {/* Phase parabola */}
                <path
                  d={phasePath}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth="var(--math-curve-width)"
                  style={{ filter: 'var(--math-glow)' }}
                />

                {/* Peak growth marker at (rK/4, K/2) */}
                <line
                  x1={phaseZeroX}
                  y1={halfKLocalY}
                  x2={phasePeakX}
                  y2={halfKLocalY}
                  stroke="var(--math-tangent)"
                  strokeWidth={1.6}
                />
                <circle
                  cx={phasePeakX}
                  cy={halfKLocalY}
                  r={5.5}
                  fill="var(--math-tangent)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />

                {/* Phase line flow arrows along dy/dt = 0 */}
                {upArrowYs.map((yv, idx) => {
                  const sy = phaseTransform.toScreenY(yv);
                  return (
                    <path
                      key={`up-${idx}`}
                      d={`M ${phaseZeroX - 5} ${sy + 4} L ${phaseZeroX} ${sy - 5} L ${phaseZeroX + 5} ${sy + 4}`}
                      fill="none"
                      stroke="var(--math-area)"
                      strokeWidth={2.2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  );
                })}
                {downArrowYs.map((yv, idx) => {
                  const sy = phaseTransform.toScreenY(yv);
                  return (
                    <path
                      key={`down-${idx}`}
                      d={`M ${phaseZeroX - 5} ${sy - 4} L ${phaseZeroX} ${sy + 5} L ${phaseZeroX + 5} ${sy - 4}`}
                      fill="none"
                      stroke="var(--math-tangent)"
                      strokeWidth={2.2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  );
                })}

                {/* Equilibrium points on phase line: unstable y=0 (hollow), stable y=K (solid) */}
                <circle
                  cx={phaseZeroX}
                  cy={zeroLocalY}
                  r={5}
                  fill="var(--math-canvas-bg)"
                  stroke="var(--math-tangent)"
                  strokeWidth={2.2}
                />
                <circle
                  cx={phaseZeroX}
                  cy={kLocalY}
                  r={5.5}
                  fill="var(--math-area)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />

                {/* Initial state marker (f(y0), y0) on phase parabola */}
                <circle
                  cx={phaseInitX}
                  cy={y0LocalY}
                  r={5.5}
                  fill="var(--math-handle-p)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
              </g>

              {/* Phase pane title pill */}
              <rect
                x={8}
                y={8}
                width={106}
                height={24}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={16}
                y={24}
                fontSize="11.5"
                fontWeight="700"
                fill="var(--text-primary)"
              >
                Phase Diagram
              </text>
            </g>

            {/* RIGHT PANE: Solution Curve y(t) */}
            <g transform={`translate(${SOL_X}, ${PANE_Y})`}>
              <rect
                x={0}
                y={0}
                width={SOL_WIDTH}
                height={PANE_HEIGHT}
                rx={6}
                fill="var(--math-canvas-bg)"
                stroke="var(--border-color)"
                strokeWidth={1}
              />

              <g clipPath={`url(#${solClipId})`}>
                <PlotGrid transform={solTransform} xLabel="t" yLabel="y" />

                {/* Faint family trajectories */}
                {familyPaths.map((d, idx) => (
                  <path
                    key={`fam-${idx}`}
                    d={d}
                    fill="none"
                    stroke="var(--math-curve)"
                    strokeWidth={1.3}
                    opacity={0.2}
                  />
                ))}

                {/* Carrying capacity y = K and inflection y = K/2 horizontal lines */}
                <line
                  x1={0}
                  y1={kLocalY}
                  x2={SOL_WIDTH}
                  y2={kLocalY}
                  stroke="var(--math-secant)"
                  strokeWidth={1.8}
                  strokeDasharray="7 5"
                />
                <line
                  x1={0}
                  y1={halfKLocalY}
                  x2={SOL_WIDTH}
                  y2={halfKLocalY}
                  stroke="var(--math-tangent)"
                  strokeWidth={1.4}
                  strokeDasharray="5 4"
                />

                {/* Active solution curve y(t) */}
                <path
                  d={solutionPath}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth="var(--math-curve-width)"
                  style={{ filter: 'var(--math-glow)' }}
                />

                {/* Inflection tangent segment & dot at (t*, K/2) */}
                {inflection.isVisible && inflectSx !== null && (
                  <g>
                    <line
                      x1={solTransform.toScreenX(tanX1)}
                      y1={solTransform.toScreenY(tanY1)}
                      x2={solTransform.toScreenX(tanX2)}
                      y2={solTransform.toScreenY(tanY2)}
                      stroke="var(--math-tangent)"
                      strokeWidth={2}
                      strokeDasharray="4 3"
                    />
                    <circle
                      cx={inflectSx}
                      cy={halfKLocalY}
                      r={6}
                      fill="var(--math-tangent)"
                      stroke="var(--math-handle-ring)"
                      strokeWidth={2.2}
                    />
                    <rect
                      x={clamp(inflectSx + 10, 44, SOL_WIDTH - 156)}
                      y={clamp(halfKLocalY + 10, 38, PANE_HEIGHT - 36)}
                      width={146}
                      height={24}
                      rx={6}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-tangent)"
                      strokeWidth={1.2}
                    />
                    <text
                      x={clamp(inflectSx + 18, 52, SOL_WIDTH - 148)}
                      y={clamp(halfKLocalY + 26, 54, PANE_HEIGHT - 20)}
                      fontSize="11"
                      fontWeight="600"
                      fontFamily="var(--font-mono)"
                      fill="var(--math-tangent)"
                    >
                      Inflection (t*={formatNum(inflection.tInflect!, 2)})
                    </text>
                  </g>
                )}

                {/* K/2 label pill on right side */}
                <g transform={`translate(${SOL_WIDTH - 118}, ${clamp(halfKLocalY - 12, 36, PANE_HEIGHT - 32)})`}>
                  <rect
                    width={110}
                    height={22}
                    rx={5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-tangent)"
                    strokeWidth={1.1}
                  />
                  <text
                    x={55}
                    y={15}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="600"
                    fontFamily="var(--font-mono)"
                    fill="var(--math-tangent)"
                  >
                    K/2 = {formatNum(inflection.yInflect, 2)}
                  </text>
                </g>

                {/* Draggable K handle */}
                <g
                  onPointerDown={handleHandlePointerDown('K')}
                  style={{ cursor: 'ns-resize' }}
                >
                  <circle cx={solKHandleX} cy={kLocalY} r={22} fill="transparent" />
                  <circle
                    cx={solKHandleX}
                    cy={kLocalY}
                    r={7.5}
                    fill="var(--math-handle-q)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2.2}
                  />
                  <rect
                    x={solKHandleX - 102}
                    y={clamp(kLocalY - 26, 36, PANE_HEIGHT - 28)}
                    width={90}
                    height={22}
                    rx={5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-secant)"
                    strokeWidth={1.2}
                  />
                  <text
                    x={solKHandleX - 57}
                    y={clamp(kLocalY - 11, 51, PANE_HEIGHT - 13)}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                    fill="var(--math-secant)"
                  >
                    K = {formatNum(K, 2)}
                  </text>
                </g>

                {/* Draggable y0 handle at t = 0 */}
                <g
                  onPointerDown={handleHandlePointerDown('y0')}
                  style={{ cursor: 'ns-resize' }}
                >
                  <circle cx={solZeroX + 2} cy={y0LocalY} r={24} fill="transparent" />
                  <circle
                    cx={solZeroX + 4}
                    cy={y0LocalY}
                    r={8}
                    fill="var(--math-handle-p)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2.4}
                  />
                  <rect
                    x={44}
                    y={clamp(y0LocalY - 12, 36, PANE_HEIGHT - 30)}
                    width={92}
                    height={24}
                    rx={6}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-handle-p)"
                    strokeWidth={1.3}
                  />
                  <text
                    x={90}
                    y={clamp(y0LocalY + 4, 52, PANE_HEIGHT - 14)}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                    fill="var(--math-handle-p)"
                  >
                    y₀ = {formatNum(y0, 2)}
                  </text>
                </g>
              </g>

              {/* Solution pane title pill */}
              <rect
                x={SOL_WIDTH - 178}
                y={8}
                width={170}
                height={24}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={SOL_WIDTH - 93}
                y={24}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="700"
                fill="var(--text-primary)"
              >
                Solution Curves y(t)
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Active <MathTex tex={String.raw`y(t)`} /> & phase parabola
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            Carrying capacity <MathTex tex={String.raw`K`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Peak growth <MathTex tex={String.raw`y = K/2`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            Positive flow (<MathTex tex={String.raw`dy/dt > 0`} />)
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Initial population y₀</span>
              <span className="mono-val">{formatNum(y0, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={Y0_MIN}
              max={Y0_MAX}
              step={0.05}
              value={y0}
              onChange={(e) => {
                setY0(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Carrying capacity K</span>
              <span className="mono-val">{formatNum(K, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={K_MIN}
              max={K_MAX}
              step={0.1}
              value={K}
              onChange={(e) => {
                setK(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Growth rate r</span>
              <span className="mono-val">{formatNum(r, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={R_MIN}
              max={R_MAX}
              step={0.05}
              value={r}
              onChange={(e) => {
                setR(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Phase Parabola Drives the S-Curve</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Logistic ODE</span>
            <MathTex
              tex={String.raw`\frac{dy}{dt} = ${formatNum(r, 2)}\,y\!\left(1 - \frac{y}{${formatNum(K, 1)}}\right)`}
            />
          </div>
          <div className="readout-row">
            <span>Initial slope</span>
            <MathTex
              tex={String.raw`y'(0) = ${formatNum(initialRate, 2)}`}
            />
          </div>
          <div className="readout-row">
            <span>Peak rate at K/2 = {formatNum(inflection.yInflect, 2)}</span>
            <MathTex
              tex={String.raw`\max\!\left(\frac{dy}{dt}\right) = \frac{rK}{4} = ${formatNum(inflection.maxRate, 2)}`}
            />
          </div>
          <div className="readout-row">
            <span>Inflection time t*</span>
            <span className="mono-val">
              {inflection.tInflect !== null ? formatNum(inflection.tInflect, 2) : 'None (y₀ ≥ K/2)'}
            </span>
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

export default LogisticEquationViz;
