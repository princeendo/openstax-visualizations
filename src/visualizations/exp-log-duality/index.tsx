import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent, type ReactNode } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, createPlotTransform } from '../shared/plot';
import {
  BASE_MAX,
  BASE_MIN,
  copies,
  exponentRange,
  fitExponent,
  nearestExponent,
  powerLabel,
  SHEET_MAX,
  SHEET_MIN,
  snapBase,
  turnPoint,
  type Point,
} from './math';

/** Both layouts use equal scales on the two axes. */
const WIDE = { w: 800, h: 720, font: 14, bounds: { xMin: -3, xMax: 5, yMin: -2.5, yMax: 4.7 } };
const NARROW = { w: 360, h: 341, font: 11.5, bounds: { xMin: -2.9, xMax: 4.7, yMin: -2.5, yMax: 4.7 } };

const narrowQuery = window.matchMedia('(max-width: 640px)');
function subscribeNarrow(onChange: () => void) {
  narrowQuery.addEventListener('change', onChange);
  return () => narrowQuery.removeEventListener('change', onChange);
}

type View = 'steps' | 'add' | 'slope';
type DragTarget = 'step' | 'p' | 'q' | 'guess' | 'tip' | 'corner';

const VIEWS: Array<{ id: View; label: string }> = [
  { id: 'steps', label: 'Equal steps' },
  { id: 'add', label: 'Two steps, p and q' },
  { id: 'slope', label: 'Slope at (0, 1)' },
];

const BASES = [
  { label: 'b = ½', value: 0.5 },
  { label: '1', value: 1 },
  { label: '2', value: 2 },
  { label: 'e', value: Math.E },
  { label: '3', value: 3 },
];

interface Setup {
  view: View;
  base: number;
  step: number;
  p: number;
  q: number;
  turn: number;
  /** How many times the student has walked two steps toward the shorter bars. */
  walk: number;
  /** True while the height at p + q is hidden and the student is placing a mark. */
  predicting: boolean;
  guess: number | null;
}

const START: Setup = { view: 'steps', base: 2, step: 1, p: 0.5, q: 1, turn: 0, walk: 0, predicting: false, guess: null };
const PREDICT: Partial<Setup> = { view: 'add', predicting: true, guess: 0.6 };

/** The longest caption in each view. A hidden copy reserves its height, so the plot stays still during a drag. */
const LONGEST_CAPTION: Record<View, string> = {
  steps:
    'Inputs are drawn about 0.0025 times wider. The input about 0.0025 has log −10.5. Multiply it by about 0.29 and the log goes down by 1.35 again. The input never reaches 0.',
  add: 'At −0.55 + (−0.55) the bar holds about 0.68 copies of u: 0.68 × 0.68 ≈ 0.47. Here u + v gives almost the same number, but only by chance.',
  slope:
    'The straight line just touches the curve at (0, 1). For a run of 1 it rises 1. This is ln e = 1, because e1 = e. The rise equals the run, and the line is parallel to y = x. This base is e ≈ 2.718.',
};

const PROMPTS: Array<{ title: string; description: string; setup: Partial<Setup> }> = [
  {
    title: '1. Take half a step',
    description:
      'A step of 1 doubles the bar. Predict what a step of ½ multiplies by. Is it 1.5? Two half steps must still double.',
    setup: {},
  },
  {
    title: '2. Take two different steps',
    description: 'One step reaches about 1.41 and the other reaches 2. Predict the height after both, then check.',
    setup: PREDICT,
  },
  {
    title: '3. Read the staircase from the other side',
    description:
      'Each bar to the left is half of the one before. Will a bar ever reach 0? Walk left to check. Then turn the sheet over and look for a log of 0.',
    setup: { step: 1 },
  },
  {
    title: '4. Multiply by 1',
    description: 'Every step now multiplies by 1. Predict the picture on the back of the sheet, then turn it over.',
    setup: { base: 1 },
  },
  {
    title: '5. Find the base e',
    description: 'Drag the tip of the triangle until its rise equals its run of 1. Which base gives that?',
    setup: { view: 'slope' },
  },
];

/** At most two decimals, without trailing zeros. */
const num = (v: number) => String(Number(v.toFixed(2)) || 0).replace('-', '−');

const isRounded = (v: number) => Math.abs(v - Number(v.toFixed(2))) > 1e-9;
/** An equals sign only when every value beside it is shown exactly. */
const eq = (...values: number[]) => (values.some(isRounded) ? '≈' : '=');
const about = (v: number) => `${isRounded(v) ? 'about ' : ''}${num(v)}`;

