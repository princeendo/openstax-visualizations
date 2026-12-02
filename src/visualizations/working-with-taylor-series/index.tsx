import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  INTEGRAL_MAX_TERMS,
  INTEGRAL_MIN_TERMS,
  INTEGRAL_X_MAX,
  INTEGRAL_X_MIN,
  TOLERANCE_EPS_MAX,
  TOLERANCE_EPS_MIN,
  TOLERANCE_MAX_N,
  TOLERANCE_M_MAX,
  TOLERANCE_M_MIN,
  type NonElemIntegralId,
  type ToleranceFnId,
  type WorkingTaylorMode,
  evalExactIntegral,
  evalIntegralTaylor,
  evalIntegrandTaylor,
  evalNonElemIntegrand,
  evaluateToleranceDesign,
  getIntegralViewports,
  getTolerancePlotViewport,
  sampleErrorCurves,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;
const SUBPLOT_HEIGHT = 240;
const TOP_PLOT_Y = 14;
const BOT_PLOT_Y = 294;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  mode: WorkingTaylorMode;
  fnId?: ToleranceFnId;
  m?: number;
  epsilon?: number;
  manualN?: number | null;
  integralId?: NonElemIntegralId;
  terms?: number;
  x?: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'sine-tolerance',
    title: '1. How small n suffices for sin(x) on [-1, 1]',
    description:
      'Set ε = 0.005 on [-1, 1] for sin(x). Degree n = 5 already keeps the error under 0.00020 everywhere, whereas n = 4 (same as n = 3) breaches 0.005 near x = ±1.',
    mode: 'tolerance',
    fnId: 'sine',
    m: 1.0,
    epsilon: 0.005,
    manualN: null,
  },
  {
    id: 'expand-m-exp',
    title: '2. Expanding M forces higher degree n',
    description:
      'On e^x with ε = 0.01, widening M to 2.5 makes the Lagrange bound e^M · M^(n+1)/(n+1)! jump sharply—forcing a much larger polynomial degree.',
    mode: 'tolerance',
    fnId: 'exp',
    m: 2.5,
    epsilon: 0.01,
    manualN: null,
  },
  {
    id: 'gaussian-integral',
    title: '3. Integrating e^(-t²) term-by-term',
    description:
      'No elementary formula exists for ∫₀ˣ e^(-t²) dt, yet integrating just 4 Taylor terms reproduces the bell-curve area accurately out to x = 1.5.',
    mode: 'integrals',
    integralId: 'gaussian',
    terms: 4,
    x: 1.5,
  },
];

function epsToSlider(eps: number): number {
  const minLog = Math.log10(TOLERANCE_EPS_MIN);
  const maxLog = Math.log10(TOLERANCE_EPS_MAX);
  return ((Math.log10(clamp(eps, TOLERANCE_EPS_MIN, TOLERANCE_EPS_MAX)) - minLog) / (maxLog - minLog)) * 100;
}

function sliderToEps(val: number): number {
  const minLog = Math.log10(TOLERANCE_EPS_MIN);
  const maxLog = Math.log10(TOLERANCE_EPS_MAX);
  const logVal = minLog + (clamp(val, 0, 100) / 100) * (maxLog - minLog);
  return Number(Math.pow(10, logVal).toPrecision(2));
}

