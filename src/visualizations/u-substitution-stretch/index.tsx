import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import { carry, EXAMPLES, front, hasPartner, mix, rideFor, rideOf, strip, total, type Example, type ExampleId, type Rect } from './math';

const STEP = 'var(--math-secant)';
const AREA = 'var(--math-area)';
const CURVE = 'var(--math-curve)';
const PICKED = 'var(--math-parameter)';
const WRONG = 'var(--math-axis)';
const LABEL = 'var(--math-axis-label)';
const CANVAS = 'var(--math-canvas-bg)';
const HALO = { paintOrder: 'stroke', stroke: CANVAS, strokeWidth: 4, strokeLinejoin: 'round' } as const;
const RING = { stroke: 'var(--math-handle-ring)', strokeWidth: 2 };
const MONO = { fontFamily: 'var(--font-mono)', fontWeight: 700 } as const;
const PLAIN_TYPE = { fontVariantLigatures: 'none' } as const;

const TOP = 14;
const FOOT = 72;

/** The part of the plane each example needs, in units. Both graphs use the same unit and the same zero. */
const FRAME = {
  sine: { left: -0.3, right: 3.35, up: 2.1, down: 0, uUp: 1.08, xTicks: [6, 12], uTicks: [6, 12, 18, 24], yTicks: [1, 2] },
  fold: { left: -1.5, right: 2, up: 1.08, down: 0.95, uUp: 1.08, xTicks: [-1, -0.5, 0.5, 1], uTicks: [0.5, 1, 1.5], yTicks: [-0.5, 0.5] },
};

interface View {
  id: ExampleId;
  /** Bounds and the picked strip, counted in steps of dx. */
  ka: number;
  kb: number;
  k: number;
  /** 0: on the x-axis. 1: on the u-axis. */
  t: number;
  cancel: boolean;
  guess: number | null;
}

const START: View = { id: 'double', ka: 0, kb: 12, k: 3, t: 0, cancel: false, guess: null };
const FOLD: Partial<View> = { id: 'fold', ka: -8, kb: 4, k: -7 };

interface Prompt {
  title: string;
  description: string;
  view: Partial<View>;
}

const PROMPTS: Prompt[] = [
  {
    title: '1. The x bounds are 0 and π/2. Where does u stop?',
    description: 'With u = 2x, the lower bound stays at 0. Put the ? marker where the upper bound lands. Then carry the strips.',
    view: {},
  },
  {
    title: '2. Take away the 2. How full is the arch?',
    description: 'Each strip of sin(2x) has only one block, and the bounds are the same. How much of the arch sin(u) will the strips fill? Decide, then carry.',
    view: { id: 'single' },
  },
  {
    title: '3. Follow a path that turns back',
    description: 'Now u = x², from x = −1.2 to 0.6. Put the ? marker where 0.6 lands. Carry the strips and watch where the path turns. Then pick strips. Which of them share a place with another?',
    view: FOLD,
  },
  {
    title: '4. End at 1.2 instead of 0.6',
    description: 'The path on x is longer now. Does the total move further from 0 or closer to it? Mark where 1.2 lands, then carry and cancel.',
    view: { ...FOLD, kb: 8 },
  },
  {
    title: '5. Does every strip get wider?',
    description: 'For u = x² the stretch is different at each x. Pick a strip that you expect to get narrower. Then carry them all and check.',
    view: { ...FOLD, ka: 0, kb: 8, k: 6 },
  },
];

const minus = (text: string) => text.replace('-', '−');
const num = (value: number, digits = 2) => minus(formatNum(value, digits));

/** n · π/24 as a reduced fraction. */
function piText(n: number): string {
  if (n === 0) return '0';
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  const d = gcd(n, 24);
  return `${n / d === 1 ? '' : n / d}π${d === 24 ? '' : `/${24 / d}`}`;
}
const xText = (ex: Example, k: number) => (ex.blocks ? piText(k) : num(k * ex.dx));
const uText = (ex: Example, k: number) => (ex.blocks ? piText(2 * k) : num(ex.g(k * ex.dx)));
/** Every true landing place is on or close to one of these steps. */
const guessStep = (ex: Example) => (ex.blocks ? ex.dx : 0.03);
const piTex = (text: string) => text.replace('π', '\\pi').replace('−', '-');

