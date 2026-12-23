import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { buildTicks, clamp, formatNum } from '../shared/plot';
import { analyzeChord, CURVES, isLastTouch, signChanges, touchesAt, type Chord, type CurveId, type Stop } from './math';

const INPUT = 'var(--math-secant)';
const SLOPE = 'var(--math-tangent)';
const CURVE = 'var(--math-curve)';
const GAP = 'var(--math-area)';
const C_COLOR = 'var(--math-parameter)';
const GUESS = 'var(--math-axis)';
const LABEL = 'var(--math-axis-label)';
const RING = { stroke: 'var(--math-handle-ring)', strokeWidth: 2 };
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 4, strokeLinejoin: 'round' } as const;

const LEFT = 34;
const RIGHT = 48; // holds the grip beside the chord
const TOP = 26;
const RAIL = 74; // the x-axis between the two graphs, and the lower title
const BOTTOM = 16;
const MIN_WIDTH = 0.8;

interface View {
  curve: CurveId;
  a: number;
  b: number;
  /** How far the chord has been slid up. */
  k: number;
  /** The x of every stop touched so far on this chord. Only these are marked. */
  seen: number[];
  guess: number | null;
  rise: number;
  /** The second graph is shown, with the chord taken away. */
  leveled: boolean;
}

const SCENES: Array<{ curve: CurveId; a: number; b: number; guess: number | null; title: string; description: string }> = [
  {
    curve: 'cubic',
    a: -2.2,
    b: 2,
    guess: -0.1,
    title: 'Where will the chord leave?',
    description: 'Slide the chord up or down without turning it. Where does it touch the graph for the last time? Put the ? there first.',
  },
  {
    curve: 'parabola',
    a: -1.4,
    b: 2.2,
    guess: -0.8,
    title: 'Is it ever halfway?',
    description: 'Move the ? to your guess for the parabola and slide the chord down. Then move a and b. Does your rule still work?',
  },
  {
    curve: 'drive',
    a: 0,
    b: 3,
    guess: 1.5,
    title: 'What did the speedometer show?',
    description: 'A car goes 180 km in 3 hours, so it averages 60 km/h. Must the speedometer show exactly 60 at some moment? Put the ? on the time you expect.',
  },
  {
    curve: 'tent',
    a: -1.8,
    b: 1.8,
    guess: null,
    title: 'Slide it off a corner',
    description: 'The chord is level. Will the graph have slope 0 at the place where the chord leaves?',
  },
  {
    curve: 'bounce',
    a: -1.5,
    b: 1.5,
    guess: null,
    title: 'Do corners rule out a match?',
    description: 'This graph has two corners, so the theorem makes no promise. Is there still a point with the slope of the chord? Slide down slowly.',
  },
  {
    curve: 'level',
    a: -2,
    b: 2,
    guess: null,
    title: 'What if every tangent is level?',
    description: 'Every tangent here has slope 0. Drag the right end up. Can you tilt the chord and keep every tangent level?',
  },
];

const open = ({ curve, a, b, guess }: (typeof SCENES)[number]): View => ({ curve, a, b, guess, k: 0, seen: [], rise: 0, leveled: false });

const round = (value: number, step: number) => Math.round(value / step) / Math.round(1 / step);
const minus = (text: string) => text.replace('-', '−');
const num = (value: number, digits = 2) => minus(formatNum(value, digits));
const list = (stops: Stop[]) => stops.map((stop) => num(stop.x)).join(' and ');

