import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { MathTex } from '../../components/MathTex';
import { buildTicks, chooseGridStep, clamp, createPlotTransform, formatNum, type ViewportBounds } from '../shared/plot';
import { areaOf, branches, FRACTIONS, isWall, snapDistance, snapSize, spread, strength, takeAway, valueAt, wallsOf, type Piece } from './math';

const CURVE = 'var(--math-curve)';
const PIECE = 'var(--math-tangent)';
const LEFT = 'var(--math-area)';
const INPUT = 'var(--math-secant)';
const WALL = 'var(--math-axis)';
const LABEL = 'var(--math-axis-label)';
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 5, strokeLinejoin: 'round' } as const;

const TOP = 26;
const ROW = 27;
const FAR = 30;
const MAX_BOUND = 5.75;

type View = 'take' | 'cover' | 'area' | 'far';

const VIEWS: Array<{ id: View; label: string }> = [
  { id: 'take', label: 'Take away' },
  { id: 'cover', label: 'Multiply by the distance' },
  { id: 'area', label: 'Area' },
  { id: 'far', label: 'From far away' },
];

interface State {
  fraction: number;
  /** Which of the pieces of R the student works on. */
  chosen: number;
  view: View;
  size: number;
  zoom: number;
  a: number;
  b: number;
  /** The open prompt, and the student's answer to it. */
  prompt: number | null;
  guess: string | null;
  /** The distance from the wall to x in "Multiply by the distance". */
  d: number;
  /** In "Area", 0 leaves the pieces in place and 1 puts each wall at 0. */
  slide: number;
  /** The smallest and largest size, or distance, that the student has tried. */
  seen: [number, number];
}

interface Prompt {
  title: string;
  description: string;
  ask?: { question: ReactNode; options: string[]; answer: string };
  state: Partial<State>;
}

const PROMPTS: Prompt[] = [
  {
    title: 'Make the wall at −1 disappear',
    description: 'Drag the red dot. The lower graph shows what is left of R after the red piece is taken away.',
    state: {},
  },
  {
    title: 'Can the piece at 2 do it?',
    description: 'Use the piece at the other wall. Can it help to remove the wall at −1?',
    ask: {
      question: 'Now take away a piece at x = 2 instead. Can any size of this piece remove the wall at −1?',
      options: ['Yes, a large one', 'No, no size can'],
      answer: 'No, no size can',
    },
    state: { chosen: 1 },
  },
  {
    title: 'Find the size without a search',
    description: 'Drag x toward the wall. Watch the product of the distance and each height.',
    state: { view: 'cover' },
  },
  {
    title: 'Is one logarithm enough?',
    description: 'Compare ln |(x + 1)(x − 2)| with the real area from 3 to 5.',
    ask: {
      question: 'Someone says that the area under R is one logarithm, ln |(x + 1)(x − 2)|. From 3 to 5 this gives ln 18 − ln 4 = 1.504. Compared with the real area, is it…',
      options: ['Too small', 'Correct', 'Too large'],
      answer: 'Too small',
    },
    state: { view: 'area', size: 4 / 3 },
  },
  {
    title: 'Two walls seen from far away',
    description: 'The pieces of 4/(x² − 1) have sizes −2 and 2. What single piece do they look like from far away?',
    ask: {
      question: 'The pieces are −2/(x + 1) and 2/(x − 1). From far away the two walls look like one wall at 0, so R should look like one piece k/x. Which k?',
      options: ['k = 4', 'k = 2', 'k = 0'],
      answer: 'k = 0',
    },
    state: { fraction: 1, view: 'far', size: 2, a: 2, b: 4 },
  },
  {
    title: 'A wall that is used twice',
    description: 'The bottom of (x + 3)/(x − 1)² has the same factor two times. Try the same method.',
    ask: {
      question: 'Which piece A/(x − 1) removes the wall at 1?',
      options: ['A = 1', 'A = 4', 'None'],
      answer: 'None',
    },
    state: { fraction: 2, a: 2, b: 4 },
  },
];

// Clearly too large at every wall, so the first picture shows a gap between the curves.
const FIRST_SIZE = 2.5;
const START: State = { fraction: 0, chosen: 0, view: 'take', size: FIRST_SIZE, zoom: 1, a: 3, b: 5, prompt: 0, guess: null, d: 1, slide: 0, seen: [FIRST_SIZE, FIRST_SIZE] };

const minus = (text: string) => text.replace('-', '−');
const num = (value: number, digits = 3) => minus(formatNum(value, digits));
const short = (value: number) => minus(`${Number(value.toFixed(2))}`);
/** Thirds are written as fractions: 4/3, not 1.33. */
const isThird = (k: number) => Math.abs(k * 3 - Math.round(k * 3)) < 1e-6 && Math.abs(k - Math.round(k)) > 1e-6;
const plain = (k: number) => (isThird(k) ? `${Math.round(k * 3)}/3` : `${Number(k.toFixed(2))}`);
const sizeName = (k: number) => minus(plain(k));
/** The distance to a wall: x + 1, x − 2, or x. */
const distance = (c: number) => (c === 0 ? 'x' : `x ${c < 0 ? '+' : '−'} ${Math.abs(c)}`);
const bottom = ({ c, m }: Piece) => (m === 2 ? `(${distance(c)})²` : c === 0 ? 'x' : `(${distance(c)})`);
const pieceName = (p: Piece) => `${isThird(p.k) ? `(${sizeName(p.k)})` : sizeName(p.k)}/${bottom(p)}`;
const pieceTex = (p: Piece) => String.raw`\frac{${plain(p.k)}}{${bottom(p).replace('−', '-').replace('²', '^2').replace(p.m === 1 ? /[()]/g : /$^/, '')}}`;

/** The one-logarithm answer, ln |(x + 1)(x − 2)|, takes both sizes as 1. */
const ONE_LOG: Piece[] = [{ c: -1, k: 1, m: 1 }, { c: 2, k: 1, m: 1 }];
const nearWall = (s: State) => s.seen[0] <= 0.1;

