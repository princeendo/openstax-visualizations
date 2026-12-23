import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import { CURVES, LEVEL, LIFT, isHit, snap, type Curve, type CurveId } from './math';

const RUN = 'var(--math-secant)';
const SLOPE = 'var(--math-tangent)';
const CURVE = 'var(--math-curve)';
const X_COLOR = 'var(--math-parameter)';
const GUESS = 'var(--math-axis)';
const LABEL = 'var(--math-axis-label)';
const RING = { stroke: 'var(--math-handle-ring)', strokeWidth: 2 };
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 4, strokeLinejoin: 'round' } as const;

const LEFT = 22;
const RIGHT = 8;
const TOP = 26;
// Holds the lower title and the markers that slide along x.
const GAP = 46;
const BOTTOM = 20;
const BAR_STEP = 0.2;

interface View {
  curve: CurveId;
  x: number;
  /** The inputs P has visited. The slope graph is drawn only there. */
  seen: [number, number];
  lift: number;
  guesses: number[];
}

const open = (id: CurveId, next: Partial<View> = {}): View => {
  const { reach, markers } = CURVES[id];
  return { curve: id, x: -reach, seen: [-reach, -reach], lift: 0, guesses: markers.map((m) => m.start), ...next };
};

const PROMPTS: Array<{ title: string; description: string; view: () => View }> = [
  {
    title: 'High curve, high slope?',
    description: 'The three markers start at the heights of f. Drag each one to the height you expect for f′ at that x. Then sweep.',
    view: () => open('cubic'),
  },
  {
    title: 'Lift the whole curve',
    description: 'All the slopes are drawn. If every point of f rises by 1, which slope bars will change? Drag the ↕ handle to find out.',
    view: () => open('cubic', { x: 0, seen: [-2, 2], guesses: [] }),
  },
  {
    title: 'Where will f′ turn around?',
    description: 'The lower graph will turn around at two places. The markers start at the valleys of f. Slide them to where you expect the turns. Then sweep.',
    view: () => open('quartic'),
  },
  {
    title: 'Sweep past a corner',
    description: 'Set the markers for |x| at x = −1 and x = 1. Then sweep to the corner. What can the lower graph show at x = 0?',
    view: () => open('corner'),
  },
];

const minus = (text: string) => text.replace('-', '−');
const num = (value: number, digits = 2) => minus(formatNum(value, digits));
const round = (value: number, step: number) => Math.round(value / step) / Math.round(1 / step);
const integers = ([from, to]: [number, number]) => Array.from({ length: Math.floor(to) - Math.ceil(from) + 1 }, (_, i) => Math.ceil(from) + i);

function explain({ x, seen, lift, guesses }: View, curve: Curve, revealed: (index: number) => boolean): string {
  const { f, slope, reach, markers, markerKind } = curve;
  const m = slope(x);
  if (m === null) return 'At the corner the tangent from the left has slope −1 and the tangent from the right has slope 1. No single bar can stand here. The graph of |x| has no break at 0, but the graph of f′ does.';
  if (lift !== 0) return `Every height ${lift > 0 ? 'rose' : 'fell'} by ${num(Math.abs(lift), 1)}. No slope bar changed. f′ records only steepness, so it cannot tell you how high the curve is.`;
  const complete = seen[0] === -reach && seen[1] === reach;
  if (complete && x === reach) {
    const missed = guesses.filter((guess, i) => !isHit(curve, i, guess)).length;
    const score = guesses.length === 0 ? '' : missed === 0 ? 'Your markers fit. ' : `${missed} of ${guesses.length} markers missed. `;
    if (curve.id === 'cubic') return `${score}Where f has its peak and its valley, the tangent is level and f′ is 0. Between them f falls, so f′ is below the axis. At x = 0 the height of f is 0.5, but the slope is −1.2.`;
    if (curve.id === 'quartic') return `${score}On this interval f′ turns around where f is steepest, not where f turns. At x = −1 the climb is steepest and f stops bending up and starts bending down. At x = 1 the descent is steepest and the bend changes back.`;
    return `${score}The bar is −1 all the way to the corner and 1 after it. The two open rings mark a gap: |x| has no slope at x = 0.`;
  }
  // The marker just passed, while its miss is still beside the bar.
  const passed = markerKind === 'height' ? guesses.findIndex((guess, i) => revealed(i) && Math.abs(x - markers[i].x) < 0.35 && !isHit(curve, i, guess)) : -1;
  if (passed >= 0) {
    const { x: at, truth } = markers[passed];
    const does = truth === 0 ? 'is level' : `${truth > 0 ? 'climbs' : 'falls'} at a rate of ${num(Math.abs(truth), 1)}`;
    return `At x = ${num(at)} your marker was at ${num(guesses[passed])}. The height of f there is ${num(f(at))}, but f ${does}. The slope is ${num(truth, 1)}.`;
  }
  if (Math.abs(m) < 1e-9) return 'The tangent is level. It reaches the wall at the height of P, so the bar has no length and f′ is 0.';
  if (m > 0) return 'The wall stands 1 unit to the right of P. After a run of 1, the tangent has risen by its slope. That rise is the bar. The same bar stands on the lower axis, directly below P.';
  return 'f is falling, so the tangent meets the wall below the level of P. The bar hangs down by the same length on both graphs. It is hatched because the slope is negative.';
}

