import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { useRouter } from '../../lib/router';
import { clamp, formatNum } from '../shared/plot';
import { CURVES, isRight, lensScale, secantSlope, slopeDigits, tangentSlope, type Curve, type CurveId } from './math';

const RUN = 'var(--math-secant)';
const RISE = 'var(--math-area)';
const SLOPE = 'var(--math-tangent)';
const CURVE = 'var(--math-curve)';
const Q_COLOR = 'var(--math-parameter)';
const GUESS = 'var(--math-axis)';
const LABEL = 'var(--math-axis-label)';
const RING = { stroke: 'var(--math-handle-ring)', strokeWidth: 2 };
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 4, strokeLinejoin: 'round' } as const;

// The window on the curve, in units. The slope graph uses the same unit in both directions, so lengths carry across.
const X_MAX = 2.1;
const Y_MIN = -2.15;
const Y_MAX = 4.2;
const H_MAX = 1.1;
const LEFT = 20;
// Room for the titles and, below them, a slope written above the highest point.
const TOP = 40;
const BOTTOM = 20;
const GAP = 16;
const RIGHT = 22;

interface View {
  curve: CurveId;
  a: number;
  h: number;
  /** The h values Q has visited. The slope graph is drawn only there. */
  seen: [number, number];
  lens: number;
  /** null until the student moves the marker. */
  guess: number | null;
  /** 'early': checked before Q had been on both sides of P. */
  answer: 'early' | 'wrong' | 'wrong-none' | null;
  solved: boolean;
}

const START: View = { curve: 'square', a: 1, h: 1, seen: [1, 1], lens: 0, guess: null, answer: null, solved: false };

interface Prompt {
  title: string;
  description: string;
  view: Partial<View>;
}

const VANISH: Prompt = {
  title: 'The triangle disappears. Does its slope?',
  description: 'Drag Q to P, then past it. The rise and the run both go to 0. Move the marker on the slope graph to the height you expect at h = 0, then check it.',
  view: {},
};
const ENLARGE: Prompt = {
  title: 'Enlarge the small triangle',
  description: 'Where will the small triangle be when its run is stretched to 1? Slide Enlarge to the end. Then bring h closer to 0 and watch the curve inside the copy.',
  view: { h: 0.4, seen: [0.4, 0.4] },
};
const SINE: Prompt = {
  title: 'A slope you cannot simplify',
  description: 'At P = (0, 0) on sin x, the slope is sin h ÷ h. No algebra removes the h. Predict the height at h = 0, then drag Q in from both sides.',
  view: { curve: 'sine', a: 0 },
};
const CORNER: Prompt = {
  title: 'Come to a corner from each side',
  description: 'P sits at the corner of |x|. Drag Q in from the right, then from the left. Is there one height that fills the gap at h = 0? Then slide Enlarge. Does the corner ever straighten?',
  view: { curve: 'corner', a: 0 },
};
const MIRROR: Prompt = {
  title: 'Same height, same slope?',
  description: 'P is now at x = −1, where x² has the same height as at x = 1. Is its derivative the same? Set the marker, then drag Q in from both sides. After you check it, drag P. The tangent turns, and the ring moves to the new slope.',
  view: { a: -1 },
};

const minus = (text: string) => text.replace('-', '−');
const num = (value: number) => minus(formatNum(value));
/** Up to `digits` decimals, without extra zeros after the second. */
const exact = (value: number, digits: number) => formatNum(value, digits).replace(/(\.\d\d\d*?)0+$/, '$1');
const slopeAt = (curve: Curve, a: number, h: number) => minus(formatNum(secantSlope(curve, a, h)!, slopeDigits(curve, a, h)));
/** sin x has rounded slopes, except the limit 1 at x = 0. */
const limitText = (curve: Curve, a: number, slope: number) => (curve.id === 'sine' && a !== 0 ? `about ${minus(formatNum(slope, 4))}` : num(slope));
/** Q starts on the right of P. The left counts once its branch of the slope graph is in view. */
const LEFT_SEEN = -0.2;
const round = (value: number, step: number) => Math.round(value / step) / Math.round(1 / step);

