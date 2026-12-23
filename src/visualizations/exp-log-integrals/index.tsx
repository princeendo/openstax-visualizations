import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import { area, clampTurns, expArea, expScene, factorRange, height, RATIO, snapRatio, SPEED, stripEdges, tilesInside, turnRange, WINDOW, ZOOM, type Power } from './math';

const CURVE = 'var(--math-curve)';
const AREA = 'var(--math-area)';
const INPUT = 'var(--math-secant)';
const MOVING = 'var(--math-parameter)';
const GUESS = 'var(--math-axis)';
const LABEL = 'var(--math-axis-label)';
const RING = { stroke: 'var(--math-handle-ring)', strokeWidth: 2 };
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 6, strokeLinejoin: 'round' } as const;

const TOP = 28;
// Holds the numbers under the upper axis and the title of the lower graph.
const GAP = 62;
const BOTTOM = 22;
const STRIPS = 4;
// A pointer cannot hit e as exactly as a slider stop.
const DRAG_REACH = 0.012;
// A guess moves in steps of 0.05, so the stops on both sides of 0.693 count as right.
const CLOSE = 0.045;

interface View {
  mode: 'tiles' | 'add' | 'exp';
  /** The window on 1/t: 0 to 8, or 0 to 2. */
  left: boolean;
  power: Power;
  /** The first tile is [1, r]. In the "add" view it is [1, b]. */
  r: number;
  a: number;
  b: number;
  /** The tile is stretched by r^turns, or by a^turns in the "add" view. */
  turns: number;
  /** The inputs that the stretched tile has covered. A(x) is drawn here. */
  lo: number;
  hi: number;
  k: number;
  x: number;
  /** The area still to come and the whole rectangle, in the exponential view. */
  shown: boolean;
  /** The piece from r to r², the total A(ab), or the level of A in the exponential view. */
  guess: number | null;
}

const START: View = { mode: 'tiles', left: false, power: 1, r: 2, a: 2, b: 3, turns: 0, lo: 1, hi: 2, k: -0.8, x: 1, shown: true, guess: null };

const tileOf = (view: View) => (view.mode === 'add' ? view.b : view.r);
const stretchOf = (view: View) => (view.mode === 'add' ? view.a : view.r) ** view.turns;
const turnsAllowed = (view: View): [number, number] => (view.mode === 'add' ? [0, 1] : turnRange(view.r, view.left));

/** A tile completely to the left of 1 is a step to the left. */
const isNegative = (view: View) => view.left && view.turns <= -1 + 1e-6;

/** Keeps the tile inside the window and remembers what it has covered. */
function settle(view: View): View {
  const next = { ...view, turns: clampTurns(view.turns, turnsAllowed(view)) };
  const s = stretchOf(next);
  return { ...next, lo: Math.min(next.lo, s), hi: Math.max(next.hi, s * tileOf(next)) };
}
const open = (next: Partial<View>) => settle({ ...START, hi: 1, ...next });

const PROMPTS: Array<{ title: string; description: ReactNode; view: View }> = [
  {
    title: 'How much area from 2 to 4?',
    description: 'From 1 to 2 the area is 0.693. From 2 to 4 the curve is lower but the piece is wider. Drag the ? to your guess for that piece. Then drag the tile along the curve until it starts at 2.',
    view: open({ guess: 0.3 }),
  },
  {
    title: 'Does it work for 1/t²?',
    description: 'Stretch the tile to 2 in the same way. Does its top still follow the curve?',
    view: open({ power: 2 }),
  },
  {
    title: 'You know A(2) and A(3). What is A(6)?',
    description: 'Drag the ? to your guess. Then drag the tile [1, 3] until it starts at 2.',
    view: open({ mode: 'add', guess: 1.4 }),
  },
  {
    title: 'Make one tile with area 1',
    description: 'Drag the end of the first tile, or drag its point on the lower graph. Which number gives an area of exactly 1?',
    view: open({ hi: 8 }),
  },
  {
    title: 'Go left from 1',
    description: 'Only a short piece of axis is left between 0 and 1. Will the tiles run out? Drag the tile to the left.',
    view: open({ left: true }),
  },
  {
    title: 'A curve whose area does run out',
    description: <>The curve <MathTex tex="e^{-0.8t}" /> also falls toward 0. At what height will A level off? Drag the dashed line. Drag P to test it, and then show the rest.</>,
    view: open({ mode: 'exp', shown: false, guess: 1 }),
  },
];

const minus = (text: string) => text.replace('-', '−');
const num = (value: number, digits = 3) => minus(formatNum(value, digits));
/** Inputs without needless zeros: 2, 2.5, 6.25. */
const short = (value: number) => minus(`${Number(value.toFixed(Math.abs(value - Math.E) < 1e-9 ? 3 : 2))}`);
const whole = (value: number) => Math.abs(value - Math.round(value)) < 1e-6;

