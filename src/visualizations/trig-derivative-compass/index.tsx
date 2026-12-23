import { useEffect, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import { TAU, formatAngle, snapAngle } from '../unit-circle-trig/math';
import { WAVES, enlargedStep, height, slope, spokeAngle, wrapOrder } from './math';

// The circle and the graph share one unit, so one radian along the axis is one radius.
const REACH = 1.75;
/** Room beside the circle for an arrow that starts on the rim. */
const SIDE = 0.45;
/** Pixels at the left edge for the rise bar, which stands outside the arrow's tip. */
const EDGE = 10;
const QUARTER = Math.PI / 2;

const SIN = 'var(--math-area)';
const COS = 'var(--math-secant)';
const SLOPE = 'var(--math-tangent)';
const THETA = 'var(--math-parameter)';
const CIRCLE = 'var(--math-curve)';
const PATTERNS: Record<string, string> = { [SIN]: 'compass-sin', [COS]: 'compass-cos', [SLOPE]: 'compass-slope' };
const waveColor = (order: number) => (order % 2 === 0 ? SIN : COS);
const RING = { stroke: 'var(--math-handle-ring)', strokeWidth: 2 };
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 4, strokeLinejoin: 'round' } as const;

const signed = (value: number, digits = 2) => formatNum(value, digits).replace('-', '−');
const enlargement = (step: number) => Number((1 / step).toFixed(step < 0.1 ? 0 : 1));
const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

interface View {
  theta: number;
  /** Which wave is being measured: how many slopes have been taken, 0 to 3. */
  order: number;
  /** Δθ. At 0 the picture shows the limit. */
  step: number;
  /** How far the arrow has moved from the rim (0) to the center (1). */
  carry: number;
  /** The arrow waits for a prediction. */
  hidden: boolean;
  motion: 'turn' | 'shrink' | 'carry' | null;
}

const START: View = { theta: Math.PI / 6, order: 0, step: 0.4, carry: 0, hidden: false, motion: null };

const PROMPTS: Array<{ title: string; description: string; view: Partial<View> }> = [
  {
    title: '1. Where does P climb fastest?',
    description: 'P turns at a steady rate. Drag it to the place where its height grows fastest, then show the arrow.',
    view: { theta: 1.2, step: 0, hidden: true },
  },
  {
    title: '2. Straighten the rim',
    description: 'This step is one radian. As you shrink it, a copy is enlarged to stay 1 long. What angle will the copy make with the spoke?',
    view: { theta: Math.PI / 6, step: 1 },
  },
  {
    title: '3. Find an old height',
    description: 'As you carry the arrow to the center, a copy of P’s triangle makes a quarter turn. Which of its sides will become the rise? Then turn P.',
    view: { theta: Math.PI / 3, step: 0 },
  },
  {
    title: '4. The slope of cos θ',
    description: 'Now cos θ is the height. At θ = π/3, is its slope sin θ or −sin θ? Decide, then show the arrow and carry it.',
    view: { theta: Math.PI / 3, order: 1, step: 0, hidden: true },
  },
  {
    title: '5. Back to sine',
    description: 'Starting at sin θ, how many times must you take the slope until the wave is sin θ again? Guess, then count.',
    view: { theta: Math.PI / 3, step: 0, carry: 1 },
  },
];

