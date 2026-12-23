import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import { EXAMPLES, sheetArea, slabArea, slabY, stripX, volumeOverPi, wall, type Example, type ExampleId, type WallPoint } from './math';

const TRIP = 'var(--math-secant)';
const AREA = 'var(--math-area)';
const CURVE = 'var(--math-curve)';
const RATE = 'var(--math-tangent)';
const PICKED = 'var(--math-parameter)';
const WRONG = 'var(--math-axis)';
const MISTAKE = 'var(--math-axis-label)';
const LABEL = 'var(--math-axis-label)';
const CANVAS = 'var(--math-canvas-bg)';
const HALO = { paintOrder: 'stroke', stroke: CANVAS, strokeWidth: 4, strokeLinejoin: 'round' } as const;
const RING = { stroke: 'var(--math-handle-ring)', strokeWidth: 2 };
const PLAIN_TYPE = { fontVariantLigatures: 'none' } as const;

const TOP = 34;
/** How round a level circle looks: its depth on the screen divided by its width. */
const TILT = 0.2;

interface View {
  id: ExampleId;
  cut: 'shells' | 'slabs';
  /** Picked strip and picked slab. */
  k: number;
  j: number;
  /** 0 to 1: the strip travels round the axis. 1 to 2: the wall unrolls. */
  trip: number;
  axis: number;
  /** Strips that have made their trip. Each leaves its bar on the graph. */
  seen: boolean[];
  guess: number | null;
  /** Level cuts: whether the student has looked at one, and then moved it. */
  level: 'unseen' | 'seen' | 'moved';
  /** The student's choice for the graph that encloses more. */
  answer: Answer | null;
}

const ANSWERS = ['triangle', 'hill', 'same'] as const;
type Answer = (typeof ANSWERS)[number];

const none = Array<boolean>(10).fill(false);
const every = Array<boolean>(10).fill(true);
const START: View = { id: 'dome', cut: 'shells', k: 2, j: 3, trip: 0, axis: 0, seen: none, guess: null, level: 'unseen', answer: null };
const FIRST: Record<ExampleId, Partial<View>> = {
  dome: {},
  arch: { id: 'arch' },
  moved: { id: 'moved', k: 5, trip: 1, seen: every },
};

interface Prompt {
  title: string;
  description: string;
  view: Partial<View>;
}

const PROMPTS: Prompt[] = [
  {
    title: '1. Which strip adds the most volume?',
    description: 'Put the ? marker under the strip you expect. Then turn a strip and drag it through the region. Each strip leaves a bar.',
    view: {},
  },
  {
    title: '2. Tall and close, or short and far?',
    description: 'The strip next to the axis is ten times as tall as the strip at the rim. Which of the two makes the larger sheet? Unroll this one, then drag to the rim.',
    view: { k: 0 },
  },
  {
    title: '3. Cut the same solid level',
    description: 'The disks of the last section have a graph too, beside the solid. It is a triangle and the shells make a hill. Which one encloses more? Choose an answer above.',
    view: { cut: 'slabs', seen: every, level: 'seen' },
  },
  {
    title: '4. A region where one method is easier',
    description: 'Here a level cut is a ring. Drag it up and down: what must you know to find its two radii? Then change to upright strips.',
    view: { id: 'arch', cut: 'slabs', seen: every, level: 'seen' },
  },
  {
    title: '5. Move the axis away from the region',
    description: 'Drag the axis from x = 0 to x = −1. The region stays the same. Does every bar grow by the same amount?',
    view: FIRST.moved,
  },
];

const minus = (text: string) => text.replace('-', '−');
const num = (value: number, digits = 2) => minus(formatNum(value, digits));
/** 1.10 → 1.1, but 1.35 stays. */
const short = (value: number, digits = 2) => minus(String(Number(value.toFixed(digits))));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function volumeText(ex: Example, axis: number): string {
  const over = volumeOverPi(ex, axis);
  const exact = axis === -1 ? '56π/3' : axis === 0 ? `${over}π` : '';
  return `${exact && `${exact} `}≈ ${num(over * Math.PI)}`;
}

/** The answer to a comparison stays hidden until the student has acted. */
const revealed = ({ id, level, answer }: View) => (id === 'dome' ? answer !== null : id === 'moved' || level === 'moved');

