import { useEffect, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import { formatAngle, snapAngle } from '../unit-circle-trig/math';
import { AT_RIM, MAX_ANGLE, angleAt, areaTo, barLength, carriedStep, heightAt, slabEdges, type Kind } from './math';

const QUARTER = Math.PI / 2;
const THETA = 'var(--math-parameter)';
const CURVE = 'var(--math-curve)';
const STEP = 'var(--math-secant)';
const GUESS = 'var(--math-axis)';
const HEIGHT: Record<Kind, string> = { rim: 'var(--math-area)', wall: 'var(--math-tangent)' };
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 4, strokeLinejoin: 'round' } as const;
/** Half the thickness of the thin slab. The wall's slabs cut shorter arcs, so its slab is thicker. */
const THIN: Record<Kind, number> = { rim: 0.03, wall: 0.04 };
/** Bars longer than this always leave the picture. */
const LONG = 12;

const short = (value: number, digits = 2) => String(Number(value.toFixed(digits)));
const shade = (k: number) => (k % 2 ? 0.62 : 0.34);

interface View {
  kind: Kind;
  x: number;
  /** Radius of the circle, or distance to the wall. */
  a: number;
  /** One thin slab, enlarged, in place of the equal slabs. */
  thin: boolean;
  /** How far the enlarged step has moved from the circle (0) to the graph (1). */
  carry: number;
  /** Where the enlarged step is going, while it moves by itself. */
  goal: number | null;
  /** A prediction: the answer waits, then shows beside the usual guess. */
  guess: 'open' | 'checked' | null;
}

const START: View = { kind: 'rim', x: 0.25, a: 1, thin: false, carry: 0, goal: null, guess: null };

const PROMPTS: Array<{ title: string; description: string; view: Partial<View> }> = [
  {
    title: '1. Four equal slabs',
    description: 'The height is cut into four equal slabs. Do they cut the quarter rim into four equal arcs? Decide, then show the cuts.',
    view: { x: 1, guess: 'open' },
  },
  {
    title: '2. A longer bar',
    description: 'Lay the enlarged step level. At x = 0.5 the bar is 1.15 long. At what angle is it √2 ≈ 1.41 long? Think of the spoke’s triangle, then drag P there.',
    view: { x: 0.5, thin: true },
  },
  {
    title: '3. The rest of the wall',
    description: 'The first unit of wall covers an angle of π/4. How much angle does all the wall above it cover? Guess, then drag P up the rim.',
    view: { kind: 'wall', x: 1 },
  },
  {
    title: '4. A circle of radius 2',
    description: 'On radius 1, the height 0.5 gives π/6. Which height gives π/6 on radius 2? Guess, then change the radius and drag x.',
    view: { x: 0.5 },
  },
  {
    title: '5. A wall twice as far away',
    description: 'The wall is at distance 2, and x = 2, so θ is π/4 again. Is the area under 1/(4 + t²) also π/4? Decide, then show the area.',
    view: { kind: 'wall', a: 2, x: 2, guess: 'open' },
  },
];

/** The wall goes on above the picture, which ends at this height. */
const WALL_TOP = 2.6;
/** The enlarged step needs a bar that is inside the picture. */
const hidden = ({ kind, x, thin }: View) => thin && kind === 'wall' && x > WALL_TOP - 0.15;