function explain({ a, h, seen, lens, guess, answer, solved }: View, curve: Curve, derivative: boolean): string {
  const slope = tangentSlope(curve, a);
  if (solved && (h === 0 || lens < 1)) {
    if (slope === null) {
      return `From the left the slope is −1. From the right it is 1. No single height fills the gap, so ${derivative ? 'the slopes have no limit. |x| has no derivative at 0, and' : '|x| has'} no tangent line at its corner.`;
    }
    return derivative
      ? `The height of the open ring is the derivative of f at ${minus(`${a}`)}. It is the limit of the slopes as h goes to 0, not a slope at h = 0. The solid line through P with that slope is the tangent.`
      : `From both sides the graph heads for ${limitText(curve, a, slope)}. The solid line through P with that slope is the tangent. If x is time and f(x) is position, its slope is the velocity at that instant.`;
  }
  const missing =
    seen[0] > 0.1
      ? 'Q has not come close to P yet. Drag Q to P from the right, then past it to the left.'
      : seen[0] > LEFT_SEEN
        ? 'You have only come from the right. Drag Q past P, at least to h = −0.2, and come back from the left.'
        : null;
  if (answer === 'early' && missing) return missing;
  if (answer) {
    const near = `The slope is ${curve.id === 'sine' ? 'about ' : ''}${slopeAt(curve, a, -0.1)} at h = −0.1 and ${slopeAt(curve, a, 0.1)} at h = 0.1.`;
    if (answer === 'wrong-none') return `It is true that h = 0 gives no slope. But look at the neighbors. ${near} Do both sides head for one height?`;
    if (slope === null) return `${near} ${guess ? `Your marker is at ${num(guess)}. Does it fit both sides?` : 'Your 0 is halfway between them, but no line through P and Q has that slope.'}`;
    return `${near} Your marker is at ${num(guess ?? 0)}. ${guess ? 'Bring Q closer from each side and try again.' : 'The rise and the run go to 0, but the rise divided by the run does not.'}`;
  }
  if (h === 0) return `Q is on P. The rise is 0 and the run is 0, and 0 ÷ 0 is not a slope. The slope graph has no point here. ${missing ?? 'Look at its neighbors on each side to see where it was heading.'}`;
  if (lens === 1) {
    if (slope === null) return 'The copy has the same corner at every size. Bringing Q closer never straightens it.';
    const inside =
      curve.id === 'corner'
        ? Math.abs(h) > Math.abs(a)
          ? 'The corner is still inside the copy. Bring Q closer and it slides out.'
          : 'The corner is outside the copy, so the curve inside it is straight.'
        : Math.abs(h) < 0.15
          ? 'The curve inside the copy is nearly straight. The line it is straightening into is the tangent.'
          : 'Bring h closer to 0 and watch the curve inside the copy.';
    return `The copy of the small triangle has a run of 1${h > 0 ? ' and covers the wall triangle' : '. It is the wall triangle turned halfway around P'}. They have the same shape, so the same slope. ${inside}`;
  }
  if (Math.abs(h) < 0.15) return 'The triangle is almost gone, but the line through P and Q still reaches the wall. Which height is it heading for?';
  if (h === 1) return 'The wall stands 1 unit to the right of P, and Q is on it. The run is 1, so the rise is the slope. Drag Q toward P. The small triangle shrinks, but its line still reaches the wall.';
  return 'The wall stands 1 unit to the right of P. After a run of 1, the line has risen by exactly its slope. The wall turns the slope into a height, and the level beam carries that height to the graph.';
}

