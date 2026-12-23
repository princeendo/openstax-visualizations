import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { buildTicks, clamp, formatNum } from '../shared/plot';
import {
  DEPTH,
  LENGTH,
  SOLIDS,
  faceArea,
  faceLoops,
  facesViewer,
  slabIndex,
  slabMiddle,
  slabSum,
  slabWidth,
  smoothVolume,
  type Point,
  type SolidId,
} from './math';

const CURVE = 'var(--math-curve)';
const AREA = 'var(--math-area)';
const RATE = 'var(--math-tangent)';
const DX = 'var(--math-secant)';
const CUT = 'var(--math-parameter)';
const AXIS = 'var(--math-axis)';
const TEXT = { fontSize: 12, fontFamily: 'var(--font-mono)', fontWeight: 600 };
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 4 } as const;

const TOP = 22;
/** Between the solid and the graph. It holds the title of the graph. */
const GAP = 30;
/** How far the last slab is pushed up, and the first one down. */
const PUSH = 0.6;

interface View {
  x: number;
  n: number;
  turn: number;
  round: number;
  push: number;
}

const START: View = { x: 1, n: 10, turn: 1, round: 0, push: 0 };
/** Solid opens on the strips of a Riemann sum. */
const FLAT: View = { ...START, turn: 0 };

interface Prompt {
  title: string;
  description: string;
  solid: SolidId;
  view: View;
  /** The control that Check moves, and where it stops. */
  plays: 'x' | 'turn' | 'round' | 'push';
  to: number;
  /** Where the student marks a bar. */
  at: number;
  answer: number;
  /** Usual wrong answers and what each one leaves out. */
  misses: Array<[number, string]>;
  lesson: string;
}

const PROMPTS: Prompt[] = [
  {
    title: '1. How high is the bar at x = 3?',
    description: 'At x = 1 the radius is 1 and the bar is 3.1 high. At x = 3 the radius is √3, about 1.7. Mark the height of that bar, then check.',
    solid: 'root',
    view: START,
    plays: 'x',
    to: 3,
    at: 3,
    answer: 3 * Math.PI,
    misses: [
      [Math.PI * Math.sqrt(3), 'You made the bar grow as much as the radius, 1.7 times. A face grows in two directions, so it grows 1.7 × 1.7 = 3 times.'],
      [Math.PI, 'You kept the bar of x = 1.'],
    ],
    lesson: 'The radius is √x, so its square is x. The face is πx, and the tops of the bars lie on a straight line.',
  },
  {
    title: '2. A ring at x = 1',
    description: 'The strip runs from r = 0.5 to R = 1. Turn it about the axis and it makes a ring. How high is its bar? For comparison, a full disk with radius 1 is 3.1.',
    solid: 'hollow',
    view: FLAT,
    plays: 'turn',
    to: 1,
    at: 1,
    answer: 0.75 * Math.PI,
    misses: [
      [Math.PI / 4, 'You turned the gap into a disk of radius R − r = 0.5, the dashed one. But the gap travels around the axis, so the ring is narrow and long.'],
      [Math.PI / 2, 'You took half of the disk, because the hole has half of its radius. The hole has only a quarter of its area.'],
      [Math.PI, 'That is the full disk. The hatched part is the hole.'],
    ],
    lesson: 'Full disk minus hole is π·1² − π·0.5² = 2.4. Square each radius first, then subtract. Over the whole solid the dashed disks give only one fifth of the true volume.',
  },
  {
    title: '3. Round the corners',
    description: 'At x = 0.2 the square face is 15.8, and the circle that fits in it is 12.4. So 3.4 is cut off. At x = 1.4 the square is 8.2. How high is the bar of its circle?',
    solid: 'ball',
    view: { ...START, x: 1.4 },
    plays: 'round',
    to: 1,
    at: 1.4,
    answer: Math.PI * 2.04,
    misses: [[4.8, 'You cut off 3.4 again. A smaller square has smaller corners.']],
    lesson: 'Every circle keeps the same share of its square, π/4 or 79%. So the ball keeps 79% of the whole solid: 33.5 of 42.7. No formula for a ball was needed.',
  },
  {
    title: '4. Push the stack over',
    description: 'Push the slabs up like a stack of coins, so that the solid leans and its upper edge gets longer. Mark the bar at x = 3 after the push.',
    solid: 'root',
    view: { ...START, x: 3 },
    plays: 'push',
    to: 1,
    at: 3,
    answer: 3 * Math.PI,
    misses: [],
    lesson: 'Each slab only moved. It kept its face and its thickness, so no bar changed and the volume is the same.',
  },
];

