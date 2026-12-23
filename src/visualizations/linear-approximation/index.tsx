import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { buildTicks, clamp } from '../shared/plot';
import { CURVES, DX_MIN, clampStep, measureStep, moveAnchor, reach, stripWidth, takeAway, type Curve, type CurveId } from './math';

const IN = 'var(--math-secant)';
const OUT = 'var(--math-area)';
const CURVE = 'var(--math-curve)';
const LINE = 'var(--math-tangent)';
const NOW = 'var(--math-parameter)';
const INK = 'var(--text-primary)';
const LABEL = 'var(--math-axis-label)';
const PAPER = 'var(--math-canvas-bg)';
const HALO = { paintOrder: 'stroke', stroke: PAPER, strokeWidth: 4, strokeLinejoin: 'round' } as const;
const DASH = '4 3';
/** The strips and dy are the same amount, so they have the same shade. */
const SOLID = 0.5;
const BAR = 12;

interface View {
  curve: CurveId;
  a: number;
  dx: number;
  /** The step before "Halve dx" was pressed. */
  prev?: number;
  /** 0 is the plain graph. The tangent leaves first, and then the heights are enlarged. */
  take: number;
  lens: boolean;
  /** The answer to the first prompt is held back until something moves. */
  task?: boolean;
  /** The gap that fills the graph when the tangent is taken away. */
  gapMax: number;
}

const load = (curve: CurveId, extra: Partial<View> = {}): View => {
  const { a, dx } = { ...CURVES[curve].start, ...extra };
  return { curve, take: 0, lens: false, a, dx, gapMax: Math.abs(measureStep(CURVES[curve], a, dx).gap), ...extra };
};

const PROMPTS: { title: string; description: string; view: () => View }[] = [
  {
    title: 'What does the tangent leave out?',
    description: 'The square grows by dx on each side. Predict which new piece the tangent does not count. Then drag Q. A bar on the graph shows the answer.',
    view: () => load('square', { task: true }),
  },
  {
    title: 'Halve the step',
    description: 'If dx is half as long, is the gap half as big? Predict. Then press Halve dx and count how many new corners fit in the old one.',
    view: () => load('square', { dx: 1 }),
  },
  {
    title: 'Take the tangent away',
    description: 'Subtract the tangent from the curve. Predict the shape that is left, and how steep it is at P. Then move the slider. Its last part enlarges what is left.',
    view: () => load('square'),
  },
  {
    title: 'Estimate √4.2 by hand',
    description: 'You know √1 and √4. Which one is the better place to start? Predict. Then drag P from 1 to 4 and watch the corner.',
    view: () => load('root', { a: 1, dx: 3.2 }),
  },
  {
    title: 'Is it always a quarter?',
    description: 'At 0, the tangent of sin x crosses the curve. Predict the gap after dx is halved. Then press Halve dx. The old bar is marked in quarters.',
    view: () => load('sine', { take: 1 }),
  },
  {
    title: 'Does a small piece look straight?',
    description: 'The lens enlarges more when dx is smaller, so dx always looks the same length. Predict what happens to the gap in the lens. Then press Halve dx. The dashed outline is the gap before.',
    view: () => load('square', { dx: 1, lens: true }),
  },
];

const minus = (text: string) => text.replace('-', '−');
/** Three significant digits, for a label in the picture. */
const short = (value: number) => (Math.abs(value) < 5e-6 ? '0' : minus(String(Number(value.toPrecision(3)))));
const fixed = (value: number, digits: number) => minus(String(Number(value.toFixed(digits)) || 0));

