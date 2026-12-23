import { useEffect, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import { CURVES, barAt, carry, chordPath, cover, pathLength, stairPath, stripAt, unfold, type CurveId, type Point } from './math';

const FLOOR = 'var(--math-secant)';
const RISE = 'var(--math-area)';
const LONG_SIDE = 'var(--math-tangent)';
const CURVE = 'var(--math-curve)';
const HERE = 'var(--math-parameter)';
const GUESS = 'var(--math-axis)';
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 4, strokeLinejoin: 'round' } as const;

const STOPS = [1, 2, 4, 8, 16, 32, Infinity];
/** Steps longer than this always leave the picture. */
const LONG = 9;

const LOOK: Record<CurveId, { label: string; formula: string; stretch: string; right: number; low: number; high: number; tall: number; ticks: Array<[number, string]> }> = {
  parabola: { label: 'Parabola', formula: 'y = x²/2', stretch: String.raw`\sqrt{1+x^2}`, right: 4.3, low: -0.55, high: 3.05, tall: 3.05, ticks: [[0, '0'], [1, '1'], [2, '2']] },
  wave: { label: 'Wave', formula: 'y = sin x', stretch: String.raw`\sqrt{1+\cos^2 x}`, right: 8.1, low: -1.35, high: 2.3, tall: 1.75, ticks: [[0, '0'], [Math.PI, 'π'], [2 * Math.PI, '2π']] },
  circle: { label: 'Quarter circle', formula: 'y = √(1 − x²)', stretch: String.raw`\sqrt{1+\tfrac{x^2}{1-x^2}}`, right: 2, low: -0.2, high: 1.55, tall: 3, ticks: [[0, '0'], [1, '1']] },
  chain: { label: 'Hanging chain', formula: 'y = cosh x', stretch: String.raw`\sqrt{1+\sinh^2 x}`, right: 3.1, low: -0.2, high: 3.4, tall: 2.6, ticks: [[-1.5, '−1.5'], [0, '0'], [1.5, '1.5']] },
};

interface View {
  curve: CurveId;
  n: number;
  x: number;
  /** How far the long side has moved from the curve (0) to the lower graph (1). */
  swing: number;
  swinging: boolean;
  /** The part of the floor where the long side has already left its height below. */
  seen: [number, number] | null;
  /** How far the path is straightened. */
  flat: number;
  lift: number;
  stairs: boolean;
  /** Wave prediction: the triangle waits until the place is chosen. */
  ask: boolean;
  guess: number | null;
  /** Compare each chord with the two that replace it. */
  halve: boolean;
}

const START: View = { curve: 'parabola', n: 4, x: 1.25, swing: 0, swinging: false, seen: null, flat: 0, lift: 0, stairs: false, ask: false, guess: null, halve: false };
const OPENING: Record<CurveId, View> = {
  parabola: START,
  wave: { ...START, curve: 'wave', n: 8, x: 2.7 },
  circle: { ...START, curve: 'circle', x: 0.6 },
  chain: { ...START, curve: 'chain', n: Infinity, x: 0.9 },
};

const whole = (id: CurveId): [number, number] => [CURVES[id].from, CURVES[id].to];
const isWhole = ({ curve, seen }: View) => seen !== null && seen[0] < CURVES[curve].from + 1e-6 && seen[1] > CURVES[curve].to - 1e-6;
/** Once the long side stands below, every place P visits leaves its bar there. */
const settle = (view: View): View => ({ ...view, seen: view.swing < 1 ? null : cover(CURVES[view.curve], view.n, view.seen, view.x) });
const signed = (v: number) => formatNum(v).replace('-', '−');
const squared = (v: number) => (signed(v).startsWith('−') ? `(${signed(v)})²` : `${signed(v)}²`);

