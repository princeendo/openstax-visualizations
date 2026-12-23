import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { buildPolylinePath, buildTicks, clamp, createPlotTransform } from '../shared/plot';
import { boundFor, CUBIC, legsOf, LINE, nextLine, tidy, walkThrough, type Curve, type Strip } from './math';

const CURVE = 'var(--math-curve)';
const STEP = 'var(--math-secant)';
const AREA = 'var(--math-area)';
const STOP = 'var(--math-parameter)';
const LABEL = 'var(--math-axis-label)';
const RING = { stroke: 'var(--math-handle-ring)', strokeWidth: 2 };
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 4, strokeLinejoin: 'round' } as const;

const WIDTHS = [1, 0.5, 0.25, 0.1];
/** Height of the walk, shared by all its lanes. */
const LANES = 96;

interface Question {
  title: string;
  hint: string;
  curve: Curve;
  a: number;
  b: number;
  c?: number;
  goal: number;
  /** For a question about the strip width: the width at the start. The student goes to the thinnest one. */
  dx?: number;
  ask: string;
  /** A number is also marked on the walk. */
  choices: (number | string)[];
  right: number | string;
  result: string;
}

const QUESTIONS: Question[] = [
  {
    title: 'Below the axis, then above',
    hint: 'Step from 0 to 3.',
    curve: LINE, a: 0, b: 0, goal: 3,
    ask: 'From 0 to 3, the graph encloses half a square below the axis and 2 squares above it. Where does the walk end?',
    choices: [2.5, 2, 1.5], right: 1.5,
    result: 'From 0 to 3, the walk went 0.5 to the left and then 2 to the right, so it ended at 1.5. The number 2.5 is the length of the walk, not the place where it ends.',
  },
  {
    title: 'Above the axis, stepping left',
    hint: 'Step from 3 back to 2.',
    curve: LINE, a: 3, b: 3, goal: 2,
    ask: 'Between 2 and 3 the graph is above the axis, and the area is 1.5. Start at 3 and step left to 2. Where does the walk end?',
    choices: [1.5, -1.5], right: -1.5,
    result: 'From 3 to 2, it ended at −1.5. Every height is plus, but every step is minus, so every strip counts as minus.',
  },
  {
    title: 'Below the axis, stepping left',
    hint: 'Step from 1 back to 0.',
    curve: LINE, a: 1, b: 1, goal: 0,
    ask: 'Between 0 and 1 the graph is below the axis, and the area is 0.5. Start at 1 and step left to 0. Where does the walk end?',
    choices: [-0.5, 0.5], right: 0.5,
    result: 'From 1 to 0, it ended at +0.5. The heights are minus and the steps are minus, and minus times minus is plus.',
  },
  {
    title: 'Go too far, then come back',
    hint: 'Go from 0 to c = 4 first, then step back to 3.',
    curve: LINE, a: 0, b: 4, c: 4, goal: 3,
    ask: 'From 0 straight to 3, the walk ends at 1.5. This one went on to c = 4 and is now at 4. The area between 3 and 4 is 2.5. Step left to 3. Where does it end?',
    choices: [6.5, 4, 1.5], right: 1.5,
    result: 'It ended at 1.5 again. The strips from 3 to 4 were counted twice, once as plus and once as minus. Drag c anywhere: the end stays where it is.',
  },
  {
    title: 'Two equal halves',
    hint: 'A new curve, from −2 to 2.',
    curve: CUBIC, a: -2, b: -2, goal: 2,
    ask: 'From −2 to 2, each half of this curve encloses 2 squares. Where does the walk end?',
    choices: [4, 2, 0], right: 0,
    result: 'It ended at 0. The left half moves the walk right, and the right half moves it back by the same amount, strip for strip. The area is 4, but the integral is 0.',
  },
  {
    title: 'Thinner strips',
    hint: 'The left half of the curve, from −2 to 0.',
    curve: CUBIC, a: -2, b: 0, goal: 0, dx: 1,
    ask: 'The true area from −2 to 0 is 2 squares. With strips 1 wide, the walk ends at 2.25. What happens to the end with thinner strips?',
    choices: ['It stays at 2.25', 'It closes on 2', 'It goes toward 0'], right: 'It closes on 2',
    result: 'From −2 to 0, the walk ends at 2.25, then 2.063, 2.016 and 2.003. Each strip gets smaller, but there are more of them. The integral is the number that these ends close on: 2.',
  },
];

