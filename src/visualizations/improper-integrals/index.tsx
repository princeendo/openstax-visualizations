import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import { cutSpike, digitsApart, doublingsToFill, doublingsToTest, factor, isFull, packBox, tailArea, tileArea, wholeTail } from './math';

const CURVE = 'var(--math-curve)';
const AREA = 'var(--math-area)';
const INPUT = 'var(--math-secant)';
const MOVING = 'var(--math-parameter)';
const AXIS = 'var(--math-axis)';
const LABEL = 'var(--math-axis-label)';
const RING = { stroke: 'var(--math-handle-ring)', strokeWidth: 2 };
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 5, strokeLinejoin: 'round' } as const;

const TOP = 30;
const GAP = 66;
const BOTTOM = 46;
/** Doublings on the short ruler (to 1024) and on the long one. */
const SHORT = 10;
const LONG = 40;
/** Doublings toward 0 on each side of the wall. */
const WALL_STEPS = 7;
const P_RANGE = { tail: [0.5, 2.5], spike: [0.4, 2] } as const;
const BOX_RANGE = { tail: [0.5, 12], spike: [1.5, 12] } as const;

interface View {
  mode: 'tail' | 'spike' | 'wall';
  p: number;
  /** The cutoff is T = 2^n. For the spike it is the height 2^n. It is whole, except during a drag. */
  n: number;
  /** Doublings on the ruler. */
  reach: number;
  /** The student has moved the cutoff, so a stretched copy has landed. */
  moved: boolean;
  /** The area that the box holds. */
  box: number;
  /** The sheet of the spike: 0 is upright, 1 is turned over. */
  turn: number;
  /** The student's answer, and whether the picture has tested it. A new curve or box is a new question. */
  bet: 'fills' | 'never' | null;
  tested: boolean;
  /** Across the wall: 1/x or 1/x², and the doublings on each side. */
  power: 1 | 2;
  left: number;
  right: number;
  linked: boolean;
  /** The step of the nearer cutoff when the present difference between the two sides began. */
  since: number;
}

const START: View = { mode: 'tail', p: 1, n: 1, reach: SHORT, moved: false, box: 3, turn: 0, bet: null, tested: false, power: 1, left: 1, right: 1, linked: true, since: 1 };

const PROMPTS: Array<{ title: string; description: ReactNode; view: View }> = [
  {
    title: 'The curve falls to 0. Is its area finite?',
    description: <>Each tile ends where x has doubled. Will the tiles of <MathTex tex="1/x" /> ever fill a box of area 3? Answer first. Then drag T slowly to the right and watch a copy of the tile stretch.</>,
    view: START,
  },
  {
    title: 'A smaller box for 1/x²',
    description: 'This box holds only 1. Will it fill? Watch how much of the empty part each new tile takes.',
    view: { ...START, p: 2, box: 1 },
  },
  {
    title: 'Two curves that look the same',
    description: 'At T = 1024, the area is 6.931 for p = 1 and 5.000 for p = 1.1. Does either of them ever fill a box of 10? Answer for p = 1.1. This ruler has 40 doublings, so drag T to its end. Then drag the curve up to p = 1.',
    view: { ...START, p: 1.1, n: 10, reach: LONG, box: 10 },
  },
  {
    title: 'A spike with no top',
    description: <>Near 0, <MathTex tex="1/\sqrt{x}" /> is higher than any number. Can its area from 0 to 1 fit in a box of 2? Answer, and raise the cut to test it. Then drag the spike down to turn the sheet over.</>,
    view: { ...START, mode: 'spike', p: 0.5, n: 2, box: 2 },
  },
  {
    title: 'The tail of 1/x² was finite. Is its spike?',
    description: 'Now go from 0 to 1 under the same curve. Will it fill a box of 6? Answer, and raise the cut to test it. Then turn the sheet over and look at which tail it becomes.',
    view: { ...START, mode: 'spike', p: 2, n: 1, box: 6 },
  },
  {
    title: 'Do two endless areas cancel?',
    description: <>From −1 to 1, <MathTex tex="1/x" /> has the same shape on both sides. Move the cutoffs toward 0 together. Then unlink them, move one by a single step, and link them again. Does the difference fade as you go on toward 0?</>,
    view: { ...START, mode: 'wall', left: 2, right: 2 },
  },
  {
    title: 'The power rule says −2',
    description: <>For <MathTex tex="1/x^2" /> from −1 to 1, <MathTex tex="F(x) = -1/x" /> gives F(1) − F(−1) = −2. Can that be the area? Move the cutoffs toward 0.</>,
    view: { ...START, mode: 'wall', power: 2, left: 2, right: 2 },
  },
];

const minus = (text: string) => text.replace('-', '−');
const num = (value: number, digits = 3) => minus(formatNum(value, digits));
/** Without needless zeros: 1, 1.1, 0.35. */
const short = (value: number, digits = 2) => minus(`${Number(value.toFixed(digits))}`);
/** A partial area with enough digits to show that it is less than its limits. */
const partial = (value: number, limits: number[] = []) => {
  if (value > 0 && value < 0.001) return 'less than 0.001';
  if (value >= 1000) return Math.floor(value).toLocaleString('en-US');
  const digits = limits.map((limit) => digitsApart(value, limit));
  const reached = digits.indexOf(null);
  return reached < 0 ? num(value, Math.max(3, ...digits.map(Number))) : `just under ${short(limits[reached], 3)}`;
};
/** The same area in a formula, with ≈ when it is rounded. */
const equals = (value: number, limits: number[] = []) => {
  const text = partial(value, limits);
  if (text.startsWith('less')) return '< 0.001';
  if (text.startsWith('just')) return String.raw`\ \text{is ${text}}`;
  return `${Math.abs(Number(text.replaceAll(',', '')) - value) < 1e-9 ? '=' : String.raw`\approx`} ${text.replaceAll(',', '{,}')}`;
};
const small = (n: number) => (n === 0 ? '1' : `1/${2 ** n}`);
const SUPER = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const raised = (n: number) => [...String(n)].map((digit) => SUPER[Number(digit)]).join('');

