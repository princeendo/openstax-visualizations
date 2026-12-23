import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { buildPolylinePath, buildTicks, chooseGridStep, clamp, createPlotTransform } from '../shared/plot';
import {
  CASES,
  CUBIC,
  MAX_STEPS,
  SQUARE,
  ending,
  endings,
  gapAtRoot,
  guesses,
  lens,
  nextGuess,
  zoomBetween,
  type NewtonCase,
} from './math';

type Handle = 'start' | 'mark';

interface Setup {
  item: NewtonCase;
  /** Null while the student has not chosen between the two starts of RACE. */
  start: number | null;
  /** Even: a guess with no tangent. Odd: its tangent is drawn. */
  phase: number;
  mark: number | null;
}

const RACE = [0, 0.5];
const PIECES = endings();
const HILLTOP = CUBIC.flat[0];
/** The height of the strip under the cubic. */
const STRIP = 50;
const ZOOM_MS = 800;

/** Three significant digits, or a power of ten for a very small number. */
function num(value: number): string {
  if (value !== 0 && Math.abs(value) < 1e-5) {
    const [digits, power] = value.toExponential(1).split('e-');
    return `${digits} × 10⁻${[...power].map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]).join('')}`.replace('-', '−');
  }
  return String(Number(value.toPrecision(3))).replace('-', '−');
}
const place = (value: number) => String(Number(value.toFixed(5))).replace('-', '−');
const name = (k: number) => `x${[...String(k)].map((d) => '₀₁₂₃₄₅₆₇₈₉'[Number(d)]).join('')}`;