function explain(view: View): string {
  const { mode, left, power, r, a, b, turns, lo, hi, k, x, shown, guess } = view;
  const s = stretchOf(view);
  const tile = tileOf(view);
  const one = area(power, 1, tile);
  const landed = whole(turns) && Math.abs(turns) > 0.5;

  if (mode === 'exp') {
    const total = expArea(k, x);
    const wide = 1 / Math.abs(k);
    if (!shown) return `Each strip under the curve has a level slab beside it with the same shade and the same area. Together they hold ${num(total)}. Drag P to the right. How far down can the stack of slabs go?`;
    const verdict = guess === null ? '' : Math.abs(guess - wide) < CLOSE ? 'Your line fits. ' : `Your line is at ${num(guess, 2)}. ${Math.abs(guess - 1) < CLOSE ? 'That would be right if the rectangle were 1 wide. ' : ''}`;
    const before = stripEdges(x).at(-2) ?? 0;
    const change = Math.abs(Math.exp(k * x) - Math.exp(k * before));
    const pair = `The strip at P has area ${num(change * wide)}. Its slab is ${num(change)} high and ${num(wide, 2)} wide, the same area. `;
    if (k < 0) {
      const all = `${verdict}The slabs fill a rectangle 1 tall and 1/${num(-k, 2)} = ${num(wide, 2)} wide, so A levels off at ${num(wide, 2)}. `;
      return x === 0 ? `${all}Drag P to the right to cut the first strip.` : `${all}${pair}The dotted tangent shows why: it lands ${num(wide, 2)} farther on, so the curve falls at a rate of height ÷ ${num(wide, 2)}.`;
    }
    if (x === 0) return `For k > 0 the tail is on the left. All the area to the left of 0 fills a rectangle that is 1 tall and 1/k = ${num(wide, 2)} wide.`;
    return x > 0
      ? `${pair}From 0 to ${short(x)} the height grows from 1 to ${num(Math.exp(k * x), 2)}. That gain times ${num(wide, 2)} is the area, ${num(total)}. If you forget to divide by k, you use slabs that are 1 wide.`
      : `${pair}The step from 0 goes left, so the area counts as minus: ${num(total)}. The tail to the left of x still has ${num(Math.exp(k * x) / k)}. A(x) can never go below −1/k = ${num(-wide, 2)}.`;
  }

  if (mode === 'add') {
    if (turns < 1) {
      if (turns === 0) return `The dark region ends at ${short(a)}. The tile with the thick edge ends at ${short(b)}. Drag that tile along the curve until it starts at ${short(a)}, where the dark region ends.`;
      return `The tile is ${num(s, 2)} times as wide and 1/${num(s, 2)} as high. Its area is still ${num(one)}. Move it until it starts at ${short(a)}.`;
    }
    const sum = area(1, 1, a) + one;
    const verdict = guess === null ? '' : Math.abs(guess - sum) < CLOSE ? 'Your guess fits. ' : `The mark was at ${num(guess, 2)}. `;
    return `${verdict}Stretched by ${short(a)}, the tile starts at ${short(a)} and ends at ${short(a)} × ${short(b)} = ${short(a * b)}. So A(${short(a * b)}) = ${num(area(1, 1, a))} + ${num(one)} = ${num(sum)}. Multiplying the inputs adds the areas. This is the rule ln(ab) = ln a + ln b.`;
  }

  if (power === 2) {
    if (turns < 0.02) return `Under 1/t² the first tile has area ${num(one)}. Stretch it: ${short(r)} times as wide and 1/${short(r)} as high.`;
    return `The stretched tile still has area ${num(one)}, but it stands above the curve. At ${short(s)} times the input, 1/t² is 1/${short(s * s)} as high, not 1/${short(s)}. The piece under the curve has only ${num(area(2, s, s * r))}. The steps of A shrink, so A is not a logarithm. Only 1/t makes the tile fit.`;
  }

  const count = tilesInside(r, lo, hi);
  if (left) {
    if (turns > -0.02 && lo > 0.99) return 'In this window the axis is 4 times shorter and the heights are 4 times larger, but the curve looks the same as before. Drag the tile left. It gets narrower and taller.';
    if (!landed) return `The tile is 1/${num(1 / s, 2)} as wide and ${num(1 / s, 2)} times as high. Its top follows the curve and its area is still ${num(one)}.${isNegative(view) ? ' It is now completely to the left of 1, so it counts as minus.' : ''}`;
    const n = -Math.round(turns);
    return `Going left from 1, each tile counts as minus, so A(${short(s)}) = ${num(-n * one)}, which is ${n} ${n === 1 ? 'tile' : 'tiles'} below zero. Before 0 there is always room for one more tile, so ln x has no lowest value. The power rule cannot give this area, because it would divide by n + 1 = 0.`;
  }
  if (r === Math.E) return `This number is e ≈ 2.718. One tile now has area 1, so A counts the tiles: A(e) = 1 and A(e²) = 2. That makes A the logarithm to base e, which is ln x.`;
  if (guess !== null && Math.abs(turns - 1) < 1e-6) {
    return `${Math.abs(guess - one) < CLOSE ? 'Your guess fits. ' : `The mark was at ${num(guess, 2)}. `}The piece from 2 to 4 has area ${num(one)}, the same as from 1 to 2. It is 2 times as wide and 1/2 as high at every point. Now drag the tile on to 4.`;
  }
  if (landed || (turns === 0 && count.length > 1)) return `Each time x is multiplied by ${short(r)}, A rises by the same step, ${num(one)}. Multiply on one axis, add on the other: that is what a logarithm does. The curve gets lower, but the tiles never lose area, so ln x has no highest value.`;
  if (turns === 0) return `The area from 1 to ${short(r)} is ${num(one)}. On the lower graph it is the height A(${short(r)}).${guess === null ? '' : ' Your guess for the next piece stands on top of that height.'}`;
  return `The tile is ${num(s, 2)} times as wide and 1/${num(s, 2)} as high. Its top follows the curve, so the area from ${num(s, 2)} to ${num(s * r, 2)} is still ${num(one)}.`;
}