function explain({ theta, order, step, carry, hidden }: View): string {
  const point = order === 0 ? 'P' : 'Q';
  const next = wrapOrder(order + 1);
  if (hidden) {
    return order === 0
      ? 'The spoke turns one radian per unit of time, everywhere on the circle. The height of P does not change at a steady rate.'
      : 'Q is a quarter turn ahead of P, so its height is cos θ. Which way is Q moving, up or down?';
  }
  if (step > 0) {
    if (carry === 1) return 'The tip follows the slopes of short lines, not the slope at one point. Shrink the step to 0, and the arrow meets the turned spoke.';
    if (step === 1) return 'This step is one radian, so it is 1 radius long and needs no enlarging. Shrink it, and watch its enlarged copy leave the rim.';
    return `The thick purple step is ${formatNum(step)} radii long. The thin copy is the same piece of rim, enlarged ${enlargement(step)} times to a length of 1. The small shaded triangle grows into the large one, whose rise is the rise per radian.`;
  }
  const rise = slope(theta, order, 0);
  if (carry === 1) {
    if (order === 3) return 'Four quarter turns make one full turn, so the slope of −cos θ is sin θ, the wave you started with.';
    if (order === 1) return 'The quarter turn stands Q’s width upright, and the arrow points opposite to P’s spoke. When sin θ is above the axis, this slope is below it by the same amount. That is the minus sign: the slope of cos θ is −sin θ.';
    return `The spoke of the turned triangle lies on the arrow. The side that was ${point}’s width now stands upright, and it is the arrow’s rise. The slope of ${WAVES[order]} is ${WAVES[next]}.`;
  }
  if (carry > 0) return `The arrow keeps its length and direction, so the bar slides to the axis without changing. A copy of ${point}’s triangle makes a quarter turn to meet it.`;
  if (Math.abs(rise) < 0.02) return `${point} is at the ${height(theta, order) > 0 ? 'top' : 'bottom'} and moves level. Its height is at its ${height(theta, order) > 0 ? 'greatest' : 'least'}, but it is not changing, so the slope is 0.`;
  if (Math.abs(rise) > 0.999) return `${point} is level with the center and moves straight ${rise > 0 ? 'up' : 'down'}. All of its motion is ${rise > 0 ? 'climb' : 'fall'}, so the wave is steepest here.`;
  return `The rim is now a straight arrow at a right angle to the spoke. It is 1 long, because the point turns one radian per unit of time. Only its rise changes the height, and that rise is the slope of ${WAVES[order]}.`;
}

