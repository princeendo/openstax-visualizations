import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import { CURVES, constantFor, heightAt, liftRange, trail, type Curve, type CurveId, type Point } from './math';

const RUN = 'var(--math-secant)';
const RISE = 'var(--math-area)';
const SLOPE = 'var(--math-tangent)';
const CURVE = 'var(--math-curve)';
const X_COLOR = 'var(--math-parameter)';
const GUESS = 'var(--math-axis)';
const LABEL = 'var(--math-axis-label)';
const RING = { stroke: 'var(--math-handle-ring)', strokeWidth: 2 };
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 4, strokeLinejoin: 'round' } as const;

const LEFT = 22;
const TOP = 26;
// Holds the lower title and the marker that slides along x.
const GAP = 46;
const BOTTOM = 20;
const COLUMN = 0.5;
const TICK = 0.17;
const STEPS = [1, 0.5, 0.1];
const PEAK = Math.PI / 2;

interface View {
  curve: CurveId;
  pin: Point;
  dx: number;
  /** The pencil P is this many steps from the pin. `drawn` is the range it has visited. */
  k: number;
  drawn: [number, number];
  shown: boolean;
  /** Compare the curve through the pin with the C = 0 curve. It starts when the pin is lifted. */
  family: boolean;
  /** The C that the student is trying, before the curve through the pin is shown. */
  trial: number | null;
  /** A copy of the curve moved sideways. */
  slide: number;
  guess: number | null;
}

const open = (curve: CurveId, next: Partial<View> = {}): View => ({ curve, pin: CURVES[curve].pin, dx: 0.5, k: 0, drawn: [0, 0], shown: false, family: false, trial: null, slide: 0, guess: null, ...next });

const PROMPTS: Array<{ title: string; description: ReactNode; view: () => View }> = [
  {
    title: 'Draw F from its slopes',
    description: 'You have a starting point and a slope for every x. Step right until x = 2. Then show the true curve and try smaller steps.',
    view: () => open('line'),
  },
  {
    title: 'Where is F highest?',
    description: 'The marker starts where f = cos x is highest. Slide it to where you expect the top of F. Then draw F, or show it.',
    view: () => open('cosine', { dx: 0.1, guess: 0 }),
  },
  {
    title: 'Lift it, then slide it',
    description: 'Drag the pin up. Which bars on the lower graph change? Then slide a copy sideways. Does it still fit the ticks?',
    view: () => open('quadratic', { shown: true, family: true }),
  },
  {
    title: 'The pin is at height 1. Is C = 1?',
    description: <>The dashed curve <MathTex tex={CURVES.exponential.baseTex} /> has the right slopes. Which C moves it through the pin? Guess first. Then drag the curve or set C.</>,
    view: () => open('exponential', { trial: 0 }),
  },
];

const minus = (text: string) => text.replace('-', '−');
const num = (value: number, digits = 2) => minus(formatNum(value, digits));
const snap = (value: number, step: number) => Math.round(value / step) / Math.round(1 / step);
const integers = ([from, to]: [number, number]) => Array.from({ length: Math.floor(to) - Math.ceil(from) + 1 }, (_, i) => Math.ceil(from) + i);

interface Scene {
  curve: Curve;
  last: Point | null;
  tip: Point;
  c: number;
  family: boolean;
  found: boolean;
  /** The highest drawn point, once the steps go down on both sides of it. */
  top: Point | null;
  stuck: boolean;
}