function explain(s: State, piece: Piece): string {
  const { pieces, id } = FRACTIONS[s.fraction];
  const target = pieces[s.chosen];
  const other = pieces[1 - s.chosen];
  const left = takeAway(pieces, piece);
  const wall = short(piece.c);
  const right = Math.abs(piece.k - target.k) < 1e-9;
  const letter = piece.m === 2 ? 'C' : 'A';
  const ask = s.prompt === null ? undefined : PROMPTS[s.prompt].ask;
  const verdict = !ask || !s.guess ? '' : s.guess === ask.answer ? 'You were right. ' : `“${s.guess}” is not right. `;
  const chose = s.guess ? `You chose “${s.guess}”. ` : '';
  const tested = s.seen[0] !== s.seen[1];
  const define = `R has no height at x = ${wallsOf(pieces).map(short).join(' and x = ')}. Call ${id === 'repeated' ? 'this place a wall' : 'these places walls'}. `;

  if (s.view === 'far') {
    const sum = pieces[0].k + pieces[1].k;
    if (s.zoom < 10) return `${chose}Zoom out. Each step makes the axis longer and the heights smaller by the same factor, so a curve k/x always looks the same. Watch the two walls come together.`;
    if (Math.abs(piece.k - sum) > 1e-9) return `The two walls now look like one. Change k until what is left lies flat on the axis on both sides of the walls.`;
    return sum === 0
      ? `${verdict}The sizes add: −2 + 2 = 0. From far away the two pieces cancel, and there is no 1/x part. R falls much faster, like 4/x². Try the first fraction here too.`
      : `The sizes add: 4/3 + 5/3 = 3. From far away R is like 3/x. The top is 3x − 1 and the bottom starts with x², so this is the same 3.`;
  }

  if (s.view === 'area') {
    const { a, b } = s;
    const [taken, rest] = [areaOf(piece, a, b), areaOf(target, a, b) + areaOf(other, a, b) - areaOf(piece, a, b)];
    const total = `${num(taken)} ${rest < 0 ? '−' : '+'} ${num(Math.abs(rest))} ≈ ${num(taken + rest, 2)}`;
    const log = (p: Piece) => `${sizeName(p.k)} · ln (${short(b - p.c)}/${short(a - p.c)}) = ${num(areaOf(p, a, b))}`;
    if (s.slide > 0 && s.slide < 1) return `${right ? 'Each' : 'The red'} region moves with its wall. It keeps its shape, so it keeps its area. ${right ? '' : 'What is left is not one simple piece, so it stays. '}Slide until the wall is at 0.`;
    if (!right) {
      return s.slide === 1 && piece.m === 1
        ? `The red piece is now ${letter} times the curve 1/t, so its area is ${log(piece)}. But what is left is not one simple piece, so it cannot go to 1/t. Change ${letter} until it is.`
        : `The two areas always add up to the area under R: ${total}. But what is left is not one simple piece yet. Change ${letter} until it is.`;
    }
    if (s.slide === 1) {
      const lands = `Each wall is at t = 0 now, so the bounds ${short(a)} and ${short(b)} land at their distances from the wall. `;
      if (id === 'repeated') return `${lands}1/(x − 1) lands on 1/t, so its area is ${log(pieces[0])}. But 4/(x − 1)² becomes 4/t². It meets the dashed curve 4/t only at t = 1, so it is not a multiple of 1/t. The power rule gives its area, ${num(areaOf(pieces[1], a, b))}. Together: ${total}.`;
      return `${lands}The red piece is ${sizeName(piece.k)} times 1/t, from ${short(a - piece.c)} to ${short(b - piece.c)}: ${log(piece)}. What is left is ${sizeName(other.k)} times 1/t, from ${short(a - other.c)} to ${short(b - other.c)}: ${log(other)}. Together: ${total}.`;
    }
    if (ask && s.guess) {
      const claim = ONE_LOG.reduce((sum, p) => sum + areaOf(p, a, b), 0);
      return `${verdict}${num(claim)} is too small. The real area is ${num(taken + rest, 2)}. The one logarithm splits into 1 · ln (${short(b + 1)}/${short(a + 1)}) + 1 · ln (${short(b - 2)}/${short(a - 2)}). This is the area under the dashed curve, where both sizes are 1. The gap up to R is missing. Each logarithm needs the size of its own piece: 4/3 and 5/3. Slide the walls to 0 to see why.`;
    }
    return `Both parts are simple pieces now, and their areas add up to the area under R: ${total}. Slide each wall to 0 and compare the pieces with ${id === 'repeated' ? 'the curve' : 'a curve that you know,'} 1/t.`;
  }

  if (s.view === 'cover') {
    const twice = piece.m === 2;
    if (!tested) return `${twice ? 'The upper curves are already multiplied by the distance x − 1 one time. The rectangles multiply by it again. ' : `The orange line is the distance from the wall at ${wall} to x. Each rectangle is this distance times a height: red for the piece, green for the other piece, blue outline for R. `}The lower graph draws the products.${target.k < 0 ? ' Hatched means negative.' : ''} Drag the orange dot toward the wall.`;
    if (id === 'repeated' && !twice) return 'The red product stays level. But the product of the other piece, 4/(x − 1)², still grows without limit. One distance is not enough for this wall. Choose the piece C/(x − 1)² to multiply by the distance two times.';
    const f = (list: Piece[], x: number) => valueAt(list, x) * (twice ? x - piece.c : 1);
    if (!nearWall(s)) {
      const h = f(pieces, piece.c + s.d);
      return `For R: distance ${short(s.d)} × height ${num(h, 2)} = ${num(s.d * h, 2)}. The red product does not change: half the distance has twice the height. Nearer the wall, the green product gets closer to 0. Where does the product for R go?`;
    }
    const covered = { split: ['(3x − 1)/(x − 2)', '(3x − 1)/(x + 1)'], cancel: ['4/(x − 1)', '4/(x + 1)'], repeated: ['', 'x + 3'] }[id][s.chosen];
    return `R and the red piece arrive at the same product, ${letter} = ${sizeName(target.k)}. At the wall the green height is ordinary, ${num(twice ? 1 : valueAt([other], piece.c), 2)}, and ordinary height × distance 0 = 0. So only ${letter} is left. The quick way: cover ${twice ? 'both copies of the factor' : 'the factor of this wall'} and put x = ${wall} into the rest. ${covered} = ${sizeName(target.k)}.`;
  }

  if (id === 'repeated') {
    if (piece.m === 1) {
      if (!tested) return `${chose}${define}Drag the red dot through all its sizes. The lower graph is R minus the red piece. Does any size remove the wall?`;
      if (s.seen[0] >= 0) return `${chose}The wall is still there. Try the other sizes too, also below 0.`;
      return `${verdict}R goes up on both sides of this wall. The piece goes up on one side and down on the other, so it can never remove both. ${right ? 'At A = 1 only the part that needs a new kind of piece is left' : 'This wall needs a new kind of piece'}: choose C/(x − 1)².`;
    }
    if (right) return 'What is left is 1/(x − 1), a simple piece. R = 4/(x − 1)² + 1/(x − 1). A factor that is used twice needs two pieces.';
    return `The new piece goes the same way on both sides, as R does. What is left still goes ${piece.k < target.k ? 'up' : 'down'} on both sides of the wall.`;
  }

  if (s.prompt === 1 && s.chosen === 1) {
    if (s.seen[0] >= 0) return `${chose}Drag the red dot to test it. Try large sizes and sizes below 0. Watch the wall at −1 on the lower graph.`;
    return `${verdict}At −1 this piece has an ordinary height, ${num(valueAt([piece], -1), 2)}. An ordinary height cannot cancel a wall. Near a wall only its own piece matters, so you can find each piece alone.${right ? ' At 5/3 the wall at 2 is gone, and (4/3)/(x + 1) is left.' : ''}`;
  }
  if (!tested) return `${define}Drag the red dot to change the red piece. The lower graph is R minus that piece. Can you make the wall at ${wall} disappear?`;
  if (right) return `The wall at ${wall} is gone. What is left is one simple piece, ${pieceName(other)}, so there is no second search. Its size is its height at a distance of 1 from its own wall. R = ${pieceName(piece)} + ${pieceName(other)}.`;
  const up = strength(left, piece.c, 1) > 0;
  return `What is left goes ${up ? 'up' : 'down'} on the right side of ${wall} and ${up ? 'down' : 'up'} on the left side. Find the size where this changes over.`;
}

