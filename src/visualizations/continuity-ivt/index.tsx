import { useLayoutEffect, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { buildTicks, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  BREAK_X,
  BROKEN,
  bentCurve,
  findCrossings,
  isBetween,
  isContinuousOn,
  monotonePieces,
  shadowGap,
  valueAt,
  type CurveId,
} from './math';

const VIEW = { xMin: -2.4, xMax: 2.4, yMin: 0, yMax: 2.4 };
const REACH = 2.1; // a and b stay within ±REACH
const MIN_GAP = 0.3;
const L_RANGE = [0.1, 2.3] as const;
// Room outside the plot: the shadow and promise lanes, their names, and the x-axis labels.
const WALL = 88;
const TOP = 30;
const BOTTOM = 42;
const SHADOW_X = WALL - 9;
const PROMISE_X = WALL - 29;
const LANE = 12;

const CURVE_ORDER: CurveId[] = ['smooth', 'hole', 'jump', 'overlap'];
const AREA = 'var(--math-area)';
const label = {
  fontSize: 12,
  fontWeight: 700,
  fontFamily: 'var(--font-mono)',
  stroke: 'var(--math-canvas-bg)',
  strokeWidth: 4,
  paintOrder: 'stroke',
} as const;

const minus = (text: string) => text.replace('-', '−');
/** Two decimals, or three when two would hide that a height only comes close to another one. */
const num = (v: number) => minus(formatNum(v, Math.abs(v * 100 - Math.round(v * 100)) < 1e-6 ? 2 : 3));
const round = (v: number, step: number) => Math.round(v / step) / Math.round(1 / step);

type Target = 'a' | 'b' | 'L' | 'c' | 'value' | 'bend';
/** ends and continuous are questions about a covered graph; seen shows the answer to ends; bend tests the answer to continuous. */
type Stage = 'ends' | 'seen' | 'continuous' | 'bend' | 'free';

const START = { a: -2, b: 2, L: 1.2, c: 0 };
// Every bend passes through (0, 1.2), so the challenge uses another height.
const BEND_MARKS = { L: 1, c: 0.19 };
const START_BEND = 0.35;
const BEND_RANGE = [-0.2, 0.45] as const; // keeps the graph inside the view
/** The bend handle rides on the graph here, where f(1) = 1.5 − 3 · bend. */
const BEND_X = 1;
const STAYS = 'One c always stays';

const TRIES: Array<{ title: string; text: string; curve: CurveId; L: number; c: number; a?: number }> = [
  { title: 'Repair the hole', text: 'One point is out of place. Can moving it close the gap?', curve: 'hole', L: 1.44, c: BREAK_X },
  { title: 'Outside the promise', text: 'L = 1.90 is above both ends. Does that mean there is no c?', curve: 'smooth', L: 1.9, c: -1 },
  { title: 'Walk across the jump', text: 'Drag c from left to right. Which heights does L skip?', curve: 'jump', L: 0.85, c: 0.5 },
  { title: 'Leave the break out', text: 'Now a is past the jump. Is there a promise again?', curve: 'jump', L: 1.7, c: 1.6, a: 1 },
];

export function ContinuityIvtViz() {
  const [curveId, setCurveId] = useState<CurveId>('smooth');
  const [{ a, b, L, c }, setMarks] = useState(START);
  const [value, setValue] = useState<number | null>(null);
  const [stage, setStage] = useState<Stage>('ends');
  const [feedback, setFeedback] = useState('');
  const [bend, setBend] = useState(START_BEND);
  /** The answer to the question that belongs to a broken graph. */
  const [guess, setGuess] = useState<string | null>(null);
  const [width, setWidth] = useState(700);
  const svgRef = useRef<SVGSVGElement | null>(null);
  // What is being dragged, the distance from the finger to it, and where the plot was: text above it can change its place.
  const drag = useRef<{ target: Target; dx: number; dy: number; rect: DOMRect } | null>(null);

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

  const curve = curveId === 'smooth' ? bentCurve(bend) : BROKEN[curveId];
  const covered = stage === 'ends' || stage === 'continuous';
  const at = (x: number) => valueAt(curve, value, x);
  const fa = at(a);
  const fb = at(b);
  const pieces = monotonePieces(curve, a, b);
  const crossings = findCrossings(curve, value, a, b, L);
  const continuous = isContinuousOn(curve, value, a, b);
  const promised = continuous && isBetween(L, fa, fb);
  const leftH = curve.left(BREAK_X);
  const rightH = curve.right(BREAK_X);
  const breakInside = value !== null && a <= BREAK_X && BREAK_X <= b;
  const breakBetween = a < BREAK_X && BREAK_X < b;
  const gap = shadowGap(curve, value, a, b);
  // While this question is open, nothing on the page may give away that f is not continuous.
  const asking = curveId === 'overlap' && breakBetween && !gap && !guess;
  // The next question asks whether continuity forces a c, so do not answer it here.
  const early = stage === 'seen' && value === null;
  const insideLimits = [...(a < BREAK_X ? [leftH] : []), ...(b > BREAK_X ? [rightH] : [])];

  const show = (id: CurveId, next: Stage, marks: Partial<typeof START> = {}, text = '') => {
    setCurveId(id);
    setBend(START_BEND);
    setValue(id === 'smooth' ? null : BROKEN[id].startValue);
    setGuess(null);
    setMarks({ ...START, ...marks });
    setStage(next);
    setFeedback(text);
  };
  /** Each graph opens with its own question. */
  const pick = (id: CurveId) => {
    const next = stage === 'seen' ? 'seen' : id === 'smooth' ? 'bend' : 'free';
    show(id, next, id === 'hole' ? { L: 1.44, c: BREAK_X } : next === 'bend' ? BEND_MARKS : {});
  };
  const answer = (said: string) => {
    if (stage === 'continuous') {
      show('smooth', 'bend', BEND_MARKS, `You said ${said.toLowerCase()}. This graph does, three times. But that is only one graph. `);
    } else if (said === 'No') {
      show('smooth', 'seen', {}, 'Not always. This graph fits the same two ends, and it takes the height 1.20 three times. Now try Jump.');
    } else {
      show('jump', 'seen', {}, `${said === 'Yes' ? 'Not always' : 'Right'}. This graph fits the same two ends and never takes the height 1.20. Now try Continuous.`);
    }
  };
  const explainBend = (said: string) => {
    setStage('free');
    setFeedback(
      `${said === STAYS ? 'Right' : 'Not while L is between f(a) and f(b)'}. A continuous graph cannot skip a height on its way from f(a) to f(b). Bending it can stretch the shadow, but can never open a gap in it. This is the Intermediate Value Theorem.`,
    );
  };

  const moveL = (y: number) => {
    const next = clamp(round(y, 0.01), ...L_RANGE);
    const hits = findCrossings(curve, value, a, b, next);
    const nearest = hits.sort((u, v) => Math.abs(u - c) - Math.abs(v - c))[0] ?? c;
    setMarks((m) => ({ ...m, L: next, c: nearest }));
  };
  const moveC = (x: number) => {
    const next = clamp(round(x, 0.01), a, b);
    setMarks((m) => ({ ...m, c: next, L: at(next) }));
  };
  const moveEnd = (end: 'a' | 'b', x: number) => {
    const next = round(x, 0.05);
    setMarks((m) =>
      end === 'a'
        ? { ...m, a: clamp(next, -REACH, round(m.b - MIN_GAP, 0.05)) }
        : { ...m, b: clamp(next, round(m.a + MIN_GAP, 0.05), REACH) },
    );
  };
  const moveBend = (next: number) => {
    const k = clamp(round(next, 0.01), ...BEND_RANGE);
    const hits = findCrossings(bentCurve(k), null, a, b, L);
    setBend(k);
    setMarks((m) => ({ ...m, c: hits.sort((u, v) => Math.abs(u - m.c) - Math.abs(v - m.c))[0] ?? m.c }));
  };
  const moveValue = (y: number) => setValue(clamp(round(y, 0.01), ...L_RANGE));
  const snap = (y: number, heights: number[]) => heights.find((h) => Math.abs(h - y) < 0.04) ?? y;

  const plotW = width - WALL;
  const plotH = Math.max(260, plotW * 0.62);
  const height = TOP + plotH + BOTTOM;
  const plot = createPlotTransform(VIEW, plotW, plotH);
  const sx = (x: number) => WALL + plot.toScreenX(x);
  const sy = (y: number) => TOP + plot.toScreenY(y);
  const floor = sy(0);

  const samples = (from: number, to: number, f: (x: number) => number) =>
    Array.from({ length: 61 }, (_, i) => {
      const x = from + ((to - from) * i) / 60;
      return [sx(x), sy(f(x))] as const;
    });
  const path = (points: ReadonlyArray<readonly [number, number]>) =>
    points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
  const curvePath = (from: number, to: number) =>
    monotonePieces(curve, from, to)
      .map((p) => path(samples(p.from, p.to, p.f)))
      .join('');
  // Everything between the wall and the graph, for the heights that the graph takes.
  const shade = pieces
    .map((p) => {
      const line = samples(p.from, p.to, p.f);
      const up = line[0][1] > line[60][1] ? line : [...line].reverse();
      return `${path([[WALL, up[0][1]], ...up, [WALL, up[60][1]]])}Z`;
    })
    .join('');

  const pointer = (event: React.PointerEvent, rect: DOMRect) => ({
    x: plot.toWorldX(event.clientX - rect.left - WALL),
    y: plot.toWorldY(event.clientY - rect.top - TOP),
  });
  const dragTo = (event: React.PointerEvent) => {
    if (!drag.current) return;
    const { target, dx, dy, rect } = drag.current;
    const p = pointer(event, rect);
    const x = p.x + dx;
    const y = p.y + dy;
    if (target === 'L') moveL(curveId === 'hole' ? snap(y, [leftH]) : y);
    else if (target === 'c') moveC(x);
    else if (target === 'bend') moveBend((1.5 - y) / 3);
    else if (target === 'value') moveValue(snap(y, [leftH, rightH]));
    else moveEnd(target, x);
  };

  const cNames = crossings.map((_, i) => (crossings.length > 1 ? `c${'₁₂₃'[i]}` : 'c'));
  const cText = crossings.length ? crossings.map(num).join(', ') : 'no c';
  const interval = `[${minus(String(a))}, ${minus(String(b))}]`;
  const thereIs = `there ${crossings.length > 1 ? 'are' : 'is'} ${['no c', 'one c', 'two values of c', 'three values of c'][crossings.length]}`;
  const verdict = covered
    ? 'Light from the right pushes each point of a graph straight onto the y-axis, at its own height. The heights that it covers are the shadow of the graph. The graph and its shadow are both hidden for now.'
    : asking
      ? 'The solid bar on the y-axis is the shadow: every height that the graph takes over [a, b].'
      : early
        ? `At L = ${num(L)}, ${thereIs}.`
      : stage === 'bend'
        ? `At L = ${num(L)}, ${thereIs}. Watch this number while you bend the graph.${isBetween(L, fa, fb) ? '' : ' For this challenge, put L back between f(a) and f(b).'}`
        : promised
          ? `f is continuous on ${interval} and L is between f(a) and f(b). So at least one c is promised. Here ${thereIs}.`
          : continuous
            ? `L is not between f(a) and f(b), so nothing is promised. ${crossings.length ? 'But the shadow reaches this height' : 'The shadow does not reach this height'}, so ${thereIs}.`
            : crossings.length
              ? `Continuity fails at 0.8, so nothing is promised. But L lands on the shadow, so ${thereIs}.`
              : `Continuity fails at 0.8, so nothing is promised. L ${gap && isBetween(L, ...gap) ? 'lands in the gap' : 'misses the shadow'}, so ${thereIs}.`;

  const buttons = (options: string[], act: (option: string) => void) => (
    <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '0.4rem' }}>
      {options.map((option) => (
        <button key={option} type="button" className="btn btn-sm" onClick={() => act(option)}>
          {option}
        </button>
      ))}
    </span>
  );

  const message = () => {
    const say = (text: string, action?: React.ReactNode) => (
      <>
        <p style={{ margin: action ? '0 0 0.5rem' : 0 }}>{text}</p>
        {action}
      </>
    );
    const ask = (text: string, options: string[], act: (option: string) => void) => (
      <>
        <p style={{ margin: '0 0 0.5rem' }}>
          <strong>Predict:</strong> {text}
        </p>
        {buttons(options, act)}
      </>
    );
    const go = (text: string, id: CurveId) => stage === 'free' && buttons([text], () => pick(id));
    const graded = (right: string) => (guess ? `${guess === right ? 'Right' : 'Not this time'}. ` : '');

    if (stage === 'ends')
      return ask(
        'You see only the ends: f(−2) = 0.60 and f(2) = 1.80. L = 1.20 is between them. Does the graph take the height L = 1.20?',
        ['Yes', 'No', 'Cannot tell'],
        answer,
      );
    if (stage === 'continuous')
      return ask(
        'Same ends, and now you also know that f is continuous on [−2, 2]. Must the graph take the height L = 1.00?',
        ['Yes', 'No', 'Cannot tell'],
        answer,
      );
    if (stage === 'bend')
      return say(
        `${feedback}Bend the graph: drag its arrow point up or down. The ends stay fixed. Can you make every c disappear while L is between them?`,
        bend !== START_BEND && buttons(['I made every c disappear', STAYS], explainBend),
      );
    if (feedback) return say(feedback, curveId === 'smooth' && go('Next: repair a hole', 'hole'));
    if (value === null)
      return say(
        stage === 'seen'
          ? 'The ends are the same for every graph. Only the middle is different.'
          : 'Drag L up and down the y-axis, drag c along the graph, or bend the graph.',
      );
    if (isContinuousOn(curve, value, -2, 2))
      return say(
        `${graded('Yes')}The gap is closed. Left, right and value now agree at 1.44. That is what continuous at x = 0.8 means. Can one point also repair a jump?`,
        go('Try it on Jump', 'jump'),
      );
    if (!breakInside)
      return say(
        'The break is no longer inside the interval. Only the graph over [a, b] casts the shadow. Drag a or b to bring the break back in.',
      );
    if (!breakBetween)
      return say(
        continuous
          ? 'The break is now at an end of the interval. Only the side inside [a, b] has to agree with f(0.8), and it does.'
          : `The break is now at an end of the interval. The closed interval [a, b] includes that end, so f(0.8) must still agree with the side inside. That side ends at ${num(insideLimits[0])}, but f(0.8) = ${num(value)}.`,
      );
    if (curveId === 'overlap') {
      if (gap) return say('On this short interval the two parts of the shadow no longer overlap, so a gap opens. Drag a or b outward to close it.');
      if (asking) return ask('This shadow has no gap between f(a) and f(b). Is f continuous?', ['Yes', 'No'], setGuess);
      return say(
        `${graded('No')}The left side ends at 1.44 and the right side starts at 0.90, so the graph breaks at 0.8. The two parts of the shadow overlap and hide the break. Continuous guarantees no gap. No gap does not guarantee continuous.`,
      );
    }
    if (curveId === 'jump' && value !== curve.startValue)
      return say(
        `${graded('No')}The point fills one height, ${num(value)}. The two sides still end at 0.88 and 1.50, so no single value agrees with both. Does every break leave a gap?`,
        go('Look at Overlap', 'overlap'),
      );
    if (guess) return say(`You said ${guess.toLowerCase()}. Test it: drag the solid point f(0.8) ${curveId === 'hole' ? 'down to' : 'into'} the gap.`);
    return ask('You may move one point, f(0.8). Can that close the gap in the shadow?', ['Yes', 'No'], setGuess);
  };

  /** A point of the graph that moves up and down. */
  const movable = (target: 'value' | 'bend', x: number, y: number, name: string | null, side: 'right' | 'left' | 'above') => (
    <g data-drag={target} style={{ cursor: 'ns-resize' }}>
      <circle cx={sx(x)} cy={sy(y)} r={20} fill="transparent" />
      <path d="M0 -18L6 -11H-6ZM0 18L6 11H-6Z" transform={`translate(${sx(x)} ${sy(y)})`} fill="var(--math-curve)" />
      <circle cx={sx(x)} cy={sy(y)} r={7} fill="var(--math-curve)" stroke="var(--math-handle-ring)" strokeWidth={2} />
      {name && (
        <text x={sx(x) + (side === 'right' ? 12 : -12)} y={sy(y) + (side === 'above' ? -10 : 19)} textAnchor={side === 'right' ? 'start' : 'end'} {...label} fill="var(--math-curve)">
          {name}
        </text>
      )}
    </g>
  );

  const endHandle = (end: 'a' | 'b') => {
    const x = end === 'a' ? a : b;
    return (
      <g
        key={end}
        data-drag={covered ? undefined : end}
        role="slider"
        tabIndex={covered ? -1 : 0}
        aria-label={`Interval end ${end}`}
        aria-valuemin={end === 'a' ? -REACH : a + MIN_GAP}
        aria-valuemax={end === 'a' ? b - MIN_GAP : REACH}
        aria-valuenow={x}
        aria-disabled={covered}
        style={{ cursor: covered ? 'default' : 'ew-resize' }}
        onKeyDown={(event) => {
          const by = { ArrowRight: 0.05, ArrowUp: 0.05, ArrowLeft: -0.05, ArrowDown: -0.05 }[event.key];
          if (!by || covered) return;
          event.preventDefault();
          moveEnd(end, x + by);
        }}
      >
        <circle cx={sx(x)} cy={floor} r={20} fill="transparent" />
        <circle cx={sx(x)} cy={floor} r={10} fill="var(--math-secant)" stroke="var(--math-handle-ring)" strokeWidth={2} />
        <text x={sx(x)} y={floor + 4} textAnchor="middle" fontSize={12} fontWeight={700} fontFamily="var(--font-mono)" fill="var(--math-handle-label)">
          {end}
        </text>
      </g>
    );
  };

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose a graph with the same ends">
            {CURVE_ORDER.map((id) => {
              const selected = !covered && curveId === id;
              return (
                <button
                  key={id}
                  type="button"
                  className={`btn btn-sm ${selected ? 'is-selected' : ''}`}
                  aria-pressed={selected}
                  onClick={() => pick(id)}
                >
                  {id === 'smooth' ? 'Continuous' : BROKEN[id].label}
                </button>
              );
            })}
          </div>
          <button type="button" className="btn btn-sm" onClick={() => show('smooth', 'ends')}>
            Start over
          </button>
        </div>

        {/* Room for the longest message, so the plot stays still while a drag changes the text */}
        <div style={{ margin: '0 0 0.75rem', minHeight: width < 520 ? '11.5rem' : '7.4rem' }} aria-live="polite">
          {message()}
          {stage === 'seen' && (
            <div style={{ marginTop: '0.5rem' }}>
              {buttons(['Next: what if f is continuous?'], () => show('smooth', 'continuous', BEND_MARKS))}
            </div>
          )}
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${width} ${height}`}
            style={{ aspectRatio: `${width} / ${height}`, touchAction: 'pan-y' }}
            role="group"
            aria-label={
              covered
                ? 'A graph with its middle covered. Only its two ends and the height L are shown.'
                : `${curve.label} graph over ${interval} and its shadow on the y-axis. L = ${num(L)}, ${cText}.`
            }
            onPointerDown={(event) => {
              const target = (event.target as Element).closest('[data-drag]')?.getAttribute('data-drag') as Target | null;
              if (!target) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              const rect = event.currentTarget.getBoundingClientRect();
              const p = pointer(event, rect);
              // The nearest c is the one being held.
              const x =
                target === 'c'
                  ? [...crossings].sort((u, v) => Math.abs(u - p.x) - Math.abs(v - p.x))[0]
                  : target === 'b'
                    ? b
                    : a;
              drag.current = { target, dx: x - p.x, dy: (target === 'value' ? value! : target === 'bend' ? at(BEND_X) : L) - p.y, rect };
            }}
            onPointerMove={dragTo}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
          >
            {/* Axes. The y-axis stands at the left edge, where the shadow falls. */}
            <g fontSize={11} fontFamily="var(--font-mono)" fill="var(--math-axis-label)">
              {buildTicks(-2, 2, 1).map((x) => (
                <g key={x}>
                  <line x1={sx(x)} y1={TOP} x2={sx(x)} y2={floor} stroke="var(--math-grid-major)" />
                  <text x={sx(x)} y={floor + 22} textAnchor="middle">
                    {minus(String(x))}
                  </text>
                </g>
              ))}
              {[0.5, 1, 1.5, 2].map((y) => (
                <g key={y}>
                  <line x1={WALL} y1={sy(y)} x2={width} y2={sy(y)} stroke="var(--math-grid-major)" />
                  {/* 0.5 would sit on f(a) */}
                  {y > 0.5 && (
                    <text x={WALL + 4} y={sy(y) - 4}>
                      {y.toFixed(1)}
                    </text>
                  )}
                </g>
              ))}
            </g>

            {!covered && (
              <>
                <path d={shade} fill={AREA} opacity={0.15} />
                <path
                  d={curvePath(VIEW.xMin, a) + curvePath(b, VIEW.xMax)}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth={1.6}
                  strokeDasharray="3 5"
                  opacity={0.55}
                />
              </>
            )}

            <line x1={WALL} y1={TOP - 8} x2={WALL} y2={floor} stroke="var(--math-axis)" strokeWidth={1.6} />
            <line x1={WALL} y1={floor} x2={width} y2={floor} stroke="var(--math-axis)" strokeWidth={1.6} />
            <text x={width - 5} y={floor - 9} textAnchor="end" {...label} fill="var(--math-axis-label)">
              x
            </text>
            <text x={WALL + 7} y={TOP - 8} {...label} fill="var(--math-axis-label)">
              y
            </text>
            <line x1={sx(a)} y1={floor} x2={sx(b)} y2={floor} stroke="var(--math-secant)" strokeWidth={5} />

            {/* The promise: heights between f(a) and f(b) */}
            {!covered && !asking && !early && (
              <g>
                <text x={PROMISE_X + 11} y={12} textAnchor="end" {...label} fontSize={11} fill={AREA}>
                  {continuous ? 'promise' : 'no promise'}
                </text>
                <rect
                  x={PROMISE_X - LANE / 2}
                  y={Math.min(sy(fa), sy(fb))}
                  width={LANE}
                  height={Math.max(2, Math.abs(sy(fa) - sy(fb)))}
                  fill={continuous ? AREA : 'none'}
                  fillOpacity={0.3}
                  stroke={AREA}
                  strokeWidth={1.2}
                  strokeDasharray={continuous ? undefined : '3 4'}
                />
              </g>
            )}
            {!covered && (
              <text x={WALL - 2} y={26} textAnchor="end" {...label} fontSize={11} fill={AREA}>
                shadow
              </text>
            )}

            {/* Ends of the graph, carried across to their heights */}
            {(['a', 'b'] as const).map((end) => {
              const x = end === 'a' ? a : b;
              const y = end === 'a' ? fa : fb;
              return (
                <g key={end}>
                  <line x1={sx(x)} y1={floor} x2={sx(x)} y2={sy(y)} stroke="var(--math-secant)" strokeWidth={1.4} strokeDasharray="3 4" />
                  <line x1={sx(x)} y1={sy(y)} x2={PROMISE_X + LANE / 2} y2={sy(y)} stroke={AREA} strokeWidth={1.2} strokeDasharray="3 4" opacity={0.8} />
                </g>
              );
            })}

            {!covered && (
              <>
                {/* The shadow itself */}
                {pieces.map((p) => (
                  <line
                    key={p.from}
                    x1={SHADOW_X}
                    x2={SHADOW_X}
                    y1={sy(p.f(p.from))}
                    y2={sy(p.f(p.to))}
                    stroke={AREA}
                    strokeWidth={LANE}
                  />
                ))}
                {breakInside &&
                  [...insideLimits, value].map((h, i) => (
                    <line key={i} x1={SHADOW_X} y1={sy(h)} x2={sx(BREAK_X)} y2={sy(h)} stroke={AREA} strokeDasharray="3 4" />
                  ))}
                {gap && (
                  <g>
                    {gap[1] > gap[0] && (
                      <path d={`M${WALL + 28} ${sy(gap[1])}h6V${sy(gap[0])}h-6`} fill="none" stroke={AREA} strokeWidth={2} />
                    )}
                    <text x={WALL + 40} y={sy(gap[1]) + (curveId === 'hole' ? -8 : 16)} {...label} fill={AREA}>
                      gap
                    </text>
                  </g>
                )}

                <path d={curvePath(a, b)} fill="none" stroke="var(--math-curve)" strokeWidth={3.2} strokeLinejoin="round" />
              </>
            )}

            {covered && (
              <g>
                <rect
                  x={sx(-2) + 14}
                  y={TOP + 6}
                  width={sx(2) - sx(-2) - 28}
                  height={plotH - 24}
                  rx={8}
                  fill="var(--bg-subtle)"
                  stroke="var(--border-strong)"
                />
                <text x={sx(0)} y={sy(1.75)} textAnchor="middle" fontSize={13} fontWeight={600} fill="var(--text-secondary)">
                  The middle is covered
                </text>
              </g>
            )}

            {/* The height L, carried from the y-axis across the graph */}
            <g data-drag={covered ? undefined : 'L'} style={{ cursor: covered ? 'default' : 'ns-resize' }}>
              <line x1={PROMISE_X} y1={sy(L)} x2={width} y2={sy(L)} stroke="transparent" strokeWidth={20} />
              <line x1={48} y1={sy(L)} x2={width} y2={sy(L)} stroke="var(--math-canvas-bg)" strokeWidth={5} opacity={0.7} />
              <line x1={48} y1={sy(L)} x2={width} y2={sy(L)} stroke={AREA} strokeWidth={2.2} />
              <rect x={0} y={sy(L) - 20} width={50} height={40} fill="transparent" />
              <rect x={2} y={sy(L) - 17} width={46} height={34} rx={6} fill={AREA} stroke="var(--math-handle-ring)" strokeWidth={1.5} />
              <text textAnchor="middle" fontSize={12} fontWeight={700} fontFamily="var(--font-mono)" fill="var(--math-handle-label)">
                <tspan x={25} y={sy(L) - 3}>L</tspan>
                <tspan x={25} y={sy(L) + 11}>{num(L)}</tspan>
              </text>
            </g>

            {(['a', 'b'] as const).map((end) => {
              const x = end === 'a' ? a : b;
              const y = end === 'a' ? fa : fb;
              const onPoint = value !== null && x === BREAK_X;
              return (
                <g key={end}>
                  <circle cx={sx(x)} cy={sy(y)} r={5} fill="var(--math-curve)" stroke="var(--math-handle-ring)" strokeWidth={1.5} />
                  <text
                    // Beside the arrows of the movable point when this end is at the break.
                    x={sx(x) + (!onPoint ? 0 : end === 'a' ? -12 : 12)}
                    y={sy(y) + (onPoint || end === 'a' ? 20 : -12)}
                    textAnchor={!onPoint ? 'middle' : end === 'a' ? 'end' : 'start'}
                    {...label}
                    fill="var(--math-curve)"
                  >
                    f({end})
                  </text>
                </g>
              );
            })}

            {/* A height that no point takes is an open ring on the shadow; one that only the movable point takes is a dot */}
            {!covered && breakInside && !continuous && (
              <g>
                {insideLimits.filter((h) => !findCrossings(curve, value, a, b, h).length).map((h, i) => (
                  <circle key={i} cx={SHADOW_X} cy={sy(h)} r={5} fill="var(--math-canvas-bg)" stroke={AREA} strokeWidth={2} />
                ))}
                {findCrossings(curve, value, a, b, value).length === 1 && (
                  <circle cx={SHADOW_X} cy={sy(value)} r={5} fill={AREA} stroke="var(--math-canvas-bg)" strokeWidth={1.5} />
                )}
              </g>
            )}

            {/* The break and its one movable point */}
            {!covered && value !== null && (
              <g>
                {[leftH, rightH].map((h, i) => (
                  <circle key={i} cx={sx(BREAK_X)} cy={sy(h)} r={6} fill="var(--math-canvas-bg)" stroke="var(--math-curve)" strokeWidth={2.4} />
                ))}
                {movable('value', BREAK_X, value, breakBetween ? 'f(0.8)' : null, curveId === 'overlap' ? (value >= leftH ? 'above' : 'right') : value <= rightH ? 'right' : 'left')}
              </g>
            )}

            {!covered && value === null && a < BEND_X && BEND_X < b && movable('bend', BEND_X, at(BEND_X), 'bend', 'right')}

            {(['a', 'b'] as const).map(endHandle)}

            {/* Each c, plumb below the place where L meets the graph */}
            {!covered &&
              crossings.map((x, i) => {
                const near = (j: number) => j in crossings && Math.abs(sx(crossings[j]) - sx(x)) < 20;
                return (
                  <g
                    key={i}
                    data-drag="c"
                    // Where c sits on a movable point, a drag moves the point.
                    pointerEvents={(value !== null && x === BREAK_X) || (value === null && Math.abs(x - BEND_X) < 0.04) ? 'none' : undefined}
                    style={{ cursor: 'ew-resize' }}
                  >
                    <line x1={sx(x)} y1={sy(L)} x2={sx(x)} y2={floor} stroke="var(--math-parameter)" strokeWidth={2} strokeDasharray="4 4" />
                    <circle cx={sx(x)} cy={sy(L)} r={18} fill="transparent" />
                    <circle cx={sx(x)} cy={sy(L)} r={7} fill="var(--math-parameter)" stroke="var(--math-handle-ring)" strokeWidth={2} />
                    <circle cx={sx(x)} cy={floor} r={4.5} fill="var(--math-parameter)" stroke="var(--math-handle-ring)" strokeWidth={1.5} pointerEvents="none" />
                    <text
                      x={sx(x)}
                      y={floor + 37}
                      textAnchor={near(i + 1) ? 'end' : near(i - 1) ? 'start' : 'middle'}
                      {...label}
                      fontSize={13}
                      fill="var(--math-parameter)"
                    >
                      {cNames[i]}
                    </text>
                  </g>
                );
              })}
          </svg>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Height L</span>
              <span className="mono-val" style={{ color: AREA }}>{num(L)}</span>
            </div>
            <input
              aria-label="Height L"
              className="range-slider"
              type="range"
              min={L_RANGE[0]}
              max={L_RANGE[1]}
              step={0.01}
              value={L}
              disabled={covered}
              aria-valuetext={covered ? num(L) : `${num(L)}, ${cText}`}
              onChange={(e) => moveL(Number(e.target.value))}
            />
          </label>
          <label className="control-field">
            <div className="control-label-row">
              <span>Walk c</span>
              <span className="mono-val" style={{ color: 'var(--math-parameter)' }}>{covered ? 'covered' : cText}</span>
            </div>
            <input
              aria-label="Walk c along the graph"
              className="range-slider"
              type="range"
              min={a}
              max={b}
              step={0.01}
              value={c}
              disabled={covered}
              aria-valuetext={crossings.length ? `c = ${num(c)}, L = ${num(L)}` : 'no c at this height'}
              onChange={(e) => moveC(Number(e.target.value))}
            />
          </label>
          {!covered && value === null && (
            <label className="control-field">
              <div className="control-label-row">
                <span>Bend the graph</span>
                <span className="mono-val" style={{ color: 'var(--math-curve)' }}>{num(bend)}</span>
              </div>
              <input
                aria-label="Bend the graph"
                className="range-slider"
                type="range"
                min={BEND_RANGE[0]}
                max={BEND_RANGE[1]}
                step={0.01}
                value={bend}
                aria-valuetext={`${num(bend)}, ${cText}`}
                onChange={(e) => moveBend(Number(e.target.value))}
              />
            </label>
          )}
          {!covered && value !== null && (
            <label className="control-field">
              <div className="control-label-row">
                <span>Height of the point f(0.8)</span>
                <span className="mono-val" style={{ color: 'var(--math-curve)' }}>{num(value)}</span>
              </div>
              <input
                aria-label="Height of the point f(0.8)"
                className="range-slider"
                type="range"
                min={L_RANGE[0]}
                max={L_RANGE[1]}
                step={0.01}
                value={value}
                onChange={(e) => moveValue(Number(e.target.value))}
              />
            </label>
          )}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <h2 className="panel-heading">Which heights does the graph take?</h2>
        <div className="insight-callout" aria-live="polite">{verdict}</div>

        {!covered && (
          <>
            <MathTex tex={curve.tex(value)} />
            {value !== null && !asking && (
              <div className="math-readout-box">
                <div className="readout-row">
                  <span>From the left of 0.8</span>
                  <span className="mono-val">{num(leftH)}</span>
                </div>
                <div className="readout-row">
                  <span>From the right of 0.8</span>
                  <span className="mono-val">{num(rightH)}</span>
                </div>
                <div className="readout-row">
                  <span>Value f(0.8)</span>
                  <span className="mono-val">{num(value)}</span>
                </div>
                <div className="readout-row">
                  <strong>Continuous at 0.8?</strong>
                  <strong>{isContinuousOn(curve, value, -2, 2) ? 'yes, all three agree' : 'no, they differ'}</strong>
                </div>
              </div>
            )}
          </>
        )}

        {stage === 'free' && (
          <div className="prompt-list">
            {TRIES.map((t) => (
              <button
                key={t.title}
                type="button"
                className="prompt-card"
                onClick={() => show(t.curve, 'free', { L: t.L, c: t.c, a: t.a ?? START.a })}
              >
                <span className="prompt-title">{t.title}</span>
                <span className="prompt-desc">{t.text}</span>
              </button>
            ))}
          </div>
        )}
      </aside>
    </div>
  );
}

export default ContinuityIvtViz;