function explain({ pin, dx, k, shown, slide, guess, trial }: View, { curve, last, tip, c, family, found, top, stuck }: Scene): string {
  const base = curve.base(pin.x);
  if (trial !== null) {
    if (Math.abs(trial) < 0.005) return 'Set C to your guess. The curve moves up or down by C and keeps its slopes. Watch where it crosses x = 0.';
    const miss = base + trial - pin.y;
    if (Math.abs(miss) < 0.05) return `The curve meets the pin at C = ${num(trial)}. The dashed curve already has height ${num(base)} at x = 0, because e⁰ = 1. C is how far the dashed curve must move to reach the pin, and down is negative. It is not the height of the pin.`;
    return `C = ${num(trial)} moves the curve ${trial > 0 ? 'up' : 'down'} by ${num(Math.abs(trial))}. At x = 0 its height goes from ${num(base)} to ${num(base + trial)}. That is ${num(Math.abs(miss))} ${miss > 0 ? 'above' : 'below'} the pin.`;
  }
  if (shown && slide !== 0) return `The gray copy moved ${num(Math.abs(slide), 1)} to the ${slide > 0 ? 'right' : 'left'}. Its gray ticks show its own slopes. The red ticks show the slopes f gives at the same x. They may agree at one x, but an antiderivative must fit at every x, so the copy is not one.`;
  if (found && guess !== null) {
    const result = Math.abs(guess - PEAK) <= 0.15 ? 'Your marker fits. ' : `Your marker is at ${num(guess)}. `;
    const steps = top && Math.abs(top.x - PEAK) > 0.15 ? `Your steps peak at x = ${num(top.x, 1)}, because each one keeps the slope from its start. The true ` : '';
    return `${result}${steps}F is highest at π/2 ≈ 1.57, where f crosses zero from plus to minus. Before that, F still climbs, even while f comes down. At x = 0, F is steepest, not highest.`;
  }
  if (family) {
    if (Math.abs(c) < 0.005) return 'The pin is on the C = 0 curve. Lift it, and every point of F rises by the same amount. The bars below do not change.';
    return `At x = ${num(pin.x, 1)} the blue dashed curve (C = 0) has height ${num(base)} and the pin has height ${num(pin.y, 1)}, so C = ${num(c)}. The two curves have equal slopes at every x, so the distance between them never changes.`;
  }
  if (shown) {
    const miss = tip.y - curve.base(tip.x) - c;
    const lift = 'Now lift the pin and see which bars change.';
    if (Math.abs(miss) < 0.005) return `This curve goes through the pin and fits the ticks at every x. ${lift}`;
    return `At x = ${num(tip.x)} your steps are ${num(Math.abs(miss))} ${miss > 0 ? 'above' : 'below'} the curve, because each step keeps the slope from its start. ${dx > 0.1 ? 'Choose a smaller Δx and watch the gap.' : lift}`;
  }
  const stop = stuck ? ` The next step leaves the picture. ${tip.y < (curve.heights[0] + curve.heights[1]) / 2 ? 'Lift' : 'Lower'} the pin to keep drawing.` : '';
  if (last) {
    const slope = curve.f(last.x);
    const way = k > 0 ? 'right' : 'left';
    if (Math.abs(slope) < 0.005) return `The last step was level. f is 0 at x = ${num(last.x, 1)}, so there is no rectangle below and the height did not change.${stop}`;
    const digits = dx < 0.5 ? 3 : 2;
    const change = tip.y - last.y;
    const side = slope > 0 ? 'stands above' : 'hangs below';
    const sign = k > 0 ? `so F went ${slope > 0 ? 'up' : 'down'}` : `so F ${slope > 0 ? 'rises' : 'falls'} to the right. You stepped left, so F went ${slope > 0 ? 'down' : 'up'}`;
    return `The last step went ${num(dx, 1)} to the ${way} with slope ${num(slope)}, so the height changed by ${num(change, digits)}. The shaded rectangle below is ${num(Math.abs(slope))} tall and ${num(dx, 1)} wide. Its area is ${num(Math.abs(change), digits)}, the same size as the change. It ${side} the axis, ${sign}. Why would an area match a height?${stop}`;
  }
  const slope = curve.f(pin.x);
  return `The lower graph gives the slope ${num(slope)} at x = ${num(pin.x, 1)}. Over a run of 1, the tangent ${Math.abs(slope) < 0.005 ? 'stays level' : `${slope < 0 ? 'falls' : 'rises'} by the length of that bar`}. Every tick in this column has the same tilt, because f depends on x and not on the height.${stop}`;
}

