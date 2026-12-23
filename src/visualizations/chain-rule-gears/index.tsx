import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { buildTicks, chooseGridStep, clamp, formatNum, formatTick } from '../shared/plot';
import { CHAINS, DX_MAX, DX_MIN, maxLens, SPAN, takeStep, type Chain, type ChainId } from './math';

const IN = 'var(--math-secant)';
const OUT = 'var(--math-area)';
const SLOPE = 'var(--math-tangent)';
const CURVE = 'var(--math-curve)';
const X = 'var(--math-parameter)';
const WRONG = 'var(--math-axis)';
const LABEL = 'var(--math-axis-label)';
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 4, strokeLinejoin: 'round' } as const;
const RING = { stroke: 'var(--math-handle-ring)', strokeWidth: 2 };
const PLAIN_TYPE = { fontVariantLigatures: 'none' } as const;

const TOP = 34;
const FOOT = 80;
const GUESS_MAX = 3.5;
// The step is the thread pair 0 and 1. The others show the spacing around it.
const THREADS = [-2, -1, 0, 1, 2, 3];

interface View {
  chain: ChainId;
  x: number;
  dx: number;
  /** How far the step has travelled: 0 at x, 1 at u, 2 at y. */
  carry: number;
  /** 0 is true size. 1 is enlarged until the step in x is 1 unit long. */
  lens: number;
  guess: number | null;
  /** Where the ? marker waits until it is set. */
  park: number;
  /** Also place the same step Δu at x on the u ruler. */
  skip: boolean;
}

const START: View = { chain: 'sin-double', x: 0, dx: 0.25, carry: 0, lens: 0, guess: null, park: 1, skip: false };

interface Prompt {
  title: string;
  description: string;
  view: Partial<View>;
}

const PROMPTS: Prompt[] = [
  {
    title: '1. Is the slope of sin(2x) at 0 equal to 1 or 2?',
    description: 'The slope of sine at 0 is 1. Set the ? marker to the slope you expect for sin(2x). Then carry the step to y.',
    view: {},
  },
  {
    title: '2. Sine is steepest at 0. Is sin(x²)?',
    description: 'The ? marker waits at 1, the slope of sine. Move it, or press it to keep 1. Carry the step, then enlarge it and make Δx smaller.',
    view: { chain: 'sin-square' },
  },
  {
    title: '3. Follow one step through two reversals',
    description: 'At x = −1.65 both slopes are negative. Will the step in y point up or down? Set the marker and carry the step slowly. Then enlarge it and make Δx smaller.',
    view: { chain: 'sin-square', x: -1.65, park: 0 },
  },
  {
    title: '4. Where is the slope of sine read?',
    description: 'Two equal steps stand on the u ruler: one at u = 2.10, and a gray one at x = 1.45. Which one will sine make longer? Decide, then carry both through f.',
    view: { chain: 'sin-square', x: 1.45, dx: 0.05, carry: 1, lens: 0.45, skip: true },
  },
  {
    title: '5. The power rule gives 0.75. Is that all?',
    description: 'For u³/4 at u = 1 the slope is 0.75. What is the slope of (2x − 1)³/4 at x = 1? Then find the x where nothing gets through. Which function stops it?',
    view: { chain: 'cubic', x: 1 },
  },
];

const minus = (text: string) => text.replace('-', '−');
const num = (value: number, digits = 2) => minus(formatNum(value, digits));
/** Two significant digits for a small value, so that only a true 0 is printed as 0. */
const fine = (value: number) => (Math.abs(value) < 1e-9 || !(Math.abs(value) < 0.1) ? num(value) : minus(String(Number(value.toPrecision(2)))));
/** At most one decimal, and none for a whole number. */
const times = (value: number) => String(Number(value.toFixed(1)));
const mix = (from: number, to: number, t: number) => from + (to - from) * t;
const near = (a: number, b: number) => Math.abs(a - b) <= 0.13;

/** What one function does to the step. */
function act(name: string, ratio: number): string {
  if (Number.isNaN(ratio)) return `${name} receives no step, because both ends have the same u.`;
  const size = Math.abs(ratio);
  const change = size < 0.005 ? 'removes almost all of the step' : size < 0.995 ? `shrinks the step to ${fine(size)} of its length` : size > 1.005 ? `makes the step ${num(size)} times as long` : 'keeps the length of the step';
  return `${name} ${change}${ratio < -0.005 ? ' and turns it around: the threads cross' : ''}.`;
}

