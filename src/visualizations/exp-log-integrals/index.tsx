import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  EXP_BOTTOM_VIEWPORT,
  EXP_K_MAX,
  EXP_K_MIN,
  EXP_TOP_VIEWPORT,
  EXP_X_MAX,
  EXP_X_MIN,
  LN_BOTTOM_VIEWPORT,
  LN_TOP_VIEWPORT,
  LN_X_MAX,
  LN_X_MIN,
  evaluateExpIntegrand,
  evaluateExpLogSummary,
  evaluateReciprocal,
  sampleExpIntegrandCurve,
  sampleExpIntegralCurve,
  sampleLnCurve,
  sampleReciprocalCurve,
  sanitizeRateK,
  type ExpLogMode,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

const PANEL_X = 24;
const PANEL_W = 752;
const TOP_Y = 34;
const TOP_H = 262;
const BOT_Y = 328;
const BOT_H = 204;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  mode: ExpLogMode;
  x: number;
  k: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'ln-1-and-e',
    title: '1. Why ln(1) = 0 and ln(e) = 1',
    description:
      'At x = 1 the interval [1, 1] has zero width so ln(1) = 0. Sweeping right to x = e ≈ 2.718 accumulates an area under 1/t equal to exactly 1.0000!',
    mode: 'ln',
    x: Math.E,
    k: 1.0,
  },
  {
    id: 'ln-backward-negative',
    title: '2. Walk backward into 0 < x < 1 for negative area',
    description:
      'Dragging x to 0.25 integrates from 1 backward to 0.25. Reversing direction turns the positive region under 1/t negative (−1.3863) and diverges to −∞ as x → 0⁺.',
    mode: 'ln',
    x: 0.25,
    k: 1.0,
  },
  {
    id: 'exp-decay-limit',
    title: '3. Decay rate k < 0 approaches finite area −1/k',
    description:
      'With k = −0.8, e^(−0.8t) shrinks toward 0 quickly enough that total area from 0 to x levels off toward −1/k = 1.2500 even as x keeps growing.',
    mode: 'exp',
    x: 2.4,
    k: -0.8,
  },
];

function buildAreaPolygon(
  evalFn: (t: number) => number,
  tStart: number,
  tEnd: number,
  transform: ReturnType<typeof createPlotTransform>,
  steps = 150,
): string {
  if (Math.abs(tEnd - tStart) < 1e-6) return '';
  const lo = Math.min(tStart, tEnd);
  const hi = Math.max(tStart, tEnd);
  const yZero = transform.toScreenY(0);
  const pts: string[] = [`${transform.toScreenX(lo).toFixed(2)},${yZero.toFixed(2)}`];

  for (let i = 0; i <= steps; i += 1) {
    const t = lo + (i / steps) * (hi - lo);
    const y = evalFn(t);
    const clampedY = clamp(y, transform.bounds.yMin - 2, transform.bounds.yMax + 2);
    pts.push(`${transform.toScreenX(t).toFixed(2)},${transform.toScreenY(clampedY).toFixed(2)}`);
  }

  pts.push(`${transform.toScreenX(hi).toFixed(2)},${yZero.toFixed(2)}`);
  return pts.join(' ');
}

