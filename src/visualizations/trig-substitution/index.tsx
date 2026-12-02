import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  TRIG_SUB_PRESETS,
  evaluateTrigSub,
  evaluateTrigSubIntegrand,
  getTrigSubPreset,
  sampleTrigSubCurve,
  xFromTheta,
  type TrigSubPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 540;

const LEFT_X = 20;
const PANEL_Y = 42;
const LEFT_W = 408;
const PANEL_H = 418;

const RIGHT_X = 446;
const RIGHT_W = 334;
const TRI_H = 304;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: TrigSubPresetId;
  x: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'sine-pi-6',
    title: '1. x = 2 sin θ at θ = π/6 (30°)',
    description:
      'Set x = 1 on √(4 − x²). The hypotenuse stays pinned to radius 2 while θ = π/6 forms a classic 1–√3–2 triangle, turning ∫ √(4−x²) dx into circle sector + triangle area.',
    preset: 'sqrt-a2-minus-x2',
    x: 1.0,
  },
  {
    id: 'tan-stretch',
    title: '2. Tangent triangle stretches for √(4 + x²)',
    description:
      'With x = 2 tan θ, the horizontal leg stays fixed at 2 while the vertical leg x stretches freely. At x = 2 (θ = π/4), both legs equal 2 and the hypotenuse is 2√2, simplifying dx/√(4+x²) to sec θ dθ.',
    preset: 'inv-sqrt-a2-plus-x2',
    x: 2.0,
  },
  {
    id: 'sec-hypotenuse',
    title: '3. Secant triangle puts x on the hypotenuse',
    description:
      'For √(x² − 4), x = 2 sec θ places x on the hypotenuse and 2 on the adjacent leg. At x = 4 (θ = π/3), the radical leg is 2√3 and the entire integral collapses to ½θ = π/6!',
    preset: 'inv-sqrt-x2-minus-a2',
    x: 4.0,
  },
];