interface View {
  question: number;
  a: number;
  b: number;
  /** A stop on the way from a to b. */
  c: number | null;
  dx: number;
  guess: number | string | null;
  /** The student chose an answer and has reached the goal. */
  done: boolean;
  /** The sign cases the student has met, by `signCase`. */
  seen: number[];
}

/** `tidy` first, so that equal totals added in a different order also round the same way. */
const round = (value: number) => (Math.sign(value) * Math.round(tidy(Math.abs(value) * 1000))) / 1000 || 0;
const num = (value: number) => `${round(value)}`.replace('-', '−');
const signed = (value: number) => (round(value) > 0 ? `+${num(value)}` : num(value));
const signCase = ({ height, x0, x1 }: Strip) => (height < 0 ? 2 : 0) + (x1 < x0 ? 1 : 0);

const stopsOf = ({ a, b, c }: View) => (c === null ? [a, b] : [a, c, b]);

function settle(view: View): View {
  const { curve, a, goal, dx } = QUESTIONS[view.question];
  const thin = dx === undefined || view.dx === WIDTHS[WIDTHS.length - 1];
  return {
    ...view,
    done: view.done || (view.guess !== null && view.a === a && view.b === goal && thin),
    seen: [...new Set([...view.seen, ...walkThrough(curve, stopsOf(view), view.dx).map(signCase)])],
  };
}

const open = (question: number, seen: number[]): View => {
  const { a, b, c = null, dx = 0.5 } = QUESTIONS[question];
  return settle({ question, a, b, c, dx, guess: null, done: false, seen });
};

/** The rule for the sign waits until the student has tested a prediction. */
function describe({ height, x0, x1, p0, p1 }: Strip, done: boolean): string {
  const tall = num(Math.abs(height));
  const below = height < 0;
  const size = `The step is ${num(Math.abs(x1 - x0))} long and the strip is ${tall} tall, so this piece of the walk is ${tall} times as long as the step. A strip 1 tall would keep the length of the step. A taller one stretches it, and a shorter one shrinks it.`;
  if (!done) return `${size} Which way did the walk move? Look at the two arrows.`;
  return `${size} The step goes ${x1 < x0 ? 'left (−)' : 'right (+)'} and the graph is ${below ? 'below the axis (−)' : 'above the axis (+)'}, so the walk moves ${p1 < p0 ? 'left' : 'right'}. ${
    below ? 'A height below the axis also turns the step around, so the threads cross.' : 'A height above the axis keeps the direction of the step, so the threads do not cross.'
  }`;
}

function ruleNote({ a, b, c }: View): string | null {
  if (a === b && c === null) return null;
  if (c !== null && (c - a) * (c - b) > 0) {
    return `c is not between a and b, so the strips between c and ${Math.abs(c - a) < Math.abs(c - b) ? 'a' : 'b'} are walked twice, once each way. They cancel, and the end is the same as without c.`;
  }
  if (c !== null) return 'c is only a stop on the walk. Move it, and the end stays where it is.';
  if (b < a) return 'Swap a and b, and the walk keeps its place. Only the 0 moves to the other end, so the total changes sign.';
  return null;
}