export function DerivativeGrapherViz() {
  const [view, setView] = useState<View>(PROMPTS[0].view);
  const [active, setActive] = useState<number | null>(0);
  const [playing, setPlaying] = useState(false);
  const [width, setWidth] = useState(680);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef<string | null>(null);
  const uid = useId();

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    const svg = svgRef.current!;
    observer.observe(svg);
    // A touch on a handle (a <g>) drags it. A touch on the background <rect> can still scroll the page.
    const hold = (event: TouchEvent) => {
      if ((event.target as Element).closest('g[data-drag]')) event.preventDefault();
    };
    svg.addEventListener('touchstart', hold, { passive: false });
    return () => {
      observer.disconnect();
      svg.removeEventListener('touchstart', hold);
    };
  }, []);

  const { x, seen, lift, guesses } = view;
  const curve = CURVES[view.curve];
  const { reach, heights, slopes, markers, markerKind } = curve;
  const f = (t: number) => curve.f(t) + lift;
  const m = curve.slope(x);
  const complete = seen[0] === -reach && seen[1] === reach;
  const has = (t: number) => seen[0] <= t && t <= seen[1];
  const revealed = (i: number) => (markerKind === 'height' ? has(markers[i].x) : complete);

  const visit = (to: number) =>
    setView((prev) => {
      const next = clamp(to, -reach, reach);
      return { ...prev, x: next, seen: [Math.min(prev.seen[0], next), Math.max(prev.seen[1], next)] };
    });

  useEffect(() => {
    if (!playing) return;
    const from = x >= reach ? -reach : x;
    // The corner has no single slope. Wait there until the student continues.
    const stop = curve.id === 'corner' && from < 0 ? 0 : reach;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      visit(stop);
      setPlaying(false);
      return;
    }
    let start: number | null = null;
    let frame = requestAnimationFrame(function step(now) {
      start ??= now;
      const next = Math.min(stop, from + ((now - start) / 7000) * 2 * reach);
      visit(next);
      if (next < stop) frame = requestAnimationFrame(step);
      else setPlaying(false);
    });
    return () => cancelAnimationFrame(frame);
    // The sweep starts from the x at the moment it is switched on.
  }, [playing]);

  const load = (next: View, prompt: number | null) => {
    setPlaying(false);
    setView(next);
    setActive(prompt);
  };
  const moveX = (to: number, within: number) => {
    setPlaying(false);
    visit(snap(curve, to, within));
  };
  const moveLift = (to: number) => setView((prev) => ({ ...prev, lift: clamp(round(to, 0.1), ...LIFT) }));
  const guessRange: [number, number] = markerKind === 'height' ? [slopes[0] + 0.1, slopes[1] - 0.1] : [-1.95, 1.95];
  const moveGuess = (index: number, to: number) =>
    setView((prev) => ({ ...prev, guesses: prev.guesses.map((old, i) => (i === index ? clamp(round(to, 0.05), ...guessRange) : old)) }));

  // One unit is the same length in every direction on both graphs, so the bar never changes length.
  const phone = width < 480;
  const font = phone ? 11 : 13;
  const [padLeft, padRight] = [LEFT + 38, RIGHT + 38];
  const unit = Math.min(74, (width - padLeft - padRight) / (2 * reach + 1));
  const startX = Math.max(padLeft, (width - (2 * reach + 1) * unit) / 2);
  const right = width - RIGHT;
  const topEnd = TOP + (heights[1] - heights[0]) * unit;
  const lowTop = topEnd + GAP;
  const lowEnd = lowTop + (slopes[1] - slopes[0]) * unit;
  const height = lowEnd + BOTTOM;
  const sx = (t: number) => startX + (t + reach) * unit;
  const sy = (y: number) => TOP + (heights[1] - y) * unit;
  const gy = (slope: number) => lowTop + (slopes[1] - slope) * unit;
  const columns = integers([(LEFT - startX) / unit - reach, (right - startX) / unit - reach]);
  const [px, py] = [sx(x), sy(f(x))];
  const wall = sx(x + 1);
  const liftX = startX - 24;
  const liftY = sy(f(-reach));

  const drag = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const atX = (event.clientX - rect.left - startX) / unit - reach;
    const y = event.clientY - rect.top;
    const target = dragging.current!;
    if (target === 'x') moveX(atX, 5 / unit);
    else if (target === 'lift') moveLift(heights[1] - (y - TOP) / unit - curve.f(-reach));
    else moveGuess(Number(target), markerKind === 'height' ? slopes[1] - (y - lowTop) / unit : atX);
  };
  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    const target = (event.target as Element).closest('[data-drag]')?.getAttribute('data-drag');
    if (!target) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragging.current = target;
    drag(event);
  };

  /** A line through (t, y(t)) that breaks where y is null. */
  const path = (from: number, to: number, y: (t: number) => number | null) => {
    let pen = 'M';
    return Array.from({ length: 161 }, (_, i) => {
      const t = from + ((to - from) * i) / 160;
      const at = y(t);
      const part = at === null ? '' : `${pen}${sx(t).toFixed(2)} ${at.toFixed(2)}`;
      pen = at === null ? 'M' : 'L';
      return part;
    }).join('');
  };
  const slopePath = path(seen[0], seen[1], (t) => {
    // Leaves room for the open rings at a corner.
    const slope = curve.slope(curve.id === 'corner' && Math.abs(t) < 5 / unit ? 0 : t);
    return slope === null ? null : gy(slope);
  });
  const bar = (at: number, zero: number, slope: number, thick: number, opacity: number) => (
    <rect
      x={at - thick / 2}
      y={Math.min(zero, zero - slope * unit)}
      width={thick}
      height={Math.abs(slope) * unit}
      fill={slope < 0 ? `url(#${uid}-hatch)` : SLOPE}
      stroke={SLOPE}
      strokeWidth={thick > 9 ? 1.5 : 0.6}
      opacity={opacity}
    />
  );
  const standing = Array.from({ length: 2 * Math.floor(reach / BAR_STEP + 1e-9) + 1 }, (_, i) => round((i - Math.floor(reach / BAR_STEP + 1e-9)) * BAR_STEP, BAR_STEP)).filter(has);
  const landmarks = { cubic: [-LEVEL, LEVEL], quartic: [-1, 1], corner: [] }[curve.id];
  const oneSide = (m ?? 0) > 0 ? 1 : -1;

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Curve">
            {Object.values(CURVES).map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${item.id === curve.id ? 'is-selected' : ''}`}
                aria-pressed={item.id === curve.id}
                onClick={() => load(open(item.id), null)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-sm btn-primary" onClick={() => setPlaying(!playing)}>
            {playing ? 'Pause' : m === null ? 'Continue past the corner' : 'Sweep P to the right'}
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
            aria-label={`Graph of f above the graph of its slope. At x = ${num(x)} the height of f is ${num(f(x))} and ${m === null ? 'there is no slope.' : `the slope is ${num(m)}. The slope is a bar on a wall 1 unit to the right of P, and the same bar stands on the lower graph below P.`}`}
          >
            <defs>
              <clipPath id={`${uid}-top`}>
                <rect x={LEFT} y={TOP} width={right - LEFT} height={topEnd - TOP} />
              </clipPath>
              <pattern id={`${uid}-hatch`} width={4} height={4} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width={1.6} height={4} fill={SLOPE} />
              </pattern>
            </defs>

            <g fontWeight={600} fill="var(--text-primary)">
              <text x={LEFT} y={17}>f: height at each x</text>
            </g>

            <g stroke="var(--math-grid-major)">
              {columns.map((t) => (
                <g key={t} stroke={t === 0 ? 'var(--math-axis)' : undefined}>
                  <line x1={sx(t)} x2={sx(t)} y1={TOP} y2={topEnd} />
                  <line x1={sx(t)} x2={sx(t)} y1={lowTop} y2={lowEnd} />
                </g>
              ))}
              {integers(heights).map((y) => (
                <line key={`f${y}`} x1={LEFT} x2={right} y1={sy(y)} y2={sy(y)} stroke={y === 0 ? 'var(--math-axis)' : undefined} />
              ))}
              {integers(slopes).map((y) => (
                <line key={`s${y}`} x1={LEFT} x2={right} y1={gy(y)} y2={gy(y)} stroke={y === 0 ? 'var(--math-axis)' : undefined} />
              ))}
            </g>
            <g fill={LABEL} fontSize={font - 1}>
              {columns.map((t) => (
                <text key={t} x={sx(t)} y={lowEnd + 14} textAnchor="middle">{t === 0 ? 'x = 0' : minus(`${t}`)}</text>
              ))}
              {integers(heights).map((y) => (
                <text key={`f${y}`} x={LEFT - 5} y={sy(y) + 4} textAnchor="end">{minus(`${y}`)}</text>
              ))}
              {integers(slopes).map((y) => (
                <text key={`s${y}`} x={LEFT - 5} y={gy(y) + 4} textAnchor="end">{minus(`${y}`)}</text>
              ))}
            </g>

            {/* Drag anywhere on either graph to move x */}
            <rect data-drag="x" x={LEFT} y={TOP} width={right - LEFT} height={lowEnd - TOP} fill="transparent" style={{ cursor: 'ew-resize' }} />

            <g pointerEvents="none">
              {/* The bar on the wall slides, unchanged, to its place below P */}
              {m !== null && (
                <polygon
                  points={`${wall},${py} ${wall},${py - m * unit} ${px},${gy(m)} ${px},${gy(0)}`}
                  fill={SLOPE}
                  fillOpacity={0.07}
                  stroke={SLOPE}
                  strokeOpacity={0.4}
                  strokeDasharray="3 4"
                />
              )}
              <line x1={px} x2={px} y1={py} y2={gy(0)} stroke={X_COLOR} strokeWidth={1.4} strokeDasharray="4 4" />

              <g clipPath={`url(#${uid}-top)`}>
                <line x1={wall} x2={wall} y1={TOP} y2={topEnd} stroke={LABEL} strokeWidth={1.6} />
                <text x={wall + 6} y={topEnd - 7} fill={LABEL} {...HALO}>wall</text>
                {lift !== 0 && <path d={path(-reach, reach, (t) => sy(curve.f(t)))} fill="none" stroke={CURVE} strokeWidth={1.8} strokeDasharray="5 5" opacity={0.5} />}
                <path d={path(-reach, reach, (t) => sy(f(t)))} fill="none" stroke={CURVE} strokeWidth={2.8} strokeLinecap="round" />
                <line x1={px} x2={wall} y1={py} y2={py} stroke={RUN} strokeWidth={3} />
                <text x={(px + wall) / 2} y={py + (oneSide > 0 ? 16 : -7)} textAnchor="middle" fontWeight={700} fill={RUN} {...HALO}>1</text>
                {m === null ? (
                  [-1, 1].map((side) => (
                    <g key={side} stroke={SLOPE}>
                      <line x1={px} x2={wall} y1={py} y2={py - side * unit} strokeWidth={2.2} strokeDasharray="6 5" />
                      <circle cx={wall} cy={py - side * unit} r={5} fill="var(--math-canvas-bg)" strokeWidth={2.2} />
                    </g>
                  ))
                ) : (
                  <>
                    <line x1={sx(x - 0.6)} x2={wall} y1={py + 0.6 * m * unit} y2={py - m * unit} stroke={SLOPE} strokeWidth={2.4} />
                    {bar(wall, py, m, 11, 1)}
                  </>
                )}
              </g>
              {m !== null && <text x={wall + 10} y={py - (m * unit) / 2 + 4} fontWeight={700} fill={SLOPE} {...HALO}>{num(m)}</text>}

              {/* Bars left standing. Their tips draw f′. */}
              {standing.map((t) => {
                const slope = curve.slope(t);
                return slope !== null && <g key={t}>{bar(sx(t), gy(0), slope, 0.1 * unit, 0.38)}</g>;
              })}
              <path d={slopePath} fill="none" stroke={SLOPE} strokeWidth={2.8} strokeLinejoin="round" />
              {curve.id === 'corner' && has(0) && [-1, 1].map((side) => <circle key={side} cx={sx(0)} cy={gy(side)} r={5} fill="var(--math-canvas-bg)" stroke={SLOPE} strokeWidth={2.2} />)}

              {complete &&
                landmarks.map((t) => {
                  const slope = curve.slope(t)!;
                  const level = curve.id === 'cubic';
                  const text = level ? 'slope 0' : slope > 0 ? 'steepest climb' : 'steepest descent';
                  return (
                    <g key={t}>
                      <line x1={sx(t)} x2={sx(t)} y1={sy(f(t))} y2={gy(slope)} stroke={SLOPE} strokeWidth={1.4} />
                      <circle cx={sx(t)} cy={sy(f(t))} r={4} fill={SLOPE} {...RING} />
                      <circle cx={sx(t)} cy={gy(slope)} r={4} fill={SLOPE} {...RING} />
                      <text x={sx(t) + (level ? Math.sign(t) * 6 : 0)} y={gy(slope) + (level ? 18 : slope < 0 ? 20 : -11)} textAnchor={level ? (t < 0 ? 'end' : 'start') : 'middle'} fontSize={font - 1} fontWeight={600} fill={SLOPE} {...HALO}>{text}</text>
                    </g>
                  );
                })}

              {m !== null && (
                <>
                  {bar(px, gy(0), m, 11, 1)}
                  <text x={px + 11} y={gy(m) + (m < 0 ? 14 : -6)} fontWeight={700} fill={SLOPE} {...HALO}>{num(m)}</text>
                </>
              )}
              <circle cx={px} cy={gy(0)} r={7} fill={X_COLOR} {...RING} />
              {m !== null && <circle cx={px} cy={gy(m)} r={4.5} fill={SLOPE} {...RING} />}
            </g>

            <text x={LEFT} y={topEnd + 18} fontWeight={600} fill="var(--text-primary)" {...HALO}>{phone ? 'f′: slope' : 'f′: slope at each x'}</text>

            {/* Predictions */}
            {guesses.map((guess, i) => {
              const { x: at, truth } = markers[i];
              const byHeight = markerKind === 'height';
              const [cx, cy] = byHeight ? [sx(at), gy(guess)] : [sx(guess), lowTop - 14];
              const hit = revealed(i) && isHit(curve, i, guess);
              return (
                <g key={i} data-drag={i} style={{ cursor: byHeight ? 'ns-resize' : 'ew-resize' }}>
                  <g pointerEvents="none" stroke={GUESS} strokeWidth={2} strokeDasharray="3 5">
                    {byHeight && revealed(i) && !hit && <line x1={cx} x2={cx} y1={cy} y2={gy(truth)} />}
                    {byHeight && !revealed(i) && <line x1={cx} x2={cx} y1={sy(f(at))} y2={cy} opacity={0.6} />}
                    {!byHeight && <line x1={cx} x2={cx} y1={sy(f(guess))} y2={gy(0)} />}
                  </g>
                  {/* At the corner, the open ring on the wall takes this place. */}
                  {!revealed(i) && m !== null && <circle cx={cx} cy={sy(f(byHeight ? at : guess))} r={4.5} fill={GUESS} {...RING} pointerEvents="none" />}
                  <circle cx={cx} cy={cy} r={18} fill="transparent" />
                  <path d={`M${cx} ${cy - 10}l10 10l-10 10l-10 -10z`} fill={hit ? SLOPE : GUESS} {...RING} />
                  <text x={cx} y={cy + 4} textAnchor="middle" fontSize={13} fontWeight={700} fill="var(--math-canvas-bg)">{hit ? '✓' : revealed(i) ? '×' : '?'}</text>
                </g>
              );
            })}

            <g data-drag="lift" style={{ cursor: 'ns-resize' }}>
              <line x1={liftX} x2={sx(-reach)} y1={liftY} y2={liftY} stroke={CURVE} strokeWidth={2} />
              <rect x={liftX - 18} y={liftY - 20} width={32} height={40} fill="transparent" />
              <rect x={liftX - 9} y={liftY - 13} width={18} height={26} rx={5} fill={CURVE} {...RING} />
              <path d={`M${liftX - 4} ${liftY - 4}l4 -4l4 4M${liftX - 4} ${liftY + 4}l4 4l4 -4`} fill="none" stroke="var(--math-handle-label)" strokeWidth={2} />
            </g>
            <g data-drag="x" style={{ cursor: 'grab' }}>
              <circle cx={px} cy={py} r={20} fill="transparent" />
              <circle cx={px} cy={py} r={10} fill={CURVE} {...RING} />
              <text x={px} y={py + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--math-handle-label)">P</text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          Drag P or either graph to move x. Drag a marker to predict, or ↕ to lift the curve. Both graphs use the same unit, so the bar keeps its length.
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Position of P</span>
              <span className="mono-val">x = {num(x)}</span>
            </div>
            <input className="range-slider" type="range" min={-reach} max={reach} step={0.02} value={x} onChange={(e) => moveX(Number(e.target.value), 0.01)} />
          </label>
          <label className="control-field">
            <div className="control-label-row">
              <span>Lift f</span>
              <span className="mono-val">{num(lift, 1)}</span>
            </div>
            <input className="range-slider" type="range" min={LIFT[0]} max={LIFT[1]} step={0.1} value={lift} onChange={(e) => moveLift(Number(e.target.value))} />
          </label>
          {guesses.map((guess, i) => (
            <label key={i} className="control-field">
              <div className="control-label-row">
                <span>{markerKind === 'height' ? `Marker at x = ${num(markers[i].x, Number.isInteger(markers[i].x) ? 0 : 2)}` : `${i ? 'Right' : 'Left'} turn of f′`}</span>
                <span className="mono-val">{markerKind === 'height' ? '' : 'x = '}{num(guess)}</span>
              </div>
              <input className="range-slider" type="range" min={guessRange[0]} max={guessRange[1]} step={0.05} value={guess} onChange={(e) => moveGuess(i, Number(e.target.value))} />
            </label>
          ))}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Write Down the Slope, Not the Height</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Height of f at x</span>
            <MathTex tex={`f(${formatNum(x)}) = ${formatNum(f(x))}`} />
          </div>
          <div className="readout-row">
            <span>Slope of f at x</span>
            <MathTex tex={m === null ? String.raw`f'(0)\ \text{does not exist}` : `f'(${formatNum(x)}) = ${formatNum(m)}`} />
          </div>
          {complete && (
            <>
              <div className="readout-row" style={{ flexWrap: 'wrap' }}>
                <span>Every height</span>
                <MathTex tex={`f(x) = ${curve.tex}${lift === 0 ? '' : ` ${lift > 0 ? '+' : '-'} ${formatNum(Math.abs(lift), 1)}`}`} />
              </div>
              <div className="readout-row" style={{ flexWrap: 'wrap' }}>
                <span>Every slope</span>
                <MathTex tex={`f'(x) = ${curve.slopeTex}`} />
              </div>
            </>
          )}
        </div>

        <div className="insight-callout" aria-live="polite">{explain(view, curve, revealed)}</div>

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>Predict, then sweep</h3>
          <div className="prompt-list">
            {PROMPTS.map((item, i) => (
              <button key={item.title} type="button" className={`prompt-card ${active === i ? 'is-active' : ''}`} onClick={() => load(item.view(), i)}>
                <span className="prompt-title">{i + 1}. {item.title}</span>
                <span className="prompt-desc">{item.description}</span>
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}

export default DerivativeGrapherViz;
