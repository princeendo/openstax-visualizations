import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import { EXAMPLES, GAP, edges, nearest, piles, snap, type Example, type ExampleId } from './math';

const CURVE = 'var(--math-curve)';
const WIDTH = 'var(--math-secant)';
const HEIGHT = 'var(--math-area)';
const NOW = 'var(--math-parameter)';
const AXIS = 'var(--math-axis)';
const LABEL = 'var(--math-axis-label)';
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 4, strokeLinejoin: 'round' } as const;
const RING = { stroke: 'var(--math-handle-ring)', strokeWidth: 2 };

type Part = 'last' | 'first' | 'other' | 'wanted';

/** What each example says. `side` names the path as it is read from the u-axis. */
const TEXT: Record<ExampleId, { title: string; description: string; u: string; v: string; side?: string; question: string; parts: [string, string]; other: string; exchanged: string }> = {
  ln: {
    title: '1. Find the area under ln x from 1 to e',
    description: 'You have no antiderivative of ln x yet. Grow the box to x = e. Find the size of the box, then the size of the pile on the left. Read that pile from the u-axis. What is left for the area under ln x?',
    u: 'ln x', v: 'x', side: 'v = eᵘ',
    question: '\\ln x\\,dx', parts: ['u=\\ln x,\\quad du=\\tfrac{1}{x}\\,dx', 'dv=dx,\\quad v=x'], other: '\\int_a^b x\\cdot\\tfrac{1}{x}\\,dx=\\int_a^b 1\\,dx', exchanged: '\\Big[x\\ln x\\Big]_a^b-\\int_a^b 1\\,dx',
  },
  lnLate: {
    title: '2. Start at 2 instead of 1',
    description: 'At x = 4 the box is 4 ln 4 ≈ 5.55 and the left pile is 2. Someone says that the area under ln x from 2 to 4 is 5.55 − 2 = 3.55. Grow the box. Is that right?',
    u: 'ln x', v: 'x', side: 'v = eᵘ',
    question: '\\ln x\\,dx', parts: ['u=\\ln x,\\quad du=\\tfrac{1}{x}\\,dx', 'dv=dx,\\quad v=x'], other: '\\int_a^b x\\cdot\\tfrac{1}{x}\\,dx=\\int_a^b 1\\,dx', exchanged: '\\Big[x\\ln x\\Big]_a^b-\\int_a^b 1\\,dx',
  },
  xcos: {
    title: '3. Move the cosine into the width',
    description: 'The lower graph is x cos x. It falls to 0 at x = π/2, so its last strip is very short. Will that strip be short or tall in the box? Decide, then grow the box.',
    u: 'x', v: 'sin x', side: 'v = sin u',
    question: 'x\\cos x\\,dx', parts: ['u=x,\\quad du=dx', 'dv=\\cos x\\,dx,\\quad v=\\sin x'], other: '\\int_a^b \\sin x\\,dx', exchanged: '\\Big[x\\sin x\\Big]_a^b-\\int_a^b \\sin x\\,dx',
  },
  swap: {
    title: '4. Exchange the roles',
    description: 'The question is the same, but now u = cos x and v = x²/2. The box starts empty. How big will it be at x = π/2? Decide, then grow it.',
    u: 'cos x', v: 'x²/2',
    question: 'x\\cos x\\,dx', parts: ['u=\\cos x,\\quad du=-\\sin x\\,dx', 'dv=x\\,dx,\\quad v=\\tfrac{x^2}{2}'], other: '\\int_a^b \\tfrac{x^2}{2}(-\\sin x)\\,dx=-\\int_a^b \\tfrac{x^2}{2}\\sin x\\,dx', exchanged: '\\Big[\\tfrac{x^2}{2}\\cos x\\Big]_a^b+\\int_a^b \\tfrac{x^2}{2}\\sin x\\,dx',
  },
};

const num = (value: number, digits = 2) => formatNum(value, digits).replace('-', '−');
const xText = (x: number) => (x === Math.E ? 'e' : x === Math.PI / 2 ? 'π/2' : num(x));
const xTex = (x: number) => (x === Math.E ? 'e' : x === Math.PI / 2 ? '\\pi/2' : String(Number(x.toFixed(2))));