function explain(view: View, chord: Chord, touched: Stop[], more: boolean): string {
  const { k, leveled } = view;
  const { slope, stops, top, bottom, straight, cornersInside } = chord;
  const drive = view.curve === 'drive';
  if (straight) {
    if (view.curve === 'level') return 'Every tangent is level and so is the chord. Drag the right end up and look for a tangent that tilts.';
    return 'With no corner between a and b, this piece is straight. The chord is the graph itself, so every point between a and b has the slope of the chord.';
  }
  if (touched.length > 0) {
    const [first] = touched;
    const last = isLastTouch(chord, k);
    const other = more ? ' Is this the only c? Slide the other way.' : '';
    if (first.sides) {
      const [before, after] = first.sides.map((side) => num(side));
      const touch = last ? 'The last touch is at a corner.' : 'The chord touches a corner here, but it still crosses the graph elsewhere. Keep sliding to reach the last touch.';
      const jump = `${touch} At this corner the slope jumps from ${before} to ${after} and skips ${num(slope)}, the slope of the chord.`;
      if (stops.every((stop) => stop.sides)) return `${jump} No point between a and b has that slope. f is not differentiable at the corner, so the theorem made no promise.`;
      return more ? `${jump} But the chord can also touch this graph smoothly. Slide slowly, up and down, and find that place.` : jump;
    }
    if (cornersInside.length > 0) return `At x = ${list(touched)} the graph has the slope of the chord, although there is a corner between a and b. No promise does not mean no match.`;
    if (leveled) return `What is left starts at 0 and ends at 0, so it must turn somewhere between. At a smooth top or bottom its tangent is level. This level case is Rolle’s theorem. Put the chord back, and level becomes parallel to the chord: that is the Mean Value Theorem.${other}`;
    if (drive) return `At ${num(first.x)} hours the two cars are side by side at the same speed. The speedometer shows ${num(slope, 1)} km/h, the average for the trip. Before this the car was slower, and after it the car is faster.`;
    if (view.curve === 'level') return `The chord now has slope ${num(slope)}, and so does the tangent at c. The end cannot rise unless some tangent tilts. So if every tangent is level, the graph is flat: f is constant.`;
    const closed = `${last ? 'This is the last touch. ' : ''}The two crossings have closed on one point, so the chord has become the tangent at c = ${list(touched)}.`;
    if (view.curve === 'parabola') {
      const moved = SCENES.every((scene) => scene.a !== view.a || scene.b !== view.b);
      return `${closed} ${moved ? 'For a parabola, c is always halfway between a and b.' : 'Here c is halfway between a and b. Move a and b: does it stay halfway?'}`;
    }
    return `${closed}${other || ' Why must this happen? Press “Take away the chord”.'}`;
  }
  if (k > top || k < bottom) {
    if ((k > 0 ? top : bottom) === 0) return 'In this direction the chord leaves at its two ends at once. Slide it the other way.';
    return 'The chord has left the graph. Slide it back to the last touch.';
  }
  if (view.curve === 'level' && k === 0) return 'The right end is higher, so the chord tilts. Slide the chord down to find a tangent with the same tilt.';
  if (leveled && k === 0) return `${Math.abs(slope) < 1e-9 ? 'The chord was already level, so nothing tilts' : 'The tilt of the chord is gone'}, and every vertical distance is the same as before. Both ends are now at height 0. Slide the level line to a top or a bottom.`;
  if (k === 0) return drive ? `Read the dashed line as a second car that drives a steady ${num(slope, 1)} km/h between the same two points. Slide it down: now it starts farther back.` : 'The dashed chord joins the two ends. Its slope is the average slope of the graph. Drag the ↕ handle and keep that slope.';
  return 'The chord still crosses the graph. Keep sliding and watch the crossings close on each other.';
}