function explain(view: View, ex: Example): string {
  const { cut, k, j, trip, axis, seen, guess, level, answer } = view;
  const volume = volumeText(ex, axis);
  if (cut === 'slabs') {
    const y = slabY(ex, j);
    const [inner, outer] = ex.edges(y);
    if (ex.id === 'dome') {
      return answer === null
        ? 'A strip across the axis makes a disk. The area of the disk is a bar on the graph beside the solid. The graph for the shells is below, at the same scale. Which graph encloses more?'
        : `${answer === 'same' ? 'Yes, they are equal.' : `The ${answer} does not enclose more. They are equal.`} Each graph encloses ${volume}. Disks fill the solid from the floor up, and shells fill it from the axis out. It is the same solid.`;
    }
    if (ex.id === 'moved') {
      return `A strip across the axis makes a ${axis < 0 ? `ring. Its radii start at the axis: ${num(outer - axis)} outside and ${num(-axis)} inside` : 'disk'}. All the level cuts together give the same volume as the shells, ${volume}.`;
    }
    return revealed(view)
      ? `The radii are ${num(inner)} and ${num(outer)}. To find them, you must solve x(3 − x) = ${short(y, 3)} for x and keep both solutions. Every height needs that work. Now change to upright strips.`
      : 'A strip across the axis makes a ring here. The two dots mark its inner and outer edges. Drag the strip up or down and watch both dots.';
  }
  if (ex.id === 'moved') {
    return axis === 0
      ? 'The axis is at x = 0, so the trip is 2πx. Drag the axis to the left and watch the bars.'
      : `Every trip is 2π · ${short(-axis)} = ${num(-2 * Math.PI * axis)} longer, so a tall strip gains more area than a short one. The radius is the distance to the axis, x + ${short(-axis)}, and not the number x. The dashed graph keeps 2πx and stays at 8π. The volume is ${volume}.`;
  }
  if (ex.id === 'arch' && level !== 'unseen') {
    const x = stripX(ex, k);
    return `An upright strip needs only x and f(x). This one has radius ${short(x)} and height ${num(ex.f(x))}, and there is nothing to solve. The ring needed two solutions for each height.\nBoth methods give ${volume}.`;
  }
  if (seen.every(Boolean)) {
    const best = ex.id === 'dome' ? 5 : 6;
    const place = (n: number) => `x = ${short(stripX(ex, n))}`;
    const verdict =
      guess === null
        ? `The largest bar is at ${place(best)}.`
        : guess === best
          ? `Yes, ${place(best)} has the largest bar.`
          : `You marked ${place(guess)}, but the largest bar is at ${place(best)}.`;
    return `${verdict} ${
      ex.id === 'dome'
        ? 'The tallest strips stand next to the axis and have almost no trip. The strips at the rim have the longest trip and almost no height.'
        : 'The tallest strips are at the middle, near x = 1.5. A strip farther out loses a little height and gains more trip.'
    }\nThe region under the curve is the volume, ${volume}.`;
  }
  if (trip === 0) return 'The region turns about the y-axis. Turn one strip to see what it adds to the solid. A stronger color means a longer trip.';
  if (trip < 1) return 'The strip travels round the axis and leaves a thin wall. Its bar grows with the trip.';
  if (trip < 2) {
    return 'The wall is as long as the trip and as high as the strip. Each square on it is 1 by 1. Unroll it to count them.';
  }
  const x = stripX(ex, k);
  return `The sheet is ${num(2 * Math.PI * x)} long and ${num(ex.f(x))} high. Its area is the height of the bar below. Times the thickness dx, it is the volume of the shell. Drag the strip to draw the other bars.`;
}

/** The parts of the wall that run left or right without turning back, far parts first. */
function runs(points: WallPoint[]): WallPoint[][] {
  const parts: WallPoint[][] = [];
  points.forEach((p, i) => {
    const last = parts[parts.length - 1];
    if (!last || (last.length > 1 && (p.x - points[i - 1].x) * (last[1].x - last[0].x) < 0)) parts.push(last ? [points[i - 1], p] : [p]);
    else last.push(p);
  });
  const depth = (part: WallPoint[]) => part.reduce((sum, p) => sum + p.z, 0) / part.length;
  return parts.sort((a, b) => depth(a) - depth(b));
}