function explain({ x, carry, lens, guess, skip, dx }: View, chain: Chain): string {
  const s = takeStep(chain, x, dx);
  if (carry === 0) {
    return `A step Δx leaves x = ${num(x)}. The threads will carry it to the u ruler and then to the y ruler. All three rulers use the same unit, so you can compare lengths by eye.`;
  }
  if (carry < 1) return 'Each thread joins an x to its u. Watch the length and the direction of the step.';
  if (carry === 1 && skip) return `The gray step has the same length and direction as the step at u, but it stands at x = ${num(x)}. Only the place is different. Which one will be longer on y?`;
  if (carry < 2) return `${act('g', s.innerRatio)} This is now the input step of f, so f stretches what g has already stretched.`;
  if (skip) {
    if (near(s.u, x)) return 'Here u is almost equal to x, so both places give almost the same slope. Move x to separate them.';
    const run = Math.pow(dx, lens);
    const wall = lens > 0 ? `\nOn the graph, the wall is ${fine(run)} away and the tangent ${s.slope < 0 ? 'falls' : 'rises'} ${fine(Math.abs(s.slope * run))} there. Over a run of 1 it would ${s.slope < 0 ? 'fall' : 'rise'} ${num(Math.abs(s.slope))}, so the red bar is labeled ${num(s.slope)}.` : '';
    const wrong = chain.fPrime(x) * s.inner;
    const gap = Math.abs(wrong - s.slope);
    const close = gap < 1e-9 ? ' Here it lies on the tangent, because both places give the same slope.' : gap < 0.4 ? ' Here it is close to the tangent, because both places give similar slopes.' : '';
    return `Both steps had the same length on u. Sine gives × ${fine(s.outerRatio)} at u = ${num(s.u)}, but × ${fine(shifted(chain, x, s.du))} at x = ${num(x)}. As Δx shrinks, these approach the slopes ${num(s.outer)} and ${num(chain.fPrime(x))}.
f receives u, not x, so the slope is f′(u) · g′(x) = ${num(s.outer)} × ${num(s.inner)} ≈ ${num(s.slope)}.
The usual mistake reads sine at x: f′(x) · g′(x) = ${num(chain.fPrime(x))} × ${num(s.inner)} ≈ ${num(wrong)}, the dashed line.${close}${wall}`;
  }
  const verdict =
    guess === null
      ? ''
      : near(guess, s.slope)
        ? `You marked ${num(guess)}, and the slope is ${num(s.slope)}.\n`
        : `You marked ${num(guess)}, but the slope is ${num(s.slope)}. ${
            near(guess, s.outer) ? 'Your mark is the slope of f alone. It leaves out the slope of g.' : near(guess, -s.slope) ? 'The size is right. Count the reversals.' : ''
          }\n`;
  const noStep = Number.isNaN(s.outerRatio);
  const bends = Math.abs(s.ratio - s.slope) >= 0.005;
  if (lens < 1) {
    const product = noStep ? 'the total stretch is 0' : `the two stretches multiply to ${fine(s.ratio)}`;
    return `${verdict}${act('f', s.outerRatio)} For this step of ${num(dx)}, ${product}. ${
      noStep
        ? `As Δx shrinks, f receives a step again, and the product approaches the slope ${num(s.slope)}.`
        : bends
          ? `That is not yet the slope, because the stretch changes within the step. As Δx shrinks, the stretches approach the slopes ${num(s.inner)} and ${num(s.outer)}, and the product approaches ${num(s.slope)}.`
          : `The slopes give the same product, ${num(s.slope)}.`
    } Slide Enlarge to the end${dx > DX_MIN ? ', then make Δx smaller' : ''}.`;
  }
  return `${verdict}Everything is drawn ${times(1 / dx)} times as large, so Δx looks 1 unit long. At the wall, this step rises ${fine(s.ratio)}, the product of its two stretches. The tangent rises ${num(s.slope)}, the product of the two slopes. ${
    bends && dx > DX_MIN ? 'Make Δx smaller. The step comes closer to the tangent at the wall.' : 'The two rises almost match.'
  }`;
}

/** The stretch by f of a step du that starts at x instead of at u. */
const shifted = (chain: Chain, x: number, du: number) => (chain.f(x + du) - chain.f(x)) / du;

/** Half of an arrow, on one side of a ruler: the left side is an output, the right side is an input. */
function HalfArrow({ x, from, to, side, color, hatch }: { x: number; from: number; to: number; side: 1 | -1; color: string; hatch: string }) {
  const head = Math.min(10, Math.abs(to - from));
  const neck = to + Math.sign(from - to) * head;
  const d = `M${x} ${from}H${x + 6 * side}V${neck}H${x + 11 * side}L${x} ${to}Z`;
  return (
    <>
      <path d={d} fill={color} />
      {/* Screen y grows downward, so a negative step has to > from. */}
      {to > from && <path d={d} fill={`url(#${hatch})`} stroke={color} strokeWidth={1.2} />}
    </>
  );
}