const PROMPTS: Array<{ title: string; description: string; view: View }> = [
  {
    title: '1. The longest unit of floor',
    description: 'Where does the wave have the most length above each unit of floor? Drag P there, then check. Afterwards, lift the wave. What will change?',
    view: { ...OPENING.wave, n: Infinity, x: 0.8 * Math.PI, ask: true },
  },
  {
    title: '2. Finer and finer stairs',
    description: 'Two stairs up the parabola are 4 long. Will finer stairs come closer to the length of the curve? Decide, raise the number of strips, then straighten.',
    view: { ...START, n: 2, swing: 1, seen: whole('parabola'), stairs: true },
  },
  {
    title: '3. Two chords for one',
    description: 'One chord joins the ends. Halve the strips, and two chords replace it. Is the new path longer or shorter? Can halving ever go the other way?',
    view: { ...START, n: 1, swing: 1, seen: whole('parabola'), halve: true },
  },
  {
    title: '4. A vertical end',
    description: 'At x = 1 the circle is vertical, so the lower graph has no top there. Must its area, the length of the rim, be endless too? Decide, swing, and fill in the graph.',
    view: { ...OPENING.circle, n: Infinity, x: 0.8 },
  },
  {
    title: '5. The chain’s own graph',
    description: 'You have already seen the lower graph of a hanging chain. Which curve is it? Swing the long side, then drag P and let it draw.',
    view: OPENING.chain,
  },
];

function explain(view: View, length: number): string {
  const { curve, n, x, swing, flat, lift, stairs, ask, guess, halve } = view;
  const { from, to } = CURVES[curve];
  const smooth = n === Infinity;
  const { stretch, slope } = stripAt(CURVES[curve], n, x);
  const width = (to - from) / n;
  const [total, extra] = [formatNum(length), formatNum(length - (to - from))];
  if (ask) return 'Every unit of floor carries some length of wave. Put P where you expect the most.';
  if (stairs) {
    if (flat > 0) return 'Both paths keep their length while they straighten. The stairs are 4 long: 2 across and 2 up. Smaller stairs share the same 2 and 2. Coming close to a curve does not mean having its length.';
    if (n === 2) return 'The solid path takes the long side of each triangle. The dashed stairs take the two short sides, 2 across and 2 up in all. What will finer stairs do? Decide, then raise the number of strips.';
    return `With ${n} ${n === 1 ? 'step' : 'steps'} the stairs still go 2 across and 2 up. However small a triangle is, its two short sides together stay longer than its long side. Coming close to a curve does not mean having its length.`;
  }
  if (flat === 1) return `Every piece lies level, so its bar is 1 high and exactly as wide as the piece is long. ${smooth || halve ? '' : `At P that is ${formatNum(width * stretch, 3)}. `}Together they are ${total} wide and 1 high: the area is the length. It reaches ${extra} past the end of the floor.`;
  const level = curve === 'wave' && n <= 2;
  if (flat > 0 && !level) return 'Each piece turns but keeps its length, so it covers more floor. Its bar gets wider and lower and keeps its area. Straighten all the way.';
  if (halve) {
    if (n === 1) return 'One chord is the shortest way between the ends: 2.83. Halve the strips.';
    if (smooth) return 'The chords have become the curve. Their lengths only grew and never passed 2.96, so 2.96 is the length of the curve.';
    return `Each shaded triangle has one old chord and two new ones. A detour is never shorter than the direct way, so the total grew to ${formatNum(length, 3)}.`;
  }
  if (swing < 1) {
    return smooth
      ? 'The triangle has the slope of the curve at P, and it runs 1. Its long side is the length above one unit of floor, at this slope. Swing it down to the lower graph.'
      : `The thick chord stands on a strip ${formatNum(width)} wide. Take the same slope for a run of 1. The long side is then the length above one unit of floor. Swing it down to the lower graph.`;
  }
  const done = isWhole(view);
  if (guess !== null && smooth && lift === 0) {
    const off = Math.abs(Math.cos(guess));
    if (x === guess && off > 0.97) return `Yes. The wave is steepest where it crosses the axis, so the long side is longest there: √2 ≈ 1.41. ${done ? 'Now lift the wave.' : 'Drag P to draw the rest, then lift the wave.'}`;
    if (done) return 'The most is 1.41, where the wave crosses the axis, because it is steepest there. At the top and at the bottom the wave is level, and the graph is only 1. Now lift the wave.';
    if (x === guess) return `Your place gives ${formatNum(Math.hypot(1, off))}. ${off < 0.3 ? 'Near the top or the bottom the wave is almost level, so it is hardly longer than the floor. ' : ''}Drag P. Is the long side longer anywhere else?`;
    if (off <= 0.97 && Math.abs(slope) > 0.99) return `Longer here: ${formatNum(stretch)}, against ${formatNum(Math.hypot(1, off))} at your first place. The wave is steepest where it crosses the axis. Drag P to draw the rest.`;
  }
  if (lift > 0) return `The wave went up, and nothing changed below. At every x, sin\u00a0x + ${formatNum(lift, 1)} has the same slope as sin\u00a0x. Only slope makes a curve longer than its floor.`;
  if (level) return 'The chords start and end on the axis, so they miss the whole wave. The path is only as long as the floor. Use more strips.';
  const wide = formatNum(width, width < 0.2 ? 3 : 2);
  if (!smooth) return `The bar at P is ${wide} wide and ${formatNum(stretch)} high. Its area, ${wide} × ${formatNum(stretch)} ≈ ${formatNum(width * stretch, 3)}, is the length of the thick chord. ${done ? 'Straighten the path to see why.' : 'Drag P to the other strips. Each one leaves its own bar.'}`;
  if (stretch === Infinity) return `Here the rim is vertical, so the long side has no end. The bars near x = 1 are tall but very thin. ${done ? 'Their area stays finite: π/2 ≈ 1.57.' : 'Fill in the rest to see their total area.'}`;
  if (!done) return 'This upright line is the length above one unit of floor at P. Drag P. At every place the long side leaves its height below.';
  if (curve === 'circle') return 'The graph grows without end near x = 1, but its area is only π/2 ≈ 1.57, a quarter of the unit circle’s rim. These are the bars of the arcsine: each one was a length of rim.';
  if (curve === 'chain') return `The slope is sinh x, and √(1 + sinh² x) is cosh x, so the lower graph is the chain again. Its area is the chain’s length, so a chain is as many units long as the area below it: ${total}.`;
  if (Math.abs(slope) < 0.05) return 'Here the curve is level, so one unit of floor carries one unit of curve. The graph starts at 1 and never goes below it.';
  return `Above each unit of floor there is ${formatNum(stretch)} of curve here. The first 1 is the floor itself. The rest is extra, because the curve climbs. All the area together is the length: ${total}.`;
}