export function ExpLogIntegralsViz() {
  const [mode, setMode] = useState<ExpLogMode>('ln');
  const [lnX, setLnX] = useState<number>(Math.E);
  const [expX, setExpX] = useState<number>(1.4);
  const [rateK, setRateK] = useState<number>(1.0);
  const [dragging, setDragging] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('ln-1-and-e');

  const svgRef = useRef<SVGSVGElement | null>(null);

  const currentX = mode === 'ln' ? lnX : expX;
  const summary = useMemo(
    () => evaluateExpLogSummary(mode, currentX, rateK),
    [mode, currentX, rateK],
  );

  const topViewport = mode === 'ln' ? LN_TOP_VIEWPORT : EXP_TOP_VIEWPORT;
  const botViewport = mode === 'ln' ? LN_BOTTOM_VIEWPORT : EXP_BOTTOM_VIEWPORT;

  const topTransform = useMemo(
    () => createPlotTransform(topViewport, PANEL_W, TOP_H),
    [topViewport],
  );
  const botTransform = useMemo(
    () => createPlotTransform(botViewport, PANEL_W, BOT_H),
    [botViewport],
  );

  const topCurvePath = useMemo(() => {
    const pts =
      mode === 'ln'
        ? sampleReciprocalCurve(topViewport.xMin, topViewport.xMax, 240)
        : sampleExpIntegrandCurve(summary.k, topViewport.xMin, topViewport.xMax, 220);
    return buildPolylinePath(pts, topTransform);
  }, [mode, summary.k, topViewport, topTransform]);

  const botAreaCurvePath = useMemo(() => {
    const pts =
      mode === 'ln'
        ? sampleLnCurve(botViewport.xMin, botViewport.xMax, 240)
        : sampleExpIntegralCurve(summary.k, botViewport.xMin, botViewport.xMax, 220);
    return buildPolylinePath(pts, botTransform);
  }, [mode, summary.k, botViewport, botTransform]);

  const botHeightRefPath = useMemo(() => {
    if (mode !== 'exp') return '';
    const pts = sampleExpIntegrandCurve(summary.k, botViewport.xMin, botViewport.xMax, 220);
    return buildPolylinePath(pts, botTransform);
  }, [mode, summary.k, botViewport, botTransform]);

  const shadedPolygon = useMemo(() => {
    if (mode === 'ln') {
      return buildAreaPolygon(
        (t) => evaluateReciprocal(t) ?? 0,
        summary.anchor,
        summary.x,
        topTransform,
      );
    }
    return buildAreaPolygon(
      (t) => evaluateExpIntegrand(summary.k, t),
      summary.anchor,
      summary.x,
      topTransform,
    );
  }, [mode, summary.anchor, summary.x, summary.k, topTransform]);

  const clientXToWorldX = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return summary.x;
    const rect = svg.getBoundingClientRect();
    const svgX = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    const localX = clamp(svgX - PANEL_X, 0, PANEL_W);
    return topTransform.toWorldX(localX);
  };

  const updateXFromClientX = (clientX: number) => {
    const wx = clientXToWorldX(clientX);
    setActivePromptId('');
    if (mode === 'ln') {
      const snapped = Math.abs(wx - Math.E) < 0.06 ? Math.E : Math.abs(wx - 1) < 0.05 ? 1 : wx;
      setLnX(clamp(snapped, LN_X_MIN, LN_X_MAX));
    } else {
      const snapped = Math.abs(wx) < 0.05 ? 0 : wx;
      setExpX(clamp(snapped, EXP_X_MIN, EXP_X_MAX));
    }
  };

  const handleDragStart = (event: React.PointerEvent<SVGGElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
    updateXFromClientX(event.clientX);
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    updateXFromClientX(event.clientX);
  };

  const handleSvgPointerUp = () => {
    setDragging(false);
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setMode(prompt.mode);
    if (prompt.mode === 'ln') {
      setLnX(prompt.x);
    } else {
      setExpX(prompt.x);
      setRateK(prompt.k);
    }
    setActivePromptId(prompt.id);
  };

  const topZeroY = topTransform.toScreenY(0);
  const anchorSx = topTransform.toScreenX(summary.anchor);
  const xSx = topTransform.toScreenX(summary.x);
  const topCurveYAtX = topTransform.toScreenY(
    clamp(summary.integrandAtX, topViewport.yMin - 1, topViewport.yMax + 1),
  );

  const botAreaYAtX = botTransform.toScreenY(summary.signedArea);
  const botHeightYAtX = botTransform.toScreenY(summary.integrandAtX);

  // Tangent segment on bottom ln(x) curve with slope 1/x
  const lnSlope = 1 / summary.x;
  const tanDx = 0.55;
  const tanX1 = Math.max(0.1, summary.x - tanDx);
  const tanX2 = summary.x + tanDx;
  const tanY1 = summary.signedArea + lnSlope * (tanX1 - summary.x);
  const tanY2 = summary.signedArea + lnSlope * (tanX2 - summary.x);

  // Pill overlap protection on top axis
  const pillsClose = Math.abs(xSx - anchorSx) < 92;
  const anchorPillX = clamp(anchorSx - 34, 4, PANEL_W - 72);
  const xPillX = clamp(xSx - 38, 4, PANEL_W - 80);
  const anchorPillY = pillsClose ? clamp(topZeroY - 34, 4, TOP_H - 22) : clamp(topZeroY + 10, 4, TOP_H - 22);
  const xPillY = clamp(topZeroY + 10, 4, TOP_H - 22);

  const areaFillColor = summary.isBackward ? 'var(--math-tangent)' : 'var(--math-area)';

  const intuitionMessage = useMemo(() => {
    if (mode === 'ln') {
      if (Math.abs(summary.x - 1) < 0.04) {
        return 'At x = 1, upper and lower bounds coincide: ∫₁¹ (1/t) dt = 0, which is why ln(1) = 0.';
      }
      if (Math.abs(summary.x - Math.E) < 0.04) {
        return 'Euler’s number e ≈ 2.7183 is the exact stopping point where the positive area under 1/t from 1 to e equals 1.0000!';
      }
      if (summary.isBackward) {
        return `Sweeping backward from 1 to ${formatNum(summary.x, 2)} reverses the integral’s sign: geometric area is +${formatNum(Math.abs(summary.signedArea), 3)}, so ln(${formatNum(summary.x, 2)}) = ${formatNum(summary.signedArea, 3)} < 0.`;
      }
      return `As x grows rightward, 1/x shrinks, so ln(x) grows slower and slower—the slope of the bottom curve (1/x = ${formatNum(summary.integrandAtX, 3)}) matches the top curve’s height!`;
    }

    if (summary.k < 0 && summary.asymptote !== null) {
      return `With negative rate k = ${formatNum(summary.k, 2)}, height e^(kx) decays toward 0 while total accumulated area from 0 approaches the ceiling −1/k = ${formatNum(summary.asymptote, 4)}.`;
    }
    if (summary.isBackward) {
      return `Integrating backward from 0 to x = ${formatNum(summary.x, 2)} gives negative signed area ${formatNum(summary.signedArea, 3)}, even though the curve e^(kx) stays positive above the axis.`;
    }
    return `For exponential growth (k = ${formatNum(summary.k, 2)}), area A(x) = (e^(kx)−1)/k stays proportional to the height e^(kx) = ${formatNum(summary.integrandAtX, 3)} shifted by −1/k.`;
  }, [mode, summary]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose integral mode">
            <button
              type="button"
              className={`btn btn-sm ${mode === 'ln' ? 'is-selected' : ''}`}
              aria-label="Natural log as area under 1/t"
              onClick={() => {
                setMode('ln');
                setActivePromptId('');
              }}
            >
              <MathTex tex={String.raw`\ln x = \int_1^x \frac{1}{t}\,dt`} />
            </button>
            <button
              type="button"
              className={`btn btn-sm ${mode === 'exp' ? 'is-selected' : ''}`}
              aria-label="Exponential area integral"
              onClick={() => {
                setMode('exp');
                setActivePromptId('');
              }}
            >
              <MathTex tex={String.raw`\int_0^x e^{kt}\,dt`} />
            </button>
          </div>

          <div className="preset-pills">
            {mode === 'ln' ? (
              <>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setLnX(0.25);
                    setActivePromptId('');
                  }}
                >
                  x = 0.25
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setLnX(1);
                    setActivePromptId('');
                  }}
                >
                  x = 1
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setLnX(Math.E);
                    setActivePromptId('');
                  }}
                >
                  x = e
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setRateK(-0.8);
                    setActivePromptId('');
                  }}
                >
                  k = −0.8
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setRateK(1.0);
                    setActivePromptId('');
                  }}
                >
                  k = +1.0
                </button>
              </>
            )}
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
            aria-label="Area under 1/t and exponential accumulation explorer"
          >
            <defs>
              <clipPath id="exp-log-top-clip">
                <rect x={0} y={0} width={PANEL_W} height={TOP_H} rx={6} />
              </clipPath>
              <clipPath id="exp-log-bot-clip">
                <rect x={0} y={0} width={PANEL_W} height={BOT_H} rx={6} />
              </clipPath>
            </defs>

            {/* Top panel title */}
            <text
              x={PANEL_X}
              y={22}
              fontSize="12"
              fontWeight="700"
              fill="var(--text-primary)"
              fontFamily="var(--font-sans)"
            >
              {mode === 'ln'
                ? 'Integrand y = 1/t (Sweep x from anchor t = 1)'
                : `Integrand y = e^(kt) with k = ${formatNum(summary.k, 2)} (Sweep x from anchor t = 0)`}
            </text>

            {/* TOP PANEL */}
            <g transform={`translate(${PANEL_X}, ${TOP_Y})`}>
              <rect
                x={0}
                y={0}
                width={PANEL_W}
                height={TOP_H}
                rx={6}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1.1}
              />

              <g clipPath="url(#exp-log-top-clip)">
                <PlotGrid transform={topTransform} xLabel="t" yLabel="y" />

                {/* Vertical asymptote t = 0 in ln mode */}
                {mode === 'ln' && (
                  <line
                    x1={topTransform.toScreenX(0)}
                    y1={0}
                    x2={topTransform.toScreenX(0)}
                    y2={TOP_H}
                    stroke="var(--math-tangent)"
                    strokeWidth={1.2}
                    strokeDasharray="4 4"
                    opacity={0.55}
                  />
                )}

                {/* Shaded signed area */}
                {shadedPolygon && (
                  <polygon
                    points={shadedPolygon}
                    fill={areaFillColor}
                    fillOpacity={0.25}
                  />
                )}

                {/* Reference t = e marker in ln mode */}
                {mode === 'ln' && (
                  <g>
                    <line
                      x1={topTransform.toScreenX(Math.E)}
                      y1={topZeroY}
                      x2={topTransform.toScreenX(Math.E)}
                      y2={topTransform.toScreenY(1 / Math.E)}
                      stroke="var(--math-axis-label)"
                      strokeWidth={1.1}
                      strokeDasharray="3 3"
                      opacity={0.7}
                    />
                    <text
                      x={topTransform.toScreenX(Math.E)}
                      y={topZeroY - 8}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="700"
                      fill="var(--math-axis-label)"
                      fontFamily="var(--font-mono)"
                    >
                      e
                    </text>
                  </g>
                )}

                {/* Integrand curve */}
                <path
                  d={topCurvePath}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth="var(--math-curve-width)"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ filter: 'var(--math-glow)' }}
                />

                {/* Anchor vertical guide */}
                <line
                  x1={anchorSx}
                  y1={topZeroY}
                  x2={anchorSx}
                  y2={topTransform.toScreenY(1)}
                  stroke="var(--math-handle-p)"
                  strokeWidth={1.8}
                  strokeDasharray="4 3"
                />

                {/* Swept x vertical guide */}
                <line
                  x1={xSx}
                  y1={topZeroY}
                  x2={xSx}
                  y2={topCurveYAtX}
                  stroke="var(--math-handle-q)"
                  strokeWidth={1.8}
                  strokeDasharray="4 3"
                />

                {/* Sweep arrow along axis */}
                {Math.abs(xSx - anchorSx) > 12 && (
                  <g>
                    <line
                      x1={anchorSx}
                      y1={topZeroY}
                      x2={xSx}
                      y2={topZeroY}
                      stroke={areaFillColor}
                      strokeWidth={3.2}
                    />
                    <polygon
                      points={
                        xSx >= anchorSx
                          ? `${xSx},${topZeroY} ${xSx - 9},${topZeroY - 5} ${xSx - 9},${topZeroY + 5}`
                          : `${xSx},${topZeroY} ${xSx + 9},${topZeroY - 5} ${xSx + 9},${topZeroY + 5}`
                      }
                      fill={areaFillColor}
                    />
                  </g>
                )}

                {/* Fixed anchor badge */}
                <circle
                  cx={anchorSx}
                  cy={topZeroY}
                  r={6}
                  fill="var(--math-handle-p)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
                <rect
                  x={anchorPillX}
                  y={anchorPillY}
                  width={68}
                  height={19}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-callout-border)"
                  strokeWidth={1}
                />
                <text
                  x={anchorPillX + 34}
                  y={anchorPillY + 13}
                  textAnchor="middle"
                  fontSize="10.2"
                  fontWeight="700"
                  fill="var(--math-curve)"
                  fontFamily="var(--font-mono)"
                >
                  t={summary.anchor}
                </text>

                {/* Draggable x handle */}
                <g
                  onPointerDown={handleDragStart}
                  style={{ cursor: dragging ? 'grabbing' : 'ew-resize' }}
                  role="slider"
                  aria-label="Drag upper integration bound x"
                  aria-valuenow={Number(summary.x.toFixed(2))}
                >
                  <circle cx={xSx} cy={topZeroY} r={22} fill="transparent" />
                  <circle
                    cx={xSx}
                    cy={topZeroY}
                    r={8.5}
                    fill="var(--math-handle-q)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2.5}
                  />
                  <rect
                    x={xPillX}
                    y={xPillY}
                    width={76}
                    height={19}
                    rx={5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-callout-border)"
                    strokeWidth={1}
                  />
                  <text
                    x={xPillX + 38}
                    y={xPillY + 13}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight="700"
                    fill="var(--math-secant)"
                    fontFamily="var(--font-mono)"
                  >
                    x={formatNum(summary.x, 2)}
                  </text>
                </g>

                {/* Top-right floating readout pill */}
                <g transform={`translate(${PANEL_W - 224}, 10)`}>
                  <rect
                    x={0}
                    y={0}
                    width={214}
                    height={26}
                    rx={6}
                    fill="var(--math-callout-bg)"
                    stroke={areaFillColor}
                    strokeWidth={1.2}
                  />
                  <text
                    x={107}
                    y={17}
                    textAnchor="middle"
                    fontSize="11.2"
                    fontWeight="700"
                    fill={areaFillColor}
                    fontFamily="var(--font-mono)"
                  >
                    {summary.isBackward ? 'Backward (−) ' : 'Signed Area = '}
                    {formatNum(summary.signedArea, 4)}
                  </text>
                </g>
              </g>
            </g>

            {/* Connecting vertical dashed line across panels */}
            <line
              x1={PANEL_X + xSx}
              y1={TOP_Y + TOP_H}
              x2={PANEL_X + xSx}
              y2={BOT_Y}
              stroke="var(--math-handle-q)"
              strokeWidth={1.4}
              strokeDasharray="3 3"
              opacity={0.7}
            />

            {/* Bottom panel title */}
            <text
              x={PANEL_X}
              y={318}
              fontSize="12"
              fontWeight="700"
              fill="var(--text-primary)"
              fontFamily="var(--font-sans)"
            >
              {mode === 'ln'
                ? 'Accumulated Area A(x) = ln(x)  (Slope = 1/x)'
                : 'Accumulated Area A(x) = (e^(kx) − 1)/k vs Height e^(kx)'}
            </text>

            {/* BOTTOM PANEL */}
            <g transform={`translate(${PANEL_X}, ${BOT_Y})`}>
              <rect
                x={0}
                y={0}
                width={PANEL_W}
                height={BOT_H}
                rx={6}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1.1}
              />

              <g clipPath="url(#exp-log-bot-clip)">
                <PlotGrid transform={botTransform} xLabel="x" yLabel="A(x)" />

                {/* ln mode references: y = 1 line and point (e, 1) */}
                {mode === 'ln' && (
                  <g>
                    <line
                      x1={0}
                      y1={botTransform.toScreenY(1)}
                      x2={PANEL_W}
                      y2={botTransform.toScreenY(1)}
                      stroke="var(--math-axis-label)"
                      strokeWidth={1}
                      strokeDasharray="4 4"
                      opacity={0.6}
                    />
                    <circle
                      cx={botTransform.toScreenX(Math.E)}
                      cy={botTransform.toScreenY(1)}
                      r={4}
                      fill="var(--math-axis-label)"
                    />
                    <text
                      x={botTransform.toScreenX(Math.E) + 8}
                      y={botTransform.toScreenY(1) - 6}
                      fontSize="10"
                      fontWeight="600"
                      fill="var(--math-axis-label)"
                      fontFamily="var(--font-mono)"
                    >
                      (e, 1)
                    </text>
                  </g>
                )}

                {/* exp mode references: height curve e^(kx) and asymptote -1/k */}
                {mode === 'exp' && (
                  <>
                    <path
                      d={botHeightRefPath}
                      fill="none"
                      stroke="var(--math-curve)"
                      strokeWidth={1.8}
                      strokeDasharray="5 4"
                      opacity={0.65}
                    />
                    {summary.asymptote !== null && (
                      <g>
                        <line
                          x1={0}
                          y1={botTransform.toScreenY(summary.asymptote)}
                          x2={PANEL_W}
                          y2={botTransform.toScreenY(summary.asymptote)}
                          stroke="var(--math-secant)"
                          strokeWidth={1.5}
                          strokeDasharray="5 4"
                        />
                        <rect
                          x={8}
                          y={clamp(botTransform.toScreenY(summary.asymptote) - 22, 4, BOT_H - 24)}
                          width={162}
                          height={20}
                          rx={5}
                          fill="var(--math-callout-bg)"
                          stroke="var(--math-secant)"
                          strokeWidth={1}
                        />
                        <text
                          x={89}
                          y={clamp(botTransform.toScreenY(summary.asymptote) - 8, 18, BOT_H - 10)}
                          textAnchor="middle"
                          fontSize="10.2"
                          fontWeight="700"
                          fill="var(--math-secant)"
                          fontFamily="var(--font-mono)"
                        >
                          Limit −1/k = {formatNum(summary.asymptote, 3)}
                        </text>
                      </g>
                    )}
                  </>
                )}

                {/* Accumulated area curve A(x) */}
                <path
                  d={botAreaCurvePath}
                  fill="none"
                  stroke="var(--math-area)"
                  strokeWidth="var(--math-curve-width)"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ filter: 'var(--math-glow)' }}
                />

                {/* Tangent line segment on ln(x) */}
                {mode === 'ln' && (
                  <line
                    x1={botTransform.toScreenX(tanX1)}
                    y1={botTransform.toScreenY(tanY1)}
                    x2={botTransform.toScreenX(tanX2)}
                    y2={botTransform.toScreenY(tanY2)}
                    stroke="var(--math-secant)"
                    strokeWidth={2}
                  />
                )}

                {/* Height marker on exp mode */}
                {mode === 'exp' && (
                  <circle
                    cx={xSx}
                    cy={botHeightYAtX}
                    r={5}
                    fill="var(--math-curve)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={1.8}
                  />
                )}

                {/* Vertical guide at x in bottom panel */}
                <line
                  x1={xSx}
                  y1={botTransform.toScreenY(0)}
                  x2={xSx}
                  y2={botAreaYAtX}
                  stroke="var(--math-handle-q)"
                  strokeWidth={1.6}
                  strokeDasharray="4 3"
                />

                {/* Draggable point (x, A(x)) */}
                <g
                  onPointerDown={handleDragStart}
                  style={{ cursor: dragging ? 'grabbing' : 'ew-resize' }}
                  role="slider"
                  aria-label="Drag accumulation point along x"
                  aria-valuenow={Number(summary.x.toFixed(2))}
                >
                  <circle cx={xSx} cy={botAreaYAtX} r={22} fill="transparent" />
                  <circle
                    cx={xSx}
                    cy={botAreaYAtX}
                    r={7.5}
                    fill={areaFillColor}
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2.4}
                  />
                </g>

                {/* Point coordinate badge */}
                <g
                  transform={`translate(${clamp(xSx + 12, 8, PANEL_W - 148)}, ${clamp(botAreaYAtX - 26, 8, BOT_H - 28)})`}
                >
                  <rect
                    x={0}
                    y={0}
                    width={138}
                    height={22}
                    rx={5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-callout-border)"
                    strokeWidth={1}
                  />
                  <text
                    x={69}
                    y={14.5}
                    textAnchor="middle"
                    fontSize="10.2"
                    fontWeight="700"
                    fill="var(--text-primary)"
                    fontFamily="var(--font-mono)"
                  >
                    ({formatNum(summary.x, 2)}, {formatNum(summary.signedArea, 3)})
                  </text>
                </g>
              </g>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex
              tex={
                mode === 'ln'
                  ? String.raw`y = \frac{1}{t}`
                  : String.raw`y = e^{${formatNum(summary.k, 2)}t}`
              }
            />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            {mode === 'ln' ? 'Positive area / ln(x)' : 'Accumulated area A(x)'}
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Backward (negative) area
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            {mode === 'ln' ? 'Tangent slope 1/x' : 'Asymptote −1/k (when k < 0)'}
          </span>
        </div>

        <div
          className="viz-controls-row"
          style={{
            gridTemplateColumns: mode === 'exp' ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)',
          }}
        >
          <label className="control-field">
            <div className="control-label-row">
              <span>Upper bound x</span>
              <span className="mono-val">x = {formatNum(summary.x, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={mode === 'ln' ? LN_X_MIN : EXP_X_MIN}
              max={mode === 'ln' ? LN_X_MAX : EXP_X_MAX}
              step={0.02}
              value={summary.x}
              onChange={(e) => {
                const val = Number(e.target.value);
                setActivePromptId('');
                if (mode === 'ln') setLnX(val);
                else setExpX(val);
              }}
            />
          </label>

          {mode === 'exp' && (
            <label className="control-field">
              <div className="control-label-row">
                <span>Growth / decay rate k (nonzero)</span>
                <span className="mono-val">k = {formatNum(summary.k, 2)}</span>
              </div>
              <input
                className="range-slider"
                type="range"
                min={EXP_K_MIN}
                max={EXP_K_MAX}
                step={0.05}
                value={summary.k}
                onChange={(e) => {
                  setRateK(sanitizeRateK(Number(e.target.value)));
                  setActivePromptId('');
                }}
              />
            </label>
          )}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Area Under 1/t &amp; e^(kt)</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Integral</span>
            <MathTex
              tex={
                mode === 'ln'
                  ? String.raw`\int_1^{${formatNum(summary.x, 2)}} \frac{1}{t}\,dt = ${formatNum(summary.signedArea, 4)}`
                  : String.raw`\int_0^{${formatNum(summary.x, 2)}} e^{${formatNum(summary.k, 2)}t}\,dt = ${formatNum(summary.signedArea, 4)}`
              }
            />
          </div>
          <div className="readout-row">
            <span>Curve height at x</span>
            <MathTex
              tex={
                mode === 'ln'
                  ? String.raw`\frac{1}{x} = ${formatNum(summary.integrandAtX, 4)}`
                  : String.raw`e^{kx} = ${formatNum(summary.integrandAtX, 4)}`
              }
            />
          </div>
          {mode === 'exp' && (
            <div className="readout-row">
              <span>Area vs height</span>
              <MathTex
                tex={String.raw`\frac{e^{kx} - 1}{k} - \frac{e^{kx}}{k} = ${formatNum(-1 / summary.k, 4)}`}
              />
            </div>
          )}
          {mode === 'ln' && (
            <div className="readout-row">
              <span>Exact match</span>
              <MathTex tex={String.raw`\ln(${formatNum(summary.x, 2)}) = ${formatNum(summary.signedArea, 4)}`} />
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

export default ExpLogIntegralsViz;
