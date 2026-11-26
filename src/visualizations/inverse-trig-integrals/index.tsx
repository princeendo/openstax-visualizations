import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  ARCSIN_VIEWPORT,
  ARCSIN_X_MAX,
  ARCSIN_X_MIN,
  ARCTAN_VIEWPORT,
  ARCTAN_X_MAX,
  ARCTAN_X_MIN,
  buildAngleSectorPath,
  buildArcPath,
  clampXForPreset,
  evaluateIntegrand,
  evaluateInverseTrigSummary,
  matchPiFractionLabel,
  sampleArcsinCurve,
  sampleArctanCurve,
  type InverseTrigPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

const LEFT_X = 20;
const LEFT_W = 376;
const PANEL_Y = 46;
const PANEL_H = 426;

const RIGHT_X = 414;
const RIGHT_W = 366;

// Right panel geometry constants
const CIRCLE_CX = 164;
const CIRCLE_CY = 213;
const CIRCLE_R = 132;

const TAN_VX = 104;
const TAN_VY = 213;
const TAN_BASE_PX = 48;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: InverseTrigPresetId;
  x: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'arcsin-half',
    title: '1. Area of 1/√(1 − t²) at x = 1/2 equals π/6',
    description:
      'Set x = 0.50: in a unit-hypotenuse right triangle, opposite side 1/2 gives a 30° = π/6 radian angle (≈ 0.5236)—matching the shaded area on the left!',
    preset: 'arcsin',
    x: 0.5,
  },
  {
    id: 'arctan-limit',
    title: '2. Why ∫₀^∞ dt/(1 + t²) = π/2',
    description:
      'Push x out to 4.0 on 1/(1 + t²): the bell curve’s tail gets tiny while the triangle’s vertical leg towers over base 1, steering θ toward the vertical asymptote π/2 ≈ 1.5708.',
    preset: 'arctan',
    x: 4.0,
  },
  {
    id: 'negative-symmetry',
    title: '3. Negative x flips angle and signed area',
    description:
      'Sweeping backward to x = −0.50 integrates from 0 to −0.50, making the signed area negative (−π/6 ≈ −0.5236) and swinging θ clockwise below the axis.',
    preset: 'arcsin',
    x: -0.5,
  },
];

function buildAreaPolygon(
  preset: InverseTrigPresetId,
  x: number,
  transform: ReturnType<typeof createPlotTransform>,
  steps = 160,
): string {
  if (Math.abs(x) < 1e-6) return '';
  const lo = Math.min(0, x);
  const hi = Math.max(0, x);
  const yZero = transform.toScreenY(0);
  const pts: string[] = [`${transform.toScreenX(lo).toFixed(2)},${yZero.toFixed(2)}`];

  for (let i = 0; i <= steps; i += 1) {
    const t = lo + (i / steps) * (hi - lo);
    const y = evaluateIntegrand(preset, t) ?? 0;
    const clampedY = clamp(y, transform.bounds.yMin - 1, transform.bounds.yMax + 1);
    pts.push(`${transform.toScreenX(t).toFixed(2)},${transform.toScreenY(clampedY).toFixed(2)}`);
  }

  pts.push(`${transform.toScreenX(hi).toFixed(2)},${yZero.toFixed(2)}`);
  return pts.join(' ');
}