function Exhibit({ derivative }: { derivative: boolean }) {
  // §2.1 opens on the vanishing triangle. §3.1 opens on the corner.
  const prompts = derivative ? [CORNER, VANISH, ENLARGE, MIRROR] : [VANISH, ENLARGE, SINE, CORNER];
  const open = (view: Partial<View>): View => ({ ...START, ...view });
  const [view, setView] = useState<View>(() => open(prompts[0].view));
  const [active, setActive] = useState<Prompt | null>(prompts[0]);
  const [width, setWidth] = useState(680);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef<string | null>(null);
  const uid = useId();

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(svgRef.current!);
    return () => observer.disconnect();
  }, []);

  const { a, h, seen, lens, solved } = view;
  const curve = CURVES[view.curve];
  const { f } = curve;
  const slope = secantSlope(curve, a, h);
  const [leftSide, rightSide] = curve.sides(a);
  const tangent = tangentSlope(curve, a);
  const rise = f(a + h) - f(a);

  const unit = Math.min(84, (width - LEFT - GAP - RIGHT) / (2 * X_MAX + 2 * H_MAX));
  const font = width < 480 ? 11 : 13;
  const planeRight = LEFT + 2 * X_MAX * unit;
  // Spare width goes between the two graphs.
  const zeroX = width - RIGHT - H_MAX * unit;
  const graphLeft = zeroX - H_MAX * unit;
  const bottom = TOP + (Y_MAX - Y_MIN) * unit;
  const height = bottom + BOTTOM;
  const sx = (x: number) => LEFT + (x + X_MAX) * unit;
  const sy = (y: number) => TOP + (Y_MAX - y) * unit;
  // Slope 0 is level with P.
  const gx = (step: number) => zeroX + step * unit;
  const gy = (m: number) => sy(f(a) + m);
  const [px, py] = [sx(a), sy(f(a))];
  const [qx, qy] = [sx(a + h), sy(f(a + h))];
  const wall = sx(a + 1);

  const guessMin = Math.max(-3, Math.ceil((-2 - f(a)) * 20) / 20);
  const guessMax = Math.min(3, Math.floor((4 - f(a)) * 20) / 20);
  const guess = clamp(view.guess ?? 0, guessMin, guessMax);

  const change = (next: Partial<View>) => setView((prev) => ({ ...prev, answer: null, ...next }));
  const moveQ = (next: number) => {
    const step = clamp(round(next, 0.01), -1, 1);
    change({ h: step, seen: [Math.min(seen[0], step), Math.max(seen[1], step)] });
  };
  const moveP = (next: number) => change({ a: clamp(round(next, 0.1), -1, 1) });
  const moveGuess = (next: number) => change({ guess: clamp(round(next, 0.05), guessMin, guessMax) });
  const check = (answer: number | 'none') =>
    change(seen[0] > LEFT_SEEN ? { answer: 'early' } : isRight(curve, a, answer) ? { solved: true } : { answer: answer === 'none' ? 'wrong-none' : 'wrong', guess });

  const drag = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (dragging.current === 'p') moveP((x - LEFT) / unit - X_MAX);
    else if (dragging.current === 'guess') moveGuess((py - y) / unit);
    else {
      const next = dragging.current === 'q' ? (x - px) / unit : (x - zeroX) / unit;
      moveQ(Math.abs(next) < 0.015 ? 0 : next);
    }
  };
  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    const target = (event.target as Element).closest('[data-drag]')?.getAttribute('data-drag');
    if (!target) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragging.current = target;
    drag(event);
  };

  const path = (from: number, to: number, x: (t: number) => number, y: (t: number) => number) => {
    if (to <= from) return '';
    const n = Math.max(80, Math.ceil((to - from) * 40));
    return Array.from({ length: n + 1 }, (_, i) => {
      const t = from + ((to - from) * i) / n;
      return `${i ? 'L' : 'M'}${x(t).toFixed(2)} ${y(t).toFixed(2)}`;
    }).join('');
  };
  const slopePath = (from: number, to: number) => path(from, to, gx, (t) => gy(secantSlope(curve, a, t)!));
  const lineThroughP = (m: number) => ({ x1: sx(-3), y1: sy(f(a) + m * (-3 - a)), x2: sx(3), y2: sy(f(a) + m * (3 - a)) });
  const showCopy = lens > 0 && h !== 0;
  const scale = lensScale(h, lens);
  const copyX = (x: number) => sx(a + (x - a) * scale);
  const copyY = (x: number) => sy(f(a) + (f(x) - f(a)) * scale);
  const reach = Math.abs(h);

  // Lengths are named on the side of P's level that the triangle does not use.
  const hSide = rise >= 0 ? 1 : -1;
  const oneSide = (slope ?? 1) >= 0 ? 1 : -1;
  // Room for the open ring at h = 0.
  const gap = 5 / unit;
  const riseOutside = h < 0 ? qx - LEFT > 7 + 1.9 * font : (1 - h) * unit > 40;
  // The slope is written above and to the left of its dot, clear of the marker. Once the open ring is drawn,
  // it goes on the far side of the dot's level from the ring and its beam, unless it would cover the tick labels.
  const slopeLabel = slope === null ? '' : slopeAt(curve, a, h);
  const aboveRing = (slope ?? 0) >= (h > 0 ? rightSide : leftSide);
  const upperLeft = !solved || (!aboveRing && gy(slope ?? 0) + 20 > bottom);
  const labelLeft = upperLeft || h > 0;
  const labelX = labelLeft ? Math.max(gx(h) - 9, planeRight - 2 + slopeLabel.length * font * 0.56) : gx(h) + 9;
  const integers = (from: number, to: number) => Array.from({ length: Math.floor(to) - Math.ceil(from) + 1 }, (_, i) => Math.ceil(from) + i);
  const limitTex = String.raw`\lim_{h\to 0}\frac{f(${a}+h)-f(${a})}{h}`;
  const digits = slopeDigits(curve, a, h);
  const equals = Math.abs((slope ?? 0) - Number((slope ?? 0).toFixed(digits))) > 1e-9 ? String.raw`\approx` : '=';
  const tangentTex = tangent !== null && (curve.id === 'sine' && a !== 0 ? String.raw`\approx ${formatNum(tangent, 4)}` : `= ${formatNum(tangent)}`);
  const simplified = { square: a === 0 ? 'h' : `${round(2 * a, 0.1)} + h`, sine: String.raw`\tfrac{\sin h}{h}`, corner: String.raw`\tfrac{|h|}{h} = \begin{cases} 1 & h>0 \\ -1 & h<0 \end{cases}` }[curve.id];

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
                onClick={() => {
                  setView(open({ curve: item.id, a: item.id === 'square' ? 1 : 0 }));
                  setActive(null);
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="preset-pills" role="group" aria-label="Your answer for h = 0">
            {solved ? (
              <button type="button" className="btn btn-sm" onClick={() => change({ solved: false, guess: null })}>
                Hide the answer
              </button>
            ) : (
              <>
                <button type="button" className="btn btn-sm btn-primary" onClick={() => check(guess)}>
                  {view.answer === 'wrong' ? 'Not there yet' : 'Check my marker'}
                </button>
                <button type="button" className="btn btn-sm" onClick={() => check('none')}>
                  {view.answer === 'wrong-none' ? 'Look closer' : 'No single slope'}
                </button>
              </>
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
            onPointerDown={handlePointerDown}
            onPointerMove={(event) => dragging.current && drag(event)}
            onPointerUp={() => (dragging.current = null)}
            onPointerCancel={() => (dragging.current = null)}
            role="img"
            aria-label={`${curve.label} with P at x = ${num(a)} and Q ${num(h)} away. ${slope === null ? 'There is no slope.' : `The line through them has slope ${slopeLabel}, shown as a height on a wall 1 unit from P and on a graph of slope against h.`}`}
          >
            <defs>
              <clipPath id={`${uid}-plane`}>
                <rect x={LEFT} y={TOP} width={planeRight - LEFT} height={bottom - TOP} />
              </clipPath>
            </defs>

            <g fontWeight={600} fill="var(--text-primary)">
              <text x={LEFT} y={16}>y = {curve.label}</text>
              <text x={graphLeft} y={16}>slope of line PQ</text>
            </g>

            {/* Grids */}
            <g stroke="var(--math-grid-major)">
              {integers(-X_MAX, X_MAX).map((x) => (
                <line key={x} x1={sx(x)} x2={sx(x)} y1={TOP} y2={bottom} stroke={x === 0 ? 'var(--math-axis)' : undefined} />
              ))}
              {integers(Y_MIN, Y_MAX).map((y) => (
                <line key={y} x1={LEFT} x2={planeRight} y1={sy(y)} y2={sy(y)} stroke={y === 0 ? 'var(--math-axis)' : undefined} />
              ))}
              {integers(Y_MIN - f(a), Y_MAX - f(a)).map((m) => (
                <line key={m} x1={graphLeft} x2={width - RIGHT} y1={gy(m)} y2={gy(m)} stroke={m === 0 ? 'var(--math-axis)' : undefined} />
              ))}
              <line x1={zeroX} x2={zeroX} y1={TOP} y2={bottom} stroke="var(--math-axis)" />
            </g>
            <g fill={LABEL} fontSize={font - 1}>
              {integers(-X_MAX, X_MAX).map((x) => (
                <text key={x} x={sx(x)} y={bottom + 14} textAnchor="middle">{minus(`${x}`)}</text>
              ))}
              {integers(Y_MIN, Y_MAX).map((y) => (
                <text key={y} x={LEFT - 5} y={sy(y) + 4} textAnchor="end">{minus(`${y}`)}</text>
              ))}
              {integers(Y_MIN - f(a), Y_MAX - f(a)).map((m) => (
                <text key={m} x={width - RIGHT + 5} y={gy(m) + 4}>{minus(`${m}`)}</text>
              ))}
              {[-1, 0, 1].map((step) => (
                <text key={step} x={gx(step)} y={bottom + 14} textAnchor="middle">{step === 0 ? 'h = 0' : minus(`${step}`)}</text>
              ))}
            </g>

            <g clipPath={`url(#${uid}-plane)`}>
              {/* The wall, one unit from P */}
              <line x1={wall} x2={wall} y1={TOP} y2={bottom} stroke={LABEL} strokeWidth={2} />
              <text x={wall - 6} y={bottom - 8} textAnchor="end" fill={LABEL} {...HALO}>wall</text>

              {/* Same shade, same shape */}
              {slope !== null && (
                <>
                  <polygon points={`${px},${py} ${wall},${py} ${wall},${gy(slope)}`} fill={SLOPE} fillOpacity={0.1} />
                  <polygon points={`${px},${py} ${qx},${py} ${qx},${qy}`} fill={SLOPE} fillOpacity={0.24} />
                </>
              )}

              {view.guess !== null && !solved && <line {...lineThroughP(guess)} stroke={GUESS} strokeWidth={2} strokeDasharray="3 5" />}
              {solved && tangent !== null && <line {...lineThroughP(tangent)} stroke={SLOPE} strokeWidth={2.6} />}

              <path d={path(-X_MAX, X_MAX, sx, (x) => sy(f(x)))} fill="none" stroke={CURVE} strokeWidth={2.8} opacity={showCopy ? 0.3 : 1} />
              {slope !== null && <line {...lineThroughP(slope)} stroke={SLOPE} strokeWidth={2} strokeDasharray="8 5" />}

              {/* The piece within |h| of P, and its enlarged copy */}
              {showCopy && (
                <>
                  <path d={path(a - reach, a + reach, sx, (x) => sy(f(x)))} fill="none" stroke={CURVE} strokeWidth={2.8} />
                  <polygon points={`${px},${py} ${copyX(a + h)},${py} ${copyX(a + h)},${copyY(a + h)}`} fill={SLOPE} fillOpacity={0.16} />
                  <path d={path(a - reach, a + reach, copyX, copyY)} fill="none" stroke={CURVE} strokeWidth={8} strokeOpacity={0.25} strokeLinecap="round" />
                  <path d={path(a - reach, a + reach, copyX, copyY)} fill="none" stroke={CURVE} strokeWidth={2.8} />
                </>
              )}

              {/* Legs */}
              {slope !== null && (
                <>
                  <line x1={wall} x2={wall} y1={py} y2={gy(slope)} stroke={SLOPE} strokeWidth={8} strokeOpacity={0.55} />
                  <g stroke={RUN}>
                    <line x1={px} x2={wall} y1={py + oneSide * 27} y2={py + oneSide * 27} />
                    <line x1={px} x2={px} y1={py + oneSide * 23} y2={py + oneSide * 31} />
                    <line x1={wall} x2={wall} y1={py + oneSide * 23} y2={py + oneSide * 31} />
                    <line x1={px} x2={qx} y1={py} y2={py} strokeWidth={4} />
                    {showCopy && <line x1={px} x2={copyX(a + h)} y1={py} y2={py} strokeWidth={2} />}
                  </g>
                  <g stroke={RISE}>
                    <line x1={qx} x2={qx} y1={py} y2={qy} strokeWidth={4} />
                    {showCopy && <line x1={copyX(a + h)} x2={copyX(a + h)} y1={py} y2={copyY(a + h)} strokeWidth={2.5} />}
                  </g>
                  <g fontWeight={700} {...HALO}>
                    <text x={(px + wall) / 2} y={py + oneSide * 27 + 4} textAnchor="middle" fill={RUN}>1</text>
                    {reach * unit > 28 && <text x={(px + qx) / 2 + (h > 0 ? 8 : -8)} y={py + (hSide > 0 ? 15 : -8)} textAnchor="middle" fill={RUN}>run</text>}
                    {Math.abs(rise) * unit > 22 && (
                      <text x={qx + (h > 0 === riseOutside ? 7 : -7)} y={(py + qy) / 2 + 4} textAnchor={h > 0 === riseOutside ? 'start' : 'end'} fill={RISE}>
                        rise
                      </text>
                    )}
                  </g>
                </>
              )}
            </g>

            {/* The slope graph. Its zero is level with P. */}
            <rect data-drag="h" x={graphLeft - 6} y={TOP} width={width - graphLeft + 6} height={height - TOP} fill="transparent" style={{ cursor: 'ew-resize' }} />
            <g pointerEvents="none">
              {solved && (
                <line x1={wall} x2={zeroX} y1={gy(tangent ?? 0)} y2={gy(tangent ?? 0)} stroke={SLOPE} strokeWidth={1.6} opacity={tangent === null ? 0 : 1} />
              )}
              {view.guess !== null && !solved && <line x1={wall} x2={zeroX} y1={gy(guess)} y2={gy(guess)} stroke={GUESS} strokeWidth={2} strokeDasharray="3 5" />}
              <path d={slopePath(solved ? -1 : seen[0], Math.min(solved ? 1 : seen[1], -gap))} fill="none" stroke={SLOPE} strokeWidth={2.8} />
              <path d={slopePath(Math.max(solved ? -1 : seen[0], gap), solved ? 1 : seen[1])} fill="none" stroke={SLOPE} strokeWidth={2.8} />
              <line x1={zeroX} x2={gx(h)} y1={py} y2={py} stroke={RUN} strokeWidth={4} />
              {slope !== null && (
                <>
                  <line x1={gx(h)} x2={gx(h)} y1={py} y2={gy(slope)} stroke={SLOPE} strokeWidth={8} strokeOpacity={0.3} />
                  <line x1={wall} x2={gx(h)} y1={gy(slope)} y2={gy(slope)} stroke={SLOPE} strokeWidth={1.6} strokeDasharray="5 4" />
                </>
              )}
              {solved &&
                (leftSide === rightSide ? [leftSide] : [leftSide, rightSide]).map((m) => (
                  <circle key={m} cx={zeroX} cy={gy(m)} r={5.5} fill="var(--math-canvas-bg)" stroke={SLOPE} strokeWidth={2.4} />
                ))}
              {slope !== null && (
                <>
                  <circle cx={gx(h)} cy={gy(slope)} r={5.5} fill={SLOPE} {...RING} />
                  <text x={labelX} y={gy(slope) + (upperLeft || aboveRing ? -9 : 18)} textAnchor={labelLeft ? 'end' : 'start'} fontWeight={700} fill={SLOPE} {...HALO}>
                    {slopeLabel}
                  </text>
                </>
              )}
              <circle cx={gx(h)} cy={py} r={6} fill={Q_COLOR} {...RING} />
            </g>
            {!solved && (
              <g data-drag="guess" style={{ cursor: 'ns-resize', touchAction: 'none' }}>
                <circle cx={zeroX} cy={gy(guess)} r={18} fill="transparent" />
                <path d={`M${zeroX} ${gy(guess) - 9}l9 9l-9 9l-9 -9z`} fill={GUESS} {...RING} />
                <text x={zeroX} y={gy(guess) + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--math-canvas-bg)">?</text>
              </g>
            )}

            {/* Handles */}
            {([
              ['p', px, py, 13, CURVE],
              ['q', qx, qy, 9, Q_COLOR],
            ] as const).map(([name, x, y, r, color]) => (
              <g key={name} data-drag={name} style={{ cursor: 'grab', touchAction: 'none' }}>
                <circle cx={x} cy={y} r={20} fill="transparent" />
                <circle cx={x} cy={y} r={r} fill={color} {...RING} />
                <text x={x} y={y + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--math-handle-label)">
                  {name.toUpperCase()}
                </text>
              </g>
            ))}
          </svg>
        </div>

        <div className="viz-legend">
          Drag P, Q, the ? marker, or anywhere on the slope graph. Both graphs use the same unit, and slope 0 is level with P.
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Run h, from P to Q</span>
              <span className="mono-val">{num(h)}</span>
            </div>
            <input className="range-slider" type="range" min={-1} max={1} step={0.01} value={h} onChange={(e) => moveQ(Number(e.target.value))} />
          </label>
          <label className="control-field">
            <div className="control-label-row">
              <span>Marker at h = 0</span>
              <span className="mono-val">{solved ? (tangent === null ? 'none' : limitText(curve, a, tangent)) : num(guess)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={guessMin}
              max={guessMax}
              step={0.05}
              value={solved ? (tangent ?? 0) : guess}
              disabled={solved}
              onChange={(e) => moveGuess(Number(e.target.value))}
            />
          </label>
          <label className="control-field">
            <div className="control-label-row">
              <span>Enlarge around P</span>
              <span className="mono-val">{h === 0 ? '—' : `×${formatNum(scale, 1)}`}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={1}
              step={0.02}
              aria-label="Enlarge around P"
              value={lens}
              disabled={h === 0}
              aria-valuetext={`${formatNum(scale, 1)} times`}
              onChange={(e) => change({ lens: Number(e.target.value) })}
            />
          </label>
          <label className="control-field">
            <div className="control-label-row">
              <span>Position of P</span>
              <span className="mono-val">x = {minus(formatNum(a, 1))}</span>
            </div>
            <input className="range-slider" type="range" min={-1} max={1} step={0.1} value={a} onChange={(e) => moveP(Number(e.target.value))} />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Slope as a Height</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Rise ÷ run</span>
            <MathTex tex={slope === null ? String.raw`\frac{0}{0}\ \text{(no slope)}` : String.raw`\frac{${exact(rise, digits + 2)}}{${formatNum(h)}} ${equals} ${formatNum(slope, digits)}`} />
          </div>
          {solved && (curve.id === 'square' || a === 0) && (
            <div className="readout-row" style={{ flexWrap: 'wrap' }}>
              <span>For every h except 0</span>
              <MathTex tex={simplified} />
            </div>
          )}
          {solved && (
            <div className="readout-row" style={{ flexWrap: 'wrap' }}>
              <span>{derivative ? 'Derivative at P' : 'Tangent slope at P'}</span>
              {derivative ? (
                <MathTex tex={tangentTex ? `f'(${a}) = ${limitTex} {{} ${tangentTex}}` : String.raw`${limitTex}\ \text{does not exist}`} />
              ) : (
                <span>{tangent === null ? 'none' : limitText(curve, a, tangent)}</span>
              )}
            </div>
          )}
        </div>

        <div className="insight-callout" aria-live="polite">
          {explain(view, curve, derivative)}
        </div>

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>
            Predict, then drag
          </h3>
          <div className="prompt-list">
            {prompts.map((item, i) => (
              <button
                key={item.title}
                type="button"
                className={`prompt-card ${active === item ? 'is-active' : ''}`}
                onClick={() => {
                  setView(open(item.view));
                  setActive(item);
                }}
              >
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

export function SecantToTangentViz() {
  const { route } = useRouter();
  const derivative = route.kind === 'section' && route.sectionSlug.startsWith('3-1');
  return <Exhibit key={String(derivative)} derivative={derivative} />;
}

export default SecantToTangentViz;
