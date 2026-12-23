import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, createPlotTransform, formatNum } from '../shared/plot';
import { CURVES, approach, candidates, placeBox, rest, stepSign, type CurveId, type Spot, type SpotKind } from './math';

const VIEW = { xMin: -3, xMax: 3, yMin: -2.2, yMax: 3.4 };
const MIN_GAP = 0.5;
// Room outside the plot: the ceiling and floor tabs with the shadow, and the interval bar.
const WALL = 70;
const RIGHT = 14;
const TOP = 46;
const BOTTOM = 56;
const SHADOW_X = WALL - 9;
const LANE = 12;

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
const num = (v: number) => minus(formatNum(v));
const round = (v: number, step: number) => Math.round(v / step) / Math.round(1 / step);
const gapText = (v: number) => (v < 1e-4 ? 'less than 0.0001' : formatNum(v, v < 0.05 ? 4 : 2));
const KIND: Record<SpotKind, string> = { level: 'level spot', corner: 'corner', end: 'end' };

type Target = 'top' | 'bottom' | 'a' | 'b' | 'p';

interface Scene {
  title: string;
  desc: string;
  curve: CurveId;
  a: number;
  b: number;
  open?: boolean;
  /** Start with the ceiling and the floor already at rest. */
  resting?: boolean;
  /** Bring in P here once the question is answered. */
  p?: number;
  /** P carries a floor here, not a ceiling. */
  floorAtP?: boolean;
  ask?: { text: string; options: string[]; right: string };
  test: string;
  learned: string;
}

const SCENES: Scene[] = [
  {
    title: 'Lower the ceiling',
    desc: 'Where does it stop?',
    curve: 'cubic',
    a: -1.9,
    b: 1.8,
    test: 'Drag the ceiling down until it touches the solid piece of the graph. Then raise the floor until it touches from below.',
    learned:
      'Both stopped at level spots. Where the ceiling touches, it lies along the graph, so it is the tangent line, with slope 0. Its height is the absolute maximum. The floor gives the absolute minimum.',
  },
  {
    title: 'Put a ceiling on a slope',
    desc: 'Can it rest there?',
    curve: 'cubic',
    a: -1.9,
    b: 1.8,
    p: 0,
    ask: {
      text: 'Could a level ceiling rest on a point between a and b where the slope is not 0?',
      options: ['Yes', 'No'],
      right: 'No',
    },
    test: 'P carries its own ceiling, the dashed line. The thick part of the graph sticks up through it. Drag P until nothing sticks up.',
    learned:
      'On a slope, the graph always sticks up through the ceiling on one side of P. That piece shrank to nothing only where the graph is level. So if a top between a and b has a slope, that slope is 0.',
  },
  {
    title: 'Move an end',
    desc: 'Where does the maximum go?',
    curve: 'cubic',
    a: -1.9,
    b: 1.8,
    resting: true,
    ask: {
      text: 'You will drag b from 1.80 to 2.60. What will happen to the place where the ceiling rests?',
      options: ['It stays on the hill', 'It slides to the right', 'It jumps to b'],
      right: 'It jumps to b',
    },
    test: 'Drag b slowly to 2.60 and watch where the ceiling touches.',
    learned:
      'When b passed about 2.19, the resting place jumped from x = −1.10 to b, where the slope is not 0. If you only solve f′ = 0, you miss it. The Extreme Value Theorem promises a resting place: if a graph is continuous on [a, b], with both ends included, the ceiling and the floor always touch a point.',
  },
  {
    title: 'Remove the ends',
    desc: 'Is there still a highest point?',
    curve: 'cubic',
    a: -1.9,
    b: 2.6,
    open: true,
    p: 2.2,
    ask: {
      text: 'The points at a and b are removed. Every point between them stays. Does the piece still have a highest point?',
      options: ['Yes', 'No'],
      right: 'No',
    },
    test: 'Lower the ceiling and see what it touches.',
    learned: 'The ceiling stops at an open ring, a height that no point has.',
  },
  {
    title: 'A flat place',
    desc: 'Is f′ = 0 enough?',
    curve: 'flat',
    a: -1.6,
    b: 1.6,
    p: 0,
    ask: {
      text: 'This graph has slope 0 at x = 0. Which one will rest there?',
      options: ['The ceiling', 'The floor', 'Neither'],
      right: 'Neither',
    },
    test: 'Lower the ceiling and raise the floor.',
    learned:
      'Both rest on the ends. At x = 0 the graph is level for a moment, but a ceiling there is blocked on the right, and a floor is blocked on the left. A level spot is a place to check. It does not always win.',
  },
  {
    title: 'Two wells and a hill',
    desc: 'How many places can win?',
    curve: 'wells',
    a: -2.45,
    b: 2.1,
    p: 0,
    ask: {
      text: 'The hill at x = 0 is higher than every point near it. Will the ceiling rest on it?',
      options: ['Yes', 'No'],
      right: 'No',
    },
    test: 'Lower the ceiling and raise the floor.',
    learned:
      'The ceiling rests at a. At the hill, nothing near P sticks up, but a piece near a does. So the hill is only a local maximum: the highest among its neighbors. The floor touches both wells: one lowest height, at two places. Move end a slightly to the right, and the ceiling moves to the hill.',
  },
  {
    title: 'No slope at all',
    desc: 'What if f′ is never 0?',
    curve: 'corner',
    a: -1.2,
    b: 1.9,
    p: 0.5,
    floorAtP: true,
    ask: {
      text: 'The slope of this graph is never 0. Where will the floor rest?',
      options: ['At an end', 'At the corner', 'Nowhere'],
      right: 'At the corner',
    },
    test: 'Raise the floor. Then lower the ceiling.',
    learned:
      'The floor rests on the corner. The slope jumps from −1.4 to 0.6 there and never passes through 0, so f′(0.5) does not exist, but both neighbors are higher. Places inside the interval where f′ = 0 or f′ does not exist are called critical points.',
  },
];

