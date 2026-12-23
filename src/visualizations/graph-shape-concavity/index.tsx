import { useEffect, useId, useMemo, useRef, useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import { CURVES, REACH, bendsAt, chain, matchInput, onCircle, pieces, share, snap, type Curve, type CurveId, type Piece, type Sign } from './math';

const CURVE = 'var(--math-curve)';
const SLOPE = 'var(--math-tangent)';
const BEND = 'var(--math-area)';
const X_COLOR = 'var(--math-parameter)';
const GUESS = 'var(--math-axis)';
const LABEL = 'var(--math-axis-label)';
const CANVAS = 'var(--math-canvas-bg)';
const RING = { stroke: 'var(--math-handle-ring)', strokeWidth: 2 };
const HALO = { paintOrder: 'stroke', stroke: CANVAS, strokeWidth: 4, strokeLinejoin: 'round' } as const;

const LEFT = 42;
const RIGHT = 10;
const TOP = 10;
const ROW = 26;
/** Radius of the small circle at P, in graph units. Close to the tightest bend here, 0.28 at the bottoms of the quartic. */
const SMALL = 0.36;

type Shape = Pick<Piece, 'rise' | 'bend'>;
const QUARTERS: Shape[] = [
  { rise: 1, bend: -1 },
  { rise: -1, bend: -1 },
  { rise: -1, bend: 1 },
  { rise: 1, bend: 1 },
];
const same = (a: Shape, b: Shape) => a.rise === b.rise && a.bend === b.bend;
const name = ({ rise, bend }: Shape) => `${bend < 0 ? 'Upper' : 'Lower'} ${rise * bend < 0 ? 'left' : 'right'} quarter`;
const words = ({ rise, bend }: Shape) => [rise > 0 ? 'rises' : 'falls', bend > 0 ? 'bends up' : 'bends down'];

/** A stretched quarter circle from one corner to the opposite corner, or only its first `angle` radians from the level end. */
const quarter = (x1: number, y1: number, x2: number, y2: number, bend: Sign, angle = Math.PI / 2) =>
  `M${x1} ${y1}A${Math.abs(x2 - x1) / Math.sin(angle)} ${Math.abs(y2 - y1) / (1 - Math.cos(angle))} 0 0 ${bend < 0 ? 1 : 0} ${x2} ${y2}`;
const glyph = (cx: number, cy: number, w: number, h: number, { rise, bend }: Shape) =>
  quarter(cx - w / 2, cy + (rise * h) / 2, cx + w / 2, cy - (rise * h) / 2, bend);

interface View {
  curve: CurveId;
  x: number;
  covered: boolean;
  /** Quarters placed from left to right while the graph is covered. */
  placed: Shape[];
}

const PROMPTS: Array<{ title: string; description: string; view: View }> = [
  {
    title: 'Where does R go at x = 0?',
    description: 'Drag P to the right and watch R. The bend will change at x = 0. Before P gets there, say where on the circle R will go next.',
    view: { curve: 'cubic', x: -1.9, covered: false, placed: [] },
  },
  {
    title: 'Does bending down mean going down?',
    description: 'The graph is covered. Use only the signs of f′ and f″ to place six quarters from left to right. Then uncover the graph.',
    view: { curve: 'quartic', x: -2, covered: true, placed: [] },
  },
  {
    title: 'Level, but is it a top?',
    description: 'At x = 0 both f′ and f″ are 0. R will reach the top of the circle there. Will the graph turn around? Drag P through 0.',
    view: { curve: 'flat', x: -1.5, covered: false, placed: [] },
  },
  {
    title: 'Is f″ = 0 always an inflection?',
    description: 'Here too, f″ is 0 at x = 0. Will R jump across the circle? Drag P through 0.',
    view: { curve: 'fourth', x: -1.8, covered: false, placed: [] },
  },
  {
    title: 'Last test',
    description: 'Another covered graph with four pieces. Before you place them, count the inflections from the signs of f″.',
    view: { curve: 'bell', x: -1.5, covered: true, placed: [] },
  },
];

const minus = (text: string) => text.replace('-', '−');
const num = (value: number) => minus(formatNum(value));

const MOTION: Record<string, string> = {
  '1,-1': 'The slope f′ is positive, so the graph rises. But f′ is falling: each step rises less than the one before. That is bending down, and f″ is negative.',
  '-1,-1': 'The slope f′ is negative, so the graph falls. And f′ is still falling: each step falls more than the one before. That is bending down, and f″ is negative.',
  '-1,1': 'The slope f′ is negative, so the graph falls. But f′ is climbing: each step falls less than the one before. That is bending up, and f″ is positive.',
  '1,1': 'The slope f′ is positive, so the graph rises. And f′ is climbing: each step rises more than the one before. That is bending up, and f″ is positive.',
};

function explain(curve: Curve, parts: Piece[], { x, covered, placed }: View): string {
  if (covered) {
    if (placed.length === parts.length) return 'All the pieces are placed. The signs fix which way each piece goes and bends, but not its height or steepness. Uncover the graph to check.';
    return `Piece ${placed.length + 1} of ${parts.length}: look at the two signs above the question mark. What must the graph do there? Choose the quarter with that shape.`;
  }
  const level = curve.levels.includes(x);
  const bends = bendsAt(parts, x);
  if (bends.length === 2) {
    if (level) return 'R reached the top of the circle, but P is not at a top. f′ touches 0 and turns back, so it is positive on both sides and the graph goes on rising. The bend changes, so R jumps to the bottom. This is a level inflection.';
    return `An inflection. f′ stops ${bends[0] < 0 ? 'falling and starts climbing' : 'climbing and starts falling'}, so f″ changes sign and the bend changes. The tangent is the same from both sides. The small circle moves to the other side of the graph, so R jumps straight across the large circle.`;
  }
  if (curve.flats.includes(x)) return 'f′ is level for a moment, so f″ is 0. But f′ goes on climbing, so f″ is positive on both sides. The small circle stays above the graph, and R passes through the bottom without a jump. This is a minimum, not an inflection.';
  if (level) return bends[0] < 0 ? 'A maximum. f′ is 0 and falling, so the graph stops rising and starts to fall. With f″ negative, R is at the top of the circle.' : 'A minimum. f′ is 0 and climbing, so the graph stops falling and starts to rise. With f″ positive, R is at the bottom of the circle.';
  const at = parts.findIndex((p) => p.from <= x && x <= p.to);
  const { rise, bend } = parts[at];
  const text = MOTION[`${rise},${bend}`];
  if (placed.length === 0) return text;
  const hits = placed.filter((q, i) => same(q, parts[i])).length;
  const wrong = placed[at] && !same(placed[at], parts[at]) ? ` You placed “${words(placed[at]).join(', ')}” at P.` : '';
  return `${hits} of ${placed.length} placed pieces fit.${wrong} ${text}${rise === bend ? '' : ` So a graph can bend ${bend < 0 ? 'down while it goes up' : 'up while it goes down'}.`}`;
}

export function GraphShapeConcavityViz() {
  const [view, setView] = useState<View>(PROMPTS[0].view);
  const [active, setActive] = useState<number | null>(0);
  const [width, setWidth] = useState(680);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef<'P' | 'R' | null>(null);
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

  const { x, covered, placed } = view;
  const curve = CURVES[view.curve];
  const { f, heights, levels, flats } = curve;
  const parts = useMemo(() => pieces(curve), [curve]);
  const m = curve.slope(x);
  const bends = bendsAt(parts, x);
  const jump = bends.length === 2;
  const here = parts.filter((p) => p.from <= x && x <= p.to);

  // Both pictures use equal scales, so parallel tangents look parallel.
  const phone = width < 520;
  const font = phone ? 11 : 13;
  const radius = phone ? 84 : 96;
  // The tangent segment at R reaches 1.25 radii from the center.
  const half = radius * 0.75;
  const panel = 2.5 * radius + 14;
  const right = width - RIGHT - (phone ? 0 : panel);
  const unit = (right - LEFT) / (2 * REACH);
  const top = TOP + (phone ? 2.5 * radius + 6 : 0);
  const bottom = top + (heights[1] - heights[0]) * unit;
  const rows = bottom + 22;
  // The graph of f′ would give the answer away, so a covered graph shows only its signs.
  const tall = covered ? ROW : phone ? 84 : 100;
  const bendRow = rows + tall;
  const pieceRow = bendRow + ROW;
  const checked = !covered && placed.length > 0;
  const height = pieceRow + (checked ? 2 : 1) * ROW + 8;
  const cx = phone ? width / 2 : width - 6 - 1.25 * radius;
  const cy = phone ? 1.25 * radius + 4 : height / 2;
  const sx = (t: number) => LEFT + (t + REACH) * unit;
  const sy = (y: number) => top + (heights[1] - y) * unit;
  const [low, high] = useMemo(() => {
    const slopes = Array.from({ length: 101 }, (_, i) => curve.slope(-REACH + (i * REACH) / 50));
    const most = Math.max(...slopes);
    return [1.06 * Math.min(...slopes, -most / 4), 1.06 * most];
  }, [curve]);
  const perSlope = (tall - 6) / (high - low);
  const sm = (slope: number) => rows + (high - slope) * perSlope;
  const [px, py] = [sx(x), sy(f(x))];
  const spots = bends.map((bend) => ({ bend, v: onCircle(m, bend) }));
  const [tx, ty] = [half / Math.hypot(1, m), (-m * half) / Math.hypot(1, m)];

  const load = (next: View, prompt: number | null) => {
    setView(next);
    setActive(prompt);
  };
  const moveX = (to: number, within: number) => setView((prev) => ({ ...prev, x: snap(CURVES[prev.curve], clamp(to, -REACH, REACH), within) }));
  const place = (shape: Shape) => setView((prev) => (prev.placed.length < parts.length ? { ...prev, placed: [...prev.placed, shape] } : prev));
  const uncover = () => {
    // P goes to the first wrong piece, or to a piece that rises while it bends down.
    const wrong = placed.findIndex((q, i) => !same(q, parts[i]));
    const show = parts[wrong] ?? parts.find((p) => same(p, QUARTERS[0])) ?? parts[0];
    setView({ ...view, covered: false, x: (show.from + show.to) / 2 });
  };

  const drag = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const [atX, atY] = [event.clientX - rect.left, event.clientY - rect.top];
    moveX(dragging.current === 'P' ? (atX - LEFT) / unit - REACH : matchInput(curve, parts, atX - cx, cy - atY, x), 5 / unit);
  };
  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    const target = (event.target as Element).closest('[data-drag]')?.getAttribute('data-drag') as 'P' | 'R' | undefined;
    if (!target) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragging.current = target;
    drag(event);
  };

  const line = (from: number, to: number, y: (t: number) => number, scale = sy) =>
    Array.from({ length: 101 }, (_, i) => {
      const t = from + ((to - from) * i) / 100;
      return `${i ? 'L' : 'M'}${sx(t).toFixed(2)} ${scale(y(t)).toFixed(2)}`;
    }).join('');
  const run = tx / unit;
  const [gapFrom, gapTo] = [Math.max(-REACH, x - run), Math.min(REACH, x + run)];
  const tangent = (t: number) => f(x) + m * (t - x);
  const gap = (sign: Sign) => {
    const edge = line(gapFrom, gapTo, (t) => tangent(t) + sign * Math.max(0, sign * (f(t) - tangent(t))));
    return `${edge}L${sx(gapTo)} ${sy(tangent(gapTo))}L${sx(gapFrom)} ${sy(tangent(gapFrom))}Z`;
  };
  /** The same gap on the large circle. */
  const circleGap = (bend: Sign, [u, v]: [number, number]) => {
    const [rx, ry] = [cx + radius * u, cy - radius * v];
    const reach = Math.sin(0.85) * radius;
    const [dx, dy] = [(tx / half) * reach, (ty / half) * reach];
    const at = (side: Sign) => {
      const a = Math.atan2(v, u) - side * bend * -0.85;
      return `${cx + radius * Math.cos(a)} ${cy - radius * Math.sin(a)}`;
    };
    return `M${rx - dx} ${ry - dy}L${at(-1)}A${radius} ${radius} 0 0 ${bend < 0 ? 1 : 0} ${at(1)}L${rx + dx} ${ry + dy}Z`;
  };
  const fill = (color: 'slope' | 'bend', sign: Sign) => (sign > 0 ? (color === 'slope' ? SLOPE : BEND) : `url(#${uid}-${color})`);

  const frame: [number, number] = [heights[0] + 0.1, heights[1] - 0.1];
  const rises = placed.map((q, i) => q.rise * Math.abs(f(parts[i].to) - f(parts[i].from)));
  const joints = chain(rises, f(-REACH), frame);
  const sketch = (i: number, from: number, to: number) =>
    quarter(sx(parts[i].from), sy(from), sx(parts[i].to), sy(to), placed[i].bend, share(curve, parts, i, placed[i]));
  const strips = [
    { label: 'f′', kind: 'slope', color: SLOPE, zeros: levels, sign: curve.slope, y: rows },
    { label: 'f″', kind: 'bend', color: BEND, zeros: flats, sign: curve.second, y: bendRow },
  ] as const;
  // The tangent of the f′ graph. Its tilt gives the sign of f″.
  const tilt = curve.second(x) * (perSlope / unit);
  const [gx, gy] = [24 / Math.hypot(1, tilt), (-24 * tilt) / Math.hypot(1, tilt)];
  const whole = (from: number, to: number) => Array.from({ length: Math.floor(to) - Math.ceil(from) + 1 }, (_, i) => Math.ceil(from) + i);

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
                onClick={() => load({ curve: item.id, x: -1.9, covered: false, placed: [] }, null)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-sm btn-primary" onClick={() => (covered ? uncover() : load({ ...view, covered: true, placed: [] }, null))}>
            {covered ? 'Uncover the graph' : 'Cover the graph'}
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
            aria-label={
              covered
                ? `The graph is covered. Signs from left to right: ${parts.map((p) => `f′ ${p.rise > 0 ? 'positive' : 'negative'}, f″ ${p.bend > 0 ? 'positive' : 'negative'}`).join('; ')}.`
                : `Graph of f beside a circle. At x = ${num(x)} the slope is ${num(m)}${bends.length === 1 ? ` and it is ${bends[0] > 0 ? 'climbing' : 'falling'}` : ''}. ${jump ? 'The bend changes here, so R is at two opposite points of the circle.' : `R is on the ${bends[0] < 0 ? 'top' : 'bottom'} arc, where the circle has the same slope.`}`
            }
          >
            <defs>
              <clipPath id={`${uid}-graph`}>
                <rect x={LEFT} y={top} width={right - LEFT} height={bottom - top} />
                <rect x={LEFT} y={rows} width={right - LEFT} height={tall - 4} />
              </clipPath>
              {strips.map(({ kind, color }) => (
                <pattern key={kind} id={`${uid}-${kind}`} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width={2} height={5} fill={color} />
                </pattern>
              ))}
            </defs>

            <g stroke="var(--math-grid-major)">
              {whole(-REACH, REACH).map((t) => <line key={t} x1={sx(t)} x2={sx(t)} y1={top} y2={bottom} stroke={t === 0 ? GUESS : undefined} />)}
              {whole(...heights).map((y) => <line key={y} x1={LEFT} x2={right} y1={sy(y)} y2={sy(y)} stroke={y === 0 ? GUESS : undefined} />)}
            </g>
            {!covered && <line x1={px} x2={px} y1={py} y2={pieceRow} stroke={X_COLOR} strokeWidth={2} />}
            <g fill={LABEL} fontSize={font - 1} {...HALO}>
              {whole(-REACH, REACH).map((t) => <text key={t} x={sx(t)} y={bottom + 15} textAnchor="middle">{t === 0 ? 'x = 0' : minus(`${t}`)}</text>)}
              {whole(...heights).map((y) => <text key={y} x={LEFT - 6} y={sy(y) + 4} textAnchor="end">{minus(`${y}`)}</text>)}
            </g>

            {/* f′ on the same x-axis. Its side of zero is its sign, and its climb or fall is the sign of f″ in the strip below. */}
            {!covered && (
              <>
                <g clipPath={`url(#${uid}-graph)`}>
                  {([1, -1] as const).map((sign) => (
                    <path key={sign} d={`${line(-REACH, REACH, (t) => sign * Math.max(0, sign * curve.slope(t)), sm)}L${right} ${sm(0)}L${LEFT} ${sm(0)}Z`} fill={fill('slope', sign)} fillOpacity={sign > 0 ? 0.24 : 0.5} />
                  ))}
                  <line x1={LEFT} x2={right} y1={sm(0)} y2={sm(0)} stroke={GUESS} />
                  <path d={line(-REACH, REACH, curve.slope, sm)} fill="none" stroke={SLOPE} strokeWidth={2.4} />
                  <line x1={px - gx} x2={px + gx} y1={sm(m) - gy} y2={sm(m) + gy} stroke={BEND} strokeWidth={4} />
                </g>
                <line x1={px} x2={px} y1={sm(0)} y2={sm(m)} stroke={SLOPE} strokeWidth={4} />
                <circle cx={px} cy={sm(m)} r={5.5} fill={SLOPE} {...RING} />
                <text x={4} y={sm(0) + 5} fontSize={font + 1} fontWeight={700} fill={SLOPE}>f′</text>
                <g textAnchor="end" fontSize={font - 1} fill={LABEL}>
                  <text x={LEFT - 6} y={sm(0) + 4}>0</text>
                  <text x={LEFT - 6} y={sm(0) - 9} fontWeight={700} fill="var(--text-primary)">+</text>
                  <text x={LEFT - 6} y={sm(0) + 17} fontWeight={700} fill="var(--text-primary)">−</text>
                </g>
              </>
            )}
            {/* The signs of f′ and f″. Together they name the piece. */}
            {strips.slice(covered ? 0 : 1).map(({ label, kind, color, zeros, sign, y }) => {
              const cuts = [-REACH, ...zeros, REACH];
              return (
                <g key={kind}>
                  <text x={LEFT - 8} y={y + 16} textAnchor="end" fontSize={font + 1} fontWeight={700} fill={color}>{label}</text>
                  {cuts.slice(1).map((to, i) => {
                    const positive = sign((cuts[i] + to) / 2) > 0;
                    const mid = (sx(cuts[i]) + sx(to)) / 2;
                    // Beside the line at P, because a minus sign on that line looks like a plus.
                    const at = !covered && Math.abs(px - mid) < 14 ? px + 14 : mid;
                    return (
                      <g key={to}>
                        <rect x={sx(cuts[i])} y={y} width={(to - cuts[i]) * unit} height={ROW - 4} fill={fill(kind, positive ? 1 : -1)} fillOpacity={positive ? 0.24 : 0.5} stroke={color} />
                        <text x={at} y={y + 16} textAnchor="middle" fontSize={15} fontWeight={700} fill="var(--text-primary)" {...HALO}>{positive ? '+' : '−'}</text>
                      </g>
                    );
                  })}
                </g>
              );
            })}
            <text x={LEFT - 6} y={pieceRow + 16} textAnchor="end" fontSize={font - 1} fill={LABEL}>piece</text>
            {checked && <text x={LEFT - 6} y={pieceRow + ROW + 16} textAnchor="end" fontSize={font - 1} fill={LABEL}>yours</text>}
            {parts.map((part, i) => {
              const [from, to, y] = [sx(part.from), sx(part.to), pieceRow];
              const shape = covered ? placed[i] : part;
              const next = covered && i === placed.length;
              const lit = next || (!covered && here.includes(part));
              const guess = checked && placed[i];
              const hit = guess && same(guess, part);
              const mid = (from + to) / 2;
              return (
                <g key={part.from}>
                  <rect x={from} y={y} width={to - from} height={ROW - 1} fill={lit ? 'var(--bg-accent-soft)' : 'none'} stroke="var(--math-grid-major)" />
                  {shape ? (
                    <path d={glyph(mid, y + 12.5, 17, 17, shape)} fill="none" stroke={covered ? GUESS : CURVE} strokeWidth={lit ? 4 : 2.4} />
                  ) : (
                    <text x={mid} y={y + 18} textAnchor="middle" fontSize={15} fontWeight={700} fill={next ? 'var(--text-primary)' : LABEL}>?</text>
                  )}
                  {guess && (
                    <>
                      <path d={glyph(mid - 7, y + ROW + 12.5, 17, 17, guess)} fill="none" stroke={GUESS} strokeWidth={2.4} strokeDasharray={hit ? undefined : '5 3'} />
                      <text x={mid + 11} y={y + ROW + 18} textAnchor="middle" fontSize={14} fontWeight={700} fill="var(--text-primary)">{hit ? '✓' : '×'}</text>
                    </>
                  )}
                </g>
              );
            })}
            {/* Cuts where f′ or f″ is 0 */}
            {parts.slice(1).map(({ from }) => <path key={from} d={`M${sx(from)} ${top}V${bottom}${covered ? '' : `M${sx(from)} ${rows}V${bendRow - 4}`}`} stroke={LABEL} strokeOpacity={0.6} strokeDasharray="2 4" />)}

            {!covered && <rect data-drag="P" x={LEFT} y={top} width={right - LEFT} height={height - top} fill="transparent" style={{ cursor: 'ew-resize' }} />}

            <g clipPath={`url(#${uid}-graph)`} pointerEvents="none" fill="none">
              {covered ? (
                placed.map((_, i) => <path key={i} d={sketch(i, joints[i], joints[i + 1])} stroke={GUESS} strokeWidth={3.4} strokeLinecap="round" />)
              ) : (
                <>
                  {([1, -1] as const).map((sign) => <path key={sign} d={gap(sign)} fill={fill('bend', sign)} fillOpacity={sign > 0 ? 0.26 : 0.5} />)}
                  {placed.map((q, i) => {
                    const [from, to] = chain([rises[i]], f(parts[i].from), frame);
                    return !same(q, parts[i]) && <path key={i} d={sketch(i, from, to)} stroke={GUESS} strokeWidth={2.6} strokeDasharray="6 5" />;
                  })}
                  <path d={line(-REACH, REACH, f)} stroke={CURVE} strokeWidth={2.4} />
                  {here.map((p) => <path key={p.from} d={line(p.from, p.to, f)} stroke={CURVE} strokeWidth={5} strokeLinecap="round" />)}
                  <line x1={px - tx} x2={px + tx} y1={py - ty} y2={py + ty} stroke={SLOPE} strokeWidth={2.6} />
                  {/* A small copy of the circle, touching the graph at P */}
                  {spots.map(({ bend, v: [u, v] }) => {
                    const r = SMALL * unit;
                    const [ox, oy] = [px - r * u, py + r * v];
                    return (
                      <g key={bend} stroke={CURVE}>
                        <circle cx={ox} cy={oy} r={r} strokeWidth={1.5} strokeDasharray={jump ? '4 4' : undefined} />
                        {!jump && here.map((q) => <path key={q.from} d={arcOf(ox, oy, r, q)} strokeWidth={4} />)}
                      </g>
                    );
                  })}
                </>
              )}
            </g>

            {covered && placed.length < parts.length && <circle cx={sx(parts[placed.length].from)} cy={sy(joints[placed.length])} r={5} fill={GUESS} />}

            {/* The circle: its four quarters are the four shapes. A covered graph hides their names. */}
            <circle cx={cx} cy={cy} r={radius} fill="none" stroke={CURVE} strokeOpacity={0.4} strokeWidth={1.6} strokeDasharray="3 5" />
            <g stroke="var(--math-grid-major)">
              <line x1={cx - radius} x2={cx + radius} y1={cy} y2={cy} />
              <line x1={cx} x2={cx} y1={cy - radius} y2={cy + radius} />
            </g>
            {!covered && <circle data-drag="R" cx={cx} cy={cy} r={radius + 12} fill="transparent" style={{ cursor: 'pointer' }} />}
            {!covered && (
              <g pointerEvents="none" fill="none">
                {spots.map(({ bend, v }) => <path key={bend} d={circleGap(bend, v)} fill={fill('bend', bend)} fillOpacity={bend > 0 ? 0.26 : 0.5} />)}
                {jump && <line x1={cx + radius * spots[0].v[0]} y1={cy - radius * spots[0].v[1]} x2={cx + radius * spots[1].v[0]} y2={cy - radius * spots[1].v[1]} stroke={CURVE} strokeWidth={2} strokeDasharray="6 5" pointerEvents="none" />}
                {/* The part of the circle that this graph uses */}
                {parts.map((p) => {
                  const [a, b] = [onCircle(curve.slope(p.from), p.bend), onCircle(curve.slope(p.to), p.bend)];
                  return <path key={p.from} d={`M${cx + radius * a[0]} ${cy - radius * a[1]}A${radius} ${radius} 0 0 ${p.bend < 0 ? 1 : 0} ${cx + radius * b[0]} ${cy - radius * b[1]}`} stroke={CURVE} strokeWidth={here.includes(p) ? 5.5 : 2.6} />;
                })}
              </g>
            )}
            {QUARTERS.map((q) => {
              const [side, up] = [q.rise * q.bend, -q.bend];
              const lit = here.some((p) => same(p, q));
              return (
                <g key={`${q.rise}${q.bend}`} onClick={covered ? () => place(q) : undefined} pointerEvents={covered ? undefined : 'none'} style={{ cursor: covered ? 'pointer' : undefined }}>
                  {covered ? (
                    <>
                      <rect x={side > 0 ? cx : cx - radius - 10} y={up > 0 ? cy - radius - 10 : cy} width={radius + 10} height={radius + 10} fill="transparent" />
                      <path d={arcOf(cx, cy, radius, q)} fill="none" stroke={CURVE} strokeWidth={5} />
                    </>
                  ) : (
                    <text textAnchor="middle" fontSize={phone ? 11 : 12} fontWeight={lit ? 700 : 400} fill={lit ? 'var(--text-primary)' : LABEL} {...HALO}>
                      {words(q).map((word, i) => <tspan key={word} x={cx + side * radius * 0.47} y={cy - up * radius * 0.36 + (i ? 12 : -2)}>{word}</tspan>)}
                    </text>
                  )}
                </g>
              );
            })}
            {!covered && (
              <>
                {spots.map(({ bend, v: [u, v] }) => {
                  const [rx, ry] = [cx + radius * u, cy - radius * v];
                  return (
                    <g key={bend} data-drag="R" style={{ cursor: 'grab' }}>
                      <line x1={rx - tx} x2={rx + tx} y1={ry - ty} y2={ry + ty} stroke={SLOPE} strokeWidth={2.6} pointerEvents="none" />
                      <circle cx={rx} cy={ry} r={20} fill="transparent" />
                      <circle cx={rx} cy={ry} r={10} fill={jump ? CANVAS : CURVE} stroke={jump ? CURVE : RING.stroke} strokeWidth={2} />
                      <text x={rx} y={ry + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill={jump ? CURVE : 'var(--math-handle-label)'}>R</text>
                    </g>
                  );
                })}
                <g data-drag="P" style={{ cursor: 'grab' }}>
                  <circle cx={px} cy={py} r={20} fill="transparent" />
                  <circle cx={px} cy={py} r={9} fill={CURVE} {...RING} />
                  <text x={px} y={py + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--math-handle-label)">P</text>
                </g>
              </>
            )}
          </svg>
        </div>

        <div className="viz-legend">
          {covered
            ? 'Solid strips are positive and hatched strips are negative. Tap a quarter of the circle to place it at the question mark.'
            : 'Drag P or R. The two tangents stay parallel. Under the graph, the height of f′ is the slope at P, and the short line on f′ shows whether that slope is climbing or falling. The gap at each tangent is solid above it and hatched below it. This graph does not use the dotted parts of the circle.'}
        </div>

        {covered ? (
          <div className="preset-pills" role="group" aria-label="Place the next quarter" style={{ marginTop: '0.85rem' }}>
            {QUARTERS.map((q) => (
              <button key={`${q.rise}${q.bend}`} type="button" className="btn btn-sm" aria-label={name(q)} disabled={placed.length === parts.length} onClick={() => place(q)}>
                <svg width={24} height={24} aria-hidden="true"><path d={glyph(12, 12, 18, 18, q)} fill="none" stroke={CURVE} strokeWidth={3} /></svg>
              </button>
            ))}
            <button type="button" className="btn btn-sm" disabled={placed.length === 0} onClick={() => setView({ ...view, placed: placed.slice(0, -1) })}>Undo</button>
          </div>
        ) : (
          <div className="viz-controls-row" style={{ gridTemplateColumns: '1fr' }}>
            <label className="control-field">
              <div className="control-label-row">
                <span>Position of P</span>
                <span className="mono-val">x = {num(x)}</span>
              </div>
              <input className="range-slider" type="range" min={-REACH} max={REACH} step={0.02} value={x} onChange={(e) => moveX(Number(e.target.value), 0.01)} />
            </label>
          </div>
        )}
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Four Quarters Make Every Shape</h2>
        </div>

        {!covered && (
          <div className="math-readout-box">
            <MathTex tex={`f(x) = ${curve.tex}`} />
            <div className="readout-row">
              <span>Slope at P</span>
              <MathTex tex={`f'(${formatNum(x)}) = ${formatNum(m)}`} />
            </div>
            <div className="readout-row">
              <span>Bend at P</span>
              <MathTex tex={`f''(${formatNum(x)}) = ${formatNum(curve.second(x))}`} />
            </div>
          </div>
        )}

        <div className="insight-callout" aria-live="polite">{explain(curve, parts, view)}</div>

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>Predict, then move</h3>
          <div className="prompt-list">
            {PROMPTS.map((item, i) => (
              <button key={item.title} type="button" className={`prompt-card ${active === i ? 'is-active' : ''}`} onClick={() => load(item.view, i)}>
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

/** The quarter of a circle with this shape, drawn from left to right. */
function arcOf(cx: number, cy: number, r: number, { rise, bend }: Shape): string {
  const left = rise * bend < 0;
  const flat = cy + r * bend;
  return left ? quarter(cx - r, cy, cx, flat, bend) : quarter(cx, flat, cx + r, cy, bend);
}

export default GraphShapeConcavityViz;