function explain({ curve: id, a, dx, prev, take, lens, task }: View): string {
  const curve = CURVES[id];
  const { gap, line, x } = measureStep(curve, a, dx);
  const { gone, grow } = takeAway(take);
  if (task) return `The tangent predicts an area of ${short(line)}. The true area is ${short(x * x)}. Which new piece of the square did the tangent miss?`;
  if (prev) {
    const before = measureStep(curve, a, prev).gap;
    const ratio = `The gap went from ${short(Math.abs(before))} to ${short(Math.abs(gap))}.`;
    const times = short(Math.abs(before / gap));
    if (lens && id !== 'sine') return `${ratio} That is ${id === 'square' ? 'a quarter' : `${times} times smaller`}. The lens now enlarges twice as much, so the gap looks ${id === 'square' ? 'half as tall' : `${short(Math.abs(before / gap / 2))} times shorter`}. dx looks as long as before, so the curve looks straighter.`;
    if (id === 'square') return `${ratio} The corner lost half its width and half its height, so it is a quarter of the old one, not a half.`;
    if (Math.abs(before) < 2 * Math.abs(gap)) return `${ratio} It did not get much smaller, because the curve was close to crossing the tangent again at the longer step. Halve dx again.`;
    if (id === 'root') return `${ratio} That is ${times} times smaller. The corner is exactly a quarter of the old one, but the gap on this curve is only close to a quarter.`;
    return a === 0
      ? `${ratio} That is ${times} times smaller, not 4. At 0 the graph of sin x has no bend, so the tangent does even better here than usual.`
      : `${ratio} That is ${times} times smaller. Close to a point where the curve bends, a small enough step gives about 4.`;
  }
  if (gone === 1) {
    const more = grow === 0 ? ' Move the slider further to enlarge the heights.' : '';
    if (id === 'square') return `Only the gap is left. ${lens ? 'It is' : 'Its height is the area of the corner,'} (x − a)², a parabola that starts flat at P. That is why a small step costs so little.${more || (lens ? '' : ' Drag Q and compare.')}`;
    if (id === 'root') return 'The tangent now lies level. The curve hangs below it on both sides, so every tangent estimate of √x is too high. Near P the gap looks like an upside-down parabola.' + more;
    return (a === 0
      ? 'The tangent now lies level. The curve is above it on the left and below it on the right, and stays very close to it near P.'
      : 'The tangent now lies level. Near P the gap looks like a parabola, and it is flat at P.') + more;
  }
  if (take > 0) return `The tangent turns level around P, and dy shrinks. ${lens || id === 'sine' ? '' : 'The strips fade with it. '}The gap keeps its size.`;
  if (lens && id !== 'sine') return 'The lens shows the part of the graph inside the thin frame. Make dx smaller. The run dx keeps its length in the lens. Watch the gap.';
  if (id === 'square') return 'The two strips make dy, the rise of the tangent. The corner is the gap between the tangent and the curve. The tangent counts the strips and leaves out the corner.';
  if (id === 'root') {
    const t = stripWidth(curve, a, dx);
    const side = short(Math.sqrt(a));
    return `Two strips of length ${side} share the extra area ${fixed(dx, 4)}. Each is ${fixed(dx, 4)}\u00a0÷\u00a0(2\u00a0×\u00a0${side}) thick, or ${short(t)}. The side becomes ${fixed(line, 4)}, but this needs area ${fixed(line * line, 4)}. The corner is the area that is missing. The gap is how much too long the side is.${t < 0.1 ? ' Take away the tangent to see how small the gap is.' : ''}`;
  }
  return `The tangent estimates sin ${fixed(x, 2)} as ${fixed(line, 4)}. The lens on the left enlarges the step. Take away the tangent to see the gap alone.`;
}

type Map = (value: number) => number;
interface StepProps {
  curve: Curve;
  a: number;
  dx: number;
  from: number;
  to: number;
  X: Map;
  /** Screen height of the point (x, y). */
  Y: (x: number, y: number) => number;
  /** 1 while the tangent is in the graph, 0 when it has been taken away. */
  keep: number;
  hatch: string;
  clip: string;
  edge: number;
  em: number;
  /** Hides the bar, which gives the answer. */
  task?: boolean;
  /** The gap before "Halve dx", in pixels, upward. */
  old?: number;
}