export function CylindricalShellsViz() {
  const [view, setView] = useState<View>(START);
  const [active, setActive] = useState<Prompt | null>(PROMPTS[0]);
  /** Where the animation stops: 1 for a full turn, 2 for a flat sheet. */
  const [playTo, setPlayTo] = useState<number | null>(null);
  const [width, setWidth] = useState(690);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<string | null>(null);

  useLayoutEffect(() => {
    const svg = svgRef.current!;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(svg);
    // A touch on a handle or on the picked slice drags it. A touch anywhere else scrolls the page.
    const hold = (event: TouchEvent) => {
      if ((event.target as Element).closest('[data-hold]')) event.preventDefault();
    };
    svg.addEventListener('touchstart', hold, { passive: false });
    return () => {
      observer.disconnect();
      svg.removeEventListener('touchstart', hold);
    };
  }, []);

  const ex = EXAMPLES[view.id];
  const { cut, k, j, trip, axis, seen, guess, level, answer } = view;
  const shells = cut === 'shells';
  const all = seen.every(Boolean);

  /** Every strip that is passed with a finished wall leaves its bar. */
  const move = (next: { k?: number; trip?: number }) =>
    setView((v) => {
      const to = { ...v, ...next };
      if (to.trip < 1) return to;
      return { ...to, seen: v.seen.map((was, n) => was || n === to.k || (v.trip >= 1 && n >= Math.min(v.k, to.k) && n <= Math.max(v.k, to.k))) };
    });

  useEffect(() => {
    if (playTo === null) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const dt = clamp((now - last) / 1000, 0, 0.05);
      last = now;
      setView((v) => {
        const at = Math.min(playTo, v.trip + dt * 0.6);
        return { ...v, trip: at, seen: at < 1 ? v.seen : v.seen.map((was, n) => was || n === v.k) };
      });
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [playTo]);
  useEffect(() => {
    if (playTo !== null && trip >= playTo) setPlayTo(null);
  }, [trip, playTo]);

  const moveCut = (to: number) => setView((v) => (to === v.j ? v : { ...v, j: to, level: 'moved' }));
  const change = (next: Partial<View>) => setView((v) => ({ ...v, ...next }));
  const open = (next: Partial<View>, prompt: Prompt | null) => {
    setPlayTo(null);
    setActive(prompt);
    setView({ ...START, ...next });
  };
  const travel = (to: number) => {
    setPlayTo(null);
    move({ trip: to });
  };
  const play = () => {
    if (trip === 2) return travel(0);
    const to = trip < 1 ? 1 : 2;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) travel(to);
    else setPlayTo(to);
  };

  // Layout. One unit has the same length in the region, the solid and the sheet. The picture zooms out while a wall unrolls.
  const small = width < 520;
  const font = small ? 11 : 13;
  const graph = small ? 130 : 170;
  const perArea = graph / ex.sheetMax;
  const slabRoom = ex.slabMax * perArea + 34;
  const largest = Math.min(90, 290 / ex.yMax, (width - 20) / (2 * ex.reach));
  const opened = clamp(trip - 1, 0, 1);
  const unit = shells
    ? mix(largest, Math.min(largest, (width - 16) / (2 * Math.PI * ex.reach)), opened)
    : Math.min(largest, (width - 20 - slabRoom) / (2 * ex.reach));
  const middle = (shells ? width : width - slabRoom) / 2;
  const px = (x: number) => middle + (x - ex.center) * unit;
  const floor = TOP + ex.yMax * largest;
  const py = (y: number) => floor - y * unit;
  const graphTop = floor + TILT * ex.reach * largest + (small ? 40 : 46);
  const ground = graphTop + graph;
  const height = ground + 34;
  const pole = px(axis);
  /** Where the grid of the lower graph starts, with room for its numbers. */
  const left = Math.max(26, px(ex.center - ex.reach));

  const dx = ex.xMax / ex.strips;
  const dy = ex.yMax / ex.slabs;
  const strips = Array.from({ length: ex.strips }, (_, n) => n);
  const slabs = Array.from({ length: ex.slabs }, (_, n) => n);
  const x = stripX(ex, k);
  const radius = x - axis;
  const y = slabY(ex, j);
  const [inner, outer] = ex.edges(y);
  /** The shade of a strip, its wall and its bar: the longer the trip, the stronger. */
  const shade = (n: number) => 0.1 + (0.55 * (stripX(ex, n) - axis)) / ex.reach;
  const path = (fn: (v: number) => number, toX: (v: number) => number, toY: (v: number) => number) =>
    Array.from({ length: 81 }, (_, i) => `${i ? 'L' : 'M'}${toX((i * ex.xMax) / 80).toFixed(1)} ${toY(fn((i * ex.xMax) / 80)).toFixed(1)}`).join('');
  const gy = (area: number) => ground - area * perArea;
  const profile = path(ex.f, px, py);
  const mirrored = path(ex.f, (v) => px(2 * axis - v), py);
  const ellipse = (r: number, at: number) => ({ cx: pole, cy: py(at), rx: r * unit, ry: r * unit * TILT });
  const ellipsePath = (r: number, at: number) => {
    const { cx, cy, rx, ry } = ellipse(r, at);
    return `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;
  };

  // The wall, or the part of it that the strip has made so far
  const segments = 72;
  const made = wall(radius, opened, segments).slice(0, Math.round(Math.min(1, trip) * segments) + 1);
  const spot = (p: WallPoint, up: number, across = 0) =>
    `${(pole + (p.x + across * p.nx) * unit).toFixed(1)} ${(py(up) + (p.z + across * p.nz) * unit * TILT).toFixed(1)}`;
  const line = (points: WallPoint[], up: number, across = 0) => `M${points.map((p) => spot(p, up, across)).join('L')}`;
  const tall = ex.f(x);
  const length = 2 * Math.PI * radius;
  const traveller = made[made.length - 1];
  /** The places on the trip where 0, 1, 2, … units are done. */
  const units = Array.from({ length: Math.ceil(length) }, (_, i) => i / length);
  const between = (s: number): WallPoint => {
    const from = made[Math.floor(s * segments)];
    const to = made[Math.floor(s * segments) + 1];
    const part = (s * segments) % 1;
    return { ...from, x: mix(from.x, to.x, part), z: mix(from.z, to.z, part) };
  };

  const locate = (event: React.PointerEvent) => {
    const rect = svgRef.current!.getBoundingClientRect();
    return { x: ex.center + (event.clientX - rect.left - middle) / unit, y: (floor - (event.clientY - rect.top)) / unit };
  };
  const pull = (target: string, at: { x: number; y: number }) => {
    const n = clamp(Math.floor(at.x / dx), 0, ex.strips - 1);
    if (target === 'strip') move({ k: n });
    if (target === 'guess') change({ guess: n });
    if (target === 'axis') change({ axis: clamp(Math.round(at.x * 4) / 4, -1, 0) + 0 });
    if (target === 'slab') moveCut(clamp(Math.floor(at.y / dy), 0, ex.slabs - 1));
  };

  const marked = guess ?? ex.strips - 1;
  const areaTicks = [10, 20, 30, 40].filter((v) => v < ex.sheetMax);
  const tripText = `2π · ${axis < 0 ? `(${short(x)} + ${short(-axis)})` : short(x)} = ${num(length)}`;
  const stage = trip < 1 ? `turned ${Math.round(trip * 100)}%` : trip === 1 ? 'full turn' : trip < 2 ? `unrolled ${Math.round(opened * 100)}%` : 'flat';
  const radiusTex = axis < 0 ? `(x + ${short(-axis)})` : 'x';
  const equals = `${axis === 0 || axis === -1 ? '=' : ''} ${volumeText(ex, axis).replace('56π/3', '\\tfrac{56\\pi}{3}').replace('π', '\\pi').replace('≈', '\\approx')}`;
  const fTex = ex.id === 'arch' ? 'x(3 - x)' : '(4 - x^2)';
  const shellTex = `\\int_0^{${ex.xMax}} \\underbrace{2\\pi ${radiusTex}}_{\\text{trip}}\\;\\underbrace{${fTex}}_{\\text{height}}\\,dx`;
  // The empty rule keeps the label clear of the second line on a phone.
  const ring = (out: string, hole: string) => `\\pi\\bigl(\\mathord{\\underbrace{${out}}_{\\text{outer}}}{}^2\\rule[-2.1em]{0pt}{1em} - \\mathord{\\underbrace{${hole}}_{\\text{inner}}}{}^2\\bigr)`;
  const cutTex =
    ex.id === 'arch'
      ? ring('\\left(\\tfrac{3 + \\sqrt{9 - 4y}}{2}\\right)', '\\left(\\tfrac{3 - \\sqrt{9 - 4y}}{2}\\right)')
      : axis < 0
        ? ring(`(\\sqrt{4 - y} + ${short(-axis)})`, short(-axis))
        : '\\pi\\,\\mathord{\\underbrace{(\\sqrt{4 - y})}_{\\text{radius}}}{}^2';
  /** The two methods stand together once they are compared. */
  const compare = shells ? ex.id === 'arch' && level !== 'unseen' : revealed(view);
  const showGuess = shells && ex.id !== 'moved' && (!all || guess !== null);
  /** The region and the solid step back while the wall opens, so that the sheet stands alone. */
  const behind = shells ? mix(1, 0.3, opened) : 1;
  const lineWidth = small ? 2 : 2.4;

  return (
    <div className="viz-workspace" style={PLAIN_TYPE}>
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Region">
            {Object.values(EXAMPLES).map((item) => (
              <button key={item.id} type="button" className={`btn btn-sm ${item === ex ? 'is-selected' : ''}`} aria-pressed={item === ex} onClick={() => open(FIRST[item.id], null)}>
                {item.label}
              </button>
            ))}
          </div>
          <div className="preset-pills" role="group" aria-label="Direction of the cut">
            {(['shells', 'slabs'] as const).map((way) => (
              <button
                key={way}
                type="button"
                className={`btn btn-sm ${cut === way ? 'is-selected' : ''}`}
                aria-pressed={cut === way}
                onClick={() => {
                  setPlayTo(null);
                  change({ cut: way, ...(way === 'slabs' && { seen: every, level: level === 'unseen' ? 'seen' : level }) });
                }}
              >
                {way === 'shells' ? 'Upright strips' : 'Level cuts'}
              </button>
            ))}
          </div>
          {shells && (
            <div className="preset-pills">
              {/* One button changes its job, so that it keeps the keyboard focus. */}
              <button type="button" className="btn btn-sm btn-primary" onClick={play}>
                {trip < 1 ? 'Turn the strip' : trip < 2 ? 'Unroll the wall' : 'Back to the strip'}
              </button>
              {!all && <button type="button" className="btn btn-sm" onClick={() => change({ seen: every })}>Draw all bars</button>}
            </div>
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
              shells
                ? `The region under ${ex.id === 'arch' ? 'y = x(3 − x)' : 'y = 4 − x²'} turned about x = ${short(axis)}. The strip at x = ${short(x)} is ${stage}. Below it, a graph of the area of each unrolled wall.`
                : `The same solid cut level at height ${num(y)}. Beside it, a graph of the area of each level cut. Below it, the graph for the shells.`
            }
            onPointerDown={(event) => {
              const target = (event.target as Element).closest<SVGElement>('[data-drag]')?.dataset.drag;
              if (!target) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = target;
              pull(target, locate(event));
            }}
            onPointerMove={(event) => drag.current && pull(drag.current, locate(event))}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
          >
            {/* The solid, faint, with the flat region on its right side */}
            <g pointerEvents="none" fill="none" stroke={CURVE} opacity={behind}>
              {[ex.xMax - axis, ...(axis < 0 ? [-axis] : [])].map((r) => <ellipse key={r} {...ellipse(r, 0)} strokeOpacity={0.4} />)}
              {[0.25, 0.5, 0.75].map((part) => <ellipse key={part} {...ellipse(part * ex.xMax - axis, ex.f(part * ex.xMax))} strokeOpacity={0.22} />)}
              <path d={`${mirrored}L${px(2 * axis)} ${floor}Z`} fill={CURVE} fillOpacity={0.07} strokeOpacity={0.45} />
            </g>

            {/* The graph under the solid, on the same x-axis */}
            <g pointerEvents="none">
              {areaTicks.map((v) => (
                <g key={v}>
                  <line x1={left} x2={px(ex.xMax)} y1={gy(v)} y2={gy(v)} stroke="var(--math-grid-major)" />
                  <text x={left} y={gy(v) + 4} textAnchor="end" dx={-5} fill={LABEL} fontSize={font - 1}>{v}</text>
                </g>
              ))}
              <line x1={pole} x2={pole} y1={14} y2={ground} stroke={WRONG} strokeDasharray="7 4" strokeWidth={1.4} />
              {[floor, ground].map((at) => <line key={at} x1={px(ex.center - ex.reach) - 6} x2={px(ex.xMax) + 6} y1={at} y2={at} stroke={WRONG} strokeWidth={1.6} />)}
            </g>

            {shells ? (
              strips.map((n) => (
                <rect
                  key={n}
                  data-drag="strip"
                  data-hold={n === k || undefined}
                  x={px(n * dx)}
                  y={py(ex.f(stripX(ex, n)))}
                  width={dx * unit}
                  height={ex.f(stripX(ex, n)) * unit}
                  fill={AREA}
                  fillOpacity={shade(n)}
                  stroke={AREA}
                  strokeOpacity={0.6}
                  opacity={behind}
                  style={{ cursor: 'ew-resize' }}
                />
              ))
            ) : (
              slabs.map((n) => {
                const [from, to] = ex.edges(slabY(ex, n));
                return (
                  <rect key={n} data-drag="slab" data-hold={n === j || undefined} x={px(from)} y={py((n + 1) * dy)} width={(to - from) * unit} height={dy * unit} fill={AREA} fillOpacity={0.25} stroke={AREA} strokeOpacity={0.6} style={{ cursor: 'ns-resize' }} />
                );
              })
            )}
            <path d={profile} fill="none" stroke={CURVE} strokeWidth={lineWidth} opacity={behind} pointerEvents="none" />

            {/* The bars. A strip that is still travelling has only a part of its bar. */}
            {strips.map((n) => {
              const area = sheetArea(ex, stripX(ex, n), axis) * (seen[n] ? 1 : n === k ? Math.min(1, trip) : 0);
              if (area === 0) return null;
              return (
                <g key={n} data-drag={shells ? 'strip' : undefined} data-hold={(shells && n === k) || undefined} style={{ cursor: shells ? 'ew-resize' : undefined }}>
                  <rect x={px(n * dx)} y={gy(area)} width={dx * unit} height={area * perArea} fill={AREA} fillOpacity={shells ? shade(n) : 0.25} stroke={AREA} strokeOpacity={0.5} />
                  {!all && <line x1={px(n * dx)} x2={px((n + 1) * dx)} y1={gy(area)} y2={gy(area)} stroke={RATE} strokeWidth={2} />}
                </g>
              );
            })}
            {all && <path d={path((v) => sheetArea(ex, v, axis), px, gy)} fill="none" stroke={RATE} strokeWidth={lineWidth} pointerEvents="none" />}
            {axis < 0 && (
              <g fill="none" pointerEvents="none">
                <path d={path((v) => sheetArea(ex, v, 0), px, gy)} stroke={CANVAS} strokeWidth={5.5} />
                <path d={path((v) => sheetArea(ex, v, 0), px, gy)} stroke={MISTAKE} strokeWidth={2.6} strokeDasharray="6 3" />
              </g>
            )}

            {shells && (
              <g pointerEvents="none">
                {/* The strip stands over its bar */}
                <g stroke={PICKED} fill="none">
                  <path d={`M${px(k * dx)} ${floor}V${ground}M${px((k + 1) * dx)} ${floor}V${ground}`} strokeOpacity={0.45} strokeDasharray="2 3" />
                  <rect x={px(k * dx)} y={py(tall)} width={dx * unit} height={tall * unit} strokeWidth={2.4} strokeOpacity={1 - opened} />
                  {(seen[k] || trip > 0) && (() => {
                    const area = sheetArea(ex, x, axis) * (seen[k] ? 1 : Math.min(1, trip));
                    return <rect x={px(k * dx)} y={gy(area)} width={dx * unit} height={area * perArea} strokeWidth={2.4} />;
                  })()}
                </g>

                {made.length > 1 && (
                  <>
                    {runs(made).map((part, i) => {
                      const d = `${line(part, 0)}L${[...part].reverse().map((p) => spot(p, tall)).join('L')}Z`;
                      return (
                        <g key={i}>
                          <path d={d} fill={CANVAS} fillOpacity={opened} />
                          <path d={d} fill={AREA} fillOpacity={shade(k) * mix(0.7, 1, opened)} />
                        </g>
                      );
                    })}
                    {/* Squares of 1 by 1 */}
                    <g stroke={AREA} strokeOpacity={0.55} fill="none">
                      {units.slice(1).filter((s) => s * segments < made.length - 1).map((s) => (
                        <path key={s} d={`M${spot(between(s), 0)}L${spot(between(s), tall)}`} />
                      ))}
                      {Array.from({ length: Math.ceil(tall) - 1 }, (_, i) => <path key={i} d={line(made, i + 1)} />)}
                    </g>
                    <path d={`${line(made, tall, dx / 2)}L${[...made].reverse().map((p) => spot(p, tall, -dx / 2)).join('L')}Z`} fill={AREA} fillOpacity={0.55} />
                    {/* The usual mistake: the trip for an axis at x = 0 */}
                    {axis < 0 && opened === 1 && (
                      <g>
                        <path d={`M${pole + length * unit * (x / radius - 0.5)} ${floor + 8}V${py(tall) - 8}`} stroke={MISTAKE} strokeWidth={2.4} strokeDasharray="5 4" />
                        {tall * unit > 26 && <text x={pole + length * unit * (x / radius - 0.5) + 7} y={py(tall / 2) + 4} fill={LABEL} fontWeight={700} {...HALO}>2πx stops here</text>}
                      </g>
                    )}
                    <path d={line(made, 0)} fill="none" stroke={TRIP} strokeWidth={3.4} />
                    {/* The foot of the strip, where the sheet came from */}
                    {opened > 0 && <path d={`M${px(k * dx)} ${floor}H${px((k + 1) * dx)}`} stroke={PICKED} strokeWidth={6} />}
                    <path d={`M${spot(made[0], 0)}L${spot(made[0], tall)}M${spot(traveller, 0)}L${spot(traveller, tall)}`} stroke={PICKED} strokeWidth={2.4} />
                  </>
                )}

                {/* The radius, or the trip that it causes */}
                {opened < 0.5 && <line x1={pole} x2={px(x)} y1={floor} y2={floor} stroke={TRIP} strokeWidth={3.4} strokeDasharray={trip > 0 ? '3 3' : undefined} />}
                <text x={clamp(pole, 84, width - 84)} y={floor + TILT * mix(radius, 0, opened) * unit + 19} textAnchor="middle" fill={TRIP} fontWeight={700} {...HALO}>
                  {trip === 0 ? `distance to the axis ${short(radius)}` : trip < 1 ? 'trip' : `trip ${tripText}`}
                </text>
                {opened < 0.5 ? (
                  <text x={Math.min(px((k + 1) * dx) + 7, width - 62)} y={py(tall) + (tall < 0.5 ? -8 : 3)} fill={AREA} fontWeight={700} {...HALO}>{num(tall)} high</text>
                ) : (
                  opened === 1 && (
                    <text x={clamp(pole, 90, width - 90)} y={py(tall) - 9} textAnchor="middle" fontWeight={700} fill={RATE} {...HALO}>
                      <tspan fill={TRIP}>{num(length)}</tspan> × <tspan fill={AREA}>{num(tall)}</tspan> = {num(sheetArea(ex, x, axis))}
                    </text>
                  )
                )}
              </g>
            )}

            {!shells && (
              <>
                {/* The picked level cut, as a slab in the solid */}
                <g pointerEvents="none">
                  <path d={`${ellipsePath(outer - axis, y + dy / 2)}${inner - axis > 0 ? ellipsePath(inner - axis, y + dy / 2) : ''}`} fillRule="evenodd" fill={AREA} fillOpacity={0.4} stroke={AREA} />
                  <path d={`M${pole - (outer - axis) * unit} ${py(y + dy / 2)}v${dy * unit}a${(outer - axis) * unit} ${(outer - axis) * unit * TILT} 0 0 0 ${2 * (outer - axis) * unit} 0v${-dy * unit}a${(outer - axis) * unit} ${(outer - axis) * unit * TILT} 0 0 1 ${-2 * (outer - axis) * unit} 0Z`} fill={AREA} fillOpacity={0.4} stroke={AREA} />
                  <rect x={px(inner)} y={py(y + dy / 2)} width={(outer - inner) * unit} height={dy * unit} fill="none" stroke={PICKED} strokeWidth={2.4} />
                  {[inner, outer].filter((v) => v > axis).map((v, i, list) => (
                    <g key={i}>
                      <line x1={pole} x2={px(v)} y1={py(y) + (i ? 2 : -2) * (list.length - 1)} y2={py(y) + (i ? 2 : -2) * (list.length - 1)} stroke={TRIP} strokeWidth={2.4} />
                      <circle cx={px(v)} cy={py(y)} r={4} fill={TRIP} {...RING} />
                    </g>
                  ))}
                </g>

                {/* The graph beside the solid, on the same heights */}
                {(() => {
                  const from = px(ex.xMax) + 22;
                  const gx = (area: number) => from + area * perArea;
                  return (
                    <>
                      <g pointerEvents="none">
                        {[10, 20].filter((v) => v < ex.slabMax).map((v) => (
                          <g key={v}>
                            <line x1={gx(v)} x2={gx(v)} y1={py(ex.yMax)} y2={floor} stroke="var(--math-grid-major)" />
                            <text x={gx(v)} y={floor + 16} textAnchor="middle" fill={LABEL} fontSize={font - 1}>{v}</text>
                          </g>
                        ))}
                        <path d={`M${from} ${py(ex.yMax) - 6}V${floor}H${gx(ex.slabMax) + 4}`} fill="none" stroke={WRONG} strokeWidth={1.6} />
                      </g>
                      {slabs.map((n) => (
                        <rect key={n} data-drag="slab" data-hold={n === j || undefined} x={from} y={py((n + 1) * dy)} width={slabArea(ex, slabY(ex, n), axis) * perArea} height={dy * unit} fill={AREA} fillOpacity={0.25} stroke={n === j ? PICKED : AREA} strokeOpacity={n === j ? 1 : 0.5} strokeWidth={n === j ? 2.4 : 1} style={{ cursor: 'ns-resize' }} />
                      ))}
                      <path
                        d={Array.from({ length: 81 }, (_, i) => `${i ? 'L' : 'M'}${gx(slabArea(ex, (i * ex.yMax) / 80, axis))} ${py((i * ex.yMax) / 80)}`).join('')}
                        fill="none"
                        stroke={RATE}
                        strokeWidth={lineWidth}
                        pointerEvents="none"
                      />
                      <text x={from} y={py(ex.yMax) - 14} fill={RATE} fontWeight={700} {...HALO}>area of the cut</text>
                    </>
                  );
                })()}
              </>
            )}

            <g pointerEvents="none" {...HALO}>
              <text x={left} y={graphTop - 2} fill={RATE} fontWeight={700}>area of the sheet</text>
              {[...Array(ex.xMax + 1).keys()].map((v) => <text key={v} x={px(v)} y={ground + 26} textAnchor="middle" fill={LABEL} fontSize={font - 1}>{v}</text>)}
              <text {...(px(ex.xMax) + 26 < width ? { x: px(ex.xMax) + 16, y: ground + 4 } : { x: px(ex.xMax - 0.5), y: ground + 26 })} fill={LABEL} fontWeight={600}>x</text>
            </g>

            {ex.id === 'moved' && (
              <g data-drag="axis" data-hold style={{ cursor: 'ew-resize' }}>
                <circle cx={pole} cy={16} r={20} fill="transparent" />
                <circle cx={pole} cy={16} r={8} fill={TRIP} {...RING} />
                <text x={pole - 14} y={20} textAnchor="end" fill={TRIP} fontWeight={700} {...HALO}>axis x = {short(axis)}</text>
              </g>
            )}

            {showGuess && (
              <g
                data-drag={all ? undefined : 'guess'}
                data-hold={all ? undefined : true}
                role="slider"
                tabIndex={0}
                aria-label="Your guess for the strip with the largest shell"
                aria-valuemin={stripX(ex, 0)}
                aria-valuemax={Number(stripX(ex, ex.strips - 1).toFixed(2))}
                aria-valuenow={Number(stripX(ex, marked).toFixed(2))}
                aria-valuetext={guess === null ? 'not set, press Enter to set it here' : `x = ${short(stripX(ex, marked))}`}
                aria-disabled={all}
                style={{ cursor: all ? 'default' : 'ew-resize' }}
                onKeyDown={(event) => {
                  const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, Enter: 0, ' ': 0 }[event.key];
                  if (by === undefined) return;
                  event.preventDefault();
                  if (!all) change({ guess: clamp(marked + by, 0, ex.strips - 1) });
                }}
              >
                {guess !== null && <line x1={px(stripX(ex, marked))} x2={px(stripX(ex, marked))} y1={ground} y2={graphTop} stroke={WRONG} strokeWidth={2} strokeDasharray="5 4" />}
                <rect x={px(stripX(ex, marked)) - 20} y={ground - 18} width={40} height={40} fill="transparent" />
                <path d={`M${px(stripX(ex, marked))} ${ground - 10}l11 11l-11 11l-11 -11Z`} {...(guess === null ? { fill: CANVAS, stroke: WRONG, strokeWidth: 2 } : { fill: WRONG, ...RING })} />
                <text x={px(stripX(ex, marked))} y={ground + 5} textAnchor="middle" fontSize={11} fontWeight={700} fill={guess === null ? WRONG : CANVAS} pointerEvents="none">?</text>
              </g>
            )}
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item"><span className="legend-swatch" style={{ background: CURVE }} />region and solid</span>
          {shells && (
            <span className="legend-item">
              <span className="legend-swatch" style={{ height: 10, width: 28, background: `linear-gradient(to right, transparent, ${AREA})` }} />a strip, its wall and its bar: stronger color means a longer trip
            </span>
          )}
          <span className="legend-item"><span className="legend-swatch" style={{ background: TRIP }} />{shells ? 'distance to the axis, and trip' : 'radius'}</span>
          <span className="legend-item"><span className="legend-swatch" style={{ background: PICKED }} />picked slice</span>
          {axis < 0 && <span className="legend-item"><span className="legend-swatch" style={{ background: `repeating-linear-gradient(to right, ${MISTAKE} 0 4px, transparent 4px 6px)` }} />with 2πx by mistake</span>}
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', columnGap: '2rem' }}>
          {shells ? (
            <>
              <label className="control-field">
                <span className="control-label-row"><span>Strip</span><span className="mono-val" style={{ color: PICKED }}>x = {short(x)}, dx = {short(dx)}</span></span>
                <input className="range-slider" type="range" min={0} max={ex.strips - 1} value={k} aria-valuetext={`x = ${short(x)}`} onChange={(e) => move({ k: Number(e.target.value) })} />
              </label>
              <label className="control-field">
                <span className="control-label-row"><span>Turn, then unroll</span><span className="mono-val">{stage}</span></span>
                <input className="range-slider" type="range" min={0} max={2} step={0.02} value={trip} aria-valuetext={stage} onChange={(e) => travel(Number(e.target.value))} />
              </label>
            </>
          ) : (
            <label className="control-field">
              <span className="control-label-row"><span>Level cut</span><span className="mono-val" style={{ color: PICKED }}>y = {short(y, 3)}</span></span>
              <input className="range-slider" type="range" min={0} max={ex.slabs - 1} value={j} aria-valuetext={`y = ${short(y, 3)}`} onChange={(e) => moveCut(Number(e.target.value))} />
            </label>
          )}
          {ex.id === 'moved' && (
            <label className="control-field">
              <span className="control-label-row"><span>Axis</span><span className="mono-val">x = {short(axis)}</span></span>
              <input className="range-slider" type="range" min={-1} max={0} step={0.25} value={axis} aria-valuetext={`x = ${short(axis)}`} onChange={(e) => change({ axis: Number(e.target.value) })} />
            </label>
          )}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <h2 className="panel-heading">A strip counts by its trip</h2>
        <div className="insight-callout" style={{ whiteSpace: 'pre-line' }} aria-live="polite">{explain(view, ex)}</div>
        {ex.id === 'dome' && !shells && (
          <div className="preset-pills" role="group" aria-label="Which graph encloses more?">
            {ANSWERS.map((item) => (
              <button key={item} type="button" className={`btn btn-sm ${answer === item ? 'is-selected' : ''}`} aria-pressed={answer === item} onClick={() => change({ answer: item })}>
                {{ triangle: 'The triangle', hill: 'The hill', same: 'The same' }[item]}
              </button>
            ))}
          </div>
        )}
        {(shells ? all : compare) && (
          <div className="math-readout-box">
            {compare && (
              <>
                <strong>Level cuts: {ex.id === 'arch' || axis < 0 ? 'rings' : 'disks'}</strong>
                <MathTex tex={`\\int_0^{${ex.yMax}} ${cutTex}\\,dy`} />
                <MathTex tex={equals} />
                <strong>Upright strips: shells</strong>
              </>
            )}
            <MathTex tex={shellTex} />
            <MathTex tex={equals} />
          </div>
        )}
        <h3 className="panel-heading">Predict, then turn</h3>
        <div className="prompt-list">
          {PROMPTS.map((prompt) => (
            <button key={prompt.title} type="button" className={`prompt-card ${active === prompt ? 'is-active' : ''}`} style={PLAIN_TYPE} aria-pressed={active === prompt} onClick={() => open(prompt.view, prompt)}>
              <span className="prompt-title">{prompt.title}</span>
              <span className="prompt-desc">{prompt.description}</span>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}

export default CylindricalShellsViz;
