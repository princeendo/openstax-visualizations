import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import { CURVES, joins, liftRange, printed, stretch, total, type Curve, type CurveId } from './math';

const RUN = 'var(--math-secant)';
const AREA = 'var(--math-area)';
const RATE = 'var(--math-tangent)';
const CURVE = 'var(--math-curve)';
const X_COLOR = 'var(--math-parameter)';
const GUESS = 'var(--math-axis)';
const LABEL = 'var(--math-axis-label)';
const RING = { stroke: 'var(--math-handle-ring)', strokeWidth: 2 };
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 4, strokeLinejoin: 'round' } as const;
// One string per text, or its halo cuts the string before it. For text on top of a curve or a dashed line, which would look like part of a digit.
const WIDE_HALO = { ...HALO, strokeWidth: 9 };

const LEFT = 36;
const RIGHT = 52;
const TOP = 26;
const GAP = 46;
// Holds the numbers on the x-axis and the Δx grip.
const BOTTOM = 48;
const MIN_DX = 0.01;

interface View {
  curve: CurveId;
  a: number;
  x: number;
  dx: number;
  /** How far "divide by Δx" has gone: 0 is the real strip, 1 is a strip of width 1. */
  share: number;
  /** The part of A that x has visited. */
  seen: [number, number];
  /** What the student is guessing: the slope of A at x, or the x where A is lowest. */
  ask: 'slope' | 'low' | null;
  guess: number;
  /** The slope guess is made. Until then A is hidden, because its curve is the answer. */
  checked: boolean;
  /** Compare A with an antiderivative F = base + c. A is raised by `lift`. */
  compare: boolean;
  c: number;
  lift: number;
}

const open = (curve: CurveId, next: Partial<View> = {}): View => {
  const { start, domain } = CURVES[curve];
  return { curve, a: start, x: start, dx: 0.5, share: 0, seen: domain, ask: null, guess: 0, checked: false, compare: false, c: 2, lift: 0, ...next };
};

const PROMPTS: Array<{ title: string; description: ReactNode; view: () => View }> = [
  {
    title: 'How steep is A at x = 2?',
    description: 'The area from 0 to 2 cancels, so A(2) = 0. Tilt the dashed line to your guess and check it. Then divide the new strip by its width, and make Δx smaller.',
    view: () => open('line', { x: 2, seen: [0, 2], ask: 'slope' }),
  },
  {
    title: 'Where is A lowest?',
    description: 'The marker starts where f is lowest. Slide it to where you expect the bottom of A. Then move x both ways to draw A.',
    view: () => open('line', { x: 0.4, dx: 0.2, seen: [0, 0.4], ask: 'low', guess: -1 }),
  },
  {
    title: 'Start the area somewhere else',
    description: 'Which will change if you drag a: the height of A at x, its slope there, or both?',
    view: () => open('line', { x: 2, dx: MIN_DX, share: 1 }),
  },
  {
    title: 'F(3) = 3.5. Is that the area from 0 to 3?',
    description: 'The blue curve F is an antiderivative of f. Lift A until the two curves are one. How much did you add?',
    view: () => open('line', { x: 3, compare: true }),
  },
  {
    title: 'f is 0 here. Does A turn?',
    description: <>This f is <MathTex tex={CURVES.square.tex} />, and f(0) = 0. Decide what A does at 0. Then move x through 0.</>,
    view: () => open('square', { x: -1, dx: 0.1, share: 1, seen: [-2, -1] }),
  },
  {
    title: 'An f with no formula for F',
    description: <>No ordinary formula has the derivative <MathTex tex="e^{-x^2}" />. Is there still an A? Where is it steepest? Move x to find out.</>,
    view: () => open('bell', { x: -1, dx: 0.1, share: 1, seen: [-2, -1] }),
  },
];

const minus = (text: string) => text.replace('-', '−');
const num = (value: number, digits = 2) => minus(formatNum(value, digits));
/** A number without needless zeros: 2, −0.5, 1.25. */
const at = (value: number, digits = 2) => minus(`${Number(value.toFixed(digits))}`);
const snap = (value: number, step: number) => Math.round(value / step) / Math.round(1 / step);
const integers = ([from, to]: [number, number]) => Array.from({ length: Math.floor(to) - Math.ceil(from) + 1 }, (_, i) => Math.ceil(from) + i);

interface Scene {
  curve: Curve;
  x: number;
  dx: number;
  height: number;
  areaText: string;
  rise: number;
  digits: number;
  joined: boolean;
  found: boolean;
  guessing: boolean;
  asking: boolean;
}