export function TrigSubstitutionViz() {
  const [preset, setPreset] = useState<TrigSubPresetId>('sqrt-a2-minus-x2');
  const [x, setX] = useState<number>(1.0);
  const [activePromptId, setActivePromptId] = useState<string>('sine-pi-6');
  const [dragging, setDragging] = useState<'curve' | 'triangle' | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const meta = getTrigSubPreset(preset);
  const evalRes = useMemo(() => evaluateTrigSub(preset, x), [preset, x]);

  const leftTransform = useMemo(
    () => createPlotTransform(meta.viewport, LEFT_W, PANEL_H),
    [meta.viewport],
  );

  const curvePath = useMemo(() => {
    const pts = sampleTrigSubCurve(preset, 240);
    return buildPolylinePath(pts, leftTransform);
  }, [preset, leftTransform]);

  const areaPolygon = useMemo(() => {
    const start = evalRes.x0;
    const end = evalRes.x;
    if (Math.abs(end - start) < 1e-4) return '';

    const lo = Math.min(start, end);
    const hi = Math.max(start, end);
    const safeLo = preset === 'inv-sqrt-x2-minus-a2' ? Math.max(2.012, lo) : lo;
    const syZero = leftTransform.toScreenY(0);
    const sxLo = leftTransform.toScreenX(safeLo);
    const sxHi = leftTransform.toScreenX(hi);

    const pts: string[] = [`${sxLo.toFixed(2)},${syZero.toFixed(2)}`];
    const steps = 140;
    for (let i = 0; i <= steps; i += 1) {
      const t = safeLo + (i / steps) * (hi - safeLo);
      const val = evaluateTrigSubIntegrand(preset, t);
      const yClamped = val !== null ? clamp(val, 0, meta.viewport.yMax * 1.15) : meta.viewport.yMax;
      pts.push(
        `${leftTransform.toScreenX(t).toFixed(2)},${leftTransform.toScreenY(yClamped).toFixed(2)}`,
      );
    }
    pts.push(`${sxHi.toFixed(2)},${syZero.toFixed(2)}`);
    return pts.join(' ');
  }, [preset, evalRes.x, evalRes.x0, leftTransform, meta.viewport.yMax]);

  // Triangle geometry inside right pane (334 x 304)
  const triGeometry = useMemo(() => {
    const canBeNegative = preset !== 'inv-sqrt-x2-minus-a2';
    const baseX = 48;
    const cy = canBeNegative ? 152 : 254;
    const scale =
      preset === 'sqrt-a2-minus-x2'
        ? 86
        : preset === 'inv-sqrt-a2-plus-x2'
          ? 34
          : 44;

    const adjPx = evalRes.adj * scale;
    const oppPx = evalRes.opp * scale;
    const vx0 = baseX;
    const vy0 = cy;
    const vx1 = baseX + adjPx;
    const vy1 = cy;
    const vx2 = baseX + adjPx;
    const vy2 = cy - oppPx;

    return { baseX, cy, scale, adjPx, oppPx, vx0, vy0, vx1, vy1, vx2, vy2 };
  }, [preset, evalRes.adj, evalRes.opp]);

  const handleSelectPreset = (nextId: TrigSubPresetId) => {
    const nextMeta = getTrigSubPreset(nextId);
    setPreset(nextId);
    setX(nextMeta.defaultX);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setX(prompt.x);
    setActivePromptId(prompt.id);
  };

  const clientToSvg = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { sx: 0, sy: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      sx: ((clientX - rect.left) / rect.width) * SVG_WIDTH,
      sy: ((clientY - rect.top) / rect.height) * SVG_HEIGHT,
    };
  };

  const updateFromCurvePointer = (clientX: number) => {
    const { sx } = clientToSvg(clientX, 0);
    const localX = clamp(sx - LEFT_X, 0, LEFT_W);
    const nextX = clamp(leftTransform.toWorldX(localX), meta.xMin, meta.xMax);
    setX(nextX);
    setActivePromptId('');
  };

  const updateFromTrianglePointer = (clientX: number, clientY: number) => {
    const { sx, sy } = clientToSvg(clientX, clientY);
    const localX = sx - RIGHT_X;
    const localY = sy - PANEL_Y;
    const dx = Math.max(12, localX - triGeometry.vx0);
    const dy = triGeometry.vy0 - localY;

    if (preset === 'sqrt-a2-minus-x2') {
      const theta = clamp(Math.atan2(dy, dx), -Math.PI / 2 + 0.08, Math.PI / 2 - 0.08);
      setX(xFromTheta(preset, theta));
    } else if (preset === 'inv-sqrt-a2-plus-x2') {
      const oppWorld = dy / triGeometry.scale;
      setX(clamp(oppWorld, meta.xMin, meta.xMax));
    } else {
      const oppWorld = Math.max(0.45, dy / triGeometry.scale);
      const nextX = Math.sqrt(meta.a * meta.a + oppWorld * oppWorld);
      setX(clamp(nextX, meta.xMin, meta.xMax));
    }
    setActivePromptId('');
  };

  const handlePointerDownCurve = (event: React.PointerEvent<Element>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging('curve');
    updateFromCurvePointer(event.clientX);
  };

  const handlePointerDownTriangle = (event: React.PointerEvent<Element>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging('triangle');
    updateFromTrianglePointer(event.clientX, event.clientY);
  };

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (dragging === 'curve') {
      updateFromCurvePointer(event.clientX);
    } else if (dragging === 'triangle') {
      updateFromTrianglePointer(event.clientX, event.clientY);
    }
  };

  const handlePointerUp = () => {
    setDragging(null);
  };

  // Left pane handle screen positions
  const sxX = leftTransform.toScreenX(evalRes.x);
  const syZero = leftTransform.toScreenY(0);
  const syFx = leftTransform.toScreenY(clamp(evalRes.fx, 0, meta.viewport.yMax));

  // Triangle arc path for angle theta
  const { vx0, vy0, vx1, vy1, vx2, vy2, oppPx, adjPx, scale } = triGeometry;
  const absOpp = Math.abs(oppPx);
  const arcRadius = Math.min(34, Math.max(16, adjPx * 0.35));
  const arcEndX = vx0 + arcRadius * Math.cos(evalRes.theta);
  const arcEndY = vy0 - arcRadius * Math.sin(evalRes.theta);
  const arcSweep = evalRes.theta >= 0 ? 0 : 1;
  const arcPath =
    absOpp > 6
      ? `M ${vx0 + arcRadius} ${vy0} A ${arcRadius} ${arcRadius} 0 0 ${arcSweep} ${arcEndX.toFixed(2)} ${arcEndY.toFixed(2)}`
      : '';

  // Right angle marker size
  const sq = Math.min(12, Math.max(6, absOpp * 0.25, adjPx * 0.14));
  const sqYSign = oppPx >= 0 ? -1 : 1;

  // Hypotenuse label position (offset perpendicular away from triangle interior)
  const hypMidX = 0.5 * (vx0 + vx2);
  const hypMidY = 0.5 * (vy0 + vy2);
  const hypLenPx = Math.hypot(vx2 - vx0, vy2 - vy0);
  const normX = hypLenPx > 1 ? (vy2 - vy0) / hypLenPx : 0;
  const normY = hypLenPx > 1 ? -(vx2 - vx0) / hypLenPx : -1;
  const hypSide = oppPx >= 0 ? 1 : -1;
  const hypLabelX = clamp(hypMidX + normX * 24 * hypSide, 56, RIGHT_W - 60);
  const hypLabelY = clamp(hypMidY + normY * 24 * hypSide, 22, TRI_H - 20);

  // Opposite label position
  const oppLabelX = clamp(vx1 + 48, 60, RIGHT_W - 52);
  const oppLabelY = clamp(0.5 * (vy1 + vy2), 22, TRI_H - 22);

  // Adjacent label position
  const adjLabelX = clamp(0.5 * (vx0 + vx1), 54, RIGHT_W - 54);
  const adjLabelY = clamp(oppPx >= 0 ? vy0 + 22 : vy0 - 22, 22, TRI_H - 20);

  // Bottom theta bar
  const thetaBarX = 20;
  const thetaBarW = SVG_WIDTH - 40;
  const thetaMin = preset === 'inv-sqrt-x2-minus-a2' ? 0 : -Math.PI / 2;
  const thetaMax = Math.PI / 2;
  const thetaFrac = clamp((evalRes.theta - thetaMin) / (thetaMax - thetaMin), 0, 1);
  const thetaMarkerX = thetaBarX + thetaFrac * thetaBarW;
  const thetaZeroX = thetaBarX + ((0 - thetaMin) / (thetaMax - thetaMin)) * thetaBarW;

  const activePrompt = DISCOVERY_PROMPTS.find((p) => p.id === activePromptId) ?? null;

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Radical presets">
            {TRIG_SUB_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-label={p.label}
                className={`btn btn-sm ${preset === p.id ? 'is-selected' : ''}`}
                onClick={() => handleSelectPreset(p.id)}
              >
                <MathTex tex={p.shortTex} />
              </button>
            ))}
          </div>

          <button
            type="button"
            className="btn btn-sm"
            onClick={() => handleSelectPreset(preset)}
          >
            Reset x
          </button>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            style={{ aspectRatio: `${SVG_WIDTH} / ${SVG_HEIGHT}` }}
            role="img"
            aria-label="Trigonometric substitution integrand and synced reference right triangle"
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            <defs>
              <clipPath id="tsub-left-clip">
                <rect x={0} y={0} width={LEFT_W} height={PANEL_H} />
              </clipPath>
              <clipPath id="tsub-tri-clip">
                <rect x={0} y={0} width={RIGHT_W} height={TRI_H} />
              </clipPath>
            </defs>

            {/* Section titles */}
            <text
              x={LEFT_X}
              y={26}
              fill="var(--text-primary)"
              fontSize="13"
              fontWeight="700"
              fontFamily="var(--font-sans)"
            >
              Integrand Curve &amp; Accumulated Area
            </text>
            <text
              x={RIGHT_X}
              y={26}
              fill="var(--text-primary)"
              fontSize="13"
              fontWeight="700"
              fontFamily="var(--font-sans)"
            >
              Synced Reference Triangle
            </text>

            {/* LEFT PANE: Cartesian integrand */}
            <g
              transform={`translate(${LEFT_X}, ${PANEL_Y})`}
              onPointerDown={handlePointerDownCurve}
              style={{ cursor: dragging === 'curve' ? 'grabbing' : 'crosshair' }}
            >
              <rect
                x={0}
                y={0}
                width={LEFT_W}
                height={PANEL_H}
                fill="var(--math-canvas-bg)"
                stroke="var(--border-color)"
                strokeWidth={1}
              />

              <g clipPath="url(#tsub-left-clip)">
                <PlotGrid transform={leftTransform} xLabel="t" yLabel="y" />

                {areaPolygon && (
                  <polygon
                    points={areaPolygon}
                    fill={evalRes.x >= evalRes.x0 ? 'var(--math-area)' : 'var(--math-secant)'}
                    fillOpacity={0.28}
                  />
                )}

                {preset === 'inv-sqrt-x2-minus-a2' && (
                  <line
                    x1={leftTransform.toScreenX(2)}
                    y1={0}
                    x2={leftTransform.toScreenX(2)}
                    y2={PANEL_H}
                    stroke="var(--math-tangent)"
                    strokeWidth={1.3}
                    strokeDasharray="4 4"
                  />
                )}

                <path
                  d={curvePath}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth="var(--math-curve-width)"
                  style={{ filter: 'var(--math-glow)' }}
                />

                <line
                  x1={sxX}
                  y1={syZero}
                  x2={sxX}
                  y2={syFx}
                  stroke="var(--math-handle-p)"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                />

                {/* Area badge */}
                <g transform={`translate(${LEFT_W - 196}, 12)`}>
                  <rect
                    x={0}
                    y={0}
                    width={184}
                    height={26}
                    rx={6}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-area)"
                    strokeWidth={1.1}
                  />
                  <text
                    x={92}
                    y={17}
                    textAnchor="middle"
                    fill="var(--text-primary)"
                    fontSize="11"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                  >
                    {`Area = ${formatNum(evalRes.integral, 4)}`}
                  </text>
                </g>

                {/* Draggable handles */}
                <circle cx={sxX} cy={syFx} r={18} fill="transparent" />
                <circle
                  cx={sxX}
                  cy={syFx}
                  r={7}
                  fill="var(--math-handle-p)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2.3}
                />

                <circle cx={sxX} cy={syZero} r={18} fill="transparent" />
                <circle
                  cx={sxX}
                  cy={syZero}
                  r={6.5}
                  fill="var(--math-handle-q)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />

                <g
                  transform={`translate(${clamp(sxX, 46, LEFT_W - 46)}, ${clamp(
                    syZero + 22,
                    24,
                    PANEL_H - 14,
                  )})`}
                >
                  <rect
                    x={-38}
                    y={-10}
                    width={76}
                    height={20}
                    rx={5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-handle-q)"
                    strokeWidth={1}
                  />
                  <text
                    x={0}
                    y={4}
                    textAnchor="middle"
                    fill="var(--text-primary)"
                    fontSize="10.5"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                  >
                    {`x=${formatNum(evalRes.x, 2)}`}
                  </text>
                </g>
              </g>
            </g>

            {/* RIGHT PANE: Reference Right Triangle + Conversion Box */}
            <g transform={`translate(${RIGHT_X}, ${PANEL_Y})`}>
              <g
                onPointerDown={handlePointerDownTriangle}
                style={{ cursor: dragging === 'triangle' ? 'grabbing' : 'grab' }}
              >
                <rect
                  x={0}
                  y={0}
                  width={RIGHT_W}
                  height={TRI_H}
                  rx={8}
                  fill="var(--math-canvas-bg)"
                  stroke="var(--border-color)"
                  strokeWidth={1}
                />

                <g clipPath="url(#tsub-tri-clip)">
                  {/* Faint reference circle for sine substitution */}
                  {preset === 'sqrt-a2-minus-x2' && (
                    <circle
                      cx={vx0}
                      cy={vy0}
                      r={2 * scale}
                      fill="none"
                      stroke="var(--math-grid-major)"
                      strokeWidth={1.3}
                      strokeDasharray="4 4"
                    />
                  )}

                  {/* Triangle fill & sides */}
                  <polygon
                    points={`${vx0},${vy0} ${vx1},${vy1} ${vx2},${vy2}`}
                    fill="var(--bg-accent-soft)"
                    fillOpacity={0.75}
                  />

                  {/* Adjacent side */}
                  <line
                    x1={vx0}
                    y1={vy0}
                    x2={vx1}
                    y2={vy1}
                    stroke="var(--math-area)"
                    strokeWidth={2.8}
                  />

                  {/* Opposite side */}
                  <line
                    x1={vx1}
                    y1={vy1}
                    x2={vx2}
                    y2={vy2}
                    stroke="var(--math-secant)"
                    strokeWidth={2.8}
                  />

                  {/* Hypotenuse */}
                  <line
                    x1={vx0}
                    y1={vy0}
                    x2={vx2}
                    y2={vy2}
                    stroke="var(--math-curve)"
                    strokeWidth={3}
                  />

                  {/* Right angle square */}
                  {absOpp > 8 && (
                    <polyline
                      points={`${vx1 - sq},${vy1} ${vx1 - sq},${vy1 + sq * sqYSign} ${vx1},${
                        vy1 + sq * sqYSign
                      }`}
                      fill="none"
                      stroke="var(--math-axis)"
                      strokeWidth={1.4}
                    />
                  )}

                  {/* Angle arc */}
                  {arcPath && (
                    <path
                      d={arcPath}
                      fill="none"
                      stroke="var(--math-tangent)"
                      strokeWidth={2.2}
                    />
                  )}

                  {/* Angle badge top-right */}
                  <g transform={`translate(${RIGHT_W - 134}, 10)`}>
                    <rect
                      x={0}
                      y={0}
                      width={124}
                      height={26}
                      rx={6}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-tangent)"
                      strokeWidth={1.1}
                    />
                    <text
                      x={62}
                      y={17}
                      textAnchor="middle"
                      fill="var(--math-tangent)"
                      fontSize="11"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                    >
                      {`θ=${formatNum(evalRes.theta, 2)} (${formatNum(evalRes.thetaDeg, 0)}°)`}
                    </text>
                  </g>

                  {/* Adjacent side label */}
                  <g transform={`translate(${adjLabelX}, ${adjLabelY})`}>
                    <rect
                      x={-52}
                      y={-11}
                      width={104}
                      height={22}
                      rx={5}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-area)"
                      strokeWidth={1}
                    />
                    <text
                      x={0}
                      y={4}
                      textAnchor="middle"
                      fill="var(--text-primary)"
                      fontSize="10.5"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                    >
                      {`${meta.adjLabel}=${formatNum(evalRes.adj, 2)}`}
                    </text>
                  </g>

                  {/* Opposite side label */}
                  {absOpp > 10 && (
                    <g transform={`translate(${oppLabelX}, ${oppLabelY})`}>
                      <rect
                        x={-44}
                        y={-11}
                        width={88}
                        height={22}
                        rx={5}
                        fill="var(--math-callout-bg)"
                        stroke="var(--math-secant)"
                        strokeWidth={1}
                      />
                      <text
                        x={0}
                        y={4}
                        textAnchor="middle"
                        fill="var(--text-primary)"
                        fontSize="10.5"
                        fontWeight="700"
                        fontFamily="var(--font-mono)"
                      >
                        {`${meta.oppLabel}=${formatNum(evalRes.opp, 2)}`}
                      </text>
                    </g>
                  )}

                  {/* Hypotenuse label */}
                  <g transform={`translate(${hypLabelX}, ${hypLabelY})`}>
                    <rect
                      x={-52}
                      y={-11}
                      width={104}
                      height={22}
                      rx={5}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-curve)"
                      strokeWidth={1}
                    />
                    <text
                      x={0}
                      y={4}
                      textAnchor="middle"
                      fill="var(--text-primary)"
                      fontSize="10.5"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                    >
                      {`${meta.hypLabel}=${formatNum(evalRes.hyp, 2)}`}
                    </text>
                  </g>

                  {/* Draggable vertex on triangle */}
                  <circle cx={vx2} cy={vy2} r={18} fill="transparent" />
                  <circle
                    cx={vx2}
                    cy={vy2}
                    r={7}
                    fill="var(--math-handle-q)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2.2}
                  />
                </g>
              </g>

              {/* Radical Collapse Box */}
              <g transform={`translate(0, ${TRI_H + 12})`}>
                <rect
                  x={0}
                  y={0}
                  width={RIGHT_W}
                  height={PANEL_H - TRI_H - 12}
                  rx={8}
                  fill="var(--bg-subtle)"
                  stroke="var(--border-color)"
                  strokeWidth={1}
                />
                <text
                  x={14}
                  y={20}
                  fill="var(--text-muted)"
                  fontSize="10.5"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  ALGEBRAIC RADICAL → TRIG COLLAPSE
                </text>
                <text
                  x={14}
                  y={44}
                  fill="var(--math-curve)"
                  fontSize="12"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  {meta.subFormulaSvg}
                </text>
                <text
                  x={14}
                  y={66}
                  fill="var(--math-secant)"
                  fontSize="12"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  {meta.dxFormulaSvg}
                </text>
                <text
                  x={14}
                  y={88}
                  fill="var(--math-area)"
                  fontSize="12"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  {meta.radicalFormulaSvg}
                </text>
              </g>
            </g>

            {/* Bottom synced θ gauge */}
            <g transform="translate(0, 480)">
              <text
                x={thetaBarX}
                y={10}
                fill="var(--text-secondary)"
                fontSize="11.5"
                fontWeight="600"
                fontFamily="var(--font-mono)"
              >
                {`Synced angle θ = ${formatNum(evalRes.theta, 3)} rad (${formatNum(evalRes.thetaDeg, 1)}°)`}
              </text>
              <text
                x={SVG_WIDTH - thetaBarX}
                y={10}
                textAnchor="end"
                fill="var(--text-muted)"
                fontSize="11"
                fontFamily="var(--font-mono)"
              >
                Drag either the curve bound or triangle vertex
              </text>

              <line
                x1={thetaBarX}
                y1={28}
                x2={thetaBarX + thetaBarW}
                y2={28}
                stroke="var(--math-grid-major)"
                strokeWidth={5}
                strokeLinecap="round"
              />
              <line
                x1={thetaZeroX}
                y1={28}
                x2={thetaMarkerX}
                y2={28}
                stroke="var(--math-tangent)"
                strokeWidth={5}
                strokeLinecap="round"
              />
              <circle
                cx={thetaMarkerX}
                cy={28}
                r={6.5}
                fill="var(--math-tangent)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
              />
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Integrand / Hypotenuse
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            Area / Adjacent leg
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            Opposite leg
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Angle <MathTex tex="\theta" />
          </span>
        </div>

        <div className="viz-controls-row">
          <div className="control-field" style={{ gridColumn: 'span 2' }}>
            <div className="control-label-row">
              <span>Upper bound x</span>
              <span className="mono-val">
                x = {formatNum(evalRes.x, 3)} (θ = {formatNum(evalRes.theta, 3)} rad)
              </span>
            </div>
            <input
              type="range"
              className="range-slider"
              min={meta.xMin}
              max={meta.xMax}
              step={0.01}
              value={evalRes.x}
              onChange={(e) => {
                setX(clamp(Number(e.target.value), meta.xMin, meta.xMax));
                setActivePromptId('');
              }}
            />
          </div>

          <div className="control-field">
            <div className="control-label-row">
              <span>Angle θ snap</span>
            </div>
            <div className="zoom-presets">
              {[
                { label: 'π/6', aria: 'Set theta to pi over 6', val: Math.PI / 6 },
                { label: 'π/4', aria: 'Set theta to pi over 4', val: Math.PI / 4 },
                { label: 'π/3', aria: 'Set theta to pi over 3', val: Math.PI / 3 },
              ].map((btn) => (
                <button
                  key={btn.label}
                  type="button"
                  aria-label={btn.aria}
                  className={`btn btn-sm ${
                    Math.abs(evalRes.theta - btn.val) < 0.03 ? 'is-selected' : ''
                  }`}
                  onClick={() => {
                    setX(xFromTheta(preset, btn.val));
                    setActivePromptId('');
                  }}
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Reference Triangle Geometry</h2>

        <div className="math-readout-box">
          <div className="readout-row">
            <MathTex tex={meta.subTex} />
            <MathTex tex={meta.dxTex} />
          </div>
          <div className="readout-row">
            <MathTex tex={meta.radicalTex} />
            <MathTex tex={meta.collapsedIntegrandTex} />
          </div>
          <div className="readout-row">
            <MathTex tex={meta.integralTex} />
          </div>
          <div className="readout-row">
            <span>Definite integral value</span>
            <span className="mono-val">{formatNum(evalRes.integral, 4)}</span>
          </div>
          <div className="readout-row">
            <span>Pythagorean check</span>
            <span className="mono-val">
              {formatNum(evalRes.adj, 2)}² + {formatNum(Math.abs(evalRes.opp), 2)}² ={' '}
              {formatNum(evalRes.hyp, 2)}²
            </span>
          </div>
        </div>

        <div className="insight-callout">
          {activePrompt ? (
            activePrompt.description
          ) : (
            <>
              Every quadratic radical encodes two sides of a right triangle:{' '}
              <MathTex tex="a^2 - x^2" /> puts <MathTex tex="a" /> on the hypotenuse (
              <MathTex tex="\sin\theta" />
              ), <MathTex tex="a^2 + x^2" /> puts both legs perpendicular (
              <MathTex tex="\tan\theta" />
              ), and <MathTex tex="x^2 - a^2" /> puts <MathTex tex="x" /> on the hypotenuse (
              <MathTex tex="\sec\theta" />
              ).
            </>
          )}
        </div>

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
      </aside>
    </div>
  );
}

export default TrigSubstitutionViz;
