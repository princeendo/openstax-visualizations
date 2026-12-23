import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp } from '../shared/plot';
import { END, PERIOD, TOP, dodge, floorRange, footAt, gapAt, lastStart, rate, settleStart, slopeAt, stairTimes, valueAt, type Model } from './math';

const CURVE = 'var(--math-curve)';
const FLOOR = 'var(--math-axis)';
const GAP = 'var(--math-area)';
const TIME = 'var(--math-secant)';
const TANGENT = 'var(--math-tangent)';
const MOVING = 'var(--math-parameter)';
const LABEL = 'var(--math-axis-label)';
const RING = { stroke: 'var(--math-handle-ring)', strokeWidth: 2 };
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 5, strokeLinejoin: 'round' } as const;

interface View extends Model {
  /** The time where the staircase starts. */
  p: number;
  tangent: boolean;
  /** The student's mark for the height at time t. */
  guess: { t: number; y: number } | null;
  /** False while the student is predicting. */
  shown: boolean;
  /** The doubling time before the rate was changed. */
  before: number | null;
  /** The student's mark for the time when the gap at p is half as large. */
  when: number | null;
  /** An earlier start that stays as a faint copy. */
  ghost: number | null;
  /** The values are temperatures. */
  heat: boolean;
  /** The floor is the last thing that was moved. */
  floorMoved: boolean;
}

const COFFEE: View = { floor: 22, gap: 70, period: 10, growth: false, p: 0, tangent: false, guess: null, shown: true, before: null, when: null, ghost: null, heat: true, floorMoved: false };
const DECAY: View = { ...COFFEE, floor: 0, heat: false };
const CELLS: View = { ...DECAY, gap: 5, growth: true };

const PROMPTS: Array<{ title: string; description: string; view: View }> = [
  {
    title: 'How hot is the coffee after 10 minutes?',
    description: 'Coffee at 92° is in a room at 22°. Its gap to the room has a half-life of 10 minutes. Drag the ? to your guess.',
    view: { ...COFFEE, shown: false, guess: { t: 10, y: 75 } },
  },
  {
    title: 'Lower the room to 0°',
    description: 'Which lengths will change: the green gaps, the steps in time, or neither? Drag the gray line down.',
    view: COFFEE,
  },
  {
    title: 'Start when the coffee cools slowly',
    description: 'The first halving took 10 minutes. At 25 minutes the coffee cools much more slowly. When will the gap be half as large again? Drag the ? along the time axis.',
    view: { ...COFFEE, p: 25, shown: false, when: 45, ghost: 0 },
  },
  {
    title: 'Follow the tangent to the floor',
    description: 'The tangent is the path if the cooling never slowed down. If you start at 20 minutes, will it land after less time, more time or the same time? Drag the purple point to 20.',
    view: { ...COFFEE, tangent: true, ghost: 0 },
  },
  {
    title: 'Double the growth rate',
    description: '5 thousand cells double every 20 minutes. After 40 minutes there are 4 times as many. Suppose k is twice as large. How many are there after 40 minutes?',
    view: { ...CELLS, before: 20, shown: false, guess: { t: 40, y: 50 } },
  },
  {
    title: 'A curve that rises',
    description: 'Soup at 4° stands in a water bath at 74°. The half-life of the gap is 10 minutes. How warm is the soup after 10 minutes? Is this growth?',
    view: { ...COFFEE, floor: 74, gap: -70, shown: false, guess: { t: 10, y: 20 } },
  },
];

const num = (value: number, digits = 1) => `${Number(value.toFixed(digits))}`.replace('-', '−');

function heading({ shown, heat, floorMoved, growth, tangent, gap, p, ghost, when }: View): string {
  if (!shown) return 'Make a prediction';
  if (gap === 0) return 'No gap, no change';
  if (tangent) return p === ghost ? `Where does the tangent ${growth ? 'start' : 'land'}?` : `The slope is ${growth ? 'k times the amount' : '−k times the gap'}`;
  if (growth) return 'Equal steps in time, equal factors';
  if (when !== null) return 'The same step from any start';
  if (floorMoved) return 'Only the readings changed';
  if (!heat) return 'Equal times halve what is left';
  return gap < 0 ? 'The gap shrinks, so the curve rises' : 'The gap halves, not the temperature';
}