export function NewtonsMethodViz() {
  const [setup, setSetup] = useState<Setup>({ item: SQUARE, start: SQUARE.start, phase: 0, mark: null });
  const [width, setWidth] = useState(680);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: Handle; grip: number } | null>(null);
  const uid = useId();
  const clip = `nm-clip-${uid}`;
  const tornClip = `nm-torn-${uid}`;
  const stripes = `nm-stripes-${uid}`;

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

  const { item, start, phase, mark } = setup;
  const picked = start !== null;
  const k = Math.floor(phase / 2);
  const drawn = phase % 2 === 1;
  const all = guesses(item, start ?? RACE[0], k);
  const x = all[k];
  const y = item.f(x);
  const slope = item.df(x);
  const next = nextGuess(item, x);
  // The root on this side, or the only one.
  const root = item.roots.find((r) => r * x > 0) ?? item.roots[0];
  const miss = Math.abs(x - root);
  const nextMiss = next === null ? Infinity : Math.abs(next - root);
  const gap = gapAtRoot(item, x, root);
  // The gap explains the next miss once the tangent lands clearly nearer.
  const closing = nextMiss < miss / 2;
  const done = drawn && nextMiss < 1e-6;
  const cycling = k >= 2 && miss > 0.1 && Math.abs(x - all[k - 2]) < 0.01;

  const frameOf = (guess: number, index: number) =>
    index === 0 ? item.home : lens(item, guess, item.roots.find((r) => r * guess > 0) ?? item.roots[0]);
  const target = frameOf(x, k);
  const enlarges = next !== null && frameOf(next, k + 1) !== item.home;
  const [frame, setFrame] = useState(target);
  const frameRef = useRef(frame);
  frameRef.current = frame;
  const { xMin, xMax, yMin, yMax } = target;
  useEffect(() => {
    const from = frameRef.current;
    const to = { xMin, xMax, yMin, yMax };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return setFrame(to);
    const begin = performance.now();
    let id = requestAnimationFrame(function step(now) {
      const t = clamp((now - begin) / ZOOM_MS, 0, 1);
      setFrame(t === 1 ? to : zoomBetween(from, to, t * t * (3 - 2 * t)));
      if (t < 1) id = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(id);
  }, [xMin, xMax, yMin, yMax]);
  // Another function has another frame, and there is nothing to zoom between.
  const load = (next: Setup) => {
    if (next.item !== item) setFrame(next.item.home);
    setSetup(next);
  };

  const phone = width < 500;
  const font = phone ? 10.5 : 13;
  // The strip only means something while the whole axis is in view. The lens takes over its space.
  const strip = item === CUBIC && picked && target === item.home;
  // The level place that ends the safe part, shown once the student has moved off the two race starts to look for it.
  const guide = strip && k === 0 && !RACE.includes(x) && !item.flat.includes(x);
  const total = clamp(width * 0.72, 370, 500) + (item === CUBIC ? STRIP : 0);
  const height = total - (strip ? STRIP : 0);
  const plot = createPlotTransform(frame, width, height);
  const { toScreenX: sx, toScreenY: sy } = plot;
  const axis = sy(0);
  const power = (item.home.xMax - item.home.xMin) / (frame.xMax - frame.xMin);

  const curve = useMemo(() => {
    const p = createPlotTransform(frame, width, height);
    const points = Array.from({ length: 241 }, (_, i) => {
      const at = frame.xMin + ((frame.xMax - frame.xMin) * i) / 240;
      return { x: at, y: item.f(at) };
    });
    return buildPolylinePath(points, p, Infinity);
  }, [item, frame, width, height]);

  // The mark waits halfway to the root until the student moves it.
  const markAt = mark ?? (x + root) / 2;
  const unit = (target.xMax - target.xMin) / 140;
  const move = (id: Handle, value: number) => {
    if (id === 'mark') {
      setSetup({ ...setup, mark: clamp(value, target.xMin + unit * 3, target.xMax - unit * 3) });
      return;
    }
    const level = item.flat.find((f) => Math.abs(f - value) < 0.012);
    setSetup({
      ...setup,
      start: level ?? clamp(Math.round(value * 100) / 100, item.range[0], item.range[1]),
      mark: null,
    });
  };
  const worldX = (event: React.PointerEvent) => plot.toWorldX(event.clientX - svgRef.current!.getBoundingClientRect().left);

  const slider = (id: Handle, label: string, value: number, step: number, range: [number, number]) => ({
    'data-drag': id,
    role: 'slider',
    tabIndex: 0,
    'aria-label': label,
    'aria-valuemin': range[0],
    'aria-valuemax': range[1],
    'aria-valuenow': value,
    'aria-valuetext': place(value),
    style: { cursor: 'ew-resize' },
    onKeyDown: (event: React.KeyboardEvent) => {
      const by = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step }[event.key];
      if (!by) return;
      event.preventDefault();
      move(id, value + by);
    },
  });

  const text = { fontSize: font, fontWeight: 700, fontFamily: 'var(--font-mono)' } as const;
  const halo = { stroke: 'var(--math-canvas-bg)', strokeWidth: 4, paintOrder: 'stroke', strokeLinejoin: 'round' } as const;

  const tangentAt = (at: number) => sy(y + slope * (at - x));
  const row = (n: number) => axis + n * (font + 6) + font * 0.35;
  // Names of the guesses go on the side of the axis that the point is not on.
  const under = y >= 0 ? 1 : -1;
  // The root's labels go opposite the gap, on the side of the root that the curve leaves empty.
  const rootText = `root ${root < 0 && item === SQUARE ? '−' : ''}${item.rootName}`;
  const sum = drawn && closing
    ? [
        { body: `gap ${num(gap)}`, fill: 'var(--math-area)' },
        { body: `÷ slope ${num(Math.abs(slope))}`, fill: 'var(--math-tangent)' },
        { body: `= next miss ${num(nextMiss)}`, fill: 'var(--math-secant)' },
      ]
    : [];
  const rootSign = Math.sign(item.df(root));
  const roomAbove = (body: string) => {
    const end = sx(root) - rootSign * (9 + body.length * font * 0.62);
    return end > 0 && end < width;
  };
  // Before the tangent is drawn, the root's name stays away from the guess, because the mark is between them.
  const block = (drawn ? tangentAt(root) < axis || (closing && !roomAbove(sum[2].body)) : (root - x) * rootSign > 0) ? 1 : -1;
  const blockSide = block * rootSign;
  // They move out one row when the name of a close guess is on their side.
  const lift = under === block && Math.min(Math.abs(sx(x) - sx(root)), sum.length ? Math.abs(sx(next!) - sx(root)) : Infinity) < 130 ? 1.2 : 0;
  const markSide = drawn && closing ? -block : under;
  const inside = x > target.xMin && x < target.xMax;

  // The height's label stands on the side that the tangent leaves, or above the point if there is no room.
  const heightText = `${sy(y) < 0 ? '↑ ' : ''}f = ${num(y)}`;
  const behind = y * slope < 0 ? -1 : 1;
  const heightX = sx(x) + behind * 8;
  const heightWidth = heightText.length * font * 0.62;
  const heightFits = heightX + behind * heightWidth > 0 && heightX + behind * heightWidth < width;
  // Above the point on x² − 2, the first text row is free: the corner's long equation is on the second.
  const heightY =
    heightFits || item !== SQUARE || target === item.home
      ? clamp(heightFits ? (axis + sy(y)) / 2 + 4 : sy(y) - under * 16 + 4, 24, height - 24)
      : font + 6;
  const sumRow = (i: number) => row(block < 0 ? i - 4.4 - lift : i + 2.4 + lift);
  // From above or below the point it can run into the sum. Then it is left out, because the text under the graph gives the height.
  const heightHitsSum =
    !heightFits &&
    sum.length > 0 &&
    heightY > sumRow(-1) &&
    heightY < sumRow(3) &&
    (sx(x) - behind * heightWidth - sx(root)) * blockSide > 0;

  /** A guess on the axis, or an arrow at the edge with its value. */
  const guess = (value: number, index: number, current: boolean) => {
    const at = sx(value);
    if (at >= 0 && at <= width) {
      return (
        <>
          <circle
            cx={at}
            cy={axis}
            r={current ? 8 : 6}
            fill={current ? 'var(--math-parameter)' : 'var(--math-canvas-bg)'}
            stroke={current ? 'var(--math-handle-ring)' : 'var(--math-parameter)'}
            strokeWidth={2.5}
          />
          {(current || Math.abs(at - sx(x)) > 24) && (
            <text x={clamp(at, 12, width - 12)} y={row(under * 1.1)} textAnchor="middle" {...text} {...halo} fill="var(--math-parameter)">
              {name(index)}
            </text>
          )}
        </>
      );
    }
    const right = at > width;
    return (
      <g fill="var(--math-parameter)">
        <path d={right ? `M${width - 2} ${axis}l-14 -8v16z` : `M2 ${axis}l14 -8v16z`} />
        <text x={right ? width - 6 : 6} y={row(under * (current || inside ? 2.1 : 1.1))} textAnchor={right ? 'end' : 'start'} {...text} {...halo}>
          {name(index)} = {num(value)}
        </text>
      </g>
    );
  };

  const xStep = chooseGridStep((frame.xMax - frame.xMin) * (phone ? 1.6 : 1));
  const yStep = chooseGridStep(frame.yMax - frame.yMin);
  const decimals = Math.max(0, -Math.floor(Math.log10(xStep) + 1e-9));

  // On x² − 2 the gap is a square with the miss as its side. It is drawn in the space inside the parabola, which no tangent enters.
  const whole = target === item.home;
  const cornerX = width * (whole ? -item.home.xMin / (item.home.xMax - item.home.xMin) : 0.5 - rootSign * 0.185);
  const cornerTop = 2 * font + 22;
  const cornerSize = 0.7 * height - 5.6 * (font + 6) - (font + 6) - cornerTop;
  // One scale for every guess, so the corner shrinks with the miss. The lens adds an enlarged copy of the corner with torn ends.
  const cornerScale = cornerSize / item.range[1];
  // A guess thrown farther out than any start makes a square too big for this space.
  const squareFits = Math.abs(x) <= item.range[1];
  const inner = Math.min(Math.abs(x), Math.abs(root)) * cornerScale;
  const side = miss * cornerScale;
  const copy = 0.42 * cornerSize;
  const tail = 0.22 * cornerSize;
  const between = 0.16 * cornerSize;
  const left = cornerX - (inner + side + (whole ? 0 : between + tail + copy)) / 2;
  const floor = cornerTop + cornerSize - lift * (font + 6);
  const copyX = left + inner + side + between;
  const copyEnd = cornerTop + copy + tail;
  // The torn edge runs down the left side of the copy and then along its bottom.
  const tear = Array.from({ length: 13 }, (_, i) => ((copy + tail) * i) / 12);
  const torn = [
    ...tear.map((d, i) => `${copyX + (i % 2) * 5},${cornerTop + d}`),
    ...tear.map((d, i) => `${copyX + d},${copyEnd - (i % 2) * 5}`),
    `${copyX + tail + copy},${cornerTop}`,
  ].join(' ');

  // The current miss is bracketed under the names of the guesses. The student's mark goes under that, so the two can be compared.
  const bracketed = item === SQUARE && drawn && closing;
  const bracketY = row(!inside ? 2.6 : under > 0 ? 1.7 : 2.3) + 8;
  const markTip = bracketY + font + 9;
  const markLeft = sx(markAt) + 12 + 9 * font * 0.62 > width;

  const stop = (drawn && next === null) || done || (!drawn && k >= MAX_STEPS);
  const faded = (off: boolean) => (off ? { opacity: 0.45, cursor: 'default' } : undefined);

  const story = () => {
    if (!picked)
      return 'The root is near −1.77. One start is at 0. The other, 0.5, is farther away. Predict: which one gets to the root? Choose it below the graph.';
    const marked = mark !== null && next !== null ? ` You marked ${num(mark)}.` : '';
    if (drawn && next === null)
      return `The tangent at ${name(k)} is level. It never meets the axis, so there is no next guess, although the curve does have a root. Drag ${name(k)} a little to either side.`;
    if (cycling)
      return 'The tangent at 0 lands on 1, and the tangent at 1 lands on 0. The guesses go around forever, and each step is correct. On the strip, starts near 0 and near 1 are striped because they fall into this cycle.';
    if (done)
      return `The next miss is only ${num(nextMiss)}. Each miss is the gap divided by the slope, and near the root the gap is close to a fixed number times the miss squared. Square a small miss and it has about twice as many zeros, so the correct digits about double.`;
    if (drawn) {
      const step = `The height is ${num(y)} and the slope is ${num(slope)}, so the tangent meets the axis ${num(Math.abs(next! - x))} to the ${next! < x ? 'left' : 'right'}, at ${place(next!)}.${marked}`;
      if (!closing)
        return `${step} That is ${nextMiss < miss ? 'nearer to the root, but the step removes less than half of the miss' : 'farther from the root'}. ${k === 0 ? 'Drag x₀ and compare: a steep tangent moves the guess a little, and a gentle one moves it far.' : 'The next step starts from there.'}`;
      const before = k > 0 ? miss / Math.abs(all[k - 1] - root) : 1;
      const left = before < 1 ? ` This step leaves ${num((100 * nextMiss) / miss)}% of the miss. The step before left ${num(100 * before)}%.` : '';
      if (item === CUBIC)
        return `${step} At the root the curve has height 0, but the tangent is ${num(gap)} away. This is the gap of §4.2. Divide it by the slope to get the next miss.${left}`;
      const why =
        k === 1 && squareFits
          ? ' From x₁ back to the root, the tangent takes away two full strips. They overlap in the corner, so the corner is taken away twice, and the tangent ends one corner too low.'
          : '';
      const halve =
        k > 0 || x === -SQUARE.start
          ? ''
          : x === SQUARE.start
            ? ' Now drag x₀ to about 2, so that the miss is half as long. Predict the new gap first.'
            : ` From 2.6 the miss was ${num(SQUARE.start - Math.SQRT2)} and the gap was ${num(gapAtRoot(SQUARE, SQUARE.start, Math.SQRT2))}. Compare.`;
      return `${step} At the root the tangent is ${num(gap)} from the curve. This gap is the corner square of §3.3: the miss times itself.${squareFits ? '' : ' Here that square is too big to draw.'}${why}${left}${halve}`;
    }
    if (k >= MAX_STEPS) return `The exhibit stops after ${MAX_STEPS} steps. ${miss < 0.001 ? `${name(k)} has reached the root to within ${num(miss)}.` : `Here ${name(k)} is ${num(miss)} from the root.`}${strip ? (ending(start).kind === 'long' ? ' The path from this start is too long to be sure of its ending.' : ' The arrow on the strip shows how this start ends.') : ''}`;
    if (!inside) return `${name(k)} = ${num(x)} is outside the picture, and so is its tangent. Keep going to see where the guesses return.`;
    if (k > 0 && target !== item.home)
      return `The lens enlarges the first picture ${num(power)} times, so the miss of ${name(k)} looks big again. The curve looks straighter here than in the first picture. Predict: in this picture, will the tangent land nearer to the root than last time, or about the same? Move the dashed mark.`;
    if (k > 0) return `Now do the same from ${name(k)} = ${place(x)}. Earlier steps stay faint.`;
    if (item.flat.includes(x)) return 'Follow the tangent at x₀ to the axis. Put the dashed mark where it lands.';
    if (strip) {
      const { kind, steps } = ending(x);
      const near = steps === 0 ? 'It is already within 0.001 of the root' : `It gets within 0.001 of the root in ${steps} step${steps === 1 ? '' : 's'}`;
      const end =
        kind === 'root'
          ? near
          : kind === 'cycle'
            ? 'It falls into the cycle between 0 and 1'
            : 'The guesses jump around for so long that a tiny rounding error can change the ending';
      if (RACE.includes(x))
        return `${x === 0 ? 'The nearer start, 0, loses.' : 'The farther start, 0.5, wins.'} ${end}. The strip shows the ending of every start. Drag x₀ to find the part where every start is safe. Predict: what on the curve marks its edge?`;
      const why =
        x < HILLTOP
          ? 'You are left of the hilltop, where the tangent is level. On this side every tangent leads toward the root, sometimes past it, and every start works.'
          : x < CUBIC.flat[1]
            ? 'You are right of the hilltop. The slope has changed sign, so the first tangent points away from the root.'
            : next! < HILLTOP
              ? `Here the tangent is gentle and throws the guess far, to ${num(next!)}. That is past the hilltop, on the safe side.`
              : `Here the tangent points left, but it lands at ${num(next!)}. That is still right of the hilltop, where the endings are mixed.`;
      return `${why} ${end}.`;
    }
    return 'Where does this curve meet the axis? That is hard to solve, but a line is easy. Imagine the tangent at the point and follow it to the axis. Put the dashed mark where it lands. That is the next guess.';
  };

  const prompts: { title: string; body: string; to: Setup }[] = [
    {
      title: 'Which start moves farther?',
      body: 'At x = 2.6 the height is 4.76. At x = 0.5 it is only −1.75. Predict which tangent moves the guess farther, then draw this one and drag x₀ from 0.5 to 2.6.',
      to: { item: SQUARE, start: 0.5, phase: 0, mark: null },
    },
    {
      title: 'Is the nearer start the better one?',
      body: 'Two starts race to the root of x³ − 2x + 2. Choose the winner before you take a step.',
      to: { item: CUBIC, start: null, phase: 0, mark: null },
    },
    {
      title: 'Where does this one land?',
      body: 'Start at x = √(2/3) ≈ 0.816 on the cubic. Put the mark where you think the tangent meets the axis.',
      to: { item: CUBIC, start: CUBIC.flat[1], phase: 0, mark: null },
    },
  ];

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose a function">
            {CASES.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`btn btn-sm ${item === c ? 'is-selected' : ''}`}
                aria-pressed={item === c}
                onClick={() => load({ item: c, start: c === CUBIC ? null : c.start, phase: 0, mark: null })}
              >
                <MathTex tex={c.tex} />
              </button>
            ))}
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${width} ${total}`}
            style={{ aspectRatio: `${width} / ${total}`, touchAction: 'pan-y' }}
            role="group"
            aria-label="A curve, the current guess on the x-axis, and the tangent that gives the next guess"
            onPointerDown={(event) => {
              const id = (event.target as Element).closest('[data-drag]')?.getAttribute('data-drag') as Handle | undefined;
              if (!id) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = { id, grip: (id === 'start' ? x : markAt) - worldX(event) };
            }}
            onPointerMove={(event) => {
              if (drag.current) move(drag.current.id, worldX(event) + drag.current.grip);
            }}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
          >
            <defs>
              <clipPath id={clip}>
                <rect width={width} height={height} />
              </clipPath>
              <clipPath id={tornClip}>
                <polygon points={torn} />
              </clipPath>
              <pattern id={stripes} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="2" height="6" fill="var(--math-secant)" />
              </pattern>
            </defs>

            <g clipPath={`url(#${clip})`}>
              {/* Grid, with the numbers at the edges, away from the axis where the steps are drawn */}
              {buildTicks(frame.xMin, frame.xMax, xStep).map((t, i) => (
                <g key={`x${i}`}>
                  <line x1={sx(t)} x2={sx(t)} y1={0} y2={height} stroke="var(--math-grid-major)" />
                  {sx(t) > 30 && sx(t) < width - 24 && (
                    <text x={sx(t)} y={height - 6} textAnchor="middle" fontSize={font - 1} fontFamily="var(--font-mono)" {...halo} fill="var(--math-axis-label)">
                      {t.toFixed(decimals).replace(/^-(?=0*\.?0*$)/, '').replace('-', '−')}
                    </text>
                  )}
                </g>
              ))}
              {buildTicks(frame.yMin, frame.yMax, yStep).map((t, i) => (
                <line key={`y${i}`} x1={0} x2={width} y1={sy(t)} y2={sy(t)} stroke="var(--math-grid-major)" />
              ))}
              <line x1={0} x2={width} y1={axis} y2={axis} stroke="var(--math-axis)" strokeWidth={1.6} />
              <path d={curve} fill="none" stroke="var(--math-curve)" strokeWidth="var(--math-curve-width)" />

              {guide && (
                <g stroke="var(--math-tangent)">
                  <line x1={sx(HILLTOP)} x2={sx(HILLTOP)} y1={sy(CUBIC.f(HILLTOP))} y2={height} strokeDasharray="2 4" />
                  <line x1={sx(HILLTOP) - 24} x2={sx(HILLTOP) + 24} y1={sy(CUBIC.f(HILLTOP))} y2={sy(CUBIC.f(HILLTOP))} strokeWidth={3} />
                  <text x={sx(HILLTOP)} y={sy(CUBIC.f(HILLTOP)) - 10} textAnchor="middle" {...text} {...halo} fill="var(--math-tangent)">
                    level
                  </text>
                </g>
              )}

              {/* Earlier steps */}
              {all.slice(0, k).map((from, j) => (
                <g key={j} opacity={0.35}>
                  <line x1={sx(from)} x2={sx(from)} y1={axis} y2={sy(item.f(from))} stroke="var(--math-area)" strokeWidth={2} />
                  <line x1={sx(from)} y1={sy(item.f(from))} x2={sx(all[j + 1])} y2={axis} stroke="var(--math-tangent)" strokeWidth={2} />
                </g>
              ))}

              {picked && (
                <>
                  {/* Height of the curve at the guess */}
                  <line x1={sx(x)} x2={sx(x)} y1={axis} y2={sy(y)} stroke="var(--math-area)" strokeWidth={4} />
                  <circle cx={sx(x)} cy={sy(y)} r={5} fill="var(--math-curve)" stroke="var(--math-handle-ring)" strokeWidth={1.5} />

                  {drawn && (
                    <>
                      <line x1={0} y1={tangentAt(frame.xMin)} x2={width} y2={tangentAt(frame.xMax)} stroke="var(--math-tangent)" strokeWidth={1.5} opacity={0.5} />
                      {next !== null && (
                        <>
                          <line x1={sx(x)} y1={sy(y)} x2={sx(next)} y2={axis} stroke="var(--math-tangent)" strokeWidth={3} />
                          <line x1={sx(x)} x2={sx(next)} y1={axis} y2={axis} stroke="var(--math-secant)" strokeWidth={6} />
                        </>
                      )}
                      {closing && (
                        <>
                          <polygon
                            points={`${sx(root)},${axis} ${sx(root)},${tangentAt(root)} ${sx(next!)},${axis}`}
                            fill="var(--math-area)"
                            opacity={0.16}
                          />
                          <line x1={sx(root)} x2={sx(root)} y1={axis} y2={tangentAt(root)} stroke="var(--math-area)" strokeWidth={3} strokeDasharray="5 3" />
                          <line x1={sx(root)} x2={sx(next!)} y1={axis} y2={axis} stroke="var(--math-secant)" strokeWidth={3} strokeDasharray="4 3" />
                        </>
                      )}
                    </>
                  )}
                  {Math.abs(axis - sy(y)) > 26 && inside && !heightHitsSum && (
                    <text
                      x={heightFits ? heightX : sx(x)}
                      y={heightY}
                      textAnchor={heightFits === behind > 0 ? 'start' : 'end'}
                      {...text}
                      {...halo}
                      fill="var(--math-area)"
                    >
                      {heightText}
                    </text>
                  )}
                </>
              )}

              {/* The root, and the sum that gives the next miss */}
              <circle cx={sx(root)} cy={axis} r={4.5} fill="var(--math-curve)" stroke="var(--math-handle-ring)" strokeWidth={1.5} />
              <g textAnchor={blockSide < 0 ? 'end' : 'start'} {...text} {...halo}>
                {/* Two lines if one does not fit beside the root */}
                {(block > 0 || roomAbove(rootText) ? [rootText] : rootText.split(' ').reverse()).map((body, i) => (
                  <text key={i} x={sx(root) + blockSide * 9} y={row(block * (1 + lift + i * 0.85))} fill="var(--math-curve)">
                    {body}
                  </text>
                ))}
                {sum.map(({ body, fill }, i) => (
                  <text key={body} x={sx(root) + blockSide * 9} y={sumRow(i)} fill={fill}>
                    {body}
                  </text>
                ))}
              </g>

              {/* The gap on x² − 2 as a square on the miss */}
              {bracketed && (
                <>
                  <path d={`M${sx(root)} ${bracketY - 8}v8H${sx(x)}v-8`} fill="none" stroke="var(--math-secant)" strokeWidth={2} />
                  <text x={(sx(root) + clamp(sx(x), 0, width)) / 2} y={bracketY + font + 2} textAnchor="middle" {...text} {...halo} fill="var(--math-secant)">
                    miss {num(miss)}
                  </text>
                  <g textAnchor="middle" {...text}>
                    <text x={cornerX} y={font + 6} {...halo} fill="var(--math-area)">
                      <tspan fill="var(--math-secant)">miss × miss</tspan> = gap
                    </text>
                    <text x={cornerX} y={2 * font + 12} {...halo} fill="var(--math-area)">
                      <tspan fill="var(--math-secant)">{num(miss).includes('×') ? `(${num(miss)})²` : miss < 0.001 ? `${num(miss)}²` : `${num(miss)} × ${num(miss)}`}</tspan> ≈ {num(gap)}
                    </text>
                    {squareFits && (
                      <>
                        <g fill="var(--math-area)">
                          <rect x={left} y={floor - inner} width={inner} height={inner} opacity={0.45} />
                          <rect x={left} y={floor - inner - side} width={inner} height={side} opacity={0.28} />
                          <rect x={left + inner} y={floor - inner} width={side} height={inner} opacity={0.28} />
                          <rect
                            x={left + inner}
                            y={floor - inner - side}
                            width={side}
                            height={side}
                            fillOpacity={0.16}
                            stroke="var(--math-area)"
                            strokeWidth={2}
                            strokeDasharray="5 3"
                          />
                        </g>
                        <path d={`M${left + inner} ${floor}h${side}`} stroke="var(--math-secant)" strokeWidth={4} />
                        {whole ? (
                          <text x={left + inner + side / 2} y={floor + font + 4} fill="var(--math-secant)" {...halo} textAnchor={side < 30 ? 'start' : 'middle'}>
                            miss
                          </text>
                        ) : (
                          <>
                            <path
                              d={`M${left + inner + side} ${floor - inner - side}L${copyX} ${cornerTop}M${left + inner + side} ${floor - inner}L${copyX} ${copyEnd}`}
                              stroke="var(--math-axis)"
                              strokeDasharray="2 3"
                            />
                            <g fill="var(--math-area)" clipPath={`url(#${tornClip})`}>
                              <rect x={copyX} y={cornerTop + copy} width={tail} height={tail} opacity={0.45} />
                              <rect x={copyX} y={cornerTop} width={tail} height={copy} opacity={0.28} />
                              <rect x={copyX + tail} y={cornerTop + copy} width={copy} height={tail} opacity={0.28} />
                            </g>
                            <rect
                              x={copyX + tail}
                              y={cornerTop}
                              width={copy}
                              height={copy}
                              fill="var(--math-area)"
                              fillOpacity={0.16}
                              stroke="var(--math-area)"
                              strokeWidth={2}
                              strokeDasharray="5 3"
                            />
                            <path d={`M${copyX + tail} ${copyEnd + 4}h${copy}`} stroke="var(--math-secant)" strokeWidth={4} />
                            <text x={copyX + tail + copy / 2} y={copyEnd + font + 8} fill="var(--math-secant)" {...halo}>
                              miss
                            </text>
                            <text x={copyX + tail + copy / 2} y={copyEnd + 2 * font + 12} fill="var(--text-primary)" {...halo}>
                              {phone ? '' : 'enlarged '}× {num(copy / side)}
                            </text>
                          </>
                        )}
                        <text x={left + inner / 2} y={floor + font + 4} fill="var(--math-axis-label)" {...halo}>
                          {Math.abs(x) > Math.SQRT2 ? '√2' : name(k)}
                        </text>
                        {Math.abs(x) > Math.SQRT2 && (
                          <text x={left + inner / 2} y={floor - inner / 2 + font * 0.35} fill="var(--text-primary)">
                            {phone ? '2' : 'area 2'}
                          </text>
                        )}
                      </>
                    )}
                  </g>
                </>
              )}

              {/* The student's mark */}
              {bracketed && mark !== null && (
                <g>
                  <line x1={sx(markAt)} x2={sx(markAt)} y1={axis - 11} y2={axis + 11} stroke="var(--math-axis)" strokeWidth={2} />
                  <path d={`M${sx(markAt)} ${markTip}l-6 9h12z`} fill="var(--math-axis)" />
                  <text x={sx(markAt) + (markLeft ? -10 : 10)} y={markTip + 9} textAnchor={markLeft ? 'end' : 'start'} {...text} {...halo} fill="var(--math-axis-label)">
                    your mark
                  </text>
                </g>
              )}
              {picked && inside && !bracketed && (!drawn || mark !== null) && k < MAX_STEPS && (
                <g opacity={drawn ? 0.5 : 1} {...(drawn ? {} : slider('mark', 'Your mark for the next guess', markAt, unit, [target.xMin, target.xMax]))}>
                  <line x1={sx(markAt)} x2={sx(markAt)} y1={axis - 40} y2={axis + 40} stroke="var(--math-axis)" strokeWidth={2} strokeDasharray="5 4" />
                  {!drawn && <rect x={sx(markAt) - 20} y={axis - 46} width={40} height={92} fill="transparent" />}
                  <path d={`M${sx(markAt)} ${axis + markSide * 40}l-8 ${markSide * 13}h16z`} fill="var(--math-axis)" />
                  <text x={sx(markAt)} y={axis + markSide * 62 + 4} textAnchor="middle" {...text} {...halo} fill="var(--math-axis-label)">
                    your mark
                  </text>
                </g>
              )}

              {picked && drawn && next !== null && guess(next, k + 1, false)}
              {picked && k === 0 && (
                <g {...slider('start', 'Start x₀', x, 0.05, item.range)}>
                  <circle cx={sx(x)} cy={axis} r={22} fill="transparent" />
                  {guess(x, 0, true)}
                </g>
              )}
              {picked && k > 0 && guess(x, k, true)}
              {!picked &&
                RACE.map((at) => (
                  <g key={at} fill="var(--math-parameter)">
                    <circle cx={sx(at)} cy={axis} r={8} stroke="var(--math-handle-ring)" strokeWidth={2.5} />
                    <text x={sx(at)} y={axis + 26} textAnchor="middle" {...text} {...halo}>
                      {at}
                    </text>
                  </g>
                ))}
              {power > 1.01 && (
                <text x={rootSign > 0 ? width - 10 : 10} y={height - 24} textAnchor={rootSign > 0 ? 'end' : 'start'} {...text} {...halo} fill="var(--text-primary)">
                  enlarged × {num(power)}
                </text>
              )}
            </g>

            {strip && (
              <g>
                {guide && <line x1={sx(HILLTOP)} x2={sx(HILLTOP)} y1={height} y2={height + 15} stroke="var(--math-tangent)" strokeDasharray="2 4" />}
                <text x={8} y={height + 45} {...text} fontWeight={600} fill="var(--math-axis-label)">
                  Start here, and you end at…
                </text>
                {PIECES.map((piece) => {
                  const from = clamp(sx(piece.from), 0, width);
                  return (
                    <rect
                      key={piece.from}
                      x={from}
                      y={height + 10}
                      width={clamp(sx(piece.to), 0, width) - from}
                      height={20}
                      fill={piece.kind === 'cycle' ? `url(#${stripes})` : 'var(--math-secant)'}
                      opacity={piece.kind === 'long' ? 0.2 : 1}
                    />
                  );
                })}
                {CUBIC.flat.map((at) => (
                  <g key={at}>
                    <rect x={sx(at) - 5} y={height + 10} width={10} height={20} fill="var(--math-canvas-bg)" />
                    <circle cx={sx(at)} cy={height + 20} r={3.5} fill="none" stroke="var(--math-secant)" strokeWidth={2} />
                  </g>
                ))}
                {k === 0 && (
                  <line x1={sx(x)} x2={sx(x)} y1={axis + (under > 0 ? font + 18 : 10)} y2={height + 7} stroke="var(--math-parameter)" strokeDasharray="3 4" />
                )}
                <path d={`M${sx(start)} ${height + 10}l-6 -9h12z`} fill="var(--math-parameter)" />
              </g>
            )}
          </svg>
        </div>

        <div className="viz-toolbar" style={{ margin: '0.75rem 0 0' }}>
          {picked ? (
            <div className="preset-pills">
              <button
                type="button"
                className="btn btn-sm btn-primary"
                disabled={stop}
                style={faded(stop)}
                onClick={() => setSetup({ ...setup, phase: phase + 1, mark: drawn ? null : mark })}
              >
                {done ? 'Done' : drawn && next === null ? 'No next guess' : drawn ? `Go to ${name(k + 1)}${enlarges ? ' and enlarge' : ''}` : `Draw the tangent at ${name(k)}`}
              </button>
              <button type="button" className="btn btn-sm" disabled={phase === 0} style={faded(phase === 0)} onClick={() => setSetup({ ...setup, phase: phase - 1, mark: null })}>
                Undo
              </button>
            </div>
          ) : (
            <div className="preset-pills" role="group" aria-label="Which start reaches the root?">
              {RACE.map((at) => (
                <button key={at} type="button" className="btn btn-sm btn-primary" onClick={() => setSetup({ ...setup, start: at })}>
                  Start at {at}
                </button>
              ))}
            </div>
          )}
        </div>
        <p role="status" style={{ margin: '0.75rem 0 0' }}>{story()}</p>

        {strip && (
          <div className="viz-legend">
            <span className="legend-item">
              <span className="legend-swatch" style={{ height: 12, background: 'var(--math-secant)' }} />
              the root
            </span>
            <span className="legend-item">
              <svg width="14" height="12" aria-hidden="true">
                <rect width="14" height="12" fill={`url(#${stripes})`} />
              </svg>
              the cycle between 0 and 1
            </span>
            <span className="legend-item">
              <svg width="12" height="12" aria-hidden="true">
                <circle cx="6" cy="6" r="4" fill="none" stroke="var(--math-secant)" strokeWidth="2" />
              </svg>
              level tangent: no next guess
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ height: 12, background: 'var(--math-secant)', opacity: 0.2 }} />
              too long a path to be sure
            </span>
          </div>
        )}
      </div>

      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Solve the tangent, then repeat</h2>

        <div className="math-readout-box">
          <MathTex tex={String.raw`x_{k+1} = x_k - \frac{f(x_k)}{f'(x_k)}`} />
          <span style={{ fontSize: '0.88rem' }}>
            On the tangent, slope = height ÷ move. So move = height ÷ slope.
          </span>
        </div>

        {picked && (
          <div className="math-readout-box">
            <div className="readout-row" style={{ fontWeight: 700 }}>
              <span>Guess</span>
              <span>Miss</span>
            </div>
            {[...all, ...(drawn && next !== null ? [next] : [])].map((value, i) => (
              <div key={i} className="readout-row">
                <span className="mono-val">{name(i)} = {place(value)}</span>
                <span className="mono-val">{num(Math.abs(value - root))}</span>
              </div>
            ))}
          </div>
        )}

        <div className="prompt-list">
          {prompts.map(({ title, body, to }) => (
            <button key={title} type="button" className="prompt-card" onClick={() => load(to)}>
              <span className="prompt-title">{title}</span>
              <span className="prompt-desc">{body}</span>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}

export default NewtonsMethodViz;