export function PartialFractionsViz() {
  const [state, setState] = useState<State>(START);
  const [width, setWidth] = useState(690);
  const svgRef = useRef<SVGSVGElement>(null);
  // The scale of the area view fits the regions, but it must not change under a finger.
  const held = useRef<ViewportBounds | null>(null);
  const drag = useRef<{ handle: string; grip: number } | null>(null);
  const uid = useId();

  // Draw at the real size, so labels stay readable on a phone.
  useEffect(() => {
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

  const { view, zoom, a, b, prompt, guess, d } = state;
  const fraction = FRACTIONS[state.fraction];
  const { pieces } = fraction;
  const target = pieces[state.chosen];
  const far = view === 'far';
  const isArea = view === 'area';
  const cover = view === 'cover';
  const slide = isArea ? state.slide : 0;
  const other = pieces[1 - state.chosen];
  // "Multiply by the distance" uses the true piece, but its size is not named before x is near the wall.
  const size = cover ? target.k : state.size;
  const hidden = cover && !nearWall(state);
  const repeated = fraction.id === 'repeated';
  const piece: Piece = far ? { c: 0, k: size, m: 1 } : { ...target, k: size };
  const letter = far ? 'k' : piece.m === 2 ? 'C' : 'A';
  const right = !far && Math.abs(size - target.k) < 1e-9;
  const ask = prompt === null ? undefined : PROMPTS[prompt].ask;
  const asking = ask !== undefined && guess === null;

  const change = (next: Partial<State>) => setState((prev) => ({ ...prev, ...next }));
  const span = ([lo, hi]: [number, number], value: number): [number, number] => [Math.min(lo, value), Math.max(hi, value)];
  // Stay at least 1 away from the other wall.
  const reach = repeated ? 1.5 : Math.min(1.5, Math.abs(other.c - target.c) - 1);
  const setDistance = (value: number) =>
    setState((prev) => {
      const next = snapDistance(value, prev.d, reach);
      return { ...prev, d: next, seen: span(prev.seen, next) };
    });
  const setSize = (value: number) => setState((prev) => ({ ...prev, size: snapSize(value), seen: span(prev.seen, snapSize(value)) }));
  const setZoom = (value: number) => change({ zoom: clamp(value, 1, FAR) });
  const lowest = Math.max(...wallsOf(pieces)) + 1;
  const setBound = (name: 'a' | 'b', value: number) => {
    const to = Math.round(value * 4) / 4;
    change(name === 'a' ? { a: clamp(to, lowest, b - 0.25) } : { b: clamp(to, a + 0.25, MAX_BOUND) });
  };
  const chooseView = (next: View) => {
    const nextSize = far !== (next === 'far') ? (next === 'far' ? 1 : FIRST_SIZE) : state.size;
    const first = next === 'cover' ? 1 : nextSize;
    change({ view: next, prompt: null, guess: null, zoom: 1, d: 1, slide: 0, size: nextSize, seen: [first, first] });
  };

  // Two graphs with the same x-axis and the same scale. When zoom grows, x is longer and heights are smaller, so k/x keeps its shape.
  const phone = width < 480;
  const font = phone ? 11 : 13;
  const start = phone ? 24 : 34;
  const plotW = width - start - 8;
  const plotH = phone ? 185 : 235;
  const walls = wallsOf(pieces);
  const gap = isArea ? 48 + ROW : 48;
  const low = TOP + plotH + gap;
  const height = low + plotH + (isArea ? 24 + ROW : 10);
  const [heightR, heightP] = [a, b].reduce<number[][]>(([r, p], x) => [[...r, valueAt(pieces, x)], [...p, valueAt([piece], x)]], [[], []]);
  const needed = [size, other.k, ...heightR, ...heightP, ...heightR.map((h, i) => h - heightP[i])];
  const window: ViewportBounds = isArea
    ? held.current ?? { xMin: -2, xMax: 7, yMin: 1.1 * Math.min(-0.6, ...needed), yMax: 1.1 * Math.max(2.4, ...needed) }
    : { xMin: -5 * zoom, xMax: 6 * zoom, yMin: -6 / zoom, yMax: 6 / zoom };
  const plot = createPlotTransform(window, plotW, plotH);
  const sx = (x: number) => start + plot.toScreenX(x);
  const sy = (y: number) => TOP + clamp(plot.toScreenY(y), -2 * plotH, 3 * plotH);
  const ly = (y: number) => sy(y) - TOP + low;

  const left = takeAway(pieces, piece);
  // For a wall that is used twice, the upper graph is already multiplied one time.
  const factor = (x: number) => (cover && piece.m === 2 ? x - piece.c : 1);
  const R = (x: number) => valueAt(pieces, x) * factor(x);
  const P = (x: number) => valueAt([piece], x) * factor(x);
  const L = (x: number) => (cover ? valueAt([other], x) : valueAt(left, x)) * factor(x);
  // How far the upper and the lower graph have moved toward a wall at 0.
  const moveP = -piece.c * slide;
  const moveL = right ? -other.c * slide : 0;
  const parts = branches(window.xMin - (isArea ? 2 : 0), window.xMax + (isArea ? 2 : 0), far ? wallsOf(left) : walls);
  const line = (f: (x: number) => number, y: (v: number) => number, move = 0, from = -Infinity, to = Infinity) =>
    parts.map((xs) => xs.filter((x) => x >= from && x <= to)).filter((xs) => xs.length > 1).map((xs) => `M${xs.map((x) => `${sx(x + move).toFixed(1)} ${y(f(x)).toFixed(1)}`).join('L')}`).join('');
  const between = (f: (x: number) => number, g: (x: number) => number, y: (v: number) => number, move = 0) =>
    parts.map((xs) => (isArea ? xs.filter((x) => x >= a && x <= b) : xs)).filter((xs) => xs.length > 0).map((xs) => {
      const all = isArea ? [a, ...xs, b] : xs;
      return `M${[...all.map((x) => [x, f(x)]), ...all.reverse().map((x) => [x, g(x)])].map(([x, v]) => `${sx(x + move).toFixed(1)} ${y(v).toFixed(1)}`).join('L')}Z`;
    }).join('');
  const zero = () => 0;
  // A thin region has no room for its number, so the number goes to the other side of the axis.
  const areaLabel = (h: number, y: (v: number) => number) =>
    Math.abs(y(h) - y(0)) > font + 2 ? y(h / 2) + 4 : y(0) + (h < 0 ? -10 : 20);
  const uncovered = cover && piece.m === (repeated ? 2 : 1);
  const ringLow = !far && !cover && !isWall(left, piece.c);

  // At a distance of 1 from the wall, the height of the piece is its size.
  const handleX = piece.c + zoom + moveP;
  const handleY = size / zoom;
  // The bar needs an x that is not on a wall.
  const dotY = sy(clamp(handleY, window.yMin, window.yMax));
  const barShown = view === 'take' || (far && zoom >= 4);
  const x = piece.c + d;
  // Names go beyond the nearer end of the drawn part, where there is no curve. Before the first move, they go away from the other wall.
  const side = (state.seen[0] + state.seen[1] - 2 * d || other.c - x) > 0 ? -1 : 1;
  const nameX = sx(piece.c + state.seen[side < 0 ? 0 : 1]) + 14 * side;
  const products = [
    { f: R, color: CURVE, text: num(d * R(x), 2) },
    { f: L, color: LEFT, text: num(d * L(x), 2) },
    { f: P, color: PIECE, text: `${letter} = ${hidden ? '?' : sizeName(size)}` },
  ];
  const lineH = font + 3;
  const nameYs = spread(products.map(({ f }) => clamp(ly(d * f(x)), low + 1.5 * lineH, low + plotH - 1.5 * lineH)), lineH);
  const xStep = chooseGridStep(window.xMax - window.xMin);
  const yStep = isArea ? (window.yMax - window.yMin > 6 ? 2 : 1) : 2 / zoom;
  const yTicks = far && zoom > 1 ? [0] : buildTicks(window.yMin, window.yMax, yStep).map((t) => Math.round(t));
  const xTicks = buildTicks(window.xMin, window.xMax, xStep);
  // The names below one graph. A tick that would touch the name of a wall is left out.
  const nameOf = (c: number, full: boolean) => (full && c !== 0 ? `x = ${short(c)}` : short(c));
  const fits = ({ at, full }: { at: number[]; full: boolean }) =>
    at.every((c, i) => i === 0 || sx(c) - sx(at[i - 1]) > 0.3 * font * (nameOf(c, full).length + nameOf(at[i - 1], full).length) + 6);
  const axisNames = (y: number, names: Array<{ c: number; move: number; opacity?: number }>) => (
    <>
      {xTicks.map((t) =>
        names.every(({ c, move, opacity }) => opacity === 0 || Math.abs(sx(t) - sx(c + move)) > (!named ? 50 : phone ? 28 : 34)) && sx(t) < width - 12 && sx(t) > start + 6 && <text key={t} x={sx(t)} y={y} textAnchor="middle" fill={LABEL} fontSize={font - 1}>{short(t)}</text>,
      )}
      {/* Seen from far away, the names would cover each other. */}
      {named
        ? names.filter(({ c }) => named.at.includes(c)).map(({ c, move, opacity }) => <text key={c} x={sx(c + move)} y={y} opacity={opacity} textAnchor="middle" fontWeight={700} fill="var(--text-primary)">{slide > 0 && opacity === undefined ? (slide < 1 ? 'wall' : 't = 0') : nameOf(c, named.full)}</text>)
        : <text x={(sx(walls[0]) + sx(walls[walls.length - 1])) / 2} y={y} textAnchor="middle" fontWeight={700} fill="var(--text-primary)">both walls</text>}
    </>
  );
  // k/x has its own wall at 0. From far away it is one with the other two.
  const drawn = [...walls, ...(far && size !== 0 && zoom < 4 ? [0] : [])].sort((p, q) => p - q);
  // Zooming out, the names lose "x =", then the name 0 goes, then one name serves both walls.
  const named = far ? [{ at: drawn, full: true }, { at: drawn, full: false }, { at: walls, full: false }].find((n) => zoom < 4 && fits(n)) : { at: walls, full: true };
  const names = drawn.map((c) => ({ c, move: c === piece.c ? moveP : 0, opacity: isArea && c !== piece.c ? 1 - slide : undefined }));
  const namesLow = (isArea ? wallsOf(left).filter((c) => isWall(left, c)) : walls).map((c) => ({ c, move: moveL, opacity: isArea && !right ? 1 : undefined }));
  const axisY = TOP + plotH + 17;
  const axisLow = low + plotH + 17;
  const [taken, rest] = [areaOf(piece, a, b), left.reduce((sum, p) => sum + areaOf(p, a, b), 0)];

  const local = (event: PointerEvent) => {
    const box = svgRef.current!.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  const release = () => {
    drag.current = null;
    held.current = null;
    change({});
  };
  const slider = (name: string, label: string, value: number, min: number, max: number, step: number, set: (value: number) => void) => ({
    'data-drag': name,
    role: 'slider',
    tabIndex: 0,
    'aria-label': label,
    'aria-valuemin': min,
    'aria-valuemax': Number(max.toFixed(2)),
    'aria-valuenow': Number(value.toFixed(2)),
    onKeyDown: (event: KeyboardEvent) => {
      const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
      if (!by) return;
      event.preventDefault();
      set(value + by * step);
    },
  });

  const pill = (key: string, text: ReactNode, on: boolean, onClick: () => void) => (
    <button key={key} type="button" className={`btn btn-sm ${on ? 'is-selected' : ''}`} aria-pressed={on} onClick={onClick}>
      {text}
    </button>
  );
  /** The known curve 1/t, where a moved piece lands. A piece with a square is compared with k/t, which it does not match. */
  const known = ({ k, m }: Piece, y: (v: number) => number) => (
    <g opacity={slide} fill="none">
      {[1, ...(m === 2 ? [k] : [])].map((h, i) => (
        <path key={i} d={`M${Array.from({ length: 140 }, (_, j) => 0.05 * (j + 1)).map((t) => `${sx(t).toFixed(1)} ${y(h / t).toFixed(1)}`).join('L')}`} stroke={i ? WALL : LABEL} strokeWidth={2} strokeDasharray={i ? '6 5' : undefined} />
      ))}
      {k !== 1 && <circle cx={sx(1)} cy={y(1)} r={4} fill={LABEL} />}
      <g fontWeight={700} fill={LABEL} {...HALO}>
        <text x={sx(1) - 7} y={y(1) + 14} textAnchor="end">1/t</text>
        {m === 2 && <text x={sx(2) + 8} y={y(k / 2) - 6} fill="var(--text-primary)">{sizeName(k)}/t</text>}
      </g>
    </g>
  );
  /** The distances from a wall to both bounds. After the move they are the t-values. */
  const ruler = (c: number, move: number, y: number) => (
    <g fontWeight={700} fill={INPUT}>
      <path d={`M${sx(c + move)} ${y}H${sx(b + move)}M${sx(c + move)} ${y - 5}v10M${sx(a + move)} ${y - 5}v10M${sx(b + move)} ${y - 5}v10`} stroke={INPUT} strokeWidth={2.4} fill="none" />
      {sx(b) - sx(a) > 2 * font && <text x={sx(a + move) - 5} y={y - 5} textAnchor="end" {...HALO}>{short(a - c)}</text>}
      <text x={sx(b + move) - 5} y={y - 5} textAnchor="end" {...HALO}>{short(b - c)}</text>
      <text x={sx(c + move) - 6} y={y + 4} textAnchor="end" fontSize={font - 1}>{phone ? 'from ' : 'distance from '}{short(c)}</text>
    </g>
  );
  const range = (label: string, shown: string, value: number, min: number, max: number, step: number, set: (value: number) => void) => (
    <label className="control-field">
      <div className="control-label-row">
        <span>{label}</span>
        <span className="mono-val">{shown}</span>
      </div>
      <input className="range-slider" type="range" min={min} max={max} step={step} value={value} aria-label={label} aria-valuetext={shown} onChange={(event) => set(Number(event.target.value))} />
    </label>
  );
  const times = cover && piece.m === 2 ? ` × (${distance(piece.c)})` : '';

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose a fraction">
            {FRACTIONS.map((item, i) =>
              pill(item.id, <MathTex tex={item.tex} />, state.fraction === i, () => {
                const [from, to] = item.bounds;
                setState({ ...START, fraction: i, view: far && item.id === 'repeated' ? 'take' : view, size: far && item.id !== 'repeated' ? 1 : FIRST_SIZE, a: from, b: to, prompt: null, seen: view === 'cover' ? [1, 1] : START.seen });
              }),
            )}
          </div>
          <div className="preset-pills" role="group" aria-label="Choose a view">
            {VIEWS.filter((v) => !repeated || v.id !== 'far').map((v) => pill(v.id, v.label, view === v.id, () => chooseView(v.id)))}
          </div>
        </div>

        <div className="insight-callout" aria-live="polite" style={{ marginBottom: '0.75rem', minHeight: phone ? '11.3rem' : '6.4rem' }}>
          {asking ? (
            <>
              {ask.question}
              <div className="preset-pills" role="group" aria-label="Your prediction" style={{ marginTop: '0.55rem' }}>
                {ask.options.map((option) => pill(option, option, false, () => change({ guess: option })))}
              </div>
            </>
          ) : (
            // Keep x − 1 and 1 · ln 3 on one line.
            explain(state, piece).replace(/x ([+−]) (\d)/g, 'x\u00a0$1\u00a0$2').replace(/ · ln /g, '\u00a0·\u00a0ln\u00a0')
          )}
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${width} ${height}`}
            style={{ aspectRatio: `${width} / ${height}`, touchAction: 'pan-y' }}
            fontSize={font}
            fontFamily="var(--font-sans)"
            role="group"
            aria-label={
              cover
                ? `Upper graph: R, the piece ${letter}/${bottom(piece)} and rectangles from the wall to x. Lower graph: the distance to the wall times each height.`
                : `Upper graph: R and the piece ${pieceName(piece)}. Lower graph: what is left after the piece is taken away.${far ? '' : ` The wall at ${short(piece.c)} is ${isWall(left, piece.c) ? 'still there' : 'gone'}.`}`
            }
            onPointerDown={(event) => {
              const handle = (event.target as Element).closest('[data-drag]')?.getAttribute('data-drag');
              if (!handle) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              const at = local(event);
              drag.current = { handle, grip: handle === 'size' ? dotY - at.y : sx(handle === 'd' ? x : (handle === 'a' ? a : b) + moveP) - at.x };
              if (handle === 'size' && isArea) held.current = window;
            }}
            onPointerMove={(event) => {
              if (!drag.current) return;
              const { handle, grip } = drag.current;
              const at = local(event);
              if (handle === 'size') setSize(plot.toWorldY(at.y + grip - TOP) * zoom);
              else if (handle === 'd') setDistance(plot.toWorldX(at.x + grip - start) - piece.c);
              else setBound(handle as 'a' | 'b', plot.toWorldX(at.x + grip - start) - moveP);
            }}
            onPointerUp={release}
            onPointerCancel={release}
          >
            <defs>
              <clipPath id={`${uid}-top`}><rect x={start} y={TOP} width={plotW} height={plotH} /></clipPath>
              <clipPath id={`${uid}-low`}><rect x={start} y={low} width={plotW} height={plotH} /></clipPath>
              {[PIECE, LEFT].map((color, i) => (
                <pattern key={color} id={`${uid}-hatch${i}`} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width={2} height={6} fill={color} />
                </pattern>
              ))}
            </defs>

            {/* Grid. There is no y-axis line, because it would look like a wall. */}
            <g stroke="var(--math-grid-major)">
              {xTicks.map((t) => <path key={t} d={`M${sx(t)} ${TOP}V${TOP + plotH}M${sx(t)} ${low}V${low + plotH}`} />)}
              {yTicks.map((t) => <path key={t} d={`M${start} ${sy(t)}h${plotW}M${start} ${ly(t)}h${plotW}`} stroke={t === 0 ? WALL : undefined} />)}
            </g>
            <g fill={LABEL} fontSize={font - 1}>
              {yTicks.map((t) => [sy(t), ly(t)].map((y) => <text key={`${t} ${y}`} x={start - 5} y={y + 4} textAnchor="end">{short(t)}</text>))}
            </g>
            <g stroke={WALL} strokeWidth={1.8}>
              {names.map(({ c, move, opacity }) => <line key={c} x1={sx(c + move)} x2={sx(c + move)} y1={TOP} y2={TOP + plotH} opacity={opacity} />)}
              {(cover ? walls.filter((c) => !uncovered || c !== piece.c) : [...new Set([...walls, ...names.map((n) => n.c)])].filter((c) => isWall(left, c))).map((c) => <line key={c} x1={sx(c + moveL)} x2={sx(c + moveL)} y1={low} y2={low + plotH} />)}
            </g>
            {axisNames(axisY, names)}
            {isArea && axisNames(axisLow, namesLow)}

            <g fontWeight={700} fill="var(--text-primary)">
              <text x={start} y={17}>
                <tspan fill={CURVE}>R(x){times}</tspan> and <tspan fill={PIECE}>the piece{times}</tspan>{cover && <>, with <tspan fill={LEFT}>{phone ? 'the other' : 'the other piece'}</tspan></>}
              </text>
              <text x={start} y={low - 8} fill={cover ? undefined : LEFT}>{cover ? `Distance × height, drawn as x moves` : 'What is left'}</text>
            </g>

            <g clipPath={`url(#${uid}-top)`} pointerEvents="none">
              {isArea ? (
                <>
                  <path d={between(P, zero, sy, moveP)} fill={size < 0 ? `url(#${uid}-hatch0)` : PIECE} fillOpacity={size < 0 ? 0.6 : 0.3} />
                  {/* Hatched where the piece is above R, as in the lower graph. */}
                  <g opacity={1 - slide}>
                    <path d={between((x) => Math.max(R(x), P(x)), P, sy)} fill={LEFT} fillOpacity={0.28} />
                    <path d={between((x) => Math.min(R(x), P(x)), P, sy)} fill={`url(#${uid}-hatch1)`} fillOpacity={0.6} />
                  </g>
                  {slide > 0 && known(piece, sy)}
                </>
              ) : cover ? (
                // Distance × height, as rectangles from the wall to x. The red and the green one add up to R. Hatched means a negative product.
                <>
                  <path d={`M${sx(piece.c)} ${sy(0)}H${sx(x)}V${sy(P(x))}H${sx(piece.c)}Z`} fill={size < 0 ? `url(#${uid}-hatch0)` : PIECE} fillOpacity={size < 0 ? 0.6 : 0.3} />
                  <path d={`M${sx(piece.c)} ${sy(P(x))}H${sx(x)}V${sy(R(x))}H${sx(piece.c)}Z`} fill={d * L(x) < 0 ? `url(#${uid}-hatch1)` : LEFT} fillOpacity={d * L(x) < 0 ? 0.6 : 0.28} />
                  <path d={`M${sx(piece.c)} ${sy(0)}H${sx(x)}V${sy(R(x))}H${sx(piece.c)}Z`} fill="none" stroke={CURVE} strokeWidth={2} />
                </>
              ) : (
                <path d={between(R, P, sy)} fill={LEFT} fillOpacity={0.12} />
              )}
              <path d={line(P, sy, moveP)} fill="none" stroke={PIECE} strokeWidth={2.2} />
              {/* The one-logarithm answer of prompt 4 stays beside R until the pieces move away. */}
              {isArea && ask && guess && <path d={line((x) => valueAt(ONE_LOG, x), sy, 0, 2.01)} fill="none" stroke={WALL} strokeWidth={2.2} strokeDasharray="6 5" opacity={1 - slide} />}
              <path d={line(R, sy)} fill="none" stroke={CURVE} strokeWidth={2.8} opacity={1 - 0.85 * slide} />
            </g>
            <g clipPath={`url(#${uid}-low)`} pointerEvents="none">
              {cover ? (
                <>
                  {products.map(({ f, color }) => (
                    <path key={color} d={line((v) => (v - piece.c) * f(v), ly, 0, piece.c + state.seen[0], piece.c + state.seen[1])} fill="none" stroke={color} strokeWidth={2.8} />
                  ))}
                  {/* The red dot is smaller, so an equal product stays visible around it. */}
                  {products.map(({ f, color, text }, i) => (
                    <g key={color}>
                      <path d={`M${sx(x)} ${ly(d * f(x))}H${nameX - 10 * side}L${nameX - 2 * side} ${nameYs[i]}`} fill="none" stroke={color} strokeWidth={1.2} strokeDasharray="2 3" />
                      <circle cx={sx(x)} cy={ly(d * f(x))} r={color === PIECE ? 4 : 7.5} fill={color} stroke="var(--math-handle-ring)" strokeWidth={1.5} />
                      <text x={nameX} y={nameYs[i] + 5} textAnchor={side < 0 ? 'end' : 'start'} fontWeight={700} fill={color} {...HALO}>{text}</text>
                    </g>
                  ))}
                  {uncovered && !hidden && [size, 0].map((h) => <circle key={h} cx={sx(piece.c)} cy={ly(h)} r={6} fill="var(--math-canvas-bg)" stroke={h ? CURVE : LEFT} strokeWidth={2.6} />)}
                </>
              ) : (
                <>
                  {isArea ? (
                    <>
                      <path d={between((x) => Math.max(0, L(x)), zero, ly, moveL)} fill={LEFT} fillOpacity={0.28} />
                      <path d={between((x) => Math.min(0, L(x)), zero, ly, moveL)} fill={`url(#${uid}-hatch1)`} fillOpacity={0.6} />
                      {slide > 0 && right && known(other, ly)}
                    </>
                  ) : (
                    <path d={between(L, zero, ly)} fill={LEFT} fillOpacity={0.12} />
                  )}
                  <path d={line(L, ly, moveL)} fill="none" stroke={LEFT} strokeWidth={2.8} strokeDasharray={right ? undefined : '7 4'} />
                </>
              )}
            </g>

            <g pointerEvents="none">
              {/* One height: the space between the curves above is the height below. */}
              {barShown && (
                <g stroke={LEFT} strokeWidth={4}>
                  <line clipPath={`url(#${uid}-top)`} x1={sx(handleX)} x2={sx(handleX) + 0.01} y1={sy(P(handleX))} y2={sy(R(handleX))} />
                  <line x1={sx(handleX)} x2={sx(handleX)} y1={ly(0)} y2={ly(L(handleX))} clipPath={`url(#${uid}-low)`} />
                </g>
              )}
              {(cover || view === 'take') && (
                <>
                  <line x1={sx(piece.c)} x2={sx(cover ? x : handleX)} y1={sy(0)} y2={sy(0)} stroke={INPUT} strokeWidth={4} />
                  <text x={sx(piece.c + (cover ? d : 1) / 2)} y={sy(0) + ((cover ? P(x) : size) < 0 ? -12 : 20)} textAnchor="middle" fontWeight={700} fill={INPUT} {...HALO}>{cover ? short(d) : 1}</text>
                </>
              )}
              {ringLow && !repeated && slide === 0 && <circle cx={sx(piece.c + moveL)} cy={ly(valueAt([other], piece.c))} r={5} fill="var(--math-canvas-bg)" stroke={LEFT} strokeWidth={2.4} />}
              {right && ((view === 'take' && !repeated) || slide > 0) && (
                <>
                  <circle cx={sx(other.c + 1 + moveL)} cy={ly(other.k)} r={5} fill={LEFT} stroke="var(--math-handle-ring)" strokeWidth={2} />
                  <text x={sx(other.c + 1 + moveL) + 10} y={ly(other.k) - 7} fontWeight={700} fill={LEFT} {...HALO}>{sizeName(other.k)}</text>
                </>
              )}
            </g>

            {isArea && (
              <>
                <g pointerEvents="none">
                  {[a, b].map((x) => (
                    <g key={x} stroke={INPUT} strokeDasharray="3 4">
                      <path d={`M${sx(x + moveP)} ${sy(0)}V${axisY - 14}m0 18V${axisY + ROW - 4}`} />
                      <path d={`M${sx(x + moveL)} ${slide === 0 ? axisY + ROW : ly(0)}V${ly(0)}${right ? `V${axisLow - 14}m0 18V${axisLow + ROW - 4}` : ''}`} />
                    </g>
                  ))}
                  {ruler(piece.c, moveP, axisY + ROW - 4)}
                  {right && ruler(other.c, moveL, axisLow + ROW - 4)}
                  {!asking && (
                    <g fontWeight={700} textAnchor="middle" {...HALO}>
                      {Math.abs(taken) > 0.02 && <text x={sx((a + b) / 2 + moveP)} y={areaLabel(P((a + b) / 2), sy)} fill={PIECE}>{num(taken)}</text>}
                      <text x={sx((a + b) / 2 + moveL)} y={areaLabel(L((a + b) / 2), ly)} fill={LEFT}>{num(rest)}</text>
                    </g>
                  )}
                </g>
                {(['a', 'b'] as const).map((name) => {
                  const x = name === 'a' ? a : b;
                  return (
                    <g key={name} style={{ cursor: 'ew-resize' }} {...slider(name, name === 'a' ? 'Left bound a' : 'Right bound b', x, name === 'a' ? lowest : a + 0.25, name === 'a' ? b - 0.25 : MAX_BOUND, 0.25, (v) => setBound(name, v))}>
                      <circle cx={sx(x + moveP)} cy={sy(0)} r={20} fill="transparent" />
                      <circle cx={sx(x + moveP)} cy={sy(0)} r={7} fill={INPUT} stroke="var(--math-handle-ring)" strokeWidth={2} />
                    </g>
                  );
                })}
              </>
            )}

            {cover ? (
              <g style={{ cursor: 'ew-resize' }} {...slider('d', `Distance from the wall at ${short(piece.c)} to x`, d, -reach, reach, 0.05, setDistance)}>
                <circle cx={sx(x)} cy={sy(0)} r={22} fill="transparent" />
                <circle cx={sx(x)} cy={sy(0)} r={9} fill={INPUT} stroke="var(--math-handle-ring)" strokeWidth={2} />
              </g>
            ) : (
              <g style={{ cursor: 'ns-resize' }} {...slider('size', `Size ${letter} of the piece`, size, -5, 5, 1 / 12, setSize)}>
                <circle cx={sx(handleX)} cy={dotY} r={22} fill="transparent" />
                <circle cx={sx(handleX)} cy={dotY} r={9} fill={PIECE} stroke="var(--math-handle-ring)" strokeWidth={2} />
                <text x={sx(handleX) + 14} y={dotY + (size < 0 && dotY + 18 < TOP + plotH ? 18 : -9)} fontWeight={700} fill={PIECE} {...HALO}>{letter} = {sizeName(size)}</text>
              </g>
            )}
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item"><span className="legend-swatch" style={{ background: CURVE }} /><MathTex tex="R(x)" /></span>
          <span className="legend-item">−<span className="legend-swatch" style={{ background: PIECE }} /><MathTex tex={hidden ? pieceTex(piece).replace(/^\\frac\{[^}]*/, String.raw`\frac{${letter}`) : pieceTex(piece)} /></span>
          <span className="legend-item">
            =<span className="legend-swatch" style={{ background: LEFT }} />
            {hidden ? 'the other piece' : right ? <MathTex tex={pieceTex(other)} /> : 'what is left'}
          </span>
          {isArea && ask && guess && slide < 1 && <span className="legend-item"><span className="legend-swatch" style={{ height: 0, borderRadius: 0, borderTop: `2px dashed ${WALL}` }} />one logarithm</span>}
          {!far && <span className="legend-item"><span className="legend-swatch" style={{ background: WALL, width: 2, height: 14 }} />wall</span>}
        </div>

        <div className="viz-controls-row">
          {!far && (
            <div className="control-field">
              <div className="control-label-row"><span>Piece to take away</span></div>
              <div className="preset-pills" role="group" aria-label="Piece to take away">
                {pieces.map((p, i) =>
                  pill(`${i}`, `${p.m === 2 ? 'C' : 'A'}/${bottom(p)}`, state.chosen === i, () => change({ chosen: i, size: FIRST_SIZE, d: 1, slide: 0, seen: cover ? [1, 1] : START.seen, ...(prompt !== 1 && { prompt: null, guess: null }) })),
                )}
              </div>
            </div>
          )}
          {cover
            ? range(`Distance ${distance(piece.c)}`, short(d), d, -reach, reach, 0.05, setDistance)
            : range(`Size ${letter}`, isThird(size) ? `${sizeName(size)} ≈ ${num(size, 2)}` : num(size, 2), size, -5, 5, 1 / 12, setSize)}
          {isArea && range('Slide each wall to 0', slide === 1 ? 'at 0' : `${Math.round(slide * 100)}%`, slide, 0, 1, 0.01, (v) => change({ slide: v }))}
          {far && range('Zoom out', `${short(Number(zoom.toFixed(1)))}×`, Math.log(zoom), 0, Math.log(FAR), 0.01, (v) => setZoom(Math.exp(v)))}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Take away the right piece and a wall disappears</h2>
        </div>
        <p style={{ margin: 0 }}>
          A wall is a value of x where the bottom of the fraction is 0. A piece <MathTex tex={String.raw`\frac{A}{x-c}`} /> has one wall, at c, and we know its area: <MathTex tex={String.raw`A\ln|x-c|`} />. A factor such as <MathTex tex="x^2+1" /> is never 0, so it has no wall, and this method does not find its piece.
        </p>
        <div className="prompt-list">
          {PROMPTS.map((item, i) => (
            <button key={item.title} type="button" className={`prompt-card ${prompt === i ? 'is-active' : ''}`} aria-pressed={prompt === i} onClick={() => setState({ ...START, ...item.state, prompt: i, ...(item.state.view === 'cover' && { seen: [1, 1] }) })}>
              <span className="prompt-title">{i + 1}. {item.title}</span>
              <span className="prompt-desc">{item.description}</span>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}

export default PartialFractionsViz;