export function ArcLengthPolygonalViz() {
  const [view, setView] = useState(START);
  const [prompt, setPrompt] = useState('');
  const [width, setWidth] = useState(700);
  const svgRef = useRef<SVGSVGElement>(null);
  const change = (next: Partial<View>) => setView((prev) => settle({ ...prev, ...next }));

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);

  const { curve: id, n, x, swing, swinging, seen, flat, lift, stairs, ask, guess, halve } = view;
  useEffect(() => {
    if (!swinging) return;
    let last: number | null = null;
    let frame = requestAnimationFrame(function tick(now) {
      const dt = last === null ? 0 : Math.min(0.05, (now - last) / 1000);
      last = now;
      setView((prev) => {
        const next = Math.min(1, prev.swing + dt * 0.5);
        return settle({ ...prev, swing: next, swinging: prev.swinging && next < 1 });
      });
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [swinging]);

  const curve = CURVES[id];
  const look = LOOK[id];
  const formula = look.formula + (lift > 0 ? ` + ${formatNum(lift, 1)}` : '');
  const { from, to } = curve;
  const smooth = n === Infinity;
  const strip = stripAt(curve, n, x);
  const chords = chordPath(curve, n);
  const length = pathLength(chords);
  const stairLength = pathLength(stairPath(chords));
  const floor = to - from;
  const shown = swing > 0;
  const done = isWhole(view);

  // One unit is the same length across, up and in both graphs, so a turned step keeps its size.
  const narrow = width < 480;
  const left = from - 0.4;
  const [head, middle, foot] = [22, 34, 40];
  const unit = Math.min((width - 26) / (look.right - left), 590 / (look.high - look.low + look.tall));
  const start = (width + 14 - unit * (look.right - left)) / 2;
  const topEnd = head + unit * (look.high - look.low);
  const lowStart = topEnd + middle;
  const base = lowStart + unit * look.tall;
  const height = base + foot;
  const sx = (v: number) => start + (v - left) * unit;
  const sy = (v: number) => head + (look.high - v) * unit;
  const ly = (v: number) => base - v * unit;
  /** The rulers and level lines start here, whatever the width. */
  const edge = Math.min(26, sx(left));
  const line = (points: Point[], y = sy) => `M${points.map((p) => `${sx(p.x).toFixed(2)} ${y(p.y).toFixed(2)}`).join('L')}`;
  const raised = (points: Point[]) => points.map((p) => ({ x: p.x, y: p.y + lift }));

  const path = raised(chords);
  const smoothPath = raised(chordPath(curve, Infinity));
  const strips = smooth ? [] : Array.from({ length: n }, (_, k) => stripAt(curve, n, from + ((k + 0.5) * floor) / n));
  // The straightened path lies on top of the floor line, not over it.
  const straight = unfold(path, flat).map((q) => ({ x: q.x, y: q.y + (6 / unit) * flat }));
  const end = straight[straight.length - 1];
  const stairway = unfold(stairPath(path), flat);
  /** The same area rule for the stairs: one bar for each step, as wide as the step is now. */
  const stairTops = strips.map((s, k) => {
    const [at, next] = [stairway[2 * k].x, stairway[2 * k + 2].x];
    return `V${ly(((s.to - s.from) * (1 + Math.abs(s.slope))) / (next - at))}H${sx(next)}`;
  }).join('');
  // The lower graph belongs to the path as it lies now, so each bar stays below its piece.
  const tops = smooth ? chordPath(curve, Infinity).map((q, i) => ({ x: straight[i].x, ...barAt(curve.slope(q.x), flat) })) : [];
  const graph = tops.map(({ x: at, top }) => ({ x: at, y: Math.min(LONG, top) }));
  const floorPart = tops.map(({ x: at, floor: y }) => ({ x: at, y }));
  const stretchGraph = smooth ? graph : chordPath(curve, Infinity).map((q) => ({ x: q.x, y: Math.min(LONG, stripAt(curve, Infinity, q.x).stretch) }));
  const selected = strips.findIndex((s) => s.from === strip.from);
  const shade = (k: number) => (k === selected && !halve ? 0.75 : k % 2 ? 0.45 : 0.28);

  // The long side first turns upright about P, then goes straight down to the lower graph.
  const long = Math.min(LONG, strip.stretch);
  const upright = strip.slope < 0 ? -Math.PI / 2 : Math.PI / 2;
  const tilt = Math.atan(strip.slope);
  const angle = tilt + (upright - tilt) * Math.min(1, swing * 2);
  const drop = Math.max(0, swing * 2 - 1);
  const here = carry(path, straight, strip.x);
  const p = { x: sx(here.x), y: sy(here.y) };
  const side = (turn: number, y: number) => {
    const [dx, dy] = [(Math.cos(turn) * long * unit) / 2, (Math.sin(turn) * long * unit) / 2];
    return `M${p.x - dx} ${y + dy}L${p.x + dx} ${y - dy}`;
  };
  const rodY = p.y + (ly(long / 2) - p.y) * drop;
  const triangle = !ask && !halve && flat === 0;
  const halfRise = (strip.slope * unit) / 2;
  const runY = p.y + halfRise;
  const rises = Math.abs(strip.slope) * unit > 15 && Math.abs(strip.slope) < LONG;

  // The long side's size stands outside the triangle, and not on the floor line.
  const longSideY = strip.slope < 0 ? p.y + 24 : Math.max(head + 12, p.y - 16);
  // The rise's size moves off the floor line too, to the side where the curve does not go.
  const clear = (y: number, other: number) => (y > sy(0) - 6 && y < sy(0) + 16 ? other : y);
  const riseY = clear(clamp(p.y + 4, head + 12, topEnd), sy(0) + (strip.slope < 0 ? -7 : 17));
  const runLabelY = clear(runY + ((strip.slope < 0) === (Math.abs(halfRise) > 22) ? 16 : -8), Math.max(runY, sy(0)) + 17);

  const press = () => {
    if (halve) return change({ n: STOPS[STOPS.indexOf(n) + 1] ?? 1, flat: 0 });
    if (swing === 1 && !done) return change({ seen: whole(id) });
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    change({ swing: still ? 1 : 0.001, swinging: !still, flat: 0, ask: false, stairs: false, ...(ask && { guess: x }) });
  };

  const handlePointer = (event: React.PointerEvent<SVGSVGElement>) => {
    if (event.type === 'pointerdown') event.currentTarget.setPointerCapture(event.pointerId);
    else if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const rect = event.currentTarget.getBoundingClientRect();
    // On a straightened path, the pointer picks the piece that lies there now.
    const at = carry(straight, path, left + (((event.clientX - rect.left) / rect.width) * width - start) / unit).x;
    // A hundredth of the floor is one step, so special places can be reached exactly.
    change({ x: from + (floor * Math.round(clamp((at - from) / floor, 0, 1) * 100)) / 100 });
  };

  const range = String.raw`\int_{${from}}^{${id === 'wave' ? String.raw`2\pi` : to}}`;
  const total = smooth
    ? String.raw`\begin{aligned}&${range}\sqrt{1+f'(x)^2}\,dx\\[2pt]&\quad=${range}${look.stretch}\,dx\approx ${formatNum(length, 3)}\end{aligned}`
    : String.raw`\text{${n} ${n === 1 ? 'chord' : 'chords'}}:\; ${formatNum(length, 3)}`;
  const count = smooth ? 'curve' : String(n);
  const places = smooth ? 100 : n - 1;
  const place = Math.round(smooth ? ((x - from) / floor) * 100 : ((strip.from - from) / floor) * n);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose a curve">
            {(Object.keys(CURVES) as CurveId[]).map((key) => (
              <button
                key={key}
                type="button"
                className={`btn btn-sm ${id === key ? 'is-selected' : ''}`}
                aria-pressed={id === key}
                onClick={() => {
                  setView(OPENING[key]);
                  setPrompt('');
                }}
              >
                {LOOK[key].label}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-sm btn-primary" disabled={swinging} onClick={press}>
            {halve ? (smooth ? 'Start again' : 'Halve the strips') : ask ? 'Check my place' : swing === 1 ? (done ? 'Draw it again' : 'Fill in the rest') : 'Swing the long side'}
          </button>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            style={{ aspectRatio: `${width} / ${height}`, fontFamily: 'var(--font-sans)', fontSize: narrow ? 11 : 13, fontWeight: 600, cursor: 'ew-resize', touchAction: 'pan-y' }}
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={`Above, ${formula} with ${smooth ? 'the curve itself' : `${n} ${n === 1 ? 'chord' : 'chords'}`}. Below, on the same floor, the length above each unit of floor. ${ask || !shown ? 'The lower graph is still empty.' : `At x = ${formatNum(strip.x)} it is ${strip.stretch === Infinity ? 'without end' : formatNum(strip.stretch)}. ${done ? `The length is ${formatNum(length)}.` : 'The rest is still empty.'}`}`}
            onPointerDown={handlePointer}
            onPointerMove={handlePointer}
          >
            <defs>
              <clipPath id="arc-top"><rect width={width} height={topEnd + 6} /></clipPath>
              <clipPath id="arc-low"><rect y={lowStart} width={width} height={height - lowStart} /></clipPath>
              {seen && !done && <clipPath id="arc-seen"><rect x={sx(seen[0])} width={(seen[1] - seen[0]) * unit} height={height} /></clipPath>}
            </defs>
            <rect width={width} height={height} fill="transparent" />
            <g pointerEvents="none" fill="none">
              <g stroke="var(--math-grid-major)">
                {[-1, 1, 2, 3].filter((v) => v >= look.low && v <= look.high).map((v) => <path key={v} d={`M${edge} ${sy(v)}H${width}`} />)}
                {[1, 2, 3].filter((v) => v <= look.tall).map((v) => <path key={v} d={`M${edge} ${ly(v)}H${width}`} />)}
                {look.ticks.map(([v]) => <path key={v} d={`M${sx(v)} ${head}V${topEnd}M${sx(v)} ${lowStart}V${base}`} />)}
              </g>
              <path d={`M${edge} ${sy(0)}H${width}M${edge} ${base}H${width}`} stroke="var(--math-axis)" strokeWidth={1.2} />
              <path d={`M${sx(from)} ${sy(0)}H${sx(to)}M${sx(from)} ${base}H${sx(to)}`} stroke={FLOOR} strokeWidth={4} />

              {/* Lower graph: the floor's own 1, and the extra above it. */}
              {seen && (
                <g clipPath="url(#arc-low)">
                  <g clipPath={done ? undefined : 'url(#arc-seen)'}>
                    {smooth ? (
                      <>
                        <path d={`${line(floorPart, ly)}V${base}H${sx(from)}Z`} fill={FLOOR} opacity={0.3} />
                        <path d={`${line(graph, ly)}L${line([...floorPart].reverse(), ly).slice(1)}Z`} fill={LONG_SIDE} opacity={0.36} />
                      </>
                    ) : strips.map((s, k) => {
                      if (s.to < seen[0] + 1e-6 || s.from > seen[1] - 1e-6) return null;
                      const bar = barAt(s.slope, flat);
                      const [at, wide] = [sx(straight[k].x), (straight[k + 1].x - straight[k].x) * unit];
                      return (
                        <g key={k} opacity={shade(k)}>
                          <rect x={at} y={ly(bar.floor)} width={wide} height={bar.floor * unit} fill={FLOOR} />
                          <rect x={at} y={ly(bar.top)} width={wide} height={(bar.top - bar.floor) * unit} fill={LONG_SIDE} />
                        </g>
                      );
                    })}
                    {stairs && <path d={`M${sx(from)} ${base}${stairTops}V${base}`} stroke={GUESS} strokeWidth={1.5} strokeDasharray="5 3" />}
                    {(smooth || (done && flat === 0)) && <path d={line(stretchGraph, ly)} stroke={LONG_SIDE} strokeWidth={smooth ? 3 : 1.4} />}
                    <path d={`M${sx(from)} ${ly(1)}H${sx(end.x)}`} stroke={FLOOR} strokeWidth={1.5} />
                  </g>
                </g>
              )}
              {flat > 0 && <path d={`M${sx(end.x)} ${sy(end.y)}V${base}`} stroke={LONG_SIDE} strokeWidth={1.6} strokeDasharray="5 4" />}
              {guess !== null && flat === 0 && <path d={`M${sx(guess)} ${lowStart}V${base}`} stroke={GUESS} strokeWidth={1.6} strokeDasharray="5 4" />}

              {/* Upper picture: the curve, its chords and the step that runs 1. */}
              <g clipPath="url(#arc-top)">
                {id === 'chain' && smooth && done && <path d={`${line(smoothPath)}V${sy(0)}H${sx(from)}Z`} fill={LONG_SIDE} opacity={flat > 0 ? 0.1 : 0.2} />}
                <path d={line(smoothPath)} stroke={CURVE} strokeWidth={3} opacity={flat > 0 ? 0.35 : 1} />
                {halve && !smooth && n > 1 && flat === 0 && path.slice(1).map((q, i) => i % 2 === 1 && (
                  <path key={i} d={`${line([path[i - 1], path[i], q])}Z`} fill={LONG_SIDE} fillOpacity={0.25} stroke="var(--text-muted)" strokeWidth={1.2} />
                ))}
                {triangle && (
                  <g>
                    {!smooth && <path d={`M${sx(strip.from)} ${sy(0)}V${sy(curve.f(strip.from) + lift)}M${sx(strip.to)} ${sy(0)}V${sy(curve.f(strip.to) + lift)}`} stroke={HERE} strokeWidth={1} opacity={0.6} />}
                    {strip.stretch < LONG && (
                      <>
                        <path d={`M${p.x - unit / 2} ${runY}h${unit}V${p.y - halfRise}Z`} fill={LONG_SIDE} opacity={0.12} />
                        <path d={`M${p.x - unit / 2} ${runY}h${unit}`} stroke={FLOOR} strokeWidth={3.5} />
                        <path d={`M${p.x + unit / 2} ${runY}V${p.y - halfRise}`} stroke={RISE} strokeWidth={3.5} />
                      </>
                    )}
                    <path d={side(tilt, p.y)} stroke={LONG_SIDE} strokeWidth={3} />
                  </g>
                )}
                {smooth && flat > 0 && <path d={line(straight)} stroke={LONG_SIDE} strokeWidth={5} />}
                {!smooth && straight.slice(1).map((q, i) => (
                  <path key={i} d={line([straight[i], q])} stroke={LONG_SIDE} strokeWidth={!halve && i === selected ? 6 : 3} strokeOpacity={!halve && i === selected ? 1 : i % 2 ? 0.45 : 0.75} />
                ))}
                {!smooth && n <= 16 && straight.map((q, i) => <circle key={i} cx={sx(q.x)} cy={sy(q.y)} r={2.6} fill={LONG_SIDE} />)}
                {stairs && <path d={line(stairway.map((q) => ({ x: q.x, y: q.y - 0.18 * flat })))} stroke={GUESS} strokeWidth={2} strokeDasharray="5 3" />}
              </g>

              {/* P, straight above its bar. */}
              {!halve && <path d={`M${p.x} ${p.y}V${base}`} stroke={HERE} strokeWidth={1.4} strokeDasharray={shown ? undefined : '2 4'} opacity={0.8} />}
              {triangle && shown && swing < 1 && (
                <>
                  <path d={side(angle, rodY)} stroke="var(--math-canvas-bg)" strokeWidth={9} />
                  <path d={side(angle, rodY)} stroke={LONG_SIDE} strokeWidth={5} />
                </>
              )}
              {seen && !halve && <path clipPath="url(#arc-low)" d={`M${p.x} ${base}V${ly(Math.min(LONG, barAt(strip.slope, flat).top))}`} stroke={LONG_SIDE} strokeWidth={5} />}
              {!halve && (
                <>
                  <circle cx={p.x} cy={p.y} r={narrow ? 7 : 9} fill={HERE} stroke="var(--math-handle-ring)" strokeWidth={2} />
                  <text x={p.x} y={p.y + (narrow ? 3.5 : 4)} textAnchor="middle" fontSize={narrow ? 10 : 11} fill="var(--math-handle-label)">P</text>
                </>
              )}

              <g style={HALO} fill="var(--math-axis-label)">
                <text x={8} y={15} fill={CURVE}>{formula}</text>
                <text x={8} y={topEnd + 23} fill={LONG_SIDE}>length above 1 unit of floor</text>
                {[-1, 1, 2, 3].filter((v) => v >= look.low && v <= look.high).map((v) => <text key={v} x={edge - 6} y={sy(v) + 4} textAnchor="end">{v < 0 ? '−1' : v}</text>)}
                {[1, 2, 3].filter((v) => v <= look.tall).map((v) => <text key={v} x={edge - 6} y={ly(v) + 4} textAnchor="end">{v}</text>)}
                <g textAnchor="middle">
                  {look.ticks.map(([v, name]) => <text key={v} x={sx(v)} y={base + 17}>{name}</text>)}
                  {!halve && <text x={clamp(p.x, 34, width - (flat > 0 ? 50 : 34))} y={base + 33} fill={HERE}>{flat > 0 ? 'from ' : ''}x = {signed(strip.x)}</text>}
                  {triangle && !swinging && strip.stretch < LONG && (
                    <>
                      <text x={p.x + unit / 4} y={runLabelY} fill={FLOOR}>1</text>
                      {rises && <text x={p.x + unit / 2 + 7} y={riseY} textAnchor="start" fill={RISE}>{signed(strip.slope)}</text>}
                      <text
                        x={p.x - 10}
                        y={clear(longSideY, sy(0) + 17)}
                        textAnchor="end"
                        fill={LONG_SIDE}
                      >
                        {formatNum(strip.stretch)}
                      </text>
                    </>
                  )}
                </g>
                {done && flat === 0 && (
                  <>
                    <text x={sx(to) + 9} y={ly(0.5) + 4} fill={FLOOR}>floor {formatNum(floor)}</text>
                    <text x={sx(to) + 9} y={ly(1) - 9} fill={LONG_SIDE}>extra {formatNum(length - floor)}</text>
                    {stairs && <text x={sx(to) + 9} y={ly(2.6)} fill={GUESS}>stairs {formatNum(stairLength)}</text>}
                  </>
                )}
                {flat === 1 && (
                  <>
                    <text x={sx(end.x) - 7} y={sy(0) - 18} textAnchor="end" fill={LONG_SIDE}>length {formatNum(length)}</text>
                    <text x={sx(end.x) - 7} y={ly(1) - 9} textAnchor="end" fill={LONG_SIDE}>area {formatNum(length)} × 1</text>
                    {stairs && <text x={sx(from + stairLength)} y={sy(-0.18) + 17} textAnchor="end" fill={GUESS}>stairs {formatNum(stairLength)}</text>}
                  </>
                )}
              </g>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span>{halve ? 'Each halving puts two chords in place of one.' : flat > 0 ? 'P marks the same piece above and below. The straight path and its bars end at the same place.' : 'Drag P along the curve. Both pictures use the same unit, across and up.'}</span>
          {id === 'parabola' && !halve && (
            <button type="button" className={`btn btn-sm ${stairs ? 'is-selected' : ''}`} aria-pressed={stairs} onClick={() => change({ stairs: !stairs, n: 2, flat: 0, swing: 1, swinging: false, seen: whole(id) })}>
              Compare with stairs
            </button>
          )}
        </div>

        <div className="viz-controls-row">
          {!ask && <label className="control-field">
            <div className="control-label-row">
              <span>Strips of floor</span>
              <span className="mono-val">{count}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={STOPS.length - (stairs ? 2 : 1)}
              value={STOPS.indexOf(n)}
              aria-valuetext={smooth ? 'the curve itself' : `${n} strips`}
              onChange={(e) => change({ n: STOPS[Number(e.target.value)] })}
            />
          </label>}
          {!halve && (
            <label className="control-field">
              <div className="control-label-row">
                <span>Position of P</span>
                <span className="mono-val">{signed(strip.x)}</span>
              </div>
              <input
                className="range-slider"
                type="range"
                min={0}
                max={places}
                disabled={places === 0}
                value={place}
                aria-valuetext={`x = ${formatNum(strip.x)}`}
                onChange={(e) => change({ x: from + (floor * (Number(e.target.value) + (smooth ? 0 : 0.5))) / (smooth ? 100 : n) })}
              />
            </label>
          )}
          {done && (
            <label className="control-field">
              <div className="control-label-row">
                <span>Straighten the path</span>
                <span className="mono-val">{formatNum(flat * 100, 0)}%</span>
              </div>
              <input className="range-slider" type="range" min={0} max={100} step={5} value={Math.round(flat * 100)} onChange={(e) => change({ flat: Number(e.target.value) / 100 })} />
            </label>
          )}
          {id === 'wave' && seen && (
            <label className="control-field">
              <div className="control-label-row">
                <span>Lift the wave</span>
                <span className="mono-val">{formatNum(lift, 1)}</span>
              </div>
              <input className="range-slider" type="range" min={0} max={1} step={0.1} value={lift} onChange={(e) => change({ lift: Number(e.target.value), flat: 0 })} />
            </label>
          )}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Length above Each Unit of Floor</h2>
        </div>

        {!ask && (!halve || done) && (
          <div className="math-readout-box">
            {!halve && (
              <div>
                {smooth && <>√(<span style={{ color: FLOOR }}>1</span>² + <span style={{ color: RISE }}>f′(x)</span>²) = </>}
                {strip.stretch === Infinity ? 'no end' : (
                  <span style={{ whiteSpace: 'nowrap' }}>√(<span style={{ color: FLOOR }}>1</span>² + <span style={{ color: RISE }}>{squared(strip.slope)}</span>) = <strong style={{ color: LONG_SIDE }}>{formatNum(strip.stretch)}</strong></span>
                )}
              </div>
            )}
            {done && <MathTex tex={total} />}
          </div>
        )}

        <div className="insight-callout">{explain(view, length)}</div>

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
                  setView(item.view);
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

export default ArcLengthPolygonalViz;