export function AntiderivativesFamilyViz() {
  const [view, setView] = useState<View>(PROMPTS[0].view);
  const [active, setActive] = useState<number | null>(0);
  const [width, setWidth] = useState(680);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef<string | null>(null);
  // The height at which a dragged curve was taken, minus its C.
  const grab = useRef(0);
  const uid = useId();

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    const svg = svgRef.current!;
    observer.observe(svg);
    // A touch on a handle (a <g>) drags it. A touch on the background <rect> can still scroll the page.
    const hold = (event: TouchEvent) => {
      if ((event.target as Element).closest('g[data-drag]')) event.preventDefault();
    };
    svg.addEventListener('touchstart', hold, { passive: false });
    return () => {
      observer.disconnect();
      svg.removeEventListener('touchstart', hold);
    };
  }, []);

  const { pin, dx, shown, slide, guess, trial } = view;
  const curve = CURVES[view.curve];
  const { f, reach, heights, slopes } = curve;
  const c = constantFor(curve, pin);
  const F = (t: number) => curve.base(t) + (trial ?? c);
  const pinRange = liftRange(curve, curve.base(pin.x));
  const trialRange = liftRange(curve, 0);
  const { points, zero } = trail(curve, pin, dx);
  // The pin height can shorten the walk, so the stored steps are limited here.
  const [first, end] = [-zero, points.length - 1 - zero];
  const k = clamp(view.k, first, end);
  const drawn = view.drawn.map((n) => clamp(n, first, end));
  const tip = points[zero + k];
  const last = k === 0 ? null : points[zero + k - Math.sign(k)];
  const x = tip.x;
  const m = f(x);

  const load = (next: View, prompt: number | null) => {
    setView(next);
    setActive(prompt);
  };
  const moveTo = (to: number) => {
    const next = clamp(Math.round(to), first, end);
    setView((prev) => ({ ...prev, k: next, drawn: [Math.min(prev.drawn[0], next), Math.max(prev.drawn[1], next)] }));
  };
  // The pin stays on a column of ticks, so an unsteady lift does not move it sideways and erase the steps.
  const movePin = (toX: number, toY: number) =>
    setView((prev) => {
      const next = { x: clamp(snap(toX, COLUMN), -reach, reach), y: 0 };
      next.y = clamp(snap(toY, 0.1), ...liftRange(curve, curve.base(next.x)));
      return { ...prev, pin: next, family: prev.shown, ...(next.x !== prev.pin.x && { k: 0, drawn: [0, 0] as [number, number] }) };
    });
  const resize = (to: number) =>
    setView((prev) => {
      const scale = (n: number) => Math.round((n * prev.dx) / to);
      return { ...prev, dx: to, family: prev.family && k === 0, k: scale(k), drawn: [scale(drawn[0]), scale(drawn[1])] };
    });
  const moveTrial = (to: number) => setView((prev) => ({ ...prev, trial: clamp(snap(to, 0.1), ...trialRange) }));
  const moveGuess = (to: number) => setView((prev) => ({ ...prev, guess: clamp(snap(to, 0.05), -2, 2) }));

  // One unit is the same length in every direction on both graphs, so a bar never changes length.
  const phone = width < 480;
  const font = phone ? 11 : 13;
  const [padLeft, padRight] = [LEFT + 14, 52];
  const unit = Math.min(66, (width - padLeft - padRight) / (2 * reach + 1));
  const startX = Math.max(padLeft, (width - (2 * reach + 1) * unit) / 2);
  const left = startX - 14;
  const right = startX + (2 * reach + 1) * unit + 44;
  const topEnd = TOP + (heights[1] - heights[0]) * unit;
  const lowTop = topEnd + GAP;
  const lowEnd = lowTop + (slopes[1] - slopes[0]) * unit;
  const height = lowEnd + BOTTOM;
  const sx = (t: number) => startX + (t + reach) * unit;
  const sy = (y: number) => TOP + (heights[1] - y) * unit;
  const gy = (slope: number) => lowTop + (slopes[1] - slope) * unit;
  const grid = integers([-reach, reach + 1]);
  const columns = Array.from({ length: (2 * reach) / COLUMN + 1 }, (_, i) => i * COLUMN - reach);
  const rows = Array.from({ length: (heights[1] - heights[0]) * 2 }, (_, i) => heights[0] + 0.25 + i / 2);
  const [px, py] = [sx(x), sy(shown ? F(x) : tip.y)];
  const wall = sx(x + 1);

  const drag = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const atX = (event.clientX - rect.left - startX) / unit - reach;
    const atY = heights[1] - (event.clientY - rect.top - TOP) / unit;
    if (dragging.current === 'pin') movePin(atX, atY);
    else if (dragging.current === 'trial') moveTrial(atY - grab.current);
    else if (dragging.current === 'guess') moveGuess(atX);
    else moveTo((atX - pin.x) / dx);
  };
  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    const target = (event.target as Element).closest('[data-drag]')?.getAttribute('data-drag');
    if (!target) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragging.current = target;
    if (trial !== null) grab.current = heights[1] - (event.clientY - event.currentTarget.getBoundingClientRect().top - TOP) / unit - trial;
    drag(event);
  };

  const path = (y: (t: number) => number, from = -reach, to = reach) =>
    Array.from({ length: 121 }, (_, i) => {
      const t = from + ((to - from) * i) / 120;
      return `${i ? 'L' : 'M'}${sx(t).toFixed(2)} ${y(t).toFixed(2)}`;
    }).join('');
  const tick = (t: number, y: number, slope: number, size = TICK) => {
    const run = (size * unit) / Math.hypot(1, slope);
    return `M${sx(t) - run} ${sy(y) + run * slope}L${sx(t) + run} ${sy(y) - run * slope}`;
  };
  const bar = (at: number, zeroY: number, slope: number, thick: number, opacity: number) => (
    <rect
      x={at - thick / 2}
      y={Math.min(zeroY, zeroY - slope * unit)}
      width={thick}
      height={Math.abs(slope) * unit}
      fill={slope < 0 ? `url(#${uid}-slope)` : SLOPE}
      stroke={SLOPE}
      strokeWidth={thick > 9 ? 1.5 : 0.6}
      opacity={opacity}
    />
  );
  // A step from `from` to `to` is as wide as the run and as tall as the slope at its start.
  const strip = (from: Point, to: Point, strong: boolean) => {
    const slope = f(from.x);
    return (
      <rect
        key={to.x}
        x={sx(Math.min(from.x, to.x))}
        y={Math.min(gy(0), gy(slope))}
        width={dx * unit}
        height={Math.abs(slope) * unit}
        fill={slope < 0 ? `url(#${uid}-area)` : RISE}
        fillOpacity={strong ? 0.5 : 0.2}
        stroke={RISE}
        strokeOpacity={strong ? 1 : 0.4}
        strokeWidth={strong ? 1.6 : 0.8}
      />
    );
  };
  const walked = points.slice(zero + drawn[0], zero + drawn[1] + 1);
  const family = trial !== null || (view.family && shown && slide === 0 && guess === null);
  const lifted = trial ?? c;
  const gaps = family && Math.abs(lifted) >= 0.005;
  const compare = shown && !family && slide === 0 && guess === null && walked.length > 1;
  const miss = tip.y - F(x);
  // The tangent triangle would cover the C arrows and the gap.
  const triangle = !family && !compare && (!shown || (slide === 0 && guess === null));
  const highest = walked.reduce((a, b) => (b.y > a.y ? b : a));
  const top = highest === walked[0] || highest === walked[walked.length - 1] ? null : highest;
  const found = guess !== null && (shown || (top !== null && walked[0].x < PEAK && walked[walked.length - 1].x > PEAK + 0.25));
  const way = k < 0 ? -1 : 1;
  const stuck = k === (way < 0 ? first : end) && Math.abs(x + way * dx) <= reach + 1e-9;
  const solved = trial !== null && Math.abs(trial - c) < 0.05;
  const middle = [Math.floor, Math.ceil].map((round) => walked[round((walked.length - 1) / 2)]);
  const stepsLabel = { x: (middle[0].x + middle[1].x) / 2, y: (middle[0].y + middle[1].y) / 2 };
  const copied: [number, number] = [Math.max(-reach, slide - reach), Math.min(reach, slide + reach)];
  const copyColumns = columns.filter((t) => t >= copied[0] - 1e-9 && t <= copied[1] + 1e-9);
  // Beside a rising graph, the label goes to the left so the curve does not run through it.
  const labelLeft = m > 0 && f(x + 0.1) > m && x > 0.5 - reach;
  const peakY = sy(found && !shown ? heightAt(walked, PEAK) : F(PEAK));
  const hit = guess !== null && Math.abs(guess - PEAK) <= 0.15;
  const signed = Math.abs(c) < 0.005 ? '' : ` ${c > 0 ? '+' : '-'} ${formatNum(Math.abs(c))}`;

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Slope function f">
            {Object.values(CURVES).map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${item.id === curve.id ? 'is-selected' : ''}`}
                aria-label={`f(x) = ${item.label}`}
                aria-pressed={item.id === curve.id}
                onClick={() => load(open(item.id), null)}
              >
                <MathTex tex={item.tex} />
              </button>
            ))}
          </div>
          <div className="preset-pills">
            {trial === null && (
              <button type="button" className="btn btn-sm btn-primary" disabled={k === end} onClick={() => moveTo(k + 1)}>
                Step right
              </button>
            )}
            <button type="button" className="btn btn-sm" onClick={() => setView({ ...view, shown: !shown, family: trial !== null, trial: null, slide: 0 })}>
              {shown ? 'Hide the true curve' : 'Show the true curve'}
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${width} ${height}`}
            style={{ aspectRatio: `${width} / ${height}`, touchAction: 'pan-y' }}
            fontSize={font}
            fontFamily="var(--font-sans)"
            onPointerDown={handlePointerDown}
            onPointerMove={(event) => dragging.current && drag(event)}
            onPointerUp={() => (dragging.current = null)}
            onPointerCancel={() => (dragging.current = null)}
            role="img"
            aria-label={`A field of slope ticks above the graph of f(x) = ${curve.label}. The pin is at (${num(pin.x, 1)}, ${num(pin.y, 1)}). At x = ${num(x)} the bar on the lower graph is ${num(m)}, and every tick above it has that slope.${trial !== null ? ` The dashed curve is moved by C = ${num(trial)}.` : ''}${shown ? ` The antiderivative through the pin has C = ${num(c)}.` : ''}`}
          >
            <defs>
              <clipPath id={`${uid}-top`}>
                <rect x={left} y={TOP} width={width - left} height={topEnd - TOP} />
              </clipPath>
              {[['slope', SLOPE], ['area', RISE]].map(([name, color]) => (
                <pattern key={name} id={`${uid}-${name}`} width={4} height={4} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width={1.6} height={4} fill={color} />
                </pattern>
              ))}
            </defs>

            <g stroke="var(--math-grid-major)">
              {grid.map((t) => (
                <g key={t} stroke={t === 0 ? 'var(--math-axis)' : undefined}>
                  <line x1={sx(t)} x2={sx(t)} y1={TOP} y2={topEnd} />
                  <line x1={sx(t)} x2={sx(t)} y1={lowTop} y2={lowEnd} />
                </g>
              ))}
              {integers(heights).map((y) => (
                <line key={`F${y}`} x1={left} x2={right} y1={sy(y)} y2={sy(y)} stroke={y === 0 ? 'var(--math-axis)' : undefined} />
              ))}
              {integers(slopes).map((y) => (
                <line key={`f${y}`} x1={left} x2={right} y1={gy(y)} y2={gy(y)} stroke={y === 0 ? 'var(--math-axis)' : undefined} />
              ))}
            </g>
            <g fill={LABEL} fontSize={font - 1}>
              {grid.map((t) => (
                <text key={t} x={sx(t)} y={lowEnd + 14} textAnchor="middle">{t === 0 ? 'x = 0' : minus(`${t}`)}</text>
              ))}
              {integers(heights).map((y) => (
                <text key={`F${y}`} x={left - 5} y={sy(y) + 4} textAnchor="end">{minus(`${y}`)}</text>
              ))}
              {integers(slopes).map((y) => (
                <text key={`f${y}`} x={left - 5} y={gy(y) + 4} textAnchor="end">{minus(`${y}`)}</text>
              ))}
            </g>
            {/* Drag anywhere on either graph to move the pencil */}
            {trial === null && <rect data-drag="pencil" x={left} y={TOP} width={right - left} height={lowEnd - TOP} fill="transparent" style={{ cursor: 'ew-resize' }} />}

            <g pointerEvents="none">
              {/* The bar below P slides, unchanged, to the end of a run of 1 */}
              {triangle && (
                <polygon
                  points={`${wall},${py} ${wall},${clamp(py - m * unit, TOP, topEnd)} ${px},${gy(m)} ${px},${gy(0)}`}
                  fill={SLOPE}
                  fillOpacity={0.06}
                  stroke={SLOPE}
                  strokeOpacity={0.4}
                  strokeDasharray="3 4"
                />
              )}
              {trial === null && <line x1={px} x2={px} y1={TOP} y2={gy(0)} stroke={X_COLOR} strokeWidth={1.4} strokeDasharray="4 4" />}

              <g clipPath={`url(#${uid}-top)`}>
                <g stroke={SLOPE} strokeLinecap="round">
                  {columns
                    .filter((t) => Math.abs(t - x) > 0.25)
                    .map((t) => <path key={t} d={rows.map((y) => tick(t, y, f(t))).join('')} strokeWidth={1.3} opacity={0.42} />)}
                  <path d={rows.map((y) => tick(x, y, m)).join('')} strokeWidth={2.6} />
                </g>

                {family && (
                  <g fill="none" stroke={CURVE}>
                    {trial === null && [-2, -1, 1, 2].map((n) => <path key={n} d={path((t) => sy(curve.base(t) + n))} strokeWidth={1.2} opacity={0.22} />)}
                    <path d={path((t) => sy(curve.base(t)))} strokeWidth={2} strokeDasharray="6 5" opacity={0.75} />
                  </g>
                )}

                {walked.length > 1 && !family && (
                  <path
                    d={walked.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x)} ${sy(p.y)}`).join('')}
                    fill="none"
                    stroke={shown ? GUESS : CURVE}
                    strokeWidth={shown ? 1.8 : 3}
                    strokeDasharray={shown ? '4 4' : undefined}
                    strokeLinejoin="round"
                  />
                )}
                {!shown && dx >= 0.5 && walked.map((p) => <circle key={p.x} cx={sx(p.x)} cy={sy(p.y)} r={3.5} fill={CURVE} />)}
                {(shown || gaps) && <path d={path((t) => sy(F(t)))} fill="none" stroke={CURVE} strokeWidth={3} strokeLinecap="round" />}

                {!shown && last && (
                  <g strokeWidth={2.6}>
                    <line x1={sx(last.x)} x2={px} y1={sy(last.y)} y2={sy(last.y)} stroke={RUN} />
                    <line x1={px} x2={px} y1={sy(last.y)} y2={py} stroke={RISE} strokeWidth={5} />
                  </g>
                )}

                {shown && slide !== 0 && (
                  <>
                    <path d={path((t) => sy(F(t - slide)), ...copied)} fill="none" stroke={GUESS} strokeWidth={2} strokeDasharray="6 5" />
                    <g strokeWidth={3} strokeLinecap="round">
                      <path d={copyColumns.map((t) => tick(t, F(t - slide), f(t), 0.25)).join('')} stroke={SLOPE} />
                      <path d={copyColumns.map((t) => tick(t, F(t - slide), f(t - slide), 0.19)).join('')} stroke={GUESS} />
                    </g>
                  </>
                )}

                {triangle && (
                  <>
                    <line x1={px} x2={wall} y1={py} y2={py} stroke={RUN} strokeWidth={2.6} />
                    <text x={(px + wall) / 2} y={py + (m > 0 ? 16 : -7)} textAnchor="middle" fontWeight={700} fill={RUN} {...HALO}>1</text>
                    <line x1={px} x2={wall} y1={py} y2={py - m * unit} stroke={SLOPE} strokeWidth={2.4} />
                    {bar(wall, py, m, 11, 1)}
                    <text x={wall + 10} y={clamp(py - (m * unit) / 2 + 4, TOP + 12, topEnd - 5)} fontWeight={700} fill={SLOPE} {...HALO}>{num(m)}</text>
                  </>
                )}

                {gaps &&
                  [-0.75, 0, 0.75].map((part) => {
                    const t = part * reach;
                    const [from, to] = [sy(curve.base(t)), sy(F(t))];
                    const way = Math.sign(from - to);
                    return (
                      <g key={part}>
                        <path d={`M${sx(t)} ${from}V${to}M${sx(t) - 5} ${to + way * 7}L${sx(t)} ${to}L${sx(t) + 5} ${to + way * 7}`} fill="none" stroke={RISE} strokeWidth={3} />
                        {part !== 0 && <text x={sx(t) - 9 * Math.sign(part)} y={(from + to) / 2 + 4} textAnchor={part < 0 ? 'start' : 'end'} fontWeight={700} fill={RISE} {...HALO}>C = {num(lifted)}</text>}
                      </g>
                    );
                  })}
              </g>

              {/* The lower graph sets every tick above it */}
              {!family && walked.slice(1).map((to, i) => {
                const from = walked[i];
                const [a, b] = drawn[0] + i >= 0 ? [from, to] : [to, from];
                return strip(a, b, !shown && b === tip);
              })}
              {columns.map((t) => <g key={t}>{bar(sx(t), gy(0), f(t), 0.09 * unit, 0.45)}</g>)}
              <path d={path((t) => gy(f(t)))} fill="none" stroke={SLOPE} strokeWidth={2.8} />
              {bar(px, gy(0), m, 11, 1)}
              <text x={px + (labelLeft ? -11 : 11)} textAnchor={labelLeft ? 'end' : 'start'} y={Math.min(gy(m) + (m < 0 ? 14 : -6), lowEnd - 4)} fontWeight={700} fill={SLOPE} {...HALO}>{num(m)}</text>

              {found && (
                <g fill={SLOPE} fontWeight={700}>
                  <line x1={sx(PEAK)} x2={sx(PEAK)} y1={peakY} y2={gy(0)} stroke={SLOPE} strokeWidth={1.6} />
                  <circle cx={sx(PEAK)} cy={gy(0)} r={4.5} {...RING} />
                  {shown && (
                    <>
                      <circle cx={sx(PEAK)} cy={peakY} r={4.5} {...RING} />
                      <text x={sx(PEAK)} y={peakY - 10} textAnchor="middle" {...HALO}>slope 0</text>
                    </>
                  )}
                  <text x={sx(PEAK) - 0.55 * unit} y={gy(0) + 16} textAnchor="middle" {...HALO}>f &gt; 0</text>
                  <text x={sx(PEAK) + 1.05 * unit} y={gy(0) - 8} textAnchor="middle" {...HALO}>f &lt; 0</text>
                </g>
              )}
              <circle cx={px} cy={gy(0)} r={7} fill={X_COLOR} {...RING} />

              {compare && (
                <g fontWeight={700}>
                  <text x={sx(stepsLabel.x)} y={clamp(sy(stepsLabel.y) + (miss > 0 ? -12 : 20), TOP + 12, topEnd - 6)} textAnchor="middle" fill={LABEL} {...HALO}>your steps</text>
                  {Math.abs(miss) >= 0.005 && (
                    <g fill={RISE}>
                      <line x1={px} x2={px + 14} y1={sy(tip.y)} y2={sy(tip.y)} stroke={GUESS} strokeWidth={1.6} />
                      <rect x={px + 14} y={Math.min(sy(tip.y), py)} width={11} height={Math.abs(miss) * unit} fillOpacity={0.25} stroke={RISE} strokeWidth={1.6} strokeDasharray="4 3" />
                      <text x={px + 31} y={(sy(tip.y) + py) / 2 + 5} {...HALO}>gap {num(Math.abs(miss))}</text>
                    </g>
                  )}
                </g>
              )}
              {family && (
                <text x={sx(reach) + 16} y={sy(curve.base(reach)) + 5} fontWeight={700} fill={CURVE} style={{ fontFeatureSettings: '"calt" 0' }} {...HALO}>
                  {trial !== null && !phone && <>1.4e<tspan dy={-6} fontSize={font - 3}>0.5x</tspan><tspan dy={6}>, </tspan></>}C = 0
                </text>
              )}
              <g fontWeight={600} fill="var(--text-primary)" {...HALO}>
                <text x={left} y={17}>{phone ? 'F: height' : 'F: a curve that fits these slopes'}</text>
                <text x={left} y={topEnd + 18}>{phone ? 'f: slope of F' : 'f: the slope of F'}</text>
              </g>

            </g>

            {guess !== null && (
              <g data-drag="guess" style={{ cursor: 'ew-resize' }}>
                <line x1={sx(guess)} x2={sx(guess)} y1={TOP} y2={gy(0)} stroke={GUESS} strokeWidth={2} strokeDasharray="3 5" pointerEvents="none" />
                <circle cx={sx(guess)} cy={lowTop - 14} r={18} fill="transparent" />
                <path d={`M${sx(guess)} ${lowTop - 24}l10 10l-10 10l-10 -10z`} fill={found && hit ? SLOPE : GUESS} {...RING} />
                <text x={sx(guess)} y={lowTop - 10} textAnchor="middle" fontSize={13} fontWeight={700} fill="var(--math-canvas-bg)">{!found ? '?' : hit ? '✓' : '×'}</text>
              </g>
            )}

            {trial !== null && (
              <g data-drag="trial" style={{ cursor: 'ns-resize' }}>
                <path d={path((t) => sy(F(t)))} fill="none" stroke="transparent" strokeWidth={26} />
                <circle cx={sx(reach)} cy={sy(F(reach))} r={20} fill="transparent" />
                <circle cx={sx(reach)} cy={sy(F(reach))} r={10} fill={CURVE} {...RING} />
                <path d={`M${sx(reach)} ${sy(F(reach)) - 6}v12m-3 -3l3 3l3 -3m-6 -6l3 -3l3 3`} fill="none" stroke="var(--math-handle-label)" strokeWidth={1.5} />
              </g>
            )}

            <g data-drag={trial === null ? 'pin' : undefined} pointerEvents={trial === null ? undefined : 'none'} style={{ cursor: 'move' }}>
              <circle cx={sx(pin.x)} cy={sy(pin.y)} r={20} fill="transparent" />
              <rect x={sx(pin.x) - 10} y={sy(pin.y) - 10} width={20} height={20} rx={4} fill={CURVE} {...RING} />
              {trial === null && (
                <path
                  d={[0, 90, 180, 270].map((turn) => {
                    const [u, v] = [Math.round(Math.cos((turn * Math.PI) / 180)), Math.round(Math.sin((turn * Math.PI) / 180))];
                    const [cx, cy] = [sx(pin.x), sy(pin.y)];
                    return `M${cx} ${cy}l${7 * u} ${7 * v}m${-2.5 * u - 2.5 * v} ${-2.5 * v + 2.5 * u}l${2.5 * u + 2.5 * v} ${2.5 * v - 2.5 * u}l${-2.5 * u + 2.5 * v} ${-2.5 * v - 2.5 * u}`;
                  }).join('')}
                  fill="none"
                  stroke="var(--math-handle-label)"
                  strokeWidth={1.5}
                />
              )}
              {solved && <path d={`M${sx(pin.x) - 5} ${sy(pin.y)}l4 4l7 -8`} fill="none" stroke="var(--math-handle-label)" strokeWidth={2.4} />}
              <text x={sx(pin.x) + (trial === null ? 0 : 14)} y={sy(pin.y) + (trial === null ? -16 : 24)} textAnchor="middle" fontWeight={700} fill={CURVE} pointerEvents="none" {...HALO}>pin</text>
            </g>
            {trial !== null && !solved && (
              <g pointerEvents="none" fontWeight={700} fill={CURVE}>
                <circle cx={sx(pin.x)} cy={sy(F(pin.x))} r={4.5} {...RING} />
                <text x={sx(pin.x) + 14} y={sy(F(pin.x)) + 16} {...HALO}>{num(F(pin.x))}</text>
              </g>
            )}
            {k !== 0 && (
              <g data-drag="pencil" style={{ cursor: 'grab' }}>
                <circle cx={px} cy={py} r={20} fill="transparent" />
                <circle cx={px} cy={py} r={10} fill={CURVE} {...RING} />
                <text x={px} y={py + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--math-handle-label)">P</text>
              </g>
            )}
          </svg>
        </div>

        <div className="viz-legend">
          {trial === null
            ? 'Drag the pin to choose where the curve starts. Drag across either graph to move P and draw. Both graphs use the same unit, so a bar keeps its length.'
            : 'Drag the curve up or down. The dashed curve stays where C = 0.'}
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: trial === null ? '1fr 1fr' : '1fr' }}>
          {trial !== null && (
            <label className="control-field">
              <div className="control-label-row">
                <span>C: how far the curve moves up</span>
                <span className="mono-val">{num(trial, 1)}</span>
              </div>
              <input className="range-slider" type="range" min={trialRange[0]} max={trialRange[1]} step={0.1} value={trial} onChange={(e) => moveTrial(Number(e.target.value))} />
            </label>
          )}
          {trial === null && (
            <>
              <label className="control-field">
                <div className="control-label-row">
                  <span>Pin height</span>
                  <span className="mono-val">{num(pin.y, 1)}</span>
                </div>
                <input className="range-slider" type="range" min={pinRange[0]} max={pinRange[1]} step={0.1} value={pin.y} onChange={(e) => movePin(pin.x, Number(e.target.value))} />
              </label>
              <label className="control-field">
                <div className="control-label-row">
                  <span>Pin position</span>
                  <span className="mono-val">x = {num(pin.x, 1)}</span>
                </div>
                <input className="range-slider" type="range" min={-reach} max={reach} step={COLUMN} value={pin.x} onChange={(e) => movePin(Number(e.target.value), pin.y)} />
              </label>
              <label className="control-field">
                <div className="control-label-row">
                  <span>Steps from the pin</span>
                  <span className="mono-val">{minus(`${k}`)}</span>
                </div>
                <input className="range-slider" type="range" min={first} max={end} step={1} value={k} aria-valuetext={`${k} steps, x = ${num(x)}`} onChange={(e) => moveTo(Number(e.target.value))} />
              </label>
              <div className="control-field">
                <div className="control-label-row">
                  <span>Step width Δx</span>
                </div>
                <div className="preset-pills" role="group" aria-label="Step width">
                  {STEPS.map((step) => (
                    <button key={step} type="button" className={`btn btn-sm ${step === dx ? 'is-selected' : ''}`} aria-pressed={step === dx} onClick={() => resize(step)}>
                      {step}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
          {guess !== null && (
            <label className="control-field">
              <div className="control-label-row">
                <span>Marker: top of F</span>
                <span className="mono-val">x = {num(guess)}</span>
              </div>
              <input className="range-slider" type="range" min={-2} max={2} step={0.05} value={guess} onChange={(e) => moveGuess(Number(e.target.value))} />
            </label>
          )}
          {view.family && shown && guess === null && (
            <label className="control-field">
              <div className="control-label-row">
                <span>Slide a copy sideways</span>
                <span className="mono-val">{num(slide, 1)}</span>
              </div>
              <input className="range-slider" type="range" min={-1} max={1} step={0.1} value={slide} onChange={(e) => setView({ ...view, slide: Number(e.target.value) })} />
            </label>
          )}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">The Slopes Give the Shape, the Pin Gives the Height</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Slope of F at every x</span>
            <MathTex tex={`F'(x) = f(x) = ${curve.tex}`} />
          </div>
          <div className="readout-row">
            <span>The pin</span>
            <MathTex tex={`F(${formatNum(pin.x, 1)}) = ${formatNum(pin.y, 1)}`} />
          </div>
          {(view.family || trial !== null) && (
            <div className="readout-row">
              <span>All antiderivatives</span>
              <MathTex tex={`${curve.baseTex} + C`} />
            </div>
          )}
          {shown && (
            <div className="readout-row">
              <span>The one through the pin</span>
              <MathTex tex={`F(x) = ${curve.baseTex}${signed}`} />
            </div>
          )}
        </div>

        <div className="insight-callout" aria-live="polite">{explain({ ...view, k }, { curve, last, tip, c, family, found, top, stuck })}</div>

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>Predict, then draw</h3>
          <div className="prompt-list">
            {PROMPTS.map((item, i) => (
              <button key={item.title} type="button" className={`prompt-card ${active === i ? 'is-active' : ''}`} onClick={() => load(item.view(), i)}>
                <span className="prompt-title">{i + 1}. {item.title}</span>
                <span className="prompt-desc">{item.description}</span>
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}

export default AntiderivativesFamilyViz;
