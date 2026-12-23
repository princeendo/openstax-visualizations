import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp } from '../shared/plot';
import { cut, makeBand, paintRate, radiusAt, SOLIDS, spokeEnd, sum, unrollPoint, type Band, type Solid } from './math';

const CURVE = 'var(--math-curve)';
const PAINT = 'var(--math-area)';
const INPUT = 'var(--math-secant)';
const SLANT = 'var(--math-tangent)';
const MOVING = 'var(--math-parameter)';
const GUESS = 'var(--math-axis)';
const LABEL = 'var(--math-axis-label)';
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 5, strokeLinejoin: 'round' } as const;

const PHONE = '(max-width: 640px)';
/**
 * `unit` is the pixel length of 1 in the solid and on the sheets. The longest sheet must fit above the floor.
 * `pair` places the two enlarged triangles: the left end and height of their base line, and their pixel length of 1.
 */
const WIDE = { w: 640, h: 600, left: 46, sheets: 262, unit: { cone: 28.6, ball: 42 }, gap: 60, font: 12.5, pair: { x: 440, y: 330, unit: 54 } };
const TALL = { w: 360, h: 610, left: 34, sheets: 164, unit: { cone: 28.6, ball: 27 }, gap: 34, font: 12, pair: { x: 176, y: 158, unit: 46 } };
const TOP = 46;
const FLOOR_ROOM = 38;
/** How round a circle looks from the side. */
const TILT = 0.16;
/** Pixels of a downward drag that unroll the bands completely. */
const UNROLL_DRAG = 260;

interface View {
  solid: Solid;
  /** One slice of thickness 1 that can move, or the whole solid cut into n slices. */
  one: boolean;
  n: number;
  /** The left end of the moving slice, or the number of the selected slice, from 0. */
  at: number;
  /** 0 while the bands are on the solid, 1 when they are flat sheets. */
  open: number;
  volume: boolean;
  /** The student has made the move that tests the prediction. The explanation waits for this. */
  tried: boolean;
}

const CONE: View = { solid: 'cone', one: false, n: 4, at: 2, open: 0, volume: false, tried: false };
const BALL: View = { solid: 'ball', one: false, n: 4, at: 1, open: 0, volume: false, tried: false };
const ONE: View = { ...BALL, one: true, at: -0.5, open: 1 };

const PROMPTS: Array<{ title: string; text: string; view: View }> = [
  {
    title: 'Will more slices repair it?',
    text: 'Four flat rings find only 80% of the paint on the cone. What will 16 thinner rings find? Decide, then move Slices.',
    view: { ...CONE, open: 1 },
  },
  {
    title: 'Does volume have the same problem?',
    text: 'Now fill the cone with two flat slabs. Will they also stay at 80%? Decide, then press Show volume and add slices.',
    view: { ...CONE, n: 2, at: 1, open: 1 },
  },
  {
    title: 'Which slice has the most crust?',
    text: 'A round loaf is cut into four slices of equal thickness. Click the slice you choose. Then unroll the crusts.',
    view: BALL,
  },
  {
    title: 'And which has the most bread?',
    text: 'You know how the crust is shared. Is the bread inside shared in the same way? Decide, then press Show volume.',
    view: { ...BALL, open: 1 },
  },
  {
    title: 'Slide one slice to the end',
    text: 'The slice stays 1 thick. When its circle gets small, does its paint get less? Drag it to the end of the ball.',
    view: ONE,
  },
];

const num = (value: number, digits = 2) => `${Number(value.toFixed(digits))}`.replace('-', '−');
const pi = (value: number) => (Math.abs(value / Math.PI - 1) < 0.005 ? 'π' : `${num(value / Math.PI)}π`);
const percent = (share: number) => `${num(share * 100, share > 0.99 ? 1 : 0)}%`;
const paintOf = (band: Band) => band.area;
const ringOf = (band: Band) => band.length * (band.x1 - band.x0);
const volumeOf = (band: Band) => band.volume;
const slabOf = (band: Band) => band.slab;