function explain(view: View): string {
  const { kind, x, a, thin, carry, guess } = view;
  const theta = angleAt(kind, x, a);
  if (guess === 'open') {
    return kind === 'rim'
      ? 'The dashed marks divide the quarter rim into four equal arcs. Will level cuts from the four slabs meet the rim there?'
      : 'The rim shows the angle that the wall covers, seen from the center. The bars are hidden.';
  }
  if (guess === 'checked') {
    return kind === 'rim'
      ? 'The arcs are not equal. The lower half of the height covers only 0.25 + 0.27 = 0.52, which is π/6, a third of the quarter turn. Near the top the rim is almost level, so one slab cuts a long arc.'
      : 'The area is only half of the angle: π/8. The dashed curve is 2/(4 + t²), and its area is π/4. The bars of 1/(4 + t²) are half as long, so a factor ½ stays in front of the arctangent.';
  }
  if (x === 0) return 'The slabs start at height 0. Drag P up. Below 0 the picture is a mirror image, and both the angle and the area count as negative.';
  const [r, square] = [short(a), short(a * a)];
  if (thin && kind === 'rim') {
    const [base, long] = [formatNum(a * Math.cos(theta)), formatNum(1 / Math.cos(theta))];
    if (theta === QUARTER) return 'At the top the rim is level, so no length of it rises 1. The bar has no end.';
    if (carry === 1) return `The step fits the bar. It is the rim cut off per unit of height, 1/√(${square} − x²) = ${formatNum(barLength(kind, x, a))}. Times the thickness dt, it is both the area of the thin bar and the length of the thin arc on the unit rim.`;
    if (a > 1 && carry >= AT_RIM) return `The unit rim is ${r} times closer, so the step shrinks to ${long} ÷ ${r} = ${formatNum(barLength(kind, x, a))}. The ${r} cancels, and 1/√(${square} − x²) is left. Lay it level.`;
    return `The thin slab cuts a tiny arc${a > 1 ? ' from the large circle' : ', inside the ring at P'}. The long step is that arc, enlarged until it rises 1. Its triangle has the shape of the spoke’s triangle after a quarter turn, so its length is ${r} ÷ ${base} = ${long}. ${a > 1 ? 'Shrink it to the unit rim, where angles are measured.' : 'Lay it level.'}`;
  }
  if (thin) {
    const sight = Math.hypot(a, x);
    const [far, tilted, seen] = [sight, a / sight, a / sight / sight].map((v) => formatNum(v));
    if (hidden(view)) return 'This slab is above the picture, so its step cannot be shown. Drag P down.';
    if (carry === 1) return a > 1
      ? `The step is the angle per unit of wall, ${r}/(${square} + x²) = ${seen}, so it fits the dashed curve. The bar 1/(${square} + x²) is ${r} times shorter. On the circle the ${r} cancels. On the wall one ${r} stays on top, so the area needs the factor 1/${r}.`
      : `The step fits the bar: 1/(1 + x²) = ${seen}. It is the angle covered per unit of wall at this height.`;
    if (carry >= AT_RIM) return `The step was ${far} away and the rim is 1 away, so it shrinks by ${far} again: ${tilted} ÷ ${far} = ${seen}. The line of sight has divided twice, which gives ${r}/(${square} + x²). Lay the step level.`;
    return `One unit of wall is enlarged from the thin slab. It is tilted to your line of sight, which is √(${square} + x²) = ${far} long. The small triangles have the shape of the large one, so across your view the unit measures only ${r} ÷ ${far} = ${tilted}. Now shrink it to the rim.`;
  }
  if (kind === 'rim') {
    if (theta === QUARTER) return 'At the top the bar has no end, so the area is a limit. The quarter rim does have an end, so the areas close on π/2.';
    if (a > 1) return `Four equal slabs of the radius still cut the arcs 0.25, 0.27, 0.32 and 0.72 on the unit rim. Only the ratio x/${short(a)} matters, and no factor is left in front.`;
    if (x <= 0.5) return 'Each slab cuts one arc from the rim and one strip from the graph. Drag P up to add slabs. How does each new arc compare with its strip, and with the arc below it?';
    return 'Each slab makes one arc on the rim and one strip on the graph, with the same shade and the same size. Together the arcs are θ, so the area is θ.';
  }
  if (a > 1) return `Equal steps on the wall cover the same angles as before, but each strip is ${short(a)} times smaller than its arc. The dashed curve shows the area that would equal θ.`;
  if (x > 3) return 'However far up you stop, the wall above the first unit has covered less than π/4. The whole endless wall covers exactly π/4 more, so the area under the whole curve is π/2.';
  return 'Now the equal steps go up a wall. Seen from the center, a higher step is farther away and more tilted, so it covers a smaller arc. Its strip has the same size.';
}