export function WorkingWithTaylorSeriesViz() {
  const [mode, setMode] = useState<WorkingTaylorMode>('tolerance');

  // Mode 1: Tolerance Designer state
  const [fnId, setFnId] = useState<ToleranceFnId>('sine');
  const [m, setM] = useState<number>(1.0);
  const [epsilon, setEpsilon] = useState<number>(0.005);
  const [manualN, setManualN] = useState<number | null>(null);

  // Mode 2: Non-elementary integrals state
  const [integralId, setIntegralId] = useState<NonElemIntegralId>('gaussian');
  const [terms, setTerms] = useState<number>(4);
  const [integralX, setIntegralX] = useState<number>(1.5);

  const [dragging, setDragging] = useState<'m' | 'eps' | 'intX' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);

  // --- Mode 1 computations ---
  const tolEval = useMemo(
    () => evaluateToleranceDesign(fnId, m, epsilon, manualN),
    [fnId, m, epsilon, manualN],
  );

  const tolViewport = useMemo(
    () => getTolerancePlotViewport(tolEval.epsilon),
    [tolEval.epsilon],
  );

  const tolTransform = useMemo(
    () => createPlotTransform(tolViewport, SVG_WIDTH, SVG_HEIGHT),
    [tolViewport],
  );

  const tolCurves = useMemo(() => {
    const active = sampleErrorCurves(fnId, tolEval.activeN, tolViewport.xMin, tolViewport.xMax, 260);
    const prev =
      tolEval.activeN > 0
        ? sampleErrorCurves(fnId, tolEval.activeN - 1, tolViewport.xMin, tolViewport.xMax, 260)
        : null;
    return {
      absPath: buildPolylinePath(active.absPoints, tolTransform),
      signedPath: buildPolylinePath(active.signedPoints, tolTransform),
      prevAbsPath: prev ? buildPolylinePath(prev.absPoints, tolTransform) : '',
    };
  }, [fnId, tolEval.activeN, tolViewport, tolTransform]);

  // --- Mode 2 computations ---
  const intViewports = useMemo(() => getIntegralViewports(integralId), [integralId]);

  const topTransform = useMemo(
    () => createPlotTransform(intViewports.integrand, SVG_WIDTH, SUBPLOT_HEIGHT),
    [intViewports.integrand],
  );

  const botTransform = useMemo(
    () => createPlotTransform(intViewports.integral, SVG_WIDTH, SUBPLOT_HEIGHT),
    [intViewports.integral],
  );

  const intPaths = useMemo(() => {
    const samples = 220;
    const { xMin, xMax } = intViewports.integrand;
    const gPts: Array<{ x: number; y: number }> = [];
    const tPts: Array<{ x: number; y: number }> = [];
    const exactIntPts: Array<{ x: number; y: number }> = [];
    const taylorIntPts: Array<{ x: number; y: number }> = [];

    for (let i = 0; i <= samples; i++) {
      const t = xMin + ((xMax - xMin) * i) / samples;
      gPts.push({ x: t, y: evalNonElemIntegrand(integralId, t) });
      const tv = evalIntegrandTaylor(integralId, terms, t);
      tPts.push({ x: t, y: Math.abs(tv) > 20 ? Number.NaN : tv });
      exactIntPts.push({ x: t, y: evalExactIntegral(integralId, t) });
      const iv = evalIntegralTaylor(integralId, terms, t);
      taylorIntPts.push({ x: t, y: Math.abs(iv) > 20 ? Number.NaN : iv });
    }

    // Area polygon under integrand between 0 and integralX
    const areaSteps = 80;
    const polyPts: string[] = [];
    const y0 = topTransform.toScreenY(0);
    polyPts.push(`${topTransform.toScreenX(0).toFixed(2)},${y0.toFixed(2)}`);
    for (let i = 0; i <= areaSteps; i++) {
      const t = (integralX * i) / areaSteps;
      const sx = topTransform.toScreenX(t);
      const sy = topTransform.toScreenY(evalNonElemIntegrand(integralId, t));
      polyPts.push(`${sx.toFixed(2)},${sy.toFixed(2)}`);
    }
    polyPts.push(`${topTransform.toScreenX(integralX).toFixed(2)},${y0.toFixed(2)}`);

    return {
      gPath: buildPolylinePath(gPts, topTransform),
      tPath: buildPolylinePath(tPts, topTransform),
      exactIntPath: buildPolylinePath(exactIntPts, botTransform),
      taylorIntPath: buildPolylinePath(taylorIntPts, botTransform),
      areaPolygon: polyPts.join(' '),
    };
  }, [integralId, terms, integralX, intViewports, topTransform, botTransform]);

  const exactIntAtX = useMemo(
    () => evalExactIntegral(integralId, integralX),
    [integralId, integralX],
  );
  const taylorIntAtX = useMemo(
    () => evalIntegralTaylor(integralId, terms, integralX),
    [integralId, terms, integralX],
  );
  const integralError = Math.abs(exactIntAtX - taylorIntAtX);

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setMode(prompt.mode);
    if (prompt.mode === 'tolerance') {
      if (prompt.fnId) setFnId(prompt.fnId);
      if (prompt.m !== undefined) setM(prompt.m);
      if (prompt.epsilon !== undefined) setEpsilon(prompt.epsilon);
      setManualN(prompt.manualN ?? null);
    } else {
      if (prompt.integralId) setIntegralId(prompt.integralId);
      if (prompt.terms !== undefined) setTerms(prompt.terms);
      if (prompt.x !== undefined) setIntegralX(prompt.x);
    }
    setActivePromptId(prompt.id);
  };

  const toSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { sx: 0, sy: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      sx: ((clientX - rect.left) / rect.width) * SVG_WIDTH,
      sy: ((clientY - rect.top) / rect.height) * SVG_HEIGHT,
    };
  };

  const handlePointerDown =
    (which: 'm' | 'eps' | 'intX') => (event: React.PointerEvent<SVGGElement>) => {
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(which);
      setActivePromptId('');
    };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const { sx, sy } = toSvgCoords(event.clientX, event.clientY);
    if (dragging === 'm') {
      const wx = Math.abs(tolTransform.toWorldX(sx));
      setM(clamp(Math.round(wx * 20) / 20, TOLERANCE_M_MIN, TOLERANCE_M_MAX));
    } else if (dragging === 'eps') {
      const wy = Math.abs(tolTransform.toWorldY(sy));
      setEpsilon(clamp(Number(wy.toPrecision(2)), TOLERANCE_EPS_MIN, TOLERANCE_EPS_MAX));
    } else if (dragging === 'intX') {
      const wx = botTransform.toWorldX(sx);
      setIntegralX(clamp(Math.round(wx * 20) / 20, INTEGRAL_X_MIN, INTEGRAL_X_MAX));
    }
  };

  const handleSvgPointerUp = () => setDragging(null);

  // Mode 1 screen coordinates
  const mRightSx = tolTransform.toScreenX(tolEval.m);
  const mLeftSx = tolTransform.toScreenX(-tolEval.m);
  const epsTopSy = tolTransform.toScreenY(tolEval.epsilon);
  const epsBotSy = tolTransform.toScreenY(-tolEval.epsilon);
  const zeroYSx = tolTransform.toScreenX(0);
  const zeroYSy = tolTransform.toScreenY(0);

  // Mode 2 screen coordinates
  const intXTopSx = topTransform.toScreenX(integralX);
  const intXBotSx = botTransform.toScreenX(integralX);
  const exactIntSy = botTransform.toScreenY(exactIntAtX);
  const taylorIntSy = botTransform.toScreenY(
    clamp(taylorIntAtX, intViewports.integral.yMin - 1, intViewports.integral.yMax + 1),
  );

  const passesTolerance = tolEval.actualMaxError <= tolEval.epsilon + 1e-12;

  const insightMessage = useMemo(() => {
    if (mode === 'tolerance') {
      if (!passesTolerance) {
        return `Degree n = ${tolEval.activeN} violates the ±${formatNum(tolEval.epsilon, 3)} wall near x = ±${formatNum(tolEval.m, 2)} (max error ${formatNum(tolEval.actualMaxError, 4)}). Raise n to at least ${tolEval.minActualN}.`;
      }
      return `On [-${formatNum(tolEval.m, 2)}, ${formatNum(tolEval.m, 2)}], degree n = ${tolEval.activeN} keeps max |f(x) − Tₙ(x)| = ${formatNum(tolEval.actualMaxError, 5)} ≤ ${formatNum(tolEval.epsilon, 3)}. Taylor’s Inequality guarantees accuracy by n = ${tolEval.minLagrangeN}.`;
    }
    const maxDeg = 2 * terms - 1;
    if (integralError < 0.002) {
      return `With ${terms} terms (degree ${maxDeg}), the integrated polynomial matches the non-elementary integral to within ${formatNum(integralError, 5)} at x = ${formatNum(integralX, 2)}!`;
    }
    return `At x = ${formatNum(integralX, 2)}, the ${terms}-term polynomial (degree ${maxDeg}) differs by ${formatNum(integralError, 4)}. Notice the polynomial diverges outside its local match, so adding terms extends the accurate window.`;
  }, [mode, passesTolerance, tolEval, terms, integralError, integralX]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Exploration mode">
            <button
              type="button"
              className={`btn btn-sm ${mode === 'tolerance' ? 'is-selected' : ''}`}
              onClick={() => {
                setMode('tolerance');
                setActivePromptId('');
              }}
            >
              Error-Tolerance Designer
            </button>
            <button
              type="button"
              className={`btn btn-sm ${mode === 'integrals' ? 'is-selected' : ''}`}
              onClick={() => {
                setMode('integrals');
                setActivePromptId('');
              }}
            >
              Non-Elementary Integrals
            </button>
          </div>

          {mode === 'tolerance' ? (
            <div className="preset-pills" role="group" aria-label="Target function">
              <button
                type="button"
                className={`btn btn-sm ${fnId === 'sine' ? 'is-selected' : ''}`}
                aria-label="Select sine function"
                onClick={() => {
                  setFnId('sine');
                  setActivePromptId('');
                }}
              >
                <MathTex tex={String.raw`\sin(x)`} />
              </button>
              <button
                type="button"
                className={`btn btn-sm ${fnId === 'exp' ? 'is-selected' : ''}`}
                aria-label="Select exponential function"
                onClick={() => {
                  setFnId('exp');
                  setActivePromptId('');
                }}
              >
                <MathTex tex={String.raw`e^x`} />
              </button>
            </div>
          ) : (
            <div className="preset-pills" role="group" aria-label="Integral preset">
              <button
                type="button"
                className={`btn btn-sm ${integralId === 'gaussian' ? 'is-selected' : ''}`}
                aria-label="Select Gaussian integral e to the minus t squared"
                onClick={() => {
                  setIntegralId('gaussian');
                  setActivePromptId('');
                }}
              >
                <MathTex tex={String.raw`\int_0^x e^{-t^2}\,dt`} />
              </button>
              <button
                type="button"
                className={`btn btn-sm ${integralId === 'sinc' ? 'is-selected' : ''}`}
                aria-label="Select sine integral sin(t)/t"
                onClick={() => {
                  setIntegralId('sinc');
                  setActivePromptId('');
                }}
              >
                <MathTex tex={String.raw`\int_0^x \frac{\sin t}{t}\,dt`} />
              </button>
            </div>
          )}
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            role="img"
            aria-label={
              mode === 'tolerance'
                ? 'Taylor error curve compared against horizontal tolerance band'
                : 'Non-elementary integrand and accumulated integral compared with Taylor polynomial terms'
            }
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
          >
            {mode === 'tolerance' ? (
              <>
                <defs>
                  <clipPath id="wt-tol-clip">
                    <rect x={0} y={0} width={SVG_WIDTH} height={SVG_HEIGHT} />
                  </clipPath>
                </defs>

                <PlotGrid transform={tolTransform} xLabel="x" yLabel="err" />

                <g clipPath="url(#wt-tol-clip)">
                  {/* Target interval [-M, M] shading */}
                  <rect
                    x={mLeftSx}
                    y={0}
                    width={Math.max(0, mRightSx - mLeftSx)}
                    height={SVG_HEIGHT}
                    fill="var(--math-area)"
                    opacity={0.07}
                  />

                  {/* Tolerance band [-eps, +eps] */}
                  <rect
                    x={0}
                    y={epsTopSy}
                    width={SVG_WIDTH}
                    height={Math.max(0, epsBotSy - epsTopSy)}
                    fill="var(--math-delta-fill)"
                  />
                  <line
                    x1={0}
                    y1={epsTopSy}
                    x2={SVG_WIDTH}
                    y2={epsTopSy}
                    stroke="var(--math-delta-stroke)"
                    strokeWidth={1.6}
                    strokeDasharray="6 4"
                  />
                  <line
                    x1={0}
                    y1={epsBotSy}
                    x2={SVG_WIDTH}
                    y2={epsBotSy}
                    stroke="var(--math-delta-stroke)"
                    strokeWidth={1.6}
                    strokeDasharray="6 4"
                  />

                  {/* Vertical boundaries at -M and +M */}
                  <line
                    x1={mLeftSx}
                    y1={0}
                    x2={mLeftSx}
                    y2={SVG_HEIGHT}
                    stroke="var(--math-area)"
                    strokeWidth={1.6}
                    strokeDasharray="5 4"
                  />
                  <line
                    x1={mRightSx}
                    y1={0}
                    x2={mRightSx}
                    y2={SVG_HEIGHT}
                    stroke="var(--math-area)"
                    strokeWidth={1.6}
                    strokeDasharray="5 4"
                  />

                  {/* Previous degree (n - 1) |error| comparison curve */}
                  {tolEval.activeN > 0 && (
                    <path
                      d={tolCurves.prevAbsPath}
                      fill="none"
                      stroke="var(--math-tangent)"
                      strokeWidth={1.8}
                      strokeDasharray="6 4"
                      opacity={0.75}
                    />
                  )}

                  {/* Signed error f(x) - T_n(x) */}
                  <path
                    d={tolCurves.signedPath}
                    fill="none"
                    stroke="var(--math-secant)"
                    strokeWidth={1.6}
                    strokeDasharray="3 4"
                    opacity={0.7}
                  />

                  {/* Active |f(x) - T_n(x)| error curve */}
                  <path
                    d={tolCurves.absPath}
                    fill="none"
                    stroke="var(--math-curve)"
                    strokeWidth="var(--math-curve-width)"
                    strokeLinecap="round"
                    style={{ filter: 'var(--math-glow)' }}
                  />
                </g>

                {/* Top-left tolerance status badge */}
                <g transform="translate(14, 14)">
                  <rect
                    width={244}
                    height={52}
                    rx={8}
                    fill="var(--math-callout-bg)"
                    stroke={passesTolerance ? 'var(--math-area)' : 'var(--math-tangent)'}
                    strokeWidth={1.2}
                  />
                  <text
                    x={12}
                    y={21}
                    fontSize="11.5"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                    fill={passesTolerance ? 'var(--math-area)' : 'var(--math-tangent)'}
                  >
                    n = {tolEval.activeN} (min needed: {tolEval.minActualN})
                  </text>
                  <text
                    x={12}
                    y={40}
                    fontSize="11"
                    fontFamily="var(--font-mono)"
                    fill="var(--text-secondary)"
                  >
                    max |E_n| = {formatNum(tolEval.actualMaxError, 5)}
                  </text>
                </g>

                {/* Top-right band badge */}
                <g transform={`translate(${SVG_WIDTH - 224}, 14)`}>
                  <rect
                    width={210}
                    height={30}
                    rx={6}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-callout-border)"
                    strokeWidth={1.1}
                  />
                  <text
                    x={105}
                    y={19}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                    fill="var(--text-primary)"
                  >
                    [-M, M] = [-{formatNum(tolEval.m, 2)}, {formatNum(tolEval.m, 2)}]
                  </text>
                </g>

                {/* Draggable handle for tolerance epsilon at (0, epsilon) */}
                <g onPointerDown={handlePointerDown('eps')} style={{ cursor: 'ns-resize' }}>
                  <circle cx={zeroYSx} cy={epsTopSy} r={22} fill="transparent" />
                  <circle
                    cx={zeroYSx}
                    cy={epsTopSy}
                    r={8}
                    fill="var(--math-handle-q)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2.5}
                  />
                  <g
                    transform={`translate(${clamp(zeroYSx + 14, 14, SVG_WIDTH - 134)}, ${clamp(epsTopSy - 26, 74, SVG_HEIGHT - 36)})`}
                  >
                    <rect
                      width={118}
                      height={22}
                      rx={5}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-handle-q)"
                      strokeWidth={1.1}
                    />
                    <text
                      x={59}
                      y={15}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                      fill="var(--text-primary)"
                    >
                      eps = {formatNum(tolEval.epsilon, 3)}
                    </text>
                  </g>
                </g>

                {/* Draggable handle for M at (+M, 0) */}
                <g onPointerDown={handlePointerDown('m')} style={{ cursor: 'ew-resize' }}>
                  <circle cx={mRightSx} cy={zeroYSy} r={22} fill="transparent" />
                  <circle
                    cx={mRightSx}
                    cy={zeroYSy}
                    r={9}
                    fill="var(--math-handle-p)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2.6}
                  />
                  <g
                    transform={`translate(${clamp(mRightSx + 14, 14, SVG_WIDTH - 110)}, ${clamp(zeroYSy + 12, 74, SVG_HEIGHT - 32)})`}
                  >
                    <rect
                      width={96}
                      height={22}
                      rx={5}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-handle-p)"
                      strokeWidth={1.1}
                    />
                    <text
                      x={48}
                      y={15}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                      fill="var(--text-primary)"
                    >
                      M = {formatNum(tolEval.m, 2)}
                    </text>
                  </g>
                </g>
              </>
            ) : (
              <>
                <defs>
                  <clipPath id="wt-top-clip">
                    <rect x={0} y={0} width={SVG_WIDTH} height={SUBPLOT_HEIGHT} />
                  </clipPath>
                  <clipPath id="wt-bot-clip">
                    <rect x={0} y={0} width={SVG_WIDTH} height={SUBPLOT_HEIGHT} />
                  </clipPath>
                </defs>

                {/* Top panel: Integrand g(t) & Taylor T(t) */}
                <g transform={`translate(0, ${TOP_PLOT_Y})`}>
                  <rect
                    x={0}
                    y={0}
                    width={SVG_WIDTH}
                    height={SUBPLOT_HEIGHT}
                    fill="var(--math-canvas-bg)"
                    stroke="var(--border-color)"
                    strokeWidth={1}
                  />
                  <PlotGrid transform={topTransform} xLabel="t" yLabel="g(t)" />
                  <g clipPath="url(#wt-top-clip)">
                    <polygon
                      points={intPaths.areaPolygon}
                      fill="var(--math-area)"
                      opacity={0.22}
                    />
                    <path
                      d={intPaths.gPath}
                      fill="none"
                      stroke="var(--math-curve)"
                      strokeWidth="var(--math-curve-width)"
                    />
                    <path
                      d={intPaths.tPath}
                      fill="none"
                      stroke="var(--math-tangent)"
                      strokeWidth={2.2}
                      strokeDasharray="7 4"
                    />
                    <line
                      x1={intXTopSx}
                      y1={0}
                      x2={intXTopSx}
                      y2={SUBPLOT_HEIGHT}
                      stroke="var(--math-handle-p)"
                      strokeWidth={1.5}
                      strokeDasharray="4 4"
                    />
                  </g>
                  <g transform="translate(14, 10)">
                    <rect
                      width={256}
                      height={24}
                      rx={5}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-callout-border)"
                      strokeWidth={1}
                    />
                    <text
                      x={128}
                      y={16}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                      fill="var(--text-primary)"
                    >
                      Integrand g(t) vs Taylor ({terms} terms)
                    </text>
                  </g>
                </g>

                {/* Bottom panel: Accumulated Integral vs Integrated Series */}
                <g transform={`translate(0, ${BOT_PLOT_Y})`}>
                  <rect
                    x={0}
                    y={0}
                    width={SVG_WIDTH}
                    height={SUBPLOT_HEIGHT}
                    fill="var(--math-canvas-bg)"
                    stroke="var(--border-color)"
                    strokeWidth={1}
                  />
                  <PlotGrid transform={botTransform} xLabel="x" yLabel="G(x)" />
                  <g clipPath="url(#wt-bot-clip)">
                    <path
                      d={intPaths.exactIntPath}
                      fill="none"
                      stroke="var(--math-curve)"
                      strokeWidth="var(--math-curve-width)"
                      style={{ filter: 'var(--math-glow)' }}
                    />
                    <path
                      d={intPaths.taylorIntPath}
                      fill="none"
                      stroke="var(--math-tangent)"
                      strokeWidth={2.3}
                      strokeDasharray="7 4"
                    />
                    <line
                      x1={intXBotSx}
                      y1={0}
                      x2={intXBotSx}
                      y2={SUBPLOT_HEIGHT}
                      stroke="var(--math-handle-p)"
                      strokeWidth={1.5}
                      strokeDasharray="4 4"
                    />
                    <circle
                      cx={intXBotSx}
                      cy={taylorIntSy}
                      r={5}
                      fill="var(--math-tangent)"
                      stroke="var(--math-handle-ring)"
                      strokeWidth={1.8}
                    />
                  </g>
                  <g transform="translate(14, 10)">
                    <rect
                      width={266}
                      height={24}
                      rx={5}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-callout-border)"
                      strokeWidth={1}
                    />
                    <text
                      x={133}
                      y={16}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                      fill="var(--text-primary)"
                    >
                      Accumulated Integral vs Series
                    </text>
                  </g>

                  {/* Draggable upper limit handle x */}
                  <g onPointerDown={handlePointerDown('intX')} style={{ cursor: 'ew-resize' }}>
                    <circle cx={intXBotSx} cy={exactIntSy} r={22} fill="transparent" />
                    <circle
                      cx={intXBotSx}
                      cy={exactIntSy}
                      r={9}
                      fill="var(--math-handle-p)"
                      stroke="var(--math-handle-ring)"
                      strokeWidth={2.6}
                    />
                    <g
                      transform={`translate(${clamp(intXBotSx + 14, 14, SVG_WIDTH - 120)}, ${clamp(exactIntSy - 32, 38, SUBPLOT_HEIGHT - 30)})`}
                    >
                      <rect
                        width={106}
                        height={22}
                        rx={5}
                        fill="var(--math-callout-bg)"
                        stroke="var(--math-handle-p)"
                        strokeWidth={1.1}
                      />
                      <text
                        x={53}
                        y={15}
                        textAnchor="middle"
                        fontSize="10.5"
                        fontWeight="700"
                        fontFamily="var(--font-mono)"
                        fill="var(--text-primary)"
                      >
                        x = {formatNum(integralX, 2)}
                      </text>
                    </g>
                  </g>
                </g>
              </>
            )}
          </svg>
        </div>

        <div className="viz-legend">
          {mode === 'tolerance' ? (
            <>
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
                Error <MathTex tex={String.raw`|f(x) - T_${tolEval.activeN}(x)|`} />
              </span>
              {tolEval.activeN > 0 && (
                <span className="legend-item">
                  <span
                    className="legend-swatch"
                    style={{
                      background:
                        'repeating-linear-gradient(90deg, var(--math-tangent) 0 5px, transparent 5px 8px)',
                    }}
                  />
                  Previous <MathTex tex={String.raw`|f(x) - T_{${tolEval.activeN - 1}}(x)|`} />
                </span>
              )}
              <span className="legend-item">
                <span
                  className="legend-swatch"
                  style={{ background: 'var(--math-delta-stroke)' }}
                />
                Tolerance <MathTex tex={String.raw`\pm \varepsilon`} />
              </span>
            </>
          ) : (
            <>
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
                Exact function & integral
              </span>
              <span className="legend-item">
                <span
                  className="legend-swatch"
                  style={{
                    background:
                      'repeating-linear-gradient(90deg, var(--math-tangent) 0 5px, transparent 5px 8px)',
                  }}
                />
                {terms}-term Taylor approximation
              </span>
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
                Signed area on <MathTex tex={String.raw`[0, x]`} />
              </span>
            </>
          )}
        </div>

        {mode === 'tolerance' ? (
          <div className="viz-controls-row">
            <label className="control-field">
              <div className="control-label-row">
                <span>Interval half-width M</span>
                <span className="mono-val">{formatNum(tolEval.m, 2)}</span>
              </div>
              <input
                className="range-slider"
                type="range"
                min={TOLERANCE_M_MIN}
                max={TOLERANCE_M_MAX}
                step={0.05}
                value={tolEval.m}
                onChange={(e) => {
                  setM(Number(e.target.value));
                  setActivePromptId('');
                }}
              />
            </label>

            <div className="control-field">
              <div className="control-label-row">
                <span>Tolerance ε</span>
                <span className="mono-val">{formatNum(tolEval.epsilon, 3)}</span>
              </div>
              <input
                className="range-slider"
                type="range"
                min={0}
                max={100}
                step={1}
                value={epsToSlider(tolEval.epsilon)}
                aria-label="Tolerance epsilon"
                onChange={(e) => {
                  setEpsilon(sliderToEps(Number(e.target.value)));
                  setActivePromptId('');
                }}
              />
              <div className="zoom-presets">
                {[0.005, 0.01, 0.05, 0.1].map((presetEps) => (
                  <button
                    key={presetEps}
                    type="button"
                    className={`btn btn-sm ${Math.abs(tolEval.epsilon - presetEps) < 0.0005 ? 'is-selected' : ''}`}
                    onClick={() => {
                      setEpsilon(presetEps);
                      setActivePromptId('');
                    }}
                  >
                    {presetEps}
                  </button>
                ))}
              </div>
            </div>

            <div className="control-field">
              <div className="control-label-row">
                <span>Degree n ({manualN === null ? 'auto min' : 'manual'})</span>
                <span className="mono-val">{tolEval.activeN}</span>
              </div>
              <input
                className="range-slider"
                type="range"
                min={0}
                max={TOLERANCE_MAX_N}
                step={1}
                value={tolEval.activeN}
                aria-label="Polynomial degree n"
                onChange={(e) => {
                  setManualN(Number(e.target.value));
                  setActivePromptId('');
                }}
              />
              <div className="zoom-presets">
                <button
                  type="button"
                  className={`btn btn-sm ${manualN === null ? 'is-selected' : ''}`}
                  onClick={() => {
                    setManualN(null);
                    setActivePromptId('');
                  }}
                >
                  Auto min n ({tolEval.minActualN})
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="viz-controls-row" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            <label className="control-field">
              <div className="control-label-row">
                <span>Upper limit x</span>
                <span className="mono-val">{formatNum(integralX, 2)}</span>
              </div>
              <input
                className="range-slider"
                type="range"
                min={INTEGRAL_X_MIN}
                max={INTEGRAL_X_MAX}
                step={0.05}
                value={integralX}
                onChange={(e) => {
                  setIntegralX(Number(e.target.value));
                  setActivePromptId('');
                }}
              />
            </label>

            <label className="control-field">
              <div className="control-label-row">
                <span>Series terms K (integral deg {2 * terms - 1})</span>
                <span className="mono-val">{terms}</span>
              </div>
              <input
                className="range-slider"
                type="range"
                min={INTEGRAL_MIN_TERMS}
                max={INTEGRAL_MAX_TERMS}
                step={1}
                value={terms}
                onChange={(e) => {
                  setTerms(Number(e.target.value));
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
            {mode === 'tolerance'
              ? 'Design Accuracy with Taylor Remainders'
              : 'Integrate Term-by-Term Beyond Elementary Rules'}
          </h2>
        </div>

        {mode === 'tolerance' ? (
          <div className="math-readout-box">
            <div className="readout-row">
              <span>Interval &amp; tolerance</span>
              <MathTex
                tex={String.raw`[-${formatNum(tolEval.m, 2)}, ${formatNum(tolEval.m, 2)}],\; \varepsilon = ${formatNum(tolEval.epsilon, 3)}`}
              />
            </div>
            <div className="readout-row">
              <span>Min actual degree</span>
              <MathTex tex={String.raw`n_{\min} = ${tolEval.minActualN}`} />
            </div>
            <div className="readout-row">
              <span>Lagrange bound degree</span>
              <MathTex tex={String.raw`n_{\text{bound}} = ${tolEval.minLagrangeN}`} />
            </div>
            <div className="readout-row">
              <span>Max error at n = {tolEval.activeN}</span>
              <MathTex tex={String.raw`${formatNum(tolEval.actualMaxError, 5)}`} />
            </div>
            <div className="readout-row">
              <span>Lagrange bound R_{tolEval.activeN}(M)</span>
              <MathTex
                tex={String.raw`${tolEval.lagrangeBound < 100 ? formatNum(tolEval.lagrangeBound, 5) : '> 100'}`}
              />
            </div>
          </div>
        ) : (
          <div className="math-readout-box">
            <div className="readout-row">
              <span>Series expansion</span>
              <MathTex
                tex={
                  integralId === 'gaussian'
                    ? String.raw`\sum_{k=0}^{${terms - 1}} \frac{(-1)^k x^{2k+1}}{k!\,(2k+1)}`
                    : String.raw`\sum_{k=0}^{${terms - 1}} \frac{(-1)^k x^{2k+1}}{(2k+1)\,(2k+1)!}`
                }
              />
            </div>
            <div className="readout-row">
              <span>Numerical integral</span>
              <MathTex
                tex={String.raw`G(${formatNum(integralX, 2)}) = ${formatNum(exactIntAtX, 5)}`}
              />
            </div>
            <div className="readout-row">
              <span>{terms}-term Taylor integral</span>
              <MathTex
                tex={String.raw`P(${formatNum(integralX, 2)}) = ${Math.abs(taylorIntAtX) < 1000 ? formatNum(taylorIntAtX, 5) : String.raw`\text{large}`}`}
              />
            </div>
            <div className="readout-row">
              <span>Absolute difference</span>
              <MathTex
                tex={String.raw`|G(x) - P(x)| = ${integralError < 1000 ? formatNum(integralError, 5) : String.raw`\text{large}`}`}
              />
            </div>
          </div>
        )}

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

export default WorkingWithTaylorSeriesViz;