/** Report the student's own number, and name the usual mistake only when the number is near it. */
function verdict(guess: number, truth: number, mistake: number, why: string, unit: string, near: number): string {
  const said = `Your guess was ${num(guess)}${unit}`;
  if (guess === truth) return `${said}, and that is right. `;
  if (Math.abs(guess - truth) <= near) return `${said}, close to ${num(truth)}${unit}. `;
  if (guess === mistake) return `${said}, which is ${why} `;
  return Math.abs(guess - mistake) <= near ? `${said}, close to ${num(mistake)}${unit}, which is ${why} ` : `${said}. `;
}

function explain(view: View): string {
  const { floor, gap, period, growth, p, tangent, guess, shown, before, when, ghost, heat, floorMoved } = view;
  const unit = heat ? '°' : '';
  const read = (value: number) => num(value) + unit;
  const [now, next] = [p, p + period].map((t) => gapAt(view, t));

  if (!shown) {
    if (when !== null) return `The first gap went from 70° to 35° in 10 minutes. At ${num(p)} minutes the gap is ${read(now)} and the curve is much flatter. The small dashed bar is half of this gap. Drag the ? to the time when the gap will be that small, and then show the curve.`;
    if (before) return 'The graph shows the slower growth: 5, then 10, then 20. Drag the ? to the amount at 40 minutes when k is twice as large. Then show the curve.';
    return gap < 0 ? 'The soup is 70° below the bath, so the gap hangs down from the bath temperature. Drag the ? along the 10 minute line, and then show the curve.' : 'The gray part is the room, 22°. The green part is the gap, 70°. Together they are the reading, 92°. Drag the ? along the 10 minute line, and then show the curve.';
  }
  if (gap === 0) return `There is no gap, so the slope is 0 and nothing changes. The value stays at ${read(floor)}.`;

  if (tangent && ghost !== null) {
    const wide = num(1 / rate(period));
    const name = growth ? 'amount' : 'gap';
    const steep = (t: number) => `At ${num(t)} min the ${name} is ${read(gapAt(view, t))} and the slope is ${num(slopeAt(view, t), 2)}${unit} per minute`;
    if (p === ghost) {
      return growth
        ? `${steep(p)}. The tangent leaves the floor ${wide} minutes before this point. How long before an earlier point does its tangent leave the floor? Drag the purple point left, to about ${num(Math.floor(p / 2))} min.`
        : `${steep(p)}. From here the tangent reaches the floor after ${wide} minutes. How long will it take from a later start? Drag the purple point.`;
    }
    return `${steep(ghost)}. ${steep(p)}. ${growth ? 'An amount' : 'A gap'} ${num(now / gapAt(view, ghost), 2)} times as large has a slope ${num(now / gapAt(view, ghost), 2)} times as steep, so the two triangles have the same base, 1/k = ${wide} minutes. ${growth ? 'The same base from every point means the same doubling time' : 'The curve bends away from the tangent and is halfway after 0.693 of this time'}: ${num(period)} minutes.`;
  }

  if (when !== null) {
    const late = when - p - period;
    const said = `Your guess was ${num(when)} minutes${late ? `, ${num(Math.abs(late))} too ${late > 0 ? 'late' : 'early'}` : ', and that is right'}. `;
    return `${said}The gap ${read(now)} becomes ${read(next)} at ${num(p + period)} minutes, after a step of ${num(period)} minutes, as long as the first one. The coffee cools more slowly, but it also has less to lose. Drag the purple point to any other start.`;
  }
  if (guess && before) {
    return `${verdict(guess.y, 80, 40, 'twice the old answer.', '', 2)}There are 80 thousand cells, 16 times the start. In the same 40 minutes there is now room for four doublings and not two: 2 × 2 × 2 × 2. Doubling k squeezes the time axis to half.`;
  }
  if (guess) {
    return gap > 0
      ? `${verdict(guess.y, 57, 46, 'half the first reading. But the room does not cool.', unit, 2)}Only the gap halves: 70° becomes 35°. The room is still 22°, so the coffee is at 22 + 35 = 57°. After 20 minutes it is at 22 + 17.5 = 39.5°.`
      : `${verdict(guess.y, 39, 8, 'twice the first reading. But the soup does not double.', unit, 2)}Its distance to the bath halves, from 70° to 35°, so the soup is at 74 − 35 = 39°. The curve rises, but it is not growth: the steps get smaller. It is the coffee curve turned over.`;
  }
  if (growth) return `Start at any time. After ${num(period)} minutes the amount is 2 times as large: ${num(now)} becomes ${num(next)}. Each step adds as much as there was before it. Drag the orange handle to change the doubling time.`;
  if (floorMoved) {
    const link = floor === 0 ? ' With the floor at 0, the reading is the gap itself, so the reading halves too. Radioactive decay works like this.' : '';
    return `The green gaps are still ${read(Math.abs(now))} and ${read(Math.abs(next))}, and the step is still ${num(period)} minutes. The floor carries them, so only the readings changed: now ${read(floor + now)} and ${read(floor + next)}.${link}`;
  }
  if (!heat) return `The floor is 0, so the gap is the whole amount: ${num(now)} becomes ${num(next)} after ${num(period)} minutes. Radioactive decay works like this. Drag the gray line up and the same curve becomes cooling.`;
  const total = `${read(floor)} ${gap > 0 ? '+' : '−'} ${read(Math.abs(next))} = ${read(floor + next)}`;
  const where = p > 0 ? `From ${num(p)} minutes, the gap ${read(Math.abs(now))} becomes ${read(Math.abs(next))}` : `The gap ${read(Math.abs(now))} becomes ${read(Math.abs(next))}`;
  return `${where} in ${num(period)} minutes, and the temperature is ${total}. ${p > 0 ? 'A smaller gap has less to lose, but it still halves in the same time. The curve has no memory of when it began.' : 'Which of these lengths will change if the surroundings get colder or warmer? Drag the gray line.'}`;
}