function explain(ex: Example, a: number, b: number, shown: boolean): string {
  const { first, last, other, wanted } = piles(ex, a, b);
  const done = b === ex.max;
  const start = first > 0.005 ? ` The hatched box, ${num(first)}, was there at the start. It is in neither pile, so take it away too.` : ' The first box was empty.';
  if (ex.id === 'swap') {
    if (!shown) {
      return done && a === 0
        ? 'The last box has no height. Every bit of area that was added on the right has also been removed from the top. So how do the two piles compare?'
        : 'Now u falls as x grows, so du is negative. Each step adds a strip on the right, but it also removes a strip from the top. Removed strips are hatched, and they count as negative.';
    }
    return done && a === 0
      ? 'The box is empty at both ends, so both piles have the same size, 0.571. They are the same region, cut upright and cut level. The new integral has x² in it, so it is harder than the question. Choose the exchange that makes u simpler.'
      : `The removed pile counts as ${num(other, 3)}. Taking away a negative pile adds it back, so the wanted area is ${num(wanted, 3)}.${first > 0.005 ? ` The first box, ${num(first, 3)}, was there at the start, and some of the cuts go through it. The last box and the removed pile cover the same shape as the first box and the wanted pile.` : ''}`;
  }
  if (!shown) {
    if (ex.id === 'xcos') {
      return done
        ? 'The last strip is tall. Its height is only x, and the cosine has gone into its width. That is why it is so thin. Its area did not change. Now read the left pile from the u-axis: its edge is v = sin u.'
        : 'Each strip of x cos x moves up into the box. There it is x tall and cos x · dx wide. The threads show each edge moving from x to v = sin x.';
    }
    if (done && first > 0.005) return 'The last box has three parts. Which of them is in neither pile? Point at each term below the picture to find its region.';
    return done
      ? `The box is ${xText(b)} wide and ${num(ex.u(b))} tall. Turn your head: from the u-axis, the edge of the left pile is v = eᵘ. You know that area.`
      : 'Each step adds two strips to the box. The one on the right is u tall, with area u dv. The one on top is v wide, with area v du. This is the product rule: d(uv) = u dv + v du. The two piles add up its two terms. The right pile is the area under ln x.';
  }
  if (ex.id === 'ln' && done && a === 1) return 'Each left strip is x wide and dx/x tall, so its area is just dx. As the strips get longer, they get thinner, and equal steps of x give equal areas. Together they make e − 1. The area beside v = eᵘ from u = 0 to u = 1 is also e − 1. The box is e · 1, so the area under ln x is e − (e − 1), exactly 1.';
  if (ex.id === 'xcos' && done && a === 0) return 'The left pile is one quarter wave of sine, and its area is exactly 1. The box is π/2. So the wanted area is π/2 − 1 ≈ 0.571. You exchanged x cos x for sin x, which you already know.';
  if (ex.id !== 'xcos') return `The left strips get longer but thinner. Each is x wide and dx/x tall, so its area is just dx. Together they make b − a = ${num(other)}. The last box is ${num(last)}.${start} The wanted area is ${num(wanted)}.`;
  return `The last box is ${num(last)}. The left pile takes ${num(other)} of it.${start} The wanted area is ${num(wanted)}.`;
}