const cutText = (n: number) => (n > SHORT ? `2${raised(Math.round(n))}` : short(2 ** n, 1));
const cutTex = (n: number) => (n > SHORT ? `2^{${short(n, 1)}}` : short(2 ** n, 1));
const overPower = (letter: string, power: string) => (power === '1' ? letter : `${letter}^{${power}}`);
/** The x-value where the spike has the height of the cut. */
const nearZero = (a: number) => {
  const under = 1 / a;
  if (under < 1025 && Math.abs(under - Math.round(under)) < 1e-6) return `= 1/${Math.round(under)}`;
  return a < 0.001 ? '< 0.001' : `≈ ${short(a, 3)}`;
};

/** The definition: the whole area is the limit of the areas up to a cutoff. */
function definition(spike: boolean, p: number) {
  const k = short(Math.abs(p - 1));
  const [from, to, cutFrom, cutTo, cut, goal] = spike ? ['0', '1', 'a', '1', 'a', '0^+'] : ['1', String.raw`\infty`, '1', 'T', 'T', String.raw`\infty`];
  const integral = (a: string, b: string) => String.raw`\int_{${a}}^{${b}} \frac{dx}{${overPower('x', short(p))}}`;
  const lim = String.raw`\lim_{${cut} \to ${goal}}`;
  const finite = spike ? p < 1 : p > 1;
  // The part that goes to 0 when the area is finite is the reciprocal of the part that grows when it is not.
  const power = overPower(cut, k);
  const changing = spike === finite ? power : `1/${power}`;
  const top = finite ? `1 - ${changing}` : `${changing} - 1`;
  const area = p === 1 ? (spike ? String.raw`(-\ln a)` : String.raw`\ln T`) : k === '1' ? `(${top})` : String.raw`\frac{${top}}{${k}}`;
  const whole = 1 / Math.abs(p - 1);
  return {
    whole: integral(from, to),
    limit: `\\displaystyle ${integral(from, to)} = ${lim} ${integral(cutFrom, cutTo)}`,
    value: `\\displaystyle = ${lim} ${area}${finite ? ` ${Math.abs(whole - Number(whole.toFixed(3))) < 1e-9 ? '=' : String.raw`\approx`} ${short(whole, 3)}` : ''}`,
    finite,
  };
}

/** 1/p as a short decimal where that is exact, and otherwise as a fraction. */
const mirrorPower = (p: number) => (Math.abs(Number((1 / p).toFixed(2)) * p - 1) < 1e-9 ? short(1 / p) : `1/${short(p)}`);

/** The tail whose tiles are on the ruler. A spike with p is a tail with 1/p. */
const tailPower = ({ mode, p }: View) => (mode === 'spike' ? 1 / p : p);
/** The unit square under the tail of the turned spike. */
const base = ({ mode }: View) => (mode === 'spike' ? 1 : 0);

function explain(view: View, settled: boolean, limits: number[]): string {
  const { mode, p, n, reach, box, turn, bet, power, left, right, since } = view;
  if (mode === 'wall') {
    const lead = `On the right the area is ${num(tailArea(power === 1 ? 1 : 0, right))}, and on the left it is ${power === 1 ? '−' : ''}${num(tailArea(power === 1 ? 1 : 0, left))}. `;
    if (power === 2 && Math.max(left, right) < 4) return `${lead}Every tile is above the axis. Move the cutoffs closer to 0. Does the total move toward −2?`;
    if (power === 2) return `${lead}Both sides are above the axis, and each tile is twice the one before it. The total has no limit. The power rule ignores the wall and gives F(1) − F(−1) = −2, a negative area for a curve that is always positive.`;
    const extra = right - left;
    if (extra === 0) return `${lead}Every tile has a partner, so the total is 0 at every step. But who says that the two cutoffs must be equally far from 0?`;
    const tiles = Math.abs(extra) === 1 ? 'One tile has' : `${Math.abs(extra)} tiles have`;
    if (Math.min(left, right) === since) return `${lead}${tiles} no partner, so the total is ${num(extra * Math.LN2)} now. Will this difference fade closer to 0? ${Math.max(left, right) === WALL_STEPS ? 'Link the cutoffs. There is no room closer to 0, so move them back together and compare.' : 'Link the cutoffs and move them together.'}`;
    return `${lead}${tiles} no partner, and the total is still ${num(extra * Math.LN2)}. The difference does not fade. The total depends on how you approach 0, so this integral has no value. The rule: each side must have its own finite limit. Here neither side has one.`;
  }
  const spike = mode === 'spike';
  const q = tailPower(view);
  const over = spike && turn > 0.99;
  if (!Number.isInteger(n)) return `The outlined copy is the last tile, stretched. It gets ${spike && !over ? 'taller and narrower, and its side' : 'wider and lower, and its top'} stays on the curve. ${n > 3 ? 'Here it is outside the plot, so follow its bar on the ruler. ' : ''}Let go, and it lands on a doubling.`;
  const f = factor(q);
  const sum = base(view) + tailArea(q, n);
  const step = Math.abs(f - 1) < 1e-9 ? 'the same area as the one before it' : `${short(f)} times the area of the one before it`;
  if (!settled) {
    const cutoff = spike && !over ? 'Raise the cut' : `Drag ${spike ? 'the cutoff' : 'T'} to the right`;
    const zoom = doublingsToTest(q, box - base(view)) > reach ? 'Switch on 40 doublings. ' : '';
    const ask = bet ? `You say it ${bet === 'fills' ? 'will fill' : 'never fills'}. ${zoom}${cutoff} and test it. ` : '';
    if (spike && !over) {
      const { a, strip, fromA } = cutSpike(p, n);
      return `${ask}The curve has the height ${cutText(n)} at a ${nearZero(a)}. The area below the cut is ${partial(sum, limits)}: ${partial(fromA, limits)} from a to 1, and ${partial(strip)} in the strip from 0 to a.${bet ? '' : ` If the cut goes up without end, a goes to 0. Will the box of ${short(box)} fill?`}`;
    }
    if (spike) return `${ask}The old height y now runs along the bottom, and the spike is the tail with p = ${mirrorPower(p)} on a unit square. Its tiles are on the ruler.${bet ? '' : ' Will they fill the box?'}`;
    return `${ask}${n === 1 ? 'The first tile holds' : `From 1 to ${cutText(n)}, the ${n} tiles hold`} ${partial(sum, limits)} so far. The box holds ${short(box)}.${bet ? '' : ' If the cutoff goes on without end, will the box fill?'}`;
  }
  const need = doublingsToFill(q, box - base(view));
  const verdict = bet ? ((bet === 'fills') === Number.isFinite(need) ? 'You were right. ' : 'Not this time. ') : '';
  const whole = base(view) + wholeTail(q);
  const reciprocal = `1/${short(p)}${mirrorPower(p).includes('/') ? '' : ` = ${short(q)}`}`;
  const mirror = !over ? '' : p === 1 ? 'The curve 1/x is its own mirror image, so its spike is a unit square and its own tail. ' : `The spike of p = ${short(p)} is a unit square and the tail of p = ${reciprocal}. `;
  const next = spike && !over ? ' Turn the sheet over to see which tail its tiles make.' : '';
  if (Number.isFinite(whole)) {
    const closes = `The tiles shrink so fast that their total closes on ${num(whole)} and never passes it. This is the whole area.`;
    if (Number.isFinite(need)) return `${verdict}${mirror}This box is full after ${need} doubling${need === 1 ? '' : 's'}, but a larger box can stay open. Each tile has ${step}. ${closes}${next}`;
    const exact = Math.abs(whole - box) < 1e-6;
    return `${verdict}${mirror}The box never fills. Each tile has ${step}. ${exact ? `So it always takes the same share of the empty part, ${num(100 * (1 - f), 0)}%, and some of the box is always left. The whole area is ${short(box)}: the partial areas come as close as you like, and none of them reaches it.` : closes}${next}`;
  }
  return `${verdict}${mirror}Each tile has ${step}, so ${f > 1 + 1e-9 ? 'each one is larger than the last' : 'they never get smaller'}. This box is full after ${need} doubling${need === 1 ? '' : 's'}${need > SHORT ? `, at ${spike ? 'height ' : 'x = '}${need > 20 ? `2${raised(need)}` : (2 ** need).toLocaleString('en-US')}` : ''}. A larger box takes longer, but it fills too. The area has no limit.${next}`;
}

