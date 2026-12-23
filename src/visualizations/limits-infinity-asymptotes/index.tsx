import { useLayoutEffect, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { buildPolylinePath, buildTicks, chooseGridStep, clamp, createPlotTransform, formatNum, formatTick } from '../shared/plot';
import {
  ALL_TRACED,
  beyond,
  CURVES,
  INPUTS,
  POLE,
  shadow,
  slantLine,
  staysWithin,
  tidyInput,
  trace,
  X_MAX,
  type CurveId,
  type EndCurve,
  type Traced,
} from './math';

const TOP = 42;
const BOTTOM = 46;
const U_MAX = 1.08;
// Past the edge of the left graph, each of these many px multiplies x by 10.
const DECADE = 60;

const CURVE = 'var(--math-curve)';
const INPUT = 'var(--math-secant)';
const OUTPUT = 'var(--math-area)';
const MOVED = 'var(--math-parameter)';
const LINE = 'var(--math-tangent)';
const PAPER = 'var(--math-canvas-bg)';

const QUESTIONS: Record<CurveId, { ask: string; options: string[]; answer: string }> = {
  rational: {
    ask: 'Follow the curve far out to the right, and then far out to the left. Will the two ends come to the same height? Choose, then drag x to find out.',
    options: ['The same height', 'Different heights'],
    answer: 'The same height',
  },
  wave: {
    ask: 'This curve crosses the height 1.2 again and again. Is y = 1.2 a horizontal asymptote? Decide before you see the right graph.',
    options: ['Yes', 'No, it crosses the line'],
    answer: 'Yes',
  },
  arctan: {
    ask: 'The left graph gets level at both ends. On the right graph both ends come to u = 0. Will the two pieces meet there?',
    options: ['They meet', 'They do not meet'],
    answer: 'They do not meet',
  },
  slant: {
    ask: 'Far out, this curve settles onto the line y = x + 2.5. Does its height have a limit as x goes out?',
    options: ['Yes', 'No'],
    answer: 'No',
  },
};

const num = (value: number) => String(Number(formatNum(value, 3))).replace('-', '−');
// u can be as small as 0.001, so it keeps 3 digits instead of 3 decimals.
const tall = (value: number) => String(Number(value.toPrecision(4))).replace('-', '−');
const short = (value: number) => String(Number(value.toPrecision(3))).replace('-', '−');
const texNum = (value: number) => `${value < 0 ? '-' : '+'} ${Math.abs(Number(value.toPrecision(2)))}`;
const opening = (curve: EndCurve): Traced => (curve.id === 'rational' ? [null, [curve.start, curve.start]] : ALL_TRACED);
const limitName = (id: CurveId, limit: number) => (id === 'arctan' ? (limit > 0 ? 'π/2' : '−π/2') : num(limit));

const label = {
  fontSize: 11,
  fontWeight: 700,
  fontFamily: 'var(--font-mono)',
  stroke: PAPER,
  strokeWidth: 4,
  paintOrder: 'stroke',
} as const;

export function LimitsInfinityAsymptotesViz() {
  const [curve, setCurve] = useState(CURVES[0]);
  const [x, setX] = useState(CURVES[0].start);
  const [view, setView] = useState(12);
  const [epsilon, setEpsilon] = useState(0);
  const [taken, setTaken] = useState(0);
  const [traced, setTraced] = useState(() => opening(CURVES[0]));
  const [guess, setGuess] = useState<string | null>(null);
  const [escaped, setEscaped] = useState(false);
  const [width, setWidth] = useState(690);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const drag = useRef<{ handle: 'x' | 'u'; grip: number } | null>(null);

  // Draw at the real size, so labels stay readable on a phone.
  useLayoutEffect(() => {
    const svg = svgRef.current!;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(260, entry.contentRect.width)));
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

  const question = QUESTIONS[curve.id];
  const slanted = curve.id === 'slant';
  // On the rational curve, moving x draws the right graph. An end is known once x has passed from 10 to far out.
  const rational = curve.id === 'rational';
  const reached = traced.map((range) => range !== null && range[0] <= 10 && range[1] === X_MAX);
  const asking = guess === null && !(rational && reached.some(Boolean));
  const known = (s: number) => (rational ? reached[s < 0 ? 0 : 1] : !asking);
  const f = (at: number) => curve.f(at, taken);
  const u = 1 / x;
  const limit = curve.limit(x, taken);
  const [low, high] = shadow(curve, x, taken);
  const band = limit !== null && known(x) ? epsilon : 0;
  const fits = band > 0 && staysWithin(curve, x, taken, band);

  const choose = (next: EndCurve) => {
    setCurve(next);
    setX(next.start);
    setView(12);
    setEpsilon(0);
    setTaken(0);
    setGuess(null);
    setEscaped(false);
    setTraced(opening(next));
  };
  const move = (next: number, handle: 'x' | 'u' = 'x') => {
    const to = tidyInput(next, curve.id);
    setX(to);
    setTraced((before) => trace(before, x, to, handle === 'u'));
  };

  // Layout: the graph against x, a gutter with the shared heights, the graph against u.
  const phone = width < 500;
  const gutter = phone ? 46 : 60;
  const leftW = (width - gutter) * 0.54;
  const rightX = leftW + gutter;
  const plotH = phone ? 300 : 430;
  const height = TOP + plotH + BOTTOM;
  const floor = TOP + plotH;
  const wide = (view / 12) * (1 - taken);
  const [y0, y1] = slanted ? [-12 * wide - 3.2 * taken, 17 * wide + 3.4 * taken] : curve.y;
  const left = createPlotTransform({ xMin: -view, xMax: view, yMin: y0, yMax: y1 }, leftW, plotH);
  const right = createPlotTransform({ xMin: -U_MAX, xMax: U_MAX, yMin: y0, yMax: y1 }, width - rightX, plotH);
  const sy = (value: number) => TOP + clamp(left.toScreenY(value), -4, plotH + 4);
  const ux = (value: number) => rightX + right.toScreenX(value);
  const seen = Math.abs(x) <= view;
  const handleX = left.toScreenX(clamp(x, -view, view));
  const pointY = f(x);
  const above = pointY >= y1;
  const pointShown = pointY > y0 && !above;
  // The slanted curve's question is settled once its height has left the plot far out, not next to x = 1.5.
  const nearPole = slanted && Math.abs(x - POLE) <= 0.5;
  if (slanted && !escaped && !taken && !pointShown && !nearPole) setEscaped(true);
  const rightOn = rational || !asking;
  const barShown = !rational || known(x);
  const yStep = chooseGridStep(y1 - y0);
  const xTicks = view === 12 ? [-10, -5, 0, 5, 10] : [-50, -25, 0, 25, 50];
  const side = Math.sign(x);
  const ends = [-1, 1].map((s) => ({ s, limit: curve.limit(s, taken) }));
  const joined = ends[0].limit === ends[1].limit;

  // One list of inputs, drawn at x on the left and at 1/x on the right.
  const pathX = (xs: number[], g = f) => buildPolylinePath(xs.map((at) => ({ x: at, y: g(at) })), left);
  const pathU = (xs: number[], g = f) => buildPolylinePath(xs.map((at) => ({ x: 1 / at, y: g(at) })), right);
  const halves = traced.map((range, i) => {
    if (!range) return [];
    const [near, far] = range;
    const inside = INPUTS.map(Math.abs).filter((at, j) => INPUTS[j] < 0 === (i === 0) && at > near && at < far);
    return [near, ...inside, far].map((at) => (i ? at : -at)).sort((a, b) => a - b);
  });
  const tail = [x, ...INPUTS.filter((at) => beyond(x, at))].sort((a, b) => a - b);
  const line = (at: number) => (1 - taken) * slantLine(at);
  const guides: Array<(at: number) => number> =
    curve.id === 'wave' ? [(at) => 1.2 + 2.5 / Math.abs(at), (at) => 1.2 - 2.5 / Math.abs(at)] : slanted ? [line] : [];
  const gap = (xs: number[], place: (at: number) => number, t: typeof left) =>
    xs.length < 2 ? '' : `M${[...xs.map((at) => [at, f(at)]), ...[...xs].reverse().map((at) => [at, line(at)])]
      .map(([at, v]) => `${t.toScreenX(place(at)).toFixed(1)} ${clamp(t.toScreenY(v), -1e4, 1e4).toFixed(1)}`)
      .join('L')}Z`;
  const gapParts = slanted
    ? [INPUTS.filter((at) => at < POLE), INPUTS.filter((at) => at > POLE)]
    : [];

  // Screen position of x, continued past the edges, and back again.
  const spot = seen ? handleX : handleX + side * DECADE * Math.log10(Math.abs(x) / view);
  const fromSpot = (px: number) => {
    const over = px > leftW ? px - leftW : px < 0 ? px : 0;
    return over ? Math.sign(over) * view * 10 ** (Math.abs(over) / DECADE) : left.toWorldX(px);
  };
  const localX = (event: React.PointerEvent) => event.clientX - svgRef.current!.getBoundingClientRect().left;

  const sliderProps = (handle: 'x' | 'u') => ({
    'data-drag': handle,
    role: 'slider',
    tabIndex: 0,
    'aria-label': handle === 'x' ? 'x on the left graph' : 'u = 1/x on the right graph',
    'aria-valuemin': handle === 'x' ? -X_MAX : -1,
    'aria-valuemax': handle === 'x' ? X_MAX : 1,
    'aria-valuenow': handle === 'x' ? x : Number(u.toPrecision(3)),
    style: { cursor: 'ew-resize' },
    onKeyDown: (event: React.KeyboardEvent) => {
      const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
      if (!by) return;
      event.preventDefault();
      const outward = (handle === 'x' ? by : -by) === side;
      const size = Math.abs(x) * (outward ? 1.1 : 1 / 1.1);
      // Going in past ±1 on the left graph, or out past u = 0 on the right, continues on the other side.
      const cross = handle === 'x' ? !outward && Math.abs(x) === 1 : outward && Math.abs(x) === X_MAX;
      move(cross ? -x : side * size, handle);
    },
  });

  const direction = x > 0 ? 'right' : 'left';
  const opposite = x > 0 ? 'left' : 'right';
  const status = (() => {
    // The verdict waits until the evidence is on screen. Before that, both choices get the same words.
    const chose = guess === null ? '' : `You chose “${guess}”. `;
    const verdict = guess === question.answer ? 'You were right. ' : chose;
    if (nearPole) {
      const [now, then] = x > POLE ? ['up', 'down'] : ['down', 'up'];
      return `Closer to x = 1.5, an ordinary number, the height goes ${now} without end. From the other side of 1.5 it goes ${then}. The line x = 1.5 is a vertical asymptote${taken === 1 ? ', and taking the slanted line away does not remove it' : ''}.`;
    }
    if (band) {
      const name = limitName(curve.id, limit!);
      if (fits && rational && band === 0.1 && x > 0 && x < 30)
        return 'About 28.6 is the first x that works for 0.1. For 0.25 it is about 10.4. Near u = 0 the gap is about 3u, so a band 2.5 times narrower needs an x a little more than 2.5 times farther out.';
      if (fits) return `From x = ${num(x)} outward to the ${direction}, every height is closer than ${band} to ${name}. Can you find an x nearer to 0 that also works?`;
      if (high <= limit! + band + 1e-9 && low >= limit! - band - 1e-9)
        return `Not yet. The bar touches the edge of the band, so one height is exactly ${band} away from ${name}, and not closer. Move x out until the bar no longer touches.`;
      return `Not far enough. ${Math.abs(pointY - limit!) < band ? 'The point is inside the band, but some heights farther out are not' : 'The striped part of the bar is outside the band'}. Move x until every height beyond it is closer than ${band} to ${name}.`;
    }
    if (curve.id === 'wave')
      return `${verdict}Crossing is allowed. The bar between the graphs has 1.2 inside it, and it closes on 1.2 as you drag x out. Closing is all that an asymptote asks for.`;
    if (curve.id === 'arctan')
      return `${verdict}The right side comes to π/2 and the left side to −π/2, so there are two rings. Drag u across 0: x goes from one end of its axis to the other, and the height jumps.`;
    if (slanted) {
      if (taken === 1)
        return 'Only the gap is left, 1.75/(x − 1.5), and it closes on 0 as x goes out. So the line is a slant asymptote. Now drag x toward 1.5 from each side.';
      if (taken > 0) return 'Keep going until the whole line is gone. Only the shaded gap will be left.';
      if (!pointShown)
        return `${verdict}At x = ${num(x)} the height is ${tall(pointY)}, off the ${above ? 'top' : 'bottom'} and still ${above ? 'rising' : 'falling'}. The bar has no ${above ? 'upper' : 'lower'} end, so there is no limit. Now take the line away with the control below.`;
      if (escaped) return `${verdict}Far out the bar did not close, so the height has no limit. Now take the line away with the control below.`;
      return `${chose}Drag x far out, past the ${direction} edge, and watch the bar between the graphs to test it.`;
    }
    if (reached.every(Boolean))
      return `${verdict}Both ends come to 2, one from above and one from below, so the pieces of the right graph meet at the ring. The line y = 2 is a horizontal asymptote. Now choose a band ε below.`;
    if (known(x))
      return `On the ${direction}, the height closes on 2. The ring is open because no x gives u = 0. Now try the other end: take x far out to the ${opposite}.`;
    if (traced[x < 0 ? 0 : 1]?.[1] === X_MAX)
      return `You passed u = 0, so x went from the far ${opposite} to the far ${direction}. Move x in to ${side * 10} to draw this side.`.replace('-', '−');
    return seen
      ? `${chose}Drag x out past the ${direction} edge of the left graph, or use the slider, to test it. The right graph draws each point again, at the same height but at u = 1/x.`
      : `x = ${num(x)} is off the left graph, but its point is still on the right, at u = ${short(u)}. What height is it heading for? Keep going.`;
  })();

  const pill = (text: string, on: boolean, onClick: () => void) => (
    <button key={text} type="button" className={`btn btn-sm ${on ? 'is-selected' : ''}`} aria-pressed={on} onClick={onClick}>
      {text}
    </button>
  );

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose a curve">
            {CURVES.map((item) => pill(item.label, curve === item, () => choose(item)))}
          </div>
        </div>

        <div className="insight-callout" aria-live="polite" style={{ marginBottom: '0.75rem', minHeight: phone ? '9.6rem' : '6.9rem' }}>
          {asking ? (
            <>
              {question.ask}
              <div className="preset-pills" role="group" aria-label="Your prediction" style={{ marginTop: '0.55rem' }}>
                {question.options.map((option) => pill(option, false, () => setGuess(option)))}
              </div>
            </>
          ) : (
            status
          )}
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${width} ${height}`}
            style={{ aspectRatio: `${width} / ${height}`, touchAction: 'pan-y' }}
            role="group"
            aria-label={`Two graphs with the same heights, one against x and one against u = 1/x. x is ${num(x)}, u is ${short(u)}.`}
            onPointerDown={(event) => {
              const handle = (event.target as Element).closest('[data-drag]')?.getAttribute('data-drag') as 'x' | 'u' | null;
              if (!handle) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = { handle, grip: (handle === 'x' ? spot : ux(u)) - localX(event) };
            }}
            onPointerMove={(event) => {
              if (!drag.current) return;
              const px = localX(event) + drag.current.grip;
              if (drag.current.handle === 'x') return move(fromSpot(px));
              const next = right.toWorldX(px - rightX);
              move(1 / (Math.abs(next) < 1 / X_MAX ? (next < 0 ? -1 : 1) / X_MAX : next), 'u');
            }}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
          >
            <defs>
              <clipPath id="li-left"><rect width={leftW} height={plotH} /></clipPath>
              <clipPath id="li-right"><rect width={width - rightX} height={plotH} /></clipPath>
              <pattern id="li-out" width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width={2} height={5} fill={OUTPUT} />
              </pattern>
            </defs>

            <text x={6} y={16} {...label} fill="var(--math-axis-label)">against x</text>
            <text x={rightX + 2} y={16} {...label} fill="var(--math-axis-label)">
              {phone ? 'against u = 1/x' : 'the same heights against u = 1/x'}
            </text>

            {/* Grid. The heights are printed once, between the graphs. */}
            {buildTicks(y0, y1, yStep).map((tick) => (
              <g key={tick} stroke={Math.abs(tick) < 1e-9 ? 'var(--math-axis)' : 'var(--math-grid-major)'}>
                <line x1={0} x2={leftW} y1={sy(tick)} y2={sy(tick)} />
                <line x1={rightX} x2={width} y1={sy(tick)} y2={sy(tick)} />
                {sy(tick) > TOP + 6 && sy(tick) < floor - 4 && (
                  <text x={leftW + (phone ? 24 : 32)} y={sy(tick) + 4} textAnchor="end" {...label} fontWeight={500} fill="var(--math-axis-label)">
                    {formatTick(tick, yStep).replace('-', '−')}
                  </text>
                )}
              </g>
            ))}
            {xTicks.map((tick) => (
              <g key={tick}>
                <line x1={left.toScreenX(tick)} x2={left.toScreenX(tick)} y1={TOP} y2={floor} stroke={tick ? 'var(--math-grid-major)' : 'var(--math-axis)'} />
              </g>
            ))}
            {[-1, -0.5, 0, 0.5, 1].map((tick) => (
              <g key={tick}>
                <line x1={ux(tick)} x2={ux(tick)} y1={TOP} y2={floor} stroke={tick ? 'var(--math-grid-major)' : 'var(--math-axis)'} />
              </g>
            ))}
            {/* Where some values of x are on the right graph */}
            {(phone ? [-2, 2] : [-2, -4, 4, 2]).map((at) => (
              <g key={at}>
                <line x1={ux(1 / at)} x2={ux(1 / at)} y1={TOP - 5} y2={TOP + 4} stroke={INPUT} strokeWidth={2} />
                <text x={ux(1 / at)} y={TOP - 9} textAnchor="middle" {...label} fill={INPUT}>{num(at)}</text>
              </g>
            ))}
            <text x={rightX + 2} y={TOP - 9} {...label} fill={INPUT}>x:</text>
            <text x={ux(0)} y={TOP - 8} textAnchor="middle" {...label} fontSize={14} fill={INPUT}>±∞</text>

            {/* The inputs that the right graph leaves out */}
            <rect x={left.toScreenX(-1)} y={TOP} width={left.toScreenX(1) - left.toScreenX(-1)} height={plotH} fill="var(--math-axis)" opacity={0.18} />

            {/* The band that someone names */}
            {band > 0 && (
              <g fill={OUTPUT} stroke={OUTPUT}>
                <rect x={0} y={sy(limit! + band)} width={width} height={sy(limit! - band) - sy(limit! + band)} opacity={0.18} />
                <line x1={0} x2={width} y1={sy(limit! + band)} y2={sy(limit! + band)} />
                <line x1={0} x2={width} y1={sy(limit! - band)} y2={sy(limit! - band)} />
              </g>
            )}

            {/* All inputs beyond x: a long piece on the left, a short window next to 0 on the right */}
            {seen && <rect x={x > 0 ? handleX : 0} y={TOP} width={x > 0 ? leftW - handleX : handleX} height={plotH} fill={INPUT} opacity={0.14} />}
            <rect x={Math.min(ux(0), ux(u))} y={TOP} width={Math.abs(ux(u) - ux(0))} height={plotH} fill={INPUT} opacity={0.14} />

            {[
              { t: left, x: 0, clip: 'li-left', path: pathX, all: [INPUTS], place: (at: number) => at, show: true },
              { t: right, x: rightX, clip: 'li-right', path: pathU, all: halves, place: (at: number) => 1 / at, show: rightOn },
            ].map((g) => g.show && (
              <g key={g.clip} transform={`translate(${g.x} ${TOP})`} clipPath={`url(#${g.clip})`} fill="none">
                {gapParts.flatMap((part) => (g.t === left ? [part] : [part.filter((at) => at <= -1), part.filter((at) => at >= 1)])).map((part, i) => (
                  <path key={i} d={gap(part, g.place, g.t)} fill={OUTPUT} opacity={0.2} />
                ))}
                {slanted && (
                  <line x1={g.t.toScreenX(g.place(POLE))} x2={g.t.toScreenX(g.place(POLE))} y1={0} y2={plotH} stroke={INPUT} strokeWidth={1.8} strokeDasharray="6 5" />
                )}
                {guides.map((guide, i) => g.all.map((xs, j) => (
                  <path key={`${i}${j}`} d={g.path(xs, guide)} stroke={slanted ? LINE : OUTPUT} strokeWidth={slanted ? 2.2 : 1.2} strokeDasharray="6 5" />
                )))}
                {!slanted && ends.map((end) => rational && !known(end.s) ? null : (
                  <line key={end.s} x1={joined ? g.t.toScreenX(0) : 0} x2={joined && end.s < 0 ? 0 : g.t.width} y1={g.t.toScreenY(end.limit!)} y2={g.t.toScreenY(end.limit!)} stroke={OUTPUT} strokeWidth={1.6} strokeDasharray="8 5" />
                ))}
                {g.all.map((xs, i) => <path key={i} d={g.path(xs)} stroke={CURVE} strokeWidth="var(--math-curve-width)" />)}
                <path d={g.path(g.t === left ? tail : tail.filter((at) => Math.abs(at) <= (traced[x < 0 ? 0 : 1]?.[1] ?? 0)))} stroke={CURVE} strokeWidth={5.5} strokeLinecap="round" />
              </g>
            ))}
            {asking && !rational && (
              <text x={(rightX + width) / 2} y={TOP + plotH * 0.3} textAnchor="middle" fontSize={64} fontWeight={700} fill="var(--math-axis-label)" opacity={0.5}>?</text>
            )}
            {slanted && view === 12 && taken === 0 && (
              <text x={Math.max(84, left.toScreenX(-4.5))} y={sy(slantLine(-4.5)) - (phone ? 62 : 12)} textAnchor="end" {...label} fill={LINE}>y = x + 2.5</text>
            )}

            {/* The shadow: every height from x outward. Both graphs cast the same one. */}
            {barShown && [low, high].map((h, i) => h >= y0 && h <= y1 && (
              <line key={i} x1={seen ? handleX : x > 0 ? leftW : 0} x2={asking ? rightX : ux(x > 0 ? 0 : u)} y1={sy(h)} y2={sy(h)} stroke={OUTPUT} strokeDasharray="1 4" strokeWidth={1.6} />
            ))}
            {barShown && <g transform={`translate(${rightX - (phone ? 17 : 21)} 0)`}>
              {low < y1 && high > y0 && <rect
                y={Math.max(TOP, sy(high))}
                width={12}
                height={Math.max(2.5, Math.min(floor, sy(low)) - Math.max(TOP, sy(high)))}
                fill={band ? 'url(#li-out)' : OUTPUT}
                stroke={OUTPUT}
              />}
              {band > 0 && (() => {
                const from = Math.max(sy(high), sy(limit! + band));
                return <rect y={from} width={12} height={Math.max(2.5, Math.min(sy(low), sy(limit! - band)) - from)} fill={OUTPUT} />;
              })()}
              {/* A long arrow, so heights that leave the plot cannot look like a bar that closed */}
              {high > y1 && <path d={`M0 ${TOP}v-20h-5l11 -16 11 16h-5v20z`} fill={OUTPUT} />}
              {low < y0 && <path d={`M0 ${floor}v20h-5l11 16 11 -16h-5v-20z`} fill={OUTPUT} />}
            </g>}

            {/* One point on both graphs, at one height */}
            {pointShown && (
              <g>
                <line x1={handleX} x2={rightOn ? ux(u) : rightX} y1={sy(pointY)} y2={sy(pointY)} stroke={MOVED} strokeWidth={2} />
                {seen && (
                  <g data-drag="x" style={{ cursor: 'ew-resize' }}>
                    <circle cx={handleX} cy={sy(pointY)} r={18} fill="transparent" />
                    <circle cx={handleX} cy={sy(pointY)} r={6.5} fill={CURVE} stroke="var(--math-handle-ring)" strokeWidth={2} />
                  </g>
                )}
                {rightOn && (
                  <g data-drag="u" style={{ cursor: 'ew-resize' }}>
                    <circle cx={ux(u)} cy={sy(pointY)} r={18} fill="transparent" />
                    <circle cx={ux(u)} cy={sy(pointY)} r={6.5} fill={CURVE} stroke="var(--math-handle-ring)" strokeWidth={2} />
                  </g>
                )}
              </g>
            )}

            {/* The point is above or below the plot: hold it at the edge and print its height */}
            {!pointShown && (
              <g>
                {[seen && { handle: 'x', at: handleX }, rightOn && { handle: 'u', at: ux(u) }].map((p) => p && (
                  <g key={p.handle} data-drag={p.handle} transform={`translate(${p.at} ${above ? TOP : floor - 20}) scale(1 ${above ? 1 : -1})`} style={{ cursor: 'ew-resize' }}>
                    <circle cy={10} r={18} fill="transparent" />
                    <path d="M0 1l9 16h-18z" fill={CURVE} stroke="var(--math-handle-ring)" strokeWidth={2} />
                  </g>
                ))}
                {rightOn && (
                  <text x={x > 0 ? ux(u) - 13 : Math.min(ux(u) + 13, width - 74)} y={above ? TOP + 16 : x > 0 ? floor - 26 : floor - 46} textAnchor={x > 0 ? 'end' : 'start'} {...label} fontSize={phone ? 11 : 13} fill={OUTPUT}>
                    y = {tall(pointY)}
                  </text>
                )}
              </g>
            )}

            {/* The height that both sides of u = 0 come to and never reach */}
            {ends.map((end) => end.limit !== null && known(end.s) && !(joined && end.s < 0 && known(1)) && (
              <g key={end.s}>
                <circle cx={ux(0)} cy={sy(end.limit)} r={5} fill={PAPER} stroke={CURVE} strokeWidth={2.4} pointerEvents="none" />
                <text x={end.s > 0 ? width - 5 : rightX + 5} y={sy(end.limit) - 7} textAnchor={end.s > 0 ? 'end' : 'start'} {...label} fontSize={13} fill={OUTPUT}>
                  {limitName(curve.id, end.limit)}
                </text>
              </g>
            ))}

            {/* The input, on both axes */}
            {seen && <line x1={handleX} x2={x > 0 ? leftW : 0} y1={floor} y2={floor} stroke={INPUT} strokeWidth={5} />}
            <line x1={ux(0)} x2={ux(u)} y1={floor} y2={floor} stroke={INPUT} strokeWidth={5} />
            <circle cx={ux(0)} cy={floor} r={4.5} fill={PAPER} stroke={INPUT} strokeWidth={2} />
            {([['x', handleX, `x = ${num(x)}`, 0, leftW], ['u', ux(u), `u = ${short(u)}`, rightX, width]] as const).map(([handle, at, text, from, to]) => {
              const off = handle === 'x' && !seen;
              return (
                <g key={handle}>
                  {!off && <line x1={at} x2={at} y1={TOP} y2={floor} stroke={MOVED} strokeWidth={1.4} strokeDasharray="4 4" />}
                  <g {...sliderProps(handle)}>
                    <rect x={clamp(at - 22, 0, width - 44)} y={floor - 6} width={44} height={BOTTOM + 6} fill="transparent" />
                    <path
                      d={off ? 'M9 0L-7 -9V9Z' : 'M0 -8L9 8H-9Z'}
                      transform={`translate(${off ? at - side * 10 : at} ${floor + 12}) ${off && side < 0 ? 'scale(-1 1)' : ''}`}
                      fill={MOVED}
                      stroke="var(--math-handle-ring)"
                      strokeWidth={1.5}
                    />
                    <text x={clamp(at, from + 36, to - 36)} y={floor + 36} textAnchor="middle" {...label} fontSize={phone ? 11 : 12} fill={MOVED}>{text}</text>
                  </g>
                </g>
              );
            })}

            {/* Drawn last, so that the guide lines do not cut through the labels */}
            <g pointerEvents="none" textAnchor="middle" {...label} fontWeight={500} fill="var(--math-axis-label)">
              {xTicks.map((tick) => <text key={tick} x={left.toScreenX(tick)} y={floor - 11}>{num(tick)}</text>)}
              {[-1, -0.5, 0, 0.5, 1].map((tick) => <text key={tick} x={ux(tick)} y={floor - 11}>{num(tick)}</text>)}
            </g>
            {slanted && <text x={left.toScreenX(POLE) + 6} y={floor - 26} {...label} fill={INPUT} pointerEvents="none">x = 1.5</text>}
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: CURVE }} />
            <MathTex tex={taken === 0 ? curve.tex : taken === 1 ? String.raw`f(x) - (x + 2.5)` : `f(x) - ${taken}\\,(x + 2.5)`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: INPUT, opacity: 0.35, height: 10 }} />
            all inputs beyond x
          </span>
          {barShown && (
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: OUTPUT, height: 10 }} />
              every height they give
            </span>
          )}
          {slanted && (
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: OUTPUT, opacity: 0.3, height: 10 }} />
              gap between curve and line
            </span>
          )}
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-axis)', opacity: 0.3, height: 10 }} />
            −1 &lt; x &lt; 1, not on the right graph
          </span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', columnGap: '2rem' }}>
          <label className="control-field">
            <span className="control-label-row">
              <span>x, from −1000 to 1000</span>
              <span className="mono-val">{num(x)}</span>
            </span>
            <input
              className="range-slider"
              type="range"
              aria-label="x, from −1000 to 1000"
              aria-valuetext={num(x)}
              min={-3}
              max={3}
              step={0.005}
              value={side * Math.log10(Math.abs(x))}
              onChange={(event) => {
                const place = Number(event.target.value);
                move((place < 0 ? -1 : 1) * 10 ** Math.abs(place));
              }}
            />
          </label>
          {escaped && !asking && (
            <label className="control-field">
              <span className="control-label-row">
                <span>Take away the line</span>
                <span className="mono-val">{taken === 0 ? 'not yet' : taken === 1 ? 'done' : 'partly'}</span>
              </span>
              <input className="range-slider" type="range" min={0} max={1} step={0.01} value={taken} onChange={(event) => setTaken(Number(event.target.value))} />
            </label>
          )}
          {limit !== null && known(x) && (
            <div className="preset-pills" role="group" aria-label="Band half-height ε" style={{ alignItems: 'center' }}>
              <span className="mono-val">band ε</span>
              {[0, 0.5, 0.25, 0.1].map((value) => pill(value ? String(value) : 'none', epsilon === value, () => setEpsilon(value)))}
            </div>
          )}
          {traced.some((range) => range?.[0] !== 1 || range[1] !== X_MAX) && (
            <button type="button" className="btn btn-sm" style={{ placeSelf: 'center start' }} onClick={() => setTraced(ALL_TRACED)}>
              Show the whole right graph
            </button>
          )}
          <div className="preset-pills" role="group" aria-label="Width of the left graph" style={{ alignItems: 'center' }}>
            <span className="mono-val">left view</span>
            {[12, 60].map((value) => pill(`±${value}`, view === value, () => setView(value)))}
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <h2 className="panel-heading">{barShown ? 'Far out in x is close to 0 in u' : 'One height, two places'}</h2>
        <p style={{ margin: 0 }}>
          The right graph moves each point to u = 1/x and keeps its height.{' '}
          {barShown
            ? 'The solid bar between the graphs is the shadow from §2.2: every height the curve takes from x outward. A limit at infinity is the limit you know, taken at u = 0.'
            : 'When x is 2, u is 1/2. When x is 10, u is 1/10. The curve on the right appears where x has been.'}
        </p>
        {rational && reached.every(Boolean) && (
          <>
            <p style={{ margin: 0 }}>Divide the top and bottom by x² and write u for 1/x. Every term that fades has a u in it:</p>
            <MathTex tex={String.raw`\frac{2x^2+3x-2}{x^2+1} = \frac{2 + 3u - 2u^2}{1 + u^2}`} />
            <MathTex tex={String.raw`x = ${x}:\quad \frac{2 ${texNum(3 * u)} ${texNum(-2 * u * u)}}{1 ${texNum(u * u)}} \approx ${formatNum(f(x), 3)}`} />
            <p style={{ margin: 0 }}>
              At u = 0 only 2/1 is left. Near 0 the term 3u is the largest of the others. It is {x > 0 ? 'positive' : 'negative'} on this side, so the curve
              comes to 2 from {x > 0 ? 'above' : 'below'}.
            </p>
            <div className="insight-callout">
              Now someone names a band around 2, as in §2.5. Choose ε = 0.25 and find where every height beyond x fits. Before you choose 0.1, guess how much
              farther you must go.
            </div>
          </>
        )}
        {curve.id === 'wave' && !asking && (
          <>
            <MathTex tex={String.raw`1.2 + \frac{2.5\sin x}{x} = 1.2 + 2.5\,u\sin\!\left(\tfrac{1}{u}\right)`} />
            <p style={{ margin: 0 }}>
              On the right this is the funnel of §2.3. The wave never stops, but its room, between the slanted dashed lines, shrinks to nothing at u = 0. The rational curve crosses its asymptote
              too, once, at x = 4/3.
            </p>
          </>
        )}
        {curve.id === 'arctan' && !asking && (
          <>
            <MathTex tex={String.raw`\lim_{x\to\infty}\arctan x = \tfrac{\pi}{2} \qquad \lim_{x\to-\infty}\arctan x = -\tfrac{\pi}{2}`} />
            <p style={{ margin: 0 }}>
              This is the jump of §2.2: two one-sided limits that differ. On the rational curve the two pieces meet, so both ends have the same limit. The
              heights ±π/2 come from tan x. Its vertical asymptotes are at ±π/2, and the inverse turns them level.
            </p>
          </>
        )}
        {escaped && !asking && (
          <>
            <MathTex tex={String.raw`\frac{x^2+x-2}{x-1.5} = x + 2.5 + \frac{1.75}{x-1.5}`} />
            <p style={{ margin: 0 }}>Long division splits the height into the line and the gap. The line grows without end, so f has no limit at infinity. The gap has one.</p>
            <p style={{ margin: 0 }}>
              Near x = 1.5 the roles change. The input is an ordinary number, and it is the height that has no end. That is a vertical asymptote, and taking the
              line away does not remove it. On the right graph it is at u = 2/3.
            </p>
          </>
        )}
      </aside>
    </div>
  );
}

export default LimitsInfinityAsymptotesViz;