function explain({ a, share, compare, ask, guess, c, lift, seen }: View, { curve, x, dx, height, areaText, rise, digits, joined, found, guessing, asking }: Scene): string {
  const m = curve.f(x);
  if (asking) return 'The height of A is the signed area so far. From 0 to 2 the hatched part and the solid part are equal, so A is at 0. The rest of A is hidden. How will it pass through this point: up, down or level? Drag the ? and check your guess.';
  const back = x < a ? ` Here x is left of a, so the area so far is counted backward and its signs are reversed.` : '';
  if (compare) {
    const lifted = printed(curve, a) + c;
    const from = at(lifted, 3);
    const to = at(printed(curve, x) + c, 3);
    if (!joined) return `Both curves have slope f(x) at every x, so they have the same shape. Before the lift, A starts at height 0 when x = ${at(a)}, because no area is counted yet. F is at ${from} there. ${lift === 0 ? 'Lift A by dragging its starting square.' : `You have lifted A by ${at(lift)}.`}`;
    return `A fits F after a lift of F(${at(a)}) = ${from}. So F(${at(x)}) = ${to} is the lift and the area together. Take the lift away: ${to} − ${lifted < 0 ? `(${from})` : from} = ${areaText}, the area from ${at(a)} to ${at(x)}${curve.id === 'line' ? '' : ' (to within 0.001)'}. Now move F up or down. Does the area change? ${a === curve.start ? 'Then move a. What do you take away now?' : `You moved a, and F(${at(x)}) − F(${at(a)}) gives the area from there too.`}`;
  }
  if (ask === 'low') {
    if (!found) return 'The height of A is the signed area so far. A hatched strip counts as negative and takes A down. A solid strip takes A up.' + back;
    return `${Math.abs(guess - 1) <= 0.1 ? 'Your marker fits. ' : `Your marker is at ${at(guess)}. `}A is lowest at x = 1, where f changes from minus to plus. Before 1, every new strip is negative and A falls, even while f goes up. After 1, every new strip is positive. This is the first derivative test, with f as the derivative of A.`;
  }
  const guessed = guessing ? ` You guessed a slope of ${at(guess)}.` : '';
  const crossing = Math.abs(m) < 0.005;
  if (share < 1) {
    if (share > 0) return `The strip keeps its heights and gets wider. The step of A is enlarged by the same factor. The strip’s area and the triangle’s rise stay equal: ${num(rise, digits)}. Slide Divide to the end.`;
    return `The new strip from ${at(x)} to ${at(x + dx)} has signed area ${num(rise, digits)}. A ${rise < 0 ? 'falls' : 'rises'} by exactly that much over a run of ${at(dx)}. Both are small when Δx is small. Divide by Δx to make the run 1 and read the slope.${guessed}`;
  }
  if (dx > 0.1) return `The run is now 1, so the rise ${num(rise, digits)} is the slope of this step. It is also the area of a strip 1 wide. The top of the strip is not level, so the area is not quite the bar, f(${at(x)}) = ${num(m)}. Make Δx smaller.`;
  if (curve.id === 'square' && crossing && seen[1] <= 0) return 'f(0) = 0, so A is level here. Will A turn and fall, or rise again? Move x past 0.';
  if (curve.id === 'square' && crossing) return 'f(0) = 0, so A is level here. But f is positive on both sides, so A rises before 0 and rises again after it. A turns only where f changes sign.';
  if (curve.id === 'bell') return `The slope of A is again the height of f, ${num(m)}. ${Math.abs(x) < 0.03 ? 'f is highest here, so A is steepest here. ' : ''}${seen[1] > 0 ? 'The strips build A without a formula. Every continuous f has an antiderivative: its own area function.' : 'Each strip adds its area to A. Move x past 0 and watch the slope.'}`;
  if (crossing) return 'f is 0 here, so the strip has almost no area and A is level. Move x a little to each side and compare the signs of f.';
  const moved = total(curve, a, curve.start);
  const start = a === curve.start
    ? ''
    : ` The area from ${at(curve.start)} to ${at(a)} is ${num(-moved)}, so moving a there ${Math.abs(moved) < 0.005 ? 'changed no height and no slope' : `${moved > 0 ? 'raised' : 'lowered'} every height of A by ${num(Math.abs(moved))} and changed no slope`}.`;
  const level = Math.abs(height) < 0.005 ? ` The height of A is 0, but its slope is ${num(m)}.` : '';
  return `The stretched strip is almost a bar 1 wide with signed height f(${at(x)}) = ${num(m)}. So the slope of A comes from the height of f.${guessing ? level : ''}${guessed}${start}${back} As Δx goes to 0, the match is exact: A′(x) = f(x).`;
}