export function MaximaMinimaViz() {
  const clipId = `mm-${useId().replace(/:/g, '')}`;
  const [sceneIndex, setSceneIndex] = useState(0);
  const scene = SCENES[sceneIndex];
  const [{ a, b, open }, setInterval] = useState({ a: scene.a, b: scene.b, open: false });
  /** Heights the student chose. The graph stops them, so at ∓∞ they rest on it. */
  const [slabs, setSlabs] = useState({ top: VIEW.yMax, bottom: VIEW.yMin });
  const [p, setP] = useState(0);
  /** P carries a ceiling (1) or a floor (−1). At 0, P is hidden. */
  const [trial, setTrial] = useState<0 | 1 | -1>(0);
  const [guess, setGuess] = useState<string | null>(null);
  /** False once the student leaves the interval that the scene talks about. */
  const [guided, setGuided] = useState(true);
  const [found, setFound] = useState<SpotKind[]>([]);
  const [width, setWidth] = useState(700);
  const svgRef = useRef<SVGSVGElement | null>(null);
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

  const curve = CURVES[scene.curve];
  const { f } = curve;
  const max = rest(curve, a, b, open, 1);
  const min = rest(curve, a, b, open, -1);
  const top = Math.max(slabs.top, max.height);
  const bottom = Math.min(slabs.bottom, min.height);
  const topRests = top === max.height;
  const bottomRests = bottom === min.height;
  const bothRest = topRests && bottomRests;

  const touched = [...(topRests ? max.spots : []), ...(bottomRests ? min.spots : [])].map((s) => s.kind).join();
  useEffect(() => {
    if (touched) setFound((old) => [...new Set([...old, ...(touched.split(',') as SpotKind[])])]);
  }, [touched]);

  const fit = (x: number, i = { a, b, open }) => clamp(x, i.a + (i.open ? 0.01 : 0), i.b - (i.open ? 0.01 : 0));

  const start = (index: number) => {
    const next = SCENES[index];
    setSceneIndex(index);
    setInterval({ a: next.a, b: next.b, open: !!next.open });
    setSlabs(next.resting ? { top: -Infinity, bottom: Infinity } : { top: VIEW.yMax, bottom: VIEW.yMin });
    setTrial(0);
    setP(next.p ?? 0);
    setGuess(null);
    setGuided(true);
  };
  const answer = (said: string) => {
    setGuess(said);
    if (scene.p !== undefined) {
      setP(fit(scene.p));
      setTrial(scene.floorAtP ? -1 : 1);
    }
  };
  const moveSlab = (which: 'top' | 'bottom', y: number) => {
    const next = clamp(round(y, 0.01), VIEW.yMin, VIEW.yMax);
    const rests = which === 'top' ? next < max.height + 0.06 : next > min.height - 0.06;
    setSlabs((s) => ({ ...s, [which]: rests ? (which === 'top' ? -Infinity : Infinity) : next }));
  };
  const changeInterval = (next: { a: number; b: number; open: boolean }) => {
    setInterval(next);
    setP(fit(p, next));
  };
  const moveEnd = (end: 'a' | 'b', x: number) => {
    const next = end === 'a' ? { a: clamp(x, -curve.reach, b - MIN_GAP), b, open } : { a, b: clamp(x, a + MIN_GAP, curve.reach), open };
    changeInterval(next);
    if (scene.title !== 'Move an end' || end === 'a') setGuided(false);
  };
  const moveP = (x: number) => setP(fit([...curve.critical.map((c) => c.x), ...(open ? [] : [a, b])].find((s) => Math.abs(s - x) < 0.07) ?? x));

  const plotW = width - WALL - RIGHT;
  const plotH = Math.max(270, plotW * 0.6);
  const height = TOP + plotH + BOTTOM;
  const plot = createPlotTransform(VIEW, plotW, plotH);
  const sx = (x: number) => WALL + plot.toScreenX(x);
  const sy = (y: number) => TOP + plot.toScreenY(y);
  const base = TOP + plotH;
  const barY = base + 16;

  const samples = (from: number, to: number, count = 120) =>
    [...Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count), ...curve.critical.map((c) => c.x).filter((x) => x > from && x < to)].sort((u, v) => u - v);
  const path = (from: number, to: number) => samples(from, to).map((x, i) => `${i ? 'L' : 'M'}${sx(x).toFixed(1)} ${sy(f(x)).toFixed(1)}`).join('');

  const pointer = (event: React.PointerEvent, rect: DOMRect) => ({
    x: plot.toWorldX(event.clientX - rect.left - WALL),
    y: plot.toWorldY(event.clientY - rect.top - TOP),
  });
  const position = (target: Target) => ({ x: { a, b, p, top: 0, bottom: 0 }[target], y: { top, bottom, a: 0, b: 0, p: 0 }[target] });
  const move = (target: Target, x: number, y: number) => {
    if (target === 'top' || target === 'bottom') moveSlab(target, y);
    else if (target === 'p') moveP(round(x, 0.01));
    else moveEnd(target, round(x, 0.01));
  };
  /** The same names and keys for every handle. */
  const handle = (target: Target, name: string, text?: string) => {
    const vertical = target === 'top' || target === 'bottom';
    const at = position(target);
    const [low, high] = vertical
      ? target === 'top' ? [max.height, VIEW.yMax] : [VIEW.yMin, min.height]
      : target === 'a' ? [-curve.reach, b - MIN_GAP] : target === 'b' ? [a + MIN_GAP, curve.reach] : [a, b];
    return {
      'data-drag': target,
      role: 'slider',
      tabIndex: 0,
      'aria-label': name,
      'aria-orientation': vertical ? ('vertical' as const) : ('horizontal' as const),
      'aria-valuemin': round(low, 0.01),
      'aria-valuemax': round(high, 0.01),
      'aria-valuenow': round(vertical ? at.y : at.x, 0.01),
      'aria-valuetext': text,
      style: { cursor: vertical ? 'ns-resize' : 'ew-resize' },
      onKeyDown: (event: React.KeyboardEvent) => {
        const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
        if (!by) return;
        event.preventDefault();
        if (vertical) moveSlab(target, at.y + by * 0.1);
        else move(target, round(at.x + by * (target === 'p' ? 0.1 : 0.05), 0.05), 0);
      },
    };
  };

  const interval = `${open ? '(' : '['}${num(a)}, ${num(b)}${open ? ')' : ']'}`;
  const spotName = (s: Spot) => (s.kind === 'end' ? `end ${s.x === a ? 'a' : 'b'}` : KIND[s.kind]);
  const place = (spots: Spot[]) => spots.map((s) => `the ${spotName(s)} at x = ${num(s.x)}`).join(' and ');
  const restText = (spots: Spot[]) => (spots.length ? `rests on ${place(spots)}` : 'rests on an open ring, and no point touches it');

  // P carries a level line. Whatever passes through it stops it from resting there.
  const slope = curve.df(p);
  const sides = ([-1, 1] as const).filter((side) => (side === -1 ? p > a : p < b));
  const blocked = sides.filter((side) => stepSign(curve, p, side) * trial > 0);
  const extreme = trial < 0 ? min : max;
  const pRests = Math.abs(f(p) - extreme.height) < 1e-9;
  const pText = () => {
    const [slab, word, does] = trial < 0 ? ['floor', 'minimum', 'hangs down'] : ['ceiling', 'maximum', 'sticks up'];
    const slopeText = slope === null ? 'there is no slope' : `f′ = ${Math.abs(slope) > 1e-9 && Math.abs(slope) < 0.005 ? minus(formatNum(slope, 4)) : num(slope)}`;
    const here = `At P, ${slopeText}.`;
    const thin = !lost && Math.abs(extreme.height - f(p)) < 0.03;
    if (blocked.length)
      return `${here} ${thin ? 'A thin piece still' : 'The graph'} ${does} through the ${slab} on ${blocked.length === 2 ? 'both sides' : `the ${blocked[0] < 0 ? 'left' : 'right'}`} of P, so the ${slab} cannot rest here.`;
    if (pRests) return `${here} Nothing ${does}, so the ${slab} rests on P. Its height is the absolute ${word}.`;
    return `${here} Nothing close to P ${does}, ${sides.length === 2 ? `so P is a local ${word}. But` : 'but'} a piece farther away does, so P is not the absolute ${word}.`;
  };

  // A ceiling or floor at rest on a height that no point has. The one that P carries comes first.
  const lostSides = ([1, -1] as const).filter((side) => (side === 1 ? topRests && max.missing.length : bottomRests && min.missing.length));
  const lostSide = lostSides.find((side) => side === trial) ?? lostSides[0];
  const lost = lostSide && (lostSide === 1 ? max : min);
  const chasing = lostSide === trial;
  const chaseTo = lost ? [...lost.missing].sort((u, v) => Math.abs(u - p) - Math.abs(v - p))[0] : 0;
  const chaseName = chaseTo === a ? 'a' : 'b';
  const nearer = lostSide && approach(curve, p, chaseTo, lostSide);
  const slabName = lostSide === -1 ? 'floor' : 'ceiling';
  const chase =
    lost &&
    (chasing
      ? ` P is ${gapText(Math.abs(lost.height - f(p)))} ${lostSide === 1 ? 'below the ceiling' : 'above the floor'}. ${nearer && nearer.always ? 'Halfway from P' : 'Close enough'} to ${chaseName} there is always a ${lostSide === 1 ? 'higher' : 'lower'} point.`
      : ` Use P to try to reach the ${slabName}.`);
  const chaseButton = lost && (
    <button
      type="button"
      className="btn btn-sm"
      onClick={() => {
        if (chasing && nearer) setP(nearer.x);
        setTrial(lostSide);
      }}
    >
      {chasing ? `Move P ${nearer && nearer.always ? 'halfway' : 'closer'} to ${chaseName}` : `Put a ${slabName} at P`}
    </button>
  );

  const done = {
    'Put a ceiling on a slope': trial === 1 && !blocked.length && sides.length === 2,
    // Left of the hill the ceiling also rests on b, but nothing jumped there.
    'Move an end': topRests && b > 0 && max.spots.some((s) => s.x === b),
    'Remove the ends': topRests,
  }[scene.title] ?? bothRest;
  const next = sceneIndex + 1 < SCENES.length && (
    <button type="button" className="btn btn-sm" onClick={() => start(sceneIndex + 1)}>
      Next: {SCENES[sceneIndex + 1].title.toLowerCase()}
    </button>
  );
  const promise = open
    ? 'The Extreme Value Theorem needs both ends included. Here they are not, so it makes no promise.'
    : 'The graph is continuous and both ends are included, so the Extreme Value Theorem promises that both touch a point.';

  const asking = guided && scene.ask && !guess;
  const message = () => {
    if (asking)
      return {
        text: <><strong>Predict:</strong> {scene.ask!.text}</>,
        actions: scene.ask!.options.map((option) => (
          <button key={option} type="button" className="btn btn-sm" onClick={() => answer(option)}>
            {option}
          </button>
        )),
      };
    if (guided && !done) return { text: <>{guess && `You said “${guess}”. `}{scene.test}</>, actions: null };
    if (guided)
      return {
        text: <>{guess && (guess === scene.ask!.right ? 'Right. ' : 'Not this time. ')}{scene.learned}{chase}{lost && ` ${promise}`}</>,
        actions: <>{chaseButton}{next}</>,
      };
    if (!bothRest) return { text: `The interval is now ${interval}. Lower the ceiling and raise the floor until both rest.`, actions: next };
    return {
      text: <>On {interval} {lostSides.length === 2 ? 'the ceiling and the floor both rest on open rings that no point touches.' : `the ceiling ${restText(max.spots)}. The floor ${restText(min.spots)}.`}{chase} {promise}</>,
      actions: <>{chaseButton}{next}</>,
    };
  };
  const { text, actions } = message();

  // The longest messages this scene can show. Laid out unseen, they reserve the height at every width.
  const spot = 'the level spot at x = −0.00';
  const spots = scene.curve === 'cubic' || scene.curve === 'flat' ? spot : `${spot} and ${spot}`;
  const nextLabel = sceneIndex + 1 < SCENES.length ? [`Next: ${SCENES[sceneIndex + 1].title.toLowerCase()}`] : [];
  const longest: { text: string; actions: string[] }[] = [
    ...(scene.ask ? [{ text: `Predict: ${scene.ask.text}`, actions: scene.ask.options }] : []),
    { text: `Not this time. ${scene.learned}`, actions: nextLabel },
    open
      ? {
          text: `On (−0.00, −0.00) the ceiling rests on an open ring, and no point touches it. The floor rests on ${spots}. P is less than 0.0001 below the ceiling. Halfway from P to b there is always a higher point. ${promise}`,
          actions: ['Move P halfway to b', ...nextLabel],
        }
      : { text: `On [−0.00, −0.00] the ceiling rests on ${spots}. The floor rests on ${spots}. ${promise}`, actions: nextLabel },
  ];

  const slab = (which: 'top' | 'bottom') => {
    const isCeiling = which === 'top';
    const y = sy(isCeiling ? top : bottom);
    const dir = isCeiling ? -1 : 1;
    const { spots, missing, height: value } = isCeiling ? max : min;
    const rests = isCeiling ? topRests : bottomRests;
    const name = isCeiling ? 'ceiling' : 'floor';
    const edge = isCeiling ? TOP : base;
    return (
      <g key={which}>
        <line data-drag={which} style={{ cursor: 'ns-resize' }} x1={sx(a)} x2={sx(b)} y1={y + dir * 7} y2={y + dir * 7} stroke="transparent" strokeWidth={18} />
        <rect x={sx(a)} width={sx(b) - sx(a)} y={Math.min(y, edge)} height={Math.abs(edge - y)} fill={AREA} opacity={0.12} pointerEvents="none" />
        <line x1={12} x2={sx(a)} y1={y} y2={y} stroke={AREA} strokeWidth={1.5} strokeDasharray="4 4" />
        <line x1={sx(a)} x2={sx(b)} y1={y} y2={y} stroke={AREA} strokeWidth={3} />
        <g {...handle(which, isCeiling ? 'Ceiling height' : 'Floor height', `${num(isCeiling ? top : bottom)}${rests ? `, ${restText(spots)}` : ', not touching'}`)}>
          <rect x={2} y={isCeiling ? y - 44 : y + 2} width={WALL - 4} height={42} fill="transparent" />
          <rect x={4} y={isCeiling ? y - 20 : y} width={28} height={20} rx={4} fill={AREA} />
          <path d={`M12 ${y + dir * 13}h12l-6 ${-dir * 7}z`} fill="var(--math-handle-label)" />
          <text x={3} y={y + (isCeiling ? -26 : 34)} {...label} fontSize={11} fill={AREA}>
            {name}
          </text>
          <text x={35} y={y + (isCeiling ? -7 : 15)} {...label} fontSize={11} fill={AREA}>
            {num(isCeiling ? top : bottom)}
          </text>
        </g>
        {rests &&
          [...spots.map((s) => ({ x: s.x, line: spotName(s), hit: true })), ...missing.map((x) => ({ x, line: 'no point here', hit: false }))].map(({ x, line, hit }) => {
            const cx = sx(x);
            const side = cx > width - 50 ? 'end' : cx < WALL + 30 ? 'start' : 'middle';
            const shift = side === 'end' ? 8 : side === 'start' ? -8 : 0;
            return (
              <g key={x} pointerEvents="none">
                {hit && (
                  <>
                    <line x1={cx} x2={cx} y1={isCeiling ? sy(value) : y + 42} y2={barY} stroke="var(--math-secant)" strokeWidth={1.5} strokeDasharray="3 4" />
                    <circle cx={cx} cy={y} r={6} fill="var(--math-curve)" stroke="var(--math-handle-ring)" strokeWidth={2} />
                  </>
                )}
                <text x={cx + shift} y={y + (isCeiling ? -25 : 21)} textAnchor={side} {...label} fill="var(--text-primary)">
                  {line}
                </text>
                <text x={cx + shift} y={y + (isCeiling ? -10 : 36)} textAnchor={side} {...label} fill="var(--math-secant)">
                  x = {num(x)}
                </text>
              </g>
            );
          })}
      </g>
    );
  };

  const pointP = () => {
    const x = sx(p);
    const y = sy(f(p));
    const angle = slope === null ? 0 : Math.atan2(-slope * (plotH / (VIEW.yMax - VIEW.yMin)), plotW / 6);
    // Past a removed end there is no graph, so the tangent stops there.
    const reach = (side: number) => Math.min(clamp(plotW * 0.1, 0, 46) * Math.cos(angle), open ? Math.abs(sx(side < 0 ? a : b) - x) : Infinity) * side;
    // The grip hangs clear of the point, away from the part that the line cuts off.
    const away = blocked.length === 2 ? -trial : trial;
    const grip = y + away * 26;
    return (
      <g {...handle('p', `Point P with a level ${trial < 0 ? 'floor' : 'ceiling'}`, `x = ${num(p)}, height ${num(f(p))}. ${pText()}`)}>
        {slope !== null && (
          <line x1={x + reach(-1)} x2={x + reach(1)} y1={y + reach(-1) * Math.tan(angle)} y2={y + reach(1) * Math.tan(angle)} stroke="var(--math-tangent)" strokeWidth={2.5} />
        )}
        <line x1={x} x2={x} y1={y} y2={grip} stroke="var(--math-curve)" strokeWidth={2} />
        <circle cx={x} cy={y} r={16} fill="transparent" />
        <circle cx={x} cy={grip} r={20} fill="transparent" />
        <circle cx={x} cy={y} r={4.5} fill="var(--math-curve)" stroke="var(--math-handle-ring)" strokeWidth={1.5} />
        <circle cx={x} cy={grip} r={10} fill="var(--math-curve)" stroke="var(--math-handle-ring)" strokeWidth={2} />
        <text x={x} y={grip + 4} textAnchor="middle" fontSize={11} fontWeight={700} fontFamily="var(--font-mono)" fill="var(--math-handle-label)">
          P
        </text>
      </g>
    );
  };

  /** The level line that P carries, and the part of the graph that passes through it. */
  const trialLine = () => {
    const y = sy(f(p));
    const xs = [...samples(a, b, 480), p].sort((u, v) => u - v);
    const past = (x: number) => (f(x) - f(p)) * trial > 1e-9;
    const fill = xs.map((x) => `L${sx(x).toFixed(1)} ${(past(x) ? sy(f(x)) : y).toFixed(1)}`).join('');
    const thick = xs.map((x, i) => (past(x) ? `${i && past(xs[i - 1]) ? 'L' : 'M'}${sx(x).toFixed(1)} ${sy(f(x)).toFixed(1)}` : '')).join('');
    return (
      <g pointerEvents="none">
        <path d={`M${sx(a)} ${y}${fill}L${sx(b)} ${y}Z`} fill={AREA} opacity={0.35} />
        <path d={thick} fill="none" stroke={AREA} strokeWidth={6} strokeLinejoin="round" />
        <line x1={SHADOW_X} x2={sx(b)} y1={y} y2={y} stroke={AREA} strokeWidth={pRests ? 3 : 2} strokeDasharray={pRests ? undefined : '7 5'} />
      </g>
    );
  };

  /** Close to a removed end, an enlarged view keeps P, the open ring and the ceiling apart. */
  const lens = () => {
    if (!lost || !chasing || !nearer || !nearer.always) return null;
    const narrow = plotW < 420;
    const [w, h] = narrow ? [128, 82] : [180, 112];
    const [ex, ey] = [sx(chaseTo), sy(lost.height)];
    const [dx, dy] = [Math.abs(sx(p) - ex), Math.abs(sy(f(p)) - ey)];
    // A power of two, so halving the distance to the end gives the same picture again.
    const zoom = 2 ** Math.floor(Math.log2(Math.min((w - 80) / dx, (h - 34) / dy)));
    if (zoom < 2) return null;
    const inward = chaseTo === a ? 1 : -1;
    const marks = [
      ...samples(a, b).flatMap((x) => [{ x: sx(x), y: sy(f(x)) }, { x: sx(x), y: ey }]),
      ...[max, min].flatMap((r, i) => [...r.spots.map((s) => s.x), ...r.missing].flatMap((x) => [-45, -20, 0, 20, 45].flatMap((d) => [12, 24, 36].map((up) => ({ x: sx(x) + d, y: sy(r.height) + (i ? up : -up) }))))),
      ...[-12, 0, 12].flatMap((d) => [16, 28, 38].flatMap((down) => [{ x: ex + d, y: ey + lostSide * down }, { x: sx(p) + d, y: sy(f(p)) + lostSide * down }])),
    ];
    const box = placeBox({ x: WALL + 4, y: TOP + 2, w: plotW - 8, h: plotH - 4 }, { w, h }, marks, { x: ex, y: ey });
    const [cx, cy] = [inward < 0 ? box.x + w - 24 : box.x + 24, lostSide === 1 ? box.y + 14 : box.y + h - 14];
    const at = (x: number) => ({ x: cx + (sx(x) - ex) * zoom, y: cy + (sy(f(x)) - ey) * zoom });
    const line = (to: number) => Array.from({ length: 21 }, (_, i) => at(chaseTo + ((to - chaseTo) * i) / 20)).map((q, i) => `${i ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join('');
    const [here, half] = [at(p), at((p + chaseTo) / 2)];
    const end = inward < 0 ? 'end' : 'start';
    return (
      <g pointerEvents="none">
        <line x1={ex} y1={ey} x2={clamp(ex, box.x, box.x + w)} y2={clamp(ey, box.y, box.y + h)} stroke="var(--math-axis-label)" strokeWidth={1.2} strokeDasharray="2 4" />
        <clipPath id={`${clipId}-lens`}>
          <rect x={box.x} y={box.y} width={w} height={h} rx={8} />
        </clipPath>
        <rect x={box.x} y={box.y} width={w} height={h} rx={8} fill="var(--math-canvas-bg)" />
        <g clipPath={`url(#${clipId}-lens)`}>
          <path d={line(clamp(chaseTo + (p - chaseTo) * 5, a, b))} fill="none" stroke="var(--math-curve)" strokeWidth="var(--math-curve-width)" />
          <path d={`${line(p)}L${cx} ${here.y}Z`} fill={AREA} opacity={0.35} />
          <path d={line(p)} fill="none" stroke={AREA} strokeWidth={5} />
          <line x1={box.x} x2={box.x + w} y1={cy} y2={cy} stroke={AREA} strokeWidth={3} />
          <line x1={box.x} x2={box.x + w} y1={here.y} y2={here.y} stroke={AREA} strokeWidth={2} strokeDasharray="7 5" />
        </g>
        <rect x={box.x} y={box.y} width={w} height={h} rx={8} fill="none" stroke="var(--math-axis-label)" strokeWidth={1.5} />
        <circle cx={here.x} cy={here.y} r={4.5} fill="var(--math-curve)" stroke="var(--math-handle-ring)" strokeWidth={1.5} />
        <circle cx={half.x} cy={half.y} r={4} fill={AREA} stroke="var(--math-handle-ring)" strokeWidth={1.5} />
        {ring(cx, cy, 'var(--math-curve)')}
        <text x={here.x + inward * 9} y={here.y + 4} textAnchor={end} {...label} fill="var(--math-curve)">
          P
        </text>
        <text x={half.x + inward * 9} y={half.y + 4} textAnchor={end} {...label} fontSize={11} fill={AREA}>
          {lostSide === 1 ? 'higher' : 'lower'}
        </text>
        <text x={inward < 0 ? box.x + w - 6 : box.x + 6} y={lostSide === 1 ? box.y + h - 7 : box.y + 14} textAnchor={end} {...label} fontSize={11} fill="var(--math-axis-label)">
          ×{zoom}
        </text>
      </g>
    );
  };

  const ring = (cx: number, cy: number, color: string) => (
    <circle cx={cx} cy={cy} r={5} fill={open ? 'var(--math-canvas-bg)' : color} stroke={color} strokeWidth={2} />
  );
  const ends = (
    <g pointerEvents="none">
      {ring(sx(a), sy(f(a)), 'var(--math-curve)')}
      {ring(sx(b), sy(f(b)), 'var(--math-curve)')}
    </g>
  );
  // An end of the shadow is open when no point of the piece has that height.
  const cap = (r: typeof max) =>
    r.spots.length ? (
      <line x1={SHADOW_X - LANE / 2} x2={SHADOW_X + LANE / 2} y1={sy(r.height)} y2={sy(r.height)} stroke={AREA} strokeWidth={3} />
    ) : (
      <circle cx={SHADOW_X} cy={sy(r.height)} r={5} fill="var(--math-canvas-bg)" stroke={AREA} strokeWidth={2} />
    );

  const list = candidates(curve, a, b, open);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Ends of the interval">
            {[false, true].map((o) => (
              <button
                key={String(o)}
                type="button"
                className={`btn btn-sm ${open === o ? 'is-selected' : ''}`}
                aria-pressed={open === o}
                onClick={() => {
                  if (open === o) return;
                  changeInterval({ a, b, open: o });
                  setGuided(false);
                }}
              >
                {o ? 'Ends removed (a, b)' : 'Ends included [a, b]'}
              </button>
            ))}
          </div>
          <div className="preset-pills" role="group" aria-label="Test a point P">
            {([1, -1] as const).map((side) => (
              <button key={side} type="button" className={`btn btn-sm ${trial === side ? 'is-selected' : ''}`} aria-pressed={trial === side} onClick={() => setTrial(trial === side ? 0 : side)}>
                {side === 1 ? 'Ceiling at P' : 'Floor at P'}
              </button>
            ))}
          </div>
        </div>

        {/* The longest messages share the cell, so the plot stays still while a drag changes the text */}
        <div style={{ display: 'grid', marginBottom: '0.75rem' }}>
          <div style={{ gridArea: '1 / 1' }} aria-live="polite">
            <p style={{ margin: '0 0 0.5rem' }}>{text}</p>
            <div className="preset-pills">{actions}</div>
          </div>
          {longest.map((m) => (
            <div key={m.text} style={{ gridArea: '1 / 1', visibility: 'hidden' }} aria-hidden="true">
              <p style={{ margin: '0 0 0.5rem' }}>{m.text}</p>
              <div className="preset-pills">
                {m.actions.map((action) => (
                  <span key={action} className="btn btn-sm">
                    {action}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${width} ${height}`}
            style={{ aspectRatio: `${width} / ${height}`, touchAction: 'pan-y' }}
            role="group"
            aria-label={`Graph over ${interval} between a ceiling and a floor, with its shadow on the y-axis.`}
            onPointerDown={(event) => {
              const target = (event.target as Element).closest('[data-drag]')?.getAttribute('data-drag') as Target | null;
              if (!target) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              const rect = event.currentTarget.getBoundingClientRect();
              const from = pointer(event, rect);
              const at = position(target);
              drag.current = { target, dx: at.x - from.x, dy: at.y - from.y, rect };
            }}
            onPointerMove={(event) => {
              if (!drag.current) return;
              const { target, dx, dy, rect } = drag.current;
              const to = pointer(event, rect);
              move(target, to.x + dx, to.y + dy);
            }}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
          >
            <clipPath id={clipId}>
              <rect x={WALL} y={TOP} width={plotW} height={plotH} />
            </clipPath>
            {[-2, -1, 0, 1, 2].map((t) => (
              <g key={t}>
                <line x1={sx(t)} x2={sx(t)} y1={TOP} y2={base} stroke="var(--math-grid-major)" />
                {Math.min(Math.abs(sx(t) - sx(a) + 7), Math.abs(sx(t) - sx(b) - 4)) > 28 && (
                  <text x={sx(t)} y={barY + 27} textAnchor="middle" fontSize={11} fontFamily="var(--font-mono)" fill="var(--math-axis-label)">
                    {num(t).replace('.00', '')}
                  </text>
                )}
              </g>
            ))}
            <line x1={WALL} x2={width - RIGHT} y1={sy(0)} y2={sy(0)} stroke="var(--math-axis)" />
            <text x={width - RIGHT + 3} y={sy(0) + 4} fontSize={11} fontFamily="var(--font-mono)" fill="var(--math-axis-label)">
              0
            </text>
            <line x1={WALL} x2={WALL} y1={TOP} y2={base} stroke="var(--math-axis)" strokeWidth={1.6} />

            {/* The interval below, and the heights it produces on the left */}
            <line x1={WALL} x2={width - RIGHT} y1={barY} y2={barY} stroke="var(--math-grid-major)" />
            <line x1={sx(a)} x2={sx(b)} y1={barY} y2={barY} stroke="var(--math-secant)" strokeWidth={LANE} opacity={0.35} />
            <rect x={SHADOW_X - LANE / 2} width={LANE} y={sy(max.height)} height={sy(min.height) - sy(max.height)} fill={AREA} opacity={0.35} />

            <path d={path(VIEW.xMin, VIEW.xMax)} clipPath={`url(#${clipId})`} fill="none" stroke="var(--math-curve)" strokeWidth={1.5} strokeDasharray="3 5" opacity={0.45} />
            {[a, b].map((x) => (
              <line key={x} x1={sx(x)} x2={sx(x)} y1={sy(f(x))} y2={barY} stroke="var(--math-secant)" strokeWidth={1.2} opacity={0.6} />
            ))}
            {trial !== 0 && <line x1={sx(p)} x2={sx(p)} y1={sy(f(p))} y2={barY} stroke="var(--math-parameter)" strokeWidth={1.5} strokeDasharray="2 4" />}
            {slab('top')}
            {slab('bottom')}
            <g pointerEvents="none">
              <path d={path(a, b)} fill="none" stroke="var(--math-curve)" strokeWidth="var(--math-curve-width)" strokeLinejoin="round" />
            </g>
            {trial !== 0 && trialLine()}
            {trial !== 0 && <circle cx={SHADOW_X} cy={sy(f(p))} r={4} fill="var(--math-curve)" pointerEvents="none" />}
            {topRests && cap(max)}
            {bottomRests && cap(min)}
            {!open && ends}

            {(['a', 'b'] as const).map((end) => {
              const x = end === 'a' ? a : b;
              return (
                <g key={end} {...handle(end, `Interval end ${end}`)}>
                  <circle cx={sx(x)} cy={barY} r={20} fill="transparent" />
                  <circle cx={sx(x)} cy={barY} r={10} fill={open ? 'var(--math-canvas-bg)' : 'var(--math-secant)'} stroke={open ? 'var(--math-secant)' : 'var(--math-handle-ring)'} strokeWidth={2} />
                  <text x={sx(x)} y={barY + 4} textAnchor="middle" fontSize={12} fontWeight={700} fontFamily="var(--font-mono)" fill={open ? 'var(--math-secant)' : 'var(--math-handle-label)'}>
                    {end}
                  </text>
                  <text x={sx(x) + (end === 'a' ? 10 : -10)} y={barY + 27} textAnchor={end === 'a' ? 'end' : 'start'} {...label} fontSize={11} fill="var(--math-secant)">
                    {num(x)}
                  </text>
                </g>
              );
            })}
            {trial !== 0 && pointP()}
            {lens()}
            {/* A removed end stays open, however close P comes */}
            {open && ends}
          </svg>
        </div>

        {trial !== 0 && (
          <p aria-live="polite" style={{ margin: '0.75rem 0 0', minHeight: width < 520 ? '6rem' : '3rem' }}>
            {pText()}
          </p>
        )}
        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={curve.tex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            Interval: the x-values in use
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: AREA }} />
            Shadow: the heights they reach
          </span>
          {trial !== 0 && (
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: AREA, height: 6 }} />
              Thick: {trial > 0 ? 'above the ceiling' : 'below the floor'} at P
            </span>
          )}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">What you have found</span>
          <h2 className="panel-heading">Places where a ceiling or floor can rest</h2>
        </div>
        <div className="math-readout-box">
          {(['level', 'end', 'corner'] as const).map((kind) => (
            <div key={kind} className="readout-row">
              <span>{found.includes(kind) ? { level: 'A level spot', end: 'An end of the interval', corner: 'A sharp corner' }[kind] : '?'}</span>
              <span className="mono-val">
                {found.includes(kind) ? { level: 'f′ = 0', end: 'x = a or x = b', corner: 'no f′' }[kind] : 'not found yet'}
              </span>
            </div>
          ))}
        </div>
        {found.length === 3 && (
          <div className="insight-callout">
            For a continuous graph, this list is complete. Everywhere else the graph is on a slope, and it passes through any ceiling or floor.
          </div>
        )}

        {bothRest && !asking && list.every((s) => found.includes(s.kind)) && (
          <div>
            <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>
              So only these heights need checking
            </h3>
            <div className="math-readout-box">
              {list.map((s) => (
                <div key={s.x} className="readout-row">
                  <span>
                    {spotName(s)}, x = {num(s.x)}
                  </span>
                  <span className="mono-val">
                    {num(f(s.x))}
                    {max.spots.some((m) => m.x === s.x) && ' max'}
                    {min.spots.some((m) => m.x === s.x) && ' min'}
                  </span>
                </div>
              ))}
              {open && <div className="readout-row">The ends are removed, so they are not on the list.</div>}
            </div>
          </div>
        )}

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>
            Try these
          </h3>
          <div className="prompt-list">
            {SCENES.map((s, i) => (
              <button key={s.title} type="button" className={`prompt-card ${i === sceneIndex ? 'is-active' : ''}`} aria-pressed={i === sceneIndex} onClick={() => start(i)}>
                <span className="prompt-title">
                  {i + 1}. {s.title}
                </span>
                <span className="prompt-desc">{s.desc}</span>
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}

export default MaximaMinimaViz;
