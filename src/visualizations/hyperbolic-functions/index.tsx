import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import { T_MAX, T_STEP, besideAxis, clampT, cuts, onSheet, sector, sheetToT, turnSheet, type Point2D } from './math';

const EXP = 'var(--math-curve)';
const COSH = 'var(--math-secant)';
const SINH = 'var(--math-area)';
const SLOPE = 'var(--math-tangent)';
const MOVING = 'var(--math-parameter)';
const GUESS = 'var(--math-axis)';
const LABEL = 'var(--math-axis-label)';
const GRID = 'var(--math-grid-major)';
const RING = { stroke: 'var(--math-handle-ring)', strokeWidth: 2 };
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 5, strokeLinejoin: 'round' } as const;

/** The part of the plane in the rod view. The tangent ends at t = 2.6, and its labels need room after it. */
const ROD_T = [-1.8, 3.3];
const ROD_Y = [-2.6, 5.2];
const GUESS_RANGE = [0, 5] as const;
const FIT_RANGE = [0.3, 0.8] as const;
/** Not on the grid of the ?, so it also tells that the student has not moved it. */
const GUESS_START = Math.cosh(0.8);
const CLOSE = 0.1;
/** The chain and the rise beside it are marked at equal lengths. */
const LINK = 0.25;

interface View {
  mode: 'rod' | 'sheet' | 'chain';
  t: number;
  /** The part of cosh and sinh that the rod has drawn. */
  lo: number;
  hi: number;
  coshSlope: boolean;
  sinhSlope: boolean;
  /** Where the tangent to cosh will be at t + 1. */
  guess: number | null;
  /** The answer to the current question is visible. */
  shown: boolean;
  /** 0: the sheet with uv = 1. 1: the hyperbola x² − y² = 1. */
  turn: number;
  /** Shaded: the region beside the old axis, or the sector from the origin. */
  area: 'beside' | 'sector' | null;
  circle: boolean;
  tanh: boolean;
  /** The parabola 1 + fit·x². */
  fit: number | null;
  length: boolean;
}

const START: View = {
  mode: 'rod', t: 1.2, lo: 0, hi: 1.2, coshSlope: false, sinhSlope: false, guess: null, shown: true,
  turn: 0, area: null, circle: false, tanh: false, fit: null, length: false,
};
const open = (next: Partial<View>): View => ({ ...START, ...next });

const PROMPTS: Array<{ title: string; description: string; view: View }> = [
  {
    title: 'How low does the middle go?',
    description: 'The rod joins eᵗ and e⁻ᵗ. Drag it to the left, through 0 and beyond. What do its middle and half of its length draw?',
    view: open({}),
  },
  {
    title: 'What is the slope of cosh?',
    description: 'The slope of cosine is −sine. Is the slope of cosh −sinh? Drag the ? to the height that the tangent reaches one step to the right. Then show the tangent.',
    view: open({ t: 0.8, lo: 0.8, hi: 0.8, guess: GUESS_START, shown: false }),
  },
  {
    title: 'Turn 1/x into a hyperbola',
    description: 'One coordinate of P is eᵗ and the other is e⁻ᵗ, so their product is 1. Turn the sheet by the handle at the end of its axis. What does P read on the new axes?',
    view: open({ mode: 'sheet', t: 0.7 }),
  },
  {
    title: 'Swap the region for a sector',
    description: 'The shaded region has area t, as in the definition of ln. Will the dashed sector from the origin be larger, smaller or the same? Press Sector to see. Then turn the sheet.',
    view: open({ mode: 'sheet', t: 1, area: 'beside' }),
  },
  {
    title: 'Which sector is larger?',
    description: 'The same t moves a point on the hyperbola and a point on the unit circle. Compare the two shaded sectors by eye. Then show the areas.',
    view: open({ mode: 'sheet', t: 1.4, turn: 1, area: 'sector', circle: true, shown: false }),
  },
  {
    title: 'How high can the line meet the wall?',
    description: 'The line from the origin to P crosses a wall at x = 1. Drag P upward. Does the crossing ever pass height 1?',
    view: open({ mode: 'sheet', t: 1, turn: 1, tanh: true }),
  },
  {
    title: 'Is a hanging chain a parabola?',
    description: 'The solid curve is a hanging chain. Drag the end of the dashed parabola until it covers the chain everywhere.',
    view: open({ mode: 'chain', t: 0.8, fit: 0.4, shown: false }),
  },
  {
    title: 'How steep is the chain?',
    description: 'Drag P up the chain. Compare the length of chain from the lowest point with the rise of the tangent.',
    view: open({ mode: 'chain', t: 1.2, length: true }),
  },
];

/** From this |t| the line to P is close enough to the old axis to explain the limit of tanh. */
const FAR = 1.4;
const missAt = (fit: number) => 1 + fit * T_MAX ** 2 - Math.cosh(T_MAX);
const fitsEnds = (fit: number) => Math.abs(missAt(fit)) < 0.03;
const fitsBottom = (fit: number) => Math.abs(fit - 0.5) < 0.011;

const num = (value: number, digits = 2) => formatNum(value, digits).replace('-', '−');