export function ExpLogIntegralsViz() {
  const [view, setView] = useState<View>(PROMPTS[0].view);
  const [active, setActive] = useState<number | null>(0);
  const [width, setWidth] = useState(680);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef<string | null>(null);
  // Where the tile was taken, measured on the unstretched tile.
  const grab = useRef(1);
  const uid = useId();

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    const svg = svgRef.current!;
    observer.observe(svg);
    // A touch on a handle (a <g>) drags it. A touch on the background can still scroll the page.
    const hold = (event: TouchEvent) => {
      if ((event.target as Element).closest('g[data-drag]')) event.preventDefault();
    };
    svg.addEventListener('touchstart', hold, { passive: false });
    return () => {
      observer.disconnect();
      svg.removeEventListener('touchstart', hold);
    };
  }, []);

  const { mode, left, power, r, a, b, turns, lo, hi, k, x, shown, guess } = view;
  const isExp = mode === 'exp';
  const isAdd = mode === 'add';
  const scene = expScene(k);
  const zoom = left ? ZOOM : 1;
  const xs = isExp ? scene.x : [0, WINDOW.x / zoom];
  const yMax = isExp ? scene.y : WINDOW.y * zoom;
  const totals = isExp ? scene.total : left ? [-1.6, 0.85] : [0, 2.35];

  const phone = width < 480;
  const font = phone ? 11 : 13;
  const start = phone ? 26 : 34;
  const end = width - 12;
  const topEnd = TOP + (phone ? 185 : 235);
  const lowTop = topEnd + GAP + (isAdd ? 36 : 0);
  const lowEnd = lowTop + (phone ? 165 : 200);
  const total = lowEnd + BOTTOM;
  const unit = (end - start) / (xs[1] - xs[0]);
  const sx = (t: number) => start + (t - xs[0]) * unit;
  const sy = (y: number) => topEnd - (y / yMax) * (topEnd - TOP);
  const gy = (y: number) => lowEnd - ((y - totals[0]) / (totals[1] - totals[0])) * (lowEnd - lowTop);

  const f = (t: number) => (isExp ? Math.exp(k * t) : height(power, t));
  const A = (t: number) => (isExp ? expArea(k, t) : area(power, 1, t));

  const tile = tileOf(view);
  const s = stretchOf(view);
  const [from, to] = [s, s * tile];
  const one = area(power, 1, tile);
  const goal = isAdd ? a * b : r * r;
  const answered = isExp ? shown : isAdd ? turns === 1 : hi >= goal - 1e-6;
  // The heading gives the result only after a tile has landed.
  const found = power === 1 && (left ? lo <= 1 / r + 1e-6 : answered);
  const truth = -1 / k;
  const answer = isExp ? truth : isAdd ? A(goal) : one;
  // The guess for one piece stands on the area before it.
  const guessBase = isExp || isAdd ? 0 : one;
  const guessMax = isExp ? 2.1 : isAdd ? 2.3 : 1.5;

  const load = (next: View, prompt: number | null = null) => {
    setView(next);
    setActive(prompt);
  };
  const change = (next: Partial<View>) => setView((prev) => settle({ ...prev, ...next }));
  // A guess belongs to the numbers it was made for.
  const setRatio = (value: number, reach?: number) => change({ r: snapRatio(value, RATIO, reach), guess: null });
  const setA = (value: number, reach?: number) => change({ a: snapRatio(value, factorRange(b), reach), guess: null, hi: 1 });
  const setB = (value: number, reach?: number) => change({ b: snapRatio(value, factorRange(a), reach), guess: null, hi: 1 });
  const setTurns = (value: number) => change({ turns: value });
  const setX = (value: number) => change({ x: clamp(Math.round(value * 20) / 20, ...(scene.range as [number, number])) });
  const setSpeed = (value: number) => {
    const next = Math.sign(k) * clamp(Math.round(value * 20) / 20, ...SPEED);
    const [min, max] = expScene(next).range;
    change({ k: next, x: clamp(x, min, max), guess: null });
  };
  const setGuess = (value: number) => change({ guess: clamp(Math.round(value * 20) / 20, 0, guessMax) });

  const drag = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const t = xs[0] + (event.clientX - rect.left - start) / unit;
    const target = dragging.current;
    if (target === 'tile') {
      const stretch = Math.max(0.01, t / grab.current);
      const raw = Math.log(stretch) / Math.log(isAdd ? a : r);
      const near = Math.round(raw);
      setTurns(Math.abs((isAdd ? a : r) ** near - stretch) * unit < 7 ? near : raw);
    } else if (target === 'ratio') setRatio(t, DRAG_REACH);
    else if (target === 'a') setA(t, DRAG_REACH);
    else if (target === 'b') setB(t, DRAG_REACH);
    else if (target === 'x') setX(t);
    else if (target === 'speed') setSpeed(1 / Math.max(0.1, k < 0 ? -t : t - scene.box[0]));
    else if (target === 'guess') setGuess(totals[0] + ((lowEnd - (event.clientY - rect.top)) / (lowEnd - lowTop)) * (totals[1] - totals[0]) - guessBase);
  };
  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    const target = (event.target as Element).closest('[data-drag]')?.getAttribute('data-drag');
    if (!target) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragging.current = target;
    if (target === 'tile') grab.current = Math.max(0.01, (event.clientX - event.currentTarget.getBoundingClientRect().left - start) / unit) / s;
    drag(event);
  };

  const line = (fn: (t: number) => number, y: (v: number) => number, t0: number, t1: number) =>
    Array.from({ length: 121 }, (_, i) => {
      // Equal ratios put more points where 1/t is steep.
      const t = isExp ? t0 + ((t1 - t0) * i) / 120 : t0 * (t1 / t0) ** (i / 120);
      return `${i ? 'L' : 'M'}${sx(t).toFixed(2)} ${y(fn(t)).toFixed(2)}`;
    }).join('');
  const region = (t0: number, t1: number, fn = f) => `${line(fn, sy, t0, t1)}V${sy(0)}H${sx(t0)}Z`;
  const hatch = `url(#${uid}-hatch)`;
  const handle = (cx: number, cy: number, color: string) => (
    <>
      <circle cx={cx} cy={cy} r={20} fill="transparent" />
      <circle cx={cx} cy={cy} r={9} fill={color} {...RING} />
      <path d={`M${cx - 5} ${cy}h10m-3 -3l3 3l-3 3m-4 0l-3 -3l3 -3`} fill="none" stroke="var(--math-handle-label)" strokeWidth={1.4} />
    </>
  );
  // A vertical length on the lower graph, with the same shade as its region.
  const bar = (at: number, y0: number, y1: number, opacity: number, negative = false) => (
    <rect x={at - 5} y={Math.min(gy(y0), gy(y1))} width={10} height={Math.abs(gy(y1) - gy(y0))} fill={negative ? hatch : AREA} fillOpacity={negative ? 1 : opacity} stroke={AREA} strokeWidth={1.3} />
  );
  const strips = (scale: number, opacity: number) =>
    Array.from({ length: STRIPS }, (_, i) => {
      const at = (n: number) => scale * (1 + ((tile - 1) * n) / STRIPS);
      return <path key={i} d={region(at(i), at(i + 1), (t) => f(t / scale) / scale)} fill={negative ? hatch : AREA} fillOpacity={(i % 2 ? 0.55 : 1) * (negative ? 1 : opacity)} />;
    });

  const tiles = isExp || isAdd ? [] : tilesInside(r, lo, hi).filter((n) => r ** n < xs[1]);
  const moved = Math.abs(turns) > 1e-9;
  const negative = isNegative(view);
  const barAt = left ? from : to;
  // Before the first move to the left, the bar at r already shows this tile.
  const restingLeft = left && !moved;

  // Numbers of the steps on the lower graph. The moving step comes first, and a number that would touch an earlier one or the moving bar is left out.
  const textWidth = phone ? 42 : 50;
  const stepLabels: Array<{ x: number; y: number; right: boolean; text: string; bold: boolean }> = [];
  const addLabel = (t0: number, t1: number, sign: string, bold: boolean) => {
    const at = sx(left && t0 < 1 ? t0 : t1);
    // The first step has free space on its right. A later step has it above the curve.
    const right = t0 === 1 && at + textWidth + 10 < end;
    const above = !left && !right;
    const label = {
      x: at + (right ? 9 : above ? -5 : -9),
      y: above ? gy(A(t1)) - 8 : gy((A(t0) + A(t1)) / 2) + 4,
      right,
      text: sign + num(area(power, t0, t1)),
      bold,
    };
    const x0 = (l: typeof label) => (l.right ? l.x : l.x - textWidth);
    const free = stepLabels.every((other) => Math.abs(x0(other) - x0(label)) > textWidth || Math.abs(other.y - label.y) > font);
    const underBar = Math.abs(x0(label) + textWidth / 2 - sx(barAt)) < textWidth / 2 + 5 && label.y > gy(Math.max(A(from), A(to))) && label.y - font < gy(Math.min(A(from), A(to)));
    if (free && at <= end && (bold || (!underBar && Math.abs(gy(A(t0)) - gy(A(t1))) > 13))) stepLabels.push(label);
  };
  if (!isExp) {
    if (!restingLeft) addLabel(from, to, negative ? '−' : left ? '' : '+', true);
    for (const n of tiles) if (restingLeft || Math.abs(sx(left && n < 0 ? r ** n : r ** (n + 1)) - sx(barAt)) > 3) addLabel(r ** n, r ** (n + 1), n < 0 ? '−' : '+', false);
  }

  // Numbers under the upper axis. A number that would touch an earlier one is left out.
  const marks: Array<{ t: number; color: string }> = [];
  if (!isExp) {
    const candidates = [
      ...(isAdd ? [a, b] : [r]).map((t) => ({ t, color: INPUT })),
      ...[from, to].map((t) => ({ t, color: MOVING })),
      ...[1, ...tiles.flatMap((n) => [r ** n, r ** (n + 1)])].map((t) => ({ t, color: LABEL })),
    ];
    for (const mark of candidates) {
      if (mark.t <= xs[1] && marks.every((other) => Math.abs(sx(other.t) - sx(mark.t)) > (phone ? 25 : 30))) marks.push(mark);
    }
  }
  const ticks = isExp ? Array.from({ length: Math.floor(xs[1]) - Math.ceil(xs[0]) + 1 }, (_, i) => Math.ceil(xs[0]) + i) : Array.from({ length: 9 }, (_, i) => i / zoom);
  const heightTicks = isExp ? (k < 0 ? [0.5, 1] : [1, 2, 3]) : [0.5 * zoom, zoom];
  const totalTicks = [-2, -1, 0, 1, 2].filter((y) => y >= totals[0] && y <= totals[1]);
  const [boxLeft, boxRight] = scene.box;
  const px = f(x);
  const cutLow = Math.min(1, px);
  const foot = clamp(x - 1 / k, xs[0], xs[1]);
  const edges = isExp ? stripEdges(x) : [];
  const before = edges.at(-2) ?? 0;
  const pairArea = num(Math.abs(A(x) - A(before)));
  const tail = k < 0 ? [x, xs[1]] : [xs[0], Math.min(0, x)];
  const tailArea = k < 0 ? truth - A(x) : cutLow / k;
  const readable = (t0: number, t1: number) => (Math.min(t1, xs[1]) - t0) * unit > (phone ? 34 : 46);
  // Shows from where to where an area reaches. A number without room stands beside the bracket.
  const bracket = (t0: number, t1: number, y: number, value: number, narrow: 'start' | 'end') => {
    const wide = readable(t0, t1);
    return (
      <>
        <path d={`M${sx(t0)} ${y - 5}v10m0 -5H${sx(t1)}m0 -5v10`} fill="none" stroke={AREA} strokeWidth={2} />
        <text x={wide ? center(t0, t1) : narrow === 'end' ? sx(t0) - 5 : sx(t1) + 5} y={y + 4} textAnchor={wide ? 'middle' : narrow} fontWeight={700} fill={AREA} {...HALO}>{num(value)}</text>
      </>
    );
  };
  const tileLevel = topEnd + (turns === 1 ? 41 : 60);
  const center = (t0: number, t1: number) => sx((t0 + Math.min(t1, xs[1])) / 2);

  const shade = (i: number) => {
    const atP = i === edges.length - 2;
    return { fill: x < 0 ? hatch : AREA, fillOpacity: (i % 2 ? 0.5 : 0.9) * (x < 0 ? 1 : 0.62), stroke: AREA, strokeWidth: atP ? 2.6 : 0.8 };
  };

  const slider = (label: string, value: number, text: string, [min, max]: readonly [number, number], step: number, onChange: (value: number) => void) => (
    <label className="control-field">
      <div className="control-label-row">
        <span>{label}</span>
        <span className="mono-val">{text}</span>
      </div>
      <input className="range-slider" type="range" min={min} max={max} step={step} value={value} aria-valuetext={text} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
  const [firstTurn, lastTurn] = turnsAllowed(view);
  const tab = (label: ReactNode, name: string, selected: boolean, next: View) => (
    <button key={name} type="button" className={`btn btn-sm ${selected ? 'is-selected' : ''}`} aria-label={name} aria-pressed={selected} onClick={() => load(next)}>
      {label}
    </button>
  );

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Curve">
            {tab(<MathTex tex="1/t" />, '1 over t', !isExp && power === 1, open({}))}
            {tab(<MathTex tex="1/t^2" />, '1 over t squared', !isExp && power === 2, open({ power: 2 }))}
            {tab(<MathTex tex="e^{-kt}" />, 'Falling exponential', isExp && k < 0, open({ mode: 'exp', shown: false }))}
            {tab(<MathTex tex="e^{kt}" />, 'Growing exponential', isExp && k > 0, open({ mode: 'exp', k: 0.8 }))}
          </div>
          {!isExp && power === 1 && (
            <div className="preset-pills" role="group" aria-label="Tiles">
              {tab('Right of 1', 'Tiles to the right of 1', !isAdd && !left, open({ r }))}
              {tab('Left of 1', 'Tiles to the left of 1', left, open({ r, left: true }))}
              {tab('Two factors', 'Two factors', isAdd, open({ mode: 'add' }))}
            </div>
          )}
          {isExp && k < 0 && (
            <button type="button" className="btn btn-sm" onClick={() => change({ shown: !shown })}>
              {shown ? 'Hide the rest' : 'Show the rest'}
            </button>
          )}
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${width} ${total}`}
            style={{ aspectRatio: `${width} / ${total}`, touchAction: 'pan-y' }}
            fontSize={font}
            fontFamily="var(--font-sans)"
            onPointerDown={handlePointerDown}
            onPointerMove={(event) => dragging.current && drag(event)}
            onPointerUp={() => (dragging.current = null)}
            onPointerCancel={() => (dragging.current = null)}
            role="img"
            aria-label={
              isExp
                ? `The curve e to the ${num(k, 2)} t above the graph of its area from 0. At x = ${num(x, 2)} the area is ${num(A(x))}.${shown ? ` The tail holds ${num(tailArea)}.` : ''}`
                : `The curve 1 over t${power === 2 ? ' squared' : ''} above the graph of its area from 1. The tile from 1 to ${short(tile)} has area ${num(one)}. Stretched by ${num(s, 2)}, it covers ${num(from, 2)} to ${num(to, 2)}, where the area under the curve is ${num(area(power, from, to))}.`
            }
          >
            <defs>
              <clipPath id={`${uid}-top`}>
                <rect x={start} y={TOP} width={end - start} height={topEnd - TOP} />
              </clipPath>
              <clipPath id={`${uid}-low`}>
                <rect x={start} y={lowTop} width={end - start} height={lowEnd - lowTop} />
              </clipPath>
              <pattern id={`${uid}-hatch`} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width={1.7} height={5} fill={AREA} />
              </pattern>
            </defs>

            <g stroke="var(--math-grid-major)">
              {ticks.map((t) => (
                <path key={t} d={`M${sx(t)} ${TOP}V${topEnd}M${sx(t)} ${lowTop}V${lowEnd}`} stroke={t === 0 ? 'var(--math-axis)' : undefined} />
              ))}
              {heightTicks.map((y) => <line key={y} x1={start} x2={end} y1={sy(y)} y2={sy(y)} />)}
              {totalTicks.map((y) => <line key={y} x1={start} x2={end} y1={gy(y)} y2={gy(y)} stroke={y === 0 ? 'var(--math-axis)' : undefined} />)}
              <line x1={start} x2={end} y1={topEnd} y2={topEnd} stroke="var(--math-axis)" />
            </g>
            <g fill={LABEL} fontSize={font - 1}>
              {heightTicks.map((y) => <text key={y} x={start - 5} y={sy(y) + 4} textAnchor="end">{short(y)}</text>)}
              {totalTicks.map((y) => <text key={y} x={start - 5} y={gy(y) + 4} textAnchor="end">{short(y)}</text>)}
              {ticks.map((t, i) => (!phone || !left || i % 2 === 0) && <text key={t} x={sx(t)} y={lowEnd + 15} textAnchor="middle">{short(t)}</text>)}
              {isExp && ticks.map((t) => <text key={`u${t}`} x={sx(t)} y={topEnd + 15} textAnchor="middle">{short(t)}</text>)}
            </g>
            <g fontWeight={600} fill="var(--text-primary)">
              <text x={start} y={18}>{isExp ? <>Height e<tspan dy={-5} fontSize={font - 2} style={{ fontFeatureSettings: '"calt" 0' }}>{short(k)}t</tspan></> : power === 1 ? 'Height 1/t' : 'Height 1/t²'}</text>
              <text x={start} y={lowTop - 9} {...HALO}>{`A(x): area from ${isExp ? 0 : 1} to x`}</text>
            </g>

            {!isExp && (
              <>
                <g clipPath={`url(#${uid}-top)`} pointerEvents="none">
                  {isAdd && <path d={region(1, a)} fill={AREA} fillOpacity={0.5} />}
                  {tiles.map((n) => (
                    <path key={n} d={region(r ** n, r ** (n + 1))} fill={n < 0 ? hatch : AREA} fillOpacity={n < 0 ? 0.6 : 0.2} stroke={AREA} strokeWidth={1} />
                  ))}
                  {isAdd && moved && <path d={region(1, b)} fill="none" stroke={AREA} strokeWidth={1.4} strokeDasharray="4 4" />}
                </g>
                <g data-drag="tile" clipPath={`url(#${uid}-top)`} style={{ cursor: 'grab' }}>
                  <path d={region(from, to, (t) => f(t / s) / s)} fill="transparent" />
                  {power === 2 && moved && <path d={region(from, to)} fill={AREA} fillOpacity={0.35} />}
                  {strips(s, power === 2 && moved ? 0.2 : 0.38)}
                  <path d={region(from, to, (t) => f(t / s) / s)} fill="none" stroke={AREA} strokeWidth={2.4} strokeDasharray={power === 2 && moved ? '6 4' : undefined} />
                </g>
                <path d={line(f, sy, (WINDOW.x / zoom) * 0.02, xs[1])} fill="none" stroke={CURVE} strokeWidth={2.8} clipPath={`url(#${uid}-top)`} pointerEvents="none" />

                <g pointerEvents="none">
                  <g stroke={MOVING} strokeDasharray="3 4" strokeWidth={1.3}>
                    {[from, to].map((t) => t <= xs[1] && <line key={t} x1={sx(t)} x2={sx(t)} y1={isAdd ? tileLevel : topEnd + 30} y2={gy(A(t))} />)}
                  </g>
                  {marks.map(({ t, color }) => (
                    <text key={t} x={sx(t)} y={topEnd + 23} textAnchor="middle" fontWeight={color === LABEL ? 400 : 700} fill={color} {...HALO}>{short(t)}</text>
                  ))}

                  {/* Each tile is one step of the stairs */}
                  <g clipPath={`url(#${uid}-low)`}>
                    {tiles.map((n) => {
                      const [t0, t1] = n < 0 ? [r ** (n + 1), r ** n] : [r ** n, r ** (n + 1)];
                      return (
                        <g key={n}>
                          <line x1={sx(t0)} x2={sx(t1)} y1={gy(A(t0))} y2={gy(A(t0))} stroke={INPUT} strokeWidth={1.6} />
                          {bar(sx(t1), A(t0), A(t1), 0.35, n < 0)}
                        </g>
                      );
                    })}
                    {isAdd && bar(sx(a), 0, A(a), 0.75)}
                    {isAdd && moved && bar(sx(b), 0, A(b), 0.2)}
                    <path d={line(A, gy, lo, hi)} fill="none" stroke={AREA} strokeWidth={2.6} />
                  </g>
                  {isAdd && moved && <line x1={sx(from)} x2={sx(to)} y1={gy(A(from))} y2={gy(A(from))} stroke={INPUT} strokeWidth={1.6} />}
                  {!restingLeft && barAt <= xs[1] && bar(sx(barAt), A(from), A(to), 0.45, negative)}
                  {stepLabels.map((l) => (
                    <text key={`${l.x} ${l.y}`} x={l.x} y={l.y} textAnchor={l.right ? 'start' : 'end'} fontWeight={l.bold ? 700 : 400} fill={AREA} {...HALO}>{l.text}</text>
                  ))}
                  {isAdd && <text x={sx(a) + (phone ? -9 : 9)} y={gy(A(a) / 2) + 4} textAnchor={phone ? 'end' : 'start'} fontWeight={700} fill={AREA} {...HALO}>{num(A(a))}</text>}

                  {/* What the stretch does to the tile */}
                  <g fontWeight={700} textAnchor="end" {...HALO}>
                    <text x={end - 6} y={TOP + 18} fill={INPUT}>width × {num(s, 2)}</text>
                    <text x={end - 6} y={TOP + 37} fill={CURVE}>height × {num(1 / s, 2)}</text>
                    <text x={end - 6} y={TOP + 56} fill={AREA}>tile area {num(one)}</text>
                    {power === 2 && <text x={end - 6} y={TOP + 75} fill={AREA}>under the curve {num(area(2, from, to))}</text>}
                  </g>
                  {tiles.map((n) => {
                    const [t0, t1] = [r ** n, r ** (n + 1)];
                    const covered = Math.min(t1, to) - Math.max(t0, from) > 1e-6;
                    return !covered && readable(t0, t1) && (
                      <text key={n} x={center(t0, t1)} y={topEnd - 9} textAnchor="middle" fill={AREA} {...HALO}>{n < 0 ? '−' : ''}{num(area(power, t0, t1))}</text>
                    );
                  })}
                  {isAdd && bracket(1, a, topEnd + 41, A(a), 'end')}
                  {isAdd && bracket(from, to, tileLevel, one, 'start')}
                  {!isAdd && readable(from, to) && <text x={center(from, to) + (sy(f(Math.sqrt(tile)) / s) > topEnd - 32 ? 18 : 0)} y={topEnd - (Math.abs(center(from, to) - sx(r)) < 28 ? 20 : 9)} textAnchor="middle" fontWeight={700} fill={AREA} {...HALO}>{negative ? '−' : ''}{num(area(power, from, to))}</text>}
                </g>

                <g data-drag="tile" style={{ cursor: 'grab' }}>
                  {s * Math.sqrt(tile) <= xs[1] && handle(sx(s * Math.sqrt(tile)), sy(f(Math.sqrt(tile)) / s), MOVING)}
                </g>
                {(isAdd ? (['a', 'b'] as const) : (['ratio'] as const)).map((name) => {
                  const at = name === 'a' ? a : tile;
                  return at <= xs[1] && (
                    <g key={name} data-drag={name} style={{ cursor: 'ew-resize' }}>
                      {handle(sx(at), topEnd, INPUT)}
                      {(name !== 'b' || !moved) && (
                        <>
                          <circle cx={sx(at)} cy={gy(A(at))} r={16} fill="transparent" />
                          <circle cx={sx(at)} cy={gy(A(at))} r={6} fill={INPUT} {...RING} />
                        </>
                      )}
                    </g>
                  );
                })}
              </>
            )}

            {isExp && (
              <>
                <rect data-drag="x" x={start} y={TOP} width={end - start} height={lowEnd - TOP} fill="transparent" style={{ cursor: 'ew-resize' }} />
                <g pointerEvents="none">
                  <g clipPath={`url(#${uid}-top)`}>
                    {shown && <path d={region(tail[0], tail[1])} fill={AREA} fillOpacity={0.16} />}
                    {edges.slice(1).map((edge, i) => <path key={i} d={region(Math.min(edges[i], edge), Math.max(edges[i], edge))} {...shade(i)} />)}
                    {shown && <path d={`M${sx(x)} ${sy(px)}L${sx(x - 1 / k)} ${topEnd}`} stroke={LABEL} strokeWidth={1.6} strokeDasharray="2 4" />}
                    {/* The curve stops where the rectangle stands */}
                    <path d={line(f, sy, k < 0 ? 0 : xs[0], k < 0 ? xs[1] : boxLeft)} fill="none" stroke={CURVE} strokeWidth={2.8} />
                  </g>
                  {/* Each strip has a level slab: 1/|k| wide, and as high as the change of the curve across the strip */}
                  {edges.slice(1).map((edge, i) => {
                    const [low, high] = [Math.min(f(edge), f(edges[i])), Math.max(f(edge), f(edges[i]))];
                    return <rect key={i} x={sx(boxLeft)} y={sy(high)} width={(boxRight - boxLeft) * unit} height={sy(low) - sy(high)} {...shade(i)} />;
                  })}
                  {edges.map((edge, i) => (
                    <line key={i} x1={sx(edge)} x2={sx(k < 0 ? 0 : boxLeft)} y1={sy(f(edge))} y2={sy(f(edge))} stroke={CURVE} strokeWidth={i > edges.length - 3 ? 1.6 : 1} strokeDasharray="5 4" opacity={i > edges.length - 3 ? 1 : 0.5} />
                  ))}
                  {shown && (
                    <>
                      {/* The rest of the rectangle is the tail */}
                      <rect x={sx(boxLeft)} y={sy(cutLow)} width={(boxRight - boxLeft) * unit} height={topEnd - sy(cutLow)} fill={AREA} fillOpacity={0.16} stroke={AREA} />
                      <g stroke={INPUT} strokeWidth={3.4}>
                        <line x1={sx(x)} x2={sx(foot)} y1={topEnd} y2={topEnd} />
                        <line x1={sx(boxLeft)} x2={sx(boxRight)} y1={topEnd} y2={topEnd} />
                      </g>
                      <text x={sx((boxLeft + boxRight) / 2)} y={topEnd + 32} textAnchor="middle" fontWeight={700} fill={INPUT} {...HALO}>{k < 0 ? '1/|k|' : '1/k'} = {num(1 / Math.abs(k), 2)}</text>
                    </>
                  )}
                  <line x1={sx(x)} x2={sx(x)} y1={sy(px)} y2={gy(A(x))} stroke={MOVING} strokeWidth={1.4} strokeDasharray="4 4" />
                  <g fontWeight={700} fill={AREA} textAnchor="middle" {...HALO}>
                    {/* The outlined strip and its slab carry the same number. The total is on the lower graph. */}
                    {Math.abs(x - before) * unit > font * 2.9 && topEnd - sy(Math.min(px, f(before))) > 34 && <text x={sx((x + before) / 2)} y={topEnd - 9}>{pairArea}</text>}
                    {Math.abs(sy(px) - sy(f(before))) > font + 3 && <text x={sx((boxLeft + boxRight) / 2)} y={(sy(px) + sy(f(before))) / 2 + 5}>{pairArea}</text>}
                    {shown && (
                      <>
                        {topEnd - sy(cutLow) > 18 && <text x={sx((boxLeft + boxRight) / 2)} y={(topEnd + sy(cutLow)) / 2 + 5}>{num(tailArea)}</text>}
                        <text x={k < 0 ? Math.min(sx(x) + 22, end - (phone ? 108 : 128)) : sx(tail[1]) - 14} textAnchor={k < 0 ? 'start' : 'end'} y={k < 0 ? sy(px) - 18 : sy(Math.exp(k * Math.min(0, x))) - 12}>{k < 0 ? `still to come ${num(tailArea)}` : `tail ${num(tailArea)}`}</text>
                      </>
                    )}
                  </g>

                  <g clipPath={`url(#${uid}-low)`}>
                    {shown && <line x1={start} x2={end} y1={gy(truth)} y2={gy(truth)} stroke={AREA} strokeWidth={1.6} strokeDasharray="7 4" />}
                    <path d={line(A, gy, k < 0 ? 0 : xs[0], shown ? (k < 0 ? xs[1] : scene.range[1]) : x)} fill="none" stroke={AREA} strokeWidth={2.6} />
                  </g>
                  {x !== 0 && bar(sx(x), 0, A(x), 0.5, x < 0)}
                  {shown && bar(sx(x), k < 0 ? A(x) : x > 0 ? 0 : A(x), truth, 0.16)}
                  {shown && <text x={end - 4} y={gy(truth) - 8} textAnchor="end" fontWeight={700} fill={AREA} {...HALO}>−1/k = {num(truth, 2)}</text>}
                  <text x={sx(x) + (x < 0 ? -11 : 11)} y={gy(A(x) / 2) + 4} textAnchor={x < 0 ? 'end' : 'start'} fontWeight={700} fill={AREA} {...HALO}>{num(A(x))}</text>
                </g>
                <g data-drag="x" style={{ cursor: 'grab' }}>
                  <circle cx={sx(x)} cy={sy(px)} r={20} fill="transparent" />
                  <circle cx={sx(x)} cy={sy(px)} r={10} fill={MOVING} {...RING} />
                  <text x={sx(x)} y={sy(px) + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--math-handle-label)">P</text>
                </g>
                {shown && <g data-drag="speed" style={{ cursor: 'ew-resize' }}>{handle(sx(k < 0 ? boxLeft : boxRight), topEnd, INPUT)}</g>}
              </>
            )}

            {guess !== null && (() => {
              // After the answer, the guess stands beside the bar, so that the two lengths can be compared.
              const cx = isExp ? sx(5.4) : sx(goal) + (answered ? 20 : 0);
              const top = gy(guessBase + guess);
              const hit = answered && Math.abs(guess - answer) < CLOSE;
              return (
                <g data-drag="guess" style={{ cursor: 'ns-resize' }}>
                  <path d={isExp ? `M${start} ${top}H${end}` : `M${cx - 5} ${top}V${gy(guessBase)}h10V${top}${guessBase ? `M${sx(r)} ${gy(guessBase)}H${cx - 5}` : ''}`} fill="none" stroke={GUESS} strokeWidth={1.8} strokeDasharray="3 4" />
                  <circle cx={cx} cy={top} r={20} fill="transparent" />
                  <path d={`M${cx} ${top - 12}l12 12l-12 12l-12 -12z`} fill={hit ? AREA : GUESS} {...RING} />
                  <text x={cx} y={top + 5} textAnchor="middle" fontSize={answered && !hit ? 18 : 13} fontWeight={700} fill="var(--math-canvas-bg)">{!answered ? '?' : hit ? '✓' : '×'}</text>
                </g>
              );
            })()}
          </svg>
        </div>

        <div className="viz-legend">
          {isExp
            ? `Drag P. A strip and its level slab have the same shade and the same area. ${shown ? 'Light is the tail. Drag the edge of the rectangle to change k.' : ''}`
            : 'Drag the tile along the curve to stretch it. Drag its end on the axis to change the first tile. A region and its bar on the lower graph have the same size.'}
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: phone ? '1fr' : '1fr 1fr' }}>
          {isExp ? (
            <>
              {slider('Input x', x, `x = ${num(x, 2)}`, scene.range as [number, number], 0.05, setX)}
              {slider(k < 0 ? 'Rate of decay |k|' : 'Rate of growth k', Math.abs(k), `k = ${num(k, 2)}`, SPEED, 0.05, setSpeed)}
            </>
          ) : (
            <>
              {/* The step is measured in turns, so every fit is on a stop. The ends of the range must be on stops too. */}
              {slider('Stretch the tile', turns, `× ${num(s, 2)}`, [Math.ceil(firstTurn * 20) / 20, Math.floor(lastTurn * 20) / 20], 0.05, setTurns)}
              {isAdd ? (
                <>
                  {slider('First factor a', a, short(a), factorRange(b), 0.01, setA)}
                  {slider('Second factor b', b, short(b), factorRange(a), 0.01, setB)}
                </>
              ) : (
                slider('End of the first tile', r, short(r), RATIO, 0.01, setRatio)
              )}
            </>
          )}
          {guess !== null && slider(isExp ? 'Guess: A levels off at' : isAdd ? `Guess: A(${short(goal)})` : `Guess: area from ${short(r)} to ${short(goal)}`, guess, num(guess, 2), [0, guessMax], 0.05, setGuess)}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">{isExp ? (shown ? 'The Area Is a Rectangle 1/|k| Wide' : 'How Much Area Is There in All?') : found ? 'Under 1/t, Multiplying x Adds Area' : 'What Happens to the Area When x Is Multiplied?'}</h2>
        </div>

        <div className="math-readout-box">
          {isExp ? (
            <div className="readout-row">
              <span>Area from 0 to x</span>
              <MathTex tex={String.raw`\int_0^{${formatNum(x, 2)}} e^{${formatNum(k, 2)}t}\,dt = ${shown ? String.raw`\frac{${formatNum(px, 3)} - 1}{${formatNum(k, 2)}} = ` : ''}${formatNum(A(x), 3)}`} />
            </div>
          ) : (
            <>
              <div className="readout-row">
                <span>First tile</span>
                <MathTex tex={String.raw`\int_1^{${short(tile)}} \frac{1}{t${power === 2 ? '^2' : ''}}\,dt = ${formatNum(one, 3)}`} />
              </div>
              {moved && (
                <div className="readout-row">
                  <span>Where the tile is now</span>
                  {/* To the left of 1 the step goes left, so the bounds do too */}
                  <MathTex tex={String.raw`\int_{${short(negative ? to : from)}}^{${short(negative ? from : to)}} \frac{1}{t${power === 2 ? '^2' : ''}}\,dt = ${negative ? '-' : ''}${formatNum(area(power, from, to), 3)}`} />
                </div>
              )}
            </>
          )}
        </div>

        <div className="insight-callout" aria-live="polite">{explain(view)}</div>

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>
            Try These Discoveries
          </h3>
          <div className="prompt-list">
            {PROMPTS.map((prompt, i) => (
              <button key={prompt.title} type="button" className={`prompt-card ${active === i ? 'is-active' : ''}`} onClick={() => load(prompt.view, i)}>
                <span className="prompt-title">{i + 1}. {prompt.title}</span>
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
