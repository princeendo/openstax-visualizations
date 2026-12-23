import { useRef, useState, useSyncExternalStore, type PointerEvent, type ReactNode } from 'react';
import { MathTex } from '../../components/MathTex';
import { nearestExponent, turnPoint } from '../exp-log-duality/math';
import { clamp, createPlotTransform } from '../shared/plot';
import {
  BASE_MAX,
  BASE_MIN,
  CLEAR_MOVE,
  SHEET_MAX,
  SHEET_MIN,
  baseThatFits,
  baseWithFootprint,
  fitInput,
  footprint,
  inputRange,
  snapBase,
  snapTo,
} from './math';

/** Both layouts use equal scales on the two axes. */
const BOUNDS = { xMin: -3.1, xMax: 4.9, yMin: -3.2, yMax: 4.7 };
const WIDE = { w: 720, h: 711, font: 14 };
const NARROW = { w: 360, h: 355.5, font: 11.5 };

const WIDTH_MIN = 0.5;

const narrowQuery = window.matchMedia('(max-width: 640px)');
function subscribeNarrow(onChange: () => void) {
  narrowQuery.addEventListener('change', onChange);
  return () => narrowQuery.removeEventListener('change', onChange);
}

type View = 'triangle' | 'why' | 'widen';
type DragTarget = 'p' | 'foot' | 'corner' | 'guess' | 'copy' | 'widen';

interface Setup {
  view: View;
  base: number;
  p: number;
  /** The inputs that P has visited. The slopes there stay on the page. */
  seen: [number, number];
  /** The inputs that P has visited since the base or the side last changed. A general statement waits for these. */
  since: [number, number];
  turn: number;
  /** True while the tangent is hidden and the student is tilting a guess. */
  predicting: boolean;
  guess: number | null;
  slide: number;
  stretch: number;
  /** e^x with every horizontal length multiplied by this. */
  width: number;
}

const START: Setup = {
  view: 'triangle',
  base: 2,
  p: 0,
  seen: [0, 0],
  since: [0, 0],
  turn: 0,
  predicting: false,
  guess: null,
  slide: 1,
  stretch: 1,
  width: 1,
};
const PREDICT: Setup = { ...START, predicting: true, guess: 0 };

const PROMPTS: Array<{ title: string; description: string; setup: Partial<Setup> }> = [
  {
    title: '1. Guess a slope',
    description: 'How steep is 2ˣ at x = 0? Tilt the dashed line to your guess, then check it.',
    setup: PREDICT,
  },
  {
    title: '2. Climb the curve',
    description: 'Drag P up. The height doubles at each whole step. Predict what the footprint of the triangle does.',
    setup: {},
  },
  {
    title: '3. Copy the triangle',
    description: 'The curve and its triangle were slid 1 to the right. How much taller must they become to land on 2ˣ?',
    setup: { view: 'why' },
  },
  {
    title: '4. Make slope equal height',
    description: 'Drag the foot until the slope bar meets the height bar. Then move P. Do the bars separate again?',
    setup: { p: 0.5, seen: [-1.5, 1.5] },
  },
  {
    title: '5. Widen eˣ into 2ˣ',
    description: 'On eˣ, height 2 sits at x = ln 2. Where does it sit on 2ˣ? Drag it there, and watch the footprint of 1.',
    setup: { view: 'widen' },
  },
  {
    title: '6. Make the curve fall',
    description: 'At b = 1 the tangent is level. Lower b to 0.5. First predict: on which side of P will the foot be?',
    setup: { base: 1, p: 0 },
  },
  {
    title: '7. Turn over to ln x',
    description: 'Is ln x steeper near x = 0 or far out? Predict, turn the sheet over, then drag P.',
    setup: { base: Math.E, p: 1 },
  },
];

/** The longest caption in each view. A hidden copy reserves its height, so the plot stays still during a drag. */
const LONGEST_CAPTION: Record<View, string> = {
  triangle:
    'Rise 14.21 over run 0.45 ≈ slope 14.21. The rise is the old footprint, the same at every point. So the curve is steep at small inputs and gentle at large ones. The foot is off the sheet.',
  why: 'Slid by −1.5 and stretched × 0.35, the copy lies on 2ˣ. Its triangle has the same footprint and is 0.35 times as tall, so the slope at −1.5 is 0.35 times the slope at 0.',
  widen:
    'Widening eˣ multiplies every length along x and changes no height. Drag the point at height 2 until the curve lies on the pale curve 2ˣ.',
};

/** At most two decimals, without trailing zeros. */
const num = (v: number) => String(Number(v.toFixed(2)) || 0).replace('-', '−');
/** An equals sign only when every value beside it is shown exactly. */
const eq = (...values: number[]) => (values.some((v) => Math.abs(v - Number(v.toFixed(2))) > 1e-9) ? '≈' : '=');