export function ExponentialGrowthDecayViz() {
  const [view, setView] = useState<View>(PROMPTS[0].view);
  const [active, setActive] = useState<number | null>(0);
  const [width, setWidth] = useState(680);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef<string | null>(null);
  const uid = useId();

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    const svg = svgRef.current!;
    observer.observe(svg);
    // A touch on a handle drags it. A touch on the background can still scroll the page.
    const hold = (event: TouchEvent) => {
      if ((event.target as Element).closest('g[data-drag]')) event.preventDefault();
    };
    svg.addEventListener('touchstart', hold, { passive: false });
    return () => {
      observer.disconnect();
      svg.removeEventListener('touchstart', hold);
    };
  }, []);

  const { floor, gap, growth, p, tangent, guess, shown, before, when, ghost, heat } = view;
  // While the student predicts a faster growth, the picture is still the slower one.
  const drawn: View = !shown && before ? { ...view, period: before } : view;
  const { period } = drawn;
  // The slower growth is there to compare the steps. The tangent compares two starts on one curve.
  const old = shown && !tangent ? before : null;
  const unit = heat ? '°' : '';
  const read = (value: number) => num(value) + unit;

  const phone = width < 480;
  const font = phone ? 11 : 13;
  const barWidth = phone ? 14 : 22;
  const left = phone ? 26 : 32;
  const x0 = left + barWidth / 2 + 4;
  // The floor's handle stands to the right of the last bar.
  const edge = width - 14;
  const right = edge - (phone ? 18 : 24);
  const top = 34;
  const bottom = top + (phone ? 270 : 370);
  const ruler = bottom + 24;
  // The row of the faint copy, under the others.
  const faintRow = ruler + (tangent ? 52 : 24);
  const total = (ghost !== null || old ? faintRow : faintRow - 22) + 28;
  const sx = (t: number) => x0 + (t / END) * (right - x0);
  const sy = (y: number) => bottom - (y / TOP) * (bottom - top);

  const load = (next: View, prompt: number | null = null) => {
    setView(next);
    setActive(prompt);
  };
  // Guesses and results belong to the numbers they were made for.
  const change = (next: Partial<View>) =>
    setView((prev) => {
      const merged = { ...prev, guess: null, when: null, floorMoved: false, ...next };
      return { ...merged, p: settleStart(merged, merged.p), ghost: merged.ghost === null ? null : settleStart(merged, merged.ghost) };
    });
  const setFloor = (value: number) => {
    const next = clamp(Math.round(value), ...floorRange(gap));
    change({ floor: next, floorMoved: true, heat: heat || next > 0 });
  };
  const setStart = (value: number) => change({ gap: value - floor });
  const setPeriod = (value: number) => change({ period: clamp(Math.round(value * 2) / 2, ...PERIOD) });
  const setGuess = (y: number) => guess && change({ guess: { ...guess, y: clamp(Math.round(y), 0, TOP) } });
  const setWhen = (t: number) => change({ when: clamp(Math.round(t * 2) / 2, p + 1, END) });

  const drag = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const t = ((event.clientX - rect.left - x0) / (right - x0)) * END;
    const y = ((bottom - (event.clientY - rect.top)) / (bottom - top)) * TOP;
    if (dragging.current === 'p') change({ p: t });
    else if (dragging.current === 'period') setPeriod(Math.min(t, END) - p);
    else if (dragging.current === 'floor') setFloor(y);
    else if (dragging.current === 'guess') setGuess(y);
    else if (dragging.current === 'when') setWhen(t);
  };
  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    const target = (event.target as Element).closest('[data-drag]')?.getAttribute('data-drag');
    if (!target) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragging.current = target;
    drag(event);
  };

  const path = (model: Model, to = END) =>
    Array.from({ length: 121 }, (_, i) => {
      const t = (to * i) / 120;
      return `${i ? 'L' : 'M'}${sx(t).toFixed(2)} ${sy(valueAt(model, t)).toFixed(2)}`;
    }).join('');
  const handle = (cx: number, cy: number, color: string, upright: boolean) => (
    <>
      <circle cx={cx} cy={cy} r={20} fill="transparent" />
      <circle cx={cx} cy={cy} r={9} fill={color} {...RING} />
      <path d="M-5 0h10m-3 -3l3 3l-3 3m-4 0l-3 -3l3 -3" transform={`translate(${cx} ${cy})${upright ? ' rotate(90)' : ''}`} fill="none" stroke="var(--math-handle-label)" strokeWidth={1.4} />
    </>
  );

  const hidden = !shown && !before;
  // While the student predicts a time, the curve is known up to the start.
  const known = !hidden ? END : when !== null ? p : 0;
  const times = hidden ? [p] : stairTimes(drawn, p).slice(0, tangent ? 2 : undefined);
  const step = sx(period) - sx(0);
  const bar = Math.min(barWidth, step * 0.6);
  const every = Math.ceil((phone ? 44 : 56) / step);
  const gapFill = gap < 0 ? { fill: `url(#${uid}-hatch)` } : { fill: GAP, fillOpacity: 0.5 };
  const reach = phone && shown ? 16 : 26;
  const boxes = hidden && when !== null ? [] : (hidden ? [p, p + period] : times).slice(1).map((t) => t - period);
  const faint = ghost !== null && ghost !== p ? ghost : null;
  const faintTimes = faint === null ? [] : tangent ? [faint] : [faint, faint + period];
  const faintBoxes: Array<[number, number]> = old ? [[0, old], [old, 2 * old]] : faint !== null && !tangent ? [[faint, faint + period]] : [];

  const gapBar = (t: number) => {
    const y = sy(valueAt(drawn, t));
    return <rect x={sx(t) - bar / 2} y={Math.min(sy(floor), y)} width={bar} height={Math.abs(y - sy(floor))} {...gapFill} stroke={GAP} strokeWidth={1.4} />;
  };
  /** The slope triangle at t: the gap is its height and 1/k is its base. */
  const triangle = (t: number) => {
    const foot = footAt(drawn, t);
    const past = t + (growth ? 6 : -6);
    return (
      <g clipPath={`url(#${uid}-plot)`} pointerEvents="none">
        <path d={`M${sx(t)} ${sy(floor)}V${sy(valueAt(drawn, t))}L${sx(foot)} ${sy(floor)}Z`} fill={TANGENT} fillOpacity={0.12} />
        <line x1={sx(foot)} y1={sy(floor)} x2={sx(past)} y2={sy(valueAt(drawn, t) + slopeAt(drawn, t) * (past - t))} stroke={TANGENT} strokeWidth={2.4} />
      </g>
    );
  };
  /** The base of the triangle, on the floor and again as a box under the axis. */
  const footprint = (t: number, row: number, opacity = 1) => {
    const foot = footAt(drawn, t);
    const cut = foot < 0 || foot > END;
    const near = sx(t);
    const far = sx(clamp(foot, 0, END));
    const [from, to] = [Math.min(near, far), Math.max(near, far)];
    // A box that is too short has its label beside it.
    const label = to - from > (phone ? 78 : 100)
      ? { x: (from + to) / 2, anchor: 'middle' as const }
      : to + 105 < width ? { x: to + 7, anchor: 'start' as const } : { x: from - 7, anchor: 'end' as const };
    return (
      <g pointerEvents="none">
        <g opacity={opacity}>
          {!cut && <line x1={far} x2={far} y1={sy(floor)} y2={row + 18} stroke={TIME} strokeWidth={1.2} strokeDasharray="2 3" />}
          <line x1={from} x2={to} y1={sy(floor)} y2={sy(floor)} stroke={TIME} strokeWidth={5} />
          <rect x={from} y={row} width={to - from} height={18} fill={TIME} fillOpacity={0.3} />
          <path d={`M${far} ${row}H${near}v18H${far}${cut ? '' : 'z'}`} fill="none" stroke={TIME} strokeWidth={1.2} />
        </g>
        <text x={label.x} y={row + 13} textAnchor={label.anchor} fontWeight={600} fill="var(--text-primary)" {...HALO} strokeWidth={3}>
          {cut && foot < t ? '← ' : ''}1/k = {num(1 / rate(period))} min{cut && foot > t ? ' →' : ''}
        </text>
      </g>
    );
  };
  const halfway = sy(floor + gapAt(drawn, p) / 2);

  const slider = (label: string, value: number, text: string, [min, max]: readonly [number, number], stepSize: number, onChange: (value: number) => void) => (
    <label className="control-field">
      <div className="control-label-row">
        <span>{label}</span>
        <span className="mono-val">{text}</span>
      </div>
      <input className="range-slider" type="range" min={min} max={max} step={stepSize} value={value} aria-valuetext={text} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
  const tab = (label: string, selected: boolean, next: View) => (
    <button type="button" className={`btn btn-sm ${selected ? 'is-selected' : ''}`} aria-pressed={selected} onClick={() => load(next)}>
      {label}
    </button>
  );
  const k = num(rate(view.period), 4);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Situation">
            {tab('Cooling', heat, COFFEE)}
            {tab('Decay', !heat && !growth, DECAY)}
            {tab('Growth', growth, CELLS)}
          </div>
          {shown ? (
            <button type="button" className={`btn btn-sm ${tangent ? 'is-selected' : ''}`} aria-pressed={tangent} onClick={(event) => {
              const start = settleStart(view, growth ? END : p);
              // The second click of a double click on Show is not for this button.
              if (event.detail < 2) change(tangent ? { tangent: false, ghost: null } : { tangent: true, p: start, ghost: start });
            }}>
              Tangent
            </button>
          ) : (
            <button type="button" className="btn btn-sm btn-primary" onClick={() => change({ shown: true, guess, when })}>
              Show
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
            aria-label={`A curve and a floor at ${read(floor)}. At ${num(p)} minutes the gap is ${read(gapAt(drawn, p))} and the curve is at ${read(valueAt(drawn, p))}.${hidden ? ' The rest of the curve is hidden.' : ` After every ${num(period)} minutes the gap is ${growth ? 'twice' : 'half'} as large.`}`}
          >
            <defs>
              <clipPath id={`${uid}-plot`}>
                <rect x={left} y={top - 4} width={width - left} height={bottom - top + 4} />
              </clipPath>
              <pattern id={`${uid}-hatch`} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width={2} height={5} fill={GAP} />
              </pattern>
            </defs>

            <g stroke="var(--math-grid-major)" fill={LABEL} fontSize={font - 1}>
              {[0, 10, 20, 30, 40, 50].map((t) => (
                <g key={t}>
                  <line x1={sx(t)} x2={sx(t)} y1={top} y2={bottom} />
                  <text x={sx(t)} y={bottom + 15} textAnchor="middle" stroke="none">{t}</text>
                </g>
              ))}
              {[0, 20, 40, 60, 80, 100].map((y) => (
                <g key={y}>
                  <line x1={left} x2={right} y1={sy(y)} y2={sy(y)} />
                  <text x={left - 5} y={sy(y) + 4} textAnchor="end" stroke="none">{y}</text>
                </g>
              ))}
            </g>
            <g fontWeight={600} fill="var(--text-primary)">
              <text x={8} y={18}>{heat ? 'Temperature (°)' : growth ? 'Cells (thousands)' : 'Amount left'}</text>
              <text x={right} y={18} textAnchor="end">Time in minutes →</text>
            </g>

            <rect x={left} y={sy(floor)} width={edge - left} height={bottom - sy(floor)} fill={FLOOR} fillOpacity={0.1} />
            <g clipPath={`url(#${uid}-plot)`} pointerEvents="none">
              {known > 0 && <path d={`${path(drawn, known)}V${sy(floor)}H${sx(0)}Z`} fill={GAP} fillOpacity={0.1} />}
              {old && <path d={path({ ...view, period: old })} fill="none" stroke={CURVE} strokeWidth={2} opacity={0.45} />}
            </g>
            {old && (
              <text x={right} y={sy(valueAt({ ...view, period: old }, END)) + 26} textAnchor="end" fill={CURVE} {...HALO}>before</text>
            )}

            <g opacity={0.4} pointerEvents="none">
              {faintTimes.map((t) => <g key={t}>{gapBar(t)}</g>)}
              {tangent && faint !== null && gap !== 0 && triangle(faint)}
            </g>
            {times.map((t, i) => {
              const x = sx(t);
              const value = valueAt(drawn, t);
              const past = i ? valueAt(drawn, times[i - 1]) : value;
              return (
                <g key={i} pointerEvents="none">
                  <rect x={x - bar / 2} y={sy(floor)} width={bar} height={bottom - sy(floor)} fill={FLOOR} fillOpacity={0.3} />
                  {gapBar(t)}
                  {i > 0 && (
                    <>
                      {/* The half that is lost is an empty box of the same length. */}
                      {!growth && <rect x={x - bar / 2} y={Math.min(sy(past), sy(value))} width={bar} height={Math.abs(sy(past) - sy(value))} fill="none" stroke={GAP} strokeWidth={1.2} />}
                      <line x1={sx(times[i - 1])} x2={x + bar / 2} y1={sy(past)} y2={sy(past)} stroke={TIME} strokeWidth={1.6} />
                    </>
                  )}
                </g>
              );
            })}

            {tangent && gap !== 0 && triangle(p)}
            <line x1={left} x2={edge} y1={sy(floor)} y2={sy(floor)} stroke={FLOOR} strokeWidth={3.5} pointerEvents="none" />
            {known > 0 && (
              <path d={path(drawn, known)} clipPath={`url(#${uid}-plot)`} fill="none" stroke={CURVE} strokeWidth="var(--math-curve-width)" pointerEvents="none" />
            )}

            {/* Under the labels, so that the line does not cross them. */}
            {when !== null && shown && (
              <g pointerEvents="none">
                <line x1={sx(when)} x2={sx(when)} y1={sy(58)} y2={bottom} stroke={FLOOR} strokeWidth={2.4} strokeDasharray="5 3" />
                <text x={Math.min(sx(when), right - 30)} y={sy(58) - 7} textAnchor="middle" fontWeight={700} fill={LABEL} {...HALO}>{phone ? '? ' : 'guess '}{num(when)} min</text>
              </g>
            )}
            <g fontWeight={700} pointerEvents="none">
              {times.map((t, i) => {
                if (i % every || t > END - 3) return null;
                const x = sx(t);
                const value = valueAt(drawn, t);
                const past = i ? valueAt(drawn, times[i - 1]) : value;
                const beside = x + bar / 2 + 5;
                const tall = Math.abs(sy(value) - sy(floor));
                const middle = (past + value) / 2;
                // The guess label is beside the first bar.
                const free = (y: number) => (i === 0 && shown && guess && !before ? dodge(y, sy(guess.y) + 4, 18) : y);
                const clear = !guess || (guess.t !== t && guess.t !== t + period) || Math.abs(guess.y - middle) > 6;
                // The tangent passes on the right of the first bar.
                const before = tangent && x - left > 60;
                return (
                  <g key={i}>
                    {/* Near the top of the window the number moves into the free space under the curve. */}
                    {growth && value > 93
                      ? <text x={beside} y={sy(value) + 24} fill={CURVE} {...HALO}>{read(value)}</text>
                      : growth
                      ? <text x={x + 5} y={sy(value) - 13} textAnchor="end" fill={CURVE} {...HALO}>{read(value)}</text>
                      : <text x={beside} y={free(gap < 0 ? Math.min(sy(value) + 17, bottom - 3) : sy(value) - 6)} fill={CURVE} {...HALO}>{read(value)}</text>}
                    {heat && every === 1 && tall > 26 && !(tangent && i > 0) && <text x={before ? x - bar / 2 - 5 : beside} textAnchor={before ? 'end' : 'start'} y={free((sy(value) + sy(floor)) / 2 + 4)} fill={GAP} {...HALO}>{read(gapAt(drawn, t))}</text>}
                    {heat && every === 1 && gap > 0 && !tangent && bottom - sy(floor) > 20 && <text x={beside} y={free((bottom + sy(floor)) / 2 + 4)} fill={LABEL} {...HALO}>{read(floor)}</text>}
                    {i > 0 && every === 1 && clear && Math.abs(sy(past) - sy(value)) > (growth ? 24 : 50) && (
                      <text x={beside} y={sy(middle) + 4} fill={GAP} {...HALO}>{growth ? '×2' : '×½'}</text>
                    )}
                  </g>
                );
              })}
              {faintTimes.map((t) => times.every((other) => Math.abs(sx(other) - sx(t)) > (phone ? 48 : 70)) && Math.abs(sy(valueAt(drawn, t)) - sy(floor)) > 26 && (
                <text key={t} x={sx(t) + bar / 2 + 5} y={(sy(valueAt(drawn, t)) + sy(floor)) / 2 + 4} fill={GAP} {...HALO}>{read(gapAt(drawn, t))}</text>
              ))}
            </g>

            {/* The steps in time, laid end to end under the axis. */}
            {boxes.map((t, i) => (
              <g key={i} pointerEvents="none">
                <rect x={sx(t)} y={ruler} width={step} height={18} fill={TIME} fillOpacity={i % 2 ? 0.14 : 0.3} stroke={TIME} strokeWidth={1.2} />
                {step > (phone ? 50 : 60) && <text x={sx(t + period / 2) + (phone && shown && i < 2 ? i * 10 - 5 : 0)} y={ruler + 13} textAnchor="middle" fontWeight={600} fill="var(--text-primary)">{num(period)} min</text>}
              </g>
            ))}
            <g pointerEvents="none">
              {tangent && faint !== null && gap !== 0 && footprint(faint, faintRow, 0.6)}
              {faintBoxes.map(([from, to]) => (
                <g key={from}>
                  <rect x={sx(from)} y={faintRow} width={sx(to) - sx(from)} height={18} fill={TIME} fillOpacity={0.2} stroke={TIME} strokeWidth={1.2} opacity={0.6} />
                  {sx(to) - sx(from) > 50 && <text x={sx((from + to) / 2)} y={faintRow + 13} textAnchor="middle" fontWeight={600} fill="var(--text-primary)">{num(to - from)} min</text>}
                </g>
              ))}
            </g>
            {tangent && gap !== 0 && footprint(p, ruler + 28)}

            {when !== null && !shown && (
              <g data-drag="when" style={{ cursor: 'ew-resize' }}>
                <rect x={sx(p)} y={ruler} width={sx(when) - sx(p)} height={18} fill="none" stroke={FLOOR} strokeWidth={1.6} strokeDasharray="5 3" />
                <rect x={sx(when) - bar / 2} y={halfway} width={bar} height={sy(floor) - halfway} fill="none" stroke={FLOOR} strokeWidth={2} strokeDasharray="4 2" />
                <line x1={sx(when)} x2={sx(when)} y1={sy(floor)} y2={ruler} stroke={FLOOR} strokeWidth={1.4} />
                <text x={sx(when)} y={halfway - 7} textAnchor="middle" fontWeight={700} fill={GAP} {...HALO}>{read(gapAt(drawn, p) / 2)}</text>
                {sx(when) - sx(p) > 80 && <text x={(sx(p) + sx(when)) / 2} y={ruler + 13} textAnchor="middle" fontWeight={600} fill="var(--text-primary)">{num(when - p)} min</text>}
                <circle cx={sx(when)} cy={ruler + 9} r={24} fill="transparent" />
                <circle cx={sx(when)} cy={ruler + 9} r={11} fill={FLOOR} {...RING} />
                <text x={sx(when)} y={ruler + 14} textAnchor="middle" fontWeight={700} fontSize={14} fill="var(--math-handle-ring)">?</text>
              </g>
            )}
            {guess && (
              <g data-drag={shown ? undefined : 'guess'} style={{ cursor: shown ? undefined : 'ns-resize' }}>
                {!shown && <line x1={sx(guess.t)} x2={sx(guess.t)} y1={top} y2={bottom} stroke={FLOOR} strokeWidth={1.4} />}
                <line x1={sx(guess.t) - reach} x2={sx(guess.t) + reach} y1={sy(guess.y)} y2={sy(guess.y)} stroke={FLOOR} strokeWidth={2.4} strokeDasharray="5 3" />
                {!shown && (
                  <>
                    <circle cx={sx(guess.t)} cy={sy(guess.y)} r={24} fill="transparent" />
                    <circle cx={sx(guess.t)} cy={sy(guess.y)} r={11} fill={FLOOR} {...RING} />
                    <text x={sx(guess.t)} y={sy(guess.y) + 5} textAnchor="middle" fontWeight={700} fontSize={14} fill="var(--math-handle-ring)">?</text>
                  </>
                )}
                <text x={sx(guess.t) + (shown ? -reach - 4 : reach + 6)} y={sy(guess.y) + 4} textAnchor={shown ? 'end' : 'start'} fontWeight={700} fill={LABEL} {...HALO}>
                  {shown ? (phone ? '? ' : 'guess ') : ''}{read(guess.y)}
                </text>
              </g>
            )}

            {shown && (
              <>
                {!growth && <g data-drag="floor" style={{ cursor: 'ns-resize' }}>
                  <line x1={left} x2={edge} y1={sy(floor)} y2={sy(floor)} stroke="transparent" strokeWidth={18} />
                  {handle(edge, sy(floor), FLOOR, true)}
                </g>}
                <g data-drag="period" style={{ cursor: 'ew-resize' }}>{handle(sx(p + period), ruler + 9, TIME, false)}</g>
                <g data-drag="p" style={{ cursor: 'ew-resize' }}>{handle(sx(p), sy(valueAt(view, p)), MOVING, false)}</g>
              </>
            )}
            {!shown && <circle cx={sx(p)} cy={sy(valueAt(drawn, p))} r={5} fill={CURVE} {...RING} />}
          </svg>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))' }}>
          {!shown && guess ? (
            slider('Your guess', guess.y, read(guess.y), [0, TOP], 1, setGuess)
          ) : !shown && when !== null ? (
            slider('Your guess', when, `${num(when)} min`, [p + 1, END], 0.5, setWhen)
          ) : (
            <>
              {slider('Start the steps at', p, `${num(p)} min`, [0, lastStart(view)], 0.5, (value) => change({ p: value }))}
              {slider(growth ? 'Doubling time' : 'Half-life', period, `${num(period)} min, k = ${k}`, PERIOD, 0.5, setPeriod)}
              {!growth && slider(heat ? 'Surroundings' : 'Floor', floor, read(floor), floorRange(gap), 1, setFloor)}
              {slider(heat ? 'Temperature at t = 0' : 'Amount at t = 0', floor + gap, read(floor + gap), growth ? [2, 20] : [0, TOP], 1, setStart)}
            </>
          )}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <h2 className="panel-heading">{heading(view)}</h2>
        <div className="insight-callout" aria-live="polite">{explain(view)}</div>
        {shown && (
          <div className="math-readout-box">
            <MathTex tex={`y = ${floor ? `${floor} ${gap < 0 ? '-' : '+'} ` : ''}${Math.abs(gap)}\\,e^{${growth ? '' : '-'}${k}t}`} />
            {tangent && (
              <div>
                <MathTex tex={`y' = ${growth ? '' : '-'}k\\,`} />
                <span style={{ color: GAP }}><MathTex tex={floor ? `(y - ${floor})` : 'y'} /></span>
              </div>
            )}
            <MathTex tex={`\\text{${growth ? 'doubling time' : 'half-life'}} = \\frac{\\ln 2}{k} = 0.693 \\cdot \\frac{1}{k}`} />
          </div>
        )}
        <div className="prompt-list">
          {PROMPTS.map((prompt, i) => (
            <button key={prompt.title} type="button" className={`prompt-card ${active === i ? 'is-active' : ''}`} onClick={() => load(prompt.view, i)}>
              <span className="prompt-title">{prompt.title}</span>
              <span className="prompt-desc">{prompt.description}</span>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}

export default ExponentialGrowthDecayViz;