export function IntegrationByPartsViz() {
  const [id, setId] = useState<ExampleId>('ln');
  const [{ a, b }, setBounds] = useState({ a: EXAMPLES.ln.a, b: EXAMPLES.ln.b });
  const [shown, setShown] = useState(false);
  const [lit, setLit] = useState<Part | null>(null);
  const [playing, setPlaying] = useState(false);
  const [width, setWidth] = useState(690);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef<{ end: 'a' | 'b'; on: 'box' | 'graph' } | null>(null);
  const uid = useId();
  const ex = EXAMPLES[id];
  const text = TEXT[id];

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(svgRef.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const dt = clamp((now - last) / 1000, 0, 0.05);
      last = now;
      setBounds((s) => ({ ...s, b: Math.min(ex.max, s.b + (dt * (ex.max - ex.a)) / 4) }));
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, ex]);
  const done = b === ex.max;
  useEffect(() => {
    if (done) setPlaying(false);
  }, [done]);

  const open = (next: ExampleId) => {
    setPlaying(false);
    setShown(false);
    setLit(null);
    setId(next);
    setBounds({ a: EXAMPLES[next].a, b: EXAMPLES[next].b });
  };
  const move = (end: 'a' | 'b', to: number) => {
    setPlaying(false);
    setBounds((s) => (end === 'a' ? { ...s, a: clamp(snap(ex, to), ex.min, s.b - GAP) } : { ...s, b: clamp(snap(ex, to), s.a + GAP, ex.max) }));
  };
  const grow = () => {
    if (done) setBounds({ a: ex.a, b: ex.b });
    else if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) move('b', ex.max);
    else setPlaying(!playing);
  };

  // Layout: one unit has the same length in both directions and on both graphs.
  const small = width < 520;
  const font = small ? 11 : 13;
  const left = small ? 24 : 34;
  const right = small ? 74 : 84;
  const top = 58;
  const span = ex.graph ? Math.max(ex.max, ex.vMax) : ex.vMax;
  const unit = Math.min(ex.graph ? 215 : 260, (width - left - right) / span);
  const zero = left + (width - left - right - span * unit) / 2;
  const px = (value: number) => zero + value * unit;
  const floor = top + ex.uMax * unit;
  const py = (value: number) => floor - value * unit;
  const base = floor + 58 + 0.57 * unit;
  const gy = (value: number) => base - value * unit;
  const height = ex.graph ? base + 32 : floor + 32;

  const { u, v } = ex;
  const [ua, ub, va, vb] = [u(a), u(b), v(a), v(b)];
  const falls = id === 'swap';
  const sizes = piles(ex, a, b);
  const xs = edges(ex, a, b);
  const strips = xs.slice(1).map((x1, i) => ({ x0: xs[i], x1, newest: i === xs.length - 2, fade: 0.14 + 0.3 * ((i + 1) / (xs.length - 1)) }));

  const along = (x0: number, x1: number, n: number, at: (x: number) => [number, number]) =>
    Array.from({ length: n + 1 }, (_, i) => at(x0 + ((x1 - x0) * i) / n).map((c) => c.toFixed(2)).join(' ')).join('L');
  const corner = (x: number): [number, number] => [px(v(x)), py(u(x))];
  const upright = (x0: number, x1: number) => `M${px(v(x0))} ${floor}L${along(x0, x1, 12, corner)}L${px(v(x1))} ${floor}Z`;
  const level = (x0: number, x1: number) => `M${zero} ${py(u(x0))}L${along(x0, x1, 12, corner)}L${zero} ${py(u(x1))}Z`;
  const onGraph = (x: number): [number, number] => [px(x), gy(ex.graph!(x))];
  const under = (x0: number, x1: number) => `M${px(x0)} ${base}L${along(x0, x1, 12, onGraph)}L${px(x1)} ${base}Z`;
  const thread = (x: number) => `${onGraph(x).join(' ')}L${px(v(x))} ${floor}`;
  const dim = (part: Part) => (lit && lit !== part ? 0.3 : 1);
  const light = (part: Part) => ({ onPointerEnter: () => setLit(part), onPointerLeave: () => setLit(null) });

  const drag = (event: PointerEvent) => {
    const { end, on } = dragging.current!;
    const rect = svgRef.current!.getBoundingClientRect();
    const x = (event.clientX - rect.left - zero) / unit;
    move(end, on === 'graph' ? x : nearest(ex, x, (floor - (event.clientY - rect.top)) / unit, ex.min, ex.max));
  };

  const handle = (end: 'a' | 'b', on: 'box' | 'graph', [cx, cy]: [number, number]) => (
    <g
      key={on + end}
      style={{ cursor: on === 'graph' ? 'ew-resize' : 'grab', touchAction: 'none' }}
      onPointerDown={(event) => {
        svgRef.current!.setPointerCapture(event.pointerId);
        dragging.current = { end, on };
        setPlaying(false);
      }}
    >
      <circle cx={cx} cy={cy} r={20} fill="transparent" />
      <circle cx={cx} cy={cy} r={9} fill={end === 'a' ? WIDTH : NOW} {...RING} />
      <text x={cx} y={cy + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--math-handle-label)">{end}</text>
    </g>
  );

  /** Names and, once shown, sizes. A pile that is too small for its name has none. */
  const pileLabel = (part: Part, name: string, x: number, y: number, color: string) => (
    <text x={x} y={y} textAnchor="middle" fill={color} fontWeight={700} opacity={dim(part)} {...HALO}>
      {name}
      {shown && <tspan x={x} dy={font * 1.25}>{num(sizes[part], 3)}</tspan>}
    </text>
  );
  const roomy = Math.abs(ub - ua) * unit > font * 3.4;
  const high = Math.max(ua, ub);
  const middle = (a + b) / 2;
  const removedX = Math.max(px(v(middle) / 2), px(v(middle)) - 14);
  const removedY = Math.min(py((ua + ub) / 2), floor - 28);

  const terms: { part: Part; name: string; swatch: string }[] = [
    { part: 'last', name: 'last box', swatch: `linear-gradient(${CURVE}, ${CURVE}) center / 100% 2px no-repeat` },
    { part: 'first', name: 'first box', swatch: `repeating-linear-gradient(135deg, ${CURVE} 0 2px, transparent 2px 5px)` },
    { part: 'other', name: falls ? 'removed ∫v du' : 'left pile ∫v du', swatch: falls ? `repeating-linear-gradient(45deg, ${WIDTH} 0 2px, transparent 2px 5px)` : WIDTH },
    { part: 'wanted', name: 'wanted ∫u dv', swatch: HEIGHT },
  ];
  const value = (part: Part) => {
    if (!shown && part !== 'last') return falls && part === 'other' ? '(−?)' : '?';
    const n = num(sizes[part], 3);
    return n.startsWith('−') ? `(${n})` : n;
  };
  const round = (n: number) => Math.round(n * 1000);
  const exact = round(sizes.last) - round(sizes.first) - round(sizes.other) === round(sizes.wanted);

  return (
    // The font draws "2x" as "2×" unless its contextual alternates are off.
    <div className="viz-workspace" style={{ fontFeatureSettings: '"calt" 0' }}>
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Integral">
            {Object.values(EXAMPLES).map((item) => (
              <button key={item.id} type="button" className={`btn btn-sm ${item === ex ? 'is-selected' : ''}`} aria-pressed={item === ex} onClick={() => open(item.id)}>
                {item.label}
              </button>
            ))}
          </div>
          <div className="preset-pills">
            <button type="button" className={`btn btn-sm ${done ? '' : 'btn-primary'}`} onClick={grow}>
              {done ? 'Start again' : playing ? 'Pause' : `Grow to x = ${xText(ex.max).replace('.00', '')}`}
            </button>
            <button type="button" className={`btn btn-sm ${shown ? 'is-selected' : ''}`} aria-pressed={shown} onClick={() => setShown(!shown)}>
              Show the sizes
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
            role="img"
            aria-label={`A box with width v = ${text.v} and height u = ${text.u}. It grew from ${num(va)} by ${num(ua)} at x = ${xText(a)} to ${num(vb)} by ${num(ub)} at x = ${xText(b)}. Strips ${falls ? 'removed from' : 'added on'} the top pile up to the left of the corner's path. Strips added on the right pile up under it.${ex.graph ? ' Below, the same right strips stand under the graph of x cos x.' : ''}`}
            onPointerMove={(event) => dragging.current && drag(event)}
            onPointerUp={() => (dragging.current = null)}
            onPointerCancel={() => (dragging.current = null)}
          >
            <defs>
              {[CURVE, WIDTH].map((color, i) => (
                <pattern key={color} id={`${uid}-${i}`} width={8} height={8} patternUnits="userSpaceOnUse" patternTransform={`rotate(${i ? -45 : 45})`}>
                  <line x1={0} x2={0} y1={0} y2={8} stroke={color} strokeWidth={2.6} />
                </pattern>
              ))}
            </defs>

            {/* Axes */}
            <g stroke={AXIS} strokeWidth={1.4}>
              <line x1={zero} x2={zero} y1={26} y2={floor} />
              <line x1={zero} x2={px(span) + right - 12} y1={floor} y2={floor} />
              {ex.graph && <line x1={zero} x2={px(span) + right - 12} y1={base} y2={base} />}
              {ex.graph && <line x1={zero} x2={zero} y1={gy(0.57)} y2={base} />}
            </g>

            {/* The threads carry each edge from x to v */}
            {ex.graph && (
              <g pointerEvents="none">
                <path d={`M${thread(strips[strips.length - 1].x0)}L${px(vb)} ${floor}L${onGraph(b).join(' ')}Z`} fill={WIDTH} opacity={0.25} />
                {xs.map((x) => <path key={x} d={`M${thread(x)}`} stroke={WIDTH} opacity={0.5} />)}
              </g>
            )}

            {/* The two piles */}
            <g opacity={dim('wanted')} {...light('wanted')}>
              {strips.map(({ x0, x1, fade }) => <path key={x0} d={upright(x0, x1)} fill={HEIGHT} fillOpacity={fade} stroke={HEIGHT} strokeWidth={0.9} />)}
              {ex.graph && strips.map(({ x0, x1, fade }) => <path key={x0} d={under(x0, x1)} fill={HEIGHT} fillOpacity={fade} stroke={HEIGHT} strokeWidth={0.9} />)}
            </g>
            <g opacity={dim('other')} {...light('other')}>
              {strips.map(({ x0, x1, fade }) => (
                <path key={x0} d={level(x0, x1)} fill={falls ? `url(#${uid}-1)` : WIDTH} fillOpacity={falls ? 0.35 + fade : fade} stroke={WIDTH} strokeWidth={0.9} />
              ))}
            </g>
            {sizes.first > 0 && (
              <rect x={zero} y={py(ua)} width={va * unit} height={ua * unit} fill={`url(#${uid}-0)`} fillOpacity={0.55} stroke={CURVE} strokeWidth={1.4} opacity={dim('first')} {...light('first')} />
            )}
            <rect x={zero} y={py(ub)} width={vb * unit} height={ub * unit} fill={lit === 'last' ? CURVE : 'none'} fillOpacity={0.2} stroke={CURVE} strokeWidth={lit === 'last' ? 4 : 1.8} opacity={dim('last')} pointerEvents="none" />

            {/* The path of the corner */}
            <g fill="none" stroke={CURVE} pointerEvents="none">
              <path d={`M${along(a, ex.max, 100, corner)}`} strokeWidth={1.4} opacity={0.4} />
              <path d={`M${along(a, b, 80, corner)}`} strokeWidth={3} />
              {ex.graph && <path d={`M${along(ex.min, ex.max, 100, onGraph)}`} strokeWidth={2.4} />}
            </g>
            {/* The newest step, as a strip in each pile */}
            {strips.filter((s) => s.newest).map(({ x0, x1 }) => (
              <path key={x0} d={`${upright(x0, x1)}${level(x0, x1)}${ex.graph ? under(x0, x1) : ''}`} fill="none" stroke={NOW} strokeWidth={(v(x1) - v(x0)) * unit < 6 ? 1.2 : 2.2} strokeLinejoin="round" pointerEvents="none" />
            ))}

            {/* The sides of the box. A level strip is v wide and an upright strip is u tall. */}
            <g fontWeight={700} strokeWidth={2.5} pointerEvents="none">
              <path d={`M${zero} ${py(high) - 17}H${px(vb)}m0 -4v8M${zero} ${py(high) - 21}v8`} stroke={WIDTH} fill="none" />
              <text x={Math.max(zero + 36, px(vb / 2))} y={py(high) - 24} textAnchor="middle" fill={WIDTH} {...HALO}>v = {num(vb)}</text>
              <path d={`M${px(vb) + 17} ${floor}V${py(ub)}m-4 0h8M${px(vb) + 13} ${floor}h8`} stroke={HEIGHT} fill="none" />
              <text x={px(vb) + 24} y={Math.min(floor - 6, py(ub / 2) + 4)} fill={HEIGHT} {...HALO}>u = {num(ub)}</text>
            </g>

            <g fill={LABEL} fontSize={font - 1} pointerEvents="none" {...HALO}>
              {[0, 1, 2, 3, 4].filter((t) => t <= ex.vMax).map((t) => <text key={t} x={px(t)} y={floor + 22} textAnchor="middle">{t}</text>)}
              {ex.uMax >= 1 && Math.abs(ua - 1) * unit > 14 && <text x={zero - 7} y={py(1) + 4} textAnchor="end">1</text>}
              {ex.graph && [0, 1].map((t) => <text key={t} x={px(t)} y={base + 22} textAnchor="middle">{t}</text>)}
              <g fontWeight={600}>
                <text x={zero - 8} y={16}>u = {text.u}</text>
                <text x={px(span) + right - 12} y={floor + 22} textAnchor="end">v = {text.v}</text>
                {ex.graph && <text x={px(span) + right - 12} y={base + 22} textAnchor="end">x</text>}
              </g>
            </g>
            <g pointerEvents="none">
              {ex.graph && <text x={px(ex.max) + 4} y={gy(0) - 26} fill={CURVE} fontWeight={600} {...HALO}>y = x cos x</text>}
              {roomy && !falls && pileLabel('other', '∫v du', px(vb * 0.2), py(ua + (ub - ua) * 0.62), WIDTH)}
              {falls && (ua - ub) * unit > 24 && (
                <g fill={WIDTH} opacity={dim('other')}>
                  <path d={`M${px(vb) + 26} ${removedY}L${removedX} ${py((ua + ub) / 2)}`} stroke={WIDTH} strokeWidth={1.4} />
                  <circle cx={removedX} cy={py((ua + ub) / 2)} r={3.5} />
                  <text x={px(vb) + 30} y={removedY + 4} fontWeight={700} {...HALO}>{shown ? `∫v du = ${num(sizes.other, 3)}` : '− removed'}</text>
                </g>
              )}
              {roomy && pileLabel('wanted', '∫u dv', px(va + (vb - va) * (falls ? 0.35 : 0.72)), py(falls ? Math.max(26 / unit, Math.min(ua * 0.32, ub / 2), ua * 0.32 - ub) : ub * 0.32), HEIGHT)}
              {va * unit > font * 6.2 && ua * unit > font * 2 && (
                <text x={px(va / 2)} y={py(ua / 2) + 4} textAnchor="middle" fill={CURVE} fontWeight={700} opacity={dim('first')} {...HALO}>
                  − first box
                </text>
              )}
              {(ub - u(middle)) * unit > 30 && (v(middle) - vb * 0.2) * unit > font * 6.4 && text.side && (
                <text x={px(v(middle)) - 12} y={py(u(middle)) - 8} textAnchor="end" fill={CURVE} fontWeight={600} {...HALO}>{text.side}</text>
              )}
            </g>

            {ex.graph && handle('a', 'graph', [px(a), base])}
            {ex.graph && handle('b', 'graph', [px(b), base])}
            {handle('a', 'box', corner(a))}
            {handle('b', 'box', corner(b))}
          </svg>
        </div>

        {/* The identity, term by term */}
        <div className="viz-legend" style={{ gap: '0.4rem 0.5rem' }}>
          {terms.map(({ part, name, swatch }, i) => (
            <span key={part} className="legend-item">
              {i > 0 && <strong aria-label={i < 3 ? 'minus' : exact || !shown ? 'equals' : 'is about'}>{i < 3 ? '−' : exact || !shown ? '=' : '≈'}</strong>}
              <button type="button" className={`btn btn-sm ${lit === part ? 'is-selected' : ''}`} {...light(part)} onFocus={() => setLit(part)} onBlur={() => setLit(null)} onClick={() => setLit(part)}>
                <span className="legend-swatch" style={{ height: 12, background: swatch }} />
                {name} <span className="mono-val">{value(part)}</span>
              </button>
            </span>
          ))}
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
          {([['Start a', 'a', a], ['Grow the box to b', 'b', b]] as const).map(([name, end, x]) => (
            <label key={end} className="control-field">
              <span className="control-label-row"><span>{name}</span><span className="mono-val">x = {xText(x)}</span></span>
              <input className="range-slider" type="range" min={ex.min} max={Number(ex.max.toFixed(2))} step={0.01} value={x} aria-label={name} aria-valuetext={`x = ${xText(x)}`} onChange={(e) => move(end, Number(e.target.value))} />
            </label>
          ))}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <h2 className="panel-heading">One box, two piles</h2>
        <div className="insight-callout" aria-live={playing ? 'off' : 'polite'}>{explain(ex, a, b, shown)}</div>
        <div className="math-readout-box">
          <div>
            <MathTex tex="d(uv)={}" /><span style={{ color: HEIGHT }}><MathTex tex="u\,dv" /></span><MathTex tex="{}+{}" /><span style={{ color: WIDTH }}><MathTex tex="v\,du" /></span>
          </div>
          <MathTex tex="\int_a^b u\,dv=\Big[uv\Big]_a^b-\int_a^b v\,du" />
          {text.parts.map((tex) => <MathTex key={tex} tex={tex} />)}
          {shown && <MathTex tex={`\\int_a^b v\\,du=${text.other}`} />}
          <MathTex tex={`\\int_{${xTex(a)}}^{${xTex(b)}} ${text.question}${shown ? '' : '=\\;?'}`} />
          {shown && <MathTex tex={`=${text.exchanged}`} />}
        </div>
        <h3 className="panel-heading">Predict, then grow</h3>
        <div className="prompt-list">
          {Object.values(EXAMPLES).map((item) => (
            <button key={item.id} type="button" className={`prompt-card ${item === ex ? 'is-active' : ''}`} aria-pressed={item === ex} onClick={() => open(item.id)}>
              <span className="prompt-title">{TEXT[item.id].title}</span>
              <span className="prompt-desc">{TEXT[item.id].description}</span>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}

export default IntegrationByPartsViz;