/** For use after a plus or times sign. */
const signed = (v: number) => (v < 0 ? `(${num(v)})` : num(v));

const IN = 'var(--math-secant)';
const OUT = 'var(--math-area)';
const In = ({ children }: { children: ReactNode }) => <strong style={{ color: IN }}>{children}</strong>;
const Out = ({ children }: { children: ReactNode }) => <strong style={{ color: OUT }}>{children}</strong>;

/** Zero line height, so that a superscript does not make its line taller and move the plot. */
const Sup = ({ children }: { children: ReactNode }) => <sup style={{ lineHeight: 0 }}>{children}</sup>;

export function ExpLogDualityViz() {
  const [state, setState] = useState<Setup>(START);
  const [activePrompt, setActivePrompt] = useState(-1);
  const [walked, setWalked] = useState(0);
  const [dragging, setDragging] = useState<DragTarget | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const narrow = useSyncExternalStore(subscribeNarrow, () => narrowQuery.matches);

  const L = narrow ? NARROW : WIDE;
  const plot = createPlotTransform(L.bounds, L.w, L.h);
  const unit = L.w / (L.bounds.xMax - L.bounds.xMin);

  const { view, base, turn, walk, predicting, guess } = state;
  const { lo, hi } = exponentRange(base);
  const step = Math.min(state.step, hi);
  const p = fitExponent(state.p, base);
  const q = fitExponent(state.q, base, p);
  const f = (x: number) => base ** x;
  const u = f(p);
  const v = f(q);
  const uv = f(p + q);
  const rise = Math.log(base);
  const baseName = base === Math.E ? 'e' : num(base);

  useEffect(() => {
    if (walked === walk) return;
    if (walk === 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setWalked(walk);
      return;
    }
    const frame = requestAnimationFrame(() => setWalked((old) => Math.min(walk, old + 0.025)));
    return () => cancelAnimationFrame(frame);
  }, [walk, walked]);
  // Shifting x by w and magnifying heights by b^w maps the curve onto itself, so only the bars and numbers move.
  const perWalk = (base > 1 ? 2 : -2) * step;
  const w = walk === 0 ? 0 : walked * perWalk;
  const walkEnd = walk * perWalk;

  const c = Math.cos(Math.PI * turn);
  const back = turn > 0.5;
  // Labels would pile up while the sheet is nearly edge-on.
  const readable = Math.abs(c) > 0.4;

  const change = (next: Partial<Setup>) => {
    setState((old) => ({ ...old, predicting: false, guess: null, walk: 0, ...next }));
    setActivePrompt(-1);
  };
  const setP = (raw: number) => change({ p: fitExponent(raw, base, q), q });
  const setQ = (raw: number) => change({ p, q: fitExponent(raw, base, p) });
  const setGuess = (raw: number) => setState((old) => ({ ...old, guess: clamp(raw, 0.2, 4.4) }));

  /** Sheet coordinates (exponent, power) to the screen. */
  const at = (x: number, y: number): Point => {
    const t = turnPoint({ x, y }, c);
    return { x: plot.toScreenX(t.x), y: plot.toScreenY(t.y) };
  };
  const path = (points: Array<[number, number]>) =>
    points
      .map(([x, y], i) => {
        const s = at(x, y);
        return `${i ? 'L' : 'M'} ${s.x.toFixed(2)} ${s.y.toFixed(2)}`;
      })
      .join(' ');
  const box = (x: number, half: number, y0: number, y1: number) =>
    `${path([[x - half, y0], [x + half, y0], [x + half, y1], [x - half, y1]])} Z`;

  const drag = (event: PointerEvent<SVGSVGElement>, target: DragTarget) => {
    const rect = svgRef.current!.getBoundingClientRect();
    const pointer = {
      x: plot.toWorldX(((event.clientX - rect.left) / rect.width) * L.w),
      y: plot.toWorldY(((event.clientY - rect.top) / rect.height) * L.h),
    };
    if (target === 'corner') {
      const cos = clamp((pointer.x - pointer.y) / (SHEET_MIN - SHEET_MAX), -1, 1);
      change({ turn: Math.acos(cos) / Math.PI });
      return;
    }
    if (target === 'guess' || target === 'tip') {
      if (Math.abs(c) < 0.2) return;
      const height = (pointer.x + pointer.y) / 2 - (pointer.x - pointer.y) / 2 / c;
      if (target === 'guess') setGuess(height);
      // A few pixels wide, so that a finger can rest on e.
      else change({ base: Math.abs(height - 2) * unit < 4 ? Math.E : snapBase(Math.exp(height - 1)) });
      return;
    }
    const x = Math.round(nearestExponent(base, pointer, c, lo, hi) * 20) / 20;
    if (target === 'step') change({ step: clamp(x, 0.5, 2) });
    else if (target === 'p') setP(x);
    else setQ(x - p);
  };

  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    const target = (event.target as Element).closest('[data-drag]')?.getAttribute('data-drag') as DragTarget | null;
    if (!target) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(target);
  };

  const halo = {
    stroke: 'var(--math-canvas-bg)',
    strokeWidth: 4,
    paintOrder: 'stroke' as const,
    fontSize: L.font,
    fontWeight: 700,
  };

  /** Text that stays upright, pushed from a sheet point by pixels along the sheet's own axes. */
  const label = (key: string, x: number, y: number, along: number, up: number, text: ReactNode, fill: string) => {
    if (!readable) return null;
    const s = at(x, y);
    const dx = back ? up : along;
    const dy = back ? along : up;
    return (
      <text
        key={key}
        x={s.x + dx}
        y={s.y - dy + L.font * 0.35}
        textAnchor={Math.abs(dx) < 3 ? 'middle' : dx < 0 ? 'end' : 'start'}
        fill={fill}
        {...halo}
      >
        {text}
      </text>
    );
  };

  // Each step raises one bar from the height of the bar before it.
  type Step = { key: string; from: number; size: number; lane: number; name: string };
  const steps: Step[] = [];
  const barWidth = narrow ? 0.13 : 0.11;
  if (view === 'steps') {
    for (let k = Math.ceil((lo - w) / step - 1e-9) + 1; k * step + w <= hi + 1e-9; k += 1) {
      steps.push({ key: `${k}`, from: (k - 1) * step + w, size: step, lane: back ? -0.85 : -0.55, name: `+${num(step)}` });
    }
  } else if (view === 'add') {
    // Turned over, the names sit beside the arrows, so the lanes need more room.
    const opposite = p * q < 0 ? 1 : 0;
    const lane = (i: number) => (back ? -0.5 - (opposite ? 0.8 : 0.95) * i : -0.55 - 0.5 * i);
    steps.push({ key: 'p', from: 0, size: p, lane: lane(0), name: back ? 'log u' : 'p' });
    steps.push({ key: 'pq', from: p, size: q, lane: lane(opposite), name: back ? 'log v' : 'q' });
    if (Math.abs(p - q) > 0.02) {
      steps.push({ key: 'q', from: 0, size: q, lane: lane(opposite + 1), name: back ? 'log v' : 'q' });
    }
  }
  const firstBar = view === 'steps' ? steps[0].from : 0;
  const factor = f(step);
  // The curve stops short of p + q while the student is predicting the height there.
  const curveEnd = predicting ? Math.max(p, q) : 5.5;
  const curve: Array<[number, number]> = [];
  for (let i = 0; i <= 260; i += 1) {
    const x = SHEET_MIN + ((curveEnd - SHEET_MIN) * i) / 260;
    if (x <= SHEET_MAX && f(x) <= SHEET_MAX) curve.push([x, f(x)]);
  }
  const ghost = curve.map(([x, y], i) => `${i ? 'L' : 'M'} ${plot.toScreenX(x)} ${plot.toScreenY(y)}`).join(' ');
  const xNumbers: number[] = [];
  for (let n = Math.ceil(SHEET_MIN - w); n <= SHEET_MAX - w; n += 1) if (n !== 0 || w !== 0) xNumbers.push(n);
  // The small end of the curve leaves the sheet but does not stop there.
  const [tip, beforeTip] = (base > 1 ? curve : curve.slice().reverse()).map(([x, y]) => at(x, y));
  const tipAngle = (Math.atan2(tip.y - beforeTip.y, tip.x - beforeTip.x) * 180) / Math.PI;
  const lineEnd = Math.min(SHEET_MAX, (rise > 0 ? SHEET_MAX - 1 : 1 - SHEET_MIN) / Math.abs(rise));
  const labelEvery = Math.ceil((L.font * 2.6) / (step * unit));
  const side = base >= 1 ? -1 : 1;

  // Near the right edge of the back, a name beside the bar would be cut off.
  const atEdge = back && uv > 3.8;
  const guessedSum = !predicting && guess !== null && Math.abs(guess - u - v) * unit < L.font * 1.2;

  const handle = (target: DragTarget, x: number, y: number, fill: string) => {
    const s = at(x, y);
    return (
      <g data-drag={target} style={{ cursor: dragging === target ? 'grabbing' : 'grab', touchAction: 'none' }}>
        <circle cx={s.x} cy={s.y} r={20} fill="transparent" />
        <circle cx={s.x} cy={s.y} r={narrow ? 7 : 8.5} fill={fill} stroke="var(--math-handle-ring)" strokeWidth={2.5} />
      </g>
    );
  };

  const corner = at(SHEET_MIN, SHEET_MAX);
  const power = (x: string) => (
    <>
      {baseName}
      <Sup>{x}</Sup>
    </>
  );

  const powerText = (x: number) => powerLabel(base, x) ?? power(num(x));
  const aboutPower = (x: number) => {
    const text = powerLabel(base, x);
    return text && !text.includes('/') && Number(text) !== f(x) ? `about ${text}` : powerText(x);
  };
  const svgPower = (x: number) =>
    powerLabel(base, x) ?? (
      <>
        {baseName}
        <tspan dy="-0.45em" fontSize="0.8em">
          {num(x)}
        </tspan>
      </>
    );
  const whole = Math.floor(factor + 1e-9);

  const caption = () => {
    if (predicting) {
      return (
        <>
          <Out>{power(num(p))} {eq(base, p, u)} {num(u)}</Out> and <Out>{power(num(q))} {eq(base, q, v)} {num(v)}</Out>. How high is the bar at{' '}
          <In>{num(p)} + {signed(q)}</In>? Drag the dashed mark, then check.
        </>
      );
    }
    if (view === 'slope') {
      if (back) {
        return base === 1 ? (
          <>The line is now upright. The input 1 has every output, so there is no logarithm to base 1.</>
        ) : (
          <>
            The same triangle now goes <In>1 up</In> and <Out>{about(rise)} across</Out>, and ln {baseName} {eq(rise)} {num(rise)}.
            {base === Math.E && ' This curve is ln x, the logarithm to base e.'}
          </>
        );
      }
      if (base === 1) return <>The run is 1 and the rise is 0. The line is level: ln 1 = 0, because e<Sup>0</Sup> = 1.</>;
      return (
        <>
          The straight line just touches the curve at (0, 1). For a <In>run of 1</In> it{' '}
          <Out>{rise > 0 ? 'rises' : 'falls'} {about(Math.abs(rise))}</Out>.{' '}
          {base === Math.E ? (
            <>
              This is ln e = 1, because e<Sup>1</Sup> = e. The rise equals the run, and the line is parallel to y = x. This
              base is e ≈ 2.718.
            </>
          ) : (
            <>
              {rise > 0 ? 'This rise is' : 'A fall is a negative rise:'} ln&nbsp;{baseName}&nbsp;{eq(rise)}&nbsp;{num(rise)}, the logarithm to base e: e<Sup>{num(rise)}</Sup>&nbsp;{eq(rise)}&nbsp;{baseName}.
            </>
          )}
        </>
      );
    }
    if (base === 1 && back) {
      return <>The input 1 has every output, so this is not a function. There is no logarithm to base 1.</>;
    }
    if (view === 'steps' && walk > 0) {
      const last = base > 1 ? Math.ceil((lo - walkEnd) / step - 1e-9) : Math.floor((hi - walkEnd) / step + 1e-9);
      const next = base > 1 ? -step : step;
      return back ? (
        <>
          Inputs are drawn {aboutPower(walkEnd)} times wider. The input <Out>{powerText(last * step)}</Out> has log{' '}
          <In>{num(last * step)}</In>. Multiply it by {aboutPower(next)} and the log goes {base > 1 ? 'down' : 'up'} by{' '}
          {num(step)} again. The input never reaches 0.
        </>
      ) : (
        <>
          Heights are drawn {aboutPower(walkEnd)} times taller. The shortest bar here is{' '}
          <Out>{aboutPower(last * step)}</Out>. The next one is {aboutPower(next)} of that, so it is above 0 too.
        </>
      );
    }
    if (view === 'steps') {
      return back ? (
        <>
          The old heights are now the inputs. <Out>Multiply the input by {about(factor)}</Out>, and the log goes up by{' '}
          <In>{about(step)}</In>.{base === Math.E && ' The log to base e is called ln x.'}
        </>
      ) : (
        <>
          Each step <In>adds {about(step)}</In> to x and <Out>multiplies the bar by {about(factor)}</Out>.
          {base === 1
            ? ' Nothing changes, so the graph is level.'
            : base > 1
              ? factor - whole < 1e-6
                ? ' Each shade is one copy of the bar before.'
                : `${whole === 1 ? ' The light part is the bar before. The dark part' : ` From the bottom, there are ${whole} full copies of the bar before. The top part`} is ${about(factor - whole)} of another copy.`
              : ' The dashed outline is the bar before.'}
        </>
      );
    }
    return back ? (
      <>
        log(<Out>{num(u)} × {num(v)}</Out>) {eq(u, v, p, q, base)} <In>{num(p)} + {signed(q)} {eq(p, q)} {num(p + q)}</In>, with base {baseName}. Multiplying
        inputs adds their logs.
      </>
    ) : (
      <>
        At <In>{num(p)} + {signed(q)}</In> the bar holds {about(v)} {v === 1 ? 'copy' : 'copies'} of u:{' '}
        <Out>{num(u)} × {num(v)} {eq(u, v, uv)} {num(uv)}</Out>.{' '}
        {Math.abs(uv - u - v) < 0.02
          ? `Here u + v gives ${Math.abs(uv - u - v) < 1e-9 ? '' : 'almost '}the same number, but only by chance.`
          : `Adding the heights would give ${about(u + v)}.`}
      </>
    );
  };

  const slider = (
    name: string,
    value: number,
    text: string,
    min: number,
    max: number,
    onChange: (value: number) => void,
    stepSize: number | 'any' = 0.05,
  ) => (
    <label className="control-field">
      <div className="control-label-row">
        <span>{name}</span>
        <span className="mono-val">{text}</span>
      </div>
      <input
        className="range-slider"
        type="range"
        aria-label={name}
        aria-valuetext={text}
        min={min}
        max={max}
        step={stepSize}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="View">
            {VIEWS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${view === item.id ? 'is-selected' : ''}`}
                aria-pressed={view === item.id}
                onClick={() => change({ view: item.id })}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="preset-pills" role="group" aria-label="Base">
            {BASES.map((item) => (
              <button
                key={item.label}
                type="button"
                className={`btn btn-sm ${base === item.value ? 'is-selected' : ''}`}
                aria-label={`Base ${item.label.replace('b = ', '')}`}
                aria-pressed={base === item.value}
                // In the slope view, e is for the student to find.
                style={{ visibility: view === 'slope' && item.value === Math.E && base !== Math.E ? 'hidden' : undefined }}
                onClick={() => change({ base: item.value })}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="insight-callout" aria-live="polite" style={{ marginBottom: '0.75rem', display: 'grid' }}>
          <div style={{ gridArea: '1 / 1' }}>{caption()}</div>
          <div aria-hidden="true" style={{ gridArea: '1 / 1', visibility: 'hidden' }}>
            {LONGEST_CAPTION[view]}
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
            aria-label={
              back
                ? `The back of the sheet: the logarithm to base ${baseName}, with powers along the bottom and exponents up the side`
                : `The graph of ${baseName} to the power x, with bars that show each step in x multiplying the height`
            }
          >
            {/* The sheet, with its own grid. The back is a shade darker. */}
            <path
              d={path([[SHEET_MIN, SHEET_MIN], [SHEET_MAX, SHEET_MIN], [SHEET_MAX, SHEET_MAX], [SHEET_MIN, SHEET_MAX]]) + ' Z'}
              fill={back ? 'var(--bg-subtle)' : 'var(--math-canvas-bg)'}
              fillOpacity={0.6}
              stroke="var(--math-grid-major)"
              strokeWidth={1.5}
            />
            {xNumbers.map((n) => (
              <path key={n} d={path([[n + w, SHEET_MIN], [n + w, SHEET_MAX]])} stroke="var(--math-grid-major)" strokeOpacity={0.6} />
            ))}
            {w === 0 &&
              [-2, -1, 1, 2, 3, 4].map((n) => (
                <path key={n} d={path([[SHEET_MIN, n], [SHEET_MAX, n]])} stroke="var(--math-grid-major)" strokeOpacity={0.6} />
              ))}
            {view === 'steps' && (
              <>
                <path
                  d={`${path([[SHEET_MIN, SHEET_MIN], [SHEET_MAX, SHEET_MIN], [SHEET_MAX, 0], [SHEET_MIN, 0]])} Z`}
                  fill="var(--math-tangent)"
                  fillOpacity={0.07}
                />
                {label('none', back ? 4.1 : walk > 0 && Math.abs(walkEnd) < 2.5 ? 3.3 : 1.6, back ? -1.3 : -1.7, 0, 0, back ? '− no inputs' : walk > 0 ? '− no bar reaches here' : '− below 0', 'var(--math-tangent)')}
              </>
            )}

            {((turn > 0 && w === 0) || view === 'slope') && (
              <g>
                <path
                  d={`M ${plot.toScreenX(SHEET_MIN)} ${plot.toScreenY(SHEET_MIN)} L ${plot.toScreenX(SHEET_MAX)} ${plot.toScreenY(SHEET_MAX)}`}
                  stroke="var(--math-axis)"
                  strokeWidth={1.5}
                  strokeDasharray="7 5"
                />
                <text x={plot.toScreenX(view === 'slope' ? -1.3 : 4)} y={plot.toScreenY(view === 'slope' ? -1.75 : 3.6)} fill="var(--math-axis-label)" {...halo}>
                  y = x
                </text>
              </g>
            )}
            {turn > 0 && w === 0 && (
              <path d={ghost} fill="none" stroke="var(--math-curve)" strokeOpacity={0.45} strokeWidth={2} strokeDasharray="5 5" />
            )}

            {/* Axes: color follows the quantity, so exponents stay orange when they run vertically. */}
            <path d={path([[SHEET_MIN, 0], [SHEET_MAX, 0]])} stroke={IN} strokeWidth={2} />
            {w >= SHEET_MIN && w <= SHEET_MAX && <path d={path([[w, SHEET_MIN], [w, SHEET_MAX]])} stroke={OUT} strokeWidth={2} />}

            {/* The staircase */}
            {view !== 'slope' && (
              <>
                <path d={box(firstBar, barWidth, 0, f(firstBar))} fill={OUT} fillOpacity={0.24} stroke={OUT} strokeWidth={1.4} />
                {steps.map((s) => {
                  const to = s.from + s.size;
                  const start = at(s.from, s.lane);
                  const end = at(to, s.lane);
                  const hidden = predicting && s.key === 'pq';
                  const before = f(s.from);
                  const height = f(to);
                  const length = Math.hypot(end.x - start.x, end.y - start.y);
                  const ux = (end.x - start.x) / (length || 1);
                  const uy = (end.y - start.y) / (length || 1);
                  return (
                    <g key={s.key}>
                      {!hidden && (
                        <>
                          {copies(height, before).map(([low, high], i) => (
                            <path
                              key={i}
                              d={box(to, barWidth, low, high)}
                              fill={OUT}
                              fillOpacity={i % 2 ? 0.55 : 0.24}
                              stroke={OUT}
                              strokeWidth={1.4}
                            />
                          ))}
                          {/* The bar before, carried across, shows what the step multiplied. */}
                          <path d={path([[s.from, before], [to, before]])} stroke={IN} strokeWidth={2} strokeDasharray="4 3" />
                          {height < before && (
                            <path d={box(to, barWidth, height, before)} fill="none" stroke={OUT} strokeDasharray="3 3" />
                          )}
                        </>
                      )}
                      <path
                        d={`M ${start.x} ${start.y} L ${end.x} ${end.y} M ${end.x - 6 * ux - 4 * uy} ${end.y - 6 * uy + 4 * ux} L ${end.x} ${end.y} L ${end.x - 6 * ux + 4 * uy} ${end.y - 6 * uy - 4 * ux}`}
                        fill="none"
                        stroke={IN}
                        strokeWidth={2.4}
                      />
                      <circle cx={start.x} cy={start.y} r={3} fill={IN} />
                      {(view === 'add' || step * unit > L.font * 2.6) &&
                        label('lane', s.from + s.size / 2, s.lane, 0, back ? -8 : -L.font, s.name, IN)}
                    </g>
                  );
                })}
              </>
            )}

            <path d={path(curve)} fill="none" stroke="var(--math-curve)" strokeWidth={2.8} />
            {!predicting && base !== 1 && (
              <path
                d="M -9 -5 L 0 0 L -9 5"
                transform={`translate(${tip.x} ${tip.y}) rotate(${tipAngle})`}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth={2.8}
              />
            )}
            {back && base !== 1 && walk === 0 &&
              label('onward', base > 1 ? SHEET_MIN : SHEET_MAX, base > 1 ? f(SHEET_MIN) : f(SHEET_MAX), base > 1 ? 12 : -L.font * 2.6, base > 1 && narrow ? 44 : 14, base > 1 ? 'keeps going down' : 'keeps going up', 'var(--math-curve)')}

            {/* Axis numbers go over the bars and the curve so that they stay readable. */}
            {xNumbers.map((n) => label(`x${n}`, n + w, 0, 0, back ? -9 : -L.font, num(n), IN))}
            {w === 0 && [1, 2, 3, 4].map((n) => label(`y${n}`, 0, n, back ? -L.font : -barWidth * unit - 6, 0, num(n), OUT))}
            {label('xName', SHEET_MAX, 0, back ? -14 : -30, back ? 10 : L.font, back ? (base === 1 ? '' : `${base === Math.E ? 'ln x = ' : ''}log base ${baseName}`) : 'x', IN)}
            {w === 0 && label('yName', 0, SHEET_MAX, back ? L.font : 10, back ? -40 : -14, back ? 'x' : `${baseName}ˣ`, OUT)}

            {/* The slope at (0, 1): run 1, rise ln b */}
            {view === 'slope' && (
              <>
                <path
                  d={path([[SHEET_MIN, 1 + rise * SHEET_MIN], [lineEnd, 1 + rise * lineEnd]])}
                  stroke="var(--math-tangent)"
                  strokeWidth={2.4}
                />
                <path d={`${path([[0, 1], [1, 1], [1, 1 + rise]])} Z`} fill={OUT} fillOpacity={0.16} />
                <path d={path([[0, 1], [1, 1]])} stroke={IN} strokeWidth={4} />
                <path d={path([[1, 1], [1, 1 + rise]])} stroke={OUT} strokeWidth={4} />
                {label('run', 0.5, 1, 0, rise >= 0 ? (back ? -8 : -L.font) : back ? 8 : L.font, back ? '1 up' : 'run 1', IN)}
                {label('rise', 1, 1 + rise / 2, back ? L.font : 10, 0, `${back ? '' : 'rise '}${isRounded(rise) ? '≈ ' : ''}${num(rise)}${back ? ' across' : ''}`, OUT)}
              </>
            )}

            {/* Names of the heights */}
            {view === 'steps' &&
              [firstBar, ...steps.map((s) => s.from + s.size)].map((x) =>
                (w !== 0 || x !== 0) && Math.round((x - w) / step) % labelEvery === 0
                  ? label(`h${x}`, x, f(x), side * 8, 11, svgPower(x - w), OUT)
                  : null,
              )}
            {view === 'steps' &&
              walk > 0 &&
              label('scale', base > 1 ? -0.8 : 2.6, 3.4, 0, 0, <>{back ? 'inputs' : 'heights'} × {svgPower(w)}</>, 'var(--text-primary)')}
            {view === 'add' && (
              <>
                {label('u', p, u, side * 9, 11, Math.abs(p - q) > 0.02 ? 'u' : 'u = v', OUT)}
                {Math.abs(p - q) > 0.02 && label('v', q, v, side * 9, 11, 'v', OUT)}
                {!predicting && label('uv', p + q, uv, side * (atEdge ? 18 : 9), atEdge ? 0 : Math.min(Math.abs(p), Math.abs(q)) < 0.2 ? 24 : 12, 'uv', OUT)}
                {!predicting && u + v <= SHEET_MAX && (
                  <>
                    <path
                      d={path([[p + q - 0.24, u + v], [p + q + 0.24, u + v]])}
                      stroke="var(--math-axis)"
                      strokeWidth={2.4}
                      strokeDasharray="5 3"
                    />
                    {Math.abs(u + v - uv) * unit > 24
                      ? label('sum', p + q, u + v, 0, back ? 7 : L.font * 0.9, guessedSum ? 'u + v, your guess' : 'u + v', 'var(--math-axis-label)')
                      : label('sum', p + q + 0.24, u + v, 8, back && !atEdge ? 8 : 0, 'u + v', 'var(--math-axis-label)')}
                  </>
                )}
                {guess !== null && !guessedSum && (
                  <>
                    <path
                      d={path([[p + q - 0.24, guess], [p + q + 0.24, guess]])}
                      stroke="var(--text-primary)"
                      strokeWidth={2.4}
                      strokeDasharray="5 3"
                    />
                    {label('guess', p + q + 0.24, guess, 8, 0, 'your guess', 'var(--text-primary)')}
                  </>
                )}
              </>
            )}

            {view === 'steps' && w === 0 && handle('step', step, factor, 'var(--math-handle-p)')}
            {view === 'add' && !predicting && (
              <>
                {handle('p', p, u, 'var(--math-handle-p)')}
                {handle('q', p + q, uv, 'var(--math-handle-p)')}
              </>
            )}
            {predicting && guess !== null && handle('guess', p + q, guess, 'var(--text-primary)')}
            {view === 'slope' && handle('tip', 1, 1 + rise, 'var(--math-tangent)')}

            {/* Lift this corner to turn the sheet over */}
            {!predicting && (
              <g data-drag="corner" style={{ cursor: 'grab', touchAction: 'none' }}>
                <circle cx={corner.x} cy={corner.y} r={26} fill="transparent" />
                <path
                  d={`${path([[SHEET_MIN, SHEET_MAX], [SHEET_MIN + 0.4, SHEET_MAX], [SHEET_MIN, SHEET_MAX - 0.4]])} Z`}
                  fill="var(--math-axis)"
                />
                {turn === 0 && base >= 1 && (
                  <text x={corner.x + 0.5 * unit} y={corner.y + L.font + 3} fontSize={L.font} fontWeight={600} fill="var(--math-axis-label)">
                    turn over
                  </text>
                )}
              </g>
            )}
          </svg>
        </div>

        {predicting ? (
          <div className="viz-controls-row" style={{ gridTemplateColumns: '1fr auto', alignItems: 'end' }}>
            {slider('Your guess', guess ?? 0.6, num(guess ?? 0.6), 0.2, 4.4, setGuess)}
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => setState((old) => ({ ...old, predicting: false }))}
            >
              Show the bar
            </button>
          </div>
        ) : (
          <div className="viz-controls-row" style={narrow ? undefined : { gridTemplateColumns: '1fr 1fr' }}>
            {slider('Base b', base, base === Math.E ? 'e ≈ 2.72' : num(base), BASE_MIN, BASE_MAX, (b) => change({ base: snapBase(b) }))}
            {view === 'steps' && slider(back ? 'Step in the log' : 'Step in x', step, num(step), 0.5, 2, (s) => change({ step: s }))}
            {view === 'add' && (
              <>
                {slider('First step p', p, num(p), -2, 2, setP)}
                {slider('Second step q', q, num(q), -2, 2, setQ)}
              </>
            )}
            {slider('Turn the sheet over', turn, back ? 'back: log' : 'front: power', 0, 1, (t) => change({ turn: t }), 0.02)}
            {view === 'steps' && base !== 1 && (
              <div className="preset-pills" style={{ alignSelf: 'end' }}>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => setState((old) => ({ ...old, walk: old.walk + 1 }))}
                >
                  2 steps {back ? (base > 1 ? 'down ↓' : 'up ↑') : base > 1 ? 'left ←' : 'right →'}, {aboutPower(perWalk)}×{' '}
                  {back ? 'wider' : 'taller'}
                </button>
                <button type="button" className="btn btn-sm" disabled={walk === 0} onClick={() => change({})}>
                  Back to the start
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Add on one axis, multiply on the other</h2>
        </div>

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>
            Predict, then drag
          </h3>
          <div className="prompt-list">
            {PROMPTS.map((prompt, i) => (
              <button
                key={prompt.title}
                type="button"
                className={`prompt-card ${activePrompt === i ? 'is-active' : ''}`}
                onClick={() => {
                  setState({ ...START, ...prompt.setup });
                  setActivePrompt(i);
                }}
              >
                <span className="prompt-title">{prompt.title}</span>
                <span className="prompt-desc">{prompt.description}</span>
              </button>
            ))}
          </div>
        </div>

        {/* The rule would give away the prediction. */}
        {!predicting && (
          <div className="math-readout-box">
            <div className="readout-row">
              <span>Add exponents</span>
              <MathTex tex={String.raw`b^{p+q} = b^p\, b^q`} />
            </div>
            <div className="readout-row">
              <span>Same fact, turned over</span>
              <MathTex tex={String.raw`\log_b(uv) = \log_b u + \log_b v`} />
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}

export default ExpLogDualityViz;
