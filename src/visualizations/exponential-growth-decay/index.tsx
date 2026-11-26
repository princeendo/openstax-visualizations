import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  COOLING_K_MAX,
  COOLING_K_MIN,
  COOLING_VIEWPORT,
  GROWTH_VIEWPORT,
  K_MAX,
  K_MIN,
  PROBE_T_MAX,
  PROBE_T_MIN,
  T0_MAX,
  T0_MIN,
  TA_MAX,
  TA_MIN,
  Y0_MAX,
  Y0_MIN,
  buildStepJumps,
  computePeriodT,
  evaluateCooling,
  evaluateGrowthDecay,
  sampleCoolingCurve,
  sampleGrowthDecayCurve,
  sanitizeRateK,
  type ExpGrowthMode,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  mode: ExpGrowthMode;
  k: number;
  y0?: number;
  T0?: number;
  Ta?: number;
  tProbe?: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'half-life-decay',
    title: '1. Constant half-life spacing (k < 0)',
    description:
      'With k = −0.35 and y₀ = 4.0, every T = ln(2)/0.35 ≈ 1.98 time units multiplies the remaining amount by exactly ½.',
    mode: 'growth-decay',
    k: -0.35,
    y0: 4.0,
  },
  {
    id: 'doubling-explosion',
    title: '2. Doubling k cuts doubling time in half',
    description:
      'At k = 0.50 (double k = 0.25), doubling time T shrinks from 2.77 to 1.39—packing twice as many ×2 steps into the same span!',
    mode: 'growth-decay',
    k: 0.5,
    y0: 0.75,
  },
  {
    id: 'newton-cooling',
    title: '3. Newton cooling hugs Tₐ asymptotically',
    description:
      'Hot coffee at T₀ = 92° in a Tₐ = 22° room cools fastest at first when the gap (T − Tₐ) is huge, then flattens smoothly onto Tₐ.',
    mode: 'cooling',
    k: 0.34,
    T0: 92,
    Ta: 22,
    tProbe: 1.8,
  },
];