/** The curve, its tangent at a, and the rise over dx split into dy and the gap. */
function Step({ curve, a, dx, from, to, X, Y, keep, hatch, clip, edge, em, task, old }: StepProps) {
  const { x, fa, slope, dy, gap, line } = measureStep(curve, a, dx);
  const L = (t: number) => fa + slope * (t - a);
  const path = Array.from({ length: 161 }, (_, i) => {
    // √x climbs straight up at 0, so its samples crowd together there.
    const t = from + (to - from) * (curve.id === 'root' ? (i / 160) ** 2 : i / 160);
    return `${i ? 'L' : 'M'}${X(t).toFixed(2)} ${Y(t, curve.f(t)).toFixed(2)}`;
  }).join('');
  const bar = X(x) + 8;
  // A negative gap is taken away from dy, so it hangs beside dy and never covers it.
  const gapX = gap < 0 ? bar + BAR : bar;
  const base = Y(a, fa);
  const top = Y(x, line);
  const end = Y(x, fa + dy + gap);
  const gapText = `gap = ${short(gap)}`;
  // While the tangent leaves, the bar is only a part of dy.
  const dyText = keep === 1 ? `dy = ${short(dy)}` : 'dy';
  const oldX = gapX + BAR + 4;
  const labelX = Math.min((old ? oldX : gapX) + BAR + 6, edge - Math.max(gapText.length, dyText.length) * em * 0.55);
  const dyY = (base + top) / 2 + 4;
  const mid = (top + end) / 2 + 4;
  // The two labels keep their order and at least one line of distance. Without dy, the free side of the tangent has room.
  const gapY = keep > 0 ? (mid <= dyY ? Math.min(mid, dyY - 17) : Math.max(mid, dyY + 17)) : gap < 0 ? top - 9 : top + 18;
  return (
    <>
      <g clipPath={`url(#${clip})`}>
        <path d={path} fill="none" stroke={CURVE} strokeWidth={2.8} />
        <line x1={X(from)} x2={X(to)} y1={Y(from, L(from))} y2={Y(to, L(to))} stroke={LINE} strokeWidth={2.2} />
        <line x1={X(a)} x2={X(x)} y1={base} y2={base} stroke={IN} strokeWidth={3} />
        {!task && (
          <>
            <line x1={X(x)} x2={bar} y1={base} y2={base} stroke={LABEL} strokeDasharray="2 3" />
            <line x1={X(x)} x2={bar} y1={top} y2={top} stroke={LINE} strokeDasharray="2 3" />
            <line x1={X(x)} x2={gapX} y1={end} y2={end} stroke={CURVE} strokeDasharray="2 3" />
            {keep > 0 && <rect x={bar} width={BAR} y={top} height={base - top} fill={PAPER} />}
            {keep > 0 && <rect x={bar} width={BAR} y={top} height={base - top} fill={OUT} fillOpacity={SOLID} stroke={LINE} strokeWidth={2} />}
            {curve.id === 'square' && keep > 0 && <line x1={bar} x2={bar + BAR} y1={(base + top) / 2} y2={(base + top) / 2} stroke={LINE} strokeWidth={2} />}
            <GapRect x={gapX} y={Math.min(top, end)} width={BAR} height={Math.abs(top - end)} hatch={gap < 0 ? hatch : undefined} />
            {old && <rect x={oldX} y={Math.min(top, top - old)} width={BAR} height={Math.abs(old)} fill="none" stroke={INK} strokeWidth={1.3} strokeDasharray={DASH} />}
          </>
        )}
      </g>
      <g fontWeight={700} {...HALO}>
        {X(x) - X(a) > 34 && <text x={(X(a) + X(x)) / 2} y={keep === 0 && gap < 0 ? base - 9 : base + 19} textAnchor="middle" fill={IN}>dx</text>}
        {!task && keep > 0 && <text x={labelX} y={dyY} fill={OUT} opacity={keep}>{dyText}</text>}
        {!task && <text x={labelX} y={gapY} fill={OUT}>{gapText}</text>}
      </g>
    </>
  );
}

/** What the tangent leaves out: pale, with a dashed edge, and hatched when it is negative or missing. */
function GapRect({ hatch, color = OUT, ...rect }: { x: number; y: number; width: number; height: number; hatch?: string; color?: string }) {
  return (
    <>
      <rect {...rect} fill={PAPER} />
      <rect {...rect} fill={hatch ? `url(#${hatch})` : color} fillOpacity={hatch ? 0.6 : 0.2} stroke={INK} strokeWidth={1.3} strokeDasharray={DASH} />
    </>
  );
}