export function InverseTrigIntegralsViz() {
  const [view, setView] = useState(START);
  const [prompt, setPrompt] = useState('');
  const [width, setWidth] = useState(700);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<'angle' | 'height' | null>(null);

  const { kind, x, a, thin, carry, goal, guess } = view;
  const change = (next: Partial<View>) => setView((prev) => ({ ...prev, goal: null, guess: null, ...next }));

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (goal === null) return;
    let last: number | null = null;
    let frame = requestAnimationFrame(function tick(now) {
      const dt = last === null ? 0 : Math.min(0.05, (now - last) / 1000);
      last = now;
      setView((prev) => {
        if (prev.goal === null) return prev;
        const next = Math.min(prev.goal, prev.carry + dt * 0.5);
        return { ...prev, carry: next, goal: next < prev.goal ? prev.goal : null };
      });
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [goal]);

  const rimKind = kind === 'rim';
  const open = guess === 'open';
  // Until something moves, the panel does not name the result.
  const untouched = view === START;
  const narrow = width < 480;
  const theta = angleAt(kind, x, a);
  const atTop = rimKind && theta === QUARTER;
  const heightColor = HEIGHT[kind];
  const area = areaTo(kind, x, a);

  // Circle and graph share one unit in both directions, so an arc, a step and a bar can be compared by eye.
  const margin = narrow ? 20 : 30;
  const gap = narrow ? 40 : 64;
  const unit = Math.min((width - margin - gap - 8) / (rimKind ? 1.85 + 0.7 * a : a + Math.max(0.75, 1.1 / a)), rimKind ? 240 : 175);
  const base = rimKind ? Math.max((0.8 + 0.7 * a) * unit, a * unit + 48) : WALL_TOP * unit;
  const svgHeight = base + 26;
  const sx = (v: number) => margin + v * unit;
  const sy = (v: number) => base - v * unit;
  const graphX = a + gap / unit;
  const gx = (v: number) => sx(graphX + v);
  const at = (angle: number, distance: number) => `${sx(distance * Math.cos(angle)).toFixed(2)} ${sy(distance * Math.sin(angle)).toFixed(2)}`;
  const arc = (from: number, to: number, distance = 1) => `M${at(from, distance)}A${distance * unit} ${distance * unit} 0 0 0 ${at(to, distance)}`;
  /** Distance from the center to the circle or the wall, at an angle. */
  const reach = (angle: number) => (rimKind ? a : a / Math.cos(angle));

  /** The graph from one angle to another. Even steps of angle stay close together where the bars grow long. */
  const graph = (from: number, to: number, factor = 1) =>
    Array.from({ length: 41 }, (_, i) => {
      const t = heightAt(kind, from + ((to - from) * i) / 40, a);
      return `${gx(Math.min(LONG, factor * barLength(kind, t, a))).toFixed(2)} ${sy(t).toFixed(2)}`;
    }).join('L');
  const strip = (from: number, to: number) => `M${gx(0)} ${sy(heightAt(kind, from, a))}L${graph(from, to)}L${gx(0)} ${sy(heightAt(kind, to, a))}Z`;

  const angles = slabEdges(kind, x, a).map((t) => angleAt(kind, t, a));
  const pieces = thin ? [{ from: 0, to: theta }] : angles.slice(1).map((to, k) => ({ from: angles[k], to }));
  const marks = open && rimKind ? slabEdges(kind, a, a) : angles.map((v) => heightAt(kind, v, a));
  const top = sy(0) / unit;
  const shown = Math.min(x, top);

  const off = hidden(view);
  // A unit circle needs no shrinking, so its step is laid level at once.
  const toRim = (!rimKind || a > 1) && carry < AT_RIM;
  const step = carriedStep(kind, x, a, carry, graphX, 16 / unit);
  const half = { x: (Math.min(LONG, step.length) / 2) * Math.cos(step.direction), y: (Math.min(LONG, step.length) / 2) * Math.sin(step.direction) };
  const [thinFrom, thinTo] = [angleAt(kind, x - THIN[kind], a), angleAt(kind, x + THIN[kind], a)];
  // The enlarged step's own triangle, before it leaves the circle.
  const corner = rimKind ? { x: step.x - half.x, y: step.y + half.y } : { x: a, y: x + 0.5 };

  const carryOn = () => {
    if (!thin) return change({ thin: true, carry: 0 });
    if (carry === 1) return change({ thin: false, carry: 0 });
    const next = toRim ? AT_RIM : 1;
    change(window.matchMedia('(prefers-reduced-motion: reduce)').matches ? { carry: next } : { goal: next });
  };

  const moveTo = (angle: number) => change({ x: heightAt(kind, clamp(snapAngle(angle, 0.025), 0, MAX_ANGLE[kind]), a) });

  const handlePointer = (event: React.PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const mx = ((event.clientX - rect.left) / rect.width) * width;
    const my = ((event.clientY - rect.top) / rect.height) * svgHeight;
    if (event.type === 'pointerdown') {
      if (open) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = mx > sx(a) + (rimKind ? 20 : -20) ? 'height' : 'angle';
    }
    if (drag.current === 'height') moveTo(angleAt(kind, (base - my) / unit, a));
    else if (drag.current === 'angle' && Math.hypot(mx - sx(0), my - base) > 8) moveTo(Math.atan2(Math.max(0, base - my), mx - sx(0)));
  };
  const endDrag = () => {
    drag.current = null;
  };

  // Arc sizes stand outside the circle when nothing else is there.
  const ring = rimKind && a === 1 ? 1 + (narrow ? 17 : 24) / unit : 0.85;
  const square = short(a * a);
  const formula = rimKind ? `1/√(${square} − t²)` : `1/(${square} + t²)`;
  const ratio = a === 1 ? short(x, 3) : String.raw`\tfrac{${short(x, 3)}}{${short(a)}}`;
  const integral = String.raw`\int_0^{${short(x, 3)}}\!\frac{dt}{${rimKind ? String.raw`\sqrt{${square}-t^2}` : `${square}+t^2`}}`;
  const inverse = rimKind ? String.raw`\arcsin ${ratio}` : `${a === 1 ? '' : String.raw`\tfrac{1}{${short(a)}}`}\\arctan ${ratio}`;
  const p = { x: sx(Math.cos(theta)), y: sy(Math.sin(theta)) };
  const outer = { x: sx(reach(theta) * Math.cos(theta)), y: sy(x) };
  // The angle's name goes past the unit rim when there is room, and above the spoke when the angle is small.
  const nameAt = a >= 1.5 ? 1.33 : 0.42;
  /** A place beside the spoke, on its upper side, with room for level text. */
  const above = (distance: number) => {
    const clear = (15 + 20 * Math.sin(theta)) / unit;
    return { x: Math.max((34 - margin) / unit, distance * Math.cos(theta) - clear * Math.sin(theta)), y: distance * Math.sin(theta) + clear * Math.cos(theta) };
  };
  const thetaAt = (thin && rimKind) || (a < 1.5 && theta < 0.45)
    ? above(0.36)
    : { x: nameAt * Math.cos(theta / 2), y: Math.max(14 / unit, nameAt * Math.sin(theta / 2)) };
  const sight = Math.hypot(a, x);
  const sightAt = above(sight > 1.7 ? (1 + sight) / 2 : 0.6);
  const areaY = Math.max(32, sy(x) - 15);
  const showsArea = !open && !thin && !untouched && x > 0;
  // While one slab is enlarged, P is an open ring around the thin arc and its name stands inside the rim.
  const nameTurn = (3 * Math.PI) / 4 + theta / 2;
  const ringed = thin && !off;
  const pName = ringed ? { x: p.x + 23 * Math.cos(nameTurn), y: p.y - 23 * Math.sin(nameTurn) } : p;

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose where the height is measured">
            {(['rim', 'wall'] as const).map((k) => (
              <button
                key={k}
                type="button"
                className={`btn btn-sm ${kind === k ? 'is-selected' : ''}`}
                aria-pressed={kind === k}
                onClick={() => {
                  setView(k === 'rim' ? START : { ...START, kind: k, x: 1 });
                  setPrompt('');
                }}
              >
                {k === 'rim' ? 'Height on a circle' : 'Height on a wall'}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-sm btn-primary" disabled={thin && carry < 1 && (off || atTop)} onClick={open ? () => change({ guess: 'checked' }) : carryOn}>
            {open ? (rimKind ? 'Show the cuts' : 'Show the area') : !thin ? 'Enlarge one thin slab' : carry === 1 ? 'Back to equal slabs' : toRim ? 'Shrink the step to the rim' : 'Lay the step level'}
          </button>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            style={{ aspectRatio: `${width} / ${svgHeight}`, fontFamily: 'var(--font-sans)', fontSize: narrow ? 11 : 13, fontWeight: 600, cursor: open ? 'default' : 'grab' }}
            viewBox={`0 0 ${width} ${svgHeight}`}
            role="img"
            aria-label={`${rimKind ? `Quarter circle of radius ${short(a)}` : `Unit quarter circle and a wall at distance ${short(a)}`}, beside the graph of ${formula} turned on its side, on the same heights. ${open ? 'The answer is hidden.' : `At height ${short(x)} the angle is ${formatAngle(theta)} and the area is ${formatNum(area)}.`}`}
            onPointerDown={handlePointer}
            onPointerMove={handlePointer}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <rect width={width} height={svgHeight} fill="transparent" />
            <g pointerEvents="none" fill="none">
              {/* Shared heights and the graph's own unit. */}
              <g stroke="var(--math-grid-major)">
                {[1, 2].filter((v) => v < top).map((v) => <path key={v} d={`M${sx(0)} ${sy(v)}H${width}`} />)}
                <path d={`M${gx(1)} 0V${base}`} />
              </g>
              <path d={`M${sx(0)} ${base}H${width}M${sx(0)} ${base}V0M${gx(0)} ${base}V0`} stroke="var(--math-axis)" strokeWidth={1.3} />
              <g fill="var(--math-axis-label)" style={HALO} textAnchor="middle">
                {[1, 2].filter((v) => v < top).map((v) => <text key={v} x={sx(0) - 15} y={sy(v) + 4}>{v}</text>)}
                {a > 1.2 && <text x={sx(1)} y={base + 17}>1</text>}
                <text x={sx(a)} y={base + 17}>{short(a)}</text>
                <text x={gx(1)} y={base + 17}>1</text>
              </g>

              {/* Level cuts, from the height to the circle or wall and on to the graph. */}
              {!thin && (
                <g stroke={STEP} strokeWidth={1.2}>
                  {marks.filter((t) => t > 0 && t < top).map((t) => {
                    const angle = angleAt(kind, t, a);
                    const seen = angle > 0 && (a > 1 || !rimKind) && !open;
                    return (
                      <g key={t}>
                        {open && rimKind ? <path d={`M${sx(0) - 5} ${sy(t)}h10`} strokeWidth={3} /> : <path d={`M${rimKind ? sx(0) : sx(a)} ${sy(t)}H${open ? sx(a) : gx(Math.min(LONG, barLength(kind, t, a)))}`} />}
                        {seen && <path d={`M${at(angle, 0)}L${at(angle, reach(angle))}`} stroke="var(--text-muted)" strokeWidth={1} opacity={0.7} />}
                      </g>
                    );
                  })}
                </g>
              )}

              {/* The circle or the wall that carries the height, and the unit rim that measures the angle. */}
              {rimKind ? <path d={arc(0, QUARTER, a)} stroke={CURVE} strokeWidth={2.4} /> : <path d={`M${sx(a)} ${base}V0`} stroke={CURVE} strokeWidth={2.4} />}
              {(a > 1 || !rimKind) && <path d={arc(0, QUARTER)} stroke={CURVE} strokeWidth={1.4} />}

              {!(open && rimKind) && pieces.map(({ from, to }, k) => (
                <path key={k} d={arc(from, to)} stroke={THETA} strokeWidth={10} opacity={thin ? 0.3 : shade(k)} />
              ))}
              {!open && (
                <>
                  {pieces.map(({ from, to }, k) => <path key={k} d={strip(from, to)} fill={THETA} opacity={thin ? 0.2 : shade(k)} />)}
                  {!rimKind && a > 1 && <path d={`M${graph(0, 1.45, a)}`} stroke={GUESS} strokeWidth={1.6} strokeDasharray="5 4" />}
                  <path d={`M${graph(0, rimKind ? QUARTER : 1.45)}`} stroke={CURVE} strokeWidth={2.6} />
                </>
              )}
              {guess && rimKind && [1, 2, 3].map((k) => (
                <path key={k} d={`M${at((k * Math.PI) / 8, 0.84)}L${at((k * Math.PI) / 8, 1.05)}`} stroke={GUESS} strokeWidth={2} strokeDasharray="4 3" />
              ))}

              {!(open && rimKind) && (
                <g>
                  {thin && !off && (
                    <>
                      <path d={`M${at(0, 0)}H${outer.x}V${outer.y}Z`} fill={CURVE} opacity={0.14} />
                      <path d={`M${at(0, 0)}H${outer.x}`} stroke="var(--text-primary)" strokeWidth={4} />
                    </>
                  )}
                  {/* One height, on the circle or wall and on the graph. */}
                  <path d={`M${outer.x} ${base}V${sy(shown)}M${gx(0)} ${base}V${sy(shown)}`} stroke={heightColor} strokeWidth={4} />
                  <path d={`M${at(0, 0)}L${at(theta, Math.min(reach(theta), 9))}`} stroke="var(--text-primary)" strokeWidth={2} />
                </g>
              )}

              {thin && !off && (
                <g>
                  <rect x={rimKind ? sx(0) : sx(a)} y={sy(x + THIN[kind])} width={rimKind ? gx(0) - sx(0) : gx(0) - sx(a)} height={2 * THIN[kind] * unit} fill={STEP} opacity={0.4} />
                  {/* The bar is empty until the step lands on it. */}
                  <path d={strip(thinFrom, thinTo)} fill={carry === 1 ? THETA : 'none'} fillOpacity={0.5} stroke={THETA} strokeWidth={1.5} />
                  <path d={arc(thinFrom, thinTo)} stroke={THETA} strokeWidth={10} />
                  {carry < 0.02 && (
                    <>
                      <path
                        d={rimKind
                          ? `M${sx(corner.x)} ${sy(corner.y)}L${sx(step.x - half.x)} ${sy(step.y - half.y)}L${sx(step.x + half.x)} ${sy(step.y + half.y)}Z`
                          : `M${sx(a)} ${sy(x)}V${sy(x + 0.5)}L${sx(step.x + half.x)} ${sy(step.y + half.y)}L${sx(step.x - half.x)} ${sy(step.y - half.y)}L${sx(a)} ${sy(x - 0.5)}Z`}
                        fill={CURVE}
                        opacity={0.14}
                      />
                      <path d={`M${sx(corner.x)} ${sy(corner.y)}v${unit}`} stroke={STEP} strokeWidth={4} />
                      {rimKind && !atTop && <path d={`M${at(thinFrom, a)}L${sx(step.x - half.x)} ${sy(step.y - half.y)}M${at(thinTo, a)}L${sx(step.x + half.x)} ${sy(step.y + half.y)}`} stroke="var(--text-muted)" strokeDasharray="3 3" />}
                    </>
                  )}
                  {!rimKind && carry <= AT_RIM && <path d={`M${at(0, 0)}L${sx(step.x + half.x)} ${sy(step.y + half.y)}M${at(0, 0)}L${sx(step.x - half.x)} ${sy(step.y - half.y)}`} stroke="var(--text-muted)" strokeDasharray="3 3" />}
                  {carry < 1 && <path d={`M${sx(step.x - half.x)} ${sy(step.y - half.y)}L${sx(step.x + half.x)} ${sy(step.y + half.y)}`} stroke="var(--math-canvas-bg)" strokeWidth={8} />}
                  <path d={`M${sx(step.x - half.x)} ${sy(step.y - half.y)}L${sx(step.x + half.x)} ${sy(step.y + half.y)}`} stroke={THETA} strokeWidth={5} />
                </g>
              )}

              {/* The end of the quarter turn is never reached. */}
              {!rimKind && theta > 1.2 && <circle cx={sx(0)} cy={sy(1)} r={5} fill="var(--math-canvas-bg)" stroke={THETA} strokeWidth={2} />}
              {!(open && rimKind) && (
                <g>
                  {(a > 1 || !rimKind) && x < top && <circle cx={outer.x} cy={outer.y} r={6} fill={heightColor} stroke="var(--math-handle-ring)" strokeWidth={2} />}
                  {x >= top && <path d={`M${sx(a) - 7} 12l7 -10l7 10z`} fill={heightColor} />}
                  {x < top && <circle cx={gx(0)} cy={sy(x)} r={6} fill={atTop ? 'var(--math-canvas-bg)' : heightColor} stroke={atTop ? heightColor : 'var(--math-handle-ring)'} strokeWidth={2} />}
                  {ringed && <circle cx={p.x} cy={p.y} r={13} stroke="var(--math-canvas-bg)" strokeWidth={5} />}
                  <circle cx={p.x} cy={p.y} r={ringed ? 13 : 9} fill={ringed ? 'none' : atTop ? 'var(--math-canvas-bg)' : 'var(--math-handle-p)'} stroke={atTop ? CURVE : ringed ? 'var(--math-handle-p)' : 'var(--math-handle-ring)'} strokeWidth={2} />
                  <text x={pName.x} y={pName.y + 4} textAnchor="middle" fontSize={11} fill={atTop ? CURVE : ringed ? 'var(--math-handle-p)' : 'var(--math-handle-label)'} style={ringed ? HALO : undefined}>P</text>
                </g>
              )}

              <g style={HALO} textAnchor="middle" dominantBaseline="central">
                {!thin && !(open && rimKind) && pieces.map(({ from, to }, k) => {
                  const mid = (from + to) / 2;
                  const [low, high] = [heightAt(kind, from, a), heightAt(kind, to, a)];
                  const bar = barLength(kind, (low + high) / 2, a) * unit;
                  return (
                    <g key={k} fill={THETA}>
                      {(to - from) * unit > 21 && <text x={sx(ring * Math.cos(mid))} y={sy(ring * Math.sin(mid))}>{formatNum(to - from)}</text>}
                      {!open && (high - low) * unit > 17 && high < top && !(showsArea && Math.abs(sy((low + high) / 2) - areaY) < 16) && (
                        <text x={gx(0) + (bar < 48 ? bar + 20 : 24)} y={sy((low + high) / 2)} {...(bar < 48 ? {} : { stroke: 'none', fill: 'var(--text-primary)' })}>
                          {formatNum(areaTo(kind, high, a) - areaTo(kind, low, a))}
                        </text>
                      )}
                    </g>
                  );
                })}
                {!(open && rimKind) && !untouched && x > 0 && <text x={sx(thetaAt.x)} y={sy(thetaAt.y)} fill={THETA}>{atTop ? 'θ → π/2' : `θ = ${formatAngle(theta)}`}</text>}
                <text x={gx(0)} y={base + 13} fill={heightColor}>x = {short(x)}</text>
                {!open && (
                  <>
                    <text x={width - 8} y={14} textAnchor="end" fill={CURVE}>{formula}</text>
                    {showsArea && (
                      <text x={gx(0) + 10} y={areaY} textAnchor="start" fill={THETA}>
                        {atTop ? 'area → π/2' : rimKind || a === 1 ? `area = ${formatAngle(area)}` : `area = θ/${short(a)}`}
                      </text>
                    )}
                  </>
                )}
                {!rimKind && theta > 1.2 && <text x={sx(0) + 11} y={sy(1) - 13} textAnchor="start" fill={THETA}>π/2</text>}
                {thin && !off && !atTop && (
                  <>
                    {carry < 0.02 && <text x={sx(corner.x) + (rimKind && Math.tan(theta) * unit > 34 ? -10 : 10)} y={sy(step.y + 0.25)} fill={STEP}>1</text>}
                    {step.length < 2.5 && (carry < 0.02 || carry === AT_RIM || carry === 1) && (
                      <text
                        x={carry === 1 ? gx(step.length / 2) : Math.max(18, sx(step.x + half.x) - 20 * Math.sin(theta))}
                        y={carry === 1 ? sy(x) - 18 : sy(step.y + half.y) - 13 * Math.cos(theta)}
                        fill={THETA}
                      >
                        {formatNum(step.length)}
                      </text>
                    )}
                    {rimKind && a * Math.cos(theta) * unit > 45 && x * unit > 26 && <text x={outer.x - 20} y={base - 12} fill="var(--text-primary)">{formatNum(a * Math.cos(theta))}</text>}
                    {!rimKind && carry < 1 && <text x={sx(sightAt.x)} y={sy(sightAt.y)} fill="var(--text-primary)">{formatNum(sight)}</text>}
                  </>
                )}
              </g>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span>{open ? 'Decide first, then use the button above.' : rimKind ? 'Drag P on the rim, or drag the height on the graph.' : 'Drag P on the rim, or drag the height on the wall or the graph.'}</span>
          {!open && (
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: THETA, height: 8 }} />
              angle on the unit rim, area on the graph
            </span>
          )}
          {!open && !rimKind && a > 1 && (
            <span className="legend-item">
              <span className="legend-swatch" style={{ borderTop: `2px dashed ${GUESS}`, height: 0, borderRadius: 0 }} />
              {short(a)}/({square} + t²), with area θ
            </span>
          )}
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Height x</span>
              <span className="mono-val">{short(x)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={rimKind ? 100 : 98}
              disabled={open}
              value={Math.round(rimKind ? (100 * x) / a : (100 * theta) / QUARTER)}
              aria-valuetext={open ? `height ${short(x)}` : `height ${short(x)}, angle ${formatAngle(theta)}`}
              onChange={(e) => {
                const part = Number(e.target.value) / 100;
                // The nearest slider stop to a special angle takes that angle exactly.
                change({ x: heightAt(kind, snapAngle(rimKind ? Math.asin(part) : part * QUARTER, 0.009), a) });
              }}
            />
          </label>
          <label className="control-field">
            <div className="control-label-row">
              <span>{rimKind ? 'Radius a' : 'Distance to the wall a'}</span>
              <span className="mono-val">{short(a)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={1}
              max={2}
              step={0.1}
              disabled={open}
              value={a}
              onChange={(e) => {
                const next = Number(e.target.value);
                change({ a: next, x: Math.min(x, heightAt(kind, MAX_ANGLE[kind], next)) });
              }}
            />
          </label>
          {thin && (
            <label className="control-field">
              <div className="control-label-row">
                <span>Step to graph</span>
                <span className="mono-val">{formatNum(carry * 100, 0)}%</span>
              </div>
              <input
                className="range-slider"
                type="range"
                min={0}
                max={100}
                step={5}
                disabled={off || atTop}
                value={Math.round(carry * 100)}
                onChange={(e) => change({ carry: Number(e.target.value) / 100 })}
              />
            </label>
          )}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">One Slab, an Arc and a Strip</h2>
        </div>

        {!open && !untouched && (
          <div className="math-readout-box">
            <MathTex tex={`${integral} ${atTop ? String.raw`\to \frac{\pi}{2}` : `= ${inverse} \\approx ${formatNum(area, 3)}`}`} />
          </div>
        )}

        <div className="insight-callout">{explain(view)}</div>

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>
            Predict, then check
          </h3>
          <div className="prompt-list">
            {PROMPTS.map((item) => (
              <button
                key={item.title}
                type="button"
                className={`prompt-card ${prompt === item.title ? 'is-active' : ''}`}
                onClick={() => {
                  setView({ ...START, ...item.view });
                  setPrompt(item.title);
                }}
              >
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

export default InverseTrigIntegralsViz;