export function ImproperIntegralsViz() {
  const [view, setView] = useState<View>(START);
  /** The cutoff in the picture. It glides to view.n, so that the copy is seen to stretch from the keyboard too. */
  const [at, setAt] = useState(START.n);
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
      if ((event.target as Element).closest('[data-drag]')) event.preventDefault();
    };
    svg.addEventListener('touchstart', hold, { passive: false });
    return () => {
      observer.disconnect();
      svg.removeEventListener('touchstart', hold);
    };
  }, []);

  const { mode, p, n, reach, moved, box, turn, bet, tested, power, left, right, linked } = view;
  useEffect(() => {
    if (dragging.current || at === n) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const step = still ? Infinity : Math.max(0.02, Math.abs(n - at) * 0.06);
    const frame = requestAnimationFrame(() => setAt(Math.abs(n - at) <= step ? n : at + Math.sign(n - at) * step));
    return () => cancelAnimationFrame(frame);
  }, [n, at]);

  const isWall = mode === 'wall';
  const isSpike = mode === 'spike';
  const q = tailPower(view);

  const phone = width < 480;
  const font = phone ? 11 : 13;
  const start = phone ? 26 : 34;
  const end = width - (phone ? 14 : 20);
  // The spike needs equal scales, because its sheet is turned over the line y = x.
  const side = phone ? 200 : 310;
  const window = isSpike ? { x0: 0, x1: 4.3, y0: 0, y1: 4.3 } : isWall ? { x0: -1.08, x1: 1.08, y0: power === 1 ? -8.6 : 0, y1: power === 1 ? 8.6 : 17 } : { x0: 0, x1: 8.4, y0: 0, y1: 1.17 };
  const plotEnd = isSpike ? start + side : end;
  const topEnd = TOP + (isSpike ? side : isWall ? (phone ? 210 : 260) : phone ? 185 : 235);
  const lowTop = topEnd + GAP;
  const lowEnd = lowTop + (phone ? 120 : 140);
  const total = lowEnd + BOTTOM;
  const sx = (x: number) => start + ((x - window.x0) / (window.x1 - window.x0)) * (plotEnd - start);
  const sy = (y: number) => topEnd - ((y - window.y0) / (window.y1 - window.y0)) * (topEnd - TOP);

  // The ruler: every doubling is one step. Across the wall there is one ruler on each side.
  const wallStep = ((start + end) / 2 - (phone ? 20 : 26) - start) / WALL_STEPS;
  const rx = (step: number) => start + (step / reach) * (end - start);
  const wx = (sign: number, step: number) => (sign < 0 ? start + step * wallStep : end - step * wallStep);
  const signed = isWall && power === 1;
  const barZero = signed ? (lowTop + lowEnd) / 2 : lowEnd;
  const barUnit = (barZero - lowTop) / (signed ? 1.1 : 2.1);
  const barHeight = (area: number) => Math.min(area * barUnit, barZero - lowTop);

  const change = (next: Partial<View>) => setView((prev) => ({ ...prev, ...next }));
  const load = (next: View, prompt: number | null = null) => {
    setView(next);
    setAt(next.n);
    setActive(prompt);
  };
  const pRange = P_RANGE[isSpike ? 'spike' : 'tail'];
  const setP = (value: number) => change({ p: clamp(Math.round(value * 20) / 20, pRange[0], pRange[1]), bet: null, tested: false });
  const setN = (value: number) => change({ n: clamp(value, 1, reach), moved: true });
  const dragN = (value: number) => {
    setN(value);
    setAt(clamp(value, 1, reach));
  };
  const setSide = (key: 'left' | 'right', value: number) =>
    setView((prev) => {
      const move = clamp(Math.round(value), 1, WALL_STEPS) - prev[key];
      if (!prev.linked) {
        const next = { ...prev, [key]: prev[key] + move };
        return move ? { ...next, since: Math.min(next.left, next.right) } : prev;
      }
      // Linked cutoffs stop together, so that their distances keep the same ratio.
      const step = clamp(move, 1 - Math.min(prev.left, prev.right), WALL_STEPS - Math.max(prev.left, prev.right));
      return { ...prev, left: prev.left + step, right: prev.right + step };
    });

  const cut = 2 ** at;
  // A point of the upright spike, and where the turning sheet carries it.
  const grip = { x: 1.6 ** (-1 / p), y: 1.6 };
  const carry = (x: number, y: number) => [sx(x + (y - x) * turn), sy(y + (x - y) * turn)];

  const drag = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const x = window.x0 + ((px - start) / (plotEnd - start)) * (window.x1 - window.x0);
    const y = window.y0 + ((topEnd - (event.clientY - rect.top)) / (topEnd - TOP)) * (window.y1 - window.y0);
    const target = dragging.current;
    if (target === 'curve') setP(-Math.log2(clamp(y, 0.01, 1)));
    else if (target === 'plot-cut') dragN(Math.log2(Math.max(1, x)));
    else if (target === 'cut') dragN(((px - start) / (end - start)) * reach);
    else if (target === 'spike-cut') dragN(Math.log2(Math.max(1, turn < 0.5 ? y : x)));
    else if (target === 'turn') {
      const part = (1 - (x - y) / (grip.x - grip.y)) / 2;
      change({ turn: part > 0.9 ? 1 : part < 0.1 ? 0 : part });
    }
    else if (target === 'left') setSide('left', (px - start) / wallStep);
    else if (target === 'right') setSide('right', (end - px) / wallStep);
  };
  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    const target = (event.target as Element).closest('[data-drag]')?.getAttribute('data-drag');
    if (!target) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragging.current = target;
  };

  const release = () => {
    if (!dragging.current) return;
    dragging.current = null;
    setView((prev) => ({ ...prev, n: Math.round(prev.n) }));
  };

  // Neighbors have different shades, and a tile keeps its shade in all pictures.
  const shade = (i: number) => (i % 2 ? 0.28 : 0.52);
  const hatch = `url(#${uid}-hatch)`;
  const poly = (points: number[][]) => `M${points.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L')}`;
  /** Equal ratios put more points where the curve is steep. */
  const sample = (from: number, to: number, steps = 60) => Array.from({ length: steps + 1 }, (_, i) => from * (to / from) ** (i / steps));
  const under = (fn: (x: number) => number, from: number, to: number) => `${poly(sample(from, to).map((x) => [sx(x), sy(fn(x))]))}V${sy(0)}H${sx(from)}Z`;
  const handle = (name: string, x: number, y: number, color: string, vertical = false) => (
    <g data-drag={name} style={{ cursor: vertical ? 'ns-resize' : 'ew-resize' }}>
      <circle cx={x} cy={y} r={20} fill="transparent" />
      <circle cx={x} cy={y} r={9} fill={color} {...RING} />
      <path d={`M${x - 5} ${y}h10m-3 -3l3 3l-3 3m-4 0l-3 -3l3 -3`} transform={vertical ? `rotate(90 ${x} ${y})` : undefined} fill="none" stroke="var(--math-handle-label)" strokeWidth={1.4} />
    </g>
  );

  /** One tile on the ruler. A bar that is too tall leaves through the top, without an edge there. */
  const bar = (key: string, x0: number, x1: number, area: number, i: number, options: { negative?: boolean; strong?: boolean; quiet?: boolean; edge?: 'start' | 'end' } = {}) => {
    const h = barHeight(area);
    const cutOff = area * barUnit > h + 0.5;
    const dir = options.negative ? 1 : -1;
    const y = barZero + dir * h;
    const wide = Math.abs(x1 - x0);
    const digits = wide < 40 && wide >= 26 ? 2 : 3;
    // On a phone the steps toward the wall have room for whole numbers only.
    const crowded = isWall && wide < 26;
    const text = area >= 100 || crowded ? Math.round(area).toLocaleString('en-US') : (options.negative ? '−' : '') + num(area, area >= 10 ? digits - 1 : digits);
    const { edge } = options;
    const inside = cutOff || (h > 20 && !options.negative && !edge);
    return (
      <g key={key}>
        <path d={`M${x0} ${barZero}V${y}H${x1}V${barZero}`} fill={options.negative ? hatch : AREA} fillOpacity={options.negative ? 0.75 : shade(i)} />
        <path d={`M${x0} ${barZero}V${y}${cutOff ? 'M' : 'L'}${x1} ${y}V${barZero}`} fill="none" stroke={AREA} strokeWidth={options.strong ? 3 : 1.2} />
        {!options.quiet && Number(text) !== 0 && !(crowded && signed) && (
          <text x={edge === 'start' ? x0 : edge ? x1 - 6 : (x0 + x1) / 2} y={options.negative ? y + font + 2 : inside ? y + font + (cutOff ? 14 : 4) : Math.min(y - 5, edge ? barZero - 14 : y)} textAnchor={edge ?? 'middle'} fontSize={phone || options.negative ? 10 : 12} fontWeight={600} fill="var(--text-primary)" {...HALO} strokeWidth={3}>{text}</text>
        )}
        {cutOff && <path d={`M${(x0 + x1) / 2 - 4} ${y + 10}l4 -5l4 5`} fill="none" stroke="var(--text-primary)" strokeWidth={1.6} />}
      </g>
    );
  };
  /** The base of a tile flows to its step on the ruler. */
  const band = (key: string, a0: number, a1: number, b0: number, b1: number, i: number) => (
    <path key={key} d={`M${a0} ${sy(0)}V${topEnd}L${b0} ${lowTop}V${barZero}H${b1}V${lowTop}L${a1} ${topEnd}V${sy(0)}Z`} fill={AREA} fillOpacity={shade(i) * 0.25} stroke={AREA} strokeOpacity={0.55} strokeDasharray="3 4" />
  );

  // During a stretch, the copy of the last whole tile goes from half the cutoff to the cutoff.
  const done = Math.floor(at);
  const moving = at > done;
  const over = isSpike && turn > 0.99;
  const tiles = Array.from({ length: done }, (_, i) => i);
  const spiked = (lo: number, hi: number) => `${poly([[0, lo], ...sample(lo, hi).map((y) => [y ** (-1 / p), y]), [0, hi]].map(([x, y]) => carry(x, y)))}Z`;
  const copyBox = (isSpike
    ? [[0, cut / 2], [(cut / 2) ** (-1 / p), cut / 2], [(cut / 2) ** (-1 / p), cut], [0, cut]].map(([x, y]) => carry(x, y))
    : [[cut / 2, 0], [cut / 2, (cut / 2) ** -p], [cut, (cut / 2) ** -p], [cut, 0]].map(([x, y]) => [sx(x), sy(y)]));
  const spike = cutSpike(p, at);
  const seen = tiles.filter((i) => 2 ** (i + 1) <= window.x1);
  const sum = base(view) + tailArea(q, at);
  const full = isFull(q, at, box - base(view));
  const boxSide = phone ? 84 : isSpike ? 170 : 112;
  const boxX = isSpike ? (phone ? end - boxSide : plotEnd + 50) : end - boxSide - 4;
  const boxY = TOP + 4;
  const packed = packBox([...(isSpike ? [1] : []), ...tiles.map((i) => tileArea(q, i)), ...(moving ? [tailArea(q, at) - tailArea(q, done)] : [])], box);
  const nextAt = isSpike ? { x: boxX, y: boxY + boxSide + 44 } : { x: sx(phone ? 2.7 : 2), y: TOP + 12 };

  const wallP = power;
  // A tile toward 0 has the ends 2^−i and 2^−(i+1). For 1/x² it is the tile of the tail with power 0.
  const wallTile = (i: number) => tileArea(power === 1 ? 1 : 0, i);
  const wallSides = [
    { sign: -1, key: 'left' as const, steps: left, name: '−' },
    { sign: 1, key: 'right' as const, steps: right, name: '' },
  ];
  const net = power === 1 ? (right - left) * Math.LN2 : tailArea(0, left) + tailArea(0, right);
  const wallCurve = (sign: number) => poly(sample(1 / 20, 1.08, 100).map((x) => [sx(sign * x), sy(sign ** wallP * x ** -wallP)]));

  const slider = (label: string, value: number, text: string, [min, max]: readonly [number, number], step: number, onChange: (value: number) => void) => (
    <label className="control-field">
      <div className="control-label-row">
        <span>{label}</span>
        <span className="mono-val">{text}</span>
      </div>
      <input className="range-slider" type="range" min={min} max={max} step={step} value={value} aria-valuetext={text} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
  const pill = (label: ReactNode, selected: boolean, onClick: () => void, name?: string) => (
    <button type="button" className={`btn btn-sm ${selected ? 'is-selected' : ''}`} aria-label={name} aria-pressed={selected} onClick={onClick}>
      {label}
    </button>
  );
  const whole = base(view) + wholeTail(q);
  // The answer is judged when the picture has shown enough. It stays judged when the cutoff moves back.
  const test = doublingsToTest(q, box - base(view));
  if (bet && !tested && at === n && Number.isInteger(n) && (full || n >= test)) change({ tested: true });
  const settled = tested || full;
  const limits = [...(Number.isFinite(whole) ? [whole] : []), ...(full ? [] : [box])];
  const held = partial(sum, limits);
  const law = definition(isSpike, p);
  const thin = reach > SHORT;

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Where the area is endless">
            {pill('Tail from 1 to ∞', mode === 'tail', () => load(START))}
            {pill('Spike from 0 to 1', isSpike, () => load({ ...START, mode: 'spike', p: 0.5, box: 2, n: 2 }))}
            {pill('Across the wall at 0', isWall, () => load({ ...START, mode: 'wall', left: 2, right: 2 }))}
          </div>
          {!isWall && pill('40 doublings', thin, () => {
            const steps = Math.min(Math.round(n), thin ? SHORT : LONG);
            change({ reach: thin ? SHORT : LONG, n: steps });
            setAt(steps);
          })}
          {isWall && (
            <div className="preset-pills" role="group" aria-label="Curve and cutoffs">
              {pill(<MathTex tex="1/x" />, power === 1, () => change({ power: 1 }), '1 over x')}
              {pill(<MathTex tex="1/x^2" />, power === 2, () => change({ power: 2 }), '1 over x squared')}
              {pill('Link the cutoffs', linked, () => change({ linked: !linked }))}
            </div>
          )}
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${width} ${total}`}
            style={{ aspectRatio: `${width} / ${total}`, touchAction: 'pan-y', scrollMarginTop: 130 }}
            fontSize={font}
            fontFamily="var(--font-sans)"
            onPointerDown={handlePointerDown}
            onPointerMove={(event) => dragging.current && drag(event)}
            onPointerUp={release}
            onPointerCancel={release}
            role="img"
            aria-label={
              isWall
                ? `The curve 1 over x${power === 2 ? ' squared' : ''} from −1 to 1, cut at −${small(left)} and ${small(right)}. The total area is ${num(net)}.`
                : `${isSpike ? `The spike of x to the −${short(p)} from 0 to 1, cut at height ${cutText(at)}` : `The curve x to the −${short(p)} from 1 to ${cutText(at)}`}, in ${done} tile${done === 1 ? '' : 's'}. Each doubling multiplies the tile by ${num(factor(q), 2)}. The area is ${held}, and the box holds ${short(box)}.`
            }
          >
            <defs>
              <clipPath id={`${uid}-top`}>
                <rect x={start} y={TOP} width={plotEnd - start} height={topEnd - TOP} />
              </clipPath>
              <pattern id={`${uid}-hatch`} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width={1.7} height={5} fill={AREA} />
              </pattern>
            </defs>

            {!isWall && (
              <>
                <g stroke="var(--math-grid-major)">
                  {(isSpike ? [1, 2, 4] : [0.5, 1]).map((y) => <line key={y} x1={start} x2={plotEnd} y1={sy(y)} y2={sy(y)} />)}
                  {[1, 2, 4, 8].filter((x) => x < window.x1).map((x) => <line key={x} x1={sx(x)} x2={sx(x)} y1={TOP} y2={topEnd} />)}
                  <path d={`M${start} ${TOP}V${topEnd}H${plotEnd}`} fill="none" stroke={AXIS} />
                </g>
                <g fill={LABEL} fontSize={font - 1} textAnchor="end">
                  {(isSpike ? [1, 2, 4] : [0.5, 1]).map((y) => <text key={y} x={start - 5} y={sy(y) + 4}>{y}</text>)}
                </g>

                {/* The turned sheet lies on the axis, so only then do its tiles reach the ruler */}
                {(!isSpike || over) && seen.map((i) => band(`b${i}`, sx(2 ** i), sx(2 ** (i + 1)), rx(i), rx(i + 1), i))}

                <g clipPath={`url(#${uid}-top)`} pointerEvents="none">
                  {!isSpike && (
                    <>
                      {tiles.filter((i) => 2 ** i < window.x1).map((i) => (
                        <path key={i} d={under((x) => x ** -p, 2 ** i, 2 ** (i + 1))} fill={AREA} fillOpacity={shade(i)} stroke={AREA} />
                      ))}
                      {moving && <path d={under((x) => x ** -p, cut / 2, cut)} fill={AREA} fillOpacity={shade(done - 1)} stroke={AREA} strokeWidth={3} />}
                      {p !== 1 && <path d={poly(sample(0.5, window.x1).map((x) => [sx(x), sy(1 / x)]))} fill="none" stroke={LABEL} strokeWidth={1.5} strokeDasharray="2 4" />}
                      <path d={poly(sample(0.2, window.x1, 100).map((x) => [sx(x), sy(x ** -p)]))} fill="none" stroke={CURVE} strokeWidth={2.8} />
                    </>
                  )}
                  {isSpike && (
                    <>
                      <line x1={sx(0)} y1={sy(0)} x2={sx(4.3)} y2={sy(4.3)} stroke={LABEL} strokeDasharray="2 5" />
                      {turn > 0 && <path d={poly(sample(5 ** (-1 / p), 1).map((x) => [sx(x), sy(x ** -p)]))} fill="none" stroke={CURVE} strokeWidth={1.6} strokeDasharray="5 4" opacity={0.7} />}
                      <rect x={sx(0)} y={sy(1)} width={sx(1) - sx(0)} height={sy(0) - sy(1)} fill={AREA} fillOpacity={0.14} stroke={AREA} />
                      {tiles.filter((i) => 2 ** i < window.y1).map((i) => (
                        <path key={i} d={spiked(2 ** i, 2 ** (i + 1))} fill={AREA} fillOpacity={shade(i)} stroke={AREA} />
                      ))}
                      {moving && <path d={spiked(cut / 2, cut)} fill={AREA} fillOpacity={shade(done - 1)} stroke={AREA} strokeWidth={3} />}
                      <path d={poly([carry(0, cut), carry(2, cut)])} stroke={MOVING} strokeWidth={2} />
                      <path d={poly([carry(spike.a, 0), carry(spike.a, cut)])} stroke={MOVING} strokeWidth={1.6} strokeDasharray="4 3" />
                      <path d={poly(sample(1, 5, 80).map((y) => carry(y ** (-1 / p), y)))} fill="none" stroke={CURVE} strokeWidth={2.8} />
                    </>
                  )}
                  {moving && <path d={poly(copyBox)} fill="none" stroke={AREA} strokeWidth={1.6} strokeDasharray="5 3" />}
                </g>

                {/* The box holds the same tiles in the same order */}
                <g pointerEvents="none">
                  <rect x={boxX} y={boxY} width={boxSide} height={boxSide} fill="var(--math-canvas-bg)" />
                  {packed.map((r, i) => {
                    const tile = i - base(view);
                    return <rect key={i} x={boxX + r.x * boxSide} y={boxY + r.y * boxSide} width={r.w * boxSide} height={r.h * boxSide} fill={AREA} fillOpacity={tile < 0 ? 0.14 : shade(tile)} stroke={AREA} strokeWidth={0.8} />;
                  })}
                  <rect x={boxX} y={boxY} width={boxSide} height={boxSide} fill="none" stroke={AXIS} strokeWidth={2.4} />
                  <text x={boxX + boxSide / 2} y={boxY - 9} textAnchor="middle" fontWeight={600} fill="var(--text-primary)">Box of area {short(box)}</text>
                  <text x={boxX + boxSide / 2} y={boxY + boxSide + font + 4} textAnchor="middle" fontWeight={700} fill={AREA} {...HALO}>{full ? `Full. Tiles: ${held}` : held.startsWith('just') ? held : `${held} of ${short(box)}`}</text>
                </g>

                {/* What a doubling did to the copy, once it has landed */}
                {moved && !moving && done > 1 && (
                  <g fontWeight={700} {...HALO} pointerEvents="none">
                    <text x={nextAt.x} y={nextAt.y} fill="var(--text-primary)">Each next tile:</text>
                    <text x={nextAt.x} y={nextAt.y + font + 5} fill={INPUT}>{isSpike && turn < 0.5 ? 'height' : 'width'} × 2</text>
                    <text x={nextAt.x} y={nextAt.y + 2 * (font + 5)} fill={AREA}>{isSpike && turn < 0.5 ? 'width' : 'height'} × {short(2 ** -q)}</text>
                    <text x={nextAt.x} y={nextAt.y + 3 * (font + 5)} fill={AREA}>area × {short(factor(q))}</text>
                  </g>
                )}

                <text x={start} y={17} fontWeight={600} fill="var(--text-primary)">
                  {over ? 'Turned over: height 1/x' : 'Height 1/x'}
                  <tspan dy={-5} fontSize={font - 2}>{p === 1 ? '' : over ? mirrorPower(p) : short(p)}</tspan>
                </text>
                <g textAnchor="middle" fill={LABEL} fontSize={font - 1} {...HALO}>
                  {[1, 2, 4, 8].filter((x) => x < window.x1).map((x) => <text key={x} x={sx(x)} y={topEnd + 16}>{x}</text>)}
                </g>

                {/* The level that every tile of 1/x has */}
                {Math.abs(q - 1) > 1e-9 && <line x1={start} x2={end} y1={barZero - Math.LN2 * barUnit} y2={barZero - Math.LN2 * barUnit} stroke={LABEL} strokeDasharray="2 4" strokeWidth={1.5} />}
                {/* The first bar comes last, so that the next bar does not cover its number */}
                {[...tiles.slice(1), 0].map((i) => bar(`r${i}`, rx(i), rx(i + 1), tileArea(q, i), i, { quiet: (moving && i === done - 1) || (thin && (moving || i !== done - 1) && (i > 0 || done < 8)), edge: thin ? (i === done - 1 ? 'end' : 'start') : undefined }))}
                {moving && bar('copy', rx(at - 1), rx(at), tailArea(q, at) - tailArea(q, at - 1), done - 1, { strong: true, edge: thin ? 'end' : undefined })}
                {Math.abs(q - 1) > 1e-9 && (q > 1 || at < reach - 2) && <text x={end - 6} y={barZero - Math.LN2 * barUnit - 5} textAnchor="end" fill={LABEL} fontSize={font - 1} {...HALO}>1/x: 0.693 each</text>}
                <line x1={start} x2={end} y1={lowEnd} y2={lowEnd} stroke={AXIS} />
                <g textAnchor="middle" fill={LABEL} fontSize={phone ? 10 : 12}>
                  {Array.from({ length: reach + 1 }, (_, i) => (thin ? i % (phone ? 10 : 5) === 0 && Math.abs(i - at) > (phone ? 4 : 2) : Math.abs(i - at) > 0.6) && <text key={i} x={rx(i)} y={lowEnd + 18}>{cutText(i)}</text>)}
                  <text x={(start + end) / 2} y={total - 6} fontSize={font} fontWeight={600} fill="var(--text-primary)">{isSpike ? `Height of the spike${over ? ', now along x' : ''}: each step doubles it` : 'x: each step doubles it'}</text>
                </g>
                <line x1={rx(at)} x2={rx(at)} y1={lowTop} y2={lowEnd} stroke={MOVING} strokeWidth={2} />
                <text x={rx(at)} y={lowEnd + 22} textAnchor="middle" fontWeight={700} fontSize={phone ? 10 : 13} fill={MOVING}>{cutText(at)}</text>
                {!isSpike && cut < window.x1 && (
                  <>
                    <line x1={sx(cut)} x2={sx(cut)} y1={sy(cut ** -p)} y2={topEnd} stroke={MOVING} strokeWidth={2} />
                    {handle('plot-cut', sx(cut), topEnd, MOVING)}
                  </>
                )}
                {handle('cut', rx(at), lowEnd, MOVING)}
                {isSpike && turn < 0.05 && <text x={sx(spike.a)} y={topEnd + 32} textAnchor={spike.a < 0.4 ? 'start' : 'middle'} fontWeight={700} fill={MOVING} {...HALO}>a {nearZero(spike.a)}</text>}
                {isSpike && cut < window.y1 && handle('spike-cut', carry(2, cut)[0], carry(2, cut)[1], MOVING, turn < 0.5)}
                {isSpike && turn < 0.05 && <text x={sx(2) + 14} y={cut < window.y1 ? sy(cut) + 4 : TOP + 12} fontWeight={700} fill={MOVING} {...HALO}>cut at {cutText(at)}{cut < window.y1 ? '' : ' ↑'}</text>}
                {isSpike ? (
                  <g data-drag="turn" style={{ cursor: 'grab' }}>
                    <circle cx={carry(grip.x, grip.y)[0]} cy={carry(grip.x, grip.y)[1]} r={22} fill="transparent" />
                    <circle cx={carry(grip.x, grip.y)[0]} cy={carry(grip.x, grip.y)[1]} r={9} fill={CURVE} {...RING} />
                    {turn < 0.05 && <text x={sx(grip.x) + 18} y={sy(grip.y) + 4} fontWeight={600} fill={CURVE} {...HALO}>drag to turn over</text>}
                  </g>
                ) : (
                  handle('curve', sx(2), sy(2 ** -p), CURVE, true)
                )}
              </>
            )}

            {isWall && (
              <>
                <g stroke="var(--math-grid-major)">
                  {(signed ? [-8, -4, 4, 8] : [4, 8, 16]).map((y) => <line key={y} x1={start} x2={end} y1={sy(y)} y2={sy(y)} />)}
                  <line x1={start} x2={end} y1={sy(0)} y2={sy(0)} stroke={AXIS} />
                </g>
                <g fill={LABEL} fontSize={font - 1} textAnchor="end">
                  {(signed ? [-8, -4, 0, 4, 8] : [0, 4, 8, 16]).map((y) => <text key={y} x={start - 5} y={sy(y) + 4}>{short(y)}</text>)}
                </g>
                <text x={start} y={17} fontWeight={600} fill="var(--text-primary)">Height 1/x{power === 2 ? '²' : ''}</text>
                {wallSides.map(({ sign, steps }) =>
                  Array.from({ length: Math.min(steps, 3) }, (_, i) => band(`${sign}${i}`, sx(sign * 2 ** -i), sx(sign * 2 ** -(i + 1)), wx(sign, i), wx(sign, i + 1), i)),
                )}
                <g clipPath={`url(#${uid}-top)`} pointerEvents="none">
                  {wallSides.map(({ sign, steps }) => {
                    const negative = signed && sign < 0;
                    return (
                      <g key={sign}>
                        {Array.from({ length: steps }, (_, i) => {
                          const xs = sample(2 ** -(i + 1), 2 ** -i, 24);
                          return <path key={i} d={`${poly(xs.map((x) => [sx(sign * x), sy(sign ** wallP * x ** -wallP)]))}V${sy(0)}H${sx(sign * xs[0])}Z`} fill={negative ? hatch : AREA} fillOpacity={negative ? 0.75 : shade(i)} stroke={AREA} />;
                        })}
                        <path d={wallCurve(sign)} fill="none" stroke={CURVE} strokeWidth={2.8} />
                        <line x1={sx(sign * 2 ** -steps)} x2={sx(sign * 2 ** -steps)} y1={sy(0)} y2={sy(sign ** wallP * 2 ** (steps * wallP))} stroke={MOVING} strokeWidth={2} />
                      </g>
                    );
                  })}
                </g>
                {wallSides.map(({ sign, key, steps, name }) => {
                  const other = sign < 0 ? right : left;
                  return (
                    <g key={key}>
                      {Array.from({ length: steps }, (_, i) => bar(`${key}${i}`, wx(sign, i), wx(sign, i + 1), wallTile(i), i, { negative: signed && sign < 0, strong: signed && i >= other }))}
                      <line x1={wx(sign, 0)} x2={wx(sign, WALL_STEPS)} y1={barZero} y2={barZero} stroke={AXIS} />
                      <line x1={wx(sign, steps)} x2={wx(sign, steps)} y1={lowTop} y2={lowEnd} stroke={MOVING} strokeWidth={2} />
                      <g textAnchor="middle" fill={LABEL} fontSize={phone ? 10 : 12}>
                        {Array.from({ length: WALL_STEPS + 1 }, (_, i) => i !== steps && i < WALL_STEPS && (!phone || (i % 2 === 0 && Math.abs(i - steps) > 1)) && <text key={i} x={wx(sign, i)} y={lowEnd + 18}>{name}{small(i)}</text>)}
                        <text x={wx(sign, steps)} y={lowEnd + 18} fontWeight={700} fill={MOVING}>{name}{small(steps)}</text>
                      </g>
                    </g>
                  );
                })}
                <line x1={(start + end) / 2} x2={(start + end) / 2} y1={TOP} y2={lowEnd} stroke={AXIS} strokeWidth={1.6} />
                <text x={(start + end) / 2} y={17} textAnchor="middle" fontWeight={600} fill={LABEL}>wall at x = 0</text>
                <text x={end} y={17} textAnchor="end" fontWeight={700} fill={AREA}>total {num(net)}</text>
                <text x={(start + end) / 2} y={total - 6} textAnchor="middle" fontWeight={600} fill="var(--text-primary)">Distance to 0: each step halves it</text>
                {wallStep < 26 && signed && wallSides.map(({ sign, key, name }) => <text key={key} x={wx(sign, 0)} y={lowTop - 7} textAnchor={sign < 0 ? 'start' : 'end'} fontWeight={600} fill="var(--text-primary)" {...HALO}>each: {name}0.693</text>)}
                {wallSides.map(({ sign, key, steps }) => <g key={key}>{handle(key, wx(sign, steps), barZero, MOVING)}</g>)}
              </>
            )}
          </svg>
        </div>

        <div className="viz-legend">
          {isWall
            ? `Drag the two cutoffs toward the wall. A tile has the same shade on the curve and on the ruler. ${signed ? 'Hatched tiles are below the axis and count as minus. A thick edge marks a tile without a partner.' : 'An arrow marks a bar that is too tall for the picture.'}`
            : `Drag the cutoff${isSpike ? ' and the spike' : ' and the curve'}. An outlined copy of the last tile stretches with the cutoff. A tile has the same shade on the curve, on the ruler and in the box. Its number is its area. An arrow marks a bar that is too tall for the picture.`}
        </div>

        <div className="viz-controls-row">
          {isWall ? (
            <>
              {slider('Left cutoff', left, `−${small(left)}`, [1, WALL_STEPS], 1, (value) => setSide('left', value))}
              {slider('Right cutoff', right, small(right), [1, WALL_STEPS], 1, (value) => setSide('right', value))}
            </>
          ) : (
            <>
              {slider('Power p', p, `p = ${short(p)}`, pRange, 0.05, setP)}
              {slider(isSpike ? 'Cut at height' : 'Cutoff T', n, `${isSpike ? '' : 'T = '}${cutText(n)}`, [1, reach], 1, setN)}
              {slider('Area of the box', box, short(box), BOX_RANGE[mode], 0.1, (value) => change({ box: value, bet: null, tested: false }))}
              {isSpike && slider('Turn the sheet over', turn, `${num(turn * 100, 0)}%`, [0, 1], 0.1, (value) => change({ turn: value }))}
            </>
          )}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">{isWall ? (power === 1 ? 'Does the Total Depend on How You Approach 0?' : 'Can This Area Be −2?') : settled ? 'The Factor Decides' : 'Will the Box Ever Fill?'}</h2>
        </div>

        <div className="math-readout-box">
          {!isWall && (
            <div className="readout-row">
              <span>Whole area{settled && <><br /><strong>{law.finite ? 'converges' : 'diverges'}</strong></>}</span>
              {settled ? (
                <span style={{ display: 'grid', gap: '0.6rem', justifyItems: 'end' }}>
                  <MathTex tex={law.limit} />
                  <MathTex tex={law.value} />
                  {!law.finite && <span>no finite limit</span>}
                </span>
              ) : (
                <MathTex tex={`${law.whole} = \\;?`} />
              )}
            </div>
          )}
          <div className="readout-row">
            <span>{isWall ? 'Up to the cutoffs' : over ? 'Up to the cut, turned over' : isSpike ? `From a ${nearZero(spike.a)} to 1` : 'Up to the cutoff'}</span>
            <MathTex
              tex={
                isWall
                  ? String.raw`\int_{-1}^{-${small(left)}} + \int_{${small(right)}}^{1} ${equals(net)}`
                  : over
                    ? String.raw`1 + \int_1^{${cutTex(at)}} \frac{dy}{${overPower('y', mirrorPower(p))}} ${equals(sum, limits)}`
                    : isSpike
                      ? String.raw`\int_a^1 \frac{dx}{${overPower('x', short(p))}} ${equals(spike.fromA, limits)}`
                      : String.raw`\int_1^{${cutTex(at)}} \frac{dx}{${overPower('x', short(p))}} ${equals(sum, limits)}`
              }
            />
          </div>
          {isSpike && !over && (
            <div className="readout-row">
              <span>Strip from 0 to a</span>
              <MathTex tex={String.raw`a \cdot ${cutTex(at)} ${equals(spike.strip)}`} />
            </div>
          )}
        </div>

        {!isWall && (
          <div className="preset-pills" role="group" aria-label="Will the box ever fill?">
            {pill('It will fill', bet === 'fills', () => change({ bet: 'fills' }))}
            {pill('It never fills', bet === 'never', () => change({ bet: 'never' }))}
            {bet && !settled && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={(event) => {
                  // This button goes away, so the focus moves to the answers. On a phone the picture can be above the screen.
                  (event.currentTarget.previousElementSibling as HTMLElement).focus({ preventScroll: true });
                  svgRef.current!.scrollIntoView({ block: 'nearest' });
                  change({ n: Math.max(n, test), reach: test > reach ? LONG : reach, moved: true });
                }}
              >
                Show me
              </button>
            )}
          </div>
        )}

        <div className="insight-callout" aria-live="polite">{explain(view, settled, limits)}</div>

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

export default ImproperIntegralsViz;
