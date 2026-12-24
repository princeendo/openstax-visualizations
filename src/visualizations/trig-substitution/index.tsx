import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import { carry, CASES, STEP, type CaseId } from './math';

const CURVE = 'var(--math-curve)';
const LEVEL = 'var(--math-secant)';
const AREA = 'var(--math-area)';
const ANGLE = 'var(--math-parameter)';
const WRONG = 'var(--math-axis)';
const LABEL = 'var(--math-axis-label)';
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 4, strokeLinejoin: 'round' } as const;
const MONO = { fontFamily: 'var(--font-mono)', fontWeight: 700 } as const;

type Side = '2' | 'x' | 'root';

/** Any right triangle that has the sides 2 and x is one of these three. */
const TRIANGLES: Record<Side, { hyp: string; level: string; upright: string }> = {
  '2': { hyp: '2', level: 'x', upright: '√(4 − x²)' },
  x: { hyp: 'x', level: '2', upright: '√(x² − 4)' },
  root: { hyp: '√(4 + x²)', level: 'x', upright: '2' },
};

/** Which sides each ratio uses. The same three names say which ratio gives x. */
const RATIOS = {
  sine: { fn: 'sin', over: ['opposite', 'longest'] },
  tangent: { fn: 'tan', over: ['opposite', 'adjacent'] },
  secant: { fn: 'sec', over: ['longest', 'adjacent'] },
} as const;

/** `left`, `right`, `up` and `down` are the part of the plane to show, and `turn` is the length of the θ-axis. */
const INFO = {
  sine: {
    label: '√(4 − x²)', root: '√(4 − x²)', longest: '2' as Side,
    sides: { opposite: 'x', adjacent: '√(4 − x²)', longest: '2' },
    left: -0.3, right: 2.15, up: 4.15, down: 0, turn: 1.7,
    dx: '2 cos θ dθ',
    tex: [String.raw`x = 2\sin\theta`, String.raw`dx = 2\cos\theta\,d\theta`, String.raw`-\tfrac{\pi}{2} \le \theta \le \tfrac{\pi}{2}`],
    answer: String.raw`\int_0^x\!\sqrt{4-t^2}\,dt =`,
  },
  tangent: {
    label: '1/√(4 + x²)', root: '√(4 + x²)', longest: 'root' as Side,
    sides: { opposite: 'x', adjacent: '2', longest: '√(4 + x²)' },
    left: -0.2, right: 3.65, up: 2.12, down: 2.1, turn: 1.32,
    dx: '2 sec² θ dθ',
    tex: [String.raw`x = 2\tan\theta`, String.raw`dx = 2\sec^2\theta\,d\theta`, String.raw`-\tfrac{\pi}{2} < \theta < \tfrac{\pi}{2}`],
    answer: String.raw`\int_0^x\!\frac{dt}{\sqrt{4+t^2}} = \ln\frac{\sqrt{4+x^2}+x}{2}`,
  },
  secant: {
    label: '1/(x√(x² − 4))', root: '√(x² − 4)', longest: 'x' as Side,
    sides: { opposite: '√(x² − 4)', adjacent: '2', longest: 'x' },
    left: -0.2, right: 4.2, up: 1.7, down: 2.1, turn: 1.32,
    dx: '2 sec θ tan θ dθ',
    tex: [String.raw`x = 2\sec\theta`, String.raw`dx = 2\sec\theta\tan\theta\,d\theta`, String.raw`0 \le \theta < \tfrac{\pi}{2}\ \text{ for }\ x \ge 2`],
    answer: String.raw`\int_2^x\!\frac{dt}{t\sqrt{t^2-4}} = \tfrac12\arccos\tfrac{2}{x}`,
  },
};

interface View {
  id: CaseId;
  /** The angle, in steps. */
  k: number;
  /** 0: the strips are on x. 1: they are on θ. */
  t: number;
  /** false: dx is replaced by dθ alone. */
  pays: boolean;
  /** The side that the student calls the longest. The picture opens when it is right. */
  pick: Side | null;
  /** The ratio that the student says gives x. The strips can move when it is right. */
  ratio: CaseId | null;
}

const START: View = { id: 'sine', k: 4, t: 0, pays: true, pick: '2', ratio: null };
const FRESH: Record<CaseId, View> = {
  sine: START,
  tangent: { ...START, id: 'tangent', k: 6, pick: null },
  secant: { ...START, id: 'secant', k: 8, pick: null },
};