export function MeanValueTheoremViz() {
  const [view, setView] = useState<View>(() => open(SCENES[0]));
  const [width, setWidth] = useState(680);
  // 0 shows the lower graph still tilted like the upper one, 1 shows it with the chord level.
  const [turn, setTurn] = useState(1);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef<string | null>(null);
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

  useEffect(() => {
    if (!view.leveled || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTurn(1);
      return;
    }
    setTurn(0);
    let start: number | null = null;
    let frame = requestAnimationFrame(function step(now) {
      start ??= now;
      const t = clamp((now - start - 500) / 1400, 0, 1);
      setTurn(t * t * (3 - 2 * t));
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [view.leveled]);

  const { a, b, k, guess, rise, leveled } = view;
  const curve = CURVES[view.curve];
  const { reach, heights, gaps, step, aspect } = curve;
  const chord = analyzeChord(curve, a, b, rise);
  const { stops, top, bottom, gap } = chord;
  const f = (x: number) => curve.f(x, rise);
  const isLevelScene = view.curve === 'level';
  const drive = view.curve === 'drive';
  const touched = touchesAt(chord, k);
  const shown = stops.filter((stop) => touched.includes(stop) || view.seen.includes(stop.x));
  const matches = stops.filter((stop) => !stop.sides);
  const found = shown.filter((stop) => !stop.sides);
  const margin = drive ? 12 : 0.24;
  const kMin = Math.floor((bottom - margin) / step) * step;
  const kMax = Math.ceil((top + margin) / step) * step;

  const phone = width < 480;
  const font = phone ? 11 : 13;
  const span = reach[1] - reach[0];
  const unit = Math.min(width - LEFT - RIGHT - 16, 400, aspect === 1 ? 86 * span : Infinity) / span;
  const unitY = unit * aspect;
  const startX = (width - unit * span + LEFT - RIGHT) / 2;
  const topEnd = TOP + (heights[1] - heights[0]) * unitY;
  const rail = topEnd + 14;
  const lowTop = topEnd + RAIL;
  const lowEnd = lowTop + (gaps[1] - gaps[0]) * unitY;
  const height = leveled ? lowEnd + BOTTOM : topEnd + 50;
  const sx = (x: number) => startX + (x - reach[0]) * unit;
  const sy = (y: number) => TOP + (heights[1] - y) * unitY;
  const gy = (y: number) => lowTop + (gaps[1] - y) * unitY;
  const [left, right] = [sx(reach[0]) - 8, sx(reach[1]) + 8];
  const gripX = sx(b) + 30;
  const gripEnd = b + 30 / unit;
  // The tilt that is still left while the chord turns level.
  const tilt = (x: number) => (1 - turn) * chord.slope * (x - (a + b) / 2);

  /** Slides the chord. It settles on the original chord and on every touch. A slider step must be able to leave one again. */
  const moveK = (to: number, within: number, leaving?: number) => {
    const near = [0, ...stops.map((stop) => stop.gap)].filter((stop) => stop !== leaving && Math.abs(stop - to) < within).sort((p, q) => Math.abs(p - to) - Math.abs(q - to));
    const next = near[0] ?? clamp(to, kMin, kMax);
    setView((prev) => ({ ...prev, k: next, seen: [...new Set([...prev.seen, ...touchesAt(chord, next).map((stop) => stop.x)])] }));
  };
  /** Moves an end. A chord that rests at its last touch stays there. The other marks belonged to the old chord. */
  const moveEnds = (change: Partial<Pick<View, 'a' | 'b' | 'rise'>>) =>
    setView((prev) => {
      const next = { ...prev, ...change };
      next.a = round(clamp(next.a, reach[0], next.b - MIN_WIDTH), 0.05);
      next.b = round(clamp(next.b, next.a + MIN_WIDTH, reach[1]), 0.05);
      const before = analyzeChord(curve, prev.a, prev.b, prev.rise);
      const after = analyzeChord(curve, next.a, next.b, next.rise);
      next.k = prev.k === 0 ? 0 : isLastTouch(before, prev.k) ? (prev.k > 0 ? after.top : after.bottom) : clamp(prev.k, after.bottom, after.top);
      next.seen = touchesAt(after, next.k).map((stop) => stop.x);
      if (next.guess !== null) next.guess = clamp(next.guess, next.a, next.b);
      return next;
    });
  const moveGuess = (to: number) => setView((prev) => ({ ...prev, guess: clamp(round(to, 0.05), a, b) }));
  const moveRise = (to: number) => moveEnds({ rise: clamp(round(to, 0.1), 0, 2) });

  const drag = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left - startX) / unit + reach[0];
    const y = event.clientY - rect.top;
    const target = dragging.current;
    const within = 6 / unitY;
    if (target === 'a') moveEnds({ a: x });
    else if (target === 'b') moveEnds({ b: x });
    else if (target === 'rise') moveRise(heights[1] - (y - TOP) / unitY - 0.4);
    else if (target === 'guess') moveGuess(x);
    else if (target === 'upper') moveK(heights[1] - (y - TOP) / unitY - chord.at(clamp(x, a, gripEnd)), within);
    else if (target === 'lower') moveK(gaps[1] - (y - lowTop) / unitY, within);
  };
  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    const target = (event.target as Element).closest('[data-drag]')?.getAttribute('data-drag');
    if (!target) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragging.current = target;
    drag(event);
  };

  const path = (from: number, to: number, y: (x: number) => number) => {
    // Every corner is a sample, so it stays sharp.
    const xs = [...Array.from({ length: 121 }, (_, i) => from + ((to - from) * i) / 120), ...curve.corners.filter((x) => from < x && x < to)].sort((p, q) => p - q);
    return `M${xs.map((x) => `${sx(x).toFixed(2)} ${y(x).toFixed(2)}`).join('L')}`;
  };
  /** From the upper graph down to its input, and on to the lower graph. It skips the labels between them. */
  const plumb = (x: number, low: number) => `M${sx(x)} ${sy(f(x))}V${rail}${leveled ? `M${sx(x)} ${lowTop - 8}V${gy(low)}` : ''}`;
  /** The region between the chord and the graph: plain above the chord, hatched below it. */
  const gapFill = (y: (x: number, gap: number) => number) =>
    [Math.max, Math.min].map((pick, i) => (
      <path
        key={i}
        d={`${path(a, b, (x) => y(x, pick(0, gap(x))))}L${sx(b)} ${y(b, 0)}L${sx(a)} ${y(a, 0)}Z`}
        fill={i ? `url(#${uid}-hatch)` : GAP}
        fillOpacity={i ? 0.6 : 0.17}
      />
    ));
  const smooth = touched.some((stop) => !stop.sides);
  const line = (target: 'upper' | 'lower', y: (x: number) => number) => (
    <g data-drag={target} style={{ cursor: 'ns-resize' }}>
      <line x1={sx(a)} x2={gripX} y1={y(a)} y2={y(gripEnd)} stroke="transparent" strokeWidth={24} />
      <line x1={sx(b)} x2={gripX} y1={y(b)} y2={y(gripEnd)} stroke={SLOPE} strokeWidth={1.4} strokeDasharray="2 3" />
      <line x1={sx(a)} x2={sx(b)} y1={y(a)} y2={y(b)} stroke={SLOPE} strokeWidth={smooth ? 3.2 : 2.4} strokeDasharray={smooth ? undefined : '8 5'} />
      <rect x={gripX - 18} y={y(gripEnd) - 22} width={36} height={44} fill="transparent" />
      <rect x={gripX - 9} y={y(gripEnd) - 13} width={18} height={26} rx={5} fill={SLOPE} {...RING} />
      <path d={`M${gripX - 4} ${y(gripEnd) - 4}l4 -4l4 4M${gripX - 4} ${y(gripEnd) + 4}l4 4l4 -4`} fill="none" stroke="var(--math-handle-label)" strokeWidth={2} />
    </g>
  );
  const mark = (stop: Stop, y: number) => <circle cx={sx(stop.x)} cy={y} r={5.5} fill={stop.sides ? 'var(--math-canvas-bg)' : SLOPE} stroke={stop.sides ? SLOPE : RING.stroke} strokeWidth={2.2} />;
  const crossings = touched.length > 0 || chord.straight || k === 0 ? [] : signChanges((x) => gap(x) - k, a, b);

  const more = found.length < matches.length;
  const hit = guess !== null && found.some((stop) => Math.abs(stop.x - guess) < span * 0.02);
  // A guess that misses may still sit on a match that is not found yet.
  const verdict = hit ? '✓' : more || found.length === 0 ? '?' : '×';
  const guessName = drive ? 'Your guess for the time' : 'Your guess for c';
  const slopeUnit = drive ? ' km/h' : '';
  const digits = drive ? 0 : 2;
  const noMatch = matches.length === 0 && shown.length > 0;

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Graph">
            {SCENES.map((scene) => (
              <button
                key={scene.curve}
                type="button"
                className={`btn btn-sm ${scene.curve === view.curve ? 'is-selected' : ''}`}
                aria-pressed={scene.curve === view.curve}
                onClick={() => setView(open(scene))}
              >
                {CURVES[scene.curve].label}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-sm btn-primary" onClick={() => setView({ ...view, leveled: !leveled })}>
            {leveled ? 'Put the chord back' : 'Take away the chord'}
          </button>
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
            aria-label={`Graph of f from ${num(a)} to ${num(b)} with its chord of slope ${num(chord.slope, digits)}${slopeUnit}, slid by ${num(k, digits)}. ${touched.length ? `It touches the graph at x = ${list(touched)}, ${smooth ? 'as a tangent' : 'at a corner'}.` : ''}${leveled ? ' Below, the same graph with the chord taken away starts and ends at height 0.' : ''}`}
          >
            <defs>
              <clipPath id={`${uid}-low`}>
                <rect x={0} y={lowTop - 15} width={width} height={lowEnd - lowTop + 30} />
              </clipPath>
              <pattern id={`${uid}-hatch`} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width={1.6} height={6} fill={GAP} />
              </pattern>
            </defs>

            <text x={8} y={17} fontWeight={600} fill="var(--text-primary)">{drive ? 'distance (km)' : 'f and its chord'}</text>

            <g stroke="var(--math-grid-major)">
              {buildTicks(...reach, 1).map((x) => (
                <g key={x}>
                  <line x1={sx(x)} x2={sx(x)} y1={TOP} y2={topEnd} />
                  {leveled && <line x1={sx(x)} x2={sx(x)} y1={lowTop} y2={lowEnd} />}
                </g>
              ))}
              {buildTicks(...heights, curve.tick).map((y) => (
                <line key={y} x1={left} x2={right} y1={sy(y)} y2={sy(y)} stroke={y === 0 ? 'var(--math-axis)' : undefined} />
              ))}
              {leveled && buildTicks(...gaps, curve.tick).map((y) => (
                <line key={y} x1={left} x2={right} y1={gy(y)} y2={gy(y)} stroke={y === 0 ? 'var(--math-axis)' : undefined} />
              ))}
            </g>
            <g fill={LABEL} fontSize={font - 1}>
              {buildTicks(...heights, curve.tick).map((y) => (
                <text key={y} x={left - 5} y={sy(y) + 4} textAnchor="end">{num(y, 0)}</text>
              ))}
              {leveled && buildTicks(...gaps, curve.tick).map((y) => (
                <text key={y} x={left - 5} y={gy(y) + 4} textAnchor="end">{num(y, 0)}</text>
              ))}
              {buildTicks(...reach, 1)
                .filter((x) => shown.every((stop) => Math.abs(sx(stop.x) - sx(x)) > 48))
                .map((x) => (
                  <text key={x} x={sx(x)} y={rail + 26} textAnchor="middle">{num(x, 0)}</text>
                ))}
              <text x={right + (drive ? 30 : 16)} y={rail + 4} textAnchor="middle">{drive ? 'hours' : 'x'}</text>
            </g>

            <g pointerEvents="none">
              {gapFill((x, value) => sy(chord.at(x) + value))}
              <path d={path(reach[0], reach[1], (x) => sy(f(x)))} fill="none" stroke={CURVE} strokeWidth={2} opacity={0.28} />
              {/* The interval, carried up to the two ends */}
              <line x1={sx(reach[0])} x2={sx(reach[1])} y1={rail} y2={rail} stroke="var(--math-axis)" />
              <line x1={sx(a)} x2={sx(b)} y1={rail} y2={rail} stroke={INPUT} strokeWidth={5} strokeLinecap="round" />
              {[a, b].map((x, i) => (
                <path key={i} d={plumb(x, tilt(x))} stroke={INPUT} strokeWidth={1.4} strokeDasharray="4 4" />
              ))}
              {k !== 0 && <line x1={sx(a)} x2={sx(b)} y1={sy(chord.at(a))} y2={sy(chord.at(b))} stroke={SLOPE} strokeWidth={1.6} strokeDasharray="8 5" opacity={0.55} />}
              <path d={path(a, b, (x) => sy(f(x)))} fill="none" stroke={CURVE} strokeWidth={3} strokeLinejoin="round" />
              {/* From each top or bottom to its input */}
              {shown.map((stop) => (
                <path key={stop.x} d={plumb(stop.x, stop.gap + tilt(stop.x))} stroke={C_COLOR} strokeWidth={1.6} strokeDasharray="4 4" />
              ))}
            </g>

            {leveled && (
              <>
                <text x={8} y={lowTop - 18} fontWeight={600} fill="var(--text-primary)" {...HALO}>{drive ? 'distance ahead of the steady car (km)' : 'what is left: f minus its chord'}</text>
                <g clipPath={`url(#${uid}-low)`}>
                  <g pointerEvents="none">
                    {gapFill((x, value) => gy(value + tilt(x)))}
                    {k !== 0 && <line x1={sx(a)} x2={sx(b)} y1={gy(tilt(a))} y2={gy(tilt(b))} stroke={SLOPE} strokeWidth={1.6} strokeDasharray="8 5" opacity={0.55} />}
                    <path d={path(a, b, (x) => gy(gap(x) + tilt(x)))} fill="none" stroke={GAP} strokeWidth={2.6} strokeDasharray="9 4" strokeLinejoin="round" />
                  </g>
                  {line('lower', (x) => gy(k + tilt(x)))}
                </g>
                <g pointerEvents="none">
                  {[a, b].map((x, i) => (
                    <circle key={i} cx={sx(x)} cy={gy(tilt(x))} r={5} fill={GAP} {...RING} />
                  ))}
                  {turn === 1 &&
                    shown.map((stop) => (
                      <g key={stop.x}>
                        <line x1={sx(stop.x)} x2={sx(stop.x)} y1={gy(0)} y2={gy(stop.gap)} stroke={GAP} strokeWidth={5} />
                        {mark(stop, gy(stop.gap))}
                        <text x={sx(stop.x) + 9} y={Math.abs(stop.gap) * unitY < 24 ? gy(stop.gap) + (stop.gap > 0 ? -9 : 20) : (gy(0) + gy(stop.gap)) / 2 + 4} fontWeight={700} fill={GAP} {...HALO}>{num(stop.gap, digits)}</text>
                      </g>
                    ))}
                </g>
              </>
            )}

            {line('upper', (x) => sy(chord.at(x) + k))}
            <g pointerEvents="none">
              {crossings.map((x) => (
                <circle key={x} cx={sx(x)} cy={sy(f(x))} r={4.5} fill={CURVE} {...RING} />
              ))}
              {shown.map((stop) => (
                <g key={stop.x}>
                  <line x1={sx(stop.x)} x2={sx(stop.x)} y1={sy(chord.at(stop.x))} y2={sy(f(stop.x))} stroke={GAP} strokeWidth={5} />
                  {/* The tangents that arrive at a corner from its two sides */}
                  {touched.includes(stop) && stop.sides?.map((side, i) => {
                    const reachX = 0.6 / Math.hypot(1, side);
                    return <line key={i} x1={sx(stop.x - reachX)} x2={sx(stop.x + reachX)} y1={sy(f(stop.x) - side * reachX)} y2={sy(f(stop.x) + side * reachX)} stroke={SLOPE} strokeWidth={1.8} strokeDasharray="3 4" />;
                  })}
                  {mark(stop, sy(f(stop.x)))}
                  <circle cx={sx(stop.x)} cy={rail} r={5.5} fill={C_COLOR} {...RING} />
                  <text x={sx(stop.x)} y={rail + 26} textAnchor="middle" fontWeight={700} fill={C_COLOR} {...HALO}>{`${stop.sides ? (drive ? 't' : 'x') : 'c'} = ${num(stop.x)}`}</text>
                </g>
              ))}
            </g>

            {guess !== null && (
              <g data-drag="guess" style={{ cursor: 'ew-resize' }}>
                <circle cx={sx(guess)} cy={rail} r={20} fill="transparent" />
                <path d={`M${sx(guess)} ${rail - 11}l11 11l-11 11l-11 -11z`} fill={hit ? C_COLOR : GUESS} {...RING} />
                <text x={sx(guess)} y={rail + 4} textAnchor="middle" fontSize={13} fontWeight={700} fill="var(--math-canvas-bg)">{verdict}</text>
              </g>
            )}
            {([['a', a], ['b', b]] as const).map(([name, x]) => {
              const fixed = isLevelScene && name === 'a';
              return (
                <g key={name} data-drag={fixed ? undefined : isLevelScene ? 'rise' : name} style={{ cursor: fixed ? undefined : isLevelScene ? 'ns-resize' : 'ew-resize' }}>
                  <circle cx={sx(x)} cy={sy(f(x))} r={name === 'a' ? 20 : 15} fill="transparent" />
                  <circle cx={sx(x)} cy={sy(f(x))} r={10} fill={CURVE} {...RING} />
                  <text x={sx(x)} y={sy(f(x)) + 4} textAnchor="middle" fontSize={12} fontWeight={700} fill="var(--math-handle-label)">{name}</text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="viz-legend">
          Drag ↕ to slide the chord. {isLevelScene ? 'Drag b up to tilt it.' : 'Drag a or b to choose another chord.'} Dashed line: the chord. Solid line: a tangent. Shaded: the graph is above its chord. Hatched: below.
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Slide the chord</span>
              <span className="mono-val">{num(k, digits)}</span>
            </div>
            <input className="range-slider" type="range" min={kMin} max={kMax} step={step} value={round(k, step)} onChange={(e) => moveK(Number(e.target.value), step * 0.75, k)} />
          </label>
          {guess !== null && (
            <label className="control-field">
              <div className="control-label-row">
                <span>{guessName}</span>
                <span className="mono-val">{num(guess)}</span>
              </div>
              <input className="range-slider" type="range" min={reach[0]} max={reach[1]} step={0.05} value={guess} onChange={(e) => moveGuess(Number(e.target.value))} />
            </label>
          )}
          {isLevelScene ? (
            <label className="control-field">
              <div className="control-label-row">
                <span>Lift the right end</span>
                <span className="mono-val">{num(rise, 1)}</span>
              </div>
              <input className="range-slider" type="range" min={0} max={2} step={0.1} value={rise} onChange={(e) => moveRise(Number(e.target.value))} />
            </label>
          ) : (
            ([['a', a], ['b', b]] as const).map(([name, x]) => (
              <label key={name} className="control-field">
                <div className="control-label-row">
                  <span>{name === 'a' ? 'Left' : 'Right'} end {name}</span>
                  <span className="mono-val">{num(x)}</span>
                </div>
                <input className="range-slider" type="range" min={reach[0]} max={reach[1]} step={0.05} value={x} onChange={(e) => moveEnds({ [name]: Number(e.target.value) })} />
              </label>
            ))
          )}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">The Last Touch Is a Tangent</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>{smooth ? (drive ? 'Speed at c' : 'Slope at c') : drive ? 'Average speed' : 'Slope of the chord'}</span>
            <MathTex tex={String.raw`${smooth ? "f'(c) = " : ''}\tfrac{f(b)-f(a)}{b-a} = ${formatNum(chord.slope, drive ? 1 : 2)}${drive && !smooth ? String.raw`\text{ km/h}` : ''}`} />
          </div>
          <div className="readout-row">
            <span>Is a match promised?</span>
            <strong>{chord.cornersInside.length ? `No: f has a corner at ${chord.cornersInside.map((x) => num(x, 0)).join(' and at ')}, so it is not differentiable there` : 'Yes: f is continuous on [a, b] and differentiable between a and b'}</strong>
          </div>
          <div className="readout-row">
            <span>Is there a match?</span>
            <strong>{chord.straight ? 'Every point' : found.length ? `Yes, at ${list(found)}` : noMatch ? 'No' : 'Slide to find out'}</strong>
          </div>
        </div>

        <div className="insight-callout" aria-live="polite">{explain(view, chord, touched, more)}</div>

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>Predict, then slide</h3>
          <div className="prompt-list">
            {SCENES.map((scene, i) => (
              <button key={scene.curve} type="button" className={`prompt-card ${scene.curve === view.curve ? 'is-active' : ''}`} onClick={() => setView(open(scene))}>
                <span className="prompt-title">{i + 1}. {scene.title}</span>
                <span className="prompt-desc">{scene.description}</span>
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}

export default MeanValueTheoremViz;