export function FtcAccumulationViz() {
  const [view, setView] = useState<View>(PROMPTS[0].view);
  const [active, setActive] = useState<number | null>(0);
  const [width, setWidth] = useState(680);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef<string | null>(null);
  // Distance from the pointer to the value it took hold of.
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

  const { a, x, share, seen, ask, guess, checked, compare, c } = view;
  const curve = CURVES[view.curve];
  const { f, base, domain, starts, heights, values } = curve;
  const [lo, hi] = domain;
  // The strip needs room to the right of x.
  const lastX = compare ? hi : hi - 0.1;
  const maxDx = Math.min(1, snap(hi - x, MIN_DX));
  const dx = Math.min(view.dx, Math.max(MIN_DX, maxDx));
  const m = f(x);
  const height = total(curve, a, x);
  // Beside F, the printed area is the difference of the printed heights.
  const areaText = compare ? at(printed(curve, x) - printed(curve, a), 3) : num(height);
  const fHeight = (t: number) => at(printed(curve, t) + c, 3);
  const { width: run, rise } = stretch(curve, x, dx, share);
  const digits = dx < 0.1 || share < 1 ? 3 : 2;
  const cRange = liftRange(curve, 0);
  const liftLimits = liftRange(curve, -base(a));
  // Beside F, x moves in steps of 0.1, or three decimals would not be exact.
  const xStep = compare ? 0.1 : 0.05;
  const joined = compare && joins(view.lift, base(a) + c);
  const floor = !compare ? 0 : joined ? base(a) + c : view.lift;
  const A = (t: number) => floor + total(curve, a, t);
  const F = (t: number) => base(t) + c;
  const found = ask === 'low' && seen[0] <= 0.9 && seen[1] >= 1.1;
  // The area stays unwritten until the student has joined A to F.
  const known = !compare || joined;
  // The slope guess is about x = 2 only.
  const guessing = ask === 'slope' && x === 2;
  const asking = guessing && !checked;
  const locked = asking ? 'none' : undefined;
  const moved = total(curve, a, curve.start);
  const step = total(curve, x, x + dx);
  const divided = !compare && share === 1;

  const load = (next: View, prompt: number | null) => {
    setView(next);
    setActive(prompt);
  };
  const visit = (range: [number, number], to: number): [number, number] => [Math.min(range[0], to), Math.max(range[1], to)];
  const moveX = (to: number) => {
    const next = clamp(snap(to, xStep), lo, lastX);
    setView((prev) => ({ ...prev, x: next, seen: visit(prev.seen, next) }));
  };
  const moveA = (to: number) => {
    const next = clamp(snap(to, 0.1), ...starts);
    setView((prev) => ({ ...prev, a: next, seen: visit(prev.seen, next), lift: joined ? base(next) + c : clamp(prev.lift, ...liftRange(curve, -base(next))) }));
  };
  const moveDx = (to: number) => setView((prev) => ({ ...prev, dx: clamp(snap(to, MIN_DX), MIN_DX, maxDx) }));
  const moveGuess = (to: number) => setView((prev) => ({ ...prev, guess: ask === 'low' ? clamp(snap(to, 0.05), lo, hi) : clamp(snap(to, 0.1), -1, 2) }));
  const moveLift = (to: number) => setView((prev) => ({ ...prev, lift: clamp(snap(to, 0.1), ...liftLimits) }));
  // Once A fits F, they move together, so the area can be seen to stay. Moving a keeps the fit too.
  const moveC = (to: number) => {
    const next = clamp(snap(to, 0.1), ...cRange);
    setView((prev) => ({ ...prev, c: next, lift: joined ? prev.lift + next - prev.c : prev.lift }));
  };
  const toggleCompare = () => load({ ...view, compare: !compare, ask: null, seen: domain, lift: 0, x: compare ? Math.min(x, hi - 0.1) : snap(x, 0.1) }, null);

  // One unit is the same length in every direction on both graphs, so an area, a height and a slope can be compared.
  const phone = width < 480;
  const font = phone ? 11 : 13;
  const span = hi - lo + 1;
  const tall = heights[1] - heights[0] + values[1] - values[0];
  // Beside F, a height such as −1.333 is written left of the first bar.
  const edge = compare ? 64 : LEFT;
  const unit = Math.min(560 / tall, (width - edge - RIGHT) / span);
  const startX = Math.max(edge, (width - span * unit) / 2);
  const left = startX - 14;
  const right = startX + span * unit + 14;
  const topEnd = TOP + (heights[1] - heights[0]) * unit;
  const lowTop = topEnd + GAP;
  const lowEnd = lowTop + (values[1] - values[0]) * unit;
  const svgHeight = lowEnd + BOTTOM;
  const sx = (t: number) => startX + (t - lo) * unit;
  const sy = (y: number) => TOP + (heights[1] - y) * unit;
  const gy = (y: number) => lowTop + (values[1] - y) * unit;
  const [px, py, zero] = [sx(x), sy(A(x)), gy(0)];
  const drawnTo = compare ? hi : Math.min(hi, Math.max(seen[1], x + dx));
  const wall = sx(x + run);
  const grid = integers([lo, hi + 1]);
  const gripX = sx(x + dx) + 12;
  const gripY = lowEnd + 32;

  const drag = (event: PointerEvent<SVGSVGElement>, start = false) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const toX = (event.clientX - rect.left - startX) / unit + lo;
    const toY = heights[1] - (event.clientY - rect.top - TOP) / unit;
    if (start) grab.current = { lift: toY - floor, c: toY - c, slope: toY - A(x) - guess, dx: toX - dx }[dragging.current!] ?? 0;
    const move = {
      x: () => moveX(toX),
      a: () => moveA(toX),
      low: () => moveGuess(toX),
      dx: () => moveDx(toX - grab.current),
      slope: () => moveGuess(toY - A(x) - grab.current),
      lift: () => moveLift(toY - grab.current),
      c: () => moveC(toY - grab.current),
    }[dragging.current!];
    move?.();
  };
  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    const target = (event.target as Element).closest('[data-drag]')?.getAttribute('data-drag');
    if (!target) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragging.current = target;
    drag(event, true);
  };

  const sample = (from: number, to: number, point: (t: number) => string) => Array.from({ length: 101 }, (_, i) => point(from + ((to - from) * i) / 100)).join('L');
  const path = (y: (t: number) => number, from = lo, to = hi) => `M${sample(from, to, (t) => `${sx(t).toFixed(2)} ${y(t).toFixed(2)}`)}`;
  /** Fill for an amount: solid when it adds, hatched when it takes away. */
  const fill = (positive: boolean) => (positive ? AREA : `url(#${uid}-minus)`);
  /** The area under f between two inputs, split by sign, drawn between two screen positions. */
  const under = (from: number, to: number, screen: [number, number], strong: boolean) =>
    [1, -1].map((sign) => {
      const part = (t: number) => (sign > 0 ? Math.max(0, f(t)) : Math.min(0, f(t)));
      const place = (t: number) => screen[0] + ((t - from) / (to - from)) * (screen[1] - screen[0]);
      if (part(from) === 0 && part(to) === 0 && part((from + to) / 2) === 0) return null;
      return (
        <path
          key={sign}
          d={`M${screen[0]} ${zero}L${sample(from, to, (t) => `${place(t).toFixed(2)} ${gy(part(t)).toFixed(2)}`)}L${screen[1]} ${zero}Z`}
          fill={fill(sign > 0 === to > from)}
          fillOpacity={strong ? 0.6 : 0.3}
          stroke={AREA}
          strokeOpacity={strong ? 1 : 0.35}
          strokeWidth={strong ? 1.6 : 1}
        />
      );
    });
  /** An upright length from one screen height to another. */
  const bar = (cx: number, from: number, to: number, thick: number, paint: string, color: string, opacity = 1) => (
    <rect x={cx - thick / 2} y={Math.min(from, to)} width={thick} height={Math.abs(to - from)} fill={paint} fillOpacity={opacity} stroke={color} strokeWidth={1.4} />
  );

  const riseText = share === 0 ? `ΔA = ${num(rise, digits)}` : share === 1 ? `ΔA/Δx = ${num(rise, digits)}` : num(rise, digits);
  const riseEnd = sy(A(x) + rise);
  const riseX = wall + (divided ? 24 : 12);
  // Near the right edge the label moves past the end of the bar.
  const tight = riseX + riseText.length * font * 0.6 > width;
  const side = x < a ? -1 : 1;
  // Near the left edge a label moves right, so it stays in the picture.
  const endX = (text: string, to: number) => Math.max(to, text.length * font * 0.6 + 4);
  const fText = `f(${at(x)}) = ${num(m)}`;
  const aText = `A(${at(x)}) = ${num(height)}`;
  const low = sy(A(1));
  // The line at the bottom of A would cross the values on the left of x, so they move to the right.
  const lowLine = found && share === 0;
  const flip = lowLine && x > 1 && x < 2.4;
  const hit = Math.abs(guess - 1) <= 0.1 + 1e-9;
  const fTex = `${curve.baseTex} ${Math.abs(c) < 0.005 ? '' : `${c < 0 ? '-' : '+'} ${Number(Math.abs(c).toFixed(1))}`}`;

  // It also runs back to the left, so a guess of 0 is not lost under the run. After the check it has the run of the step.
  const ahead = asking ? 1 : run;
  const guessLine = guessing && (
    <line x1={sx(x - 0.7)} x2={sx(x + ahead)} y1={py + 0.7 * guess * unit} y2={py - guess * ahead * unit} stroke={GUESS} strokeWidth={2.4} strokeDasharray="6 5" />
  );

  const slider = (label: string, text: string, value: number, [min, max]: [number, number], step: number, onChange: (to: number) => void) => (
    <label className="control-field">
      <div className="control-label-row">
        <span>{label}</span>
        <span className="mono-val">{text}</span>
      </div>
      <input className="range-slider" type="range" min={min} max={max} step={step} value={value} aria-label={label} aria-valuetext={text} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Function f">
            {Object.values(CURVES).map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${item.id === curve.id ? 'is-selected' : ''}`}
                aria-label={`f(t) = ${item.label}`}
                aria-pressed={item.id === curve.id}
                onClick={() => load(open(item.id, { x: item.id === 'line' ? 2 : -1 }), null)}
              >
                <MathTex tex={item.tex} />
              </button>
            ))}
          </div>
          <div className="preset-pills">
            {!asking && (seen[0] > lo || seen[1] < lastX) && (
              <button type="button" className="btn btn-sm" onClick={() => setView({ ...view, seen: domain })}>
                Show all of A
              </button>
            )}
            {curve.baseTex && (
              <button type="button" className={`btn btn-sm ${compare ? 'is-selected' : ''}`} aria-pressed={compare} onClick={toggleCompare}>
                Compare with F
              </button>
            )}
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${width} ${svgHeight}`}
            style={{ aspectRatio: `${width} / ${svgHeight}`, touchAction: 'pan-y' }}
            fontSize={font}
            fontFamily="var(--font-sans)"
            onPointerDown={handlePointerDown}
            onPointerMove={(event) => dragging.current && drag(event)}
            onPointerUp={() => (dragging.current = null)}
            onPointerCancel={() => (dragging.current = null)}
            role="img"
            aria-label={`The graph of A above the graph of f(t) = ${curve.label}. The signed area under f from ${at(a)} to ${at(x)} is ${known ? areaText : 'not shown yet'}, and A(${at(x)}) is that number. ${
              compare
                ? `F is ${fHeight(a)} at ${at(a)} and ${fHeight(x)} at ${at(x)}. A is lifted by ${joined ? fHeight(a) : at(floor)}.`
                : asking
                  ? `The rest of A is hidden. The dashed guess line through A(2) has slope ${at(guess)}.`
                  : `The strip is ${at(run)} wide with area ${num(rise, digits)}, and the triangle on A has the same rise. The height of f is ${num(m)}.`
            }`}
          >
            <defs>
              {[['minus', AREA, 5], ['rate', RATE, 4], ['height', CURVE, 4]].map(([name, color, size]) => (
                <pattern key={name} id={`${uid}-${name}`} width={size} height={size} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width={Number(size) * 0.45} height={size} fill={`${color}`} />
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
              {integers(heights).map((y) => <line key={`A${y}`} x1={left} x2={right} y1={sy(y)} y2={sy(y)} stroke={y === 0 ? 'var(--math-axis)' : undefined} />)}
              {integers(values).map((y) => <line key={`f${y}`} x1={left} x2={right} y1={gy(y)} y2={gy(y)} stroke={y === 0 ? 'var(--math-axis)' : undefined} />)}
            </g>
            <g fill={LABEL} fontSize={font - 1}>
              {grid.map((t) => <text key={t} x={sx(t)} y={lowEnd + 15} textAnchor="middle">{minus(`${t}`)}</text>)}
              {integers(heights).map((y) => <text key={`A${y}`} x={left - 5} y={sy(y) + 4} textAnchor="end">{minus(`${y}`)}</text>)}
              {integers(values).map((y) => <text key={`f${y}`} x={left - 5} y={gy(y) + 4} textAnchor="end">{minus(`${y}`)}</text>)}
            </g>
            {/* Drag anywhere on either graph to move x */}
            <rect data-drag="x" pointerEvents={locked} x={left} y={TOP} width={right - left} height={lowEnd - TOP} fill="transparent" style={{ cursor: 'ew-resize' }} />

            <g pointerEvents="none">
              {/* The area so far, and the same amount as a height */}
              {Math.abs(x - a) > 1e-9 && under(a, x, [sx(a), px], false)}
              {bar(px, sy(floor), py, 10, fill(height >= 0), AREA, 0.3)}

              {/* Both ends of the strip run up to the step it makes on A */}
              <line x1={px} x2={px} y1={TOP} y2={lowEnd} stroke={X_COLOR} strokeWidth={1.4} strokeDasharray="4 4" />
              {!compare && !asking && <line x1={wall} x2={wall} y1={Math.min(py, riseEnd)} y2={zero} stroke={AREA} strokeWidth={1.2} strokeDasharray="3 4" />}

              {compare && (
                <>
                  <path d={path((t) => sy(F(t)))} fill="none" stroke={CURVE} strokeWidth={joined ? 7 : 3} strokeOpacity={joined ? 0.45 : 1} strokeLinecap="round" />
                  <line x1={sx(a)} x2={px} y1={sy(floor)} y2={sy(floor)} stroke={AREA} strokeWidth={1.6} strokeDasharray="5 4" />
                  {bar(sx(a), sy(0), sy(F(a)), 6, F(a) < 0 ? `url(#${uid}-height)` : CURVE, CURVE, 0.5)}
                  {bar(px + side * 14, sy(0), sy(F(x)), 6, F(x) < 0 ? `url(#${uid}-height)` : CURVE, CURVE, 0.5)}
                </>
              )}
              {/* A from before the drag of a, and the same shift at two places */}
              {!compare && Math.abs(moved) > 0.005 && (
                <g stroke={AREA} fill="none">
                  <path d={path((t) => sy(A(t) - moved), seen[0], drawnTo)} strokeWidth={2} strokeOpacity={0.45} strokeDasharray="6 5" />
                  {[lo + 0.4, lo + 1.4].map((t) => (
                    <path key={t} d={`M${sx(t)} ${sy(A(t) - moved)}V${sy(A(t))}m-4 ${moved > 0 ? 6 : -6}l4 ${moved > 0 ? -6 : 6}l4 ${moved > 0 ? 6 : -6}`} strokeWidth={1.8} />
                  ))}
                </g>
              )}
              {!asking && <path d={path((t) => sy(A(t)), seen[0], drawnTo)} fill="none" stroke={AREA} strokeWidth={3} strokeLinecap="round" />}

              {!compare && !asking && (
                <>
                  {share > 0 && (
                    <path d={`M${sample(0, 1, (s) => `${px + s * run * unit} ${sy(A(x) + (total(curve, x, x + s * dx) * run) / dx)}`)}`} fill="none" stroke={AREA} strokeWidth={2} strokeDasharray="2 4" />
                  )}
                  <line x1={px} x2={wall} y1={py} y2={py} stroke={RUN} strokeWidth={2.6} />
                  {share > 0 && <text x={(px + wall) / 2} y={py + (rise >= 0 ? 16 : -7)} textAnchor="middle" fontWeight={700} fill={RUN} {...HALO}>{at(run)}</text>}
                  <line x1={px} x2={wall} y1={py} y2={riseEnd} stroke={LABEL} strokeWidth={1.8} />
                  {bar(wall, py, riseEnd, 9, fill(rise >= 0), AREA, 0.6)}
                  {divided && (
                    <>
                      <line x1={px} x2={wall} y1={py} y2={py - m * unit} stroke={RATE} strokeWidth={2.4} />
                      {bar(wall + 11, py, py - m * unit, 7, m < 0 ? `url(#${uid}-rate)` : RATE, RATE)}
                    </>
                  )}
                  {guessLine}
                  <text
                    x={tight ? width - 6 : riseX}
                    textAnchor={tight ? 'end' : 'start'}
                    y={tight ? riseEnd + (rise < 0 ? 18 : -9) : clamp((py + riseEnd) / 2 + (rise < 0 ? 12 : -2), TOP + 12, topEnd - 4)}
                    fontWeight={700}
                    fill={AREA}
                    {...HALO}
                  >
                    {riseText}
                  </text>
                  {share > 0 && <path d={`${path((t) => gy(f(t)), x, x + dx)}V${zero}`} fill="none" stroke={RUN} strokeWidth={1.4} strokeDasharray="3 3" />}
                </>
              )}

              {!compare && under(x, x + dx, [px, wall], true)}
              {asking && guessLine}
              <path d={path((t) => gy(f(t)))} fill="none" stroke={RATE} strokeWidth={2.8} strokeLinecap="round" />
              {!compare && bar(px - 4, zero, gy(m), 7, m < 0 ? `url(#${uid}-rate)` : RATE, RATE)}
              {divided && <line x1={px} x2={wall} y1={gy(m)} y2={gy(m)} stroke={RATE} strokeWidth={2} strokeDasharray="5 4" />}
              {/* These lines come before the values, so that they never cross a digit */}
              {ask === 'low' && share === 0 && <line x1={sx(guess)} x2={sx(guess)} y1={TOP} y2={zero} stroke={GUESS} strokeWidth={2} strokeDasharray="3 5" />}
              {lowLine && (
                <>
                  <line x1={sx(1)} x2={sx(1)} y1={low} y2={zero} stroke={RATE} strokeWidth={1.6} />
                  <circle cx={sx(1)} cy={low} r={4.5} fill={RATE} {...RING} />
                  <circle cx={sx(1)} cy={zero} r={4.5} fill={RATE} {...RING} />
                </>
              )}
              <g fontWeight={700} {...HALO}>
                {!compare && <text x={flip ? Math.max(wall, px + 6) + 6 : endX(fText, px - 12)} y={flip ? zero - 6 : Math.min(gy(m) + (m < 0 ? 15 : -7), lowEnd - 4)} textAnchor={flip ? 'start' : 'end'} fill={RATE}>{fText}</text>}
                {!compare && !asking && ask !== 'low' && (
                  <text x={(px + wall) / 2} y={zero + (rise < 0 ? -9 : 17)} textAnchor="middle" fill={AREA}>area {num(rise, digits)}</text>
                )}
                {!compare && <text x={flip ? px + 11 : endX(aText, px - 11)} y={py + (flip || py > sy(0) + 8 ? 20 : rise < 0 && x < lo + 1 ? -24 : -12)} textAnchor={flip ? 'start' : 'end'} fill={AREA} {...WIDE_HALO}>{aText}</text>}
                {compare && (
                  <>
                    <text x={sx(a) - side * 16} y={(sy(0) + sy(F(a))) / 2 + 4} textAnchor={side > 0 ? 'end' : 'start'} fill={CURVE} {...WIDE_HALO}>{fHeight(a)}</text>
                    <text x={px + side * 22} y={(sy(0) + sy(F(x))) / 2 + 4} textAnchor={side > 0 ? 'start' : 'end'} fill={CURVE} {...WIDE_HALO}>{fHeight(x)}</text>
                    <text x={px - side * 10} y={(sy(floor) + py) / 2 + 4} textAnchor={side > 0 ? 'end' : 'start'} fill={AREA} {...WIDE_HALO}>{known ? areaText : 'area ?'}</text>
                  </>
                )}
              </g>

              <g fontWeight={600} fill="var(--text-primary)" {...WIDE_HALO}>
                <text x={left} y={17}>{compare ? 'A and F' : phone ? 'A: the area as a height' : 'A: the area so far, as a height'}</text>
                <text x={left} y={topEnd + 22}>{`f: signed area from ${at(a)} to ${at(x)}${known ? ` is ${areaText}` : ''}`}</text>
              </g>
            </g>

            {ask === 'low' && (
              <g data-drag="low" style={{ cursor: 'ew-resize' }}>
                <circle cx={sx(guess)} cy={TOP + 14} r={20} fill="transparent" />
                <path d={`M${sx(guess)} ${TOP + 3}l11 11l-11 11l-11 -11z`} fill={found && hit ? RATE : GUESS} {...RING} />
                <text x={sx(guess)} y={TOP + 18} textAnchor="middle" fontSize={13} fontWeight={700} fill="var(--math-canvas-bg)">{!found ? '?' : hit ? '✓' : '×'}</text>
              </g>
            )}

            <g data-drag="x" pointerEvents={locked} style={{ cursor: 'ew-resize' }}>
              <circle cx={px} cy={py} r={18} fill="transparent" />
              <circle cx={px} cy={py} r={7} fill={X_COLOR} {...RING} />
              <circle cx={px} cy={zero} r={18} fill="transparent" />
              <circle cx={px} cy={zero} r={8} fill={X_COLOR} {...RING} />
            </g>
            {asking && (
              <g data-drag="slope" style={{ cursor: 'ns-resize' }}>
                <circle cx={sx(x + 1)} cy={py - guess * unit} r={20} fill="transparent" />
                <circle cx={sx(x + 1)} cy={py - guess * unit} r={10} fill={GUESS} {...RING} />
                <text x={sx(x + 1)} y={py - guess * unit + 4.5} textAnchor="middle" fontSize={13} fontWeight={700} fill="var(--math-canvas-bg)">?</text>
              </g>
            )}
            <g data-drag="a" pointerEvents={locked} style={{ cursor: 'ew-resize' }}>
              <circle cx={sx(a)} cy={zero} r={18} fill="transparent" />
              <rect x={sx(a) - 8} y={zero - 8} width={16} height={16} rx={3} fill={RUN} {...RING} />
              <text x={sx(a)} y={zero + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--math-canvas-bg)">a</text>
            </g>
            {!compare && !asking && (
              <g data-drag="dx" style={{ cursor: 'ew-resize' }}>
                <circle cx={gripX} cy={gripY} r={16} fill="transparent" />
                <path d={`M${px} ${gripY}H${gripX - 12}m0 -7v14`} stroke={RUN} strokeWidth={3} />
                <path d={`M${gripX - 10} ${gripY}l11 -8v16z`} fill={RUN} />
                <text x={gripX + 8} y={gripY + 5} fontWeight={700} fill={RUN} {...HALO}>Δx = {at(dx)}</text>
              </g>
            )}
            {compare && (
              <>
                <g data-drag="c" style={{ cursor: 'ns-resize' }}>
                  <circle cx={sx(hi)} cy={sy(F(hi))} r={20} fill="transparent" />
                  <circle cx={sx(hi)} cy={sy(F(hi))} r={10} fill={CURVE} {...RING} />
                  <text x={sx(hi)} y={sy(F(hi)) + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--math-handle-label)">F</text>
                </g>
                <g data-drag="lift" style={{ cursor: 'ns-resize' }}>
                  <circle cx={sx(a)} cy={sy(floor)} r={20} fill="transparent" />
                  <rect x={sx(a) - 10} y={sy(floor) - 10} width={20} height={20} rx={4} fill={AREA} {...RING} />
                  <text x={sx(a)} y={sy(floor) + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--math-handle-label)">A</text>
                </g>
              </>
            )}
          </svg>
        </div>

        <div className="viz-legend">
          {compare
            ? 'Drag A’s square or F’s circle up and down. Drag across the graphs to move x. The lower square moves a.'
            : asking
              ? 'Drag the ? up or down. Hatched area counts as negative.'
              : `${divided ? 'Both red bars are f(x). ' : ''}Drag across either graph to move x. Drag the triangle under the graphs to change Δx, and the square to move a. Hatched area counts as negative.`}
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
          {!asking && slider('End of the area x', at(x), x, [lo, lastX], xStep, moveX)}
          {!asking && slider('Start of the area a', at(a), a, starts, 0.1, moveA)}
          {compare ? (
            <>
              {slider('Lift A by', joined ? fHeight(a) : at(floor), view.lift, liftLimits, 0.1, moveLift)}
              {slider('Height of F: C', at(c), c, cRange, 0.1, moveC)}
            </>
          ) : !asking && (
            <>
              {slider('Strip width Δx', at(dx), dx, [MIN_DX, Math.max(MIN_DX, maxDx)], MIN_DX, moveDx)}
              {slider('Divide by Δx', share === 0 ? 'off' : share === 1 ? 'width 1' : `width ${num(run)}`, share, [0, 1], 0.05, (to) => setView({ ...view, share: to }))}
            </>
          )}
          {asking && slider('Your guess: slope of A', num(guess, 1), guess, [-1, 2], 0.1, moveGuess)}
          {guessing && (
            <button type="button" className="btn btn-sm" style={{ justifySelf: 'start', alignSelf: 'center' }} onClick={() => setView(checked ? PROMPTS[0].view() : { ...view, checked: true })}>
              {checked ? 'Guess again' : 'Check my guess'}
            </button>
          )}
          {ask === 'low' && slider('Your marker: bottom of A', `x = ${at(guess)}`, guess, domain, 0.05, moveGuess)}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">{asking ? 'How Steep Is A Here?' : compare ? (joined ? 'An Area Is a Difference of Two Heights' : 'Is the Height of F the Area?') : ask === 'low' && !found ? 'Where Does A Turn?' : active === 2 && a === curve.start ? 'What Does the Start Change?' : 'The Next Strip Sets the Slope'}</h2>
        </div>

        <div className="math-readout-box">
          {compare ? (
            <>
              <div className="readout-row"><MathTex tex={`F(x) = ${fTex}`} /></div>
              <div className="readout-row">
                <MathTex tex={String.raw`\int_{${at(a)}}^{${at(x)}} f(t)\,dt${joined ? ` = F(${at(x)}) - F(${at(a)})` : ''}`} />
                <strong className="mono-val" style={{ color: AREA }}>{known ? areaText : '?'}</strong>
              </div>
            </>
          ) : (
            <>
              <div className="readout-row">
                <MathTex tex={String.raw`A(x) = \int_{${at(a)}}^{x} f(t)\,dt`} />
              </div>
              <div className="readout-row">
                <span>One step: ΔA ÷ Δx</span>
                <span className="mono-val">{asking ? '?' : `${num(step, dx < 0.1 || Math.abs(step) < 0.001 ? 5 : 3)} ÷ ${at(dx)}`}</span>
              </div>
            </>
          )}
        </div>

        <div className="insight-callout">{explain(view, { curve, x, dx, height, areaText, rise, digits, joined, found, guessing, asking })}</div>

        <div className="prompt-list">
          <h3 className="panel-heading" style={{ fontSize: '1rem' }}>Predict, then move</h3>
          {PROMPTS.map((prompt, i) => (
            <button key={prompt.title} type="button" className={`prompt-card ${active === i ? 'is-active' : ''}`} aria-pressed={active === i} onClick={() => load(prompt.view(), i)}>
              <span className="prompt-title">{i + 1}. {prompt.title}</span>
              <span className="prompt-desc">{prompt.description}</span>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}

export default FtcAccumulationViz;
