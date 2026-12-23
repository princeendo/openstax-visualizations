import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { clamp } from '../shared/plot';
import { sineHeights } from './math';
import { HALO, KNOB, show } from './style';

/** The wall is the line x = 1, and also θ = 0 on the graph. `unit` is one unit of height in both. */
const WIDE = { w: 760, wall: 300, unit: 235, perRadian: 330, font: 13 };
const TALL = { w: 360, wall: 168, unit: 150, perRadian: 128, font: 12 };
const TOP = 12;
const ROOM = 1.68;
const MIN = 0.04;

interface Props {
  theta: number;
  /** How much of the division by θ is done, from 0 to 1. */
  k: number;
  /** A prediction is pending, so do not announce the ratio. */
  hidden: boolean;
  phone: boolean;
  onTheta: (theta: number) => void;
}

export function SineCircle({ theta, k, hidden, phone, onTheta }: Props) {
  const drag = useRef<{ x: number; y: number; graph: boolean } | null>(null);
  const L = phone ? TALL : WIDE;
  const base = TOP + ROOM * L.unit;
  const height = base + 44;
  const { scale, low, sine, arc, tan } = sineHeights(theta, k);
  const gx = (t: number) => L.wall + t * L.perRadian;
  const gy = (v: number) => base - v * L.unit;
  const radius = scale * L.unit;
  const centre = L.wall - radius;
  const px = L.wall - (1 - Math.cos(theta)) * radius;
  const at = gx(theta);

  const curve = (pick: 'low' | 'sine' | 'arc') =>
    Array.from({ length: 61 }, (_, i) => {
      const t = 0.0001 + i / 60;
      return `${gx(t).toFixed(1)} ${gy(sineHeights(t, k)[pick]).toFixed(1)}`;
    });

  const move = (next: number) => onTheta(clamp(next, MIN, 1));
  const follow = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * L.w;
    const y = ((event.clientY - rect.top) / rect.height) * height;
    if (event.type === 'pointerdown') {
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { x, y, graph: x > L.wall + 8 };
    }
    const from = drag.current;
    if (!from) return;
    if (from.graph) move((x - L.wall) / L.perRadian);
    else if (k === 0) move(Math.atan2(base - y, x - centre));
    // Enlarged, P hardly moves, so use the distance dragged along the rim at its true size.
    else move(theta + ((from.x - x) * Math.sin(theta) + (from.y - y) * Math.cos(theta)) / L.unit);
    drag.current = { ...from, x, y };
  };
  const release = () => { drag.current = null; };
  const onKeyDown = (event: KeyboardEvent) => {
    const by: Record<string, number> = {
      ArrowRight: 0.02, ArrowUp: 0.02, ArrowLeft: -0.02, ArrowDown: -0.02, PageUp: 0.2, PageDown: -0.2, Home: -2, End: 2,
    };
    if (!(event.key in by)) return;
    event.preventDefault();
    move(theta + by[event.key]);
  };

  const text = { fontFamily: 'var(--font-mono)', fontSize: L.font, fontWeight: 700, fill: 'var(--math-axis-label)' };
  const over = k === 1 ? '/θ' : '';
  const partial = k > 0 && k < 1;
  const rim = `M${L.wall} ${base}A${radius} ${radius} 0 0 0 ${px} ${gy(sine)}`;

  return (
    <svg
      className="viz-svg"
      viewBox={`0 0 ${L.w} ${height}`}
      style={{ aspectRatio: `${L.w} / ${height}`, cursor: 'grab' }}
      onPointerDown={follow}
      onPointerMove={follow}
      onPointerUp={release}
      onPointerCancel={release}
      role="group"
      aria-label="An angle in the unit circle, and a graph beside it on the same height scale"
    >
      <clipPath id="sine-circle"><rect width={L.wall + 4} height={base + 1} /></clipPath>
      <g stroke="var(--math-grid-major)">
        <line x1={L.wall} x2={gx(1)} y1={gy(1)} y2={gy(1)} />
        {[0.5, 1].map((t) => <line key={t} x1={gx(t)} x2={gx(t)} y1={TOP} y2={base} />)}
      </g>

      {/* Three nested regions: triangle, sector, triangle to the wall */}
      <g clipPath="url(#sine-circle)">
        <path d={`M${centre} ${gy(scale)}A${radius} ${radius} 0 0 1 ${L.wall} ${base}`} fill="none" stroke="var(--math-curve)" strokeWidth={1.6} strokeOpacity={0.7} />
        <path d={`M${centre} ${base}H${L.wall}V${gy(tan)}Z`} fill="var(--math-tangent)" fillOpacity={0.13} stroke="var(--math-tangent)" strokeOpacity={0.5} />
        <path d={`${rim}L${centre} ${base}Z`} fill="var(--math-parameter)" fillOpacity={0.17} />
        <path d={`M${centre} ${base}H${L.wall}L${px} ${gy(sine)}Z`} fill="var(--math-area)" fillOpacity={0.3} />
        <path d={`M${centre} ${base}L${L.wall} ${gy(arc)}`} stroke="var(--math-axis)" strokeWidth={1.4} strokeDasharray="5 4" />
      </g>
      <line x1={0} x2={gx(1)} y1={base} y2={base} stroke="var(--math-axis)" strokeWidth={1.4} />
      <line x1={L.wall} x2={L.wall} y1={TOP} y2={base} stroke="var(--math-axis)" strokeWidth={1.4} />

      {/* The graph: the sine height between its two bounds */}
      <g fill="none">
        <path d={`M${curve('arc').join('L')}L${curve('low').reverse().join('L')}Z`} fill="var(--math-area)" fillOpacity={0.16} />
        <path d={`M${curve('arc').join('L')}M${curve('low').join('L')}`} stroke="var(--math-axis)" strokeWidth={1.6} strokeDasharray="6 4" />
        <path d={`M${curve('sine').join('L')}`} stroke="var(--math-curve)" strokeWidth="var(--math-curve-width)" />
      </g>

      <g pointerEvents="none" fill="none">
        {/* Level beams carry P, and the bound under it, across the wall to the graph */}
        <path d={`M${px} ${gy(low)}H${at}`} stroke="var(--math-axis)" strokeDasharray="2 4" />
        <path d={`M${px} ${gy(sine)}H${at}`} stroke="var(--math-area)" strokeWidth={1.6} />
        <line x1={at} x2={at} y1={TOP} y2={base} stroke="var(--math-parameter)" strokeWidth={1.5} />
        <path d={`M${px} ${base}V${gy(sine)}M${at} ${base}V${gy(sine)}`} stroke="var(--math-area)" strokeWidth={4} />
        {/* The arc, and the same length laid straight up the wall */}
        <path d={`M${L.wall} ${gy(arc)}V${gy(tan)}`} stroke="var(--math-tangent)" strokeWidth={4} />
        <path d={`M${L.wall} ${base}V${gy(arc)}`} stroke="var(--math-parameter)" strokeWidth={6} strokeOpacity={0.55} />
        <path d={rim} stroke="var(--math-parameter)" strokeWidth={4} />
        {k === 1 && <circle cx={L.wall} cy={gy(1)} r={5.5} fill="var(--math-canvas-bg)" stroke="var(--math-curve)" strokeWidth={2.2} />}
        <circle cx={px} cy={gy(low)} r={3} fill="var(--math-axis)" />
        <circle cx={px} cy={gy(sine)} r={6.5} fill="var(--math-curve)" {...KNOB} />
        <circle cx={at} cy={gy(sine)} r={5.5} fill="var(--math-curve)" {...KNOB} />
      </g>

      <g pointerEvents="none" {...text}>
        {(k === 1 || theta >= 0.1) && <text x={L.wall + 8} y={gy(tan) - 6} fill="var(--math-tangent)" {...HALO}>tan θ{over}</text>}
        <text x={px - 8} y={gy(sine) - 10} textAnchor="end" {...HALO}>P</text>
        <text x={px - 9} y={(base + gy(sine)) / 2} textAnchor="end" fill="var(--math-area)" {...HALO}>sin θ{over}</text>
        {!partial && (
          <>
            <text x={gx(1) + 5} y={gy(1) - 2}>{k ? '1' : 'θ'}</text>
            <text x={gx(1) + 5} y={gy(Math.sin(1)) + 8} fill="var(--math-curve)">sin θ{over}</text>
            <text x={gx(1) + 5} y={gy(Math.cos(1)) + 6}>{k ? 'cos θ' : 'θ cos θ'}</text>
          </>
        )}
        {[0.5, 1].map((t) => <text key={t} x={gx(t)} y={base + 38} textAnchor="middle" fontWeight={400}>{t}</text>)}
        <text x={L.wall} y={base + 38} textAnchor="middle" fontWeight={400}>0</text>
      </g>

      <g
        role="slider" tabIndex={0} aria-label="Angle θ" aria-valuemin={MIN} aria-valuemax={1} aria-valuenow={Number(theta.toFixed(3))}
        aria-valuetext={`θ = ${show(theta)}, sin θ = ${show(Math.sin(theta))}${hidden ? '' : `, sin θ divided by θ = ${(Math.sin(theta) / theta).toFixed(4)}`}`}
        onKeyDown={onKeyDown}
      >
        <circle cx={at} cy={base} r={20} fill="transparent" />
        <circle cx={at} cy={base} r={8} fill="var(--math-parameter)" {...KNOB} />
        <text x={at + (theta > 0.6 ? -13 : 13)} y={base + 19} textAnchor={theta > 0.6 ? 'end' : 'start'} {...text} fill="var(--math-parameter)" {...HALO}>θ = {show(theta)}</text>
      </g>
    </svg>
  );
}