export function DefiniteIntegralSignedViz() {
  const [view, setView] = useState(() => open(0, []));
  const [width, setWidth] = useState(700);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef<string | null>(null);
  const uid = useId();

  // Draw at the real size, so labels stay readable on a phone.
  useLayoutEffect(() => {
    const svg = svgRef.current!;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(svg);
    // A touch on a handle drags it; a touch anywhere else scrolls the page.
    const hold = (event: TouchEvent) => {
      if ((event.target as Element).closest('[data-drag]')) event.preventDefault();
    };
    svg.addEventListener('touchstart', hold, { passive: false });
    return () => {
      observer.disconnect();
      svg.removeEventListener('touchstart', hold);
    };
  }, []);

  const { a, b, c, dx, guess, done, seen } = view;
  const question = QUESTIONS[view.question];
  const { curve, goal } = question;
  const { f, F, range, heights, walk } = curve;
  const change = (patch: Partial<View>) => setView((prev) => settle({ ...prev, ...patch }));
  const load = (index: number) => setView(open(index, seen));

  const strips = walkThrough(curve, stopsOf(view), dx);
  const legs = legsOf(strips);
  const start = F(a);
  const last = strips.length ? strips[strips.length - 1] : null;
  const end = last ? last.p1 : start;
  const total = end - start;
  const exact = F(b) - start;

  // One unit has the same length on both axes and on the walk, so one square of area is one unit of walk.
  const unit = Math.min(88, width / 4.95);
  const half = width / unit / 2;
  const graphHeight = (heights[1] - heights[0]) * unit;
  const middle = (range[0] + range[1]) / 2;
  const plot = createPlotTransform({ xMin: middle - half, xMax: middle + half, yMin: heights[0], yMax: heights[1] }, width, graphHeight);
  const { toScreenX: sx, toScreenY: sy } = plot;
  const pMiddle = (walk[0] + walk[1]) / 2;
  const px = (p: number) => width / 2 + (p - pMiddle) * unit;
  const lanesTop = graphHeight + 46;
  const lane = Math.min(24, LANES / Math.max(1, legs.length));
  // Below the lanes there is a row each for the last product, the guess and the total.
  const ruler = lanesTop + LANES + 54;
  const height = ruler + 58;
  const axis = sy(0);

  const shade = (x: number) => 0.24 + (0.46 * (x - range[0])) / (range[1] - range[0]);
  /** The same strip has the same shade on the graph and in the walk. Hatching means that it counts as minus. */
  const piece = ({ x0, x1, p0, p1 }: Strip) => ({
    fill: p1 < p0 ? `url(#${uid}-minus)` : AREA,
    fillOpacity: shade((x0 + x1) / 2) + (p1 < p0 ? 0.25 : 0),
    stroke: AREA,
    strokeWidth: dx < 0.25 ? 0.5 : 1,
  });
  const box = (x0: number, x1: number, y0: number, y1: number) => ({
    x: Math.min(x0, x1), width: Math.abs(x1 - x0), y: Math.min(y0, y1), height: Math.abs(y1 - y0),
  });

  const moveTo = (which: string, x: number) => {
    const next = clamp(tidy(Math.round(x * 20) / 20), ...range);
    // b catches on the goal, so a drag can stop exactly there.
    if (which === 'b' || which === 'end') change({ b: Math.abs(next - goal) < 0.08 ? goal : next });
    else change({ [which]: next });
  };
  const drag = (event: PointerEvent<SVGSVGElement>) => {
    if (!dragging.current) return;
    const at = event.clientX - event.currentTarget.getBoundingClientRect().left;
    moveTo(dragging.current, dragging.current === 'end' ? boundFor(curve, pMiddle + (at - width / 2) / unit, b) : plot.toWorldX(at));
  };
  const grab = (event: PointerEvent<SVGSVGElement>) => {
    const target = (event.target as Element).closest('[data-drag]')?.getAttribute('data-drag');
    if (!target) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragging.current = target;
  };
  const onKey = (which: string, value: number) => (event: KeyboardEvent) => {
    const by = { ArrowRight: 0.1, ArrowUp: 0.1, ArrowLeft: -0.1, ArrowDown: -0.1, PageUp: dx, PageDown: -dx }[event.key];
    if (by === undefined && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    moveTo(which, by !== undefined ? value + by : range[event.key === 'Home' ? 0 : 1]);
  };

  const step = (dir: 1 | -1) => change({ b: clamp(nextLine(b, dx, dir), ...range) });
  const near = (x: number, y: number) => Math.abs(sx(x) - sx(y)) < 23;
  const handle = (name: 'a' | 'b' | 'c', x: number, lift: number) => (
    <g
      data-drag={name}
      role="slider"
      tabIndex={0}
      aria-label={{ a: 'a, where the walk starts', b: 'b, where the walk stops', c: 'c, a stop on the way' }[name]}
      aria-valuemin={range[0]}
      aria-valuemax={range[1]}
      aria-valuenow={x}
      aria-valuetext={`${name} = ${num(x)}, total ${num(total)}`}
      style={{ cursor: 'ew-resize' }}
      onKeyDown={onKey(name, x)}
    >
      {lift !== 0 && <line x1={sx(x)} x2={sx(x)} y1={axis} y2={axis + lift} stroke={name === 'c' ? STOP : STEP} strokeWidth={2} />}
      <circle cx={sx(x)} cy={axis + lift} r={lift ? 13 : 20} fill="transparent" />
      {name === 'c' ? (
        <rect x={sx(x) - 9} y={axis + lift - 9} width={18} height={18} fill={STOP} {...RING} transform={`rotate(45 ${sx(x)} ${axis + lift})`} />
      ) : (
        <circle cx={sx(x)} cy={axis + lift} r={11} fill={name === 'a' ? 'var(--math-canvas-bg)' : STEP} {...RING} stroke={name === 'a' ? STEP : RING.stroke} strokeWidth={2.5} />
      )}
      <text x={sx(x)} y={axis + lift + 4} textAnchor="middle" fontSize={13} fontWeight={700} fill={name === 'a' ? STEP : 'var(--math-canvas-bg)'}>
        {name}
      </text>
    </g>
  );
  const arrow = (x0: number, y0: number, x1: number, y1: number, color: string) => {
    const angle = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
    return (
      <g stroke={color} strokeWidth={3} fill="none">
        <line x1={x0} y1={y0} x2={x1} y2={y1} />
        <path d="M-8 -5L0 0L-8 5" transform={`translate(${x1} ${y1}) rotate(${angle})`} />
      </g>
    );
  };

  const mid = last && (last.x0 + last.x1) / 2;
  // The step label goes on the side of the axis that the strip does not use.
  const clear = last && last.height < 0 ? -1 : 1;
  const wide = last && Math.abs(sx(last.x1) - sx(last.x0)) >= 24;
  // The height label goes on the side that the curve leaves clear, unless it would be cut off there.
  const clearLeft = last && mid !== null && last.height > 0 === f(mid + 0.01) > f(mid);
  const heightSide = mid !== null && (clearLeft ? sx(mid) > 90 : sx(mid) > width - 90) ? 'end' : 'start';
  const lastLane = lanesTop + (legs.length - 1) * lane;
  // The total is written on the far side of 0, if there is room.
  const side = px(end) > width - 60 || (total < 0 && px(end) > 62) ? -1 : 1;
  const samples = Array.from({ length: 161 }, (_, i) => {
    const x = middle - half + (i / 160) * 2 * half;
    return { x, y: f(x) };
  });
  const current = last ? signCase(last) : -1;
  const hatch = `repeating-linear-gradient(135deg, ${AREA} 0 1.6px, transparent 1.6px 5px)`;
  const note = done && ruleNote(view);
  const todo =
    question.dx && a === question.a && b === goal
      ? 'Now make the strips thinner, down to 0.1. The strip width is below the picture.'
      : `Now move b to ${num(goal)}${a === question.a ? '' : `, with a at ${num(question.a)}`}. Use the step buttons, or drag b.`;

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div style={{ marginBottom: '0.75rem' }}>
          <p style={{ margin: '0 0 0.5rem' }}>
            <strong>Predict:</strong> {question.ask}
          </p>
          <div className="preset-pills" role="group" aria-label="Your prediction">
            {question.choices.map((choice) => (
              <button
                key={choice}
                type="button"
                className={`btn btn-sm ${guess === choice ? 'is-selected' : ''}`}
                aria-pressed={guess === choice}
                disabled={done}
                onClick={() => change({ guess: choice })}
              >
                {typeof choice === 'number' ? num(choice) : choice}
              </button>
            ))}
          </div>
          <p aria-live="polite" style={{ margin: '0.5rem 0 0', minHeight: '3em' }}>
            {done ? `${guess === question.right ? 'Correct.' : 'Not this time.'} ${question.result} ` : guess === null ? 'Choose one, then test it.' : todo}
            {done && view.question < QUESTIONS.length - 1 && (
              <button type="button" className="btn btn-sm" onClick={() => load(view.question + 1)}>
                Next question
              </button>
            )}
          </p>
        </div>

        <div className="viz-toolbar">
          <div className="preset-pills">
            <button type="button" className="btn btn-sm btn-primary" disabled={b <= range[0]} onClick={() => step(-1)}>
              ← Step left
            </button>
            <button type="button" className="btn btn-sm btn-primary" disabled={b >= range[1]} onClick={() => step(1)}>
              Step right →
            </button>
          </div>
          <div className="preset-pills">
            <button type="button" className="btn btn-sm" onClick={() => change({ a: b, b: a })}>
              Swap a and b
            </button>
            {/* On the cubic, a cut at c changes the strips and so the end */}
            {curve === LINE && (
              <button
                type="button"
                className={`btn btn-sm ${c === null ? '' : 'is-selected'}`}
                aria-pressed={c !== null}
                onClick={() => change({ c: c === null ? tidy(Math.round((a + b) * 10) / 20) : null })}
              >
                Stop at c
              </button>
            )}
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${width} ${height}`}
            style={{ aspectRatio: `${width} / ${height}`, touchAction: 'pan-y' }}
            fontSize={12}
            fontFamily="var(--font-sans)"
            role="group"
            aria-label={`Strips under a graph from a = ${num(a)}${c === null ? '' : ` through c = ${num(c)}`} to b = ${num(b)}. Below it, the strips are laid end to end as a walk on a number line from 0 to ${num(total)}.`}
            onPointerDown={grab}
            onPointerMove={drag}
            onPointerUp={() => (dragging.current = null)}
            onPointerCancel={() => (dragging.current = null)}
          >
            <defs>
              <pattern id={`${uid}-minus`} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width={2} height={5} fill={AREA} />
              </pattern>
              <clipPath id={`${uid}-graph`}>
                <rect width={width} height={graphHeight} />
              </clipPath>
            </defs>

            <g stroke="var(--math-grid-major)">
              {buildTicks(middle - half, middle + half, 1).map((x) => (
                <line key={x} x1={sx(x)} x2={sx(x)} y1={0} y2={graphHeight} />
              ))}
              {buildTicks(heights[0], heights[1], 1).map((y) => (
                <line key={y} x1={0} x2={width} y1={sy(y)} y2={sy(y)} />
              ))}
              <line x1={0} x2={width} y1={graphHeight} y2={graphHeight} />
              <path d={`M0 ${axis}H${width}M${sx(0)} 0V${graphHeight}`} stroke="var(--math-axis)" strokeWidth={1.5} />
            </g>

            {strips.map((strip, i) => (
              <rect key={i} {...box(sx(strip.x0), sx(strip.x1), axis, sy(strip.height))} {...piece(strip)} />
            ))}
            <path
              d={buildPolylinePath(samples, plot)}
              clipPath={`url(#${uid}-graph)`}
              fill="none"
              stroke={CURVE}
              strokeWidth="var(--math-curve-width)"
              style={{ filter: 'var(--math-glow)' }}
            />

            {/* The way walked so far, with one arrowhead for each step */}
            <g stroke={STEP} strokeWidth={3} fill="none">
              {strips.map(({ x0, x1 }, i) => (
                <g key={i}>
                  <line x1={sx(x0)} x2={sx(x1)} y1={axis} y2={axis} />
                  {Math.abs(x1 - x0) * unit > 13 && (
                    <path d={`M${sx((x0 + x1) / 2) - 3 * Math.sign(x1 - x0)} ${axis - 5}l${5 * Math.sign(x1 - x0)} 5l${-5 * Math.sign(x1 - x0)} 5`} strokeWidth={2} />
                  )}
                </g>
              ))}
            </g>
            {b !== goal && !done && (
              <circle cx={sx(goal)} cy={axis} r={11} fill="none" stroke={STEP} strokeWidth={1.8} strokeDasharray="4 3" />
            )}

            {/* The walk: each strip becomes a length, and each change of direction starts a new lane */}
            {legs.map((leg, i) => {
              const y = lanesTop + i * lane;
              const [from, to] = [px(leg[0].p0), px(leg[leg.length - 1].p1)];
              const beside = Math.max(from, to) + 62 < width;
              const inside = !beside && Math.abs(to - from) > 58;
              return (
                <g key={i}>
                  {leg.map((strip) => (
                    <rect key={strip.x0} {...box(px(strip.p0), px(strip.p1), y + 1, y + lane - 1)} {...piece(strip)} />
                  ))}
                  <text
                    x={inside ? (from + to) / 2 : beside ? Math.max(from, to) + 7 : Math.min(from, to) - 7}
                    y={y + lane / 2 + 4}
                    textAnchor={inside ? 'middle' : beside ? 'start' : 'end'}
                    fontWeight={700}
                    fill="var(--text-primary)"
                    {...HALO}
                  >
                    {to < from ? '← ' : ''}{signed((to - from) / unit)}{to > from ? ' →' : ''}
                  </text>
                </g>
              );
            })}
            <g stroke={AREA} strokeDasharray="3 3">
              <line x1={px(start)} x2={px(start)} y1={lanesTop - 6} y2={ruler} stroke={STEP} />
              {last && <line x1={px(end)} x2={px(end)} y1={lastLane + lane} y2={ruler} />}
            </g>

            {/* 0 moves with a, so the same strips always lie in the same place */}
            <g fill={LABEL} textAnchor="middle">
              <line x1={0} x2={width} y1={ruler} y2={ruler} stroke="var(--math-axis)" strokeWidth={1.5} />
              {buildTicks(Math.ceil(pMiddle - half - start), pMiddle + half - start, 1).map((tick) => {
                const x = px(start + tick);
                return (
                  <g key={tick}>
                    <line x1={x} x2={x} y1={ruler - 4} y2={ruler + 4} stroke="var(--math-axis)" />
                    {x > 8 && x < width - 8 && <text x={x} y={ruler + 31} fontWeight={Math.abs(tick) < 0.5 ? 700 : 400}>{num(tick)}</text>}
                  </g>
                );
              })}
            </g>
            <line x1={px(start)} x2={px(end)} y1={ruler} y2={ruler} stroke={AREA} strokeWidth={5} strokeDasharray={total < 0 ? '5 3' : undefined} />
            {typeof guess === 'number' && a === question.a && (
              // A guess can be outside the picture. Then an arrow points to it.
              <g stroke="var(--math-axis)" pointerEvents="none">
                <line x1={px(start + guess)} x2={px(start + guess)} y1={lanesTop + 4} y2={ruler} strokeWidth={2} strokeDasharray="6 4" />
                <text x={clamp(px(start + guess) + 5, 6, width - 6)} y={ruler - 30} textAnchor={px(start + guess) + 70 > width ? 'end' : 'start'} fill="var(--math-axis)" {...HALO}>
                  {px(start + guess) < 0 ? `← ${num(guess)} ` : ''}your guess{px(start + guess) > width ? ` ${num(guess)} →` : ''}
                </text>
              </g>
            )}

            {/* The last strip: its height, its step, and the threads down to its piece of the walk */}
            {last && mid !== null && (
              <g pointerEvents="none">
                <rect {...box(sx(last.x0), sx(last.x1), axis, sy(last.height))} fill="none" stroke={AREA} strokeWidth={2.4} />
                <rect {...box(px(last.p0), px(last.p1), lastLane + 1, lastLane + lane - 1)} fill="none" stroke={AREA} strokeWidth={2.4} />
                <g stroke={AREA} strokeWidth={1.4}>
                  <line x1={sx(last.x0)} y1={axis} x2={px(last.p0)} y2={lastLane} />
                  <line x1={sx(last.x1)} y1={axis} x2={px(last.p1)} y2={lastLane} />
                </g>
                <text x={clamp((px(last.p0) + px(last.p1)) / 2, 84, width - 84)} y={lastLane + lane + 16} textAnchor="middle" fontSize={13} fontWeight={700} fill={AREA} {...HALO}>
                  <tspan fill={STEP}>{num(last.x1 - last.x0)}</tspan> × <tspan fill={CURVE}>{last.height < 0 ? `(${num(last.height)})` : num(last.height)}</tspan> = {num(last.p1 - last.p0)}
                </text>
                {arrow(sx(mid), axis, sx(mid), sy(last.height), CURVE)}
                <text
                  x={sx(mid)}
                  y={sy(last.height) + (last.height < 0 ? 17 : -9)}
                  textAnchor={heightSide}
                  fontWeight={700}
                  fill={CURVE}
                  {...HALO}
                >
                  height {signed(last.height)}
                </text>
                {wide && (
                  <>
                    {arrow(sx(last.x0), axis + 19 * clear, sx(last.x1), axis + 19 * clear, STEP)}
                    <text x={clamp(sx(mid), 32, width - 32)} y={axis + (clear > 0 ? 39 : -29)} textAnchor="middle" fontWeight={700} fill={STEP} {...HALO}>
                      step {signed(last.x1 - last.x0)}
                    </text>
                  </>
                )}
              </g>
            )}

            <g fill={LABEL} {...HALO}>
              {buildTicks(range[0], range[1], 1).map((x) => (
                <text key={x} x={sx(x)} y={graphHeight + 15} textAnchor="middle">{num(x)}</text>
              ))}
              <text x={width - 6} y={axis - 7} textAnchor="end">x</text>
              {buildTicks(heights[0], heights[1], 1).filter((y) => Math.abs(y) > 0.5 && sy(y) > 12).map((y) => (
                <text key={y} x={4} y={sy(y) - 4}>{num(y)}</text>
              ))}
              <text x={8} y={ruler + 50}>
                The walk: one square above is one unit here
              </text>
            </g>

            {handle('a', a, near(a, b) ? 26 : 0)}
            {c !== null && handle('c', c, near(c, a) || near(c, b) ? -28 : 0)}
            {handle('b', b, 0)}
            <g
              data-drag="end"
              role="slider"
              tabIndex={0}
              aria-label="End of the walk. Arrow keys move b."
              aria-valuemin={walk[0] - start}
              aria-valuemax={walk[1] - start}
              aria-valuenow={tidy(total)}
              aria-valuetext={`Total ${num(total)}, b = ${num(b)}`}
              style={{ cursor: 'ew-resize' }}
              onKeyDown={onKey('end', b)}
            >
              <circle cx={px(end)} cy={ruler} r={20} fill="transparent" />
              <circle cx={px(end)} cy={ruler} r={8} fill={AREA} {...RING} />
              {/* On the line, the walk is always exact */}
              {curve === CUBIC && last && <path d={`M${px(F(b))} ${ruler + 9}l5 9h-10Z`} fill={AREA} />}
              <text x={px(end) + 13 * side} y={ruler - 9} textAnchor={side < 0 ? 'end' : 'start'} fontSize={15} fontWeight={700} fill={AREA} {...HALO}>
                {num(total)}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: CURVE }} />
            <MathTex tex={curve.tex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ height: 12, background: AREA, opacity: 0.5 }} />
            counts as plus
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ height: 12, background: hatch, border: `1px solid ${AREA}` }} />
            counts as minus
          </span>
          <span className="legend-item">same shade, same strip</span>
          {curve === CUBIC && (
            <span className="legend-item">
              <span style={{ color: AREA }}>▲</span>
              the integral, exact
            </span>
          )}
        </div>

        <div className="viz-controls-row" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="control-label-row">Strip width Δx</span>
          <div className="preset-pills" role="group" aria-label="Strip width">
            {WIDTHS.map((item) => (
              <button key={item} type="button" className={`btn btn-sm ${dx === item ? 'is-selected' : ''}`} aria-pressed={dx === item} onClick={() => change({ dx: item })}>
                {item}
              </button>
            ))}
          </div>
          <span style={{ flexBasis: '100%', fontSize: '0.86rem' }}>
            {curve === LINE
              ? 'On a straight line, the width does not change the end: at the top of each strip, the corner above the line and the corner below it are equal.'
              : 'This graph bends, so the two corners at the top of a strip are not quite equal.'}
          </span>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <h2 className="panel-heading">Every strip has two signs</h2>
        <div className="insight-callout" aria-live="polite">
          {last ? describe(last, done) : 'No steps yet, so the walk is still at 0. Step left or right.'}
        </div>

        <div>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'center', fontSize: '0.86rem' }}>
            <thead>
              <tr>
                <td />
                <th scope="col" style={{ color: STEP }}>step right (+)</th>
                <th scope="col" style={{ color: STEP }}>step left (−)</th>
              </tr>
            </thead>
            <tbody>
              {['above the axis (+)', 'below the axis (−)'].map((row, i) => (
                <tr key={row}>
                  <th scope="row" style={{ textAlign: 'left', color: CURVE }}>{row}</th>
                  {[0, 1].map((column) => {
                    const id = 2 * i + column;
                    const known = seen.includes(id);
                    const plus = i === column;
                    return (
                      <td key={id} style={{ padding: 3 }}>
                        <div
                          style={{
                            padding: '0.35rem',
                            border: id === current ? `3px solid ${AREA}` : '3px solid var(--border-color)',
                            background: known ? (plus ? `color-mix(in srgb, ${AREA} 35%, transparent)` : hatch) : undefined,
                          }}
                        >
                          <span style={{ padding: '0 0.4rem', fontSize: '1.15rem', fontWeight: 700, background: 'var(--bg-elevated)' }}>
                            {known ? (plus ? '+' : '−') : '?'}
                          </span>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <p style={{ margin: '0.4rem 0 0' }}>
            {seen.length < 4
              ? 'A box fills in when you make a strip of that kind. Find all four.'
              : 'Equal signs give plus and different signs give minus, as when you multiply two numbers. A strip is a product: height times step.'}
          </p>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <MathTex tex={String.raw`\int_{${tidy(a)}}^{${tidy(b)}} f(x)\,dx`} />
            <strong className="mono-val">{num(exact)}</strong>
          </div>
          {c !== null && (
            <div className="readout-row">
              <MathTex tex={String.raw`\int_{${tidy(a)}}^{${tidy(c)}} + \int_{${tidy(c)}}^{${tidy(b)}}`} />
              <span className="mono-val">{num(F(c) - start)} + ({num(F(b) - F(c))})</span>
            </div>
          )}
          {curve === CUBIC && last && (
            <div className="readout-row">
              <span>The walk, with Δx = {dx}</span>
              <span className="mono-val">{num(total)}</span>
            </div>
          )}
        </div>
        {note && <p style={{ margin: 0 }}>{note}</p>}

        <div className="prompt-list">
          {QUESTIONS.map((item, i) => (
            <button key={item.title} type="button" className={`prompt-card ${i === view.question ? 'is-active' : ''}`} aria-pressed={i === view.question} onClick={() => load(i)}>
              <span className="prompt-title">{i + 1}. {item.title}</span>
              <span className="prompt-desc">{item.hint}</span>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}

export default DefiniteIntegralSignedViz;