const PROMPTS: { title: string; description: string; view: View }[] = [
  {
    title: '1. Which piece needs an angle?',
    description: 'The spoke cuts the area into two pieces. Which one will be left when x reaches 2? Decide, then drag P along the circle to the edge.',
    view: START,
  },
  {
    title: '2. Write dθ in place of dx',
    description: 'Keep every height and only exchange dx for dθ. Will the total be larger than 1.913, smaller, or the same? Decide, then move the strips.',
    view: { ...START, ratio: 'sine', pays: false },
  },
  {
    title: '3. Change the minus to a plus',
    description: 'The root is now √(4 + x²). Which side of the triangle is the longest? Will 2 sin θ still give x? Decide, then read x from the triangle.',
    view: FRESH.tangent,
  },
  {
    title: '4. A curve with no ceiling',
    description: 'The curve 1/(x√(x² − 4)) goes up without limit at x = 2. Find the triangle and read x from it. Then predict the shape of the area on θ, and move the strips.',
    view: FRESH.secant,
  },
];

const num = (value: number, digits = 2) => formatNum(value, digits).replace('-', '−');

/** Keep a root or a term such as "2 sec² θ" on one line. */
const unbroken = (text: string) => text.replace(/√\([^)]*\)|\d (sin|cos|tan|sec)²? θ/g, (part) => part.replace(/ /g, '\u00a0'));

/** k · π/24 as a reduced fraction. */
function piText(k: number): string {
  if (k === 0) return '0';
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  const d = gcd(k, 24);
  return `${k === d ? '' : k / d}π/${24 / d}`;
}

function explain({ id, k, t, pays, pick, ratio }: View): string {
  const info = INFO[id];
  const c = CASES[id];
  const theta = k * STEP;
  const area = num(c.area(theta), 3);
  if (pick !== info.longest) {
    if (!pick) return `A root of squares comes from Pythagoras, so ${info.root} is a side of a right triangle with the sides 2 and x. Only one question decides which triangle: which side is the longest?`;
    const { hyp, level, upright } = TRIANGLES[pick];
    return pick === 'root'
      ? `If 2 and x are the two short sides, the longest side is ${hyp}. The root here is ${info.root}, so try another side.`
      : `If ${hyp} is the longest side, the other two are ${level} and ${upright}. The root here is ${info.root}, so try another side.`;
  }
  const edge = id === 'sine' && t === 0 && k > 10
    ? `${k === 12 ? 'Only the violet sector is left: a quarter of the circle, with area π.' : 'The green triangle is almost gone, and the violet sector is left.'} The area of the sector is 2θ. So an area that is cut from a circle needs an angle.\n`
    : '';
  if (ratio && ratio !== id) {
    const { fn, over } = RATIOS[ratio];
    return `${edge}${fn} θ is the ${over[0]} side over the ${over[1]} side. Here that is ${info.sides[over[0]]} over ${info.sides[over[1]]}, so 2 ${fn} θ is not x. Find the ratio that uses only x and 2.`;
  }
  if (!ratio) {
    if (edge) return `${edge}Now move P back and use the triangle. Which choice above always gives x?`;
    if (id === 'sine') return 'The curve is a circle, so the spoke always has length 2, and the root is the upright side.\nThe spoke cuts the area into a violet piece and a green piece. Move P toward the edge and watch both numbers.';
    return `${id === 'tangent' ? 'O is always 2 below the x-axis, so the root is the slanted ray from O to x.' : 'A tangent meets the radius at a right angle, so the longest side is x and the root is the length of the tangent.'}\nThe angle θ is at O. Which choice above gives x from θ and the side 2?`;
  }
  if (t > 0 && t < 1) {
    return pays
      ? 'Every strip takes the same width, one step of θ. Its height changes by the opposite factor, so its area stays the same.'
      : 'Every strip takes the same width, one step of θ, but it keeps its height. So its area changes.';
  }
  if (t === 1 && !pays) {
    if (id === 'secant') return 'The heights are right and the widths are wrong. These strips still have no ceiling near θ = 0, and their total has no limit. The true area is ' + area + '.';
    return `The heights are right and the widths are wrong, so the total is ${num(c.unpaidArea(theta), 3)} and not ${area}. A step of θ is not a step of x.${id === 'sine' ? ' The small triangle shows the right width.' : ''} Choose ${info.dx} to give each strip its true area.`;
  }
  if (id === 'sine') {
    const factor = num(c.rate(theta));
    if (t === 1) return `Both factors 2 cos θ come from the same shape. The upright side gives the height, ${factor}. The small triangle gives the width factor, also ${factor}. Together they are 4 cos² θ, the wave of §3.2, and the area is still ${area}.\nThe question was about x, so do not stop at θ. The sector 2θ is 2 arcsin(x/2), and the triangle is ½ · x · √(4 − x²). The answer is the two pieces of the circle.`;
    if (!pays) return 'On x, a strip is √(4 − x²) high and dx wide. On θ, every strip is one step dθ wide. Here the strips keep their heights and take dθ as their width.';
    if (edge) return `${edge}The rim is ${k === 12 ? 'upright' : 'almost upright'} here, so a turn ${k === 12 ? 'does not move x: 2 cos θ = 0' : 'hardly moves x'}.`;
    return 'The last step along the rim is 2 dθ long: radius times angle. It is almost straight. Enlarged, it is the slanted side of a small triangle with the same angle θ. It has the shape of the large triangle, after a quarter turn.\nIts level side is dx, so dx = cos θ · 2 dθ. The rim gets steeper toward x = 2, so equal turns give smaller steps.';
  }
  if (id === 'tangent') {
    return t === 1
      ? `The height is 1/(2 sec θ) and the width is 2 sec² θ dθ. What is left is sec θ, with no root, and the area is still ${area}.\nThat area is ln(sec θ + tan θ). Read both from the triangle to return to x: sec θ = √(4 + x²)/2 and tan θ = x/2.`
      : 'The rays leave O at equal angles, and they meet the axis at x = 2 tan θ. The steps on x get wider as the ray leans over.';
  }
  return t === 1
    ? `The height is 1/(2 sec θ · 2 tan θ) and the width is 2 sec θ tan θ dθ. Everything cancels except ½. The curve with no ceiling is now a rectangle, with area ½ · θ = ${area}.\nThe triangle gives the way back: cos θ = 2/x.`
    : 'This picture needs x > 2, outside the circle. Equal turns move x slowly at first and then faster: x = 2 sec θ.';
}