function explain({ mode, t, lo, hi, coshSlope, sinhSlope, guess, shown, turn, area: region, circle, tanh, fit, length }: View): string {
  const [up, down, c, s] = [Math.exp(t), Math.exp(-t), Math.cosh(t), Math.sinh(t)];
  if (mode === 'rod') {
    if (!shown) return `At t = ${num(t)} the middle of the rod is at ${num(c)}. In the next step, will it go up or down? The eᵗ end rises and the e⁻ᵗ end falls. Which one is faster here? Set the ?, then show the tangent.`;
    if (coshSlope) {
      const verdict = guess === null ? '' : Math.abs(guess - up) < CLOSE ? 'Your guess fits. ' : `Your guess was ${num(guess)}. ${Math.abs(guess - down) < CLOSE ? 'That is the slope −sinh t, copied from cosine. ' : ''}`;
      const cosh = `${verdict}The eᵗ end changes at ${num(up)} and the e⁻ᵗ end at ${num(-down)} per unit of t. The middle changes at half of their sum, ${num(s)}. The slope is sinh t itself, not −sinh t.`;
      return sinhSlope ? `Both tangents reach the same point, at height eᵗ = ${num(up)}. From cosh t the rise is sinh t. From sinh t the rise is cosh t. So each is the slope of the other.` : `${cosh} The tangent reaches the level of the eᵗ end.`;
    }
    if (sinhSlope) {
      const reason = Math.abs(t) < 0.005 ? 'The ends meet here and then separate. sinh t passes through 0 at half of 1 + 1, which is cosh 0 = 1.'
        : t < 0 ? `The ends move toward each other, so the negative half gets shorter. sinh t rises toward 0 at half of ${num(up)} + ${num(down)}, which is cosh t = ${num(c)}.`
        : `Half of the gap grows at half of ${num(up)} + ${num(down)}, because the ends move apart. This is cosh t = ${num(c)}.`;
      return `${reason} Read the triangle sideways: for each unit of height, t changes by 1/cosh t = ${num(1 / c)}. This is the slope of the inverse, sinh⁻¹, at the height ${num(s)}.`;
    }
    if (Math.abs(t) < 0.005) return 'At t = 0 the ends meet at 1. The rod has no length, so sinh 0 = 0 and cosh 0 = 1. The middle never goes lower than this.';
    if (t < 0) return `The ends have changed places. The middle is at ${num(c)}, the same as at t = ${num(-t)}. The half from the middle to eᵗ now points down. Move it to the axis: its end is at sinh t = ${num(s)}.`;
    return `The ends are at ${num(up)} and ${num(down)}. The middle is at ${num(c)}: this height is cosh t. The green half is ${num(s)} long. Move this half down to the axis: its end draws sinh.${lo > -0.3 && hi < T_MAX ? ' Drag the rod to draw both curves.' : ''}`;
  }
  if (mode === 'sheet') {
    const size = Math.abs(t);
    if (tanh) {
      const height = `The line rises ${num(s)} over ${num(c)}, so it meets the wall at height ${num(Math.tanh(t), 3)}. This height is tanh t.`;
      return size < FAR ? `${height} Drag P farther along the curve and watch the crossing.` : `${height} P is always between the two old axes, and these cross the wall at 1 and −1. The line comes nearer to them but never reaches them.`;
    }
    if (circle && !shown) {
      if (t === 0) return 'At t = 0 both points are on the horizontal axis and both sectors are empty. Drag P to open them.';
      return `Both points started on the horizontal axis at t = 0. Now t = ${num(t)}. ${size < 0.9 ? 'Compare the two sectors by eye. With a larger t their shapes differ more.' : 'One sector is long and thin. The other is short and wide.'}`;
    }
    if (circle) return `Both areas are ${t < 0 ? '|t|/2' : 't/2'} = ${num(size / 2)}. Each full slice is one step of ${T_STEP} in t and has area ${num(T_STEP / 2, 1)} in both pictures. The legs match too: cosh t and sinh t on the hyperbola, cos t and sin t on the circle. The circle closes after 2π, but the hyperbola never closes.`;
    if (turn > 0 && turn < 1) return 'The sheet turns by 45° and shrinks by √2. The shrink puts the lowest x of the curve at 1, as on the unit circle. The old axes and their rulers move with the sheet, so P still reads eᵗ and e⁻ᵗ on them.';
    if (turn === 1 && region) return `The shrink by √2 divided every area by 2, so the ${region === 'sector' ? 'sector' : 'shaded region'} now has area ${t < 0 ? '|t|/2' : 't/2'} = ${num(size / 2)}.${region === 'sector' ? ' Press Circle to put a sector of the unit circle beside it.' : ''}`;
    if (turn === 1) return `Go eᵗ along the first ruler: this moves ½eᵗ = ${num(up / 2)} across and the same up. Then go e⁻ᵗ along the dashed path: ½e⁻ᵗ = ${num(down / 2)} more across and the same down. So P is at the sum, cosh t, and the difference, sinh t. These are the rod's middle and half of its gap. The product eᵗ · e⁻ᵗ = 1 becomes (x + y)(x − y) = x² − y² = 1.`;
    if (region && t === 0) return 'At t = 0 the region is empty. Drag P to open it.';
    if (region === 'sector') return `The area is still ${num(size)}. The dashed outline is the old region. The triangle marked +½ was added and the grey triangle marked −½ was removed. Each has base times height equal to 1, because uv = 1, so each has area ½. Now turn the sheet.`;
    if (region) return `The shaded region beside the vertical axis is between the heights 1 and eᵗ = ${num(up)}. Its area is ${t < 0 ? '|t|' : 't'} = ${num(size)}, as in the definition of ln. Press Sector to replace it.`;
    return `P is ${num(down)} across and ${num(up)} up, and the product is 1. This is the curve 1/x. Turn the sheet to read P on new axes.`;
  }
  const end = Math.abs(s);
  if (length && t === 0) return 'At the lowest point the length is 0 and the tangent is level, so the slope is 0. Drag P up the chain.';
  if (length) return `The chain from the lowest point to P is ${num(end)} long, and the tangent at P ${t < 0 ? 'falls' : 'rises'} ${num(end)} over a run of 1. The chain at P must hold the weight of this piece. The sideways pull is the same everywhere, and in this picture it equals the weight of 1 unit of chain. So the slope is ${t < 0 ? `minus the length: sinh x = ${num(s)}` : 'the length: sinh x'}.`;
  if (fit !== null) {
    const miss = missAt(fit);
    if (fitsBottom(fit)) return `The parabola fits near the lowest point, where a = ½ is best. At x = ${T_MAX} it is ${num(-miss)} too low. A chain gets steeper faster than a parabola. Its curve is cosh x.`;
    if (fitsEnds(fit)) return `The ends fit now. Look between them: at x = 1 the parabola is at ${num(1 + fit)} and the chain is at ${num(Math.cosh(1))}. No parabola covers the chain. Its curve is cosh x.`;
    return `At x = ${T_MAX} the parabola is ${num(Math.abs(miss))} too ${miss > 0 ? 'high' : 'low'}. Try to fit the ends, then try to fit the bottom.`;
  }
  return `At x = ${num(t)} the chain has height cosh ${num(t)} = ${num(c)}: the middle between eˣ and e⁻ˣ.`;
}