function explain({ solid, one, n, at, open, volume, tried }: View, bands: Band[], band: Band): string {
  const isCone = solid === 'cone';
  if (open === 0) {
    return isCone
      ? 'Each dashed ring is flat and dx wide. The painted band under it is slanted. Unroll the bands and compare.'
      : `${one ? '' : `Slice ${at + 1} is selected. `}The slices near the middle are bigger around. The slices near the ends are steeper. Unroll ${one ? 'the band' : 'them'} to see which matters more.`;
  }
  if (open < 1) {
    return `Each band is cut along ds and laid flat. ${isCone ? 'It is a curved strip, and it then straightens.' : 'A thin band of a ball is nearly a curved strip, which then straightens.'} Its width ds and its area do not change.`;
  }
  if (isCone) {
    const rings = `${n} flat rings find ${pi(sum(bands, ringOf))} of ${pi(sum(bands, paintOf))}`;
    const slabs = percent(sum(bands, slabOf) / sum(bands, volumeOf));
    if (!tried) {
      return volume
        ? `${n} flat rings find 80% of the paint. ${n} flat slabs hold ${slabs} of the volume. Now add slices and watch both numbers.`
        : `${rings}. That is 80%. ${n === 2 ? 'Decide how much of the volume two flat slabs will hold, then press Show volume.' : 'Decide what 16 rings will find, then move Slices.'}`;
    }
    return volume
      ? `The rings stay at 80%, but the slabs hold ${slabs} of the volume. In a thin slab the missing wedge is small compared with the slab. In a thin ring the missing strip is always one quarter of the ring.`
      : `${rings}. A thinner ring is still too narrow: the band is ds wide, and ds is 5/4 of dx at every size.`;
  }
  const size = `is ${num(band.length, 1)} long and ${num(band.ds)} wide`;
  if (one && !tried) return `The sheet ${size}. Move the slice, and watch the length and the width of the sheet.`;
  if (volume) {
    return one
      ? `The paint stays ${pi(band.area)}, but the volume is now ${pi(band.volume)}. The slant repays the small circle on the surface. Inside, nothing repays it.`
      : `Equal crust, unequal bread. Slice ${at + 1} has ${pi(band.area)} of crust and ${pi(band.volume)} of volume. The slant only widens the surface.`;
  }
  return one
    ? `The sheet ${size}, so its area is still ${pi(band.area)}. The two triangles always match each other in shape. When r gets smaller, ds gets longer by the same factor, so 2πr · ds does not change.`
    : `${n === 2 ? 'Both' : `All ${n}`} crusts are equal. Sheet ${at + 1} ${size}, so its area is ${pi(band.area)}. Near the ends the circle is shorter and the slant is wider. “Ball, one slice” shows why they balance.`;
}