export function TrigSubstitutionViz() {
  const [view, setView] = useState<View>(START);
  const [prompt, setPrompt] = useState<string | null>(PROMPTS[0].title);
  const [playing, setPlaying] = useState(false);
  const [width, setWidth] = useState(690);
  const svgRef = useRef<SVGSVGElement>(null);
  const choiceRef = useRef<HTMLDivElement>(null);
  const fade = useId();
  const drag = useRef<{ target: string; from: number; t: number } | null>(null);

  useLayoutEffect(() => {
    const svg = svgRef.current!;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(svg);
    // A touch on a handle drags it. A touch anywhere else can scroll the page.
    const hold = (event: TouchEvent) => {
      if ((event.target as Element).closest('[data-hold]')) event.preventDefault();
    };
    svg.addEventListener('touchstart', hold, { passive: false });
    return () => {
      observer.disconnect();
      svg.removeEventListener('touchstart', hold);
    };
  }, []);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const dt = clamp((now - last) / 1000, 0, 0.05);
      last = now;
      setView((v) => ({ ...v, t: Math.min(1, v.t + dt * 0.45) }));
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing]);
  useEffect(() => {
    if (view.t === 1) setPlaying(false);
  }, [view.t]);

  const { id, k, t, pays, pick, ratio } = view;
  const c = CASES[id];
  const info = INFO[id];
  const open = pick !== info.longest;
  const named = !open && ratio === id;
  const theta = k * STEP;
  const x = c.x(theta);
  const f = c.height(theta);
  const change = (next: Partial<View>) => setView((v) => ({ ...v, ...next }));
  /** A right answer replaces its buttons with the next question, so move the keyboard focus there. */
  const answer = (next: Partial<View>, right: boolean) => {
    change(next);
    if (right) requestAnimationFrame(() => choiceRef.current?.querySelector('button')?.focus({ preventScroll: true }));
  };
  const turnTo = (angle: number) => change({ k: clamp(Math.round(angle / STEP), 1, c.kMax) });
  const carryTo = (to: number) => {
    setPlaying(false);
    change({ t: clamp(to, 0, 1) });
  };
  const start = (next: View, title: string | null) => {
    setPlaying(false);
    setView(next);
    setPrompt(title);
  };
  const play = () => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) carryTo(1);
    else setPlaying(true);
  };

  // Layout: one unit has the same length in every direction, on both graphs.
  const small = width < 520;
  const font = small ? 11 : 13;
  const GAP = 0.45;
  const zero = info.right + GAP;
  const unit = Math.min(112, (width - 12) / (zero + info.turn - info.left));
  // Spare width shows more of the circle.
  const spare = (width - 12) / unit - (zero + info.turn - info.left);
  const left = id === 'sine' ? Math.max(-2.1, info.left - spare) : info.left;
  const origin = (width - (zero + info.turn + left) * unit) / 2;
  const base = 26 + info.up * unit;
  const height = base + info.down * unit + (info.down ? 12 : 42);
  const px = (value: number) => origin + value * unit;
  const py = (value: number) => base - value * unit;
  const tx = (angle: number) => px(zero + angle);
  // A height without limit is drawn far above the stage. The mask cuts it at the top of the plot.
  const path = (points: [number, number][]) => points.map(([a, b], i) => `${i ? 'L' : 'M'}${px(a).toFixed(1)} ${py(Math.min(b, 40)).toFixed(1)}`).join('');
  const span = (from: number, to: number, n: number) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);

  // The circle of radius 2: its center, a point of the rim, and the place where that point sends x.
  const cy = id === 'tangent' ? -2 : 0;
  const around = (a: number, r: number): [number, number] => (id === 'secant' ? [r * Math.cos(a), -r * Math.sin(a)] : [r * Math.sin(a), cy + r * Math.cos(a)]);
  const rim = (a: number) => around(a, 2);
  const [rx, ry] = rim(theta);
  const corner: [number, number] = id === 'sine' ? [x, 0] : id === 'tangent' ? [0, 0] : [rx, ry];
  const far: [number, number] = id === 'sine' ? [rx, ry] : [x, 0];
  const rimPath = (from: number, to: number) => path(span(from, to, 48).map(rim));

  const strip = (i: number, at: number) => {
    const top = span(i * STEP, (i + 1) * STEP, 8).map((a) => carry(c, a, at, zero, pays));
    return path([[top[0].at, 0], ...top.map((p): [number, number] => [p.at, p.height]), [top[8].at, 0]]) + 'Z';
  };
  const mask = id === 'secant' ? `url(#${fade})` : undefined;
  const strips = Array.from({ length: k }, (_, i) => i);

  const onMove = (event: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const box = svgRef.current!.getBoundingClientRect();
    const wx = (event.clientX - box.left - origin) / unit;
    const wy = (base - (event.clientY - box.top)) / unit;
    if (d.target === 'theta') turnTo(wx - zero);
    else if (d.target === 'carry') {
      if (Math.abs(event.clientX - d.from) > 4) carryTo(d.t + (event.clientX - d.from) / unit / (zero + theta - x));
    } else turnTo(id === 'sine' ? Math.atan2(wx, wy) : c.angleAt(wx));
  };

  const sideLine = (from: [number, number], to: [number, number], color: string, w = 3.4) => (
    <line x1={px(from[0])} y1={py(from[1])} x2={px(to[0])} y2={py(to[1])} stroke={color} strokeWidth={w} strokeLinecap="round" />
  );
  const center: [number, number] = [0, cy];
  const triangle = {
    sine: { two: [center, far], x: [center, corner], root: [corner, far] },
    tangent: { two: [center, corner], x: [corner, far], root: [center, far] },
    secant: { two: [center, corner], x: [center, far], root: [corner, far] },
  }[id] as Record<'two' | 'x' | 'root', [[number, number], [number, number]]>;
  const middle = ([a, b]: [[number, number], [number, number]], part = 0.5): [number, number] => [px(a[0] + (b[0] - a[0]) * part), py(a[1] + (b[1] - a[1]) * part)];
  const word = ([wx, wy]: [number, number], dx: number, dy: number, text: string, color: string, anchor: 'start' | 'middle' | 'end' = 'middle') => (
    <text x={wx + dx} y={wy + dy} textAnchor={anchor} fill={color} fontWeight={700} {...HALO}>{text}</text>
  );
  /** The small square of the right angle. */
  const square = () => {
    const toward = (p: [number, number]) => {
      const [dx, dy] = [px(p[0]) - px(corner[0]), py(p[1]) - py(corner[1])];
      const n = Math.hypot(dx, dy) || 1;
      return [(dx / n) * 9, (dy / n) * 9];
    };
    const [a, b] = [toward(center), toward(far)];
    return <path d={`M${px(corner[0]) + a[0]} ${py(corner[1]) + a[1]}l${b[0]} ${b[1]}l${-a[0]} ${-a[1]}`} fill="none" stroke={LABEL} />;
  };
  // The empty triangle of the question.
  const asked: [number, number][] = [[0.4, -1.75], [2.8, -1.75], [2.8, -0.45]];
  // The last step of the rim, enlarged: the large triangle at half size, after a quarter turn.
  const zoom = id === 'sine' && named && (pays || t === 1);
  const tip: [number, number] = [1.45, 2.8];
  const tail: [number, number] = [tip[0] - Math.cos(theta), tip[1] + Math.sin(theta)];
  const bend = Math.min(0.3, 0.6 * Math.cos(theta));
  const elbow: [number, number] = [tail[0], tip[1]];
  const paid = c.paid(theta);
  const names = pick ? TRIANGLES[pick] : { hyp: '?', level: '?', upright: '?' };
  const handle = { x: px(far[0]), y: py(far[1]) };
  const choices: Side[] = ['2', 'x', 'root'];

  return (
    <div className="viz-workspace" style={{ fontVariantLigatures: 'none' }}>
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Integrand">
            {(Object.keys(INFO) as CaseId[]).map((item) => (
              <button key={item} type="button" className={`btn btn-sm ${item === id ? 'is-selected' : ''}`} aria-pressed={item === id} onClick={() => start(FRESH[item], null)}>
                {INFO[item].label}
              </button>
            ))}
          </div>
          <div ref={choiceRef} className="preset-pills" role="group" aria-label={open ? 'Longest side' : named ? 'What replaces dx' : 'Which ratio gives x'} style={{ alignItems: 'center' }}>
            <span style={{ fontSize: '0.88rem' }}>{open ? 'Longest side:' : named ? 'dx becomes' : 'x is always'}</span>
            {open
              ? choices.map((side) => (
                  <button key={side} type="button" className={`btn btn-sm ${pick === side ? 'is-selected' : ''}`} aria-pressed={pick === side} onClick={() => answer({ pick: side }, side === info.longest)}>
                    {side === 'root' ? info.root : side}
                  </button>
                ))
              : !named
                ? (Object.keys(RATIOS) as CaseId[]).map((item) => (
                    <button key={item} type="button" className={`btn btn-sm ${ratio === item ? 'is-selected' : ''}`} aria-pressed={ratio === item} onClick={() => answer({ ratio: item }, item === id)}>
                      2 {RATIOS[item].fn} θ
                    </button>
                  ))
                : [true, false].map((value) => (
                    <button key={String(value)} type="button" className={`btn btn-sm ${pays === value ? 'is-selected' : ''}`} aria-pressed={pays === value} onClick={() => change({ pays: value })}>
                      {value ? info.dx : 'dθ only'}
                    </button>
                  ))}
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
            role="group"
            aria-label={open ? `Graph of ${info.label} and an empty right triangle.` : `Graph of ${info.label} with the triangle for x = ${num(x)}, beside a graph on θ. The strips are ${t === 0 ? 'on x' : t === 1 ? 'on θ' : 'between x and θ'}.`}
            onPointerDown={(event) => {
              const el = (event.target as Element).closest<SVGElement>('[data-drag]');
              if (!el || open || (el.dataset.drag === 'carry' && !named)) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = { target: el.dataset.drag!, from: event.clientX, t };
            }}
            onPointerMove={onMove}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
          >
            {/* Strips and curves with no ceiling fade at the top of the plot. */}
            <defs>
              <linearGradient id={`${fade}-g`} gradientUnits="userSpaceOnUse" x1={0} x2={0} y1={py(info.up)} y2={py(info.up - 0.4)}>
                <stop offset="0" stopColor="white" stopOpacity={0} />
                <stop offset="1" stopColor="white" />
              </linearGradient>
              <mask id={fade} maskUnits="userSpaceOnUse" x={0} y={0} width={width} height={height}>
                <rect y={py(info.up)} width={width} height={height} fill={`url(#${fade}-g)`} />
              </mask>
            </defs>

            {/* Axes. Both graphs stand on the same level line and use the same unit. */}
            <g stroke="var(--math-grid-major)">
              {[1, 2, 3, 4].filter((y) => y <= info.up).map((y) => (
                <g key={y}>
                  {(id !== 'sine' || y < 3) && <line x1={px(left)} x2={px(info.right)} y1={py(y)} y2={py(y)} />}
                  {!open && <line x1={tx(0)} x2={tx(info.turn)} y1={py(y)} y2={py(y)} />}
                </g>
              ))}
            </g>
            <g stroke={WRONG} strokeWidth={1.6}>
              <line x1={px(left)} x2={px(info.right)} y1={base} y2={base} />
              <line x1={px(0)} x2={px(0)} y1={py(Math.min(2.2, info.up))} y2={base} strokeWidth={1} />
              {id === 'secant' && <line x1={px(2)} x2={px(2)} y1={py(info.up)} y2={base} strokeWidth={1} />}
              {!open && <line x1={tx(0)} x2={tx(info.turn)} y1={base} y2={base} />}
              {!open && <line x1={tx(0)} x2={tx(0)} y1={py(info.up)} y2={base} strokeWidth={1} />}
            </g>

            {/* The area on x. In the circle, the spoke cuts it into a sector and a triangle. */}
            <g mask={mask} opacity={id !== 'sine' && t > 0 ? 0.4 : 1} pointerEvents={t > 0 ? 'none' : undefined} data-drag="carry" style={{ cursor: named ? 'ew-resize' : undefined }}>
              {id === 'sine' ? (
                <>
                  <path d={`${rimPath(0, theta)}L${px(0)} ${base}Z`} fill={ANGLE} fillOpacity={0.24} />
                  <path d={`${path([center, corner, far])}Z`} fill={AREA} fillOpacity={0.32} />
                </>
              ) : (
                strips.map((i) => <path key={i} d={strip(i, 0)} fill={AREA} fillOpacity={i % 2 ? 0.44 : 0.26} />)
              )}
            </g>

            {!open && (
              <g pointerEvents="none">
                {/* Equal turns on the rim, and the unequal steps they give on x */}
                {id !== 'sine' && <path d={rimPath(0, id === 'tangent' ? 1.35 : Math.PI / 2)} fill="none" stroke={CURVE} strokeWidth={1.6} />}
                {span(0, k, k).map((i) => {
                  const a = i * STEP;
                  const [mx, my] = rim(a);
                  return (
                    <g key={i}>
                      <line x1={px(id === 'tangent' ? 0 : mx)} y1={py(id === 'tangent' ? cy : my)} x2={px(c.x(a))} y2={base} stroke={LEVEL} opacity={0.6} />
                      {id !== 'sine' && <line x1={px(c.x(a))} x2={px(c.x(a))} y1={base} y2={py(Math.min(info.up, c.height(a)))} stroke={LEVEL} opacity={0.6} />}
                    </g>
                  );
                })}
              </g>
            )}

            {/* The curve on x, and on θ after the strips arrive */}
            <path mask={mask} d={path(span(id === 'secant' ? 0.001 : c.angleAt(left), c.angleAt(info.right), 120).map((a) => [c.x(a), c.height(a)]))} fill="none" stroke={CURVE} strokeWidth={2.6} pointerEvents="none" />

            {!open && t > 0 && (
              <g mask={mask} data-drag="carry" style={{ cursor: 'ew-resize' }}>
                {strips.map((i) => (
                  <path key={i} d={strip(i, t)} fill={AREA} fillOpacity={i % 2 ? 0.5 : 0.3} stroke={i === k - 1 ? ANGLE : AREA} strokeWidth={i === k - 1 ? 2 : 0.6} />
                ))}
              </g>
            )}
            {!open && t === 1 && (
              <g mask={mask} fill="none" pointerEvents="none">
                <path d={path(span(0, c.kMax * STEP, 80).map((a) => [zero + a, c.paid(a)]))} stroke={CURVE} strokeWidth={2.6} />
                {!pays && <path d={path(span(0.001, c.kMax * STEP, 80).map((a) => [zero + a, c.height(a)]))} stroke={WRONG} strokeWidth={2.4} strokeDasharray="6 4" />}
              </g>
            )}

            {!open && (
              <g pointerEvents="none">
                {/* The height at x, carried level to θ */}
                {named && f <= info.up && (
                  <>
                    <line x1={px(x)} x2={tx(theta)} y1={py(f)} y2={py(f)} stroke={AREA} strokeWidth={1.4} strokeDasharray="2 4" />
                    <circle cx={tx(theta)} cy={py(f)} r={3.6} fill={AREA} />
                  </>
                )}
                {/* The width factor takes the height from 2 cos θ to 4 cos² θ */}
                {id === 'sine' && t === 1 && pays && Math.abs(paid - f) > 0.1 && (
                  <g stroke={LEVEL} strokeWidth={3} fill="none">
                    <line x1={tx(theta)} x2={tx(theta)} y1={py(f)} y2={py(paid)} />
                    <path d={`M${tx(theta) - 5} ${py(paid) + (paid > f ? 7 : -7)}L${tx(theta)} ${py(paid)}l5 ${paid > f ? 7 : -7}`} />
                  </g>
                )}

                {/* The angle on the rim, with equal turns */}
                <path d={rimPath(0, theta)} fill="none" stroke={ANGLE} strokeWidth={4.5} />
                {span(0, k, k).map((i) => {
                  const [mx, my] = rim(i * STEP);
                  return <circle key={i} cx={px(mx)} cy={py(my)} r={2.6} fill="var(--math-canvas-bg)" stroke={ANGLE} strokeWidth={1.6} />;
                })}

                {/* The triangle */}
                {id !== 'sine' && <path d={`${path([center, corner, far])}Z`} fill={CURVE} opacity={0.08} />}
                {sideLine(...triangle.two, CURVE)}
                {sideLine(...triangle.x, LEVEL)}
                {sideLine(...triangle.root, AREA)}
                {k !== 12 && square()}

                {zoom && (
                  <>
                    <g stroke={LABEL} strokeWidth={1} strokeDasharray="2 3" opacity={0.7}>
                      <line x1={px(rx)} y1={py(ry)} x2={px(tip[0])} y2={py(tip[1])} />
                      <line x1={px(rim(theta - STEP)[0])} y1={py(rim(theta - STEP)[1])} x2={px(tail[0])} y2={py(tail[1])} />
                    </g>
                    <path d={`${path([tip, elbow, tail])}Z`} fill="var(--math-canvas-bg)" stroke={LABEL} strokeWidth={1.4} />
                    {k !== 12 && sideLine(elbow, tip, LEVEL)}
                    {sideLine(tail, tip, ANGLE, 4.5)}
                    <path d={path(span(0, theta, 16).map((a) => [tip[0] - bend * Math.cos(a), tip[1] + bend * Math.sin(a)]))} fill="none" stroke={ANGLE} strokeWidth={2} />
                  </>
                )}

                {/* The last step: on x it has its own width, on θ every step is the same */}
                <line x1={px(c.x(theta - STEP))} x2={px(x)} y1={base + 11} y2={base + 11} stroke={LEVEL} strokeWidth={4} />
                <line x1={tx(theta - STEP)} x2={tx(theta)} y1={base + 11} y2={base + 11} stroke={ANGLE} strokeWidth={4} />
              </g>
            )}

            <g fill={LABEL} fontSize={font - 1} textAnchor="middle" pointerEvents="none" {...HALO}>
              {/* On a phone, the circle or the name of the root can take the place of a number below the axis. */}
              {[1, 2, 3, 4].filter((v) => v < info.right && !(small && !open && (id === 'tangent' ? v === 1 : id === 'secant' && k < 4 && v === 3))).map((v) => (
                <text key={v} x={px(v) - (id === 'secant' && v === 2 ? 11 : 0)} y={base + 27}>{v}</text>
              ))}
              <text x={px(info.right) + 5} y={base + 27} fontWeight={600}>x</text>
              {!open && [4, 8, 12].filter((n) => n <= c.kMax).map((n) => <text key={n} x={tx(n * STEP)} y={base + 27}>{piText(n)}</text>)}
              {!open && <text x={tx(0)} y={base + 27}>0</text>}
              {!open && <text x={tx(info.turn) - 4} y={base - 12} fontWeight={600}>θ</text>}
              {!open && [1, 2, 3, 4].filter((y) => y <= info.up).map((y) => <text key={y} x={tx(0) - 9} y={py(y) + 4}>{y}</text>)}
            </g>

            {open ? (
              <g pointerEvents="none">
                <path d={`${path(asked)}Z`} fill="none" stroke={WRONG} strokeWidth={2.4} strokeLinejoin="round" />
                <path d={`M${px(2.8) - 10} ${py(-1.75)}v-10h10`} fill="none" stroke={WRONG} />
                {word(middle([asked[0], asked[2]]), -8, -8, names.hyp, 'var(--text-primary)', 'end')}
                {word(middle([asked[0], asked[1]]), 0, 18, names.level, 'var(--text-primary)')}
                {word(middle([asked[1], asked[2]]), 8, 4, names.upright, 'var(--text-primary)', 'start')}
              </g>
            ) : (
              <g pointerEvents="none">
                {k < 12 && word(middle(triangle.two, id === 'sine' ? 0.62 : id === 'secant' ? 0.35 : 0.5), -9, id === 'secant' ? 14 : -2, '2', CURVE, 'end')}
                {word(middle(triangle.x, id === 'secant' || k === 10 || k === 11 ? 0.25 : 0.5), 0, -7, k === 12 ? 'x = 2' : 'x', LEVEL)}
                {id === 'sine'
                  ? k < 12 && word(middle(triangle.root, 0.3), 8, 4, info.root, AREA, 'start')
                  : word(middle(triangle.root, 0.55), 9, 16, info.root, AREA, 'start')}
                {(t === 0 || t === 1) && (
                  <text x={px(info.right)} y={id === 'sine' && !zoom ? py(2.4) : 14} textAnchor="end" fill={AREA} {...MONO} {...HALO}>
                    {id === 'sine' ? <><tspan fill={ANGLE}>{num(2 * theta, 3)}</tspan> + {num(c.area(theta) - 2 * theta, 3)} = {num(c.area(theta), 3)}</> : `area ${num(c.area(theta), 3)}`}
                  </text>
                )}
                {t === 1 && (
                  <text x={tx(info.turn)} y={14} textAnchor="end" fill={pays ? AREA : LABEL} {...MONO} {...HALO}>
                    {pays || id !== 'secant' ? `area ${num(pays ? c.area(theta) : c.unpaidArea(theta), 3)}` : 'no limit'}
                  </text>
                )}
                {zoom && (
                  <>
                    {word(middle([tail, tip]), Math.sin(theta) * 24, -Math.cos(theta) * 14 + 4, '2 dθ', ANGLE)}
                    {word(middle([elbow, tip]), 0, 17, k === 12 ? 'dx = 0' : 'dx', LEVEL)}
                    {k > 3 && k < 9 && word([px(tip[0] - 0.48 * Math.cos(theta / 2)), py(tip[1] + 0.48 * Math.sin(theta / 2))], 0, 4, 'θ', ANGLE)}
                  </>
                )}
                {id === 'sine' && t === 1 && pays && k < 12 && (
                  <text x={Math.min(tx(theta) + 10, tx(info.turn) - (small ? 81 : 131))} y={py(Math.max(paid, 3.1)) - 14} {...MONO} fontSize={font - 1} {...HALO}>
                    {!small && <tspan fill={AREA}>{num(f)} </tspan>}<tspan fill={LEVEL}>× {num(c.rate(theta))}</tspan><tspan fill={AREA}> = {num(paid)}</tspan>
                  </text>
                )}
                {/* In the circle, θ is also the angle of the triangle at P. */}
                {id === 'sine' && k < 11 && <path d={path(span(0, theta, 16).map((a) => [rx - 0.36 * Math.sin(a), ry - 0.36 * Math.cos(a)]))} fill="none" stroke={ANGLE} strokeWidth={2} />}
                {id === 'sine' && k > 2 && k < 10 && word([px(rx - 0.58 * Math.sin(theta / 2)), py(ry - 0.58 * Math.cos(theta / 2))], 0, 4, 'θ', ANGLE)}
                {/* θ at the center */}
                <path d={path(span(0, theta, 16).map((a) => around(a, 0.36)))} fill="none" stroke={ANGLE} strokeWidth={2} />
                {k > 1 && <text x={px(around(theta / 2, 0.58)[0])} y={py(around(theta / 2, 0.58)[1]) + 4} textAnchor="middle" fill={ANGLE} fontWeight={700} {...HALO}>θ</text>}
                {word([px(0), py(cy)], id === 'secant' ? 0 : -10, id === 'secant' ? -8 : id === 'sine' ? 17 : 4, 'O', LABEL)}
              </g>
            )}

            {!open && (
              <>
                <g data-drag="point" data-hold style={{ cursor: 'grab' }}>
                  <circle cx={handle.x} cy={handle.y} r={20} fill="transparent" />
                  <circle cx={handle.x} cy={handle.y} r={7.5} fill={ANGLE} stroke="var(--math-handle-ring)" strokeWidth={2} />
                  <text x={handle.x + 11} y={handle.y - 9} fill={ANGLE} fontWeight={700} {...HALO}>P</text>
                </g>
                <g data-drag="theta" data-hold style={{ cursor: 'ew-resize' }}>
                  <circle cx={tx(theta)} cy={base} r={20} fill="transparent" />
                  <circle cx={tx(theta)} cy={base} r={6.5} fill={ANGLE} stroke="var(--math-handle-ring)" strokeWidth={2} />
                </g>
              </>
            )}
          </svg>
        </div>

        <div className="viz-legend">
          {open ? <span>Choose the longest side above.</span> : (
            <>
              <span>{named ? 'Drag P, the point on θ, or the strips.' : 'Drag P. To move the strips, first choose what x is.'}</span>
              <span className="legend-item"><span className="legend-swatch" style={{ background: ANGLE }} />angle θ, in equal turns</span>
              <span className="legend-item"><span className="legend-swatch" style={{ background: LEVEL }} />x and its steps dx</span>
              <span className="legend-item"><span className="legend-swatch" style={{ background: AREA }} />root</span>
              <span className="legend-item"><span className="legend-swatch" style={{ background: AREA, opacity: 0.45, height: 10 }} />{id === 'sine' ? 'triangle, and strips on θ' : 'area'}</span>
              {id === 'sine' && <span className="legend-item"><span className="legend-swatch" style={{ background: ANGLE, opacity: 0.35, height: 10 }} />sector</span>}
            </>
          )}
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Angle θ</span>
              <span className="mono-val">{open ? '?' : `${piText(k)}, x = ${num(x)}`}</span>
            </div>
            <input className="range-slider" type="range" min={1} max={c.kMax} disabled={open} value={k} aria-valuetext={`${piText(k)}, x = ${num(x)}`} onChange={(e) => change({ k: Number(e.target.value) })} />
          </label>
          <label className="control-field">
            <div className="control-label-row">
              <span>Strips from x to θ</span>
              <span className="mono-val">{num(t * 100, 0)}%</span>
            </div>
            <input className="range-slider" type="range" min={0} max={100} step={5} disabled={!named} value={Math.round(t * 100)} onChange={(e) => carryTo(Number(e.target.value) / 100)} />
          </label>
          <button type="button" className={`btn btn-sm ${named && t < 1 ? 'btn-primary' : ''}`} disabled={!named} style={{ opacity: named ? 1 : 0.5 }} onClick={t < 1 ? play : () => carryTo(0)}>
            {t < 1 ? 'Move the strips to θ' : 'Return to x'}
          </button>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">The Root Is a Side</h2>
        </div>

        {named && (
          <div className="math-readout-box">
            {info.tex.filter((_, i) => i !== 1 || pays || t === 1).map((tex) => <MathTex key={tex} tex={tex} />)}
            {t === 1 && pays && <MathTex tex={info.answer} />}
            {t === 1 && pays && id === 'sine' && (
              <div style={{ display: 'flex', gap: '0.6rem', fontSize: '0.88rem', fontWeight: 600 }}>
                <span style={{ color: ANGLE }}><MathTex tex={String.raw`2\arcsin\tfrac{x}{2}`} /><br />sector {num(2 * theta, 3)}</span>
                <span>+</span>
                <span style={{ color: AREA }}><MathTex tex={String.raw`\tfrac12 x\sqrt{4-x^2}`} /><br />triangle {num(c.area(theta) - 2 * theta, 3)}</span>
              </div>
            )}
          </div>
        )}

        <div className="insight-callout" style={{ whiteSpace: 'pre-line' }}>{unbroken(explain(view))}</div>

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>Predict, then check</h3>
          <div className="prompt-list">
            {PROMPTS.map((item) => (
              <button key={item.title} type="button" className={`prompt-card ${prompt === item.title ? 'is-active' : ''}`} onClick={() => start(item.view, item.title)}>
                <span className="prompt-title">{item.title}</span>
                <span className="prompt-desc">{item.description}</span>
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}

export default TrigSubstitutionViz;