export function HyperbolicFunctionsViz() {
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

  const { mode, t, lo, hi, coshSlope, sinhSlope, guess, shown, turn, area: region, circle, tanh, fit, length } = view;
  const [up, down, c, s] = [Math.exp(t), Math.exp(-t), Math.cosh(t), Math.sinh(t)];
  const negative = t < 0;
  const phone = width < 480;
  const font = phone ? 11 : 13;
  const hatch = `url(#${uid}-hatch)`;
  const gone = `url(#${uid}-gone)`;

  const load = (next: View, prompt: number | null = null) => {
    setView(next);
    setActive(prompt);
  };
  const change = (next: Partial<View>) => setView((prev) => ({ ...prev, ...next }));
  const setT = (value: number) =>
    setView((prev) => {
      const next = clampT(Math.round(value * 50) / 50);
      // An answered guess belongs to the old t. Before the answer, the drawn curve would give it away.
      return { ...prev, t: next, lo: prev.shown ? Math.min(prev.lo, next) : next, hi: prev.shown ? Math.max(prev.hi, next) : next, guess: prev.shown ? null : prev.guess };
    });
  const setTurn = (value: number) => change({ turn: clamp(value > 0.97 ? 1 : value < 0.03 ? 0 : value, 0, 1), ...(value <= 0.97 && { circle: false, tanh: false, shown: true }) });
  const setGuess = (value: number) => change({ guess: clamp(Math.round(value * 20) / 20, ...GUESS_RANGE) });
  const setFit = (value: number) =>
    setView((prev) => {
      const next = clamp(Math.round(value * 100) / 100, ...FIT_RANGE);
      return { ...prev, fit: next, shown: prev.shown || fitsEnds(next) || fitsBottom(next) };
    });

  // Rod view
  const rodUnit = phone ? 44 : 58;
  const rodLeft = phone ? 22 : 30;
  const rodT = (width - rodLeft - 8) / (ROD_T[1] - ROD_T[0]);
  const rx = (x: number) => rodLeft + (x - ROD_T[0]) * rodT;
  const ry = (y: number) => 12 + (ROD_Y[1] - y) * rodUnit;

  // Sheet view: a plane, and beside it the height of P against t (or the circle) with the same vertical scale
  const planeLeft = phone ? 42 : 60;
  const sideSpan = phone ? 2.3 : 3.5;
  const unit = Math.min(74, (width - planeLeft - 14) / (5.35 + sideSpan));
  const originAt = (at: number) => 16 + (5.55 - 2.75 * at) * unit;
  const originY = originAt(turn);
  const px = (x: number) => planeLeft + x * unit;
  const py = (y: number) => originY - y * unit;
  const planeEnd = px(5.25);
  const sideCenter = width - 8 - (sideSpan / 2) * unit;
  const sideT = (sideSpan / 3.5) * unit;
  const gx = (x: number) => sideCenter + x * sideT;

  // Chain view, with room for a label beside both ends
  const chainUnit = Math.min(160, (width - 44) / 3.7);
  const cx = (x: number) => width / 2 + 4 + x * chainUnit;
  const cy = (y: number) => 14 + (2.85 - y) * chainUnit;

  const total = mode === 'rod' ? ry(ROD_Y[0]) + 40 : mode === 'sheet' ? 16 + 5.6 * unit + 36 : cy(0) + 26;

  const drag = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const [x, y] = [event.clientX - rect.left, event.clientY - rect.top];
    const target = dragging.current;
    if (target === 'rod') setT((x - rodLeft) / rodT + ROD_T[0]);
    else if (target === 'guess') setGuess(ROD_Y[1] - (y - 12) / rodUnit);
    else if (target === 'point') setT(sheetToT({ x: (x - planeLeft) / unit, y: (originY - y) / unit }, turn));
    else if (target === 'turn') {
      // The origin moves while the sheet turns, so take the turn that puts the handle nearest to the pointer.
      const miss = (at: number) => { const q = turnSheet({ x: 0, y: 5.4 }, at); return Math.hypot(px(q.x) - x, originAt(at) - q.y * unit - y); };
      setTurn(Array.from({ length: 101 }, (_, i) => i / 100).reduce((best, at) => (miss(at) < miss(best) ? at : best)));
    }
    else if (target === 'time') setT((x - sideCenter) / sideT);
    else if (target === 'angle') setT(Math.atan2(originY - y, x - sideCenter));
    else if (target === 'chain') setT((x - width / 2 - 4) / chainUnit);
    else if (target === 'fit') setFit((2.85 - (y - 14) / chainUnit - 1) / T_MAX ** 2);
  };
  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    const target = (event.target as Element).closest('[data-drag]')?.getAttribute('data-drag');
    if (!target) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragging.current = target;
    drag(event);
  };

  const plot = (fn: (x: number) => number, x0: number, x1: number, sx: (x: number) => number, sy: (y: number) => number) =>
    Array.from({ length: 81 }, (_, i) => {
      const x = x0 + ((x1 - x0) * i) / 80;
      return `${i ? 'L' : 'M'}${sx(x).toFixed(2)} ${sy(fn(x)).toFixed(2)}`;
    }).join('');
  const bar = (x: number, y0: number, y1: number, color: string, w = 10, hatched = false) => (
    <rect x={x - w / 2} y={Math.min(y0, y1)} width={w} height={Math.abs(y1 - y0)} fill={hatched ? hatch : color} fillOpacity={hatched ? 1 : 0.45} stroke={color} strokeWidth={1.5} />
  );
  const knob = (x: number, y: number, text = '') => (
    <>
      <circle cx={x} cy={y} r={20} fill="transparent" />
      <circle cx={x} cy={y} r={9} fill={MOVING} {...RING} />
      <text x={x} y={y + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--math-handle-label)">{text}</text>
    </>
  );
  /** Moves the labels of one column apart, from the top down. */
  const spread = (labels: Array<{ y: number; text: string; color: string }>) => {
    const sorted = [...labels].sort((a, b) => a.y - b.y);
    const gap = font + 4;
    sorted.forEach((label, i) => { if (i) label.y = Math.max(label.y, sorted[i - 1].y + gap); });
    return sorted;
  };

  const rod = () => {
    const tip = t + 1;
    const right = rx(t) - rodLeft < (phone ? 76 : 98);
    const slopes = coshSlope || sinhSlope;
    const verdictX = Math.min(rx(tip) + 52, width - 18);
    const copy = rx(t) + (phone ? 17 : 22);
    // The name of sinh stands beside the copy when the space there is free.
    const beside = !right && !slopes && guess === null && width - copy > (phone ? 88 : 105);
    // On a phone the names have no room between the rod and the tangent's end.
    const name = (text: string) => (phone && right && slopes ? '' : `${text} = `);
    const sinhLabel = { y: ry(s / 2), text: name('sinh t') + num(s), color: SINH };
    const labels = spread([
      { y: ry(up), text: name('eᵗ') + num(up), color: EXP },
      { y: ry(down), text: name('e⁻ᵗ') + num(down), color: EXP },
      { y: ry(c), text: name('cosh t') + num(c), color: COSH },
      ...(beside ? [] : [sinhLabel]),
    ]);
    return (
      <>
        <g stroke={GRID}>
          {[-1, 0, 1, 2, 3].map((x) => <line key={x} x1={rx(x)} x2={rx(x)} y1={12} y2={ry(ROD_Y[0])} />)}
          {[-2, -1, 1, 2, 3, 4, 5].map((y) => <line key={y} x1={rodLeft} x2={width - 8} y1={ry(y)} y2={ry(y)} />)}
          <line x1={rodLeft} x2={width - 8} y1={ry(0)} y2={ry(0)} stroke="var(--math-axis)" strokeWidth={1.6} />
        </g>
        <g fill={LABEL} fontSize={font - 1}>
          {[-2, -1, 0, 1, 2, 3, 4, 5].map((y) => <text key={y} x={rodLeft - 5} y={ry(y) + 4} textAnchor="end">{num(y, 0)}</text>)}
          {[-1, 0, 1, 2, 3].map((x) => Math.abs(x - t) * rodT > 24 && <text key={x} x={rx(x)} y={ry(ROD_Y[0]) + 16} textAnchor="middle">{num(x, 0)}</text>)}
        </g>
        <g clipPath={`url(#${uid}-rod)`} fill="none">
          <path d={plot(Math.exp, ROD_T[0], ROD_T[1], rx, ry)} stroke={EXP} strokeWidth={2.2} />
          <path d={plot((x) => Math.exp(-x), ROD_T[0], ROD_T[1], rx, ry)} stroke={EXP} strokeWidth={2.2} strokeDasharray="9 4" />
          <path d={plot(Math.cosh, lo, hi, rx, ry)} stroke={COSH} strokeWidth={3} />
          <path d={plot(Math.sinh, lo, hi, rx, ry)} stroke={SINH} strokeWidth={3} />
          {slopes && (
            <>
              <path d={`M${rx(t)} ${ry(up)}H${rx(tip)}`} stroke={EXP} strokeWidth={1.4} strokeDasharray="4 4" />
              {/* The ends of the rod on their own tangents: they reach 2eᵗ and 0, and eᵗ is the middle again */}
              <path d={`M${rx(t)} ${ry(up)}L${rx(tip)} ${ry(2 * up)}M${rx(t)} ${ry(down)}L${rx(tip)} ${ry(0)}`} stroke={EXP} strokeWidth={1.4} strokeDasharray="1 4" strokeLinecap="round" />
              <path d={`M${rx(tip)} ${ry(0)}V${ry(2 * up)}`} stroke={EXP} strokeWidth={1.4} strokeDasharray="1 4" strokeLinecap="round" />
            </>
          )}
          {coshSlope && <path d={`M${rx(t)} ${ry(c)}H${rx(tip)}`} stroke={LABEL} strokeWidth={1.4} />}
          {sinhSlope && <path d={`M${rx(t)} ${ry(s)}H${rx(tip)}`} stroke={LABEL} strokeWidth={1.4} />}
        </g>

        {coshSlope && bar(rx(tip) + (sinhSlope ? -6 : 0), ry(c), ry(up), SINH, 10, negative)}
        {sinhSlope && bar(rx(tip) + (coshSlope ? 6 : 0), ry(s), ry(up), COSH)}
        {coshSlope && <path d={`M${rx(t - 0.35)} ${ry(c - 0.35 * s)}L${rx(tip)} ${ry(up)}`} stroke={SLOPE} strokeWidth={2.6} />}
        {sinhSlope && <path d={`M${rx(t - 0.35)} ${ry(s - 0.35 * c)}L${rx(tip)} ${ry(up)}`} stroke={SLOPE} strokeWidth={2.6} />}

        <g data-drag="rod" style={{ cursor: 'ew-resize' }}>
          <line x1={rx(t)} x2={rx(t)} y1={12} y2={ry(ROD_Y[0])} stroke="transparent" strokeWidth={34} />
          <line x1={rx(t)} x2={rx(t)} y1={ry(Math.min(down, up, s, 0))} y2={ry(ROD_Y[0])} stroke={MOVING} strokeWidth={1.4} strokeDasharray="3 4" />
          <line x1={rx(t) - 9} x2={rx(t) - 9} y1={ry(0)} y2={ry(c)} stroke={COSH} strokeWidth={3} />
          <line x1={rx(t)} x2={rx(t)} y1={ry(down)} y2={ry(up)} stroke={EXP} strokeWidth={3} />
          {bar(rx(t), ry(c), ry(up), SINH, 10, negative)}
          {/* The same half, carried down to the axis: its end is the pen of sinh */}
          {!slopes && <path d={`M${rx(t)} ${ry(c)}L${copy} ${ry(0)}M${rx(t)} ${ry(up)}L${copy} ${ry(s)}`} stroke={SINH} strokeWidth={1.2} strokeDasharray="5 3" />}
          <line x1={rx(t)} x2={copy} y1={ry(s)} y2={ry(s)} stroke={SINH} strokeWidth={3} />
          {bar(copy, ry(0), ry(s), SINH, 10, negative)}
          <circle cx={rx(t)} cy={ry(up)} r={5} fill={EXP} {...RING} />
          <circle cx={rx(t)} cy={ry(down)} r={5} fill={EXP} {...RING} />
          <circle cx={rx(t)} cy={ry(c)} r={6.5} fill={COSH} {...RING} />
          {knob(rx(t), ry(ROD_Y[0]))}
          <text x={rx(t)} y={ry(ROD_Y[0]) + 28} textAnchor="middle" fontWeight={700} fill={MOVING}>t = {num(t)}</text>
        </g>

        <g fontWeight={700} pointerEvents="none" {...HALO}>
          {labels.map((l) => <text key={`${l.color} ${l.y}`} x={right ? copy + 11 : rx(t) - 18} y={l.y + 4} textAnchor={right ? 'start' : 'end'} fill={l.color}>{l.text}</text>)}
          {beside && <text x={copy + 11} y={sinhLabel.y + 4} fill={SINH}>{sinhLabel.text}</text>}
          {coshSlope && Math.abs(s) > 0.25 && <text x={rx(tip) + (sinhSlope ? -16 : guess !== null ? -10 : 10)} y={ry((c + up) / 2) + 4} textAnchor={sinhSlope || guess !== null ? 'end' : 'start'} fill={SINH}>{num(s)}</text>}
          {sinhSlope && <text x={rx(tip) + 16} y={ry((s + up) / 2) + 4} fill={COSH}>{num(c)}</text>}
          {slopes && <text x={rx(t + (negative ? 0.7 : 0.5))} y={ry(coshSlope && !(negative && sinhSlope) ? c : s) + (negative && coshSlope && !sinhSlope ? -7 : 15)} textAnchor="middle" fontWeight={400} fill={LABEL}>run 1</text>}
        </g>

        {guess !== null && (
          <g data-drag="guess" style={{ cursor: 'ns-resize' }}>
            <path d={`M${rx(t)} ${ry(c)}L${rx(tip)} ${ry(guess)}${shown ? `H${verdictX}` : ''}`} fill="none" stroke={GUESS} strokeWidth={1.8} strokeDasharray="4 4" />
            {!shown && <line x1={rx(tip)} x2={rx(tip)} y1={ry(GUESS_RANGE[0])} y2={ry(GUESS_RANGE[1])} stroke={GUESS} strokeDasharray="1 5" strokeLinecap="round" />}
            {diamond(shown ? verdictX : rx(tip), ry(guess), !shown ? '?' : Math.abs(guess - up) < CLOSE ? '✓' : '×')}
          </g>
        )}
      </>
    );
  };

  const diamond = (x: number, y: number, text: string) => (
    <>
      <circle cx={x} cy={y} r={20} fill="transparent" />
      <path d={`M${x} ${y - 12}l12 12l-12 12l-12 -12z`} fill={text === '✓' ? SINH : GUESS} {...RING} />
      <text x={x} y={y + 5} textAnchor="middle" fontSize={13} fontWeight={700} fill="var(--math-canvas-bg)">{text}</text>
    </>
  );

  const sheet = () => {
    const at = (p: Point2D) => { const q = turnSheet(p, turn); return `${px(q.x).toFixed(2)} ${py(q.y).toFixed(2)}`; };
    const xy = (u: number, v: number) => { const q = turnSheet({ x: u, y: v }, turn); return { x: px(q.x), y: py(q.y) }; };
    const path = (points: Point2D[]) => `M${points.map(at).join('L')}Z`;
    const turned = turn === 1;
    const swept = region === 'sector';
    // The way to P along the old axes: eᵗ on the first ruler, then e⁻ᵗ beside the other
    const way = turned && !region && !tanh;
    const p = turnSheet(onSheet(t), turn);
    const heightAt = (x: number) => turnSheet(onSheet(x), turn).y;
    const steps = cuts(t, T_STEP);
    /** The triangle from the origin to the curve point and the old vertical axis. Its area is always ½. */
    const corner = (at0: number) => path([{ x: 0, y: 0 }, { x: 0, y: Math.exp(at0) }, onSheet(at0)]);
    const slice = (i: number) => ({ fill: negative ? hatch : SINH, fillOpacity: (i % 2 ? 0.28 : 0.5) * (negative ? 1.6 : 1), stroke: SINH, strokeWidth: 0.6 });
    const angle = (turn * Math.PI) / 4;
    // Outward from the old axes, for the numbers on their rulers
    const outV = { x: -Math.cos(angle), y: -Math.sin(angle) };
    const outU = { x: -Math.sin(angle), y: Math.cos(angle) };
    const vFoot = xy(0, up);
    const uFoot = xy(down, 0);
    const tip = xy(0, 5.4);
    const area = Math.abs(t) * 2 ** -turn;
    const heightColor = turned ? SINH : EXP;
    const legX = sideCenter + unit * Math.cos(t);
    const inside = phone && Math.cos(t) > 0.45;
    const line = font + 3;
    // Clear of the smaller old coordinate, which ends at the left of the same height. 3 × font is half of the label.
    const coshX = Math.max(px(c / 2) + (phone ? (way ? 24 : 8) : 14), px(Math.min(up, down) / 2) + 3 * font);
    // What e⁻ᵗ takes off the height. For t < 0 the label of cosh is on the same side.
    const offX = Math.max(px(c) + 12, negative ? coshX + 3 * font + 5 : 0);
    // The label of sinh stands between the axis and the level beam, or past the beam when that space is too low.
    const sinhLines = way ? 2 : 1;
    const between = Math.abs(s) * unit > sinhLines * line + 8;
    const sinhX = way ? offX + 14 : px(c) + (between ? 9 : 16);
    const sinhY = between ? py(s / 2) + (way ? -3 : 4) : negative ? py(s) + line + 2 : py(s) - 7 - (sinhLines - 1) * line;
    const ruler = 2 ** (-turn / 2) * unit;
    return (
      <>
        {/* The level beams are under everything, so that the labels interrupt them */}
        {!circle && <line x1={px(p.x)} x2={gx(t)} y1={py(p.y)} y2={py(p.y)} stroke={heightColor} strokeWidth={1.4} strokeDasharray="4 4" />}
        {tanh && <path d={`M${px(1)} ${py(Math.tanh(t))}H${gx(t)}`} stroke={SLOPE} strokeWidth={1.4} strokeDasharray="4 4" />}
        {/* The new axes */}
        <g opacity={turn}>
          <path d={`M${px(0)} ${Math.min(py(-2.7), total - 8)}V${py(2.75)}M${px(0)} ${py(0)}H${planeEnd}`} stroke="var(--math-axis)" strokeWidth={1.6} />
          {turned && [1, 2, 3, 4].map((x) => (
            <g key={x}>
              <line x1={px(x)} x2={px(x)} y1={py(0) - 4} y2={py(0) + 4} stroke="var(--math-axis)" />
              {(x > c + (phone ? 0.9 : 0.4) || (x === 1 && !tanh && c > 1.5)) && <text x={px(x)} y={py(0) + (negative ? -8 : 16)} textAnchor="middle" fill={LABEL} fontSize={font - 1}>{x}</text>}
            </g>
          ))}
          <text x={planeEnd - 2} y={py(0) + 16} textAnchor="end" fontWeight={600} fill={LABEL} {...HALO}>x</text>
          <text x={px(0) - 8} y={py(2.6)} textAnchor="end" fontWeight={600} fill={LABEL}>y</text>
        </g>

        {/* The sheet: its two axes with rulers, the curve and the shaded area */}
        <g stroke={EXP} strokeWidth={1.4}>
          <path d={`M${at({ x: 0, y: 5.4 })}L${at({ x: 0, y: 0 })}L${at({ x: 5.2, y: 0 })}`} fill="none" />
          {!tanh && [1, 2, 3, 4, 5].flatMap((n) => [[0, n, outV], [n, 0, outU]] as const).map(([u, v, out]) => {
            const q = xy(u, v);
            return <path key={`${u} ${v}`} d={`M${q.x} ${q.y}l${out.x * 5} ${out.y * 5}`} />;
          })}
        </g>
        {!tanh && <g fontSize={font - 1} fill={LABEL}>
          {[1, 2, 3, 4, 5].map((n) => Math.abs(n - up) * ruler > 18 && (() => { const q = xy(0, n); return <text key={n} x={q.x + outV.x * 9} y={q.y + outV.y * 9 + 4} textAnchor="end">{n}</text>; })())}
          {[1, 2, 3, 4, 5].map((n) => Math.abs(n - down) * ruler > (phone ? 28 : 40) && (() => { const q = xy(n, 0); return <text key={n} x={q.x + outU.x * 14} y={q.y + outU.y * 14 + 4} textAnchor="middle">{n}</text>; })())}
        </g>}
        {turn < 1 && (
          <g fontWeight={600} fill={LABEL}>
            <text x={xy(5.2, 0).x} y={xy(5.2, 0).y - 0.2 * unit - 9} textAnchor="end">u</text>
            <text x={tip.x + 16} y={tip.y + 4}>v</text>
          </g>
        )}
        {region && steps.slice(1).map((end, i) => <path key={i} d={path((swept ? sector : besideAxis)(steps[i], end))} {...slice(i)} />)}
        {region && turn < 1 && t !== 0 && <path d={path((swept ? besideAxis : sector)(0, t))} fill="none" stroke={SINH} strokeWidth={1.5} strokeDasharray="4 3" />}
        {swept && turn < 1 && t !== 0 && (
          <g stroke={LABEL} strokeWidth={1.5}>
            <path d={corner(Math.min(t, 0))} fill="none" />
            <path d={corner(Math.max(t, 0))} fill={gone} />
          </g>
        )}
        <path d={`M${Array.from({ length: 81 }, (_, i) => at(onSheet(-1.68 + (3.36 * i) / 80))).join('L')}`} fill="none" stroke={EXP} strokeWidth={2.8} />

        {/* What P reads on the old axes */}
        {!tanh && (
          <>
            <path d={`M${px(p.x)} ${py(p.y)}L${uFoot.x} ${uFoot.y}`} stroke={EXP} strokeWidth={1.5} strokeDasharray="4 4" />
            <path d={`M${vFoot.x} ${vFoot.y}L${px(p.x)} ${py(p.y)}`} stroke={EXP} strokeWidth={way ? 4 : 1.5} strokeDasharray={way ? '6 2' : '4 4'} />
            {way && <line x1={px(0)} y1={py(0)} x2={vFoot.x} y2={vFoot.y} stroke={EXP} strokeWidth={5} />}
            <g fontWeight={700} fill={EXP} {...HALO}>
              <text x={vFoot.x + outV.x * 9} y={vFoot.y + outV.y * 9 + 4} textAnchor="end">{phone ? '' : 'eᵗ '}{num(up)}</text>
              <text x={uFoot.x + outU.x * 16} y={uFoot.y + outU.y * 16 + 4} textAnchor={turned ? 'end' : 'middle'}>{phone ? '' : 'e⁻ᵗ '}{num(down)}</text>
            </g>
          </>
        )}

        {(swept || tanh) && <line x1={px(0)} x2={px(p.x)} y1={py(0)} y2={py(p.y)} stroke={tanh ? SLOPE : SINH} strokeWidth={2} />}
        {tanh && (
          <>
            <line x1={px(1)} x2={px(1)} y1={py(-1.25)} y2={py(1.25)} stroke="var(--math-axis)" strokeWidth={3} />
            <line x1={px(1)} x2={px(1)} y1={py(0)} y2={py(Math.tanh(t))} stroke={SLOPE} strokeWidth={5} />
            <circle cx={px(1)} cy={py(Math.tanh(t))} r={5} fill={SLOPE} {...RING} />
            <g fontWeight={700} fill={LABEL} textAnchor="end" {...HALO}>
              <text x={px(1) - 7} y={py(1) - 4}>1</text>
              <text x={px(1) - 7} y={py(-1) + 13}>−1</text>
              <text x={gx(-1.7) - 3} y={py(1) + 4}>1</text>
              <text x={gx(-1.7) - 3} y={py(-1) + 4}>−1</text>
            </g>
          </>
        )}
        {turned && (
          <>
            <line x1={px(0)} x2={px(c)} y1={py(0)} y2={py(0)} stroke={COSH} strokeWidth={4} />
            {way && (
              <>
                <line x1={px(up / 2)} x2={px(c)} y1={py(0)} y2={py(0)} stroke={COSH} strokeWidth={10} />
                <path d={`M${vFoot.x} ${py(0)}V${vFoot.y}H${offX + 8}`} fill="none" stroke={LABEL} strokeWidth={1.4} strokeDasharray="3 3" />
                <rect x={offX} y={vFoot.y} width={8} height={py(s) - vFoot.y} fill={gone} stroke={LABEL} />
              </>
            )}
            <line x1={px(c)} x2={px(c)} y1={py(0)} y2={py(s)} stroke={SINH} strokeWidth={4} strokeDasharray={negative ? '4 2' : undefined} />
            <g fontWeight={700} {...HALO}>
              <text x={coshX} y={py(0) + (!negative ? 18 : way ? -12 - font : -9)} textAnchor="middle" fill={COSH}>cosh t = {num(c)}{way && <tspan x={coshX} dy={line}>{num(up / 2)} + {num(down / 2)}</tspan>}</text>
              {Math.abs(s) > 0.2 && <text x={sinhX} y={sinhY} fill={SINH}>sinh t = {num(s)}{way && <tspan x={sinhX} dy={line}>{num(up / 2)} − {num(down / 2)}</tspan>}</text>}
            </g>
          </>
        )}

        {/* The height of P against t */}
        {circle ? (
          <>
            <circle cx={sideCenter} cy={originY} r={unit} fill="none" stroke={EXP} strokeWidth={2.8} />
            <path d={`M${sideCenter - 1.12 * unit} ${originY}h${2.24 * unit}M${sideCenter} ${originY - 1.12 * unit}v${2.24 * unit}`} stroke="var(--math-axis)" />
            {steps.slice(1).map((end, i) => (
              <path key={i} d={`M${sideCenter} ${originY}L${sideCenter + unit * Math.cos(steps[i])} ${originY - unit * Math.sin(steps[i])}A${unit} ${unit} 0 0 ${negative ? 1 : 0} ${sideCenter + unit * Math.cos(end)} ${originY - unit * Math.sin(end)}Z`} {...slice(i)} />
            ))}
            <line x1={sideCenter} x2={legX} y1={originY} y2={originY} stroke={COSH} strokeWidth={4} />
            <line x1={legX} x2={legX} y1={originY} y2={originY - unit * Math.sin(t)} stroke={SINH} strokeWidth={4} strokeDasharray={negative ? '4 2' : undefined} />
            <g fontWeight={700} {...HALO}>
              <text x={(sideCenter + legX) / 2} y={originY + (negative ? -9 : 18)} textAnchor="middle" fill={COSH}>cos t</text>
              {Math.abs(Math.sin(t)) > 0.3 && <text x={legX + (!inside ? 7 : Math.abs(Math.sin(t)) < 0.6 ? -14 : -6)} y={originY - (unit * Math.sin(t)) / 2 + 4} textAnchor={inside ? 'end' : 'start'} fill={SINH}>sin t</text>}
            </g>
            <text x={sideCenter} y={originY - 1.35 * unit} textAnchor="middle" fontWeight={600} fill="var(--text-primary)">Unit circle</text>
            {shown && <text x={sideCenter} y={originY + (phone ? 1.75 : 1.5) * unit} textAnchor="middle" fontWeight={700} fill={SINH}>area {num(area)}</text>}
            <g data-drag="angle" style={{ cursor: 'grab' }}>{knob(sideCenter + unit * Math.cos(t), originY - unit * Math.sin(t))}</g>
          </>
        ) : (
          <>
            <path d={`M${gx(-1.7)} ${originY}H${gx(1.7)}M${gx(0)} ${Math.max(36, py(turned ? 2.6 : 5.2))}V${py(-2.6 * turn)}`} stroke="var(--math-axis)" strokeWidth={1.4} />
            <g fill={LABEL} fontSize={font - 1} textAnchor="middle">
              {[-1, 1].map((x) => (
                <g key={x}>
                  <line x1={gx(x)} x2={gx(x)} y1={originY - 4} y2={originY + 4} stroke="var(--math-axis)" />
                  {Math.abs(x - t) * sideT > 16 && <text x={gx(x)} y={originY + 17}>{num(x, 0)}</text>}
                </g>
              ))}
            </g>
            {tanh && (
              <>
                <path d={`M${gx(-1.7)} ${py(1)}H${gx(1.7)}M${gx(-1.7)} ${py(-1)}H${gx(1.7)}`} stroke="var(--math-axis)" strokeDasharray="6 4" />
                <path d={plot(Math.tanh, -T_MAX, T_MAX, gx, py)} fill="none" stroke={SLOPE} strokeWidth={2.6} />
                <circle cx={gx(t)} cy={py(Math.tanh(t))} r={5} fill={SLOPE} {...RING} />
                <text x={planeEnd - (phone ? 0 : 20)} y={py(-2.1)} textAnchor="end" fill={SLOPE} fontWeight={700} {...HALO}>tanh t = {num(Math.tanh(t), 3)}</text>
              </>
            )}
            <path d={plot(heightAt, -T_MAX, T_MAX, gx, py)} fill="none" stroke={heightColor} strokeWidth={2.8} />
            {!tanh && bar(gx(t), originY, py(p.y), heightColor, 8, turned && negative)}
            <text x={gx(-1.7)} y={26} fontWeight={600} fill={heightColor}>{turned ? 'Height: sinh t' : turn === 0 ? 'Height: eᵗ' : 'Height of P'}</text>
            <text x={gx(t)} y={originY + (turned && negative ? -9 : 17)} textAnchor="middle" fontWeight={700} fill={MOVING} {...HALO}>{num(t)}</text>
            <g data-drag="time" style={{ cursor: 'grab' }}>{knob(gx(t), py(p.y))}</g>
          </>
        )}

        {swept && turn < 1 && t !== 0 && (() => {
          const [plus, minus] = [onSheet(Math.min(t, 0)), onSheet(Math.max(t, 0))];
          const [a, b] = [xy(plus.x * 0.4, plus.y * 0.72), xy(minus.x / 2, minus.y)];
          return <g textAnchor="middle" fontWeight={700} fill={LABEL} {...HALO}><text x={a.x} y={a.y + 4}>{turn === 0 ? '+½' : '+'}</text><text x={b.x} y={b.y - 15}>{turn === 0 ? '−½' : '−'}</text></g>;
        })()}
        {region && shown && (
          <text x={planeEnd - (phone ? 0 : 20)} y={turned ? py(-2.1) : py(4.2 - 1.9 * turn)} textAnchor="end" fontWeight={700} fill={SINH} {...HALO}>
            {phone ? 'area' : swept ? 'sector area' : 'shaded area'} {num(area)}
          </text>
        )}
        <g data-drag="turn" style={{ cursor: 'grab' }}>
          <circle cx={tip.x} cy={tip.y} r={20} fill="transparent" />
          <circle cx={tip.x} cy={tip.y} r={9} fill={EXP} {...RING} />
          <path d={`M${tip.x - 4} ${tip.y + 2}a4.5 4.5 0 1 1 7 1.5m-3.4 -.6l3.6 .8l.6 -3.6`} fill="none" stroke="var(--math-handle-label)" strokeWidth={1.4} />
        </g>
        <g data-drag="point" style={{ cursor: 'grab' }}>{knob(px(p.x), py(p.y), 'P')}</g>
      </>
    );
  };

  const chain = () => {
    const end = Math.abs(s);
    const side = Math.sign(t);
    // The triangle goes toward the lowest point, so it stays inside the picture.
    const back = t - (side || 1);
    const low = c - end;
    const links = cuts(s, LINK).map(Math.asinh);
    const parabola = (x: number) => 1 + (fit ?? 0.5) * x * x;
    const shade = (i: number) => (i % 2 ? 0.4 : 1);
    return (
      <>
        <g stroke={GRID}>
          {[-1, 0, 1].map((x) => <line key={x} x1={cx(x)} x2={cx(x)} y1={14} y2={cy(0)} />)}
          {[1, 2].map((y) => <line key={y} x1={cx(-1.78)} x2={cx(1.78)} y1={cy(y)} y2={cy(y)} />)}
          <line x1={cx(-1.78)} x2={cx(1.78)} y1={cy(0)} y2={cy(0)} stroke="var(--math-axis)" strokeWidth={1.6} />
        </g>
        <g fill={LABEL} fontSize={font - 1}>
          {[-1, 0, 1].map((x) => <text key={x} x={cx(x)} y={cy(0) + 17} textAnchor="middle">{num(x, 0)}</text>)}
          {[1, 2].map((y) => <text key={y} x={cx(-1.78) - 5} y={cy(y) + 4} textAnchor="end">{y}</text>)}
        </g>
        <path d={plot(Math.cosh, -T_MAX, T_MAX, cx, cy)} fill="none" stroke={COSH} strokeWidth={3.4} />
        {[-T_MAX, T_MAX].map((x) => <circle key={x} cx={cx(x)} cy={cy(Math.cosh(T_MAX))} r={5} fill={LABEL} />)}
        {fit !== null && <path d={plot(parabola, -T_MAX, T_MAX, cx, cy)} fill="none" stroke={GUESS} strokeWidth={2.4} strokeDasharray="6 4" />}
        {length && (
          <>
            <g fill="none" stroke={SINH} strokeWidth={7}>
              {links.slice(1).map((x, i) => <path key={i} d={plot(Math.cosh, links[i], x, cx, cy)} strokeOpacity={shade(i)} />)}
              {t !== 0 && links.slice(1).map((x, i) => <line key={`r${i}`} x1={cx(t)} x2={cx(t)} y1={cy(low + Math.abs(Math.sinh(links[i])))} y2={cy(low + Math.abs(Math.sinh(x)))} stroke={negative ? hatch : SINH} strokeOpacity={shade(i)} />)}
            </g>
            <path d={`M${cx(t)} ${cy(low)}H${cx(back)}`} stroke={LABEL} strokeWidth={1.8} />
            <path d={`M${cx(back)} ${cy(low)}L${cx(t)} ${cy(c)}`} stroke={SLOPE} strokeWidth={2.6} />
            <g fontWeight={700} {...HALO}>
              <text x={cx(end > 0.6 ? t - 0.3 * side : (t + back) / 2)} y={cy(low) + (end > 0.6 ? -7 : 17)} textAnchor="middle" fontWeight={400} fill={LABEL}>run 1</text>
              {end > 0.15 && <text x={cx(t) + side * 11} y={cy(low + end / 2) + 4} textAnchor={side > 0 ? 'start' : 'end'} fill={SINH}>{num(s)}</text>}
              {end > 0.4 && <text x={cx(-side * 0.1)} y={cy(1) - 14} textAnchor={side > 0 ? 'end' : 'start'} fill={SINH}>length {num(end)}</text>}
            </g>
          </>
        )}
        {!length && (
          <>
            <line x1={cx(t)} x2={cx(t)} y1={cy(0)} y2={cy(c)} stroke={COSH} strokeWidth={3} />
            <text x={cx(t) + 10} y={cy(0.4)} fontWeight={700} fill={COSH} textAnchor={t > 1 ? 'end' : 'start'} dx={t > 1 ? -20 : 0} {...HALO}>{shown ? 'cosh x' : 'height'} = {num(c)}</text>
          </>
        )}
        <g data-drag="chain" style={{ cursor: 'grab' }}>{knob(cx(t), cy(c), 'P')}</g>
        {fit !== null && <g data-drag="fit" style={{ cursor: 'ns-resize' }}>{diamond(cx(T_MAX), cy(parabola(T_MAX)), '↕')}</g>}
      </>
    );
  };

  const slider = (label: string, value: number, text: string, [min, max]: readonly [number, number], step: number, onChange: (value: number) => void) => (
    <label className="control-field">
      <div className="control-label-row">
        <span>{label}</span>
        <span className="mono-val">{text}</span>
      </div>
      <input className="range-slider" type="range" min={min} max={max} step={step} value={value} aria-valuetext={text} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
  const pill = (label: string, selected: boolean, onClick: () => void) => (
    <button key={label} type="button" className={`btn btn-sm ${selected ? 'is-selected' : ''}`} aria-pressed={selected} onClick={onClick}>{label}</button>
  );
  const heading = mode === 'rod'
    ? !shown ? 'Which Way Does the Middle Move?' : coshSlope && sinhSlope ? 'Each Is the Slope of the Other' : coshSlope ? 'The Slope of cosh' : sinhSlope ? 'The Slope of sinh' : 'The Middle and Half of the Gap'
    : mode === 'sheet' ? (tanh ? 'tanh Is the Slope of the Line to P' : circle ? 'One t, Two Sectors' : turn === 1 ? 'The Same Curve on New Axes' : region === 'sector' ? 'Two Triangles Change Places' : 'The Curve uv = 1') : shown ? 'A Hanging Chain Is a cosh Curve' : 'Is a Hanging Chain a Parabola?';

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="View">
            {pill('Rod', mode === 'rod', () => load(open({})))}
            {pill('Hyperbola', mode === 'sheet', () => load(open({ mode: 'sheet', t, turn: 1 })))}
            {pill('Chain', mode === 'chain', () => load(open({ mode: 'chain', t, length: true })))}
          </div>
          <div className="preset-pills" role="group" aria-label="Show">
            {!shown && mode !== 'chain' && pill(mode === 'rod' ? 'Show the tangent' : 'Show the areas', false, () => change({ shown: true, ...(mode === 'rod' && { coshSlope: true, lo: -T_MAX, hi: T_MAX, guess: guess === GUESS_START ? null : guess }) }))}
            {mode === 'rod' && shown && (
              <>
                {pill('Slope of cosh', coshSlope, () => change({ coshSlope: !coshSlope, guess: null }))}
                {pill('Slope of sinh', sinhSlope, () => change({ sinhSlope: !sinhSlope, guess: null }))}
              </>
            )}
            {mode === 'sheet' && shown && (
              <>
                {pill('Region', region === 'beside', () => change({ area: region === 'beside' ? null : 'beside', circle: false, tanh: false }))}
                {pill('Sector', region === 'sector', () => change({ area: region === 'sector' ? null : 'sector', circle: false, tanh: false }))}
                {pill('Circle', circle, () => change({ circle: !circle, area: 'sector', tanh: false, turn: 1 }))}
                {pill('tanh', tanh, () => change({ tanh: !tanh, area: null, circle: false, turn: 1 }))}
              </>
            )}
            {mode === 'chain' && (
              <>
                {pill('Length and slope', length, () => change({ length: !length, fit: null, shown: true }))}
                {pill('Parabola', fit !== null, () => change({ fit: fit === null ? 0.5 : null, length: false }))}
              </>
            )}
          </div>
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
            aria-label={
              mode === 'rod'
                ? `The curves e to the t and e to the minus t, joined by an upright rod at t = ${num(t)}. Its middle is at ${num(c)} and half of its length is ${num(Math.abs(s))}.`
                : mode === 'sheet'
                  ? `The curve uv = 1 on a sheet that is turned ${Math.round(turn * 45)} degrees. The point P has old coordinates ${num(down)} and ${num(up)}.${turn === 1 ? ` On the new axes it is at ${num(c)}, ${num(s)}.` : ''}`
                  : `A hanging chain${shown ? ' with the shape of cosh x' : ''}. The point P is at x = ${num(t)}, height ${num(c)}.${fit === null ? '' : ` A dashed parabola 1 + ${num(fit)} x squared is beside it.`}`
            }
          >
            <defs>
              <clipPath id={`${uid}-rod`}>
                <rect x={rodLeft} y={12} width={width - rodLeft - 8} height={(ROD_Y[1] - ROD_Y[0]) * rodUnit} />
              </clipPath>
              <pattern id={`${uid}-hatch`} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width={1.9} height={5} fill={SINH} />
              </pattern>
              <pattern id={`${uid}-gone`} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
                <rect width={1.3} height={5} fill={LABEL} />
              </pattern>
            </defs>
            {mode === 'rod' ? rod() : mode === 'sheet' ? sheet() : chain()}
          </svg>
        </div>

        <div className="viz-legend">
          {mode === 'rod' && 'Drag the rod. Orange is the height of its middle, cosh t. Green is half of its length, sinh t. Hatched green is negative.'}
          {mode === 'sheet' && 'Drag P or the point beside it. Turn the sheet by the round arrow. '}{mode === 'sheet' && region && `Each full slice is one step of ${T_STEP} in t.${negative ? ' Green hatching: t is negative.' : ''}`}{mode === 'sheet' && turn === 1 && !region && !tanh && 'Solid blue is eᵗ and dashed blue is e⁻ᵗ. Grey hatching is taken off the height.'}
          {mode === 'chain' && (length ? `Drag P. The marks on the chain and on the ${negative ? 'fall' : 'rise'} are the same distance apart.${negative ? ' Hatched green is negative.' : ''}` : fit !== null ? 'Drag the end of the parabola, or drag P.' : 'Drag P.')}
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: phone ? '1fr' : '1fr 1fr' }}>
          {slider(mode === 'chain' ? 'Position x of P' : 'Position t', t, num(t), [-T_MAX, T_MAX], 0.02, setT)}
          {mode === 'rod' && !shown && guess !== null && slider('Guess: height of the tangent at t + 1', guess, num(guess), GUESS_RANGE, 0.05, setGuess)}
          {mode === 'sheet' && slider('Turn the sheet', turn, `${Math.round(turn * 45)}°`, [0, 1], 0.05, setTurn)}
          {fit !== null && slider('Parabola 1 + ax²', fit, `a = ${num(fit)}`, FIT_RANGE, 0.01, setFit)}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">{heading}</h2>
        </div>

        {shown && (
          <div className="math-readout-box">
            {readouts(view).map(([label, tex]) => (
              <div className="readout-row" key={label}>
                <span>{label}</span>
                <MathTex tex={tex} />
              </div>
            ))}
          </div>
        )}

        <div className="insight-callout" aria-live="polite">{explain(view)}</div>

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>
            Try These Discoveries
          </h3>
          <div className="prompt-list">
            {PROMPTS.map((prompt, i) => (
              <button key={prompt.title} type="button" className={`prompt-card ${active === i ? 'is-active' : ''}`} onClick={() => load(prompt.view, i)}>
                <span className="prompt-title">{i + 1}. {prompt.title}</span>
                <span className="prompt-desc">{prompt.description}</span>
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}

/** The formulas that name what the picture shows. */
function readouts({ mode, t, coshSlope, sinhSlope, turn, circle, tanh, length, fit }: View): Array<[string, string]> {
  const cosh: [string, string] = ['Middle', String.raw`\cosh t = \tfrac12\left(e^{t} + e^{-t}\right)`];
  const sinh: [string, string] = ['Half of the gap', String.raw`\sinh t = \tfrac12\left(e^{t} - e^{-t}\right)`];
  if (mode === 'rod') {
    if (!coshSlope && !sinhSlope) return [cosh, sinh];
    return [
      ...(coshSlope ? [['Slope of cosh', String.raw`\frac{d}{dt}\cosh t = \sinh t`] as [string, string]] : []),
      ...(sinhSlope ? [['Slope of sinh', String.raw`\frac{d}{dt}\sinh t = \cosh t`] as [string, string]] : []),
    ];
  }
  if (mode === 'sheet') {
    if (tanh) return [['Height on the wall', String.raw`\tanh t = \frac{\sinh t}{\cosh t}`]];
    if (circle) return [['Circle', String.raw`\cos^2 t + \sin^2 t = 1`], ['Hyperbola', String.raw`\cosh^2 t - \sinh^2 t = 1`]];
    return [turn === 1 ? ['New axes', String.raw`\cosh^2 t - \sinh^2 t = 1`] : ['Old axes', String.raw`e^{t} \cdot e^{-t} = 1`]];
  }
  if (length && t < 0) return [['Length to the bottom', String.raw`\int_x^{0} \sqrt{1 + \sinh^2 u}\,du = -\sinh x`]];
  if (length) return [['Length from the bottom', String.raw`\int_0^{x} \sqrt{1 + \sinh^2 u}\,du = \sinh x`]];
  return fit === null ? [['Chain', String.raw`y = \cosh x`]] : [['Chain', String.raw`y = \cosh x`], ['Parabola', String.raw`y = 1 + ${formatNum(fit, 2)}\,x^2`]];
}

export default HyperbolicFunctionsViz;