const STRAIGHT =
  'The stepped slabs already add up to the exact volume, for any number of slabs, but only because this graph is straight. The red line cuts the top of each bar at its middle, so the corner above the line equals the gap below it. In Hollow the two sums differ, and more slabs bring them together.';

const num = (value: number, digits = 2) => formatNum(value, digits).replace('-', '−');
const tint = (percent: number) => `color-mix(in srgb, ${AREA} ${percent}%, var(--math-canvas-bg))`;

export function VolumesSlicingDisksViz() {
  const hatch = `${useId().replace(/:/g, '')}-hatch`;
  const [id, setId] = useState<SolidId>('root');
  const [view, setView] = useState<View>(FLAT);
  const [wrong, setWrong] = useState(false);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [mark, setMark] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [playing, setPlaying] = useState<{ key: Prompt['plays']; to: number } | null>(null);
  const [width, setWidth] = useState(690);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragging = useRef(false);

  // Draw at the real size, so labels stay readable on a phone.
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(svgRef.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!playing) return;
    const { key, to } = playing;
    let value = view[key];
    let before = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      value = Math.min(to, value + (key === 'x' ? 1 : 0.5) * clamp((now - before) / 1000, 0, 0.05));
      before = now;
      setView((current) => ({ ...current, [key]: value }));
      if (value < to) frame = requestAnimationFrame(tick);
      else setPlaying(null);
    });
    return () => cancelAnimationFrame(frame);
    // The view is only the starting value.
  }, [playing]);

  const solid = SOLIDS[id];
  const { a } = solid;
  const { n, turn, round, push } = view;
  const dx = slabWidth(n);
  const chosen = slabIndex(id, n, view.x);
  const x = slabMiddle(id, n, chosen);
  const done = chosen === n - 1;
  const waiting = prompt !== null && !checked;
  /** The earlier bars would give the first answer away. */
  const hidden = waiting && prompt.plays === 'x';
  const unfinished = prompt !== null && checked && view[prompt.plays] < prompt.to;

  const open = (next: SolidId, at: View, by: Prompt | null = null) => {
    setPlaying(null);
    setId(next);
    setView(at);
    setWrong(false);
    setPrompt(by);
    setMark(null);
    setChecked(false);
  };
  /** Any free move ends the prompt, because its answer no longer describes the picture. */
  const move = (change: Partial<View>) => {
    if (waiting) return;
    setPlaying(null);
    setPrompt(null);
    setMark(null);
    setView({ ...view, ...change });
  };
  const placeMark = (value: number) => setMark(clamp(Math.round(value * 10) / 10, 0, Math.floor(solid.top)));
  const check = () => {
    if (!prompt) return;
    setChecked(true);
    setWrong(id === 'hollow');
    setPlaying({ key: prompt.plays, to: prompt.to });
  };
  const play = () => {
    if (playing) setPlaying(null);
    else if (unfinished) setPlaying({ key: prompt.plays, to: prompt.to });
    else if (turn < 1) {
      move({});
      setPlaying({ key: 'turn', to: 1 });
    } else {
      move(done ? { x: a } : {});
      setPlaying({ key: 'x', to: a + LENGTH });
    }
  };

  // One scale for the solid and its face. The graph has the same horizontal scale.
  const phone = width < 480;
  const left = 28;
  const k = Math.min(68, (width - left - 6) / 8.7);
  const middle = TOP + 2.62 * k;
  const graphTop = middle + 2.48 * k + GAP;
  const graphH = phone ? 160 : 186;
  const base = graphTop + graphH;
  const height = base + 32;
  const faceX = width - 6 - 2 * k;
  // On a phone the readout is as narrow as its text, to leave space for the number beside the last bar.
  const rowsX = faceX - 2 * k + (phone ? 4 * k - 100 : 4);
  const sx = (value: number) => left + (value - a) * k;
  const ay = (area: number) => base - (area / solid.top) * graphH;
  const lift = (value: number) => push * PUSH * ((value - a) / 2 - 1);
  const sy = (value: number, y: number) => middle - (y + lift(value)) * k;

  const shape = { turn, round };
  const face = faceArea(id, x, shape);
  const R = solid.outer(x);
  const r = solid.inner(x);
  const shade = (i: number) => 28 + (40 * i) / Math.max(1, n - 1);
  const slabs = Array.from({ length: chosen + 1 }, (_, i) => i);

  const at = (value: number, [y, z]: Point, shift: number) =>
    `${(sx(value) + z * DEPTH.x * k).toFixed(1)} ${(middle - (y + z * DEPTH.y + shift) * k).toFixed(1)}`;
  /** The walls that turn toward the viewer, then the face that covers them. */
  const slabPaths = (i: number) => {
    const m = slabMiddle(id, n, i);
    const shift = lift(m);
    const loops = faceLoops(id, m, shape);
    const wall = loops.map((loop) =>
      loop
        .map((p, j) => [p, loop[(j + 1) % loop.length]])
        .filter(([p, q]) => facesViewer(p, q))
        .map(([p, q]) => `M${at(m - dx / 2, p, shift)}L${at(m + dx / 2, p, shift)}L${at(m + dx / 2, q, shift)}L${at(m - dx / 2, q, shift)}Z`)
        .join(''),
    ).join('');
    return { wall, front: loops.map((loop) => `M${loop.map((p) => at(m + dx / 2, p, shift)).join('L')}Z`).join('') };
  };
  const profile = (radius: (value: number) => number, from = a, to = a + LENGTH) =>
    // Even steps in the angle, so the steep ends stay smooth.
    `M${Array.from({ length: 81 }, (_, i) => from + ((to - from) * (1 - Math.cos((i / 80) * Math.PI))) / 2)
      .map((value) => `${sx(value).toFixed(1)} ${sy(value, radius(value)).toFixed(1)}`)
      .join('L')}`;
  const areaLine = (to: number) =>
    `M${Array.from({ length: 81 }, (_, i) => a + ((to - a) * i) / 80)
      .map((value) => `${sx(value).toFixed(1)} ${ay(faceArea(id, value, shape).net).toFixed(1)}`)
      .join('L')}`;
  const faceOutline = (sides: number) =>
    faceLoops(id, x, { turn, round: sides })
      .map((loop) => `M${loop.map(([y, z]) => `${(faceX + z * k).toFixed(1)} ${sy(x, y).toFixed(1)}`).join('L')}Z`)
      .join('');
  const wrongArea = (value: number) => Math.PI * (solid.outer(value) - solid.inner(value)) ** 2;

  const handlePointer = (event: React.PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    if (event.type === 'pointerdown') {
      dragging.current = px < sx(a + LENGTH) + 12 && (!waiting || py > graphTop - 12);
      if (!dragging.current) return;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (!dragging.current) return;
    if (waiting) placeMark(((base - py) / graphH) * solid.top);
    else move({ x: clamp(a + (px - left) / k, a, a + LENGTH) });
  };
  const endDrag = () => {
    dragging.current = false;
  };

  // The mark and A(x) are both named beside the bar, at their own heights, and at least one line apart.
  const markGap = mark === null ? 0 : ay(mark) - ay(face.net);
  const markLabelY = ay(face.net) + (waiting || Math.abs(markGap) > 14 ? markGap : markGap > 0 ? 14 : -14);

  const markX = prompt ? sx(prompt.at + dx / 2) + 9 : 0;
  /** After the check the readout returns, and on a narrow screen only the number fits before it. */
  const markWord = waiting || rowsX - markX > 75 ? 'mark ' : '';

  const count = `${chosen + 1} ${chosen === 0 ? 'slab' : 'slabs'}`;
  const sum = slabSum(id, n, chosen + 1, shape);
  const smooth = smoothVolume(id, a + (chosen + 1) * dx, shape);
  const near = prompt?.misses.find(([value]) => mark !== null && Math.abs(mark - value) < 0.35);

  const freeMessage = () => {
    if (id !== 'ball' && turn === 0) return `These are the strips of a Riemann sum${id === 'root' ? ' under y = √x' : ''}. A flat strip has no volume, so every bar below is still 0. Turn the region about the axis. What does each strip sweep out?`;
    if (id !== 'ball' && turn < 1) return `After ${num(turn * 360, 0)}° each strip has swept ${num(turn * 100, 0)}% of its ${id === 'root' ? 'disk' : 'ring'}, so each bar has ${num(turn * 100, 0)}% of its height.`;
    if (push > 0) return 'Each slab only moved. It kept its face and its thickness, so no bar changed. The leaning solid has the same volume.';
    if (id === 'root')
      return done
        ? 'The bars fill a triangle, half of the dashed box. The box belongs to a cylinder of radius 2, which has the same face everywhere. So this solid is half of the cylinder: 8π of 16π.\n\n' + STRAIGHT
        : `The face at x = ${num(x)} is π·${num(R)}² ≈ ${num(face.net)}, and that is the height of its bar. ${n === START.n ? 'The bar is as wide as the slab is thick, so the area of the bar is the volume of the slab. Cut further. What shape do the tops make?' : STRAIGHT}`;
    if (id === 'hollow')
      return wrong
        ? `The dashed disk has radius R − r = ${num(R - r)}. Its area is ${num(wrongArea(x))}, but the ring has ${num(face.net)}. The mistake squares the gap. The ring is that gap times a long trip around the axis.`
        : done
          ? `The full disks have volume 8π = 25.1. The solid bars keep about a third of that. The hatched bars are the hole, the other two thirds. The ${n} slabs add up to ${num(sum)}, and the smooth solid is ${num(smooth)}. More slabs bring the two together.`
          : `The full disk is ${num(face.gross)} and the hole is ${num(face.removed)}. The solid part of the bar is what is left, ${num(face.net)}. The hatched part is the hole. Where along x is the ring largest?`;
    if (round === 0) return `At x = ${num(x)} the face is a square with side 2y = ${num(2 * R)}. The shadow of the solid on the floor is a round disk of radius 2. A ball of radius 2 has the same shadow. Round the corners and watch the bars.`;
    if (round < 1) return 'The hatched corners go away. Every bar loses the same share of its height.';
    return `Each circle keeps π/4 of its square, at every x. So the ball has π/4 of the volume: 33.5 of 42.7.`;
  };
  const message = waiting
    ? mark === null
      ? 'Drag on the lower graph to place your mark, or use the slider.'
      : 'Move the mark until you are sure, then check it.'
    : unfinished
      ? playing ? 'Watch the bar at your mark.' : 'Paused before the end. Press Continue to finish.'
      : prompt && mark !== null
        ? `${Math.abs(mark - prompt.answer) < 0.36 ? 'Your mark fits.' : near ? near[1] : `You marked ${num(mark, 1)}, and the bar is ${num(prompt.answer, 1)} high.`} ${prompt.lesson}`
        : freeMessage();

  const slider = (label: string, shown: string, value: number, [min, max, step]: number[], change: (value: number) => void, disabled = waiting) => (
    <label className="control-field">
      <div className="control-label-row">
        <span>{label}</span>
        <span className="mono-val">{shown}</span>
      </div>
      <input
        className="range-slider"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-valuetext={shown}
        onChange={(event) => change(Number(event.target.value))}
      />
    </label>
  );

  const rows: Array<[string, string, string]> = [
    ['A(x)', num(face.net), RATE],
    ['× dx', num(dx), DX],
    ['this slab', num(face.net * dx), AREA],
    [count, num(sum), AREA],
    ['smooth', num(smooth), AREA],
  ];

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Solid">
            {(Object.keys(SOLIDS) as SolidId[]).map((key) => (
              <button
                key={key}
                type="button"
                className={`btn btn-sm ${id === key ? 'is-selected' : ''}`}
                aria-pressed={id === key}
                onClick={() => open(key, key === 'root' ? FLAT : START)}
              >
                {SOLIDS[key].label}
              </button>
            ))}
          </div>
          <div className="preset-pills">
            {id === 'hollow' && turn === 1 && !waiting && (
              <button type="button" className={`btn btn-sm ${wrong ? 'is-selected' : ''}`} aria-pressed={wrong} onClick={() => setWrong(!wrong)}>
                Try π(R − r)²
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm btn-primary"
              disabled={waiting && mark === null}
              style={{ opacity: waiting && mark === null ? 0.5 : 1 }}
              onClick={waiting ? check : play}
            >
              {waiting ? 'Check my mark' : playing ? 'Pause' : unfinished ? 'Continue' : turn < 1 ? 'Turn the region' : 'Cut along x'}
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            style={{ aspectRatio: 'auto', height, touchAction: waiting ? 'none' : 'pan-y', cursor: waiting ? 'ns-resize' : 'ew-resize' }}
            role="img"
            aria-label={`A solid cut into slabs, above a graph of face areas with one bar under each slab. ${count} cut. The face at x = ${num(x)} has area ${num(face.net)}. The slabs add up to ${num(sum)}.`}
            onPointerDown={handlePointer}
            onPointerMove={handlePointer}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <defs>
              <pattern id={hatch} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width={1.8} height={6} fill={AREA} />
              </pattern>
            </defs>
            <g pointerEvents="none" fill="none">
              {/* One column holds the slab and its bar. */}
              <rect x={sx(x - dx / 2)} width={dx * k} y={sy(x, 0)} height={base - sy(x, 0)} fill={CUT} fillOpacity={0.14} />
              <path d={`M${left - 8} ${middle}H${sx(a + LENGTH) + 10}`} stroke={AXIS} strokeDasharray="6 4" />

              {/* The whole solid as an outline. The slabs fill it from the left. */}
              <path d={`${profile(solid.outer)}L${profile((v) => (turn < 1 ? solid.inner(v) : -solid.outer(v)), a + LENGTH, a).slice(1)}Z`} fill={CURVE} fillOpacity={0.09} />
              {turn === 1 && <path d={profile((v) => -solid.outer(v))} stroke={CURVE} strokeOpacity={0.4} strokeWidth={1.4} />}
              {slabs.map((i) => {
                const { wall, front } = slabPaths(i);
                return (
                  <g key={i} strokeLinejoin="round">
                    <path d={wall} fill={tint(shade(i) + 18)} stroke={tint(shade(i) + 18)} strokeWidth={0.8} />
                    <path d={front} fillRule="evenodd" fill={tint(shade(i))} stroke={i === chosen ? CUT : AREA} strokeWidth={i === chosen ? 2 : 0.8} />
                  </g>
                );
              })}
              <path d={profile(solid.outer)} stroke={CURVE} strokeWidth="var(--math-curve-width)" />
              {id === 'hollow' && <path d={profile(solid.inner)} stroke={CURVE} strokeWidth={2} strokeDasharray={turn < 1 ? undefined : '5 4'} />}

              {/* The chosen face, seen along the axis, on squares of area 1. */}
              <path d={`M${sx(x)} ${sy(x, R)}H${faceX}`} stroke={AREA} strokeWidth={1.4} strokeDasharray="4 4" />
              <path
                d={[-2, -1, 0, 1, 2].map((u) => `M${faceX + u * k} ${middle - 2 * k}v${4 * k}M${faceX - 2 * k} ${middle + u * k}h${4 * k}`).join('')}
                stroke="var(--math-grid-major)"
              />
              {id === 'ball' && round > 0 && <path d={faceOutline(0) + faceOutline(round)} fillRule="evenodd" fill={`url(#${hatch})`} stroke={AREA} strokeOpacity={0.5} />}
              {r > 0 && turn === 1 && <circle cx={faceX} cy={sy(x, 0)} r={r * k} fill={`url(#${hatch})`} />}
              <path d={faceOutline(round)} fillRule="evenodd" fill={tint(shade(chosen))} fillOpacity={0.85} stroke={CUT} strokeWidth={2} />
              <path d={`M${faceX} ${sy(x, 0)}V${sy(x, R)}`} stroke={AREA} strokeWidth={3} />
              {/* Before the full turn, r stands beside R, because the space below is still empty. */}
              {r > 0 && <path d={turn < 1 ? `M${faceX - 8} ${sy(x, 0)}V${sy(x, r)}` : `M${faceX} ${sy(x, 0)}V${sy(x, -r)}`} stroke={AREA} strokeWidth={3} strokeDasharray="4 2" />}
              <circle cx={faceX} cy={sy(x, 0)} r={2.5} fill="var(--text-primary)" />
              {wrong && turn === 1 && (
                <circle
                  cx={faceX + 1.45 * k}
                  cy={middle + 1.45 * k}
                  r={(R - r) * k}
                  fill="var(--math-canvas-bg)"
                  stroke={AXIS}
                  strokeWidth={2}
                  strokeDasharray="4 3"
                />
              )}

              {/* The graph of face areas. */}
              <path d={buildTicks(4, solid.top, 4).map((v) => `M${left} ${ay(v)}H${sx(a + LENGTH)}`).join('')} stroke="var(--math-grid-major)" />
              {(hidden ? [chosen] : slabs).map((i) => {
                const m = slabMiddle(id, n, i);
                const { net, gross } = faceArea(id, m, shape);
                const box = { x: sx(m - dx / 2), width: dx * k, stroke: AREA, strokeWidth: n > 20 ? 0.5 : 1 };
                return (
                  <g key={i}>
                    {gross > net && <rect {...box} y={ay(gross)} height={ay(net) - ay(gross)} fill={`url(#${hatch})`} strokeOpacity={0.5} />}
                    <rect {...box} y={ay(net)} height={base - ay(net)} fill={tint(shade(i))} />
                  </g>
                );
              })}
              {!hidden && <path d={areaLine(a + (chosen + 1) * dx)} stroke={RATE} strokeWidth={2.4} />}
              <rect x={sx(x - dx / 2)} width={dx * k} y={ay(face.net)} height={base - ay(face.net)} stroke={CUT} strokeWidth={2} />
              {id === 'root' && done && turn === 1 && (
                <rect x={left} width={LENGTH * k} y={ay(4 * Math.PI)} height={base - ay(4 * Math.PI)} stroke={CURVE} strokeWidth={1.6} strokeDasharray="5 4" />
              )}
              {wrong && turn === 1 && (
                <path
                  d={slabs.map((i) => {
                    const m = slabMiddle(id, n, i);
                    return `M${sx(m - dx / 2)} ${base}V${ay(wrongArea(m))}h${dx * k}V${base}`;
                  }).join('')}
                  stroke="var(--text-primary)"
                  strokeWidth={1.3}
                  strokeDasharray="3 2"
                />
              )}
              <path d={`M${left} ${graphTop - 4}V${base}H${sx(a + LENGTH) + 4}`} stroke={AXIS} strokeWidth={1.5} />
              <path d={`M${sx(x - dx / 2)} ${base}h${dx * k}`} stroke={DX} strokeWidth={5} />
              <circle cx={sx(x)} cy={base + 10} r={6} fill={CUT} stroke="var(--math-handle-ring)" strokeWidth={2} />

              {!waiting && face.net > 0 && <path d={`M${sx(x + dx / 2)} ${ay(face.net)}h7`} stroke={RATE} strokeWidth={2} />}
              {prompt && (
                <g stroke={AXIS} strokeWidth={2.2} strokeDasharray="6 4">
                  {mark === null
                    ? <path d={`M${sx(prompt.at)} ${base}V${graphTop}`} />
                    : <rect x={sx(prompt.at - dx / 2)} width={dx * k} y={ay(mark)} height={base - ay(mark)} />}
                </g>
              )}

              <g style={{ ...TEXT, ...HALO }} fill="var(--math-axis-label)">
                <text x={4} y={14}>the solid</text>
                <text x={faceX} y={14} textAnchor="middle">face at x = {num(x)}</text>
                <text x={faceX} y={Math.max(30, sy(x, R) - 7)} textAnchor="middle" fill={AREA}>{id === 'ball' ? 'y' : 'R'} = {num(R)}</text>
                {r > 0 && (
                  <text x={faceX - (turn < 1 ? 14 : phone ? 8 : 0)} y={turn < 1 ? sy(x, r / 2) + 4 : sy(x, -R) + 15} textAnchor={turn < 1 ? 'end' : 'middle'} fill={AREA}>
                    r = {num(r)}
                  </text>
                )}
                <text x={left + 6} y={graphTop - 11} fill={RATE}>{phone ? 'A(x)' : 'A(x), area of the face'}</text>
                <g textAnchor="end" dominantBaseline="central">
                  {buildTicks(4, solid.top, 4).map((v) => <text key={v} x={left - 6} y={ay(v)}>{v}</text>)}
                </g>
                <g textAnchor="middle">
                  {buildTicks(a, a + LENGTH, 1).map((v) => <text key={v} x={sx(v)} y={base + 28}>{num(v, 0)}</text>)}
                  {prompt && mark === null && <text x={sx(prompt.at)} y={graphTop + 20}>?</text>}
                </g>
                {prompt && mark !== null && (
                  <text x={markX} y={markLabelY} dominantBaseline="central">{markWord}{num(mark, 1)}</text>
                )}
                {!waiting && face.net > 0 && (
                  <text x={sx(x + dx / 2) + 9} y={ay(face.net)} dominantBaseline="central" fill={RATE}>{num(face.net)}</text>
                )}
                {!waiting && rows.map(([name, value, color], i) => {
                  const y = graphTop + 22 + i * 25 + (i > 1 ? 8 : 0) + (i > 2 ? 8 : 0);
                  return (
                    <g key={name} fill={color}>
                      <text x={rowsX} y={y}>{name}</text>
                      <text x={faceX + (phone ? 2 * k : k)} y={y} textAnchor="end">{value}</text>
                    </g>
                  );
                })}
              </g>
              {!waiting && <path d={`M${rowsX} ${graphTop + 57}H${faceX + (phone ? 2 : 1) * k}`} stroke={AXIS} />}
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: CURVE }} />
            <MathTex tex={solid.outlineTex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: RATE }} />
            {/* A formula would answer the question, and it holds only after the full turn. */}
            {waiting || turn < 1 ? 'A(x), area of the face' : <MathTex tex={solid.areaTex + (id === 'root' && done ? String.raw`=\pi x` : '')} />}
          </span>
          <span>A slab and its bar have the same shade. Each square behind the face has area 1.{id !== 'root' && ' Stripes are removed.'}</span>
        </div>

        <div className="viz-controls-row">
          {waiting
            ? slider('Your mark', mark === null ? 'not placed' : num(mark, 1), mark ?? 7, [0, Math.floor(solid.top), 0.1], placeMark, false)
            : slider('Cut at x', num(x), chosen, [0, n - 1, 1], (i) => move({ x: slabMiddle(id, n, i) }))}
          {id === 'ball'
            ? slider('Round the corners', `${num(round * 100, 0)}%`, round, [0, 1, 0.05], (value) => move({ round: value }))
            : slider('Turn the region', `${num(turn * 360, 0)}°`, turn, [0, 1, 1 / 24], (value) => move({ turn: value }))}
          {slider('Push the slabs', `${num(push * 100, 0)}%`, push, [0, 1, 0.05], (value) => move({ push: value }))}
          {/* Steps of 4 keep a slab centered at x = 1. */}
          {slider('Number of slabs', `${n}`, n, [6, 38, 4], (value) => move({ n: value, x }))}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">A Volume Is the Area Under a Graph of Areas</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>One slab, one bar</span>
            <MathTex tex={String.raw`A(x)\,dx`} />
          </div>
          <div className="readout-row">
            <span>All of them</span>
            <MathTex tex={id === 'ball' ? String.raw`V=\int_{-2}^{2} A(x)\,dx` : String.raw`V=\int_0^4 A(x)\,dx`} />
          </div>
        </div>

        <div className="insight-callout" style={{ whiteSpace: 'pre-line' }} aria-live={playing ? 'off' : 'polite'}>
          {message}
        </div>

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>
            Predict, then check
          </h3>
          <div className="prompt-list">
            {PROMPTS.map((item) => (
              <button
                key={item.title}
                type="button"
                className={`prompt-card ${prompt === item ? 'is-active' : ''}`}
                onClick={() => open(item.solid, item.view, item)}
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

export default VolumesSlicingDisksViz;