const IN = 'var(--math-secant)';
const OUT = 'var(--math-area)';
const SLOPE = 'var(--math-tangent)';
const Tint = ({ color, children }: { color: string; children: ReactNode }) => (
  <strong style={{ color }}>{children}</strong>
);

export function ExpSelfDerivativeViz() {
  const [state, setState] = useState<Setup>(PREDICT);
  const [activePrompt, setActivePrompt] = useState(0);
  const [dragging, setDragging] = useState<DragTarget | null>(null);
  /** The rules name the footprint 1/ln b only after a widened e^x has landed. */
  const [named, setNamed] = useState(false);
  /** Pointer position minus foot position at the start of a foot drag. */
  const footGrab = useRef(0);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const narrow = useSyncExternalStore(subscribeNarrow, () => narrowQuery.matches);

  const L = narrow ? NARROW : WIDE;
  const plot = createPlotTransform(BOUNDS, L.w, L.h);
  const { toScreenX: X, toScreenY: Y } = plot;
  const unit = L.w / (BOUNDS.xMax - BOUNDS.xMin);

  const { view, base, turn, predicting, guess, slide, stretch, width } = state;
  const c = Math.cos(Math.PI * turn);
  const back = turn > 0.5;
  const flat = turn === 0 || turn === 1;
  const isE = base === Math.E;
  const baseName = isE ? 'e' : num(base);
  const f = (x: number) => base ** x;

  const p = fitInput(state.p, base);
  const h = f(p);
  const foot = footprint(base);
  const hasFoot = base !== 1;
  const rate = Math.log(base);
  /** The slope of the graph as it lies on the page. */
  const slope = back ? foot / h : rate * h;
  const footOff = p - foot < SHEET_MIN || p - foot > SHEET_MAX;
  const moved = state.since[1] - state.since[0] >= CLEAR_MOVE;
  /** On e^x, the height b sits at this input. */
  const mark = rate * width;
  const widthMax = Math.min(3, Math.round(30 / rate) / 20);
  const widened = width === foot;
  const widenVerb = base > Math.E ? 'Narrow' : 'Widen';
  const landed = Math.abs(stretch - f(slide)) < 1e-9;

  const change = (next: Partial<Setup>) => {
    setState((old) => {
      const merged = { ...old, predicting: false, guess: null, ...next };
      if (merged.base === old.base && merged.turn === old.turn) return merged;
      const start = fitInput(merged.p, merged.base);
      return { ...merged, since: [start, start], width: 1 };
    });
    setActivePrompt(-1);
  };
  const setP = (raw: number) => {
    const next = fitInput(raw, base);
    const grow = ([lo, hi]: [number, number]): [number, number] => [Math.min(lo, next), Math.max(hi, next)];
    change({ p: next, seen: grow(state.seen), since: grow(state.since) });
  };
  const setWidth = (raw: number, tolerance: number) => {
    const next = snapTo(raw, foot, tolerance);
    change({ width: next });
    if (next === foot) setNamed(true);
  };
  const setGuess = (raw: number) => setState((old) => ({ ...old, guess: clamp(Math.round(raw * 20) / 20, -1, 2) }));

  /** Sheet coordinates (exponent, power) to the screen. */
  const at = (x: number, y: number) => {
    const t = turnPoint({ x, y }, c);
    return { x: X(t.x), y: Y(t.y) };
  };
  const path = (points: Array<[number, number]>) =>
    points
      .map(([x, y], i) => {
        const s = at(x, y);
        return `${i ? 'L' : 'M'} ${s.x.toFixed(2)} ${s.y.toFixed(2)}`;
      })
      .join(' ');

  const toWorld = (event: PointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current!.getBoundingClientRect();
    return {
      x: plot.toWorldX(((event.clientX - rect.left) / rect.width) * L.w),
      y: plot.toWorldY(((event.clientY - rect.top) / rect.height) * L.h),
    };
  };
  const drag = (event: PointerEvent<SVGSVGElement>, target: DragTarget) => {
    const pointer = toWorld(event);
    if (target === 'corner') {
      const raw = Math.acos(clamp((pointer.x - pointer.y) / (SHEET_MIN - SHEET_MAX), -1, 1)) / Math.PI;
      // The slope bars need a flat sheet, so a turn that is nearly complete completes.
      change({ turn: raw < 0.08 ? 0 : raw > 0.92 ? 1 : raw });
    } else if (target === 'guess') {
      setGuess(pointer.y - 1);
    } else if (target === 'foot') {
      // P stays still, so the foot stays under the pointer.
      const next = baseWithFootprint(p - ((back ? pointer.y : pointer.x) - footGrab.current), rate > 0);
      change({ base: baseThatFits(base, next, p) });
    } else if (target === 'widen') {
      setWidth(clamp(Math.round((pointer.x / rate) * 100) / 100, WIDTH_MIN, widthMax), 7 / unit);
    } else if (target === 'copy') {
      const s = clamp(Math.round(pointer.x * 20) / 20, -1.5, 2);
      change({ slide: s, stretch: snapTo(clamp(pointer.y, 0.25, 4.2), f(s), 7 / unit) });
    } else {
      const { lo, hi } = inputRange(base);
      setP(Math.round(nearestExponent(base, pointer, c, lo, hi) * 20) / 20);
    }
  };

  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    const target = (event.target as Element).closest('[data-drag]')?.getAttribute('data-drag') as DragTarget | null;
    if (!target) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(target);
    if (target === 'foot') {
      const pointer = toWorld(event);
      footGrab.current = (back ? pointer.y : pointer.x) - (p - foot);
      // The base slider can push P down the curve. The drag starts from the P on screen.
      change({ p });
    }
  };
  const endDrag = () => {
    // A sheet let go in the air falls to its nearer side.
    if (dragging === 'corner') change({ turn: Math.round(turn) });
    setDragging(null);
  };

  const label = (
    x: number,
    y: number,
    text: ReactNode,
    fill: string,
    anchor: 'start' | 'middle' | 'end' = 'middle',
    key?: string,
  ) => (
    <text
      key={key}
      x={x}
      y={y + L.font * 0.35}
      textAnchor={anchor}
      fill={fill}
      stroke="var(--math-canvas-bg)"
      strokeWidth={4}
      paintOrder="stroke"
      fontSize={L.font}
      fontWeight={700}
    >
      {text}
    </text>
  );

  const handle = (target: DragTarget, s: { x: number; y: number }, fill: string) => (
    <g data-drag={target} style={{ cursor: dragging === target ? 'grabbing' : 'grab', touchAction: 'none' }}>
      <circle cx={s.x} cy={s.y} r={20} fill="transparent" />
      <circle cx={s.x} cy={s.y} r={narrow ? 6.5 : 8.5} fill={fill} stroke="var(--math-handle-ring)" strokeWidth={2.5} />
    </g>
  );

  /** y = k b^(x − s), cut where it leaves the sheet. */
  const curve = (s: number, k: number, b = base) => {
    const points: Array<[number, number]> = [];
    for (let i = 0; i <= 260; i += 1) {
      const x = SHEET_MIN + ((SHEET_MAX - SHEET_MIN) * i) / 260;
      const y = k * b ** (x - s);
      if (y <= SHEET_MAX) points.push([x, y]);
    }
    return path(points);
  };

  const triangle = (x: number, y: number, run = foot) => `${path([[x - run, 0], [x, 0], [x, y]])} Z`;
  const copyTriangle = (x: number, y: number, run = foot) => (
    <>
      <path d={triangle(x, y, run)} fill={OUT} fillOpacity={0.2} />
      <path d={path([[x - run, 0], [x, 0]])} stroke={IN} strokeWidth={5} />
      <path d={path([[x - run, 0], [x, y]])} stroke={SLOPE} strokeWidth={2.4} />
    </>
  );
  const pale = <path d={curve(0, 1)} fill="none" stroke="var(--math-curve)" strokeOpacity={0.28} strokeWidth={narrow ? 8 : 11} />;

  const half = (narrow ? 4 : 5) / unit;
  /** The height at x as a bar on the sheet. On the back it lies flat. */
  const heightBar = (x: number, y: number) => (
    <path
      d={`${path([[x - half, 0], [x + half, 0], [x + half, y], [x - half, y]])} Z`}
      fill={OUT}
      fillOpacity={0.4}
      stroke={OUT}
      strokeWidth={1.4}
    />
  );
  /** A slope, standing on the level y0 of the page. An outline is a copy that only measures it. */
  const slopeBar = (x: number, y0: number, outline = false) => (
    <g stroke={SLOPE} strokeWidth={2}>
      <rect
        x={X(x - half)}
        width={2 * half * unit}
        y={Y(Math.max(y0, y0 + slope))}
        height={Math.abs(slope) * unit}
        fill={isE && !back ? OUT : SLOPE}
        fillOpacity={outline ? 0 : isE && !back ? 0.45 : slope < 0 ? 0.12 : 0.4}
        strokeDasharray={outline ? '4 4' : undefined}
      />
      {slope < 0 && !outline && (
        <rect
          x={X(x - half)}
          width={2 * half * unit}
          y={Y(y0)}
          height={-slope * unit}
          fill="url(#exp-negative-slope)"
        />
      )}
    </g>
  );
  /** A length along the x-axis, drawn as a ruler some lines of text below it. A side keeps the text left (−1) or right (1) of x = 0. */
  const ruler = (from: number, to: number, lines: number, text: string, side = 0) => {
    const y = Y(0) + lines * L.font;
    const mid = (clamp(from, SHEET_MIN, SHEET_MAX) + clamp(to, SHEET_MIN, SHEET_MAX)) / 2;
    // Bold text is about 0.56 em per character.
    const reach = 6 + text.length * L.font * 0.28;
    const textX = side ? X(0) + side * Math.max(Math.abs(X(mid) - X(0)), reach) : X(mid);
    return (
      <g>
        <path
          d={`M ${X(from)} ${y - 5} V ${y + 5} M ${X(from)} ${y} H ${X(to)} M ${X(to)} ${y - 5} V ${y + 5}`}
          stroke={IN}
          strokeWidth={2}
          fill="none"
        />
        {label(textX, y + L.font * 0.95, text, IN)}
      </g>
    );
  };

  const pointP = at(p, h);
  const [from, to] = state.seen.map((x) => fitInput(x, base));
  const trace = Array.from({ length: 81 }, (_, i) => {
    const x = from + ((to - from) * i) / 80;
    const [tx, ty] = back ? [f(x), foot / f(x)] : [x, rate * f(x)];
    return `${i ? 'L' : 'M'} ${X(tx)} ${Y(ty)}`;
  }).join(' ');

  const side = base < 1 ? -1 : 1;
  // Near the left edge of a phone there is no room for a name to the left of P.
  const tight = pointP.x < L.font * 7.5;
  const nameSide = tight ? 1 : side;
  // Past e the slope bar stands to the right of P, so its name moves to the left.
  // Far out on the back there is no room to the right of the bar, so its name ends above the dot, or below a negative one.
  const farOut = back && X(h) + L.font * 6.3 > L.w;
  const slopeSide = farOut ? -1 : back || tight || (base >= 1 && slope <= h) ? 1 : -1;
  const riseLevel = clamp(p - foot / 2, -2.8, 4.4);
  const slopeAt = Y(slope);
  // Names beside a dot sit a little below it, clear of the curve that leaves it.
  const drop = L.font * 0.8;
  const nameAt = pointP.y + drop;
  const gap = L.font * 1.25;
  // Two names on one side stay a line apart when the bars nearly agree.
  // At the left edge of a phone the names of a low point go above the numbers on the axis.
  const above = tight && slope > h;
  const heightLabelY = above ? pointP.y - 2 * gap : side < nameSide ? pointP.y - drop : nameAt;
  const slopeLabelY = above
    ? pointP.y - gap
    : back || slopeSide !== nameSide ? clamp(slopeAt - (farOut ? Math.sign(slope) * 1.6 * L.font : 0), L.font, L.h - L.font) : Math.max(slope < 0 ? slopeAt + drop : Math.min(slopeAt + drop, Y(0) - drop), nameAt + gap);
  // A slope below the axis pushes the rulers under its dotted line, unless it is deep enough to leave room above.
  const depth = -slope * (unit / L.font);
  const rulerLine = depth > 4.4 ? 2.2 : Math.max(2.2, depth + 1);
  const slopeOff = slope > BOUNDS.yMax ? ' ↑' : slope < BOUNDS.yMin ? ' ↓' : '';

  const span = `from ${state.since
    .map(f)
    .sort((a, b) => a - b)
    .map(num)
    .join(' to ')}`;

  const caption = () => {
    if (predicting) {
      return (
        <>
          The power rule would give 0 · 2<sup style={{ lineHeight: 0 }}>−1</sup> = 0, the level dashed line. Does it follow
          the curve at x = 0? Tilt it to your own guess, then check.
        </>
      );
    }
    if (view === 'why') {
      if (landed && slide === 0) {
        return <>This is where the copy started. Slide it sideways, then stretch it until it lies on {baseName}ˣ again.</>;
      }
      return landed ? (
        <>
          <Tint color={IN}>Slid by {num(slide)}</Tint> and <Tint color={OUT}>stretched × {num(stretch)}</Tint>, the copy lies
          on {baseName}ˣ. Its triangle has the same footprint and is {num(stretch)} times as tall, so the slope at{' '}
          {num(slide)} is {num(stretch)} times the slope at 0.
        </>
      ) : (
        <>
          <Tint color={IN}>Sliding</Tint> moves the triangle without resizing it. <Tint color={OUT}>Stretching</Tint> makes it
          taller or shorter, but its foot stays on the axis. Put the copy on the pale curve {baseName}ˣ.
        </>
      );
    }
    if (view === 'widen') {
      return widened ? (
        <>
          Height {baseName} moved from <Tint color={IN}>ln {baseName} ≈ {num(rate)}</Tint> to <Tint color={IN}>1</Tint>, so every
          length along x was multiplied by 1/ln {baseName}. The footprint was 1, so now it is{' '}
          <Tint color={IN}>
            1/ln {baseName} ≈ {num(foot)}
          </Tint>
          .
        </>
      ) : (
        <>
          <Tint color={IN}>{widenVerb}ing</Tint> eˣ multiplies every length along x and changes no height. Drag the point at height{' '}
          {baseName} until the curve lies on the pale curve {baseName}ˣ.
        </>
      );
    }
    if (!flat) {
      return (
        <>
          The sheet turns about y = x. The height bar swings down flat, and the footprint stands up. Finish the turn to see the
          slopes.
        </>
      );
    }
    if (!hasFoot) {
      return back ? (
        <>The line is upright: the input 1 has every output. There is no logarithm to base 1.</>
      ) : (
        <>1ˣ is always 1. The tangent is level and never meets the axis, so it has no foot. The slope is 0.</>
      );
    }
    const slopeText = <Tint color={SLOPE}>slope {num(slope)}</Tint>;
    if (back) {
      return (
        <>
          <Tint color={IN}>Rise {num(foot)}</Tint> over <Tint color={OUT}>run {num(h)}</Tint> {eq(foot, h, slope)} {slopeText}.{' '}
          {!moved
            ? 'Drag P along the curve: which of the two lengths changes?'
            : isE
            ? 'The rise is 1 at every point, so the slope of ln x is 1/x: steep at small inputs, gentle at large ones.'
            : 'The rise is the old footprint, the same at every point. So the curve is steep at small inputs and gentle at large ones.'}
          {footOff && ' The foot is off the sheet.'}
        </>
      );
    }
    return (
      <>
        {guess !== null && `You guessed ${num(guess)}. `}
        <Tint color={OUT}>Height {num(h)}</Tint> over <Tint color={IN}>footprint {num(foot)}</Tint> {isE ? '=' : eq(h, foot, slope)}{' '}
        {slopeText}.{' '}
        {dragging === 'foot' && Math.max(h, slope) > 4.29
          ? 'A bar has reached the top of the sheet. Move P down, then drag the foot again.'
          : moved
          ? isE
            ? 'The footprint is 1 at every point, so slope equals height at every x. This base is e.'
            : `The height ranged ${span}. The footprint is still ${num(foot)}, so the slope is always ${num(rate)} times the height.`
          : isE
          ? activePrompt === PROMPTS.length - 1
            ? 'Slope and height match on eˣ. Now turn the sheet over.'
            : 'Slope and height match here. Move P: do they still match?'
          : base < 1
            ? 'The curve falls, so the foot is to the right of P. The footprint counts as negative, and so does the slope.'
            : base < Math.E
              ? 'The footprint is longer than 1, so the slope is less than the height.'
              : 'The footprint is shorter than 1, so the slope is more than the height.'}
        {footOff && ' The foot is off the sheet.'}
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
    step = 0.05,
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
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );

  const corner = at(SHEET_MIN, SHEET_MAX);
  const wholes = [-3, -2, -1, 1, 2, 3, 4];
  /** Leave out the numbers on the upright axis that the point, the foot or a name would cover. */
  const showLevel = (n: number) => {
    if (n === -3) return false;
    if (view === 'why') return n > 0 && !(n === 1 || (Math.abs(slide) < 0.4 && Math.abs(n - stretch) < 0.3));
    if (view === 'widen') return n > 1;
    if (back) return Math.abs(n - (p - foot)) > 0.25 && Math.abs(n - riseLevel) > (narrow ? 0.4 : 0.25);
    if (n < 0 && (base >= 1 || tight)) return false;
    const left = base < 1 || slope > h ? 1.6 : 0.3;
    return p < -0.3 || p > left || (Math.abs(n - h) > 0.3 && Math.abs(n - slope) > (narrow ? 0.55 : 0.3));
  };

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="View">
            {(
              [
                ['triangle', 'Slope and height'],
                ['why', 'Slide and stretch'],
                ['widen', 'Widen eˣ'],
              ] as const
            ).map(([id, name]) => (
              <button
                key={id}
                type="button"
                className={`btn btn-sm ${view === id ? 'is-selected' : ''}`}
                aria-pressed={view === id}
                // Near b = 1 the foot is off the sheet, and the copies need to show it. eˣ cannot widen into itself or fall.
                onClick={() =>
                  change({
                    view: id,
                    turn: 0,
                    base: (id !== 'triangle' && Math.abs(foot) > 2.5) || (id === 'widen' && (isE || base < 1)) ? 2 : base,
                  })
                }
              >
                {name}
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
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            role="img"
            aria-label={
              view === 'widen'
                ? `The curve e to the power x and its tangent triangle, widened toward the curve ${baseName} to the power x`
                : view === 'why'
                ? `A copy of the curve ${baseName} to the power x and its tangent triangle, slid and stretched`
                : back
                  ? `The logarithm to base ${baseName}, with the triangle between a tangent and the vertical axis`
                  : `The curve ${baseName} to the power x, with the triangle between a tangent and the x-axis`
            }
          >
            <defs>
              <pattern id="exp-negative-slope" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="6" stroke={SLOPE} strokeWidth={2.4} />
              </pattern>
            </defs>

            {/* The sheet. The back is a shade darker. */}
            <path
              d={`${path([[SHEET_MIN, SHEET_MIN], [SHEET_MAX, SHEET_MIN], [SHEET_MAX, SHEET_MAX], [SHEET_MIN, SHEET_MAX]])} Z`}
              fill={back ? 'var(--bg-subtle)' : 'var(--math-canvas-bg)'}
              fillOpacity={0.6}
              stroke="var(--math-grid-major)"
              strokeWidth={1.5}
            />
            {wholes.map((n) => (
              <path
                key={n}
                d={`${path([[n, SHEET_MIN], [n, SHEET_MAX]])} ${path([[SHEET_MIN, n], [SHEET_MAX, n]])}`}
                stroke="var(--math-grid-major)"
                strokeOpacity={0.6}
              />
            ))}
            {turn > 0 && (
              <path
                d={`M ${X(SHEET_MIN)} ${Y(SHEET_MIN)} L ${X(SHEET_MAX)} ${Y(SHEET_MAX)}`}
                stroke="var(--math-axis)"
                strokeWidth={1.5}
                strokeDasharray="7 5"
              />
            )}
            {/* Color follows the quantity, so exponents stay orange when they run vertically. */}
            <path d={path([[SHEET_MIN, 0], [SHEET_MAX, 0]])} stroke={IN} strokeWidth={1.6} />
            <path d={path([[0, SHEET_MIN], [0, SHEET_MAX]])} stroke={OUT} strokeWidth={1.6} />
            {flat &&
              wholes.flatMap((n) => [
                label(X(n), Y(0) + L.font, num(n), back ? OUT : IN, 'middle', `x${n}`),
                showLevel(n) && label(X(0) - 7, Y(n), num(n), back ? IN : OUT, 'end', `y${n}`),
              ])}
            {flat && label(X(SHEET_MAX) + 8, Y(0) - L.font, 'x', back ? OUT : IN)}

            {view === 'why' && (
              <>
                {pale}
                <path d={triangle(0, 1)} fill={OUT} fillOpacity={0.1} stroke="var(--math-axis)" strokeWidth={1.6} strokeDasharray="5 4" />
                {copyTriangle(slide, stretch)}
                {heightBar(slide, stretch)}
                <path d={curve(slide, stretch)} fill="none" stroke="var(--math-curve)" strokeWidth={2.8} />
                {/* The two moves, from the old point to the new one */}
                <path d={path([[0, 1], [slide, 1]])} stroke={IN} strokeWidth={2.4} strokeDasharray="5 3" />
                <path d={path([[slide, 1], [slide, stretch]])} stroke={OUT} strokeWidth={3} />
                <circle cx={X(0)} cy={Y(1)} r={4} fill="var(--math-axis)" />
                {ruler(-foot, 0, 2.2, num(Math.abs(foot)))}
                {ruler(slide - foot, slide, 4.6, num(Math.abs(foot)))}
                {slide !== 0 &&
                  label(X(slide / 2), Y(1) + (stretch < 1 ? -1 : 1) * L.font, `slide ${num(slide)}`, IN)}
                {label(X(slide) + side * 14, Y(stretch) + L.font * 0.8, `× ${num(stretch)}`, OUT, side < 0 ? 'end' : 'start')}
                {handle('copy', { x: X(slide), y: Y(stretch) }, 'var(--math-handle-p)')}
              </>
            )}

            {view === 'widen' && (
              <>
                {pale}
                <path d={triangle(0, 1, 1)} fill="none" stroke="var(--math-axis)" strokeWidth={1.6} strokeDasharray="5 4" />
                {copyTriangle(0, 1, width)}
                {heightBar(0, 1)}
                <path d={curve(0, 1, Math.exp(1 / width))} fill="none" stroke="var(--math-curve)" strokeWidth={2.8} />
                {/* The height b, at its first input ln b and at its present one */}
                <path d={path([[rate, base], [rate, 0]])} stroke="var(--math-axis)" strokeWidth={1.6} strokeDasharray="5 4" />
                <path d={path([[mark, base], [mark, 0]])} stroke={OUT} strokeWidth={3} />
                <path d={path([[rate, base], [mark, base]])} stroke={IN} strokeWidth={2.4} strokeDasharray="5 3" />
                <circle cx={X(rate)} cy={Y(base)} r={4} fill="var(--math-axis)" />
                {ruler(-1, 0, 2.2, 'footprint 1', -1)}
                {ruler(0, rate, 2.2, `ln ${baseName} ≈ ${num(rate)}`, 1)}
                {ruler(-width, 0, 4.6, widened ? `1/ln ${baseName} ≈ ${num(width)}` : num(width), -1)}
                {ruler(0, mark, 4.6, num(mark), 1)}
                {label(X(2.1), Y(0) + 2.2 * L.font, 'eˣ', 'var(--math-axis-label)', 'start')}
                {label(X(2.1), Y(0) + 4.6 * L.font, `× ${num(width)}`, IN, 'start')}
                {label(X(mark) + 14, Y(base) + drop, `height ${baseName}`, OUT, 'start')}
                {handle('widen', { x: X(mark), y: Y(base) }, 'var(--math-handle-p)')}
              </>
            )}

            {view === 'triangle' && !predicting && (
              <>
                {hasFoot && (
                  <>
                    <path d={triangle(p, h)} fill={OUT} fillOpacity={0.14} />
                    <path d={path([[p - foot, 0], [p, 0]])} stroke={IN} strokeWidth={5} />
                  </>
                )}
                {heightBar(p, h)}
                <path
                  d={
                    hasFoot
                      ? path([SHEET_MIN, SHEET_MAX].map((y) => [p + (y - h) / (rate * h), y]))
                      : path([[SHEET_MIN, 1], [SHEET_MAX, 1]])
                  }
                  stroke={SLOPE}
                  strokeWidth={2.4}
                />
              </>
            )}

            {view === 'triangle' && (
              <path d={curve(0, 1)} fill="none" stroke="var(--math-curve)" strokeWidth={2.8} />
            )}

            {view === 'triangle' && !predicting && flat && !(back && !hasFoot) && (
              <>
                <path d={trace} fill="none" stroke={SLOPE} strokeWidth={2.6} strokeDasharray="8 5" />
                {hasFoot && !back && (
                  <>
                    {slopeBar(p - foot + 1, 0)}
                    <path d={`M ${X(p - foot + 1)} ${slopeAt} H ${X(p)}`} stroke={SLOPE} strokeWidth={1.6} strokeDasharray="3 3" />
                    {ruler(p - foot, p, rulerLine, `footprint ${num(Math.abs(foot))}`)}
                    {!footOff && ruler(p - foot, p - foot + 1, base < 1 ? rulerLine : 4.6, 'run 1')}
                  </>
                )}
                {hasFoot && back && (
                  <>
                    {!footOff && (
                      <>
                        <path d={`M ${X(0)} ${Y(p - foot)} H ${X(1)}`} stroke={OUT} strokeWidth={2.4} />
                        {label(X(0.5), Math.min(Y(p - foot) + side * L.font, L.h - L.font * 0.5), 'run 1', OUT)}
                        {slopeBar(1, p - foot, true)}
                      </>
                    )}
                    {slopeBar(h, 0)}
                    {label(X(0) - L.font * 2, Y(riseLevel), `rise ${num(foot)}`, IN, 'end')}
                    {label(X(0) + 10, pointP.y - side * L.font, `run ${num(h)}`, OUT, 'start')}
                  </>
                )}
                <circle cx={X(back ? h : p)} cy={slopeAt} r={5} fill={SLOPE} stroke="var(--math-handle-ring)" strokeWidth={1.5} />
                {isE && !back ? (
                  label(pointP.x + 14, nameAt, `height = slope ${eq(h)} ${num(h)}`, OUT, 'start')
                ) : (
                  <>
                    {!back && guess === null && label(pointP.x + nameSide * 14 + (slope > h ? unit * (1 - foot) : 0), heightLabelY, `height ${num(h)}`, OUT, nameSide < 0 ? 'end' : 'start')}
                    {label(X(back ? h : p) + (farOut ? 14 : slopeSide * 14), slopeLabelY, `slope ${num(slope)}${slopeOff}`, SLOPE, slopeSide < 0 ? 'end' : 'start')}
                  </>
                )}
                {hasFoot && !footOff && handle('foot', at(p - foot, 0), IN)}
              </>
            )}

            {guess !== null && (
              <>
                <path
                  d={path([[-1.4, 1 - 1.4 * guess], [1.6, 1 + 1.6 * guess]])}
                  stroke="var(--math-axis)"
                  strokeWidth={2.6}
                  strokeDasharray="7 5"
                />
                {predicting && handle('guess', at(1, 1 + guess), 'var(--math-axis)')}
                {label(X(1.6) + 6, Y(1 + 1.6 * guess), `guess ${num(guess)}`, 'var(--math-axis-label)', 'start')}
              </>
            )}
            {view === 'triangle' && (predicting ? <circle cx={X(0)} cy={Y(1)} r={6} fill="var(--math-curve)" /> : handle('p', pointP, 'var(--math-handle-p)'))}

            {/* Lift this corner to turn the sheet over */}
            {view === 'triangle' && !predicting && (
              <g data-drag="corner" style={{ cursor: 'grab', touchAction: 'none' }}>
                <circle cx={corner.x} cy={corner.y} r={26} fill="transparent" />
                <path
                  d={`${path([[SHEET_MIN, SHEET_MAX], [SHEET_MIN + 0.4, SHEET_MAX], [SHEET_MIN, SHEET_MAX - 0.4]])} Z`}
                  fill="var(--math-axis)"
                />
                {turn === 1 && label(corner.x - 0.5 * unit, corner.y - L.font, 'turn back', 'var(--math-axis-label)', 'end')}
                {turn === 0 && base >= 1 && label(corner.x + 0.5 * unit, corner.y + L.font, 'turn over', 'var(--math-axis-label)', 'start')}
              </g>
            )}
          </svg>
        </div>

        {predicting ? (
          <div className="viz-controls-row" style={{ gridTemplateColumns: '1fr auto', alignItems: 'end' }}>
            {slider('Your slope at x = 0', guess ?? 0, num(guess ?? 0), -1, 2, setGuess)}
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => setState((old) => ({ ...old, predicting: false }))}
            >
              Check
            </button>
          </div>
        ) : view === 'widen' ? (
          <div className="viz-controls-row">
            {slider(`${widenVerb} eˣ`, width, `× ${num(width)}`, WIDTH_MIN, widthMax, (w) => setWidth(w, 0.0249))}
          </div>
        ) : view === 'why' ? (
          <div className="viz-controls-row" style={narrow ? undefined : { gridTemplateColumns: '1fr 1fr' }}>
            {slider('Slide the copy', slide, num(slide), -1.5, 2, (s) => change({ slide: s }))}
            {slider('Stretch the copy', stretch, `× ${num(stretch)}`, 0.25, 4.2, (k) =>
              change({ stretch: snapTo(k, f(slide), 0.0249) }),
            )}
          </div>
        ) : (
          <div className="viz-controls-row">
            {slider('Move P', p, back ? `x ${eq(h)} ${num(h)}` : `x = ${num(p)}`, -1.5, 2.5, setP)}
            {slider('Base b', base, isE ? 'e ≈ 2.72' : num(base), BASE_MIN, BASE_MAX, (b) => change({ base: snapBase(b) }))}
            {slider('Turn the sheet over', turn, back ? 'back: log' : 'front: power', 0, 1, (t) => change({ turn: t }), 0.02)}
          </div>
        )}
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Slope, height and the triangle between them</h2>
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
                  const start = prompt.setup.p ?? 0;
                  setState({ ...START, seen: [start, start], ...prompt.setup, since: [start, start] });
                  setActivePrompt(i);
                }}
              >
                <span className="prompt-title">{prompt.title}</span>
                <span className="prompt-desc">{prompt.description}</span>
              </button>
            ))}
          </div>
        </div>

        {/* The rules would give away the prediction. */}
        {!predicting && (
          <div className="math-readout-box">
            <div className="readout-row">
              <span>Footprint</span>
              <MathTex tex={named ? String.raw`F = 1/\ln b` : 'F'} />
            </div>
            <div className="readout-row">
              <span>Height over footprint</span>
              <MathTex tex={named ? String.raw`(b^x)' = b^x / F = b^x \ln b` : `(b^x)' = b^x / F`} />
            </div>
            {back && moved && (
              <div className="readout-row">
                <span>Turned over: footprint over x</span>
                <MathTex tex={named ? String.raw`(\log_b x)' = \dfrac{F}{x} = \dfrac{1}{x \ln b}` : String.raw`(\log_b x)' = \dfrac{F}{x}`} />
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}

export default ExpSelfDerivativeViz;
