import { useId, useRef, useState, useSyncExternalStore, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import {
  getPolarArcPreset,
  integrate,
  lengthRate,
  magnifiedStep,
  POLAR_ARC_PRESETS,
  polarPoint,
  sampleRange,
  stepShares,
  unwrapArcThetaNear,
  type Point,
  type PolarArcPreset,
  type PolarArcPresetId,
} from './math';

/** `unit` is one unit of length in the step and the graph, on both axes, so areas can be counted in squares. */
const WIDE = { w: 800, pad: 14, planeH: 296, planeUnit: 80, unit: 78, gap: 40, h: 622, font: 14 };
const NARROW = { w: 360, pad: 6, planeH: 270, planeUnit: 74, unit: 35, gap: 18, h: 435, font: 11.5 };

const narrowQuery = window.matchMedia('(max-width: 640px)');
function subscribeNarrow(onChange: () => void) {
  narrowQuery.addEventListener('change', onChange);
  return () => narrowQuery.removeEventListener('change', onChange);
}

const PROMPTS: Array<{
  id: string;
  title: string;
  description: string;
  preset: PolarArcPresetId;
  theta: number;
  dTheta: number;
}> = [
  {
    id: 'center',
    title: '1. Start with a circle you know',
    description:
      'Trace the whole circle. Which leg of the step is missing? What shape is the area, and what is its size?',
    preset: 'circle',
    theta: 0,
    dTheta: 0.3,
  },
  {
    id: 'rim',
    title: '2. Move the pole to the rim',
    description:
      'It is the same circle, but now r grows from 0 to 2.6 and shrinks back. Predict the shape of the red top edge, then trace it.',
    preset: 'circle-rim',
    theta: -Math.PI / 2,
    dTheta: 0.16,
  },
  {
    id: 'pole',
    title: '3. Does r = 0 mean no length?',
    description:
      'On the rim circle, a step at the pole still had height 2.6. Predict the height where the cardioid reaches the pole, then drag to θ = π.',
    preset: 'cardioid',
    theta: 1.5,
    dTheta: 0.1,
  },
  {
    id: 'shrink',
    title: '4. Shrink the step',
    description:
      'Slide dθ down to 0.02. The step almost disappears on the curve. Predict what happens to its magnified copy.',
    preset: 'spiral',
    theta: 2.4,
    dTheta: 0.5,
  },
];

const piLabel = (rad: number) => `${formatNum(rad / Math.PI, 2)}π`;
const TICK_NAMES: Record<number, string> = { [-1]: '−π/2', 0: '0', 1: 'π/2', 2: 'π', 3: '3π/2', 4: '2π' };

function path(points: Point[], toX: (x: number) => number, toY: (y: number) => number): string {
  return points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.x).toFixed(2)} ${toY(p.y).toFixed(2)}`)
    .join(' ');
}

function describeStep(preset: PolarArcPreset, theta: number, dTheta: number, atEnd: boolean): string {
  if (atEnd) return preset.finding;
  if (preset.id === 'circle') return 'r never changes on this circle, so dr = 0 and ds is just r dθ.';
  const { size, around, away } = stepShares(preset, theta, dTheta);
  if (Math.min(size, lengthRate(preset, theta)) < 0.25) return 'The curve makes a sharp point at the pole. Both legs shrink toward nothing there, and so does the height.';
  const merged = dTheta <= 0.04 ? ' With dθ this small, the curve and ds look the same in the copy.' : '';
  if (around < 0.15) return `r is almost 0, so r dθ is almost 0. The step still has length, and nearly all of it is dr.${merged}`;
  if (around > 0.995) return `r is almost the same at both ends of this step, so dr is tiny and ds nearly matches r dθ.${merged}`;
  return `r dθ is about ${formatNum(100 * around, 0)}% of ds and dr is about ${formatNum(100 * away, 0)}%. Those do not add to 100%, but their squares do: ${(around ** 2).toFixed(2)} + ${(away ** 2).toFixed(2)} = 1.${merged}`;
}

export function PolarArcLengthViz() {
  const [presetId, setPresetId] = useState<PolarArcPresetId>('circle');
  const [thetaRaw, setTheta] = useState(1);
  const [dTheta, setDTheta] = useState(0.3);
  const [dragging, setDragging] = useState<'plane' | 'graph' | null>(null);
  const [activePromptId, setActivePromptId] = useState('');
  const svgRef = useRef<SVGSVGElement | null>(null);
  const uid = useId();
  const narrow = useSyncExternalStore(subscribeNarrow, () => narrowQuery.matches);

  const L = narrow ? NARROW : WIDE;
  const preset = getPolarArcPreset(presetId);
  // The step always fits inside the curve, and totals run to the end of the step.
  const thetaLast = preset.thetaMax - dTheta;
  const theta = clamp(thetaRaw, preset.thetaMin, thetaLast);
  const thetaEnd = theta + dTheta;
  const atEnd = thetaLast - theta < 0.005;

  const planeX = (x: number) => L.w / 2 + (x - preset.center.x) * L.planeUnit;
  const planeY = (y: number) => L.pad + L.planeH / 2 - (y - preset.center.y) * L.planeUnit;
  const lowerTop = L.pad * 2 + L.planeH;
  const baseY = L.h - L.pad - L.font * 2;
  const upY = (v: number) => baseY - v * L.unit;
  const stepX = (x: number) => L.pad + 4 + (preset.stepReach + x) * L.unit;
  const graphLeft = stepX(preset.stepReach) + L.gap;
  const graphX = (t: number) => graphLeft + (t - preset.thetaMin) * L.unit;

  const r = preset.r(theta);
  const onCurve = (t: number) => polarPoint(preset.r(t), t);
  const p1 = onCurve(theta);
  const q = polarPoint(r, thetaEnd);
  const p2 = onCurve(thetaEnd);
  const step = magnifiedStep(preset, theta, dTheta);

  const rEdge = sampleRange(preset.thetaMin, thetaEnd, 240, (t) => ({ x: t, y: preset.r(t) }));
  const dsEdge = sampleRange(preset.thetaMin, thetaEnd, 240, (t) => ({ x: t, y: lengthRate(preset, t) }));
  const base = [{ x: thetaEnd, y: 0 }, { x: preset.thetaMin, y: 0 }];
  const curveLength = integrate((t) => lengthRate(preset, t), preset.thetaMin, thetaEnd);
  const angularOnly = integrate(preset.r, preset.thetaMin, thetaEnd);

  const setCursor = (next: number) => {
    setTheta(clamp(next, preset.thetaMin, thetaLast));
    setActivePromptId('');
  };

  const drag = (event: PointerEvent<SVGSVGElement>, target: 'plane' | 'graph') => {
    const rect = svgRef.current!.getBoundingClientRect();
    const sx = ((event.clientX - rect.left) / rect.width) * L.w;
    const sy = ((event.clientY - rect.top) / rect.height) * L.h;
    if (target === 'graph') {
      setCursor(preset.thetaMin + (sx - graphLeft) / L.unit);
      return;
    }
    const dx = sx - planeX(0);
    const dy = planeY(0) - sy;
    if (Math.hypot(dx, dy) < 6) return;
    setCursor(unwrapArcThetaNear(Math.atan2(dy, dx), theta, preset.thetaMin, thetaLast));
  };

  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    const target = (event.target as Element).closest('[data-drag]')?.getAttribute('data-drag');
    if (target !== 'plane' && target !== 'graph') return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(target);
    drag(event, target);
  };

  const selectPreset = (next: PolarArcPreset) => {
    setPresetId(next.id);
    setTheta(next.defaultTheta);
    setActivePromptId('');
  };

  const halo = {
    stroke: 'var(--math-canvas-bg)',
    strokeWidth: 4,
    paintOrder: 'stroke' as const,
    fontSize: L.font,
    fontWeight: 700,
  };
  const drSide = step.p2.x >= step.q.x ? 1 : -1;
  // Labels sit outside the triangle. The arc bulges right, so ds can be on its left even when r grows a little.
  const lean = step.p2.x / 2 >= step.arc[12].x ? 1 : -1;
  const outward = lean > 0 ? 'end' : 'start';
  const drPx = Math.hypot(step.p2.x - step.q.x, step.p2.y - step.q.y) * L.unit;
  const hyp = { x: step.p2.x / (step.height || 1), y: step.p2.y / (step.height || 1) };
  const turn = Math.min(0.16, drPx / L.unit / 3);
  const cornerDown = { x: Math.sin(dTheta) * turn, y: -Math.cos(dTheta) * turn };
  const cornerOut = { x: Math.cos(dTheta) * turn * drSide, y: Math.sin(dTheta) * turn * drSide };
  const corner = [
    { x: step.q.x + cornerDown.x, y: step.q.y + cornerDown.y },
    { x: step.q.x + cornerDown.x + cornerOut.x, y: step.q.y + cornerDown.y + cornerOut.y },
    { x: step.q.x + cornerOut.x, y: step.q.y + cornerOut.y },
  ];
  // The cardioid reaches the pole from the left, so its label goes on the right.
  const poleSide = preset.id === 'cardioid' ? 1 : -1;
  // Keep r inside the cardioid on both of its lobes.
  const radiusSide = theta > Math.PI ? -1 : 1;
  const barLabelV = Math.max(step.height, lengthRate(preset, theta), lengthRate(preset, thetaEnd));
  // On a phone, a dr leg that leans toward the graph would put its label under ds/dθ.
  const drAtCorner = narrow && drSide > 0 && r * L.unit > 22;
  const firstTick = Math.round(preset.thetaMin / (Math.PI / 2));
  const lastTick = Math.round(preset.thetaMax / (Math.PI / 2));
  const lensX = (planeX(p1.x) + planeX(p2.x)) / 2;
  const lensY = (planeY(p1.y) + planeY(p2.y)) / 2;
  const lensR = Math.max(13, Math.hypot(p2.x - p1.x, p2.y - p1.y) * L.planeUnit * 0.5 + 9);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Polar curves">
            {POLAR_ARC_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${presetId === item.id ? 'is-selected' : ''}`}
                aria-pressed={presetId === item.id}
                onClick={() => selectPreset(item)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${L.w} ${L.h}`}
            style={{ aspectRatio: `${L.w} / ${L.h}`, touchAction: 'pan-y' }}
            onPointerDown={handlePointerDown}
            onPointerMove={(event) => dragging && drag(event, dragging)}
            onPointerUp={() => setDragging(null)}
            onPointerCancel={() => setDragging(null)}
            role="img"
            aria-label={`A step on the polar curve at θ = ${piLabel(theta)}, the same step magnified, and a graph of curve length per radian whose area is ${formatNum(curveLength, 2)}`}
          >
            <defs>
              <clipPath id={`${uid}-plane`}>
                <rect x={L.pad} y={L.pad} width={L.w - 2 * L.pad} height={L.planeH} rx={8} />
              </clipPath>
              <pattern id={`${uid}-missed`} width={7} height={7} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width={7} height={7} fill="var(--math-tangent)" fillOpacity={0.14} />
                <line x1={0} y1={0} x2={0} y2={7} stroke="var(--math-tangent)" strokeWidth={2.4} strokeOpacity={0.6} />
              </pattern>
            </defs>

            {/* The curve on its polar grid */}
            <g clipPath={`url(#${uid}-plane)`} data-drag="plane" style={{ cursor: 'grab' }}>
              <rect x={L.pad} y={L.pad} width={L.w - 2 * L.pad} height={L.planeH} fill="var(--math-canvas-bg)" />
              {Array.from({ length: 12 }, (_, k) => {
                const far = polarPoint(8, (k * Math.PI) / 6);
                return (
                  <line
                    key={k}
                    x1={planeX(0)}
                    y1={planeY(0)}
                    x2={planeX(far.x)}
                    y2={planeY(far.y)}
                    stroke={k % 6 === 0 ? 'var(--math-axis)' : 'var(--math-grid-major)'}
                    strokeOpacity={0.7}
                  />
                );
              })}
              {Array.from({ length: 12 }, (_, k) => (
                <circle
                  key={k}
                  cx={planeX(0)}
                  cy={planeY(0)}
                  r={((k + 1) / 2) * L.planeUnit}
                  fill="none"
                  stroke="var(--math-grid-major)"
                  strokeOpacity={0.7}
                />
              ))}
              <path
                d={path(sampleRange(preset.thetaMin, thetaEnd, 240, onCurve), planeX, planeY)}
                fill="none"
                stroke="var(--math-tangent)"
                strokeOpacity={0.28}
                strokeWidth={11}
                strokeLinejoin="round"
              />
              <path
                d={path(sampleRange(preset.thetaMin, preset.thetaMax, 360, onCurve), planeX, planeY)}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth={2.6}
                strokeLinejoin="round"
              />
              <line
                x1={planeX(0)}
                y1={planeY(0)}
                x2={planeX(p1.x)}
                y2={planeY(p1.y)}
                stroke="var(--math-axis-label)"
                strokeWidth={1.8}
                strokeDasharray="5 4"
              />
              {r * L.planeUnit > 60 && (
                <text
                  x={planeX(p1.x / 2) + Math.sin(theta) * radiusSide * 13}
                  y={planeY(p1.y / 2) + Math.cos(theta) * radiusSide * 13 + L.font * 0.3}
                  textAnchor="middle"
                  fill="var(--math-axis-label)"
                  {...halo}
                >
                  r
                </text>
              )}
              <path
                d={path(sampleRange(theta, thetaEnd, 24, (t) => polarPoint(r, t)), planeX, planeY)}
                fill="none"
                stroke="var(--math-area)"
                strokeWidth={3.4}
              />
              <line x1={planeX(q.x)} y1={planeY(q.y)} x2={planeX(p2.x)} y2={planeY(p2.y)} stroke="var(--math-secant)" strokeWidth={3.4} />
              <line x1={planeX(p1.x)} y1={planeY(p1.y)} x2={planeX(p2.x)} y2={planeY(p2.y)} stroke="var(--math-tangent)" strokeWidth={2.6} />
              <circle cx={lensX} cy={lensY} r={lensR} fill="none" stroke="var(--math-axis-label)" strokeWidth={1.4} />
              <circle cx={planeX(0)} cy={planeY(0)} r={3.5} fill="var(--math-axis)" />
              <text x={planeX(0) + poleSide * 7} y={planeY(0) + L.font + 3} textAnchor={poleSide > 0 ? 'start' : 'end'} fill="var(--math-axis-label)" {...halo} fontWeight={600}>
                pole
              </text>
              <circle
                cx={planeX(p1.x)}
                cy={planeY(p1.y)}
                r={6.5}
                fill="var(--math-parameter)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
              />
              <circle cx={planeX(p1.x)} cy={planeY(p1.y)} r={24} fill="transparent" style={{ touchAction: 'none' }} />
            </g>

            {/* The same step, 1/dθ times larger, standing on the graph's baseline */}
            <text x={stepX(-preset.stepReach)} y={lowerTop + L.font} fontSize={L.font} fontWeight={600} fill="var(--text-primary)">
              {narrow ? 'Ring, turned, ÷ dθ' : `Ringed step, turned, ÷ dθ (× ${Number((1 / dTheta).toFixed(1))})`}
            </text>
            <line x1={stepX(-preset.stepReach)} y1={baseY} x2={stepX(preset.stepReach)} y2={baseY} stroke="var(--math-axis)" />

            {/* The graph, drawn only as far as the curve has been traced */}
            <g data-drag="graph" style={{ cursor: 'ew-resize' }}>
              <rect
                x={graphLeft - 8}
                y={lowerTop}
                width={(preset.thetaMax - preset.thetaMin) * L.unit + 16}
                height={L.h - lowerTop - 2}
                fill="transparent"
              />
              <text x={graphLeft} y={lowerTop + L.font} fontSize={L.font} fontWeight={600} fill="var(--text-primary)">
                {narrow ? 'Area = length' : 'Area = length. One square = one unit.'}
              </text>
              {Array.from({ length: Math.floor(preset.thetaMax - preset.thetaMin) }, (_, k) => (
                <line key={k} x1={graphLeft + (k + 1) * L.unit} y1={upY(3)} x2={graphLeft + (k + 1) * L.unit} y2={baseY} stroke="var(--math-grid-major)" />
              ))}
              {[1, 2, 3].map((v) => (
                <g key={v}>
                  <line x1={graphLeft} y1={upY(v)} x2={graphX(preset.thetaMax)} y2={upY(v)} stroke="var(--math-grid-major)" />
                  <text x={graphLeft - 5} y={upY(v) + L.font * 0.35} textAnchor="end" fontSize={L.font} fill="var(--math-axis-label)">
                    {v}
                  </text>
                </g>
              ))}
              <path d={`${path([...rEdge, ...base], graphX, upY)} Z`} fill="var(--math-area)" fillOpacity={0.24} />
              <path d={`${path([...dsEdge, ...[...rEdge].reverse()], graphX, upY)} Z`} fill={`url(#${uid}-missed)`} />
              <path d={path(rEdge, graphX, upY)} fill="none" stroke="var(--math-area)" strokeWidth={2.4} />
              <path d={path(dsEdge, graphX, upY)} fill="none" stroke="var(--math-tangent)" strokeWidth={2.6} />
              <line x1={graphLeft} y1={upY(3)} x2={graphLeft} y2={baseY} stroke="var(--math-axis)" />
              <line x1={graphLeft} y1={baseY} x2={graphX(preset.thetaMax)} y2={baseY} stroke="var(--math-axis)" />
              {Array.from({ length: lastTick - firstTick + 1 }, (_, i) => firstTick + i).map((k) => (
                <g key={k}>
                  <line x1={graphX((k * Math.PI) / 2)} y1={baseY} x2={graphX((k * Math.PI) / 2)} y2={baseY + 5} stroke="var(--math-axis)" />
                  <text x={graphX((k * Math.PI) / 2)} y={baseY + 8 + L.font} textAnchor="middle" fontSize={L.font} fill="var(--math-axis-label)">
                    {TICK_NAMES[k]}
                  </text>
                </g>
              ))}
              <rect
                x={graphX(theta)}
                y={upY(step.height)}
                width={dTheta * L.unit}
                height={step.height * L.unit}
                fill="none"
                stroke="var(--math-tangent)"
                strokeWidth={2}
              />
              <text x={graphX(theta + dTheta / 2)} y={upY(barLabelV) - 5} textAnchor="middle" fill="var(--text-primary)" {...halo}>
                dθ
              </text>
              <circle cx={graphX(theta)} cy={baseY} r={6.5} fill="var(--math-parameter)" stroke="var(--math-handle-ring)" strokeWidth={2} />
              <circle cx={graphX(theta)} cy={baseY} r={24} fill="transparent" style={{ touchAction: 'none' }} />
            </g>

            {/* Swing ds upright about the moving point, then carry its height and r across */}
            <g pointerEvents="none">
              <line x1={stepX(0)} y1={upY(r)} x2={graphX(theta)} y2={upY(r)} stroke="var(--math-area)" strokeWidth={1.5} strokeDasharray="2 4" />
              <path
                d={`M ${stepX(step.p2.x)} ${upY(step.p2.y)} A ${step.height * L.unit} ${step.height * L.unit} 0 0 ${step.p2.x > 0 ? 0 : 1} ${stepX(0)} ${upY(step.height)} L ${graphX(theta)} ${upY(step.height)}`}
                fill="none"
                stroke="var(--math-tangent)"
                strokeWidth={1.5}
                strokeDasharray="5 4"
              />
              <text x={graphLeft - L.font - 4} y={upY(step.height) - 5} textAnchor="end" fill="var(--math-tangent)" {...halo}>
                {step.height < 0.1 ? 'ds/dθ ≈ 0' : 'ds/dθ'}
              </text>
              {r * L.unit > L.font + 4 && (
                <text x={graphLeft - L.font - 4} y={upY(r) + L.font} textAnchor="end" fill="var(--math-area)" {...halo}>
                  r
                </text>
              )}
              <path d={path(step.curve, stepX, upY)} fill="none" stroke="var(--math-curve)" strokeWidth={2.2} />
              <path d={path(step.arc, stepX, upY)} fill="none" stroke="var(--math-area)" strokeWidth={6} />
              <line x1={stepX(step.q.x)} y1={upY(step.q.y)} x2={stepX(step.p2.x)} y2={upY(step.p2.y)} stroke="var(--math-secant)" strokeWidth={7} />
              <line x1={stepX(0)} y1={baseY} x2={stepX(step.p2.x)} y2={upY(step.p2.y)} stroke="var(--math-tangent)" strokeWidth={2.6} />
              {r > 0.3 && drPx > 12 && <path d={path(corner, stepX, upY)} fill="none" stroke="var(--text-primary)" strokeWidth={1.3} />}
              <circle cx={stepX(0)} cy={baseY} r={5} fill="var(--math-parameter)" stroke="var(--math-handle-ring)" strokeWidth={1.5} />
              {r * L.unit > 22 && (
                <text x={stepX(step.q.x / 4) - lean * 9} y={upY(step.q.y / 2)} textAnchor={outward} fill="var(--math-area)" {...halo}>
                  r dθ
                </text>
              )}
              {drPx > 16 && (
                <text
                  x={drAtCorner ? stepX(step.q.x) - 5 : stepX((step.q.x + step.p2.x) / 2)}
                  y={upY(drAtCorner ? step.q.y : Math.max(step.q.y, step.p2.y)) - (drAtCorner ? 3 : 8)}
                  textAnchor={drAtCorner ? 'end' : 'middle'}
                  fill="var(--math-secant)"
                  {...halo}
                >
                  dr
                </text>
              )}
              {step.height * L.unit > 22 && (
                <text
                  x={stepX(step.p2.x * 0.55) + lean * hyp.y * 11}
                  y={hyp.y < 0.4 ? baseY + L.font + 4 : upY(step.p2.y * 0.55) + Math.abs(hyp.x) * 16 + 4}
                  textAnchor={hyp.y < 0.4 ? 'middle' : lean > 0 ? 'start' : 'end'}
                  fill="var(--math-tangent)"
                  {...halo}
                >
                  ds
                </text>
              )}
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={preset.formulaTex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <span>
              Around the pole, <MathTex tex="r\,d\theta" />
            </span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            <span>
              Away from the pole, <MathTex tex="dr" />
            </span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            <span>
              Along the curve, <MathTex tex="ds" />
            </span>
          </span>
          <span className="legend-item">
            <svg width={18} height={14} aria-hidden="true">
              <rect width={18} height={14} fill={`url(#${uid}-missed)`} />
            </svg>
            <span>
              Missed by <MathTex tex="r\,d\theta" /> alone
            </span>
          </span>
          <span className="legend-item">
            <svg width={10} height={16} aria-hidden="true">
              <rect x={1} y={1} width={8} height={14} fill="none" stroke="var(--math-tangent)" strokeWidth={2} />
            </svg>
            <span>
              Height × width = <MathTex tex="ds" />:{' '}
              <MathTex
                tex={String.raw`${step.height.toFixed(2)} \times ${dTheta.toFixed(2)} = ${(step.height * dTheta).toFixed(2)}`}
              />
            </span>
          </span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Angle θ</span>
              <span className="mono-val">{piLabel(theta)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              aria-label="Angle θ"
              aria-valuetext={`${piLabel(theta)} radians`}
              min={preset.thetaMin}
              max={thetaLast}
              step="any"
              value={theta}
              onChange={(e) => setCursor(Number(e.target.value))}
            />
          </label>
          <label className="control-field">
            <div className="control-label-row">
              <span>Step dθ</span>
              <span className="mono-val">{formatNum(dTheta, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              aria-label="Step dθ"
              min={0.02}
              max={0.5}
              step={0.02}
              value={dTheta}
              onChange={(e) => {
                setDTheta(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Pythagoras on a polar grid</h2>
        </div>

        <div className="insight-callout" aria-live="polite">
          {describeStep(preset, theta, dTheta, atEnd)}
        </div>

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>
            Predict, then drag
          </h3>
          <div className="prompt-list">
            {PROMPTS.map((prompt) => (
              <button
                key={prompt.id}
                type="button"
                className={`prompt-card ${activePromptId === prompt.id ? 'is-active' : ''}`}
                onClick={() => {
                  setPresetId(prompt.preset);
                  setTheta(prompt.theta);
                  setDTheta(prompt.dTheta);
                  setActivePromptId(prompt.id);
                }}
              >
                <span className="prompt-title">{prompt.title}</span>
                <span className="prompt-desc">{prompt.description}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>One step</span>
            <MathTex tex={String.raw`ds = \sqrt{(r\,d\theta)^2 + dr^2}`} />
          </div>
          <div className="readout-row">
            <span>Divide by dθ</span>
            <MathTex tex={String.raw`\frac{ds}{d\theta} = \sqrt{r^2 + \left(\frac{dr}{d\theta}\right)^2}`} />
          </div>
          <div className="readout-row">
            <span>Length so far</span>
            <MathTex
              tex={String.raw`\int\! \sqrt{r^2 + \left(\frac{dr}{d\theta}\right)^2}\,d\theta = ${formatNum(curveLength, 2)}`}
            />
          </div>
          <div className="readout-row">
            <span>From r dθ alone</span>
            <MathTex tex={String.raw`\int r\,d\theta = ${formatNum(angularOnly, 2)}`} />
          </div>
        </div>
      </aside>
    </div>
  );
}

export default PolarArcLengthViz;