function explain({ ka, kb, k, t, cancel, guess }: View, ex: Example): string {
  if (t === 0) {
    if (ex.id === 'double') return 'Each strip is two blocks of height sin(2x), one on top of the other. The u-axis below uses the same unit, but u = 2x moves twice as fast as x.';
    if (ex.id === 'single') return 'Each strip is one block. The dashed blocks are missing, because the integrand has no factor 2.';
    return 'The integrand is 2x times the thin curve e^(−x²). A short bar marks the thin curve at the picked strip. The factor 2x is also the rate of u = x². It is negative on the left, so those strips count as negative and are hatched.';
  }
  if (t < 1) {
    return ex.blocks
      ? 'The threads join each x to its u and spread apart. The blocks do not change size.'
      : 'The strips go in the order of x. The step is multiplied by 2x and the height is divided by 2x, so the area does not change. Only e^(−x²) is left as the height. When x is negative, the threads cross and the step turns to point left.';
  }
  const ub = ex.g(kb * ex.dx);
  const all = num(total(ex, ka, kb), 3);
  let verdict = '';
  if (guess !== null) {
    verdict = Math.abs(guess - ub) < guessStep(ex) * 0.76
      ? `Yes, the upper bound lands at u = ${uText(ex, kb)}.\n`
      : `You marked ${ex.blocks ? piText(Math.round(guess / ex.dx)) : num(guess)}, but x = ${xText(ex, kb)} lands at u = ${uText(ex, kb)}.${
          Math.abs(guess - kb * ex.dx) < 0.03 ? ` That mark keeps the x bound. Stopping there would give ${num(ex.F(guess) - ex.F(ex.g(ka * ex.dx)), 3)}, not ${all}.` : ''
        }\n`;
  }
  if (ex.id === 'double') {
    return `${verdict}Each place on u is two blocks wide, and each strip brought two blocks. They now lie side by side and fill sin(u). The factor 2 in the integrand pays for the wider step: du = 2 dx. The area is still ${all}.`;
  }
  if (ex.id === 'single') {
    return `Each place on u is still two blocks wide, but each strip brought only one. Half of every place is empty, so the area is ½ of the area under sin(u): ${all}. This is where the ½ in ½ ∫ sin(u) du comes from.`;
  }
  const turns = ka < 0 && kb > 0;
  if (!turns) {
    return `${verdict}${
      kb <= 0
        ? 'Here x goes right but u goes left. The strips stand above the u-axis, and their steps are negative, so they still count as negative.'
        : 'A strip becomes 2x times as wide, with x at its middle. It gets narrower when x is less than ½, and wider after that. Near x = 0 the threads crowd together, because the rate 2x is almost 0.'
    } The total is still ${all}.`;
  }
  if (cancel) {
    return ka === -kb
      ? `${verdict}Every strip had a partner, so nothing is left. The path on u ends where it started, and the total is 0.`
      : `${verdict}The partners are gone. What is left lies between the two bounds, u = ${uText(ex, ka)} and u = ${uText(ex, kb)}. Its total is ${all}, the same as on x. This is why you only need the two bounds of u.`;
  }
  return `${verdict}The path on u goes left to 0, then turns and goes right. A place that is half hatched and half solid holds two strips, from x and −x. They have the same size and opposite signs. ${hasPartner(ex, k, ka, kb) ? 'The picked strip has such a partner, with a dashed outline.' : 'The picked strip has no partner.'}`;
}