export function ExponentialGrowthDecayViz() {
  const [mode, setMode] = useState<ExpGrowthMode>('growth-decay');

  // Mode 1: Population / Radioactive Decay
  const [rateK, setRateK] = useState<number>(-0.35);
  const [y0, setY0] = useState<number>(4.0);

  // Mode 2: Newton's Law of Cooling
  const [T0, setT0] = useState<number>(92);
  const [Ta, setTa] = useState<number>(22);
  const [coolingK, setCoolingK] = useState<number>(0.34);
  const [tProbe, setTProbe] = useState<number>(1.8);

  const [dragging, setDragging] = useState<'y0' | 'period' | 'T0' | 'Ta' | 'probe' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('half-life-decay');

  const svgRef = useRef<SVGSVGElement | null>(null);

  const viewport = mode === 'growth-decay' ? GROWTH_VIEWPORT : COOLING_VIEWPORT;
  const transform = useMemo(
    () => createPlotTransform(viewport, SVG_WIDTH, SVG_HEIGHT),
    [viewport],
  );

  // Growth/Decay memos
  const safeK = useMemo(() => sanitizeRateK(rateK), [rateK]);
  const periodT = useMemo(() => computePeriodT(safeK), [safeK]);
  const stepData = useMemo(
    () => buildStepJumps(y0, safeK, GROWTH_VIEWPORT.xMax, GROWTH_VIEWPORT.yMax),
    [y0, safeK],
  );
  const growthPath = useMemo(() => {
    const pts = sampleGrowthDecayCurve(y0, safeK, 0, GROWTH_VIEWPORT.xMax, 240);
    return buildPolylinePath(pts, transform);
  }, [y0, safeK, transform]);

  // Cooling memos
  const coolingEval = useMemo(
    () => evaluateCooling(T0, Ta, coolingK, tProbe),
    [T0, Ta, coolingK, tProbe],
  );
  const coolingPath = useMemo(() => {
    const pts = sampleCoolingCurve(T0, Ta, coolingK, 0, COOLING_VIEWPORT.xMax, 240);
    return buildPolylinePath(pts, transform);
  }, [T0, Ta, coolingK, transform]);

  const coolingGapPolygon = useMemo(() => {
    const steps = 100;
    const pts: string[] = [];
    const taSy = transform.toScreenY(Ta);
    pts.push(`${transform.toScreenX(0).toFixed(2)},${taSy.toFixed(2)}`);
    for (let i = 0; i <= steps; i += 1) {
      const t = (i / steps) * 10;
      const temp = evaluateCooling(T0, Ta, coolingK, t).temp;
      pts.push(`${transform.toScreenX(t).toFixed(2)},${transform.toScreenY(temp).toFixed(2)}`);
    }
    pts.push(`${transform.toScreenX(10).toFixed(2)},${taSy.toFixed(2)}`);
    return pts.join(' ');
  }, [T0, Ta, coolingK, transform]);

  const toWorldCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { wx: 0, wy: 0 };
    const rect = svg.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH);
    const sy = clamp(((clientY - rect.top) / rect.height) * SVG_HEIGHT, 0, SVG_HEIGHT);
    return { wx: transform.toWorldX(sx), wy: transform.toWorldY(sy) };
  };

  const handleHandlePointerDown =
    (which: 'y0' | 'period' | 'T0' | 'Ta' | 'probe') =>
    (event: React.PointerEvent<SVGGElement>) => {
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(which);
      setActivePromptId('');
    };

  const handleSvgPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    const { wx, wy } = toWorldCoords(event.clientX, event.clientY);
    event.currentTarget.setPointerCapture(event.pointerId);
    setActivePromptId('');

    if (mode === 'growth-decay') {
      if (wx < 1.1) {
        setDragging('y0');
        setY0(clamp(wy, Y0_MIN, Y0_MAX));
      } else {
        setDragging('period');
        const targetT = clamp(wx, Math.LN2 / K_MAX, 9.6);
        const sign = safeK >= 0 ? 1 : -1;
        setRateK(sanitizeRateK(sign * (Math.LN2 / targetT), safeK));
      }
    } else {
      if (wx < 0.75) {
        setDragging('T0');
        setT0(clamp(wy, T0_MIN, T0_MAX));
      } else if (wx > 8.2) {
        setDragging('Ta');
        setTa(clamp(wy, TA_MIN, TA_MAX));
      } else {
        setDragging('probe');
        setTProbe(clamp(wx, PROBE_T_MIN, PROBE_T_MAX));
      }
    }
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const { wx, wy } = toWorldCoords(event.clientX, event.clientY);

    if (dragging === 'y0') {
      setY0(clamp(wy, Y0_MIN, Y0_MAX));
    } else if (dragging === 'period') {
      const targetT = clamp(wx, Math.LN2 / K_MAX, 9.8);
      const sign = safeK >= 0 ? 1 : -1;
      setRateK(sanitizeRateK(sign * (Math.LN2 / targetT), safeK));
    } else if (dragging === 'T0') {
      setT0(clamp(wy, T0_MIN, T0_MAX));
    } else if (dragging === 'Ta') {
      setTa(clamp(wy, TA_MIN, TA_MAX));
    } else if (dragging === 'probe') {
      setTProbe(clamp(wx, PROBE_T_MIN, PROBE_T_MAX));
    }
  };

  const handleSvgPointerUp = () => {
    setDragging(null);
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setMode(prompt.mode);
    if (prompt.mode === 'growth-decay') {
      setRateK(prompt.k);
      if (prompt.y0 !== undefined) setY0(prompt.y0);
    } else {
      setCoolingK(prompt.k);
      if (prompt.T0 !== undefined) setT0(prompt.T0);
      if (prompt.Ta !== undefined) setTa(prompt.Ta);
      if (prompt.tProbe !== undefined) setTProbe(prompt.tProbe);
    }
    setActivePromptId(prompt.id);
  };

  const isGrowth = safeK > 0;
  const zeroX = transform.toScreenX(0);
  const zeroY = transform.toScreenY(0);

  // Period handle coordinates in Growth/Decay mode
  const periodHandleT = clamp(periodT, 0.5, 9.7);
  const periodHandleYVal = evaluateGrowthDecay(y0, safeK, periodHandleT).y;
  const periodHandleSx = transform.toScreenX(periodHandleT);
  const periodHandleSy = clamp(transform.toScreenY(periodHandleYVal), 28, zeroY - 12);

  // Cooling coordinates
  const taSy = transform.toScreenY(Ta);
  const t0Sy = transform.toScreenY(T0);
  const probeSx = transform.toScreenX(tProbe);
  const probeSy = transform.toScreenY(coolingEval.temp);
  const tangentHalfSpan = 1.35;
  const tanT1 = Math.max(0, tProbe - tangentHalfSpan);
  const tanT2 = Math.min(10, tProbe + tangentHalfSpan);
  const tanY1 = coolingEval.temp + coolingEval.rate * (tanT1 - tProbe);
  const tanY2 = coolingEval.temp + coolingEval.rate * (tanT2 - tProbe);

  const intuitionMessage = useMemo(() => {
    if (mode === 'growth-decay') {
      if (isGrowth) {
        return `Every T = ${formatNum(periodT, 2)} time units multiplies y(t) by exactly 2. Notice how the steps stay evenly spaced horizontally while vertical jumps double!`;
      }
      return `With k = ${formatNum(safeK, 2)} < 0, every half-life T = ${formatNum(periodT, 2)} cuts the quantity by exactly ½—decaying smoothly toward 0 without ever reaching it.`;
    }
    const direction = T0 >= Ta ? 'cools down toward' : 'warms up toward';
    return `At t = ${formatNum(tProbe, 2)}, the temperature gap is (T − Tₐ) = ${formatNum(coolingEval.gap, 1)}°, driving a slope of −k(T − Tₐ) = ${formatNum(coolingEval.rate, 2)}°/min as T ${direction} Tₐ = ${formatNum(Ta, 0)}°.`;
  }, [mode, isGrowth, periodT, safeK, T0, Ta, tProbe, coolingEval.gap, coolingEval.rate]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose exponential model">
            <button
              type="button"
              className={`btn btn-sm ${mode === 'growth-decay' ? 'is-selected' : ''}`}
              onClick={() => {
                setMode('growth-decay');
                setActivePromptId('');
              }}
            >
              Growth &amp; Half-Life
            </button>
            <button
              type="button"
              className={`btn btn-sm ${mode === 'cooling' ? 'is-selected' : ''}`}
              onClick={() => {
                setMode('cooling');
                setActivePromptId('');
              }}
            >
              Newton&apos;s Law of Cooling
            </button>
          </div>

          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            {mode === 'growth-decay' && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setRateK((prev) => -sanitizeRateK(prev));
                  setActivePromptId('');
                }}
              >
                Flip to {isGrowth ? 'Decay (k < 0)' : 'Growth (k > 0)'}
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                if (mode === 'growth-decay') {
                  setRateK(-0.35);
                  setY0(4.0);
                  setActivePromptId('half-life-decay');
                } else {
                  setT0(92);
                  setTa(22);
                  setCoolingK(0.34);
                  setTProbe(1.8);
                  setActivePromptId('newton-cooling');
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
            role="img"
            aria-label="Exponential growth, half-life, and Newton's law of cooling explorer"
          >
            <PlotGrid
              transform={transform}
              xLabel="t"
              yLabel={mode === 'growth-decay' ? 'y' : 'T (°)'}
            />

            {mode === 'growth-decay' ? (
              <>
                {/* Evenly spaced T markers */}
                {stepData.markers.map((m, idx) => {
                  const sx = transform.toScreenX(m.t);
                  const sy = transform.toScreenY(m.y);
                  if (sy < -10) return null;
                  return (
                    <g key={`marker-${idx}`}>
                      <line
                        x1={sx}
                        y1={zeroY}
                        x2={sx}
                        y2={Math.max(0, sy)}
                        stroke="var(--math-area)"
                        strokeWidth={1.3}
                        strokeDasharray="4 4"
                        opacity={0.7}
                      />
                      <circle
                        cx={sx}
                        cy={sy}
                        r={4.5}
                        fill="var(--math-curve)"
                        stroke="var(--math-handle-ring)"
                        strokeWidth={1.6}
                      />
                      {idx > 0 && idx <= 5 && (
                        <g>
                          <rect
                            x={sx - 20}
                            y={zeroY + 6}
                            width={40}
                            height={18}
                            rx={4}
                            fill="var(--math-callout-bg)"
                            stroke="var(--math-callout-border)"
                            strokeWidth={0.9}
                          />
                          <text
                            x={sx}
                            y={zeroY + 18}
                            textAnchor="middle"
                            fontSize="10.5"
                            fontWeight="600"
                            fontFamily="var(--font-mono)"
                            fill="var(--math-area)"
                          >
                            {idx === 1 ? 'T' : `${idx}T`}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}

                {/* Constant multiplier staircase jumps */}
                {stepData.jumps.map((jump) => {
                  const x1 = transform.toScreenX(jump.tStart);
                  const x2 = transform.toScreenX(jump.tEnd);
                  const y1 = transform.toScreenY(jump.yStart);
                  const y2 = transform.toScreenY(jump.yEnd);
                  const stepColor = isGrowth ? 'var(--math-secant)' : 'var(--math-area)';
                  const dyPx = Math.abs(y2 - y1);
                  const midY = (y1 + y2) / 2;

                  return (
                    <g key={`jump-${jump.stepIndex}`}>
                      <line
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y1}
                        stroke={stepColor}
                        strokeWidth={1.5}
                        strokeDasharray="4 3"
                      />
                      <line
                        x1={x2}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke={stepColor}
                        strokeWidth={2.2}
                      />
                      {dyPx > 26 && jump.stepIndex < 4 && (
                        <g>
                          <rect
                            x={clamp(x2 + 6, 8, SVG_WIDTH - 48)}
                            y={clamp(midY - 10, 8, SVG_HEIGHT - 28)}
                            width={38}
                            height={19}
                            rx={4}
                            fill="var(--math-callout-bg)"
                            stroke={stepColor}
                            strokeWidth={1}
                          />
                          <text
                            x={clamp(x2 + 6, 8, SVG_WIDTH - 48) + 19}
                            y={clamp(midY - 10, 8, SVG_HEIGHT - 28) + 13}
                            textAnchor="middle"
                            fontSize="11"
                            fontWeight="700"
                            fontFamily="var(--font-mono)"
                            fill={stepColor}
                          >
                            {isGrowth ? '×2' : '×½'}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}

                {/* Main exponential curve */}
                <path
                  d={growthPath}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth="var(--math-curve-width)"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ filter: 'var(--math-glow)' }}
                />

                {/* Draggable y0 handle on y-axis */}
                <g
                  onPointerDown={handleHandlePointerDown('y0')}
                  style={{ cursor: dragging === 'y0' ? 'grabbing' : 'grab' }}
                  role="slider"
                  aria-label="Drag initial amount y0 along the vertical axis"
                  aria-valuemin={Y0_MIN}
                  aria-valuemax={Y0_MAX}
                  aria-valuenow={Number(y0.toFixed(2))}
                >
                  <circle cx={zeroX} cy={transform.toScreenY(y0)} r={22} fill="transparent" />
                  <circle
                    cx={zeroX}
                    cy={transform.toScreenY(y0)}
                    r={8.5}
                    fill="var(--math-handle-p)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2.6}
                  />
                  <rect
                    x={zeroX + 12}
                    y={clamp(transform.toScreenY(y0) - 11, 10, SVG_HEIGHT - 30)}
                    width={92}
                    height={22}
                    rx={5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-handle-p)"
                    strokeWidth={1.2}
                  />
                  <text
                    x={zeroX + 58}
                    y={clamp(transform.toScreenY(y0) - 11, 10, SVG_HEIGHT - 30) + 15}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                    fill="var(--math-handle-p)"
                  >
                    y₀ = {formatNum(y0, 2)}
                  </text>
                </g>

                {/* Draggable first doubling/half-life handle at t = T */}
                {periodT <= 9.7 && (
                  <g
                    onPointerDown={handleHandlePointerDown('period')}
                    style={{ cursor: dragging === 'period' ? 'grabbing' : 'grab' }}
                    role="slider"
                    aria-label="Drag period T to change rate k"
                    aria-valuemin={0.86}
                    aria-valuemax={9.8}
                    aria-valuenow={Number(periodT.toFixed(2))}
                  >
                    <circle cx={periodHandleSx} cy={periodHandleSy} r={22} fill="transparent" />
                    <circle
                      cx={periodHandleSx}
                      cy={periodHandleSy}
                      r={8}
                      fill="var(--math-handle-q)"
                      stroke="var(--math-handle-ring)"
                      strokeWidth={2.5}
                    />
                    <rect
                      x={clamp(periodHandleSx - 52, zeroX + 110, SVG_WIDTH - 116)}
                      y={clamp(periodHandleSy - 34, 12, SVG_HEIGHT - 32)}
                      width={106}
                      height={22}
                      rx={5}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-handle-q)"
                      strokeWidth={1.2}
                    />
                    <text
                      x={clamp(periodHandleSx - 52, zeroX + 110, SVG_WIDTH - 116) + 53}
                      y={clamp(periodHandleSy - 34, 12, SVG_HEIGHT - 32) + 15}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                      fill="var(--math-handle-q)"
                    >
                      T = {formatNum(periodT, 2)}
                    </text>
                  </g>
                )}
              </>
            ) : (
              <>
                {/* Shaded gap between T(t) and Ta */}
                <polygon
                  points={coolingGapPolygon}
                  fill="var(--math-area)"
                  fillOpacity={0.13}
                />

                {/* Ambient asymptote line T = Ta */}
                <line
                  x1={0}
                  y1={taSy}
                  x2={SVG_WIDTH}
                  y2={taSy}
                  stroke="var(--math-tangent)"
                  strokeWidth={2.2}
                  strokeDasharray="8 5"
                />

                {/* Gap indicator bar at tProbe */}
                <line
                  x1={probeSx}
                  y1={taSy}
                  x2={probeSx}
                  y2={probeSy}
                  stroke="var(--math-secant)"
                  strokeWidth={2.8}
                />
                <circle
                  cx={probeSx}
                  cy={taSy}
                  r={4}
                  fill="var(--math-tangent)"
                />

                {/* Tangent line at tProbe */}
                <line
                  x1={transform.toScreenX(tanT1)}
                  y1={transform.toScreenY(tanY1)}
                  x2={transform.toScreenX(tanT2)}
                  y2={transform.toScreenY(tanY2)}
                  stroke="var(--math-secant)"
                  strokeWidth={2}
                  strokeDasharray="6 4"
                />

                {/* Cooling curve T(t) */}
                <path
                  d={coolingPath}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth="var(--math-curve-width)"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ filter: 'var(--math-glow)' }}
                />

                {/* Draggable T0 handle on y-axis */}
                <g
                  onPointerDown={handleHandlePointerDown('T0')}
                  style={{ cursor: dragging === 'T0' ? 'grabbing' : 'grab' }}
                  role="slider"
                  aria-label="Drag initial temperature T0"
                  aria-valuemin={T0_MIN}
                  aria-valuemax={T0_MAX}
                  aria-valuenow={Number(T0.toFixed(1))}
                >
                  <circle cx={zeroX} cy={t0Sy} r={22} fill="transparent" />
                  <circle
                    cx={zeroX}
                    cy={t0Sy}
                    r={8.5}
                    fill="var(--math-handle-p)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2.6}
                  />
                  <rect
                    x={zeroX + 12}
                    y={clamp(t0Sy - 11, 10, SVG_HEIGHT - 30)}
                    width={96}
                    height={22}
                    rx={5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-handle-p)"
                    strokeWidth={1.2}
                  />
                  <text
                    x={zeroX + 60}
                    y={clamp(t0Sy - 11, 10, SVG_HEIGHT - 30) + 15}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                    fill="var(--math-handle-p)"
                  >
                    T₀ = {formatNum(T0, 0)}°
                  </text>
                </g>

                {/* Draggable probe point on cooling curve */}
                <g
                  onPointerDown={handleHandlePointerDown('probe')}
                  style={{ cursor: dragging === 'probe' ? 'grabbing' : 'grab' }}
                  role="slider"
                  aria-label="Drag time probe along the cooling curve"
                  aria-valuemin={PROBE_T_MIN}
                  aria-valuemax={PROBE_T_MAX}
                  aria-valuenow={Number(tProbe.toFixed(2))}
                >
                  <circle cx={probeSx} cy={probeSy} r={22} fill="transparent" />
                  <circle
                    cx={probeSx}
                    cy={probeSy}
                    r={8}
                    fill="var(--math-secant)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2.4}
                  />
                  <rect
                    x={clamp(probeSx + 12, 118, SVG_WIDTH - 156)}
                    y={clamp(
                      T0 >= Ta ? probeSy - 30 : probeSy + 10,
                      10,
                      SVG_HEIGHT - 32,
                    )}
                    width={142}
                    height={22}
                    rx={5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-secant)"
                    strokeWidth={1.2}
                  />
                  <text
                    x={clamp(probeSx + 12, 118, SVG_WIDTH - 156) + 71}
                    y={
                      clamp(
                        T0 >= Ta ? probeSy - 30 : probeSy + 10,
                        10,
                        SVG_HEIGHT - 32,
                      ) + 15
                    }
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                    fill="var(--math-secant)"
                  >
                    gap = {formatNum(coolingEval.gap, 1)}°
                  </text>
                </g>

                {/* Draggable Ta ambient handle on right side */}
                <g
                  onPointerDown={handleHandlePointerDown('Ta')}
                  style={{ cursor: dragging === 'Ta' ? 'grabbing' : 'grab' }}
                  role="slider"
                  aria-label="Drag ambient temperature Ta"
                  aria-valuemin={TA_MIN}
                  aria-valuemax={TA_MAX}
                  aria-valuenow={Number(Ta.toFixed(1))}
                >
                  <circle
                    cx={transform.toScreenX(9.35)}
                    cy={taSy}
                    r={22}
                    fill="transparent"
                  />
                  <circle
                    cx={transform.toScreenX(9.35)}
                    cy={taSy}
                    r={8.5}
                    fill="var(--math-tangent)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2.6}
                  />
                  <rect
                    x={transform.toScreenX(9.35) - 108}
                    y={clamp(taSy - 11, 10, SVG_HEIGHT - 30)}
                    width={96}
                    height={22}
                    rx={5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-tangent)"
                    strokeWidth={1.2}
                  />
                  <text
                    x={transform.toScreenX(9.35) - 60}
                    y={clamp(taSy - 11, 10, SVG_HEIGHT - 30) + 15}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                    fill="var(--math-tangent)"
                  >
                    Tₐ = {formatNum(Ta, 0)}°
                  </text>
                </g>
              </>
            )}
          </svg>
        </div>

        <div className="viz-legend">
          {mode === 'growth-decay' ? (
            <>
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
                <MathTex tex={String.raw`y(t) = y_0 e^{kt}`} />
              </span>
              <span className="legend-item">
                <span
                  className="legend-swatch"
                  style={{
                    background: isGrowth ? 'var(--math-secant)' : 'var(--math-area)',
                  }}
                />
                <span>
                  {isGrowth ? 'Doubling steps (×2)' : 'Half-life steps (×½)'} at{' '}
                  <MathTex tex={String.raw`T = \frac{\ln 2}{|k|}`} />
                </span>
              </span>
            </>
          ) : (
            <>
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
                <MathTex tex={String.raw`T(t) = T_a + (T_0 - T_a)e^{-kt}`} />
              </span>
              <span className="legend-item">
                <span
                  className="legend-swatch"
                  style={{
                    background:
                      'repeating-linear-gradient(90deg, var(--math-tangent) 0 5px, transparent 5px 8px)',
                  }}
                />
                <span>
                  Ambient <MathTex tex={String.raw`T_a`} />
                </span>
              </span>
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
                <span>
                  Gap <MathTex tex={String.raw`T - T_a`} /> &amp; tangent slope
                </span>
              </span>
            </>
          )}
        </div>

        {mode === 'growth-decay' ? (
          <div
            className="viz-controls-row"
            style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}
          >
            <label className="control-field">
              <div className="control-label-row">
                <span>Rate constant k (k ≠ 0)</span>
                <span className="mono-val">k = {formatNum(safeK, 2)}</span>
              </div>
              <input
                className="range-slider"
                type="range"
                min={K_MIN}
                max={K_MAX}
                step={0.01}
                value={safeK}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setRateK(sanitizeRateK(val, safeK));
                  setActivePromptId('');
                }}
              />
            </label>

            <label className="control-field">
              <div className="control-label-row">
                <span>Initial value y₀</span>
                <span className="mono-val">y₀ = {formatNum(y0, 2)}</span>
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
          </div>
        ) : (
          <div className="viz-controls-row">
            <label className="control-field">
              <div className="control-label-row">
                <span>Initial temp T₀</span>
                <span className="mono-val">T₀ = {formatNum(T0, 0)}°</span>
              </div>
              <input
                className="range-slider"
                type="range"
                min={T0_MIN}
                max={T0_MAX}
                step={1}
                value={T0}
                onChange={(e) => {
                  setT0(Number(e.target.value));
                  setActivePromptId('');
                }}
              />
            </label>

            <label className="control-field">
              <div className="control-label-row">
                <span>Ambient temp Tₐ</span>
                <span className="mono-val">Tₐ = {formatNum(Ta, 0)}°</span>
              </div>
              <input
                className="range-slider"
                type="range"
                min={TA_MIN}
                max={TA_MAX}
                step={1}
                value={Ta}
                onChange={(e) => {
                  setTa(Number(e.target.value));
                  setActivePromptId('');
                }}
              />
            </label>

            <label className="control-field">
              <div className="control-label-row">
                <span>Cooling rate k</span>
                <span className="mono-val">k = {formatNum(coolingK, 2)}</span>
              </div>
              <input
                className="range-slider"
                type="range"
                min={COOLING_K_MIN}
                max={COOLING_K_MAX}
                step={0.01}
                value={coolingK}
                onChange={(e) => {
                  setCoolingK(Number(e.target.value));
                  setActivePromptId('');
                }}
              />
            </label>
          </div>
        )}
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">
            {mode === 'growth-decay'
              ? isGrowth
                ? 'Constant Doubling Time'
                : 'Constant Half-Life'
              : "Newton's Law of Cooling"}
          </h2>
        </div>

        <div className="math-readout-box">
          {mode === 'growth-decay' ? (
            <>
              <div className="readout-row">
                <span>Model</span>
                <MathTex
                  tex={String.raw`y(t) = ${formatNum(y0, 2)}\,e^{${formatNum(safeK, 2)}t}`}
                />
              </div>
              <div className="readout-row">
                <span>Rate law</span>
                <MathTex
                  tex={String.raw`\frac{dy}{dt} = ${formatNum(safeK, 2)}\,y`}
                />
              </div>
              <div className="readout-row">
                <span>{isGrowth ? 'Doubling time' : 'Half-life'}</span>
                <MathTex
                  tex={String.raw`T = \frac{\ln 2}{|k|} = \frac{0.693}{${formatNum(Math.abs(safeK), 2)}} = ${formatNum(periodT, 2)}`}
                />
              </div>
              <div className="readout-row">
                <span>After 2 periods</span>
                <MathTex
                  tex={
                    isGrowth
                      ? String.raw`y(2T) = 4y_0 = ${formatNum(4 * y0, 2)}`
                      : String.raw`y(2T) = \tfrac{1}{4}y_0 = ${formatNum(0.25 * y0, 2)}`
                  }
                />
              </div>
            </>
          ) : (
            <>
              <div className="readout-row">
                <span>Temperature at t</span>
                <MathTex
                  tex={String.raw`T(${formatNum(tProbe, 2)}) = ${formatNum(coolingEval.temp, 1)}^\circ`}
                />
              </div>
              <div className="readout-row">
                <span>Gap from ambient</span>
                <MathTex
                  tex={String.raw`T - T_a = ${formatNum(coolingEval.gap, 1)}^\circ`}
                />
              </div>
              <div className="readout-row">
                <span>Cooling rate</span>
                <MathTex
                  tex={String.raw`\frac{dT}{dt} = -k(T - T_a) = ${formatNum(coolingEval.rate, 2)}^\circ/\text{min}`}
                />
              </div>
              <div className="readout-row">
                <span>Gap half-time</span>
                <MathTex
                  tex={String.raw`T_{1/2} = \frac{\ln 2}{k} = ${formatNum(coolingEval.halfGapTime, 2)}\text{ min}`}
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

export default ExponentialGrowthDecayViz;