export function LinearApproximationViz() {
  const [view, setView] = useState<View>(PROMPTS[0].view);
  const [active, setActive] = useState<number | null>(0);
  const [width, setWidth] = useState(680);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef<string | null>(null);
  const uid = useId();

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(svgRef.current!);
    return () => observer.disconnect();
  }, []);

  const { a, dx, prev, take, task } = view;
  const { gone, grow } = takeAway(take);
  const keep = 1 - gone;
  const curve = CURVES[view.curve];
  const root = curve.id === 'root';
  const lens = view.lens || curve.id === 'sine';
  const { x, fa, slope, dy, rise, gap, line } = measureStep(curve, a, dx);

  // The square (or the lens) stands beside the graph, or above it on a phone.
  const wide = width >= 560;
  const font = wide ? 13 : 11.5;
  const top = 38;
  const left = 16;
  const slotW = wide ? width * 0.47 - left : width - 32;
  const floor = wide ? 392 : top + slotW * 0.86;
  const graphLeft = wide ? width * 0.47 + 34 : 28;
  // Room for the labels of the bar when Q is at the right end.
  const graphRight = width - 118;
  const graphTop = wide ? top : floor + 82;
  const graphFloor = wide ? floor : graphTop + 270;
  const height = graphFloor + (wide ? 50 : 28);

  // On √x the square's side is the graph's height, so both use one scale and level lines join them.
  const biggest = root ? 3.12 : 2.32;
  const unit = Math.min(slotW / biggest, (floor - top) / biggest);
  const bx = (value: number) => left + value * unit;
  const by = (value: number) => floor - value * unit;

  const { xMin, xMax, yMin, yMax } = curve.view;
  const unitX = (graphRight - graphLeft) / (xMax - xMin);
  const unitY = root && wide ? unit : (graphFloor - graphTop) / (yMax - yMin);
  const X = (t: number) => graphLeft + (t - xMin) * unitX;
  const rest = graphTop + curve.rest * (graphFloor - graphTop);
  const room = curve.id === 'square' ? rest - graphTop : graphFloor - rest;
  // The tangent tilts around P until it is level. Then P slides to its resting height while the heights grow.
  const atP = graphFloor - (fa - yMin) * unitY;
  const heightP = atP + (rest - atP) * grow;
  // Above ×200 the top of the leftover parabola would look like a needle, and a tiny gap would look big.
  const zoom = clamp((0.8 * room) / (Math.max(view.gapMax, 1e-9) * unitY), 1, 200) ** grow;
  const Y = (t: number, y: number) => heightP - (y - fa - gone * slope * (t - a)) * unitY * zoom;

  // The lens is a plain enlargement of the graph around P. Its scale is a constant divided by dx, and every step from a fits.
  const { low, high } = reach(curve, a);
  const lensRun = Math.min(slotW * 0.4, ((floor - top) * 0.78 * unitX) / ((high - low) * unitY));
  const power = lensRun / (dx * unitX);
  const lensX0 = left + slotW * 0.14;
  const lensY0 = (top + floor) / 2 + ((high + low) / 2) * (lensRun / unitX) * unitY;
  const lx = (t: number) => lensX0 + (t - a) * unitX * power;
  const ly = (_: number, y: number) => lensY0 - (y - fa) * unitY * power;
  const lensFrame = { x: X(a) - (lensX0 - left) / power, y: Y(a, fa) - (lensY0 - top) / power, width: slotW / power, height: (floor - top) / power };

  const change = (next: Partial<View>) => {
    setView((old) => {
      const to = { ...old, prev: undefined, task: false, ...next };
      const size = Math.max(...[to.dx, to.prev ?? to.dx].map((step) => Math.abs(measureStep(CURVES[to.curve], to.a, step).gap)));
      return { ...to, gapMax: takeAway(old.take).grow === 0 ? size : Math.max(old.gapMax, size) };
    });
  };
  const round = (value: number) => Math.round(value * 100) / 100;
  const moveA = (to: number) => change(moveAnchor(curve, a, dx, round(to)));
  const moveDx = (to: number) => change({ dx: clampStep(curve, a, round(to)) });

  const drag = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const [where, point] = dragging.current!.split('-');
    let to = (event.clientX - rect.left - graphLeft) / unitX + xMin;
    if (where === 'box') {
      const side = Math.max(0, point === 'p' ? floor - (event.clientY - rect.top) : event.clientX - rect.left - left) / unit;
      to = root ? side * side : side;
    }
    // One pixel is more than 0.01 here, so a drag must be able to land on 4 and 4.2.
    if (root) to = Math.round(to * 20) / 20;
    if (point === 'p') moveA(to);
    else moveDx(to - a);
  };
  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    const target = (event.target as Element).closest('[data-drag]')?.getAttribute('data-drag');
    if (!target) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragging.current = target;
    drag(event);
  };

  // The square before the step, its two strips and the corner between them.
  const side = root ? fa : a;
  const strip = stripWidth(curve, a, dx);
  const old = prev ? stripWidth(curve, a, prev) : 0;
  const strips = [
    { x: bx(0), y: by(side + strip), width: side * unit, height: strip * unit },
    { x: bx(side), y: by(side), width: strip * unit, height: side * unit },
  ];
  const corner = { x: bx(side), y: by(side + strip), width: strip * unit, height: strip * unit };
  const inside = (rect: typeof corner, lines: string[], color: string) =>
    lines.every((text) => text.length * font * 0.58 + 6 <= rect.width) && rect.height > font * (lines.length * 1.2 + 0.4) ? (
      <text textAnchor="middle" fontWeight={700} fill={color} {...HALO}>
        {lines.map((text, i) => (
          <tspan key={text} x={rect.x + rect.width / 2} y={rect.y + rect.height / 2 + font * (0.35 + 1.25 * (i - (lines.length - 1) / 2))}>{text}</tspan>
        ))}
      </text>
    ) : null;
  const pieceColor = root ? IN : OUT;

  const prevGap = prev ? measureStep(curve, a, prev).gap : 0;
  // The curve as the lens showed it before the step was halved.
  const oldPower = lensRun / ((prev ?? dx) * unitX);
  const oldTrace = Array.from({ length: 81 }, (_, i) => {
    const t = Math.max(root ? 0 : -9, a + (left + (i / 80) * slotW - lensX0) / (unitX * oldPower));
    return `${i ? 'L' : 'M'}${(lensX0 + (t - a) * unitX * oldPower).toFixed(2)} ${(lensY0 - (curve.f(t) - fa) * unitY * oldPower).toFixed(2)}`;
  }).join('');
  const sideText = `${root ? '√a' : 'a'} = ${short(side)}`;
  const sideWidth = sideText.length * font * 0.55;
  const sideX = Math.max(left, bx(side / 2) - sideWidth / 2);
  const gridY = (t: number) => graphFloor - (t - yMin) * unitY;
  const progress = `${Math.round(gone * 100)}%${grow > 0 ? `, ×${short(zoom)}` : ''}`;
  const digits = Math.abs(gap) < 0.001 ? 6 : 4;
  const parts = [rise, dy, Math.abs(gap)].map((value) => Number(value.toFixed(digits)));
  const equals = Math.abs(parts[1] + Math.sign(gap) * parts[2] - parts[0]) < 1e-9 ? '=' : '≈';
  const input = fixed(x, 4);
  const name = root ? `√${input}` : curve.id === 'sine' ? `sin ${input}` : `${input}²`;

  // On the square, the handles sit on the edges, so that they never cover a small corner.
  const handles = [
    ...(lens ? [] : [
      ['box-p', bx(side * 0.2), by(side), CURVE],
      ['box-q', bx(root ? curve.f(x) : x), by(side * 0.2), NOW],
    ] as const),
    ['graph-p', X(a), Y(a, fa), CURVE],
    ['graph-q', X(x), Y(x, curve.f(x)), NOW],
  ] as const;

  return (
    // The font draws "2x" as "2×" unless its contextual alternates are off.
    <div className="viz-workspace" style={{ fontFeatureSettings: '"calt" 0' }}>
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
                  setView(load(item.id, { take, lens: view.lens }));
                  setActive(null);
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="preset-pills">
            {curve.id !== 'sine' && (
              <button type="button" className={`btn btn-sm ${lens ? 'is-selected' : ''}`} aria-pressed={lens} onClick={() => change({ lens: !lens, prev })}>
                Lens
              </button>
            )}
            <button type="button" className="btn btn-sm btn-primary" disabled={dx / 2 < DX_MIN} onClick={() => change({ dx: dx / 2, prev: dx })}>
              Halve dx
            </button>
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
            aria-label={`The curve ${curve.label} and its tangent at a = ${fixed(a, 2)}. Over a step dx = ${fixed(dx, 4)} the tangent changes by ${short(dy)} and the curve by ${short(rise)}. The gap is ${short(gap)}.`}
          >
            <defs>
              {[OUT, IN].map((color, i) => (
                <pattern key={color} id={`${uid}-h${i}`} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <line x1={0} x2={0} y1={0} y2={6} stroke={color} strokeWidth={2.2} />
                </pattern>
              ))}
              <clipPath id={`${uid}-graph`}>
                <rect x={graphLeft} y={graphTop - 8} width={width - graphLeft} height={graphFloor - graphTop + 8} />
              </clipPath>
              <clipPath id={`${uid}-lens`}>
                <rect x={left} y={top} width={slotW} height={floor - top} rx={12} />
              </clipPath>
            </defs>

            <g fontWeight={600} fill={INK}>
              <text x={left} y={21}>{lens ? `lens at P, scale ×${short(power)}` : root ? 'area = x, side = √x' : 'side = x, area = x²'}</text>
              <text x={graphLeft} y={graphTop - 17}>{take === 0 ? `y = ${curve.label}` : `${curve.label} − ${gone === 1 ? '' : 'part of the '}tangent`}{Math.abs(zoom - 1) > 0.05 && `, heights ×${short(zoom)}`}</text>
            </g>

            {lens ? (
              <>
                <rect x={left} y={top} width={slotW} height={floor - top} rx={12} fill="none" stroke={LABEL} strokeWidth={1.6} />
                <Step curve={curve} a={a} dx={dx} from={Math.max(root ? 0 : -9, a - (lensX0 - left) / (unitX * power))} to={a + (left + slotW - lensX0) / (unitX * power)} X={lx} Y={ly} keep={1} hatch={`${uid}-h0`} clip={`${uid}-lens`} edge={left + slotW - 4} em={font} old={prev && prevGap * unitY * oldPower} />
                <g clipPath={`url(#${uid}-lens)`}>
                  {prev && <path d={oldTrace} fill="none" stroke={CURVE} strokeWidth={1.6} strokeDasharray={DASH} opacity={0.55} />}
                  <circle cx={lensX0} cy={lensY0} r={5} fill={CURVE} />
                  <circle cx={lx(x)} cy={ly(x, curve.f(x))} r={5} fill={NOW} />
                </g>
              </>
            ) : (
              <>
                {root && wide && take === 0 && (
                  <g strokeDasharray="2 4" strokeWidth={1.5}>
                    <line x1={bx(side)} x2={X(a)} y1={by(side)} y2={by(side)} stroke={CURVE} />
                    <line x1={bx(line)} x2={X(x)} y1={by(line)} y2={by(line)} stroke={LINE} />
                    <line x1={bx(curve.f(x))} x2={X(x)} y1={by(curve.f(x))} y2={by(curve.f(x))} stroke={CURVE} />
                  </g>
                )}
                {/* The base and the strips belong to the tangent, so they leave with it. */}
                <g strokeWidth={2} strokeOpacity={0.3 + 0.7 * keep}>
                  <rect x={bx(0)} y={by(side)} width={side * unit} height={side * unit} fill={root ? IN : CURVE} fillOpacity={0.1 * keep} stroke={CURVE} />
                  {(task ? [...strips, corner] : strips).map((rect, i) => <rect key={i} {...rect} fill={pieceColor} fillOpacity={SOLID * keep} stroke={LINE} />)}
                </g>
                {!task && <GapRect {...corner} color={pieceColor} hatch={root ? `${uid}-h1` : undefined} />}
                {prev && (
                  <g fill="none" stroke={INK} strokeWidth={1.3} strokeDasharray={DASH}>
                    <rect x={bx(side)} y={by(side + old)} width={old * unit} height={old * unit} />
                    <path d={`M${bx(side + old / 2)} ${by(side)}V${by(side + old)}M${bx(side)} ${by(side + old / 2)}H${bx(side + old)}`} />
                  </g>
                )}
                {root && <rect x={bx(0)} y={by(curve.f(x))} width={curve.f(x) * unit} height={curve.f(x) * unit} fill="none" stroke={CURVE} strokeWidth={2} />}
                {root && (
                  <>
                    <GapRect x={bx(line) + 8} y={by(line)} width={BAR} height={(line - curve.f(x)) * unit} hatch={`${uid}-h0`} />
                    <text x={bx(line) + 8 + BAR} y={by(line) - 8} textAnchor="end" fontWeight={700} fill={OUT} {...HALO}>gap = {short(gap)}</text>
                  </>
                )}
                <g opacity={keep}>
                  {/* The label stays clear of P, which sits on the top edge. */}
                  {inside({ ...corner, x: bx(0), y: by(side) + 12, width: side * unit, height: side * unit - 12 }, ['area', short(side * side)], root ? IN : CURVE)}
                  {strips.map((rect, i) => <g key={i}>{inside(rect, [short(side * strip)], pieceColor)}</g>)}
                </g>
                {inside(corner, task ? [short(strip * strip)] : [root ? 'missing' : 'corner', short(strip * strip)], task ? pieceColor : INK)}
                <g fontWeight={700} strokeWidth={3}>
                  <line x1={bx(0)} x2={bx(side)} y1={floor + 9} y2={floor + 9} stroke={root ? OUT : IN} />
                  <line x1={bx(side)} x2={bx(side + strip)} y1={floor + 9} y2={floor + 9} stroke={root ? LINE : IN} strokeWidth={6} />
                  <text x={sideX} y={floor + 27} fill={root ? OUT : IN}>{sideText}</text>
                  <text x={Math.max(bx(side) + 2, sideX + sideWidth + 12)} y={floor + 27} fill={root ? OUT : IN}>{root ? `dy = ${short(dy)}` : `dx = ${short(dx)}`}</text>
                </g>
              </>
            )}

            {/* The graph */}
            <g clipPath={`url(#${uid}-graph)`}>
              <g stroke="var(--math-grid-major)">
                {buildTicks(xMin, xMax, 1).map((t) => <line key={t} x1={X(t)} x2={X(t)} y1={graphTop} y2={graphFloor} />)}
                <g opacity={keep}>
                  {buildTicks(yMin, yMax, 1).map((t) => <line key={t} x1={graphLeft} x2={graphRight} y1={gridY(t)} y2={gridY(t)} stroke={t === 0 ? 'var(--math-axis)' : undefined} />)}
                </g>
              </g>
              {lens && take === 0 && <rect {...lensFrame} fill="none" stroke={LABEL} strokeWidth={1.3} rx={3} />}
            </g>
            <g fill={LABEL} fontSize={font - 1}>
              {buildTicks(xMin, xMax, 1).map((t) => <text key={t} x={X(t)} y={graphFloor + 17} textAnchor="middle">{fixed(t, 0)}</text>)}
              {take === 0 && buildTicks(yMin, yMax, 1).map((t) => t !== 0 && <text key={t} x={graphLeft - 6} y={gridY(t) + 4} textAnchor="end" {...HALO}>{fixed(t, 0)}</text>)}
              <text x={graphRight + 8} y={graphFloor + 17}>x</text>
            </g>
            <line x1={X(x)} x2={X(x)} y1={Y(x, curve.f(x))} y2={graphFloor} stroke={NOW} strokeDasharray="2 4" />
            <Step curve={curve} a={a} dx={dx} from={xMin} to={xMax} X={X} Y={Y} keep={keep} hatch={`${uid}-h0`} clip={`${uid}-graph`} edge={width - 4} em={font} task={task} />
            {prev && gone === 1 && (
              <g stroke={INK} strokeWidth={1.2} strokeDasharray={DASH}>
                {/* The old bar, in quarters */}
                {[0, 1, 2, 3].map((i) => {
                  const quarter = (prevGap * unitY * zoom) / 4;
                  return <rect key={i} x={X(a + prev) + 8} width={BAR} y={heightP - Math.max(i * quarter, (i + 1) * quarter)} height={Math.abs(quarter)} fill={OUT} fillOpacity={0.08} />;
                })}
                <line x1={X(x) + 8 + BAR * (gap < 0 ? 2 : 1)} x2={X(a + prev) + 8} y1={Y(x, curve.f(x))} y2={Y(x, curve.f(x))} stroke={OUT} />
              </g>
            )}

            {handles.map(([id, cx, cy, color]) => (
              <g key={id} data-drag={id} style={{ cursor: id === 'box-p' ? 'ns-resize' : 'ew-resize', touchAction: 'none' }}>
                <circle cx={cx} cy={cy} r={18} fill="transparent" />
                <circle cx={cx} cy={cy} r={id.endsWith('p') ? 10 : 9} fill={color} stroke="var(--math-handle-ring)" strokeWidth={2} />
                <text x={cx} y={cy + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--math-handle-label)">{id.slice(-1).toUpperCase()}</text>
              </g>
            ))}
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item"><i className="legend-swatch" style={{ background: CURVE }} /> curve</span>
          <span className="legend-item"><i className="legend-swatch" style={{ background: LINE }} /> tangent at P</span>
          <span>
            Drag P or Q{lens ? '' : ' in either picture'}. {root && 'Q stays where it is when you move P. '}
            {root ? 'Hatched means missing, or taken away from dy.' : curve.id === 'sine' ? 'A hatched gap is taken away from dy.' : !task && !lens && 'The same shade is the same amount: the strips are dy, and the corner is the gap.'}
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Take away the tangent</span>
              <span className="mono-val">{progress}</span>
            </div>
            <input className="range-slider" type="range" min={0} max={1} step={0.02} value={take} aria-valuetext={progress} onChange={(e) => change({ take: Number(e.target.value), prev })} />
          </label>
          <label className="control-field">
            <div className="control-label-row">
              <span>Step dx</span>
              <span className="mono-val">{fixed(dx, 4)}</span>
            </div>
            <input className="range-slider" type="range" min={DX_MIN} max={Math.min(curve.dxMax, curve.xMax - a)} step={0.01} value={dx} onChange={(e) => moveDx(Number(e.target.value))} />
          </label>
          <label className="control-field">
            <div className="control-label-row">
              <span>Anchor a</span>
              <span className="mono-val">{fixed(a, 2)}</span>
            </div>
            <input className="range-slider" type="range" min={curve.aMin} max={curve.aMax} step={0.01} value={a} onChange={(e) => moveA(Number(e.target.value))} />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">What the Tangent Leaves Out</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row" style={{ flexWrap: 'wrap' }}>
            <span>Δy = dy + gap</span>
            <span>{task ? '?' : <>{minus(String(parts[0]))} {equals} <b style={{ color: OUT }}>{minus(String(parts[1]))}</b> {gap < 0 ? '−' : '+'} {parts[2]}</>}</span>
          </div>
          <div className="readout-row" style={{ flexWrap: 'wrap' }}>
            <MathTex tex={String.raw`f(a) + f'(a)\,dx`} />
            <b style={{ color: LINE }}>{fixed(line, digits)}</b>
          </div>
          <div className="readout-row" style={{ flexWrap: 'wrap' }}>
            <span>True value of {name}</span>
            <b style={{ color: CURVE }}>{fixed(curve.f(x), digits)}</b>
          </div>
        </div>

        <div className="insight-callout" aria-live="polite">{explain(view)}</div>

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>Predict, then drag</h3>
          <div className="prompt-list">
            {PROMPTS.map((item, i) => (
              <button
                key={item.title}
                type="button"
                className={`prompt-card ${active === i ? 'is-active' : ''}`}
                style={{ fontFeatureSettings: 'inherit' }}
                onClick={() => {
                  setView(item.view());
                  setActive(i);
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

export default LinearApproximationViz;