export function InverseTrigIntegralsViz() {
  const [preset, setPreset] = useState<InverseTrigPresetId>('arcsin');
  const [arcsinX, setArcsinX] = useState<number>(0.5);
  const [arctanX, setArctanX] = useState<number>(1.0);
  const [dragging, setDragging] = useState<'left' | 'right' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('arcsin-half');

  const svgRef = useRef<SVGSVGElement | null>(null);

  const rawX = preset === 'arcsin' ? arcsinX : arctanX;
  const summary = useMemo(() => evaluateInverseTrigSummary(preset, rawX), [preset, rawX]);
  const viewport = preset === 'arcsin' ? ARCSIN_VIEWPORT : ARCTAN_VIEWPORT;

  const transform = useMemo(
    () => createPlotTransform(viewport, LEFT_W, PANEL_H),
    [viewport],
  );

  const curvePath = useMemo(() => {
    const pts =
      preset === 'arcsin'
        ? sampleArcsinCurve(240)
        : sampleArctanCurve(viewport.xMin, viewport.xMax, 240);
    return buildPolylinePath(pts, transform);
  }, [preset, viewport, transform]);

  const areaPolygon = useMemo(
    () => buildAreaPolygon(preset, summary.x, transform, 160),
    [preset, summary.x, transform],
  );

  const setCurrentX = (nextVal: number) => {
    const clamped = clampXForPreset(preset, nextVal);
    if (preset === 'arcsin') {
      const snapped =
        Math.abs(clamped - 0.5) < 0.025
          ? 0.5
          : Math.abs(clamped + 0.5) < 0.025
            ? -0.5
            : Math.abs(clamped) < 0.025
              ? 0
              : clamped;
      setArcsinX(snapped);
    } else {
      const snapped =
        Math.abs(clamped - 1) < 0.08
          ? 1
          : Math.abs(clamped + 1) < 0.08
            ? -1
            : Math.abs(clamped) < 0.08
              ? 0
              : clamped;
      setArctanX(snapped);
    }
  };

  const updateFromPointer = (which: 'left' | 'right', clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const svgX = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    const svgY = ((clientY - rect.top) / rect.height) * SVG_HEIGHT;

    setActivePromptId('');
    if (which === 'left') {
      const localX = clamp(svgX - LEFT_X, 0, LEFT_W);
      setCurrentX(transform.toWorldX(localX));
    } else {
      const localX = svgX - RIGHT_X;
      const localY = svgY - PANEL_Y;
      if (preset === 'arcsin') {
        const dx = Math.max(0.05, localX - CIRCLE_CX);
        const dy = -(localY - CIRCLE_CY);
        const angle = Math.atan2(dy, dx);
        setCurrentX(Math.sin(angle));
      } else {
        const nextX = (TAN_VY - localY) / TAN_BASE_PX;
        setCurrentX(nextX);
      }
    }
  };

  const handlePointerDown =
    (which: 'left' | 'right') => (event: React.PointerEvent<SVGGElement>) => {
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(which);
      updateFromPointer(which, event.clientX, event.clientY);
    };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    updateFromPointer(dragging, event.clientX, event.clientY);
  };

  const handleSvgPointerUp = () => {
    setDragging(null);
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    if (prompt.preset === 'arcsin') {
      setArcsinX(prompt.x);
    } else {
      setArctanX(prompt.x);
    }
    setActivePromptId(prompt.id);
  };

  const zeroY = transform.toScreenY(0);
  const zeroX = transform.toScreenX(0);
  const xSx = transform.toScreenX(summary.x);
  const curveYSx = transform.toScreenY(
    clamp(summary.integrandAtX, viewport.yMin, viewport.yMax + 0.5),
  );
  const accentColor = summary.isNegative ? 'var(--math-tangent)' : 'var(--math-area)';
  const piFraction = matchPiFractionLabel(summary.theta);

  // Pill overlap avoidance on left panel axis
  const closeToZero = Math.abs(xSx - zeroX) < 74;
  const zeroPillX = clamp(zeroX - 24, 4, LEFT_W - 52);
  const xPillX = clamp(xSx - 34, 4, LEFT_W - 72);
  const zeroPillY = closeToZero ? clamp(zeroY - 32, 6, PANEL_H - 22) : clamp(zeroY + 10, 6, PANEL_H - 22);
  const xPillY = clamp(zeroY + 10, 6, PANEL_H - 22);

  // Arcsin unit-circle right-panel coordinates
  const cosTheta = Math.cos(summary.theta);
  const sinTheta = Math.sin(summary.theta);
  const circlePtX = CIRCLE_CX + CIRCLE_R * cosTheta;
  const circlePtY = CIRCLE_CY - CIRCLE_R * sinTheta;
  const circleBaseX = CIRCLE_CX + CIRCLE_R * cosTheta;

  // Arctan right-triangle right-panel coordinates
  const tanTipX = TAN_VX + TAN_BASE_PX;
  const tanTipY = TAN_VY - summary.x * TAN_BASE_PX;

  const intuitionMessage = useMemo(() => {
    if (preset === 'arcsin') {
      if (Math.abs(summary.x) > 0.85) {
        return `Near x = ${formatNum(summary.x, 2)}, 1/√(1−t²) shoots up toward its vertical asymptote at t = ±1, yet the total area converges cleanly to ±π/2 ≈ ±1.5708 because the angle reaches ±90°!`;
      }
      if (summary.isNegative) {
        return `Integrating from 0 backward to x = ${formatNum(summary.x, 2)} flips the shaded area negative (${formatNum(summary.theta, 4)}), matching the clockwise angle θ = ${formatNum(summary.thetaDegrees, 1)}°.`;
      }
      return `On the unit circle (hypotenuse = 1), the opposite side is x = ${formatNum(summary.x, 2)}, so the arc length along the rim equals θ = ${formatNum(summary.theta, 4)} rad—identical to the shaded integral!`;
    }

    if (Math.abs(summary.x) >= 3.2) {
      return `With height x = ${formatNum(summary.x, 2)} and base 1, the triangle grows steep while 1/(1+t²) shrinks toward 0. Even as x → ±∞, θ never passes ±π/2 ≈ ±1.5708!`;
    }
    if (summary.isNegative) {
      return `For x = ${formatNum(summary.x, 2)} < 0, integrating backward from 0 produces negative area ${formatNum(summary.theta, 4)}, matching the downward triangle angle θ = ${formatNum(summary.thetaDegrees, 1)}°.`;
    }
    return `Every slice of area under 1/(1+t²) from 0 to x adds an equal amount of radian sweep θ to the base-1 right triangle: Area = θ = ${formatNum(summary.theta, 4)} rad.`;
  }, [preset, summary]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose inverse trig integral">
            <button
              type="button"
              className={`btn btn-sm ${preset === 'arcsin' ? 'is-selected' : ''}`}
              aria-label="Arcsine integral 1 over square root of 1 minus t squared"
              onClick={() => {
                setPreset('arcsin');
                setActivePromptId('');
              }}
            >
              <MathTex tex={String.raw`\int_0^x \frac{dt}{\sqrt{1-t^2}} = \arcsin x`} />
            </button>
            <button
              type="button"
              className={`btn btn-sm ${preset === 'arctan' ? 'is-selected' : ''}`}
              aria-label="Arctangent integral 1 over 1 plus t squared"
              onClick={() => {
                setPreset('arctan');
                setActivePromptId('');
              }}
            >
              <MathTex tex={String.raw`\int_0^x \frac{dt}{1+t^2} = \arctan x`} />
            </button>
          </div>

          <div className="preset-pills">
            {preset === 'arcsin' ? (
              <>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setArcsinX(-0.5);
                    setActivePromptId('');
                  }}
                >
                  x = −0.5
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setArcsinX(0.5);
                    setActivePromptId('');
                  }}
                >
                  x = 0.5
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setArcsinX(Math.SQRT1_2);
                    setActivePromptId('');
                  }}
                >
                  x = √2/2
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setArctanX(-1);
                    setActivePromptId('');
                  }}
                >
                  x = −1
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setArctanX(1);
                    setActivePromptId('');
                  }}
                >
                  x = 1
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setArctanX(4);
                    setActivePromptId('');
                  }}
                >
                  x = 4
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
            aria-label="Geometry of arcsine and arctangent integrals"
          >
            <defs>
              <clipPath id="invtrig-left-clip">
                <rect x={0} y={0} width={LEFT_W} height={PANEL_H} rx={6} />
              </clipPath>
              <clipPath id="invtrig-right-clip">
                <rect x={0} y={0} width={RIGHT_W} height={PANEL_H} rx={6} />
              </clipPath>
            </defs>

            {/* Panel titles */}
            <text
              x={LEFT_X}
              y={26}
              fontSize="12.5"
              fontWeight="700"
              fill="var(--text-primary)"
              fontFamily="var(--font-sans)"
            >
              {preset === 'arcsin'
                ? 'Signed Area Under 1/√(1 − t²)'
                : 'Signed Area Under 1/(1 + t²)'}
            </text>

            <text
              x={RIGHT_X}
              y={26}
              fontSize="12.5"
              fontWeight="700"
              fill="var(--text-primary)"
              fontFamily="var(--font-sans)"
            >
              {preset === 'arcsin'
                ? 'Unit Circle Angle θ = arcsin(x)'
                : 'Right Triangle Angle θ = arctan(x)'}
            </text>

            {/* LEFT PANEL: INTEGRAL */}
            <g transform={`translate(${LEFT_X}, ${PANEL_Y})`}>
              <rect
                x={0}
                y={0}
                width={LEFT_W}
                height={PANEL_H}
                rx={6}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1.1}
              />

              <g clipPath="url(#invtrig-left-clip)">
                <PlotGrid transform={transform} xLabel="t" yLabel="y" />

                {/* Vertical asymptotes at t = ±1 for arcsin */}
                {preset === 'arcsin' && (
                  <>
                    <line
                      x1={transform.toScreenX(-1)}
                      y1={0}
                      x2={transform.toScreenX(-1)}
                      y2={PANEL_H}
                      stroke="var(--math-tangent)"
                      strokeWidth={1.3}
                      strokeDasharray="5 4"
                      opacity={0.6}
                    />
                    <line
                      x1={transform.toScreenX(1)}
                      y1={0}
                      x2={transform.toScreenX(1)}
                      y2={PANEL_H}
                      stroke="var(--math-tangent)"
                      strokeWidth={1.3}
                      strokeDasharray="5 4"
                      opacity={0.6}
                    />
                    <rect
                      x={transform.toScreenX(-1) - 22}
                      y={10}
                      width={44}
                      height={19}
                      rx={4}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-tangent)"
                      strokeWidth={1}
                    />
                    <text
                      x={transform.toScreenX(-1)}
                      y={23}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill="var(--math-tangent)"
                      fontFamily="var(--font-mono)"
                    >
                      t=−1
                    </text>
                    <rect
                      x={transform.toScreenX(1) - 22}
                      y={10}
                      width={44}
                      height={19}
                      rx={4}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-tangent)"
                      strokeWidth={1}
                    />
                    <text
                      x={transform.toScreenX(1)}
                      y={23}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill="var(--math-tangent)"
                      fontFamily="var(--font-mono)"
                    >
                      t=+1
                    </text>
                  </>
                )}

                {/* Shaded signed area */}
                {areaPolygon && (
                  <polygon points={areaPolygon} fill={accentColor} fillOpacity={0.25} />
                )}

                {/* Curve */}
                <path
                  d={curvePath}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth="var(--math-curve-width)"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ filter: 'var(--math-glow)' }}
                />

                {/* Vertical guide at x */}
                <line
                  x1={xSx}
                  y1={zeroY}
                  x2={xSx}
                  y2={curveYSx}
                  stroke="var(--math-handle-q)"
                  strokeWidth={1.8}
                  strokeDasharray="4 3"
                />

                {/* Sweep arrow along axis */}
                {Math.abs(xSx - zeroX) > 10 && (
                  <g>
                    <line
                      x1={zeroX}
                      y1={zeroY}
                      x2={xSx}
                      y2={zeroY}
                      stroke={accentColor}
                      strokeWidth={3.2}
                    />
                    <polygon
                      points={
                        xSx >= zeroX
                          ? `${xSx},${zeroY} ${xSx - 9},${zeroY - 5} ${xSx - 9},${zeroY + 5}`
                          : `${xSx},${zeroY} ${xSx + 9},${zeroY - 5} ${xSx + 9},${zeroY + 5}`
                      }
                      fill={accentColor}
                    />
                  </g>
                )}

                {/* Anchor at t = 0 */}
                <circle
                  cx={zeroX}
                  cy={zeroY}
                  r={5.5}
                  fill="var(--math-handle-p)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
                <rect
                  x={zeroPillX}
                  y={zeroPillY}
                  width={48}
                  height={19}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-callout-border)"
                  strokeWidth={1}
                />
                <text
                  x={zeroPillX + 24}
                  y={zeroPillY + 13}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fill="var(--math-curve)"
                  fontFamily="var(--font-mono)"
                >
                  t=0
                </text>

                {/* Draggable handle x */}
                <g
                  onPointerDown={handlePointerDown('left')}
                  style={{ cursor: dragging === 'left' ? 'grabbing' : 'ew-resize' }}
                  role="slider"
                  aria-label="Drag upper integration bound x"
                  aria-valuenow={Number(summary.x.toFixed(2))}
                >
                  <circle cx={xSx} cy={zeroY} r={22} fill="transparent" />
                  <circle
                    cx={xSx}
                    cy={zeroY}
                    r={8.5}
                    fill="var(--math-handle-q)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2.5}
                  />
                  <rect
                    x={xPillX}
                    y={xPillY}
                    width={68}
                    height={19}
                    rx={5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-callout-border)"
                    strokeWidth={1}
                  />
                  <text
                    x={xPillX + 34}
                    y={xPillY + 13}
                    textAnchor="middle"
                    fontSize="10.2"
                    fontWeight="700"
                    fill="var(--math-secant)"
                    fontFamily="var(--font-mono)"
                  >
                    x={formatNum(summary.x, 2)}
                  </text>
                </g>

                {/* Area badge */}
                <g transform={`translate(${LEFT_W - 152}, ${PANEL_H - 36})`}>
                  <rect
                    x={0}
                    y={0}
                    width={142}
                    height={26}
                    rx={6}
                    fill="var(--math-callout-bg)"
                    stroke={accentColor}
                    strokeWidth={1.2}
                  />
                  <text
                    x={71}
                    y={17}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill={accentColor}
                    fontFamily="var(--font-mono)"
                  >
                    Area = {formatNum(summary.theta, 4)}
                  </text>
                </g>
              </g>
            </g>

            {/* RIGHT PANEL: GEOMETRY */}
            <g transform={`translate(${RIGHT_X}, ${PANEL_Y})`}>
              <rect
                x={0}
                y={0}
                width={RIGHT_W}
                height={PANEL_H}
                rx={6}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1.1}
              />

              <g clipPath="url(#invtrig-right-clip)">
                {preset === 'arcsin' ? (
                  <>
                    {/* Axes */}
                    <line
                      x1={16}
                      y1={CIRCLE_CY}
                      x2={RIGHT_W - 16}
                      y2={CIRCLE_CY}
                      stroke="var(--math-axis)"
                      strokeWidth={1.3}
                    />
                    <line
                      x1={CIRCLE_CX}
                      y1={16}
                      x2={CIRCLE_CX}
                      y2={PANEL_H - 16}
                      stroke="var(--math-axis)"
                      strokeWidth={1.3}
                    />

                    {/* Unit circle */}
                    <circle
                      cx={CIRCLE_CX}
                      cy={CIRCLE_CY}
                      r={CIRCLE_R}
                      fill="none"
                      stroke="var(--math-grid-major)"
                      strokeWidth={2}
                    />

                    {/* Inner angle sector */}
                    {Math.abs(summary.theta) > 1e-4 && (
                      <path
                        d={buildAngleSectorPath(CIRCLE_CX, CIRCLE_CY, 44, summary.theta)}
                        fill={accentColor}
                        fillOpacity={0.22}
                      />
                    )}

                    {/* Unit circle arc of length |theta| */}
                    {Math.abs(summary.theta) > 1e-4 && (
                      <path
                        d={buildArcPath(CIRCLE_CX, CIRCLE_CY, CIRCLE_R, summary.theta)}
                        fill="none"
                        stroke={accentColor}
                        strokeWidth={4.2}
                        strokeLinecap="round"
                      />
                    )}

                    {/* Right triangle */}
                    <polygon
                      points={`${CIRCLE_CX},${CIRCLE_CY} ${circleBaseX},${CIRCLE_CY} ${circlePtX},${circlePtY}`}
                      fill="var(--math-curve)"
                      fillOpacity={0.12}
                    />
                    {/* Adjacent leg */}
                    <line
                      x1={CIRCLE_CX}
                      y1={CIRCLE_CY}
                      x2={circleBaseX}
                      y2={CIRCLE_CY}
                      stroke="var(--math-axis-label)"
                      strokeWidth={2}
                    />
                    {/* Opposite leg = x */}
                    <line
                      x1={circleBaseX}
                      y1={CIRCLE_CY}
                      x2={circlePtX}
                      y2={circlePtY}
                      stroke="var(--math-secant)"
                      strokeWidth={2.8}
                    />
                    {/* Hypotenuse = 1 */}
                    <line
                      x1={CIRCLE_CX}
                      y1={CIRCLE_CY}
                      x2={circlePtX}
                      y2={circlePtY}
                      stroke="var(--math-curve)"
                      strokeWidth={2.6}
                    />

                    {/* Right-angle square */}
                    {Math.abs(summary.x) > 0.08 && summary.adjacent > 0.12 && (
                      <path
                        d={`M ${circleBaseX - 10} ${CIRCLE_CY} L ${circleBaseX - 10} ${CIRCLE_CY + (summary.x > 0 ? -10 : 10)} L ${circleBaseX} ${CIRCLE_CY + (summary.x > 0 ? -10 : 10)}`}
                        fill="none"
                        stroke="var(--math-axis-label)"
                        strokeWidth={1.3}
                      />
                    )}

                    {/* Hypotenuse label */}
                    <g
                      transform={`translate(${0.5 * (CIRCLE_CX + circlePtX) - 28}, ${0.5 * (CIRCLE_CY + circlePtY) - 24})`}
                    >
                      <rect
                        x={0}
                        y={0}
                        width={56}
                        height={19}
                        rx={4}
                        fill="var(--math-callout-bg)"
                        stroke="var(--math-callout-border)"
                        strokeWidth={1}
                      />
                      <text
                        x={28}
                        y={13}
                        textAnchor="middle"
                        fontSize="10.2"
                        fontWeight="700"
                        fill="var(--math-curve)"
                        fontFamily="var(--font-mono)"
                      >
                        hyp = 1
                      </text>
                    </g>

                    {/* Opposite label */}
                    <g
                      transform={`translate(${clamp(circleBaseX + 10, 8, RIGHT_W - 86)}, ${0.5 * (CIRCLE_CY + circlePtY) - 9})`}
                    >
                      <rect
                        x={0}
                        y={0}
                        width={76}
                        height={19}
                        rx={4}
                        fill="var(--math-callout-bg)"
                        stroke="var(--math-secant)"
                        strokeWidth={1}
                      />
                      <text
                        x={38}
                        y={13}
                        textAnchor="middle"
                        fontSize="10.2"
                        fontWeight="700"
                        fill="var(--math-secant)"
                        fontFamily="var(--font-mono)"
                      >
                        opp={formatNum(summary.x, 2)}
                      </text>
                    </g>

                    {/* Draggable handle on unit circle */}
                    <g
                      onPointerDown={handlePointerDown('right')}
                      style={{ cursor: dragging === 'right' ? 'grabbing' : 'grab' }}
                      role="slider"
                      aria-label="Drag point on unit circle to set x = sin(theta)"
                      aria-valuenow={Number(summary.x.toFixed(2))}
                    >
                      <circle cx={circlePtX} cy={circlePtY} r={22} fill="transparent" />
                      <circle
                        cx={circlePtX}
                        cy={circlePtY}
                        r={8}
                        fill="var(--math-handle-q)"
                        stroke="var(--math-handle-ring)"
                        strokeWidth={2.4}
                      />
                    </g>
                  </>
                ) : (
                  <>
                    {/* Arctan right triangle */}
                    {/* Horizontal axis through vertex */}
                    <line
                      x1={20}
                      y1={TAN_VY}
                      x2={RIGHT_W - 20}
                      y2={TAN_VY}
                      stroke="var(--math-axis)"
                      strokeWidth={1.3}
                    />
                    {/* Vertical asymptote line theta -> ±pi/2 */}
                    <line
                      x1={TAN_VX}
                      y1={16}
                      x2={TAN_VX}
                      y2={PANEL_H - 16}
                      stroke="var(--math-tangent)"
                      strokeWidth={1.2}
                      strokeDasharray="5 4"
                      opacity={0.55}
                    />

                    {/* Dashed unit circle centered at vertex */}
                    <circle
                      cx={TAN_VX}
                      cy={TAN_VY}
                      r={TAN_BASE_PX}
                      fill="none"
                      stroke="var(--math-grid-major)"
                      strokeWidth={1.4}
                      strokeDasharray="3 3"
                    />

                    {/* Angle sector + unit arc of length |theta| */}
                    {Math.abs(summary.theta) > 1e-4 && (
                      <>
                        <path
                          d={buildAngleSectorPath(TAN_VX, TAN_VY, TAN_BASE_PX, summary.theta)}
                          fill={accentColor}
                          fillOpacity={0.22}
                        />
                        <path
                          d={buildArcPath(TAN_VX, TAN_VY, TAN_BASE_PX, summary.theta)}
                          fill="none"
                          stroke={accentColor}
                          strokeWidth={3.8}
                          strokeLinecap="round"
                        />
                      </>
                    )}

                    {/* Right triangle */}
                    <polygon
                      points={`${TAN_VX},${TAN_VY} ${tanTipX},${TAN_VY} ${tanTipX},${tanTipY}`}
                      fill="var(--math-curve)"
                      fillOpacity={0.12}
                    />
                    {/* Base = 1 */}
                    <line
                      x1={TAN_VX}
                      y1={TAN_VY}
                      x2={tanTipX}
                      y2={TAN_VY}
                      stroke="var(--math-axis-label)"
                      strokeWidth={2.4}
                    />
                    {/* Height = x */}
                    <line
                      x1={tanTipX}
                      y1={TAN_VY}
                      x2={tanTipX}
                      y2={tanTipY}
                      stroke="var(--math-secant)"
                      strokeWidth={2.8}
                    />
                    {/* Hypotenuse */}
                    <line
                      x1={TAN_VX}
                      y1={TAN_VY}
                      x2={tanTipX}
                      y2={tanTipY}
                      stroke="var(--math-curve)"
                      strokeWidth={2.6}
                    />

                    {/* Right-angle square */}
                    {Math.abs(summary.x) > 0.2 && (
                      <path
                        d={`M ${tanTipX - 9} ${TAN_VY} L ${tanTipX - 9} ${TAN_VY + (summary.x > 0 ? -9 : 9)} L ${tanTipX} ${TAN_VY + (summary.x > 0 ? -9 : 9)}`}
                        fill="none"
                        stroke="var(--math-axis-label)"
                        strokeWidth={1.3}
                      />
                    )}

                    {/* Base label */}
                    <rect
                      x={TAN_VX + 2}
                      y={TAN_VY + (summary.x >= 0 ? 10 : -29)}
                      width={68}
                      height={19}
                      rx={4}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-callout-border)"
                      strokeWidth={1}
                    />
                    <text
                      x={TAN_VX + 36}
                      y={TAN_VY + (summary.x >= 0 ? 23 : -16)}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill="var(--text-secondary)"
                      fontFamily="var(--font-mono)"
                    >
                      base = 1
                    </text>

                    {/* Height = x label */}
                    <g
                      transform={`translate(${tanTipX + 12}, ${clamp(0.5 * (TAN_VY + tanTipY) - 10, 14, PANEL_H - 30)})`}
                    >
                      <rect
                        x={0}
                        y={0}
                        width={82}
                        height={20}
                        rx={4}
                        fill="var(--math-callout-bg)"
                        stroke="var(--math-secant)"
                        strokeWidth={1}
                      />
                      <text
                        x={41}
                        y={13.5}
                        textAnchor="middle"
                        fontSize="10.2"
                        fontWeight="700"
                        fill="var(--math-secant)"
                        fontFamily="var(--font-mono)"
                      >
                        opp={formatNum(summary.x, 2)}
                      </text>
                    </g>

                    {/* Asymptote label */}
                    <rect
                      x={12}
                      y={12}
                      width={136}
                      height={20}
                      rx={4}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-tangent)"
                      strokeWidth={1}
                    />
                    <text
                      x={80}
                      y={25.5}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill="var(--math-tangent)"
                      fontFamily="var(--font-mono)"
                    >
                      limit θ = ±π/2
                    </text>

                    {/* Draggable tip handle */}
                    <g
                      onPointerDown={handlePointerDown('right')}
                      style={{ cursor: dragging === 'right' ? 'grabbing' : 'ns-resize' }}
                      role="slider"
                      aria-label="Drag vertical opposite leg height x"
                      aria-valuenow={Number(summary.x.toFixed(2))}
                    >
                      <circle cx={tanTipX} cy={tanTipY} r={22} fill="transparent" />
                      <circle
                        cx={tanTipX}
                        cy={tanTipY}
                        r={8}
                        fill="var(--math-handle-q)"
                        stroke="var(--math-handle-ring)"
                        strokeWidth={2.4}
                      />
                    </g>
                  </>
                )}

                {/* Angle readout badge in right panel */}
                <g transform={`translate(${RIGHT_W - 196}, ${PANEL_H - 42})`}>
                  <rect
                    x={0}
                    y={0}
                    width={186}
                    height={32}
                    rx={6}
                    fill="var(--math-callout-bg)"
                    stroke={accentColor}
                    strokeWidth={1.2}
                  />
                  <text
                    x={93}
                    y={20}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill={accentColor}
                    fontFamily="var(--font-mono)"
                  >
                    θ = {formatNum(summary.theta, 4)} rad{piFraction ? ` (${piFraction})` : ''}
                  </text>
                </g>
              </g>
            </g>

            {/* Bottom Equivalence Banner */}
            <g transform="translate(80, 492)">
              <rect
                x={0}
                y={0}
                width={640}
                height={36}
                rx={8}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1.2}
              />
              <text
                x={320}
                y={22.5}
                textAnchor="middle"
                fontSize="12"
                fontWeight="700"
                fill="var(--text-primary)"
                fontFamily="var(--font-mono)"
              >
                Shaded Area = {formatNum(summary.theta, 4)}   ≡   Angle θ = {formatNum(summary.theta, 4)} rad ({formatNum(summary.thetaDegrees, 1)}°)
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex
              tex={
                preset === 'arcsin'
                  ? String.raw`\frac{1}{\sqrt{1-t^2}}`
                  : String.raw`\frac{1}{1+t^2}`
              }
            />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            Positive area = arc length θ (rad)
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Negative area (x &lt; 0)
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            Opposite side x
          </span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Upper bound / opposite side x</span>
              <span className="mono-val">x = {formatNum(summary.x, 3)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={preset === 'arcsin' ? ARCSIN_X_MIN : ARCTAN_X_MIN}
              max={preset === 'arcsin' ? ARCSIN_X_MAX : ARCTAN_X_MAX}
              step={preset === 'arcsin' ? 0.01 : 0.05}
              value={summary.x}
              onChange={(e) => {
                setCurrentX(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Inverse Trig Integrals &amp; Angles</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Integral</span>
            <MathTex
              tex={
                preset === 'arcsin'
                  ? String.raw`\int_0^{${formatNum(summary.x, 2)}} \frac{dt}{\sqrt{1-t^2}} = ${formatNum(summary.theta, 4)}`
                  : String.raw`\int_0^{${formatNum(summary.x, 2)}} \frac{dt}{1+t^2} = ${formatNum(summary.theta, 4)}`
              }
            />
          </div>
          <div className="readout-row">
            <span>Angle θ (rad)</span>
            <MathTex
              tex={
                piFraction
                  ? String.raw`\theta = ${formatNum(summary.theta, 4)} = ${piFraction}`
                  : String.raw`\theta = ${formatNum(summary.theta, 4)}\text{ rad}`
              }
            />
          </div>
          <div className="readout-row">
            <span>Angle (deg)</span>
            <MathTex tex={String.raw`${formatNum(summary.thetaDegrees, 2)}^\circ`} />
          </div>
          <div className="readout-row">
            <span>Triangle sides</span>
            <MathTex
              tex={String.raw`\text{opp}=${formatNum(summary.opposite, 2)},\; \text{adj}=${formatNum(summary.adjacent, 2)},\; \text{hyp}=${formatNum(summary.hypotenuse, 2)}`}
            />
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

export default InverseTrigIntegralsViz;