export function USubstitutionStretchViz() {
  const [view, setView] = useState<View>(START);
  const [active, setActive] = useState<Prompt | null>(PROMPTS[0]);
  const [playing, setPlaying] = useState(false);
  const [width, setWidth] = useState(690);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ target: string; x: number; y: number; ride: number; rideAt: number; axis?: 'x' | 'y' } | null>(null);
  const uid = useId();

  useLayoutEffect(() => {
    const svg = svgRef.current!;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(svg);
    // A touch on a handle or on the picked strip drags it. A touch anywhere else scrolls the page.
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
      setView((v) => ({ ...v, t: Math.min(1, v.t + dt * (v.id === 'fold' ? 0.2 : 0.45)) }));
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing]);
  useEffect(() => {
    if (view.t === 1) setPlaying(false);
  }, [view.t]);

  const ex = EXAMPLES[view.id];
  const { ka, kb, k, t, cancel, guess } = view;
  const { dx } = ex;
  const landed = t === 1;
  const change = (next: Partial<View>) => setView((v) => ({ ...v, ...next }));
  const open = (next: Partial<View>, prompt: Prompt | null) => {
    setPlaying(false);
    setActive(prompt);
    setView({ ...START, ...next });
  };
  const rideTo = (to: number) => {
    setPlaying(false);
    change({ t: clamp(to, 0, 1), cancel: false });
  };
  const play = () => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) rideTo(1);
    else setPlaying(true);
  };
  const restart = () => change({ t: 0, cancel: false, guess: null });
  // A guess belongs to one upper bound.
  const moveBound = (which: 'ka' | 'kb', to: number) =>
    setView((v) => {
      const next = { ...v };
      next[which] = which === 'ka' ? clamp(Math.round(to), ex.kMin, v.kb - 1) : clamp(Math.round(to), v.ka + 1, ex.kMax);
      if (next[which] === v[which]) return v;
      return { ...next, k: clamp(v.k, next.ka, next.kb - 1), cancel: false, guess: which === 'kb' ? null : v.guess };
    });

  // Layout: one unit has the same length in both directions and on both graphs.
  const small = width < 520;
  const font = small ? 11 : 13;
  const frame = ex.blocks ? FRAME.sine : FRAME.fold;
  const unit = Math.min(160, (width - 16) / (frame.right - frame.left));
  const zero = (width - (frame.right + frame.left) * unit) / 2;
  const px = (value: number) => zero + value * unit;
  const xAxis = TOP + frame.up * unit;
  const uAxis = xAxis + (frame.down + frame.uUp) * unit + (small ? 34 : 44);
  const height = uAxis + FOOT;
  const baseAt = (ride: number) => mix(xAxis, uAxis, ride);
  const rideAt = (n: number) => rideOf(ex, n, ka, kb, t);

  const strips = Array.from({ length: kb - ka }, (_, i) => ka + i);
  const edges = [...strips, kb];
  const picked = strip(ex, k);
  const ride = rideAt(k);
  const pairs = strips.some((n) => hasPartner(ex, n, ka, kb));
  const gone = (n: number) => cancel && hasPartner(ex, n, ka, kb);
  /** Both strips of a pair are on u, so they share one place. */
  const shares = (n: number) => !cancel && hasPartner(ex, n, ka, kb) && rideAt(n) === 1 && rideAt(-1 - n) === 1;
  const whole = total(ex, ka, kb);
  const exact = Number.isInteger(Number(whole.toFixed(9)));

  const box = (r: Rect, from: number) => ({ x: px(r.x), y: from - (r.y + r.h) * unit, width: r.w * unit, height: r.h * unit });
  const path = (fn: (v: number) => number, from: number, to: number, axis: number) =>
    Array.from({ length: 121 }, (_, i) => {
      const v = mix(from, to, i / 120);
      return `${i ? 'L' : 'M'}${px(v).toFixed(1)} ${(axis - fn(v) * unit).toFixed(1)}`;
    }).join('');

  const snap = guessStep(ex);
  const guessMax = ex.blocks ? Math.PI : 1.83;
  const marked = guess ?? Math.max(0, kb * dx);
  const moveGuess = (to: number) => change({ guess: clamp(Math.round(to / snap) * snap, 0, guessMax) });

  const world = (event: React.PointerEvent) => (event.clientX - svgRef.current!.getBoundingClientRect().left - zero) / unit;
  const onMove = (event: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const at = world(event);
    if (d.target === 'guess') moveGuess(at);
    else if (d.target === 'ka' || d.target === 'kb') moveBound(d.target, at / dx);
    else {
      const across = Math.abs(event.clientX - d.x);
      const down = Math.abs(event.clientY - d.y);
      if (!d.axis && Math.max(across, down) > 5) d.axis = across > down ? 'x' : 'y';
      if (d.axis === 'y') rideTo(rideFor(ex, k, ka, kb, clamp(d.ride + (event.clientY - d.y) / (uAxis - xAxis), 0, 1)));
      if (d.axis === 'x') {
        // On u, the strips at x and −x share a place. Keep the one nearest to the picked strip.
        const miss = (n: number) => {
          const s = strip(ex, n);
          return Math.abs(mix(s.x0 + s.x1, s.u0 + s.u1, d.rideAt) / 2 - at) + Math.abs(n - k) * 1e-6;
        };
        change({ k: strips.reduce((best, n) => (miss(n) < miss(best) ? n : best)) });
      }
    }
  };

  const drawStrip = (n: number, at: number, axis: number, ghost: boolean) => {
    const negative = strip(ex, n).area < 0;
    return carry(ex, n, at).map((r, j) => {
      // Two strips in one place each show one half of it, so that neither hides the other.
      const { x, y, width: w, height: h } = box(r, axis);
      const shape = `M${x} ${y + h}` + (ghost || !shares(n) ? `V${y}h${w}v${h}Z` : negative ? `V${y}h${w}Z` : `L${x + w} ${y}v${h}Z`);
      return (
        <g key={`${n} ${j}`} data-drag="strip" data-k={n} data-t={at} data-hold={n === k || undefined} opacity={at > 0 && at < 1 && n !== k ? 0.35 : 1}>
          <path
            d={shape}
            fill={gone(n) && !ghost ? 'transparent' : AREA}
            fillOpacity={ghost ? 0.1 : negative ? 0.14 : j ? 0.22 : 0.42}
            stroke={gone(n) && !ghost ? WRONG : AREA}
            strokeWidth={ghost ? 0.6 : 1}
            strokeDasharray={gone(n) && !ghost ? '3 3' : undefined}
          />
          {negative && !(gone(n) && !ghost) && <path d={shape} fill={`url(#${uid}-hatch)`} opacity={ghost ? 0.3 : 1} pointerEvents="none" />}
        </g>
      );
    });
  };
  const outline = (n: number, at: number, dash?: string) =>
    carry(ex, n, at).map((r, j) => <rect key={j} {...box(r, baseAt(at))} fill="none" stroke={PICKED} strokeWidth={2.4} strokeDasharray={dash} pointerEvents="none" />);

  const threadAt = (n: number, at: number) => px(mix(n * dx, ex.g(n * dx), at));
  const band = (n: number, at: number) => (
    <path d={`M${px(n * dx)} ${xAxis}L${threadAt(n, at)} ${baseAt(at)}H${threadAt(n + 1, at)}L${px((n + 1) * dx)} ${xAxis}Z`} fill={STEP} opacity={0.22} />
  );
  /** The picked step as an arrow, so that its direction shows its sign. */
  const stepArrow = (at: number) => {
    const from = threadAt(k, at);
    const to = threadAt(k + 1, at);
    const head = Math.sign(to - from) * Math.min(9, Math.abs(to - from));
    return <path d={`M${from} ${baseAt(at) - 2.5}H${to - head}v-4.5L${to} ${baseAt(at)}L${to - head} ${baseAt(at) + 7}v-4.5H${from}Z`} fill={STEP} pointerEvents="none" />;
  };
  const reached = front(ex, ka, kb, t);
  const mate = shares(k) || gone(k) ? -1 - k : null;
  const legs = ka < 0 && kb > 0 ? [[ka, 0], [0, kb]] : [[ka, kb]];
  const tickText = (value: number) => (ex.blocks ? piText(value) : minus(String(value)));
  const tickAt = (value: number) => (ex.blocks ? value * dx : value);
  // The labels of the bounds stand outside the interval, and a tick label gives way to them.
  const textWidth = (text: string) => text.length * font * 0.58;
  const aText = `a = ${xText(ex, ka)}`;
  const bText = `b = ${xText(ex, kb)}`;
  const aLeft = Math.max(4, px(ka * dx) - 4 - textWidth(aText));
  const bLeft = Math.max(px(kb * dx) - 2, aLeft + textWidth(aText) + 8);
  const tickFits = (x: number) => [[aLeft, aText], [bLeft, bText]].every(([left, text]) => x < Number(left) - 14 || x > Number(left) + textWidth(String(text)) + 14);
  const canGuess = ex.id !== 'single';
  const du = picked.u1 - picked.u0;
  const rate = du / dx;
  const rateText = rate < 0 ? `(${num(rate)})` : num(rate);
  const uIntegral = ex.blocks ? `${ex.blocks === 1 ? '\\tfrac12' : ''}\\int_{${piTex(uText(ex, ka))}}^{${piTex(uText(ex, kb))}} \\sin u\\,du` : `\\int_{${ex.g(ka * dx).toFixed(2)}}^{${ex.g(kb * dx).toFixed(2)}} e^{-u}\\,du`;
  const xIntegral = `\\int_{${piTex(xText(ex, ka))}}^{${piTex(xText(ex, kb))}} ${ex.blocks ? `${ex.blocks === 2 ? '2' : ''}\\sin(2x)` : '2x\\,e^{-x^2}'}\\,dx`;
  const place = t === 0 ? 'on x' : landed ? 'on u' : 'between x and u';

  return (
    <div className="viz-workspace" style={PLAIN_TYPE}>
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Integrand">
            {Object.values(EXAMPLES).map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${item === ex ? 'is-selected' : ''}`}
                aria-pressed={item === ex}
                onClick={() => open(item.id === 'fold' ? FOLD : { id: item.id }, null)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="preset-pills" role="group" aria-label="Carry the strips">
            {/* One button changes its job, so that it keeps the keyboard focus. */}
            <button type="button" className={`btn btn-sm ${landed && (cancel || !pairs) ? '' : 'btn-primary'}`} onClick={!landed ? play : pairs ? () => change({ cancel: !cancel }) : restart}>
              {!landed ? `Carry the strips to u = ${ex.blocks ? '2x' : 'x²'}` : !pairs ? 'Start again' : cancel ? 'Show the pairs' : 'Cancel the pairs'}
            </button>
            {landed && pairs && <button type="button" className="btn btn-sm" onClick={restart}>Start again</button>}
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
            aria-label={`Graph of ${ex.label} on x, above the graph of ${ex.blocks ? 'sin(u)' : 'e^(−u)'} on u. The strips are ${place}.`}
            onPointerDown={(event) => {
              const el = (event.target as Element).closest<SVGElement>('[data-drag]');
              if (!el) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              const target = el.dataset.drag!;
              drag.current = { target, x: event.clientX, y: event.clientY, ride: target === 'strip' ? rideAt(Number(el.dataset.k)) : 0, rideAt: Number(el.dataset.t) };
              if (target === 'strip') change({ k: Number(el.dataset.k) });
              if (target === 'guess') moveGuess(marked);
            }}
            onPointerMove={onMove}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
          >
            <defs>
              <pattern id={`${uid}-hatch`} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width={2} height={6} fill={AREA} />
              </pattern>
            </defs>

            {/* Both graphs, with one zero and one unit */}
            {[{ axis: xAxis, up: frame.up, down: frame.down }, { axis: uAxis, up: frame.uUp, down: 0 }].map(({ axis, up, down }, i) => (
              <g key={i}>
                <g stroke="var(--math-grid-major)">
                  {frame.yTicks.filter((y) => y <= up && y >= -down).map((y) => (
                    <line key={y} x1={8} x2={width - 8} y1={axis - y * unit} y2={axis - y * unit} />
                  ))}
                  <line x1={zero} x2={zero} y1={axis - up * unit} y2={axis + down * unit} stroke={WRONG} />
                </g>
                <line x1={8} x2={width - 8} y1={axis} y2={axis} stroke={WRONG} strokeWidth={1.6} />
              </g>
            ))}

            {/* The strips where they started. They stay as a pale copy. */}
            {ex.id === 'single' && (t ? [0, t] : [0]).map((at, i) => (
              <g key={i} fill="none" stroke={WRONG} strokeDasharray="3 3" opacity={i === 0 && t ? 0.35 : 0.8}>
                {strips.map((n) => <rect key={n} {...box(carry(ex, n, at, 2)[1], baseAt(at))} />)}
              </g>
            ))}
            {strips.filter((n) => rideAt(n) > 0).map((n) => drawStrip(n, 0, xAxis, true))}
            {!ex.blocks && <path d={path((x) => ex.f(ex.g(x)), ex.kMin * dx, ex.kMax * dx, xAxis)} fill="none" stroke={CURVE} strokeWidth={1.2} pointerEvents="none" />}
            <path d={path(ex.y, ex.kMin * dx, ex.kMax * dx, xAxis)} fill="none" stroke={CURVE} strokeWidth={2.4} pointerEvents="none" />
            <path d={path(ex.f, 0, ex.blocks ? Math.PI : 1.95, uAxis)} fill="none" stroke={CURVE} strokeWidth={2.4} pointerEvents="none" />

            {/* The threads grow with the ride */}
            {t > 0 && (
              <g pointerEvents="none">
                {edges.map((n) => {
                  const at = rideAt(Math.max(ka, n - 1));
                  const end = n === ka || n === kb;
                  return <line key={n} x1={px(n * dx)} y1={xAxis} x2={threadAt(n, at)} y2={baseAt(at)} stroke={STEP} strokeWidth={end ? 2 : 1} opacity={end ? 0.9 : 0.4} />;
                })}
                {band(k, ride)}
                {mate !== null && band(mate, 1)}
              </g>
            )}
            {strips.map((n) => drawStrip(n, rideAt(n), baseAt(rideAt(n)), false))}
            {ride > 0 && outline(k, 0)}
            {mate !== null && outline(mate, 0, '5 3')}
            {!gone(k) && outline(k, ride)}
            {/* The factor e^(−x²) at the picked strip. The strip lands with this height. */}
            {!ex.blocks && <line x1={px(picked.x0) - 5} x2={px(picked.x1) + 5} y1={xAxis - picked.mean * unit} y2={xAxis - picked.mean * unit} stroke={PICKED} strokeWidth={3.5} pointerEvents="none" />}

            {/* The picked step on each axis */}
            {stepArrow(0)}
            {ride > 0 && stepArrow(ride)}

            <g fill={LABEL} fontSize={font - 1} textAnchor="middle" pointerEvents="none" {...HALO}>
              {/* Labels go to the side of the axis that has no strips. */}
              {frame.xTicks.filter((v) => tickFits(px(tickAt(v)))).map((v) => <text key={v} x={px(tickAt(v))} y={xAxis + (v < 0 ? -8 : small ? 20 : 22)}>{tickText(v)}</text>)}
              {frame.uTicks.map((v) => <text key={v} x={px(tickAt(v))} y={uAxis + 25}>{tickText(v)}</text>)}
              {frame.yTicks.map((y) => <text key={y} x={ex.blocks ? zero - 12 : 20} y={xAxis - y * unit - 4}>{minus(String(y))}</text>)}
              <text x={ex.blocks ? zero - 12 : 20} y={uAxis - (ex.blocks ? 1 : 0.5) * unit - 4}>{ex.blocks ? 1 : 0.5}</text>
              <text x={zero} y={uAxis + 25}>0</text>
              <text x={width - 12} y={xAxis - 8} fontWeight={600}>x</text>
              <text x={width - 12} y={uAxis - 8} fontWeight={600}>u</text>
            </g>
            <g fill={CURVE} fontWeight={600} pointerEvents="none" {...HALO}>
              <text x={ex.blocks ? px(1.7) : px(1.2)} y={ex.blocks ? xAxis - unit * 1.3 : xAxis - unit * 0.72}>y = {ex.label}</text>
              {!ex.blocks && <text x={px(-0.75)} y={xAxis - unit * 0.72} textAnchor="end">y = e^(−x²)</text>}
              <text x={ex.blocks ? px(2.45) : px(2)} y={uAxis - unit * (ex.blocks ? 0.88 : 0.36)} textAnchor={ex.blocks ? undefined : 'end'}>y = {ex.blocks ? 'sin(u)' : 'e^(−u)'}</text>
            </g>

            {/* The path of u, one lane for each direction */}
            {legs.map(([from, stop], i) => {
              const to = Math.min(stop, reached);
              if (to <= from) return null;
              const start = px(ex.g(from * dx));
              const end = px(ex.g(to * dx));
              const y = uAxis + 38 + i * 18;
              const way = Math.sign(end - start);
              const area = total(ex, from, to);
              return (
                <g key={i} pointerEvents="none">
                  <path d={`M${start} ${y - 5}v10m0 -5H${end - way * 6}`} stroke={STEP} strokeWidth={2.4} fill="none" />
                  <path d={`M${end} ${y}l${-way * 9} -5v10Z`} fill={STEP} />
                  {!ex.blocks && <text x={zero - 12} y={y + 4} textAnchor="end" fill={AREA} {...MONO}>{area > 0 ? '+' : ''}{num(area, 3)}</text>}
                </g>
              );
            })}
            {landed && [ka, kb].map((n) => <circle key={n} cx={px(ex.g(n * dx))} cy={uAxis} r={4.5} fill={STEP} {...RING} pointerEvents="none" />)}

            {([['ka', ka, aText, aLeft], ['kb', kb, bText, bLeft]] as const).map(([target, n, text, left]) => (
              <g key={target} data-drag={target} data-hold style={{ cursor: 'ew-resize' }}>
                <circle cx={px(n * dx)} cy={xAxis} r={18} fill="transparent" />
                <circle cx={px(n * dx)} cy={xAxis} r={7} fill={STEP} {...RING} />
                <text x={left} y={xAxis + (n < 0 ? -12 : small ? 20 : 22)} fill={STEP} fontWeight={700} {...HALO}>{text}</text>
              </g>
            ))}

            {canGuess && (!landed || guess !== null) && (
              <>
                {guess !== null && [CANVAS, WRONG].map((color) => (
                  <line key={color} x1={px(guess)} x2={px(guess)} y1={uAxis} y2={uAxis - ex.f(guess) * unit} stroke={color} strokeWidth={color === WRONG ? 3 : 6} strokeDasharray={color === WRONG ? '6 4' : undefined} pointerEvents="none" />
                ))}
                <g
                  data-drag={landed ? undefined : 'guess'}
                  data-hold={landed ? undefined : true}
                  role="slider"
                  tabIndex={0}
                  aria-label="Your guess for where the upper bound lands on u"
                  aria-valuemin={0}
                  aria-valuemax={Number(guessMax.toFixed(2))}
                  aria-valuenow={Number(marked.toFixed(2))}
                  aria-valuetext={guess === null ? 'not set, press Enter to set it here' : num(guess)}
                  aria-disabled={landed}
                  style={{ cursor: landed ? 'default' : 'ew-resize' }}
                  onKeyDown={(event) => {
                    const by = { ArrowUp: snap, ArrowRight: snap, ArrowDown: -snap, ArrowLeft: -snap, Enter: 0, ' ': 0 }[event.key];
                    if (by === undefined) return;
                    event.preventDefault();
                    if (!landed) moveGuess(marked + by);
                  }}
                >
                  <rect x={px(marked) - 22} y={uAxis - 22} width={44} height={44} fill="transparent" />
                  <path d={`M${px(marked)} ${uAxis - 11}l11 11l-11 11l-11 -11Z`} {...(guess === null ? { fill: CANVAS, stroke: WRONG, strokeWidth: 2 } : { fill: WRONG, ...RING })} />
                  <text x={px(marked)} y={uAxis + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill={guess === null ? WRONG : CANVAS}>?</text>
                </g>
              </>
            )}
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item"><span className="legend-swatch" style={{ background: AREA, height: 10 }} />area</span>
          {!ex.blocks && (
            <span className="legend-item">
              <span className="legend-swatch" style={{ height: 10, background: `repeating-linear-gradient(135deg, ${AREA} 0 2px, transparent 2px 4px)` }} />counts as negative
            </span>
          )}
          {pairs && landed && !cancel && (
            <span className="legend-item">
              <span className="legend-swatch" style={{ height: 14, background: `linear-gradient(to bottom right, transparent 50%, ${AREA} 50%), repeating-linear-gradient(135deg, ${AREA} 0 2px, transparent 2px 4px)` }} />a pair: two strips in one place
            </span>
          )}
          <span className="legend-item"><span className="legend-swatch" style={{ background: STEP }} />steps and bounds</span>
          <span className="legend-item"><span className="legend-swatch" style={{ background: PICKED }} />picked strip</span>
          <span>Drag the picked strip down to carry it{ex.blocks ? '' : ' and the strips before it'}, or sideways to pick another. Drag a, b or the ? marker.</span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', columnGap: '2rem' }}>
          <label className="control-field">
            <span className="control-label-row"><span>Carry the strips</span><span className="mono-val">{place}</span></span>
            <input className="range-slider" type="range" min={0} max={1} step={ex.blocks ? 0.05 : 0.02} value={t} aria-valuetext={place} onChange={(e) => rideTo(Number(e.target.value))} />
          </label>
          <label className="control-field">
            <span className="control-label-row"><span>Picked strip</span><span className="mono-val" style={{ color: PICKED }}>x from {xText(ex, k)} to {xText(ex, k + 1)}</span></span>
            <input className="range-slider" type="range" min={ka} max={kb - 1} value={k} aria-valuetext={`x from ${xText(ex, k)} to ${xText(ex, k + 1)}`} onChange={(e) => change({ k: Number(e.target.value) })} />
          </label>
          {([['Lower bound a', 'ka', ka], ['Upper bound b', 'kb', kb]] as const).map(([name, which, n]) => (
            <label key={which} className="control-field">
              <span className="control-label-row"><span>{name}</span><span className="mono-val">{xText(ex, n)}</span></span>
              <input className="range-slider" type="range" min={ex.kMin} max={ex.kMax} value={n} aria-valuetext={xText(ex, n)} onChange={(e) => moveBound(which, Number(e.target.value))} />
            </label>
          ))}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <h2 className="panel-heading">New axis, same area</h2>
        <div className="insight-callout" style={{ whiteSpace: 'pre-line' }} aria-live="polite">{explain(view, ex)}</div>
        <div className="math-readout-box">
          <div className="readout-row"><strong style={{ color: PICKED }}>Picked strip</strong><span>on x → on u</span></div>
          <div className="readout-row"><span>{ex.blocks ? 'Rate of u' : 'Factor 2x, average'}</span><span className="mono-val">{num(rate)}</span></div>
          <div className="readout-row"><span>Step</span><span className="mono-val">{num(dx, 3)} × {rateText} = {ride === 1 ? num(du * (1 + 1e-9), 3) : '?' /* 0.1125 must round up */}</span></div>
          <div className="readout-row"><span>{ex.id === 'single' ? 'Average height' : 'Height'}</span><span className="mono-val">{num(picked.area / dx, 3)} ÷ {rateText} = {ride === 1 ? num(picked.area / du, 3) : '?'}</span></div>
          <div className="readout-row"><span>Step × height</span><span className="mono-val">{num(picked.area, 3)} → {ride === 1 ? num(picked.area, 3) : '?'}</span></div>
        </div>
        {landed && (
          <div className="math-readout-box">
            <MathTex tex={xIntegral} />
            <MathTex tex={`= ${uIntegral} ${exact ? '=' : '\\approx'} ${piTex(num(whole, exact ? 0 : 3))}`} />
          </div>
        )}
        <h3 className="panel-heading">Predict, then carry</h3>
        <div className="prompt-list">
          {PROMPTS.map((prompt) => (
            <button
              key={prompt.title}
              type="button"
              className={`prompt-card ${active === prompt ? 'is-active' : ''}`}
              style={PLAIN_TYPE}
              aria-pressed={active === prompt}
              onClick={() => open(prompt.view, prompt)}
            >
              <span className="prompt-title">{prompt.title}</span>
              <span className="prompt-desc">{prompt.description}</span>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}

export default USubstitutionStretchViz;
