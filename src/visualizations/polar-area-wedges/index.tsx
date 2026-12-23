import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import {
  ANGLE_UNIT, buildSlices, directionAt, formatPiUnits, FULL_TURN, maxRadius, POLAR_AREA_PRESETS, radiusAt,
  sampleRepeats, sliceOutline, sliceSpan, sliceSum, staggered, sweptArea, travel, TRIANGLE_FROM, TRIANGLE_TO, unwrapUnit,
  type PolarAreaPresetId, type Slice,
} from './math';

const MIN_SPAN = 4;
const WIDTHS = [4, 2, 1, 0.5];
const PHONE = '(max-width: 640px)';

/** `reach` is the pixel length of the longest radius; `box` holds the angle handles. */
const WIDE = {
  w: 760, h: 440, reach: 178, pole: { x: 172, y: 216 },
  box: { x0: 16, x1: 384, y0: 16, y1: 424 }, clipW: 400, graph: { x: 424, y: 394, w: 304 },
};
const TALL = {
  w: 360, h: 690, reach: 160, pole: { x: 150, y: 176 },
  box: { x0: 16, x1: 344, y0: 16, y1: 336 }, clipW: 360, graph: { x: 26, y: 644, w: 306 },
};

interface View {
  preset: PolarAreaPresetId; alpha: number; beta: number; width: number; at: number;
  /** Carry every slice, and how far they have gone (0 or 1 when a view opens). */
  all: boolean; fan: number;
  /** The interval end whose spoke is shown instead of a selected slice. */
  sweep: 'beta' | null;
}

const PROMPTS: Array<View & { title: string; text: string; pairAt?: number }> = [
  {
    title: '1. Where does the ½ come from?',
    text: 'Move Carry until the arc is straight. Compare the triangle with its dashed box, then take the slice to the graph.',
    preset: 'cardioid', alpha: 0, beta: 48, width: 4, at: 10, all: false, fan: 0, sweep: null,
  },
  {
    title: '2. Predict: twice as long',
    text: 'Slice 1 is twice as long as slice 4, with the same Δθ. Will its bar be twice as tall? Carry both to check.',
    preset: 'cardioid', alpha: 0, beta: 48, width: 4, at: 2, pairAt: 14, all: false, fan: 0, sweep: null,
  },
  {
    title: '3. Predict: slices half as wide',
    text: 'Carry all the slices. Then halve Δθ: will the gap between the inner and outer sums halve, or fall to a quarter?',
    preset: 'cardioid', alpha: 0, beta: 48, width: 4, at: 10, all: true, fan: 0, sweep: null,
  },
  {
    title: '4. Predict: a full turn of the rose',
    text: 'One petal has area π/3, so three have area π. What will the integral give when β reaches 11π/6?',
    preset: 'rose', alpha: -4, beta: 4, width: 1, at: 1, all: true, fan: 1, sweep: 'beta',
  },
  {
    title: '5. Predict: negative r',
    text: 'Past β = 2π/3, r is negative. Will the total go down? Drag β to 4π/3 and watch the spoke.',
    preset: 'limacon', alpha: -16, beta: 16, width: 2, at: 7, all: true, fan: 1, sweep: 'beta',
  },
];

type Drag =
  | { kind: 'edge'; edge: 'alpha' | 'beta'; view: 'plane' | 'graph' }
  | { kind: 'slice'; x: number; y: number; from: number; all: boolean; dx: number; dy: number };

const toPath = (points: Array<[number, number]>) =>
  points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');

/** Appends the multiple of π when the value is one, so landmark areas can be recognised. */
const withPi = (value: number) => {
  const units = value / ANGLE_UNIT;
  const exact = value > 0.01 && Math.abs(units - Math.round(units)) < 1e-3;
  return formatNum(value, 3) + (exact ? ` = ${formatPiUnits(Math.round(units))}` : '');
};

/** The whole turn, read against the prompts that end there. */
const FULL_TURN_NOTE: Partial<Record<PolarAreaPresetId, string>> = {
  rose: 'The integral counted every petal twice: 2π swept, π covered. Stopping at 5π/6 would cover the rose once.',
  limacon: 'The total rose by the area of the loop, because r² is never negative.',
};

const settle = (c: number) => (c < 0.99 ? 0 : 1);