export function SurfaceAreaFrustumsViz() {
  const [view, setView] = useState<View>(CONE);
  const [active, setActive] = useState<number | null>(null);
  const [phone, setPhone] = useState(() => window.matchMedia(PHONE).matches);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ y: number; open: number } | 'slice' | null>(null);
  const hatch = `${useId()}hatch`;

  useEffect(() => {
    const query = window.matchMedia(PHONE);
    const update = () => setPhone(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  const { solid, one, n, at, open, volume, tried } = view;
  const L = phone ? TALL : WIDE;
  const unit = L.unit[solid];
  const { from, to, radius } = SOLIDS[solid];
  const isCone = solid === 'cone';
  const flat = open === 1;
  const explained = flat && (tried || (!isCone && !one));
  const change = (next: Partial<View>) => setView((v) => ({ ...v, ...next }));
  const load = (next: View, prompt: number | null = null) => {
    setView(next);
    setActive(prompt);
  };

  const bands = one ? [makeBand(solid, at, at + 1)] : cut(solid, n);
  const picked = one ? 0 : at;
  const band = bands[picked];
  const dx = band.x1 - band.x0;

  const sx = (x: number) => L.left + (x - from) * unit;
  const right = sx(to);
  const axisY = TOP + radius * unit;
  const floor = L.h - FLOOR_ROOM;

  // The graphs stand under the solid on the same x-axis.
  const graphTop = axisY + radius * unit + 38;
  const rows = volume ? 2 : 1;
  const rowGap = 30;
  const rowHeight = (floor - graphTop - rowGap * (rows - 1)) / rows;
  const top = Math.PI * (isCone ? 10 : 5);
  const base = (row: number) => graphTop + rowHeight + row * (rowHeight + rowGap);
  const gy = (row: number, value: number) => base(row) - (value / top) * rowHeight;

  const shade = (i: number) => ({
    fill: PAINT,
    fillOpacity: i === picked ? 0.6 : i % 2 ? 0.34 : 0.2,
    stroke: PAINT,
    strokeWidth: i === picked ? 2 : 0.8,
  });

  // The sheets stand on the floor in the order of the slices.
  const room = L.w - L.sheets - 10;
  const slack = room - unit * sum(bands, (b) => b.ds);
  const gap = Math.min(L.gap, slack / Math.max(1, bands.length - 1));
  let next = L.sheets;
  const sheets = bands.map((b) => {
    const [x, width, height] = [next, b.ds * unit, b.length * unit];
    next += width + gap;
    return { x, y: floor - height, width, height, ring: (b.x1 - b.x0) * unit };
  });
  const sheet = sheets[picked];

  // The cone opens in one piece. The bands of the ball would cover each other, so they leave one after another.
  const lag = isCone ? 0 : 0.5;
  const strips = bands.map((b, i) => {
    const t = clamp(open * (1 + lag * (bands.length - 1)) - lag * (bands.length - 1 - i), 0, 1);
    const leave = Math.min(1, 2 * t);
    const straighten = Math.max(0, 2 * t - 1);
    const mix = (a: number, z: number, share: number) => a + (z - a) * share;
    const slot = [sheets[i].x + sheets[i].width / 2, floor - sheets[i].height / 2];
    // The flat bands of a cone fit around one center, a sector of 216° with the slant 5 as its radius.
    const fan = [L.sheets + room / 2 - 1.7 * unit + (b.length / 2 / Math.PI / b.lean) * unit, (TOP + floor) / 2];
    const target = isCone ? [0, 1].map((k) => mix(fan[k], slot[k], straighten)) : slot;
    const start = [sx((b.x0 + b.x1) / 2), axisY + (b.length / 2 / Math.PI) * unit];
    const edge = (w: number) => Array.from({ length: 61 }, (_, k) => {
      const [right, up, near] = unrollPoint(b, (k / 60 - 0.5) * b.length, w - b.ds / 2, t);
      return [right * unit - near * TILT * (1 - leave) * unit, -up * unit];
    });
    const edges = [0, b.x1 - b.x0, b.ds].map(edge);
    const xs = edges.flat().map(([x]) => x + target[0]);
    const shift = isCone ? 0 : Math.max(0, L.sheets - Math.min(...xs)) + Math.min(0, L.w - 6 - Math.max(...xs));
    const [dx, dy] = [mix(start[0], target[0] + shift, Math.sqrt(leave)), mix(start[1], target[1], leave)];
    return { t, straighten, edges: edges.map((points) => points.map(([x, y]) => [x + dx, y + dy])) };
  });
  const line = (points: number[][]) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`;
  /** The strip between two edges, as small pieces that all turn the same way, so that overlaps stay filled. */
  const ribbon = (a: number[][], b: number[][]) => a.slice(1).map((_, k) => {
    const quad = [a[k], a[k + 1], b[k + 1], b[k]];
    const turn = quad.reduce((total, [x, y], q) => total + x * quad[(q + 1) % 4][1] - y * quad[(q + 1) % 4][0], 0);
    return `${line(turn < 0 ? quad.reverse() : quad)}Z`;
  }).join('');
  const roomInside = sheet.width > 24 && sheet.height > 95;
  const roomForAreas = sheets.every((s) => s.width + gap > (isCone ? 40 : 32));

  const arc = (x: number, r: number, up: boolean) => `A${r * TILT * unit} ${r * unit} 0 0 ${up ? 1 : 0} ${sx(x)} ${axisY + (up ? -r : r) * unit}`;
  const profile = (x0: number, x1: number, side: 1 | -1) =>
    Array.from({ length: 25 }, (_, i) => {
      // Closer points near the ends, where the ball is steep.
      const x = (x0 + x1) / 2 - ((x1 - x0) / 2) * Math.cos((Math.PI * i) / 24);
      return `L${sx(x).toFixed(1)} ${(axisY - side * radiusAt(solid, x) * unit).toFixed(1)}`;
    }).join('');
  /** The painted side between two circles, seen a little from the right. */
  const skin = (x0: number, x1: number) => {
    const [r0, r1] = [radiusAt(solid, x0), radiusAt(solid, x1)];
    return `M${sx(x0)} ${axisY - r0 * unit}${profile(x0, x1, 1)}${r1 ? arc(x1, r1, false) : ''}${profile(x1, x0, -1)}${r0 ? arc(x0, r0, true) : ''}Z`;
  };

  const toX = (px: number) => from + (px - L.left) / unit;
  // Half a unit is far enough to see the sheet change before the reason appears.
  const slide = (value: number) => change({ at: value, tried: tried || Math.abs(value - ONE.at) >= 0.5 });
  const moveSlice = (px: number) => {
    if (one) slide(clamp(Math.round((toX(px) - 0.5) * 20) / 20, from, to - 1));
    else change({ at: clamp(Math.floor(((toX(px) - from) / (to - from)) * n), 0, n - 1) });
  };
  const pointer = (event: PointerEvent) => {
    const rect = svgRef.current!.getBoundingClientRect();
    return { x: ((event.clientX - rect.left) / rect.width) * L.w, y: ((event.clientY - rect.top) / rect.height) * L.h };
  };
  const onDown = (event: PointerEvent<SVGSVGElement>) => {
    const { x, y } = pointer(event);
    event.currentTarget.setPointerCapture(event.pointerId);
    if (x < (right + L.sheets) / 2) {
      drag.current = 'slice';
      moveSlice(x);
      return;
    }
    // A finger that moves down scrolls the page, so touch unrolls with the slider.
    if (event.pointerType !== 'touch') drag.current = { y, open };
    const hit = flat ? sheets.findIndex((s) => x >= s.x - gap / 2 && x <= s.x + s.width + gap / 2) : -1;
    if (hit >= 0 && !one) change({ at: hit });
  };
  const onMove = (event: PointerEvent) => {
    if (!drag.current) return;
    const { x, y } = pointer(event);
    if (drag.current === 'slice') moveSlice(x);
    else change({ open: clamp(drag.current.open + (y - drag.current.y) / UNROLL_DRAG, 0, 1) });
  };
  const onUp = () => {
    if (drag.current && drag.current !== 'slice' && open > 0.9) change({ open: 1 });
    drag.current = null;
  };

  const setCount = (count: number) => change({ n: count, tried: true, at: Math.min(count - 1, Math.floor(((at + 0.5) / n) * count)) });

  const slider = (label: string, value: number, text: string, min: number, max: number, step: number, onChange: (value: number) => void) => (
    <label className="control-field">
      <div className="control-label-row">
        <span>{label}</span>
        <span className="mono-val">{text}</span>
      </div>
      <input className="range-slider" type="range" min={min} max={max} step={step} value={value} aria-valuetext={text} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
  const tab = (label: string, selected: boolean, to: View) => (
    <button type="button" className={`btn btn-sm ${selected ? 'is-selected' : ''}`} aria-pressed={selected} onClick={() => load(to)}>
      {label}
    </button>
  );

  /** One bar for each slice: as wide as the slice, and with the slice's paint or volume as its area. */
  const bars = (row: number, whole: (b: Band) => number, part: (b: Band) => number) =>
    bands.map((b, i) => {
      const width = b.x1 - b.x0;
      const [high, low] = [whole(b) / width, isCone ? part(b) / width : whole(b) / width];
      return (
        <g key={i}>
          <rect x={sx(b.x0)} y={gy(row, low)} width={width * unit} height={base(row) - gy(row, low)} {...shade(i)} />
          {isCone && <rect x={sx(b.x0)} y={gy(row, high)} width={width * unit} height={gy(row, low) - gy(row, high)} fill={`url(#${hatch})`} stroke={PAINT} strokeWidth={0.8} />}
          {isCone && <path d={`M${sx(b.x0)} ${gy(row, low)}h${width * unit}`} stroke={GUESS} strokeWidth={1.6} strokeDasharray="4 3" />}
        </g>
      );
    });
  const rate = (row: number, of: (x: number) => number) => (
    <path d={Array.from({ length: 49 }, (_, i) => from + ((to - from) * i) / 48).map((x, i) => `${i ? 'L' : 'M'}${sx(x)} ${gy(row, of(x))}`).join('')} fill="none" stroke={SLANT} strokeWidth={2.2} />
  );
  const shareText = (row: number, name: string, share: number) => (
    <g fill={LABEL} {...HALO}>
      <text x={L.left + 6} y={base(row) - rowHeight + 20} fontSize={L.font + 5} fontWeight={700}>{percent(share)}</text>
      <text x={L.left + 6} y={base(row) - rowHeight + 36}>{name}</text>
    </g>
  );

  const spoke = spokeEnd(band);
  const low = Math.min(band.r0, band.r1);
  const labelTriangle = dx * unit > 24;
  /** A right triangle with a level base from (x, y) to the right. Both triangles of the pair are drawn this way. */
  const triangle = (x: number, y: number, base: number, rise: number, baseColor: string, slantColor: string) => (
    <>
      <path d={`M${x} ${y}h${base}v${-rise}z`} fill={CURVE} fillOpacity={0.22} stroke={LABEL} strokeWidth={1} />
      <path d={`M${x} ${y}h${base}`} stroke={baseColor} strokeWidth={3} />
      <path d={`M${x} ${y}l${base} ${-rise}`} stroke={slantColor} strokeWidth={3} strokeLinecap="round" />
    </>
  );
  const { pair } = L;
  const spokeX = pair.x + pair.unit + 28;
  const tangentY = (step: number) => axisY - (spoke.r - (step * spoke.x) / spoke.r) * unit;
  const steep = Math.abs(spoke.x) / spoke.r;
  // The moving sheet stands beside the sheet of the middle slice, which does not move.
  const middle = makeBand('ball', -0.5, 0.5);
  const middleX = L.sheets + 2.1 * unit + 26;
  const ticks = Array.from({ length: 5 }, (_, i) => from + i);
  const levels = isCone ? [4, 8] : [2, 4];
  const bold = { fontWeight: 700, ...HALO };

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Solid">
            {tab('Cone', isCone, CONE)}
            {tab('Ball, sliced', !isCone && !one, BALL)}
            {tab('Ball, one slice', one, ONE)}
          </div>
          <button type="button" className={`btn btn-sm ${volume ? 'is-selected' : ''}`} aria-pressed={volume} onClick={() => change({ volume: !volume })}>
            Show volume
          </button>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${L.w} ${L.h}`}
            style={{ aspectRatio: `${L.w} / ${L.h}`, touchAction: 'pan-y' }}
            fontSize={L.font}
            fontFamily="var(--font-sans)"
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            role="img"
            aria-label={`${isCone ? 'A cone' : 'A ball'} ${one ? `with one slice from x = ${num(band.x0)} to ${num(band.x1)}` : `cut into ${n} slices, slice ${at + 1} selected`}. ${flat ? `The band unrolls to a sheet ${num(band.length, 1)} long and ${num(band.ds)} wide with area ${pi(band.area)}.` : 'The bands are not unrolled yet.'}`}
          >
            <defs>
              <pattern id={hatch} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width={1.7} height={5} fill={PAINT} />
              </pattern>
            </defs>

            <g fontWeight={600} fill="var(--text-primary)">
              <text x={L.left - 20} y={17}>{isCone ? 'y = ¾x, turned' : 'Ball, radius 2'}</text>
              <text x={L.sheets} y={17}>{open > 0 && `Unrolled band${one ? '' : 's'}, same scale`}</text>
            </g>

            {/* The solid */}
            <g style={{ cursor: one ? 'grab' : 'pointer' }}>
              <rect x={0} y={0} width={(right + L.sheets) / 2} height={L.h} fill="transparent" />
              <path d={skin(from, to)} fill={CURVE} fillOpacity={0.08} />
              {isCone && <ellipse cx={sx(to)} cy={axisY} rx={radius * TILT * unit} ry={radius * unit} fill={CURVE} fillOpacity={0.12} stroke={CURVE} strokeWidth={1} />}
              {bands.map((b, i) => (
                <path key={i} d={skin(b.x0, b.x1)} {...shade(i)} fillOpacity={shade(i).fillOpacity * (1 - 0.8 * Math.min(1, 2 * strips[i].t))} strokeLinejoin="round" />
              ))}
              <path d={`M${sx(from) - 8} ${axisY}H${right + 14}`} stroke="var(--math-axis)" strokeWidth={1} />
              <path d={`M${sx(from)} ${axisY}${profile(from, to, 1)}`} fill="none" stroke={CURVE} strokeWidth={2.8} />
              <path d={`M${sx(from)} ${axisY}${profile(from, to, -1)}`} fill="none" stroke={CURVE} strokeWidth={1.4} />
            </g>

            <g pointerEvents="none">
              {isCone && bands.map((b, i) => (n <= 8 || i === picked) && [1, -1].map((side) => (
                <path key={`${i}${side}`} d={`M${sx(b.x0)} ${axisY - (side * unit * b.length) / (2 * Math.PI)}H${sx(b.x1)}`} stroke={GUESS} strokeWidth={1.6} strokeDasharray="4 3" />
              )))}
              {/* The two triangles of the enlarged pair, in their places on the ball */}
              {flat && one && (
                <g fill={CURVE} fillOpacity={0.3} strokeWidth={1.6}>
                  <path d={`M${sx(0)} ${axisY}L${sx(spoke.x)} ${axisY - spoke.r * unit}V${axisY}z`} stroke={CURVE} />
                  <path d={`M${sx(spoke.x)} ${axisY}V${axisY - spoke.r * unit}`} stroke={PAINT} strokeWidth={2.4} />
                  <path d={`M${sx(spoke.x - 0.25)} ${tangentY(-0.25)}L${sx(spoke.x + 0.25)} ${tangentY(0.25)}H${sx(spoke.x - 0.25)}z`} stroke={LABEL} strokeWidth={1} />
                </g>
              )}
              <path d={`M${sx(band.x0)} ${axisY - low * unit}H${sx(band.x1)}`} stroke={INPUT} strokeWidth={2.4} />
              {isCone && <path d={`M${sx(band.x1)} ${axisY - low * unit}V${axisY - band.r1 * unit}`} stroke={PAINT} strokeWidth={2.4} />}
              {/* On the ball ds follows the circle, so it is as long as the sheet is wide */}
              <path d={`M${sx(band.x0)} ${axisY - band.r0 * unit}${profile(band.x0, band.x1, 1)}`} fill="none" stroke={SLANT} strokeWidth={3.8} strokeLinecap="round" />
              {labelTriangle && (
                <g textAnchor="middle" {...bold}>
                  <text x={(sx(band.x0) + sx(band.x1)) / 2} y={axisY - low * unit + (low * unit < 14 ? 26 : 14)} fill={INPUT}>dx</text>
                  <text x={isCone ? (sx(band.x0) + sx(band.x1)) / 2 - 12 : sx(spoke.x * 1.13)} y={axisY - (isCone ? ((band.r0 + band.r1) / 2) * unit + 9 : spoke.r * 1.13 * unit - 3)} fill={SLANT}>ds</text>
                  {isCone && <text x={sx(band.x1) + 11} y={axisY - ((band.r0 + band.r1) / 2) * unit + 6} fill={PAINT}>dy</text>}
                </g>
              )}

              {/* The slice and its bar share the x-axis */}
              <path d={[band.x0, band.x1].map((x) => `M${sx(x)} ${axisY + radiusAt(solid, x) * unit}V${base(rows - 1)}`).join('')} stroke={MOVING} strokeWidth={1.3} strokeDasharray="3 4" />

              {/* The graphs */}
              {Array.from({ length: rows }, (_, row) => (
                <g key={row}>
                  {levels.map((k) => (
                    <g key={k}>
                      <path d={`M${L.left} ${gy(row, k * Math.PI)}H${right}`} stroke="var(--math-grid-major)" />
                      <text x={L.left - 5} y={gy(row, k * Math.PI) + 4} textAnchor="end" fontSize={L.font - 1} fill={LABEL}>{k}π</text>
                    </g>
                  ))}
                  <text x={L.left - 20} y={base(row) - rowHeight - 7} fontWeight={600} fill="var(--text-primary)" {...HALO}>{row ? 'Volume per dx' : 'Paint per dx'}</text>
                  {row === 1 ? bars(1, volumeOf, slabOf) : flat && bars(0, paintOf, ringOf)}
                  {row === 1 && one && <rect x={sx(middle.x0)} y={gy(1, middle.volume)} width={unit} height={base(1) - gy(1, middle.volume)} fill="none" stroke={PAINT} strokeDasharray="5 4" />}
                  {row === 1 ? rate(1, (x) => Math.PI * radiusAt(solid, x) ** 2) : flat && (!one || tried) && rate(0, (x) => paintRate(solid, x))}
                  <path d={`M${L.left} ${base(row)}H${right}`} stroke="var(--math-axis)" strokeWidth={1.6} />
                </g>
              ))}
              {isCone && flat && shareText(0, 'in flat rings', sum(bands, ringOf) / sum(bands, paintOf))}
              {isCone && volume && shareText(1, 'in flat slabs', sum(bands, slabOf) / sum(bands, volumeOf))}
              {!flat && <text x={(L.left + right) / 2} y={base(0) - rowHeight / 2} textAnchor="middle" fill={LABEL} {...HALO}>unroll to see</text>}
              <g textAnchor="middle" fontSize={L.font - 1} fill={LABEL}>
                {ticks.map((x) => <text key={x} x={sx(x)} y={floor + 15}>{num(x)}</text>)}
              </g>
              <path d={`M${sx((band.x0 + band.x1) / 2)} ${base(rows - 1) + 20}l6 9h-12z`} fill={MOVING} />
            </g>

            {/* The sheets */}
            <g style={{ cursor: 'ns-resize' }}>
              <rect x={(right + L.sheets) / 2} y={0} width={L.w} height={L.h} fill="transparent" />
              {open === 0 && (
                <text x={L.sheets + room / 2} y={(TOP + floor) / 2} textAnchor="middle" fill={LABEL}>
                  {phone || window.matchMedia('(pointer: coarse)').matches ? 'Move the Unroll slider' : 'Drag down here to unroll'}
                  <tspan x={L.sheets + room / 2} dy={26} fontSize={L.font + 8} fill={PAINT}>↓</tspan>
                </text>
              )}
              {open > 0 && <path d={`M${L.sheets - 8} ${floor}H${L.w - 6}`} stroke="var(--math-axis)" strokeWidth={1.2} opacity={open} />}
              {strips.map(({ t, straighten, edges: [near, ring, far] }, i) => t > 0 && (
                <g key={i} strokeLinejoin="round">
                  <path d={ribbon(near, isCone ? ring : far)} fill={PAINT} fillOpacity={shade(i).fillOpacity} />
                  {isCone && (
                    <>
                      <path d={ribbon(ring, far)} fill={PAINT} fillOpacity={shade(i).fillOpacity * (1 - straighten)} />
                      <path d={ribbon(ring, far)} fill={`url(#${hatch})`} opacity={straighten} />
                      <path d={line(ring)} fill="none" stroke={GUESS} strokeWidth={1.6} strokeDasharray="4 3" opacity={straighten} />
                    </>
                  )}
                  <path d={`${line(near)}L${[...far].reverse().map((p) => p.join(' ')).join('L')}Z`} fill="none" stroke={PAINT} strokeWidth={i === picked ? 1.8 : 0.8} />
                  <path d={line([near[0], far[0]])} stroke={SLANT} strokeWidth={i === picked ? 3.8 : 2} />
                  {flat && (roomForAreas || i === picked) && (
                    <text x={sheets[i].x + sheets[i].width / 2} y={floor + 17} textAnchor="middle" fill={PAINT} {...bold} fontWeight={i === picked ? 700 : 500}>{pi(bands[i].area)}</text>
                  )}
                </g>
              ))}
            </g>
            {flat && one && (
              <g pointerEvents="none" fill={LABEL} textAnchor="middle">
                <rect x={middleX} y={floor - middle.length * unit} width={middle.ds * unit} height={middle.length * unit} fill={PAINT} fillOpacity={0.12} stroke={PAINT} strokeDasharray="5 4" />
                <text x={middleX + (middle.ds * unit) / 2} y={floor + 17}>{pi(middle.area)}</text>
                <text transform={`translate(${middleX + (middle.ds * unit) / 2 + 4} ${floor - (middle.length * unit) / 2}) rotate(-90)`}>slice at the middle</text>
              </g>
            )}
            {flat && one && (
              <g pointerEvents="none" textAnchor="middle" {...bold}>
                <g stroke="none">
                  <text x={pair.x} y={pair.y - 1.73 * pair.unit - 24} textAnchor="start" fill="var(--text-primary)">Two triangles, enlarged</text>
                  <text x={pair.x + pair.unit / 2} y={pair.y + 34} fill={LABEL} fontWeight={500}>slant</text>
                  <text x={spokeX + (spoke.r * pair.unit) / 2} y={pair.y + 34} fill={LABEL} fontWeight={500}>spoke</text>
                  {tried && <text x={pair.x} y={pair.y + 56} textAnchor="start" fill="var(--text-primary)">Same shape: ds/dx = 2/r</text>}
                </g>
                {triangle(pair.x, pair.y, pair.unit, steep * pair.unit, INPUT, SLANT)}
                {triangle(spokeX, pair.y, spoke.r * pair.unit, Math.abs(spoke.x) * pair.unit, PAINT, CURVE)}
                <text x={pair.x + pair.unit / 2} y={pair.y + 16} fill={INPUT}>dx</text>
                <text x={pair.x + pair.unit / 2 - 9} y={pair.y - (steep * pair.unit) / 2 - 8} fill={SLANT}>ds</text>
                <text x={spokeX + (spoke.r * pair.unit) / 2} y={pair.y + 16} fill={PAINT}>r = {num(spoke.r)}</text>
                <text x={spokeX + (spoke.r * pair.unit) / 2 - 9} y={pair.y - (Math.abs(spoke.x) * pair.unit) / 2 - 8} fill={CURVE}>2</text>
              </g>
            )}
            {flat && (
              <g pointerEvents="none">
                {isCone && <path d={`M${sheet.x} ${floor}h${sheet.ring}`} stroke={INPUT} strokeWidth={3.4} />}
                <text x={sheet.x + sheet.width / 2} y={sheet.y - 7} textAnchor="middle" fill={SLANT} {...bold}>ds {num(band.ds)}</text>
                <text transform={`translate(${sheet.x + (roomInside ? (isCone ? sheet.ring : sheet.width) / 2 + 4 : -6)} ${roomInside ? sheet.y + sheet.height / 2 : floor - 4}) rotate(-90)`} textAnchor={roomInside ? 'middle' : 'start'} fill="var(--text-primary)" {...bold}>avg 2πr = {num(band.length, 1)}</text>
              </g>
            )}
          </svg>
        </div>

        <div className="viz-legend">
          {isCone
            ? 'A sheet and its bar have the same shade. The dashed line is a flat ring, dx wide. Hatched is what flat pieces miss. Each sheet is a curved strip made straight, with the same ds and the same area. Its length is 2π times the average radius of the band.'
            : 'A sheet and its bar have the same shade. A band of a ball cannot lie quite flat, but a thin one nearly can. The sheet has exactly the band’s area and its width ds. Its length is 2π times the average radius.'}
        </div>

        <div className="viz-controls-row">
          {slider('Unroll', open, percent(open), 0, 1, 0.02, (value) => change({ open: value }))}
          {one
            ? slider('Move the slice', at, `${num(at)} to ${num(at + 1)}`, from, to - 1, 0.05, slide)
            : slider('Selected slice', at + 1, `${at + 1} of ${n}`, 1, n, 1, (value) => change({ at: value - 1 }))}
          {!one && slider('Slices', n, `n = ${n}`, 2, 16, 1, setCount)}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">
            {!explained ? 'How Much Paint Is on One Band?' : isCone ? 'A Band Is ds Wide, Not dx' : 'On a Ball, Equal Thickness Means Equal Paint'}
          </h2>
        </div>

        {explained && (
          <div className="math-readout-box">
            <div className="readout-row">
              <span>Thin band</span>
              <MathTex tex={String.raw`2\pi f(x)\,ds = 2\pi f(x)\sqrt{1+f'(x)^2}\,dx`} />
            </div>
            <div className="readout-row">
              <span>Its width</span>
              <MathTex tex={isCone ? String.raw`ds = \sqrt{1+(\tfrac34)^2}\,dx = \tfrac54\,dx` : String.raw`ds = \sqrt{1+f'(x)^2}\,dx = \tfrac2r\,dx`} />
            </div>
            <div className="readout-row">
              <span>{one ? 'This slice' : 'All bands'}</span>
              <MathTex tex={isCone ? String.raw`\int_0^4 2\pi\cdot\tfrac34x\cdot\tfrac54\,dx = 15\pi` : String.raw`\int_{${one ? num(band.x0).replace('−', '-') : -2}}^{${one ? num(band.x1).replace('−', '-') : 2}} 2\pi r\cdot\tfrac2r\,dx = ${one ? 4 : 16}\pi`} />
            </div>
          </div>
        )}

        <div className="insight-callout" aria-live="polite">{explain(view, bands, band)}</div>

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>
            Try These Discoveries
          </h3>
          <div className="prompt-list">
            {PROMPTS.map((prompt, i) => (
              <button key={prompt.title} type="button" className={`prompt-card ${active === i ? 'is-active' : ''}`} onClick={() => load(prompt.view, i)}>
                <span className="prompt-title">{i + 1}. {prompt.title}</span>
                <span className="prompt-desc">{prompt.text}</span>
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}

export default SurfaceAreaFrustumsViz;