export function TrigDerivativeCompassViz() {
  const [view, setView] = useState(START);
  const [prompt, setPrompt] = useState('');
  const [width, setWidth] = useState(700);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ kind: 'spoke' | 'graph' | 'arrow'; mx: number; my: number; from: number; ahead: number } | null>(null);

  const { theta, order, step, carry, hidden, motion } = view;
  const change = (next: Partial<View>) => setView((prev) => ({ ...prev, motion: null, ...next }));

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!motion) return;
    let last: number | null = null;
    let frame = requestAnimationFrame(function tick(now) {
      const dt = last === null ? 0 : Math.min(0.05, (now - last) / 1000);
      last = now;
      setView((prev) => {
        if (prev.motion === 'turn') {
          const next = Math.min(TAU, prev.theta + dt);
          return { ...prev, theta: next, motion: next < TAU ? 'turn' : null };
        }
        if (prev.motion === 'shrink') {
          const next = Math.max(0, prev.step - dt * 0.5);
          return { ...prev, step: next, motion: next > 0 ? 'shrink' : null };
        }
        if (prev.motion === 'carry') {
          const next = Math.min(1, prev.carry + dt * 0.8);
          return { ...prev, carry: next, motion: next < 1 ? 'carry' : null };
        }
        return prev;
      });
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [motion]);

  // One full turn fits when there is room. A phone shows less of the turn at the same scale, and the window follows θ.
  const r = clamp((width - EDGE) / (2 + 2 * SIDE + TAU + 0.35), 56, 120);
  const cx = EDGE + (1 + SIDE) * r;
  const cy = REACH * r;
  const bottom = 2 * cy;
  const svgHeight = bottom + 26;
  const left = EDGE + (2 + 2 * SIDE) * r;
  const visible = (width - left) / r;
  const start = Math.max(0, theta + (hidden ? 0 : 1 - carry) + 24 / r - visible);
  const end = start + visible;
  const gx = (angle: number) => left + (angle - start) * r;
  const gy = (value: number) => cy - value * r;
  const sx = (x: number) => cx + x * r;

  const phi = spokeAngle(theta, order);
  const point = { x: Math.cos(phi), y: Math.sin(phi) };
  const tip = enlargedStep(phi, step);
  const next = wrapOrder(order + 1);
  const color = waveColor(order);
  const found = step === 0 && carry === 1 && !hidden;
  const slopeColor = found ? waveColor(next) : SLOPE;
  // The arrow's tail on the circle, and the same bar on the graph, move together.
  const tail = { x: point.x * (1 - carry), y: point.y * (1 - carry) };
  const barAt = gx(theta + 1 - carry);
  const [tipX, tipY] = [sx(tail.x + tip.x), gy(tail.y + tip.y)];
  const at = gx(theta);

  const polyline = (f: (u: number) => [number, number], from: number, to: number, count: number) =>
    `M${Array.from({ length: count + 1 }, (_, i) => f(from + ((to - from) * i) / count).map((v) => v.toFixed(2)).join(' ')).join('L')}`;
  const wave = (f: (angle: number) => number, from: number, to: number) => polyline((a) => [gx(a), gy(f(a))], from, to, 120);
  const rim = (from: number, to: number) => polyline((a) => [sx(Math.cos(a)), gy(Math.sin(a))], from, to, 60);

  /** A signed height or width. Below zero it is hatched. */
  const bar = (x: number, y: number, dx: number, dy: number, fill: string, size = 6, outline = false) => {
    const value = dx || dy;
    return (
      <rect
        x={dy ? x - size / 2 : Math.min(x, x + dx * r)}
        y={dy ? Math.min(y, y - dy * r) : y - size / 2}
        width={dy ? size : Math.abs(dx * r)}
        height={dy ? Math.abs(dy * r) : size}
        fill={value < 0 ? `url(#${PATTERNS[fill]})` : fill}
        stroke={outline ? SLOPE : fill}
        strokeWidth={outline ? 1.8 : 1}
      />
    );
  };

  const nextStep = () => {
    if (hidden) return change({ hidden: false });
    if (step > 0) return change(prefersReducedMotion() ? { step: 0 } : { motion: 'shrink' });
    if (carry < 1) return change(prefersReducedMotion() ? { carry: 1 } : { motion: 'carry' });
    change({ order: next, carry: 0 });
  };
  const nextLabel = hidden ? 'Show the arrow' : step > 0 ? 'Shrink the step' : carry < 1 ? 'Carry the arrow to the center' : 'Take the slope again';

  const handlePointer = (event: React.PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const mx = ((event.clientX - rect.left) / rect.width) * width;
    const my = ((event.clientY - rect.top) / rect.height) * svgHeight;
    if (event.type === 'pointerdown') {
      event.currentTarget.setPointerCapture(event.pointerId);
      const toP = Math.hypot(mx - sx(Math.cos(theta)), my - gy(Math.sin(theta)));
      const toPoint = Math.hypot(mx - sx(point.x), my - gy(point.y));
      const toTip = hidden ? Infinity : Math.hypot(mx - tipX, my - tipY) + 2;
      const near = Math.min(toP, toPoint, toTip);
      if (near < 22 && near === toTip) drag.current = { kind: 'arrow', mx, my, from: carry, ahead: 0 };
      else if (mx < left) drag.current = { kind: 'spoke', mx, my, from: 0, ahead: toPoint < toP ? order * QUARTER : 0 };
      else {
        const from = Math.abs(mx - at) < 16 ? theta : clamp(start + (mx - left) / r, 0, TAU);
        drag.current = { kind: 'graph', mx, my, from, ahead: 0 };
      }
      change({});
    }
    const grab = drag.current;
    if (!grab) return;
    if (grab.kind === 'arrow') {
      const moved = grab.from - ((mx - grab.mx) * point.x - (my - grab.my) * point.y) / r;
      change({ carry: moved < 0.06 ? 0 : moved > 0.94 ? 1 : moved });
    } else if (grab.kind === 'graph') {
      // Relative, because the window can move under the pointer.
      change({ theta: clamp(snapAngle(grab.from + (mx - grab.mx) / r), 0, TAU) });
    } else if (Math.hypot(mx - cx, my - cy) > 8) {
      const angle = Math.atan2(cy - my, mx - cx) - grab.ahead;
      change({ theta: clamp(snapAngle(((angle % TAU) + TAU) % TAU), 0, TAU) });
    }
  };
  const endDrag = () => {
    drag.current = null;
  };

  const f = point.y;
  const isRising = tip.y >= 0;
  // The rise stands clear of the arrow, also when the arrow is vertical.
  const barSide = Math.sign(Math.abs(tip.x) > 0.1 ? tip.x : point.x);
  const nameBeside = found && barAt + 64 < width;
  // The wave's name sits on the open side of its slope line.
  const nameLeft = at - left > 48;
  const slopeNameY = cy - (isRising ? 1 : -1) * Math.max(14, Math.abs(tip.y * r) / 2);
  let nameY = clamp(gy(f) + (isRising === nameLeft ? -14 : 16), 10, bottom - 8);
  if (nameBeside && !nameLeft && Math.abs(nameY - slopeNameY) < 17) nameY = slopeNameY + (nameY < slopeNameY ? -17 : 17);
  const mid = enlargedStep(phi, step, 0.38);
  const stepEnd = { x: sx(Math.cos(phi + step)), y: gy(Math.sin(phi + step)) };
  // The middle of the measured spoke's width, on the side away from its triangle, turned with the copy.
  const turn = carry * QUARTER;
  const off = (f >= 0 ? -1 : 1) * (14 + 10 * carry);
  const sideName = {
    x: sx((point.x / 2) * Math.cos(turn)) - off * Math.sin(turn),
    y: gy((point.x / 2) * Math.sin(turn)) - off * Math.cos(turn),
  };

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills">
            <button type="button" className="btn btn-sm btn-primary" onClick={nextStep}>
              {nextLabel}
            </button>
            <button type="button" className="btn btn-sm" onClick={() => change({ motion: motion === 'turn' ? null : 'turn', theta: theta >= TAU ? 0 : theta })}>
              {motion === 'turn' ? 'Pause' : 'Turn P'}
            </button>
          </div>
          <span className="mono-val">wave: {WAVES[order]}</span>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            style={{ aspectRatio: `${width} / ${svgHeight}`, fontFamily: 'var(--font-sans)', fontSize: 13, fontWeight: 600 }}
            viewBox={`0 0 ${width} ${svgHeight}`}
            role="img"
            aria-label={`Unit circle beside the graph of ${WAVES[order]}, on one scale. At θ = ${formatAngle(theta)} the height is ${signed(f)}${hidden ? '. The arrow is hidden' : ` and the rise per radian is ${signed(tip.y)}`}.`}
            onPointerDown={handlePointer}
            onPointerMove={handlePointer}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <defs>
              {Object.entries(PATTERNS).map(([fill, id]) => (
                <pattern key={id} id={id} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width={5} height={5} fill="var(--math-canvas-bg)" />
                  <rect width={2.4} height={5} fill={fill} />
                </pattern>
              ))}
              <marker id="compass-arrow" viewBox="0 0 10 10" refX={9} refY={5} markerWidth={13} markerHeight={13} markerUnits="userSpaceOnUse" orient="auto">
                <path d="M0 0.5L10 5L0 9.5z" fill={SLOPE} />
              </marker>
              <clipPath id="compass-graph">
                <rect x={left} width={Math.max(0, width - left)} height={bottom} />
              </clipPath>
            </defs>
            <rect width={left} height={svgHeight} fill="transparent" style={{ cursor: 'grab' }} />
            <rect x={left} width={Math.max(0, width - left)} height={svgHeight} fill="transparent" style={{ cursor: 'ew-resize' }} />

            <g pointerEvents="none" fill="none" strokeLinecap="round">
              <g stroke="var(--math-grid-major)">
                <path d={`M${sx(-1.15)} ${gy(1)}H${width}M${sx(-1.15)} ${gy(-1)}H${width}M${cx} ${gy(1.2)}V${gy(-1.2)}`} />
                {[1, 2, 3, 4].map((k) => k * QUARTER).filter((v) => v >= start && v <= end).map((v) => (
                  <path key={v} d={`M${gx(v)} 0V${bottom}`} />
                ))}
              </g>
              <path d={`M${sx(-1.15)} ${cy}H${width}${start === 0 ? `M${left} 0V${bottom}` : ''}`} stroke="var(--math-axis)" strokeWidth={1.4} />
              <g style={HALO} fill="var(--math-axis-label)" fontSize={12}>
                {[0, 1, 2, 3, 4].map((k) => k * QUARTER).filter((v) => v >= start && v <= end).map((v) => (
                  <text key={v} x={gx(v)} y={bottom + 16} textAnchor="middle">{formatAngle(v)}</text>
                ))}
                <text x={sx(-1.15) - 4} y={gy(1)} textAnchor="end" dominantBaseline="central">1</text>
                <text x={sx(-1.15) - 4} y={gy(-1)} textAnchor="end" dominantBaseline="central">−1</text>
              </g>

              {/* θ is the same thread on the rim and on the axis. */}
              <circle cx={cx} cy={cy} r={r} stroke={CIRCLE} strokeWidth={2} />
              <path d={rim(0, theta)} stroke={THETA} strokeWidth={5} opacity={0.35} strokeLinecap="butt" />

              <g clipPath="url(#compass-graph)">
                <path d={`M${gx(0)} ${cy}H${at}`} stroke={THETA} strokeWidth={5} opacity={0.35} strokeLinecap="butt" />
                {order > 0 && <path d={wave((a) => Math.sin(a), 0, end)} stroke={SIN} strokeWidth={1.6} strokeDasharray="3 5" opacity={0.8} />}
                <path d={wave((a) => height(a, order), 0, end)} stroke={color} strokeWidth={2.6} />
                {/* The slope wave appears once the tip measures from the axis. At the limit it takes the next wave's color. */}
                {carry === 1 && !hidden && (
                  <g>
                    <path d={wave((a) => slope(a, order, step), 0, theta)} stroke={SLOPE} strokeWidth={found ? 8 : 2.8} opacity={found ? 0.35 : 1} />
                    {found && <path d={wave((a) => slope(a, order, 0), 0, theta)} stroke={slopeColor} strokeWidth={2.8} />}
                  </g>
                )}
                {!hidden && (
                  <g>
                    <path d={`M${at} ${gy(f)}h${r}V${gy(f + tip.y)}Z`} fill={SLOPE} opacity={0.14 * (1 - carry)} />
                    <path d={`M${at - 0.35 * r} ${gy(f - 0.35 * tip.y)}L${at + r} ${gy(f + tip.y)}`} stroke={SLOPE} strokeWidth={2.4} />
                    {carry < 1 && <path d={`M${at} ${gy(f)}h${r}`} stroke={THETA} strokeWidth={2} opacity={1 - carry} />}
                    {step > 0 && (
                      <>
                        <path d={`M${at} ${gy(f)}h${step * r}V${gy(height(theta + step, order))}Z`} fill={THETA} opacity={0.3} />
                        <path d={`M${at} ${cy}H${at + step * r}`} stroke={THETA} strokeWidth={5} strokeLinecap="butt" />
                        <path d={`M${at + step * r} ${gy(f)}V${gy(height(theta + step, order))}`} stroke={color} strokeWidth={3} strokeLinecap="butt" />
                      </>
                    )}
                  </g>
                )}
              </g>

              {/* The triangle of the measured spoke. A copy makes a quarter turn while the arrow is carried, and its width becomes the rise. */}
              {Array.from({ length: order }, (_, k) => spokeAngle(theta, k)).map((a, k) => (
                <path key={k} d={`M${cx} ${cy}L${sx(Math.cos(a))} ${gy(Math.sin(a))}`} stroke="var(--text-muted)" strokeWidth={1.4} />
              ))}
              <path d={`M${cx} ${cy}H${sx(point.x)}V${gy(point.y)}Z`} fill={CIRCLE} opacity={0.14} />
              {!hidden && bar(cx, cy, point.x, 0, waveColor(next))}
              {bar(sx(point.x), cy, 0, f, color)}
              <path d={`M${cx} ${cy}L${sx(point.x)} ${gy(point.y)}`} stroke="var(--text-primary)" strokeWidth={2} />

              {!hidden && carry > 0 && (
                <g transform={`rotate(${-90 * carry} ${cx} ${cy})`}>
                  <path d={`M${cx} ${cy}H${sx(point.x)}V${gy(point.y)}Z`} fill={CIRCLE} opacity={0.26} />
                  {bar(sx(point.x), cy, 0, f, color, 4)}
                  {bar(cx, cy, point.x, 0, waveColor(next), 7, found)}
                  <path d={`M${cx} ${cy}L${sx(point.x)} ${gy(point.y)}`} stroke="var(--text-primary)" strokeWidth={2} />
                </g>
              )}

              {!hidden && (
                <g>
                  {/* At the limit the turned triangle takes over from the arrow's own triangle. */}
                  <g opacity={step > 0 ? 1 : Math.min(1, 4 * (1 - carry))}>
                    <path d={`M${sx(tail.x)} ${gy(tail.y)}H${tipX}V${tipY}Z`} fill={SLOPE} opacity={0.14} />
                    <path d={`M${sx(tail.x)} ${gy(tail.y)}H${tipX}`} stroke="var(--text-muted)" strokeWidth={1.4} strokeDasharray="3 4" />
                    {bar(tipX + 5 * barSide, gy(tail.y), 0, tip.y, SLOPE)}
                  </g>
                  {step > 0 && (
                    <>
                      <path d={`M${sx(point.x)} ${gy(f)}H${stepEnd.x}V${stepEnd.y}Z`} fill={THETA} opacity={0.3} />
                      <path
                        d={polyline((u) => { const p = enlargedStep(phi, step, u); return [sx(tail.x + p.x), gy(tail.y + p.y)]; }, 0, 1, 30)}
                        stroke={THETA}
                        strokeWidth={1.6}
                        opacity={0.75}
                      />
                      <path d={`M${stepEnd.x} ${gy(f)}V${stepEnd.y}`} stroke={color} strokeWidth={3} strokeLinecap="butt" />
                    </>
                  )}
                  {step === 0 && (
                    <path
                      d={`M${sx(tail.x + 0.13 * tip.x)} ${gy(tail.y + 0.13 * tip.y)}l${(carry === 1 ? 0.13 : -0.13) * point.x * r} ${(carry === 1 ? -0.13 : 0.13) * point.y * r}l${-0.13 * tip.x * r} ${0.13 * tip.y * r}`}
                      stroke="var(--text-secondary)"
                      strokeWidth={1.2}
                    />
                  )}
                  <path d={`M${sx(tail.x)} ${gy(tail.y)}L${tipX} ${tipY}`} stroke={SLOPE} strokeWidth={step > 0 ? 1.8 : 3} markerEnd="url(#compass-arrow)" />
                  {/* The real step lies on top of its enlarged copy. */}
                  {step > 0 && (
                    <>
                      <path d={rim(phi, phi + step)} stroke="var(--math-canvas-bg)" strokeWidth={9} strokeLinecap="butt" />
                      <path d={rim(phi, phi + step)} stroke={THETA} strokeWidth={6} strokeLinecap="butt" />
                      <path d={`M${stepEnd.x} ${stepEnd.y}l${8 * Math.cos(phi + step)} ${-8 * Math.sin(phi + step)}M${stepEnd.x} ${stepEnd.y}l${-8 * Math.cos(phi + step)} ${8 * Math.sin(phi + step)}`} stroke={THETA} strokeWidth={2.4} />
                    </>
                  )}
                  <path d={`M${tipX} ${tipY}H${barAt}`} stroke={SLOPE} strokeWidth={1.4} strokeDasharray="6 4" />
                  <g clipPath="url(#compass-graph)">{bar(barAt + 4 * carry, gy(tail.y), 0, tip.y, slopeColor, 7, found)}</g>
                </g>
              )}

              <path d={`M${sx(point.x)} ${gy(f)}H${at}`} stroke={color} strokeWidth={1.4} strokeDasharray="6 4" />
              {bar(at - 4 * carry, cy, 0, f, color, 4)}
              <circle cx={at} cy={gy(f)} r={6} fill={color} {...RING} />
              <circle cx={at} cy={cy} r={5} fill={THETA} {...RING} />
              {found && <circle cx={at} cy={gy(tip.y)} r={6} fill={slopeColor} stroke={SLOPE} strokeWidth={2} />}

              {[...(order > 0 ? [{ name: 'Q', a: phi, fill: 'var(--text-secondary)', ink: 'var(--math-canvas-bg)' }] : []), { name: 'P', a: theta, fill: 'var(--math-handle-p)', ink: 'var(--math-handle-label)' }].map(({ name, a, fill, ink }) => (
                <g key={name}>
                  <circle cx={sx(Math.cos(a))} cy={gy(Math.sin(a))} r={step > 0 ? 7 : 9} fill={fill} {...RING} />
                  <text x={sx(Math.cos(a))} y={gy(Math.sin(a))} textAnchor="middle" dominantBaseline="central" fontSize={step > 0 ? 10 : 11} fill={ink}>{name}</text>
                </g>
              ))}

              <g style={HALO} dominantBaseline="central">
                {/* The name rides on the turning side. After sin θ it waits for the landing, because it is the answer. */}
                {!hidden && Math.abs(point.x) > 0.3 && (order === 0 || found) && (
                  <text x={sideName.x} y={sideName.y} textAnchor="middle" fill={waveColor(next)}>{WAVES[next]}</text>
                )}
                <text x={at + (nameLeft ? -10 : 8)} y={nameY} textAnchor={nameLeft ? 'end' : 'start'} fill={color}>{WAVES[order]}</text>
                {step === 0 && at - left > 20 && <text x={at - 14} y={cy + (nameLeft && Math.abs(nameY - cy - 13) < 15 ? -13 : 13)} textAnchor="middle" fill={THETA}>θ</text>}
                {!hidden && (
                  <>
                    {step > 0.1 && <text x={sx(Math.cos(phi + step / 2)) + 21 * Math.cos(phi + step / 2)} y={gy(Math.sin(phi + step / 2)) - 19 * Math.sin(phi + step / 2)} textAnchor="middle" fill={THETA}>Δθ</text>}
                    {step > 0.2 && <text x={at + (step * r) / 2 + 4} y={cy + 14} textAnchor="middle" fill={THETA}>Δθ</text>}
                    {carry === 0 && (
                      <>
                        {step === 0 && <text x={sx(point.x + mid.x) + 16 * point.x} y={gy(point.y + mid.y) - 16 * point.y} textAnchor="middle" fill={SLOPE}>1</text>}
                        {/* Past the tip, where the rise bar and the beam leave room. */}
                        {step > 0 && step < 1 && (
                          <text x={tipX} y={tipY + (isRising ? -13 : 13)} textAnchor={tipX < cx ? 'start' : 'end'} fill={THETA}>Δθ × {enlargement(step)}</text>
                        )}
                        <text x={at + (nameLeft ? 0.5 : 0.88) * r} y={gy(f) + (isRising ? 11 : -11)} textAnchor="middle" fill={THETA}>1</text>
                      </>
                    )}
                    <text
                      x={barAt + (nameBeside ? 14 : 0)}
                      y={nameBeside ? slopeNameY : clamp(gy(tail.y + tip.y) + (isRising ? -15 : 15), 9, bottom - 7)}
                      textAnchor={nameBeside ? 'start' : 'middle'}
                      fill={slopeColor}
                    >
                      {found ? WAVES[next] : signed(tip.y)}
                    </text>
                  </>
                )}
              </g>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span>Drag {order > 0 ? 'P, Q' : 'P'}, the arrow’s tip, or the graph. The spoke turns one radian per unit of time.</span>
          {!hidden && (
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: SLOPE }} />
              {found ? 'this edge marks a slope' : 'rise per radian, the slope'}
            </span>
          )}
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Angle θ</span>
              <span className="mono-val">{formatAngle(theta)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={48}
              value={Math.round((theta * 24) / Math.PI)}
              aria-valuetext={formatAngle(theta)}
              onChange={(e) => change({ theta: (Number(e.target.value) * Math.PI) / 24 })}
            />
          </label>
          <label className="control-field">
            <div className="control-label-row">
              <span>Step Δθ</span>
              <span className="mono-val">{step === 0 ? 'limit, → 0' : formatNum(step)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={step}
              aria-valuetext={step === 0 ? 'limit as the step goes to 0' : formatNum(step)}
              onChange={(e) => change({ step: Number(e.target.value), hidden: false })}
            />
          </label>
          <label className="control-field">
            <div className="control-label-row">
              <span>Arrow to center</span>
              <span className="mono-val">{formatNum(carry * 100, 0)}%</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(carry * 100)}
              onChange={(e) => change({ carry: Number(e.target.value) / 100, hidden: false })}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">A Slope Is a Quarter Turn</h2>
        </div>

        {!hidden && (
          <div className="math-readout-box">
            <div className="readout-row">
              <span>{step > 0 ? 'Rise ÷ step' : 'Slope at θ'}</span>
              {step > 0 ? (
                <MathTex tex={String.raw`\frac{${formatNum(tip.y * step, 3)}}{${formatNum(step, 3)}} = ${formatNum(tip.y)}`} />
              ) : (
                <span className="mono-val">{found ? `${WAVES[next]} = ` : ''}{signed(tip.y)}</span>
              )}
            </div>
          </div>
        )}

        <div className="insight-callout">{explain(view)}</div>

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>
            Predict, then check
          </h3>
          <div className="prompt-list">
            {PROMPTS.map((item) => (
              <button
                key={item.title}
                type="button"
                className={`prompt-card ${prompt === item.title ? 'is-active' : ''}`}
                onClick={() => {
                  setView({ ...START, ...item.view });
                  setPrompt(item.title);
                }}
              >
                <span className="prompt-title">{item.title}</span>
                <span className="prompt-desc">{item.description}</span>
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}

export default TrigDerivativeCompassViz;