export function PolarAreaWedgesViz() {
  const [presetId, setPresetId] = useState<PolarAreaPresetId>('cardioid');
  const [alpha, setAlpha] = useState(0);
  const [beta, setBeta] = useState(48);
  const [width, setWidth] = useState(4);
  /** Angle (in units) inside the selected slice, so the choice survives a new Δθ, α or β. */
  const [at, setAt] = useState(10);
  /** How far the selected slice has gone, and how far the whole fan has gone. */
  const [carry, setCarry] = useState(0);
  const [fan, setFan] = useState(0);
  const [all, setAll] = useState(false);
  /** Slices left on the graph one at a time. */
  const [landed, setLanded] = useState<number[]>([]);
  const [sweep, setSweep] = useState<'alpha' | 'beta' | null>(null);
  const [prompt, setPrompt] = useState('');
  const [phone, setPhone] = useState(() => window.matchMedia(PHONE).matches);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);

  useEffect(() => {
    const query = window.matchMedia(PHONE);
    const update = () => setPhone(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  // touch-action is only honoured on the svg itself, so a touch that starts on something draggable
  // has to cancel page scrolling here. React's own touch listeners are passive.
  useEffect(() => {
    const svg = svgRef.current!;
    const hold = (event: TouchEvent) => {
      if ((event.target as Element).closest('[data-drag]')) event.preventDefault();
    };
    svg.addEventListener('touchstart', hold, { passive: false });
    return () => svg.removeEventListener('touchstart', hold);
  }, []);

  const L = phone ? TALL : WIDE;
  const preset = POLAR_AREA_PRESETS.find((p) => p.id === presetId)!;
  const last = preset.first + FULL_TURN;
  const from = alpha * ANGLE_UNIT;
  const to = beta * ANGLE_UNIT;

  // One area scale for both views: a wedge and its bar cover the same number of pixels.
  const scale = L.reach / maxRadius(preset);
  const thetaPx = L.graph.w / (2 * Math.PI);
  const heightPx = (scale * scale) / thetaPx;
  const gx = (theta: number) => L.graph.x + (theta - preset.first * ANGLE_UNIT) * thetaPx;
  const gy = (value: number) => L.graph.y - value * heightPx;
  const polar = (r: number, angle: number): [number, number] => [
    L.pole.x + r * scale * Math.cos(angle),
    L.pole.y - r * scale * Math.sin(angle),
  ];

  const slices = useMemo(() => buildSlices(preset, alpha, beta, width), [preset, alpha, beta, width]);
  const repeats = useMemo(() => sampleRepeats(preset, alpha, beta), [preset, alpha, beta]);
  const exact = sweptArea(preset, from, to);
  const innerSum = sliceSum(slices, 'inner');
  const outerSum = sliceSum(slices, 'outer');
  const hasRepeat = repeats.area > 0.0005;

  const indexAt = (unit: number) => {
    const found = slices.findIndex((s) => s.end > unit * ANGLE_UNIT);
    return found < 0 ? slices.length - 1 : found;
  };
  const index = indexAt(at);
  const slice = slices[index];
  const pairAt = PROMPTS.find((p) => p.title === prompt)?.pairAt;
  const pair = pairAt === undefined ? null : indexAt(pairAt);
  const carried = all || sweep ? [] : pair === null ? [index] : [index, pair];
  /** 0 while slice i is a wedge, 1 once it is a bar. */
  const progress = (i: number) => {
    if (all) return staggered(fan, i, slices.length);
    if (i === index || i === pair) return carry;
    return fan === 1 || landed.includes(i) ? 1 : 0;
  };

  const sector = (r: number, start: number, end: number, negative: boolean) => {
    const turn = negative ? Math.PI : 0;
    const [x0, y0] = polar(r, start + turn);
    const [x1, y1] = polar(r, end + turn);
    const px = r * scale;
    return `M${L.pole.x} ${L.pole.y} L${x0} ${y0} A${px} ${px} 0 0 0 ${x1} ${y1} Z`;
  };
  const bar = (r: number, start: number, end: number) =>
    `M${gx(start)} ${gy(0)} V${gy((r * r) / 2)} H${gx(end)} V${gy(0)} Z`;

  /** Both curves over [a, b], split by the sign of r. */
  const curves = (a: number, b: number) => {
    const out = { plane: ['', ''], graph: ['', ''] };
    let previous = -1;
    const steps = Math.ceil((b - a) * 6);
    for (let i = 0; i <= steps; i++) {
      const theta = (a + ((b - a) * i) / steps) * ANGLE_UNIT;
      const r = radiusAt(preset, theta);
      const sign = r < -1e-9 ? 1 : 0;
      const [x, y] = polar(r, theta);
      const pen = sign === previous ? 'L' : 'M';
      out.plane[sign] += `${pen}${x.toFixed(1)} ${y.toFixed(1)} `;
      out.graph[sign] += `${pen}${gx(theta).toFixed(1)} ${gy((r * r) / 2).toFixed(1)} `;
      previous = sign;
    }
    return out;
  };
  const whole = curves(preset.first, last);
  const swept = curves(alpha, beta);

  const phase = carry < TRIANGLE_FROM ? 'wedge' : carry <= TRIANGLE_TO ? 'triangle' : carry < 0.99 ? 'moving' : 'bar';
  const stage = all ? (fan <= 0 ? 'wedges' : fan < 0.99 ? 'moving' : 'bars') : phase;
  // The bars would give the comparison away, so they wait for the slices to land.
  const hideGraph = pair !== null && phase !== 'bar';

  /** A slice of radius r on its way at progress t. */
  const flight = (s: Slice, r: number, t: number) => {
    const move = travel(t);
    const mid = (s.start + s.end) / 2;
    const dTheta = s.end - s.start;
    const start = mid + (s.negative ? Math.PI : 0);
    const direction = start + Math.atan2(Math.cos(start), Math.sin(start)) * move;
    const x = L.pole.x + (gx(mid) - L.pole.x) * move;
    const y = L.pole.y + (L.graph.y - L.pole.y) * move;
    const place = ([u, v]: [number, number]): [number, number] => [
      x + (v * Math.cos(direction) + u * Math.sin(direction)) * scale,
      y + (-v * Math.sin(direction) + u * Math.cos(direction)) * scale,
    ];
    const outline = sliceOutline(r, dTheta, (dTheta * thetaPx) / scale, t);
    return { place, outline, direction, path: `${toPath(outline.map(place))} Z` };
  };

  const setEdge = (edge: 'alpha' | 'beta', unit: number) => {
    setPrompt('');
    setSweep(edge);
    setCarry(settle);
    setFan(settle);
    setLanded([]);
    if (edge === 'alpha') setAlpha(clamp(unit, preset.first, beta - MIN_SPAN));
    else setBeta(clamp(unit, alpha + MIN_SPAN, last));
  };

  const pointer = (event: PointerEvent) => {
    const rect = svgRef.current!.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * L.w,
      y: ((event.clientY - rect.top) / rect.height) * L.h,
    };
  };

  const begin = (event: PointerEvent, next: Drag) => {
    svgRef.current!.setPointerCapture(event.pointerId);
    drag.current = next;
  };

  /** Moves the choice to slice i. Slices already taken to the graph stay there. */
  const select = (i: number, nextCarry: number) => {
    if (i !== index) setLanded((l) => [...l.filter((k) => k !== index && k !== i), ...(phase === 'bar' ? [index] : [])]);
    setAt((slices[i].start + slices[i].end) / 2 / ANGLE_UNIT);
    setCarry(nextCarry);
    setAll(false);
    setSweep(null);
    setPrompt('');
  };

  const grabSlice = (event: PointerEvent, i: number, startCarry: number) => {
    const s = slices[i];
    const center = (s.start + s.end) / 2;
    const [wx, wy] = polar(s.outer * 0.6, center + (s.negative ? Math.PI : 0));
    begin(event, {
      kind: 'slice', ...pointer(event), from: startCarry, all,
      dx: gx(center) - wx, dy: gy(s.outer ** 2 / 4) - wy,
    });
    setSweep(null);
    if (!all && !carried.includes(i)) select(i, startCarry);
  };

  const onPointerMove = (event: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const { x, y } = pointer(event);
    if (d.kind === 'slice') {
      const along = ((x - d.x) * d.dx + (y - d.y) * d.dy) / (d.dx * d.dx + d.dy * d.dy);
      (d.all ? setFan : setCarry)(clamp(d.from + along, 0, 1));
    } else if (d.view === 'graph') {
      setEdge(d.edge, preset.first + Math.round((x - L.graph.x) / thetaPx / ANGLE_UNIT));
    } else if (Math.hypot(x - L.pole.x, y - L.pole.y) > 8) {
      setEdge(d.edge, unwrapUnit(Math.atan2(L.pole.y - y, x - L.pole.x), d.edge === 'alpha' ? alpha : beta));
    }
  };

  const endDrag = () => {
    // Settle a slice dropped almost on its bar or its wedge.
    if (drag.current?.kind === 'slice') (drag.current.all ? setFan : setCarry)((c) => (c > 0.88 ? 1 : c < 0.08 ? 0 : c));
    drag.current = null;
  };

  const onEdgeKey = (event: KeyboardEvent, edge: 'alpha' | 'beta') => {
    const value = edge === 'alpha' ? alpha : beta;
    const next: Record<string, number> = {
      ArrowRight: value + 1, ArrowUp: value + 1, ArrowLeft: value - 1, ArrowDown: value - 1,
      PageUp: value + 4, PageDown: value - 4, Home: preset.first, End: last,
    };
    if (!(event.key in next)) return;
    event.preventDefault();
    setEdge(edge, next[event.key]);
  };

  const load = (next: View, title = '') => {
    setPresetId(next.preset);
    setAlpha(next.alpha);
    setBeta(next.beta);
    setWidth(next.width);
    setAt(next.at);
    setAll(next.all);
    setFan(next.fan);
    setCarry(next.fan);
    setLanded([]);
    setSweep(next.sweep);
    setPrompt(title);
  };

  /** Where the ray at this angle leaves the plane's box. */
  const rayEnd = (angle: number, inset: number): [number, number] => {
    const [c, s] = [Math.cos(angle), -Math.sin(angle)];
    const tx = Math.abs(c) < 1e-9 ? Infinity : ((c > 0 ? L.box.x1 : L.box.x0) - L.pole.x) / c;
    const ty = Math.abs(s) < 1e-9 ? Infinity : ((s > 0 ? L.box.y1 : L.box.y0) - L.pole.y) / s;
    const t = Math.min(tx, ty) - inset;
    return [L.pole.x + c * t, L.pole.y + s * t];
  };

  const edges = [
    { edge: 'alpha' as const, symbol: 'α', name: 'Start angle α', unit: alpha, inset: 27, min: preset.first, max: beta - MIN_SPAN },
    { edge: 'beta' as const, symbol: 'β', name: 'End angle β', unit: beta, inset: 0, min: alpha + MIN_SPAN, max: last },
  ];

  const radiusName = slice.negative ? '|r|' : 'r';
  const height = formatNum(slice.outer ** 2 / 2, 3);
  const span = formatPiUnits(sliceSpan(slice));
  const cut = sliceSpan(slice) < width;
  const cutNote = cut ? `This end slice is cut short: it spans ${span}, not ${formatPiUnits(width)}. ` : '';
  const timesSpan = cut ? ` · ${span}` : 'Δθ';
  const sliceArea = formatNum(0.5 * slice.outer ** 2 * (slice.end - slice.start), 3);
  const oneNote = {
    wedge: `${cutNote}Slice ${index + 1} is a wedge of radius ${formatNum(slice.outer, 2)}. Drag it toward the graph, or use the slider.`,
    triangle: `${cutNote}With its arc straightened, the slice is a triangle: height ${radiusName}, base ${radiusName}${timesSpan}. It fills half of the dashed box, so its area is ½ · ${radiusName} · ${radiusName}${timesSpan} = ½r²${timesSpan}.`,
    moving: `The shape is changing. Its area is not: ${sliceArea} all the way.`,
    bar: cut
      ? `${cutNote}Its bar has that width and height ½r² = ${height}. The area is still ${height} × ${span} = ${sliceArea}.`
      : `Now it is a bar of width Δθ and height ½r² = ${height}. The area is still ${sliceArea}. Carry another, or choose All slices.`,
  }[phase];
  const pairNote = phase === 'bar'
    ? 'The heights are 2 and 0.5: four times, not twice. Slice 1 has twice the height r and twice the base rΔθ, so r counts twice.'
    : 'Both slices have the same angle Δθ. Slice 1 has twice the r. Predict the two bar heights, then carry the slices.';
  const allNote = fan <= 0
    ? `The region is cut into ${slices.length} wedges. Drag any of them, or use the slider, to carry them all.`
    : fan < 0.99
      ? 'Each wedge keeps its area as it lands at its own θ.'
      : prompt === PROMPTS[2].title && width < 4
        ? 'Halving Δθ halves the gap. The pale pieces become half as wide, but stacked together they still span the same total height.'
        : 'The whole region is now a row of bars. Its area is the area under ½r², an ordinary integral in θ.';

  // The spoke at the interval end being moved.
  const sweepUnit = sweep === 'alpha' ? alpha : beta;
  const sweepAngle = sweepUnit * ANGLE_UNIT;
  const sweepR = radiusAt(preset, sweepAngle);
  const sweepBack = sweepR < -1e-9;
  const sweepColor = sweepBack ? 'var(--math-tangent)' : 'var(--math-secant)';
  const [spokeX, spokeY] = polar(sweepR, sweepAngle);
  const sweepAt = `At ${sweep === 'alpha' ? 'α' : 'β'} = ${formatPiUnits(sweepUnit)}, r = `;
  const sweepHeight = sweepR ** 2 < 0.01 ? '≈ 0' : `= ${formatNum(sweepR ** 2 / 2, 2)}`;
  const sweepNote = sweepAt + (Math.abs(sweepR) < 1e-9
    ? '0. The spoke has no length and the bar has no height.'
    : sweepBack
      ? `−${formatNum(-sweepR, 2)}. The spoke is drawn backward through the pole, so area is swept on the opposite side. The bar height there is ½r² ${sweepHeight}, still positive.`
      : `${formatNum(sweepR, 2)}. The spoke points along the ray. The bar height there is ½r² ${sweepHeight}.`);
  const turnNote = beta - alpha === FULL_TURN ? FULL_TURN_NOTE[presetId] : undefined;
  const note = sweep ? turnNote ?? sweepNote : all ? allNote : pair !== null ? pairNote : oneNote;

  const label = { fontSize: 13, fontFamily: 'var(--font-mono)', fill: 'var(--math-axis-label)' };
  const halo = { ...label, fontSize: 15, fontWeight: 700, textAnchor: 'middle' as const, paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 5 };

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Curve">
            {POLAR_AREA_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`btn btn-sm ${presetId === p.id ? 'is-selected' : ''}`}
                aria-pressed={presetId === p.id}
                onClick={() => load({ preset: p.id, alpha: p.alpha, beta: p.beta, width: { cardioid: 4, rose: 1, limacon: 2 }[p.id], at: p.id === 'rose' ? 1 : 10, all, fan: 0, sweep: null })}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${L.w} ${L.h}`}
            style={{ aspectRatio: `${L.w} / ${L.h}`, touchAction: 'pan-y' }}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            role="group"
            aria-label="Polar region cut into wedges, and the same wedges as bars under one half r squared"
          >
            <defs>
              <pattern id="polar-area-repeat" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="7" stroke="var(--text-primary)" strokeWidth="2.2" strokeOpacity="0.55" />
              </pattern>
              <clipPath id="polar-area-plane">
                <rect width={L.clipW} height={L.box.y1 + 16} />
              </clipPath>
            </defs>

            {/* Polar grid */}
            <g clipPath="url(#polar-area-plane)" fill="none" stroke="var(--math-grid-major)">
              {Array.from({ length: maxRadius(preset) }, (_, i) => (
                <circle key={i} cx={L.pole.x} cy={L.pole.y} r={(i + 1) * scale} />
              ))}
              <path d={`M0 ${L.pole.y} H${L.clipW} M${L.pole.x} 0 V${L.box.y1 + (phone ? -2 : 16)}`} stroke="var(--math-axis)" strokeOpacity={0.6} />
            </g>

            {/* Graph axes */}
            {Array.from({ length: Math.floor(maxRadius(preset) ** 2 / 2) }, (_, i) => i + 1).map((v) => (
              <g key={v}>
                <line x1={L.graph.x} x2={L.graph.x + L.graph.w} y1={gy(v)} y2={gy(v)} stroke="var(--math-grid-major)" />
                <text x={L.graph.x - 6} y={gy(v) + 4} textAnchor="end" {...label}>{v}</text>
              </g>
            ))}
            <path
              d={`M${L.graph.x} ${gy(maxRadius(preset) ** 2 / 2) - 8} V${L.graph.y} H${L.graph.x + L.graph.w}`}
              fill="none"
              stroke="var(--math-axis)"
              strokeWidth={1.4}
            />
            <text x={L.graph.x + L.graph.w / 2} y={gy(maxRadius(preset) ** 2 / 2) - 32} textAnchor="middle" {...label} fontSize={14} paintOrder="stroke" stroke="var(--math-canvas-bg)" strokeWidth={6}>
              {hideGraph ? 'height of each bar: ?' : 'height ½r² at each θ'}
            </text>
            {Array.from({ length: 7 }, (_, i) => preset.first + i * 8).map((unit) => (
              <text key={unit} x={gx(unit * ANGLE_UNIT)} y={L.graph.y + 37} textAnchor="middle" {...label}>
                {formatPiUnits(unit)}
              </text>
            ))}

            {/* Slices: strong up to the inner radius, pale out to the outer radius. The fill travels; an outline stays. */}
            {slices.map((s, i) => {
              const t = progress(i);
              return (
                <g key={i} data-drag style={{ cursor: 'grab' }} fill="var(--math-curve)" stroke="var(--math-curve)" strokeOpacity={0.55} strokeWidth={width < 1 ? 0.4 : 1}>
                  {(['plane', 'graph'] as const).map((view) => {
                    if (view === 'graph' && hideGraph) return null;
                    const shape = (radius: number) =>
                      view === 'plane' ? sector(radius, s.start, s.end, s.negative) : bar(radius, s.start, s.end);
                    const filled = view === 'plane' ? sweep !== null || t <= 0 : t >= 0.99;
                    const start = all ? fan : carried.includes(i) ? carry : view === 'graph' ? t : 0;
                    return (
                      <g key={view} onPointerDown={(e) => grabSlice(e, i, start)}>
                        <path d={shape(s.outer)} fillOpacity={filled ? 0.13 : 0} strokeDasharray="3 3" />
                        <path d={shape(s.inner)} fillOpacity={filled ? 0.27 : 0} strokeOpacity={filled ? 0.55 : 0} />
                      </g>
                    );
                  })}
                </g>
              );
            })}

            {/* Ground covered a second time, hatched wherever the fill is */}
            {hasRepeat && (
              <g fill="url(#polar-area-repeat)" pointerEvents="none">
                {(sweep || !all || fan <= 0) && <path d={toPath(repeats.samples.map((p) => polar(p.repeat, directionAt(preset, p.theta))))} />}
                {fan >= 0.99 && (
                  <path
                    d={`M${gx(from)} ${gy(0)} ${toPath(repeats.samples.map((p) => [gx(p.theta), gy(p.repeat ** 2 / 2)])).replace('M', 'L')} L${gx(to)} ${gy(0)} Z`}
                  />
                )}
              </g>
            )}

            {/* r(θ) in the plane and ½r² on the graph; dashed red where r is negative */}
            <g fill="none" pointerEvents="none">
              {(['plane', 'graph'] as const).map((view) => (
                <g key={view} visibility={view === 'graph' && hideGraph ? 'hidden' : undefined}>
                  <path d={whole[view].join(' ')} stroke="var(--text-muted)" strokeOpacity={0.45} strokeWidth={1.4} />
                  <path d={swept[view][0]} stroke="var(--math-curve)" strokeWidth={2.8} strokeLinejoin="round" />
                  <path d={swept[view][1]} stroke="var(--math-tangent)" strokeWidth={3} strokeDasharray="7 3" />
                </g>
              ))}
            </g>

            {/* All slices in flight */}
            {all && slices.map((s, i) => {
              const t = progress(i);
              return t > 0 && t < 0.99 && (
                <g key={i} data-drag style={{ cursor: 'grab' }} fill="var(--math-curve)" stroke="var(--math-curve)" strokeWidth={width < 1 ? 0.5 : 1.2} onPointerDown={(e) => grabSlice(e, i, fan)}>
                  <path d={flight(s, s.outer, t).path} fillOpacity={0.2} />
                  <path d={flight(s, s.inner, t).path} fillOpacity={0.35} strokeOpacity={0.4} />
                </g>
              );
            })}

            {/* The selected slice, or the two being compared */}
            {carried.map((i) => {
              const s = slices[i];
              const { place, outline, direction, path } = flight(s, s.outer, carry);
              const top = Math.max(...outline.map(([, v]) => v));
              const half = Math.max(...outline.map(([u]) => u));
              const topEdge = outline.length > 4 ? outline.slice(1) : outline.slice(1, 3);
              const isBar = phase === 'bar';
              const color = isBar ? 'var(--text-primary)' : s.negative ? 'var(--math-tangent)' : 'var(--math-secant)';
              const edgeColor = isBar ? 'var(--text-primary)' : 'var(--math-area)';
              const name = s.negative ? '|r|' : 'r';
              const paired = pair !== null;
              // Labels sit beside the height line, or outside the slice when it is too thin to hold one, and clear of the α and β knobs.
              const room = half * 0.56 * scale;
              const leftSide = gx(s.end) > L.graph.x + L.graph.w * 0.85;
              const [rx, ry] = isBar
                ? place([(leftSide ? -1 : 1) * (half + 7 / scale), Math.max(top * 0.56, 30 / scale)])
                : place([(room > 24 ? 16 : room + (paired ? 28 : 17)) / scale, top * 0.56]);
              const [tx, ty] = paired && !isBar
                ? place([-half, top + 20 / scale])
                : place([0, top + (17 + 14 * Math.abs(Math.cos(direction))) / scale]);
              return (
                <g key={i} data-drag style={{ cursor: 'grab' }} onPointerDown={(e) => grabSlice(e, i, carry)}>
                  <g fill="none" stroke="var(--text-primary)" strokeWidth={1.8} pointerEvents="none">
                    {!hideGraph && <path d={bar(s.outer, s.start, s.end)} />}
                    <path d={sector(s.outer, s.start, s.end, s.negative)} />
                  </g>
                  {phase === 'triangle' && !paired && (
                    <path
                      d={`${toPath(([[-half, 0], [-half, top], [half, top], [half, 0]] as Array<[number, number]>).map(place))} Z`}
                      fill="var(--math-canvas-bg)"
                      fillOpacity={0.6}
                      stroke="var(--text-primary)"
                      strokeWidth={1.6}
                      strokeDasharray="6 4"
                    />
                  )}
                  <path d={path} fill="var(--math-curve)" fillOpacity={0.5} stroke="var(--text-primary)" strokeWidth={2} />
                  {!isBar && <path d={toPath([place([0, 0]), place([0, top])])} stroke={color} strokeWidth={3} />}
                  <path d={toPath(topEdge.map(place))} fill="none" stroke={edgeColor} strokeWidth={4} />
                  {phase !== 'moving' && (
                    <g pointerEvents="none">
                      <text x={rx} y={ry + 5} {...halo} textAnchor={isBar ? (leftSide ? 'end' : 'start') : 'middle'} fill={color}>
                        {isBar ? '½r²' : name}{paired && ` = ${Number((isBar ? s.outer ** 2 / 2 : s.outer).toFixed(2))}`}
                      </text>
                      <text x={tx} y={ty + 5} {...halo} fill={edgeColor}>
                        {!isBar && name}{sliceSpan(s) === width ? 'Δθ' : `${isBar ? '' : ' · '}${formatPiUnits(sliceSpan(s))}`}{paired && !isBar && ` = ${formatPiUnits(s.outer * width)}`}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Interval ends: both rays first, so neither crosses the other's letter */}
            {edges.map(({ edge, unit, inset }) => {
              const [x, y] = rayEnd(unit * ANGLE_UNIT, inset);
              return (
                <path
                  key={edge}
                  d={`M${L.pole.x} ${L.pole.y} L${x} ${y} M${gx(unit * ANGLE_UNIT)} ${L.graph.y} V${gy(maxRadius(preset) ** 2 / 2)}`}
                  stroke="var(--text-secondary)"
                  strokeWidth={1.6}
                  strokeDasharray="5 4"
                  pointerEvents="none"
                />
              );
            })}
            {edges.map(({ edge, symbol, name, unit, inset, min, max }) => {
              const [x, y] = rayEnd(unit * ANGLE_UNIT, inset);
              const x2 = gx(unit * ANGLE_UNIT);
              const knob = (kx: number, ky: number) => (
                <>
                  <circle cx={kx} cy={ky} r={20} fill="transparent" />
                  <circle cx={kx} cy={ky} r={11.5} fill="var(--text-primary)" stroke="var(--math-handle-ring)" strokeWidth={2} />
                  <text x={kx} y={ky + 4.5} textAnchor="middle" {...label} fontWeight={700} fill="var(--math-handle-label)">{symbol}</text>
                </>
              );
              return (
                <g key={edge} data-drag style={{ cursor: 'grab' }}>
                  <g aria-hidden="true" onPointerDown={(e) => begin(e, { kind: 'edge', edge, view: 'plane' })}>
                    {knob(x, y)}
                  </g>
                  <g
                    role="slider"
                    tabIndex={0}
                    aria-label={name}
                    aria-valuemin={min}
                    aria-valuemax={max}
                    aria-valuenow={unit}
                    aria-valuetext={formatPiUnits(unit)}
                    onPointerDown={(e) => begin(e, { kind: 'edge', edge, view: 'graph' })}
                    onKeyDown={(e) => onEdgeKey(e, edge)}
                  >
                    {knob(x2, L.graph.y)}
                  </g>
                </g>
              );
            })}

            {/* Spoke at the end being moved, and the height it gives on the graph */}
            {sweep && (
              <g pointerEvents="none" strokeWidth={3.5}>
                <path d={`M${L.pole.x} ${L.pole.y} L${spokeX} ${spokeY}`} stroke={sweepColor} strokeDasharray={sweepBack ? '7 4' : undefined} />
                <circle cx={spokeX} cy={spokeY} r={5.5} fill={sweepColor} stroke="var(--math-handle-ring)" strokeWidth={1.5} />
                <path d={`M${gx(sweepAngle)} ${gy(0) - 12} V${Math.min(gy(0) - 12, gy(sweepR ** 2 / 2))}`} stroke="var(--text-primary)" />
                {sweepR ** 2 / 2 * heightPx > 14 && (
                  <circle cx={gx(sweepAngle)} cy={gy(sweepR ** 2 / 2)} r={5.5} fill="var(--text-primary)" stroke="var(--math-handle-ring)" strokeWidth={1.5} />
                )}
              </g>
            )}
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={preset.formulaTex} />
          </span>
          {preset.b > preset.a && (
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: 'repeating-linear-gradient(90deg, var(--math-tangent) 0 5px, transparent 5px 8px)' }} />
              r negative, drawn backward
            </span>
          )}
          <span className="legend-item">Strong fill: inner slices. Faint: what outer slices add.</span>
          {hasRepeat && (
            <span className="legend-item">
              <svg width="18" height="12" aria-hidden="true"><rect width="18" height="12" fill="url(#polar-area-repeat)" stroke="var(--text-primary)" /></svg>
              Swept again
            </span>
          )}
          <span className="legend-item">Equal areas look equal in both views.</span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Finer slices: Δθ</span>
              <span className="mono-val">{formatPiUnits(width)}</span>
            </div>
            <input className="range-slider" type="range" min={0} max={3} step={1} value={WIDTHS.indexOf(width)} aria-valuetext={formatPiUnits(width)} onChange={(e) => {
              setWidth(WIDTHS[Number(e.target.value)]);
              setLanded([]);
              if (pair !== null) setPrompt('');
            }} />
          </label>
          <label className="control-field">
            <div className="control-label-row">
              <span>Selected slice</span>
              <span className="mono-val">{all ? `all ${slices.length}` : `${index + 1} of ${slices.length}`}</span>
            </div>
            <input className="range-slider" type="range" min={1} max={slices.length} step={1} value={index + 1} onChange={(e) => {
              const i = Number(e.target.value) - 1;
              select(i, landed.includes(i) || fan === 1 ? 1 : 0);
            }} />
          </label>
          <div className="control-field">
            <label className="control-field">
              <div className="control-label-row">
                <span>Carry to graph</span>
                <span className="mono-val">{stage}</span>
              </div>
              <input
                className="range-slider"
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={all ? fan : carry}
                aria-valuetext={stage}
                onChange={(e) => {
                  setSweep(null);
                  (all ? setFan : setCarry)(Number(e.target.value));
                }}
              />
            </label>
            <div className="preset-pills" role="group" aria-label="Slices to carry">
              {[false, true].map((choice) => (
                <button
                  key={String(choice)}
                  type="button"
                  className={`btn btn-sm ${all === choice ? 'is-selected' : ''}`}
                  aria-pressed={all === choice}
                  onClick={() => {
                    setAll(choice);
                    setFan(settle);
                    setCarry(settle(fan));
                    setLanded([]);
                    setSweep(null);
                    setPrompt('');
                  }}
                >
                  {choice ? 'All slices' : 'One slice'}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Every wedge is a bar</h2>
        </div>

        <div className="insight-callout">{note}</div>

        <div className="math-readout-box">
          {/* A second sweep is about swept against covered; the slice sums would match those totals by accident. */}
          {!hasRepeat && (
            <div className="readout-row">
              <span>Inner slices</span>
              <span className="mono-val">{formatNum(innerSum, 3)}</span>
            </div>
          )}
          <div className="readout-row">
            <span>Area swept</span>
            <MathTex tex={String.raw`\int_{${formatPiUnits(alpha)}}^{${formatPiUnits(beta)}} \tfrac12 r^2\,d\theta = ${withPi(exact)}`} />
          </div>
          {hasRepeat ? (
            <>
              <div className="readout-row">
                <span>Swept again (hatched)</span>
                <span className="mono-val">{withPi(repeats.area)}</span>
              </div>
              <div className="readout-row">
                <span>Region itself</span>
                <span className="mono-val">{withPi(exact - repeats.area)}</span>
              </div>
            </>
          ) : (
            <>
              <div className="readout-row">
                <span>Outer slices</span>
                <span className="mono-val">{formatNum(outerSum, 3)}</span>
              </div>
              <div className="readout-row">
                <span>Gap, outer − inner</span>
                <span className="mono-val">{formatNum(outerSum - innerSum, 3)}</span>
              </div>
            </>
          )}
        </div>

        <div className="prompt-list">
          {PROMPTS.map((p) => (
            <button key={p.title} type="button" className={`prompt-card ${prompt === p.title ? 'is-active' : ''}`} onClick={() => load(p, p.title)}>
              <span className="prompt-title">{p.title}</span>
              <span className="prompt-desc">{p.text}</span>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}

export default PolarAreaWedgesViz;