export function ChainRuleGearsViz() {
  const [view, setView] = useState<View>(START);
  const [active, setActive] = useState<Prompt | null>(PROMPTS[0]);
  const [goal, setGoal] = useState<number | null>(null);
  const [width, setWidth] = useState(700);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ target: string; at: number; from: number } | null>(null);
  const uid = useId();

  useLayoutEffect(() => {
    const svg = svgRef.current!;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(svg);
    // A touch on a handle drags it. A touch anywhere else scrolls the page.
    const hold = (event: TouchEvent) => {
      if ((event.target as Element).closest('[data-drag]')) event.preventDefault();
    };
    svg.addEventListener('touchstart', hold, { passive: false });
    return () => {
      observer.disconnect();
      svg.removeEventListener('touchstart', hold);
    };
  }, []);

  useEffect(() => {
    if (goal === null) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const dt = clamp((now - last) / 1000, 0, 0.05) * 0.7;
      last = now;
      setView((v) => ({ ...v, carry: v.carry + clamp(goal - v.carry, -dt, dt) }));
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [goal]);
  useEffect(() => {
    if (view.carry === goal) setGoal(null);
  }, [view.carry, goal]);

  const chain = CHAINS[view.chain];
  const { x, dx, carry, guess, skip } = view;
  const lensMax = skip ? maxLens(chain, x, dx) : 1;
  const lens = Math.min(view.lens, lensMax);
  const step = takeStep(chain, x, dx);
  const { u, y, slope } = step;
  const done = carry === 2;

  const change = (next: Partial<View>) => setView((v) => ({ ...v, ...next }));
  const open = (next: Partial<View>, prompt: Prompt | null) => {
    setGoal(null);
    setActive(prompt);
    setView({ ...START, ...next });
  };
  // A guess belongs to one x.
  const moveX = (next: number) => {
    const to = clamp(Math.round(next * 20) / 20, chain.xMin, chain.xMax);
    if (to !== x) change({ x: to, guess: null });
  };
  const carryTo = (to: number) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) change({ carry: to });
    else setGoal(to);
  };

  // Layout. One unit has the same length on every ruler and on the graph.
  const small = width < 520;
  const font = small ? 11 : 13;
  const unit = small ? 43 : 64;
  const plotH = SPAN * unit;
  const bottom = TOP + plotH;
  const height = bottom + FOOT;
  const middle = TOP + plotH / 2;
  const first = small ? 47 : 52;
  const gap = small ? clamp(width * 0.17, 46, 80) : clamp(width * 0.19, 100, 140);
  const rulers = [first, first + gap, first + 2 * gap];
  const graphLeft = rulers[2] + 14;

  const zoom = Math.pow(1 / dx, lens);
  const scale = unit * zoom;
  const values = [x, u, y];
  // Enlarging keeps the current point of each ruler in place while it moves to the middle.
  const levels = values.map((v) => mix(bottom - (v - chain.low) * unit, middle, lens));
  const at = (ruler: number, value: number) => levels[ruler] - (value - values[ruler]) * scale;
  const tickStep = chooseGridStep(SPAN / zoom);
  const ticks = (ruler: number) =>
    buildTicks(values[ruler] - (bottom - levels[ruler]) / scale, values[ruler] + (levels[ruler] - TOP) / scale, tickStep);

  // The graph slides under P only when it is too narrow for the whole range.
  const labelRoom = small ? 50 : 56;
  const room = Math.max(0, width - graphLeft - 12 - unit - labelRoom);
  const range = chain.xMax - chain.xMin;
  const px = graphLeft + 12 + mix(((x - chain.xMin) / range) * Math.min(room, range * unit), room / 2, lens);
  const py = levels[2];
  const gx = (value: number) => px + (value - x) * scale;
  const wall = px + unit;
  const curvePath = Array.from({ length: 241 }, (_, i) => {
    const t = x + (graphLeft + ((width - graphLeft) * i) / 240 - px) / scale;
    return `${i ? 'L' : 'M'}${gx(t).toFixed(1)} ${at(2, chain.f(chain.g(t))).toFixed(1)}`;
  }).join('');

  const guessMin = Math.max(-GUESS_MAX, Math.ceil((-(bottom - py) / unit + 0.2) * 4) / 4);
  const guessMax = Math.min(GUESS_MAX, Math.floor(((py - TOP) / unit - 0.2) * 4) / 4);
  const moveGuess = (next: number) => change({ guess: clamp(Math.round(next * 4) / 4, guessMin, guessMax) });
  const marked = guess ?? view.park;
  const guessY = py - marked * unit;

  const threads = THREADS.map((k) => {
    const from = x + k * dx;
    const mid = chain.g(from);
    return [at(0, from), at(1, mid), at(2, chain.f(mid))];
  });
  const legs = [0, 1].map((leg) => clamp(carry - leg, 0, 1));
  const moving = carry % 1 !== 0;
  const leg = Math.min(1, Math.floor(carry));
  const front = {
    x: mix(rulers[leg], rulers[leg + 1], carry - leg),
    from: mix(threads[2][leg], threads[2][leg + 1], carry - leg),
    to: mix(threads[3][leg], threads[3][leg + 1], carry - leg),
  };

  // The gray step: the same Δu, but placed at x on the u ruler.
  const gray = [x, x + step.du].map((v) => [at(1, v), at(2, chain.f(v))]);
  const apart = skip && !near(u, x);
  const wrongSlope = chain.fPrime(x) * step.inner;
  const slopeLabelY = py - slope * unit + (slope < 0 ? 6 : -6);
  // The number of the mistake moves away from the slope label. Its line stays where it is.
  const wrongOffset = py - wrongSlope * unit + 4 - slopeLabelY;
  const wrongLabelY = slopeLabelY + (wrongOffset < 0 ? -1 : 1) * Math.max(15, Math.abs(wrongOffset));
  const lane = (ends: number[][]) => (ends[0][0] + ends[0][1] + ends[1][0] + ends[1][1]) / 4;
  const colorLane = lane([threads[2].slice(1), threads[3].slice(1)]);
  const grayLane = lane(gray);
  const laneLabels = apart && done
    ? [
        { y: colorLane, text: `× ${fine(step.outerRatio)}`, fill: 'var(--text-primary)' },
        { y: colorLane + Math.sign(grayLane - colorLane || 1) * Math.max(16, Math.abs(grayLane - colorLane)), text: `× ${fine(shifted(chain, x, step.du))}`, fill: LABEL },
      ]
    : [];
  // A label beside a short step stands above the threads.
  const middles = rulers.map((_, i) => (threads[2][i] + threads[3][i]) / 2 - (Math.abs(threads[2][i] - threads[3][i]) < 18 ? 14 : 0));
  // A tick label gives way to a stretch label that would touch it.
  const tickFits = (i: number, level: number) =>
    level > TOP + 6 && level < bottom - 4 &&
    (i > 0 || Math.abs(level - levels[0]) > 13) &&
    !(i > 0 && lens === 1 && carry >= i - 1 && Math.abs(level - middles[i - 1]) < 15) &&
    !(i === 2 && laneLabels.some((label) => Math.abs(level - label.y) < 15));

  const onMove = (event: React.PointerEvent) => {
    if (!drag.current) return;
    const { target, at: start, from } = drag.current;
    if (target === 'graph') moveX(from + (event.clientX - start) / unit);
    else if (target === 'x') moveX(from + (start - event.clientY) / unit);
    else moveGuess(from + (start - event.clientY) / unit);
  };

  const names = ['x', `u = ${small ? '' : 'g(x) = '}${chain.gText}`, `y = ${small ? '' : 'f(u) = '}${chain.fText}`];
  const steps = [dx, step.du, step.dy];
  const lengths = [1, step.innerRatio, step.ratio];
  const smallMono = small ? 10 : 13;
  const mono = { fontFamily: 'var(--font-mono)', fontWeight: 700 } as const;
  const hatch = `${uid}-hatch`;
  const stepText = (i: number) => `Δ${'xuy'[i]}=${fine(steps[i])}`;
  const reached = (ruler: number) => carry >= ruler;
  const carryText = ['at x', 'at u', 'at y'][carry] ?? (carry < 1 ? 'between x and u' : 'between u and y');
  const equals = (value: number) => (Math.abs(value * 100 - Math.round(value * 100)) < 1e-6 ? '=' : String.raw`\approx`);

  return (
    <div className="viz-workspace" style={PLAIN_TYPE}>
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Function">
            {Object.values(CHAINS).map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${item === chain ? 'is-selected' : ''}`}
                style={PLAIN_TYPE}
                aria-pressed={item === chain}
                onClick={() => open({ chain: item.id, x: item.id === 'sin-double' ? 0 : 1 }, null)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="preset-pills" role="group" aria-label="Carry the step">
            {done ? (
              <button type="button" className="btn btn-sm" onClick={() => change({ carry: 0, lens: 0, guess: null, skip: false })}>
                Start again
              </button>
            ) : (
              <button type="button" className="btn btn-sm btn-primary" style={PLAIN_TYPE} disabled={goal !== null} onClick={() => carryTo(carry < 1 ? 1 : 2)}>
                Carry through {carry < 1 ? `g(x) = ${chain.gText}` : `f(u) = ${chain.fText}`}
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
            fontSize={font}
            fontFamily="var(--font-sans)"
            role="group"
            aria-label={`Rulers for x, u and y, and the graph of ${chain.label}. x is ${num(x)}, u is ${num(u)}, y is ${num(y)}. The step is ${carryText}.`}
            onPointerDown={(event) => {
              const target = (event.target as Element).closest('[data-drag]')?.getAttribute('data-drag');
              if (!target) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = { target, at: target === 'graph' ? event.clientX : event.clientY, from: target === 'guess' ? marked : x };
              if (target === 'guess') moveGuess(marked);
            }}
            onPointerMove={onMove}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
          >
            <defs>
              <clipPath id={`${uid}-plot`}>
                <rect x={0} y={TOP} width={width} height={plotH} />
              </clipPath>
              <clipPath id={`${uid}-graph`}>
                <rect x={graphLeft} y={TOP} width={width - graphLeft} height={plotH} />
              </clipPath>
              <pattern id={hatch} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width={2} height={5} fill="var(--math-canvas-bg)" />
              </pattern>
              {/* Each function takes an input to an output. */}
              {[0, 1].map((i) => (
                <linearGradient key={i} id={`${uid}-leg${i}`} gradientUnits="userSpaceOnUse" x1={rulers[i]} x2={rulers[i + 1]} y1={0} y2={0}>
                  <stop offset={0} stopColor={IN} />
                  <stop offset={1} stopColor={OUT} />
                </linearGradient>
              ))}
            </defs>

            <g fontWeight={600} textAnchor="middle" fill="var(--text-primary)">
              {names.map((name, i) => (
                <text key={i} x={rulers[i]} y={20}>{name}</text>
              ))}
              {!small && <text x={(graphLeft + width) / 2 + 20} y={20}>y = {chain.label}</text>}
            </g>

            {/* The graph shares the y ruler and its levels. */}
            <g clipPath={`url(#${uid}-graph)`}>
              <g stroke="var(--math-grid-major)">
                {ticks(2).map((t) => (
                  <line key={t} x1={graphLeft} x2={width} y1={at(2, t)} y2={at(2, t)} stroke={Math.abs(t) < 1e-9 ? 'var(--math-axis)' : undefined} />
                ))}
                {buildTicks(x - (px - graphLeft) / scale, x + (width - px) / scale, tickStep).map((t) => (
                  <line key={t} x1={gx(t)} x2={gx(t)} y1={TOP} y2={bottom} stroke={Math.abs(t) < 1e-9 ? 'var(--math-axis)' : undefined} />
                ))}
              </g>
              <line x1={wall} x2={wall} y1={TOP} y2={bottom} stroke="var(--text-primary)" strokeWidth={2} />
              <text x={wall - 5} y={done && slope < 0 ? TOP + 14 : bottom - 8} textAnchor="end" fill={LABEL} {...HALO}>wall</text>
              {done && (
                <>
                  <path d={curvePath} fill="none" stroke={CURVE} strokeWidth={2.6} />
                  <line x1={px - 9 * unit} y1={py + 9 * unit * slope} x2={px + 9 * unit} y2={py - 9 * unit * slope} stroke={SLOPE} strokeWidth={2} />
                  <line x1={px} x2={gx(x + dx)} y1={py} y2={py} stroke={IN} strokeWidth={5} />
                  <line x1={gx(x + dx)} x2={gx(x + dx)} y1={py} y2={at(2, y + step.dy)} stroke={OUT} strokeWidth={5} />
                  {step.dy < 0 && <line x1={gx(x + dx)} x2={gx(x + dx)} y1={py} y2={at(2, y + step.dy)} stroke={`url(#${hatch})`} strokeWidth={5} />}
                </>
              )}
            </g>

            {/* The three rulers */}
            <g clipPath={`url(#${uid}-plot)`}>
              {rulers.map((rx, i) => (
                <g key={i} stroke="var(--math-axis)">
                  <line x1={rx} x2={rx} y1={TOP} y2={bottom} strokeWidth={1.6} />
                  {ticks(i).map((t) => (
                    <line key={t} x1={rx - 4} x2={rx + 4} y1={at(i, t)} y2={at(i, t)} />
                  ))}
                </g>
              ))}

              {/* The usual mistake: read f at x */}
              {skip && reached(1) && (
                <g stroke={WRONG} strokeDasharray="4 4" fill="none" strokeWidth={1.5}>
                  <path
                    d={`M${rulers[1]} ${gray[0][0]}L${mix(rulers[1], rulers[2], legs[1])} ${mix(gray[0][0], gray[0][1], legs[1])}V${mix(gray[1][0], gray[1][1], legs[1])}L${rulers[1]} ${gray[1][0]}Z`}
                    fill={WRONG}
                    fillOpacity={0.2}
                  />
                  <line x1={rulers[0]} x2={rulers[1]} y1={levels[0]} y2={gray[0][0]} />
                </g>
              )}

              {legs.map((t, i) => {
                const end = mix(rulers[i], rulers[i + 1], t);
                const stop = (thread: number[]) => mix(thread[i], thread[i + 1], t);
                return (
                  <g key={i}>
                    {t > 0 && (
                      <>
                        <path
                          d={`M${rulers[i]} ${threads[2][i]}L${end} ${stop(threads[2])}V${stop(threads[3])}L${rulers[i]} ${threads[3][i]}Z`}
                          fill={`url(#${uid}-leg${i})`}
                          opacity={0.28}
                        />
                        {threads.map((thread, k) => (
                          <line
                            key={k}
                            x1={rulers[i]}
                            y1={thread[i]}
                            x2={end}
                            y2={stop(thread)}
                            stroke={`url(#${uid}-leg${i})`}
                            strokeWidth={k === 3 ? 2 : 1}
                            opacity={k === 3 ? 1 : 0.6}
                          />
                        ))}
                      </>
                    )}
                    {/* The path of the point itself, which is in view from the start. */}
                    <line x1={rulers[i]} y1={levels[i]} x2={rulers[i + 1]} y2={levels[i + 1]} stroke={CURVE} strokeWidth={2} />
                  </g>
                );
              })}
              <line x1={rulers[2]} x2={px} y1={py} y2={py} stroke={CURVE} strokeWidth={2} strokeDasharray="5 4" />
              {done && (
                <line x1={rulers[2]} x2={gx(x + dx)} y1={threads[3][2]} y2={threads[3][2]} stroke={OUT} strokeWidth={2} strokeDasharray="5 4" />
              )}

              {/* The step on each ruler it has reached */}
              <HalfArrow x={rulers[0]} from={threads[2][0]} to={threads[3][0]} side={1} color={IN} hatch={hatch} />
              {reached(1) && (
                <>
                  <HalfArrow x={rulers[1]} from={threads[2][1]} to={threads[3][1]} side={-1} color={OUT} hatch={hatch} />
                  <HalfArrow x={rulers[1]} from={threads[2][1]} to={threads[3][1]} side={1} color={IN} hatch={hatch} />
                </>
              )}
              {done && <HalfArrow x={rulers[2]} from={threads[2][2]} to={threads[3][2]} side={-1} color={OUT} hatch={hatch} />}
              {skip && reached(1) && (
                <>
                  {([1, -1] as const).map((side) => (
                    <HalfArrow key={side} x={rulers[1]} from={gray[0][0]} to={gray[1][0]} side={side} color={WRONG} hatch={hatch} />
                  ))}
                  {done && <HalfArrow x={rulers[2]} from={gray[0][1]} to={gray[1][1]} side={-1} color={WRONG} hatch={hatch} />}
                  {[0, 1].map((i) => reached(i + 1) && (
                    <circle key={i} cx={rulers[i + 1]} cy={gray[0][i]} r={4} stroke={WRONG} strokeWidth={2} fill="var(--math-canvas-bg)" />
                  ))}
                </>
              )}
              {moving && ([1, -1] as const).map((side) => (
                <HalfArrow key={side} {...front} side={side} color={`color-mix(in srgb, ${OUT} ${(carry - leg) * 100}%, ${IN})`} hatch={hatch} />
              ))}

              <g fill={LABEL} fontSize={font - 1} textAnchor="end" {...HALO}>
                {rulers.map((rx, i) =>
                  ticks(i).filter((t) => tickFits(i, at(i, t))).map((t) => (
                    <text key={`${i} ${t}`} x={rx - 13} y={at(i, t) + 4}>{minus(formatTick(t, tickStep))}</text>
                  )),
                )}
              </g>

              {laneLabels.map(({ y: level, text, fill }, i) => (
                <text key={i} x={(rulers[1] + rulers[2]) / 2} y={level + 4} textAnchor="middle" fill={fill} {...mono} fontSize={smallMono} {...HALO}>{text}</text>
              ))}

              {/* Lengths in units, once the step in x is 1 unit long */}
              {lens === 1 &&
                rulers.map((rx, i) => reached(i) && (
                  <text key={i} x={rx + 15} y={middles[i] + 4} fill={i === 2 ? OUT : IN} {...mono} {...HALO}>
                    {small ? (i ? fine(lengths[i]) : '1') : `${i ? fine(lengths[i]) : ''}Δx`}
                  </text>
                ))}
            </g>

            {/* The slope and the guess, as rises over a run of 1 */}
            {done && (
              <>
                <line x1={wall + 7} x2={wall + 7} y1={py} y2={py - slope * unit} stroke={SLOPE} strokeWidth={5} opacity={0.75} />
                {slope < 0 && <line x1={wall + 7} x2={wall + 7} y1={py} y2={py - slope * unit} stroke={`url(#${hatch})`} strokeWidth={5} />}
              </>
            )}
            {apart && done && (
              <>
                <line x1={px} y1={py} x2={wall} y2={py - wrongSlope * unit} stroke={WRONG} strokeWidth={2} strokeDasharray="5 4" />
                <text x={wall + 13} y={wrongLabelY} fill={LABEL} {...mono} {...HALO}>{num(wrongSlope)}</text>
              </>
            )}
            {!skip && (!done || guess !== null) && (
              <>
                {guess !== null && (
                  <g stroke={WRONG} strokeWidth={2} strokeDasharray="5 4">
                    <line x1={px} y1={py} x2={wall} y2={guessY} />
                    <line x1={wall} y1={py} x2={wall} y2={guessY} strokeWidth={5} />
                  </g>
                )}
                <g
                  data-drag={done ? undefined : 'guess'}
                  role="slider"
                  tabIndex={0}
                  aria-label="Your guess for the slope"
                  aria-orientation="vertical"
                  aria-valuemin={guessMin}
                  aria-valuemax={guessMax}
                  aria-valuenow={marked}
                  aria-valuetext={guess === null ? 'not set, press Enter to set it here' : num(guess)}
                  aria-disabled={done}
                  style={{ cursor: done ? 'default' : 'ns-resize' }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      if (!done) moveGuess(marked);
                      return;
                    }
                    const by = { ArrowUp: 0.25, ArrowRight: 0.25, ArrowDown: -0.25, ArrowLeft: -0.25 }[event.key];
                    if (!by) return;
                    event.preventDefault();
                    if (!done) moveGuess(marked + by);
                  }}
                >
                  <rect x={wall - 22} y={guessY - 22} width={44} height={44} fill="transparent" />
                  <path d={`M${wall} ${guessY - 11}l11 11l-11 11l-11 -11Z`} {...(guess === null ? { fill: 'var(--math-canvas-bg)', stroke: WRONG, strokeWidth: 2 } : { fill: WRONG, ...RING })} />
                  <text x={wall} y={guessY + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill={guess === null ? WRONG : 'var(--math-canvas-bg)'}>?</text>
                  {!done && guess !== null && (
                    <text x={wall + 15} y={guessY - 7} fill={LABEL} {...mono} {...HALO}>{num(guess)}</text>
                  )}
                </g>
              </>
            )}

            {done && (
              <text x={wall + 13} y={slopeLabelY} fill={SLOPE} {...mono} {...HALO}>{num(slope)}</text>
            )}

            <circle cx={rulers[1]} cy={levels[1]} r={4} fill={CURVE} {...RING} />
            <circle cx={rulers[2]} cy={levels[2]} r={4} fill={CURVE} {...RING} />
            <g data-drag="graph" style={{ cursor: 'ew-resize' }}>
              <circle cx={px} cy={py} r={20} fill="transparent" />
              <circle cx={px} cy={py} r={7} fill={CURVE} {...RING} />
            </g>
            <g data-drag="x" style={{ cursor: 'ns-resize' }}>
              <circle cx={rulers[0]} cy={levels[0]} r={24} fill="transparent" />
              {/* On the left of the ruler, so that it does not hide a short step */}
              <path d={`M${rulers[0]} ${levels[0]}l-15 -10v20Z`} fill={X} {...RING} />
            </g>

            {/* The same chain in numbers, under the rulers */}
            <g textAnchor="middle" {...mono} fontSize={smallMono}>
              {rulers.map((rx, i) => reached(i) && (
                <text key={i} x={rx} y={bottom + (small && i === 1 ? 31 : 18)} fill={i === 2 ? OUT : IN}>{stepText(i)}</text>
              ))}
              {[step.innerRatio, step.outerRatio].map((ratio, i) => reached(i + 1) && (
                <text key={i} x={(rulers[i] + rulers[i + 1]) / 2} y={bottom + (small ? 47 : 42)} fill="var(--text-primary)">× {fine(ratio)}</text>
              ))}
              {done && (
                <text x={small ? 8 : 20} y={bottom + 68} textAnchor="start" fill="var(--text-primary)">
                  {Number.isNaN(step.outerRatio) ? 'Δu = 0, so Δy = 0' : `Δy/Δx = ${fine(step.innerRatio)} × ${fine(step.outerRatio)} ≈ ${fine(step.ratio)}`}
                </text>
              )}
            </g>
            <g fill={LABEL} fontSize={font - 1} textAnchor="middle">
              {buildTicks(x - (px - graphLeft - 10) / scale, x + (width - 24 - px) / scale, tickStep).filter((t) => !done || gx(t) > rulers[2] + stepText(2).length * smallMono * 0.3 + 18).map((t) => (
                <text key={t} x={gx(t)} y={bottom + 16}>{minus(formatTick(t, tickStep))}</text>
              ))}
              <text x={width - 9} y={bottom + 16} fontWeight={600}>x</text>
              <path d={`M${px} ${bottom + 24}v8m0 -4H${wall}m0 -4v8`} stroke={IN} fill="none" strokeWidth={1.5} />
              <text x={(px + wall) / 2} y={bottom + 46} fill={IN}>{lens === 1 ? `Δx, drawn ×${times(zoom)}` : lens ? `run ${fine(1 / zoom)}` : 'run 1'}</text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item"><span className="legend-swatch" style={{ background: IN }} />input step</span>
          <span className="legend-item"><span className="legend-swatch" style={{ background: OUT }} />output step</span>
          <span className="legend-item"><span className="legend-swatch" style={{ background: SLOPE }} />slope</span>
          <span>Drag x, the dot on the graph, or the ? marker.</span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', columnGap: '2rem' }}>
          <label className="control-field">
            <span className="control-label-row"><span>Carry the step</span><span className="mono-val">{carryText}</span></span>
            <input
              className="range-slider" type="range" min={0} max={2} step={0.05} value={carry} aria-valuetext={carryText}
              onChange={(e) => {
                setGoal(null);
                change({ carry: Number(e.target.value) });
              }}
            />
          </label>
          <label className="control-field">
            <span className="control-label-row"><span>Input x</span><span className="mono-val" style={{ color: X }}>{num(x)}</span></span>
            <input className="range-slider" type="range" min={chain.xMin} max={chain.xMax} step={0.05} value={x} onChange={(e) => moveX(Number(e.target.value))} />
          </label>
          <label className="control-field">
            <span className="control-label-row"><span>Enlarge around each point</span><span className="mono-val">×{num(zoom, 1)}</span></span>
            <input className="range-slider" type="range" min={0} max={lensMax} step={0.05} value={lens} aria-valuetext={`${num(zoom, 1)} times`} onChange={(e) => change({ lens: Number(e.target.value) })} />
          </label>
          <label className="control-field">
            <span className="control-label-row"><span>Step Δx</span><span className="mono-val">{num(dx)}</span></span>
            <input className="range-slider" type="range" min={DX_MIN} max={DX_MAX} step={0.01} value={dx} onChange={(e) => change({ dx: Number(e.target.value) })} />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <h2 className="panel-heading">One stretch after another</h2>
        <div className="insight-callout" style={{ whiteSpace: 'pre-line' }} aria-live={goal === null ? 'polite' : 'off'}>{explain({ ...view, lens }, chain)}</div>
        <div className="math-readout-box">
          <div className="readout-row">
            <span>Slope of g at x</span>
            {reached(1) ? <MathTex tex={`${chain.gPrimeTex === '2' ? "g'(x)" : chain.gPrimeTex} ${equals(step.inner)} ${formatNum(step.inner)}`} /> : <span>?</span>}
          </div>
          <div className="readout-row">
            <span>Slope of f at u</span>
            {done ? <MathTex tex={`${chain.fPrimeTex} ${equals(step.outer)} ${formatNum(step.outer)}`} /> : <span>?</span>}
          </div>
          <div className="readout-row">
            <span>Slope of f(g(x))</span>
            {done ? <MathTex tex={`f'(u)\\,g'(x) ${equals(slope)} ${formatNum(slope)}`} /> : <span>?</span>}
          </div>
        </div>
        <h3 className="panel-heading">Predict, then carry</h3>
        <div className="prompt-list">
          {PROMPTS.map((prompt) => (
            <button
              key={prompt.title}
              type="button"
              className={`prompt-card ${active === prompt ? 'is-active' : ''}`}
              style={PLAIN_TYPE}
              aria-pressed={active === prompt}
              onClick={() => open(prompt.view, prompt)}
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

export default ChainRuleGearsViz;
