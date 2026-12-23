import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { clamp } from '../shared/plot';
import { A, B, shadow, waveInputs, type AId, type BId } from './math';
import { HALO, KNOB, show } from './style';

const WIDE = { w: 760, left: 62, right: 14, unit: 80, font: 13 };
const TALL = { w: 360, left: 54, right: 10, unit: 64, font: 12 };
const TOP = 34;
const GAP = 34;
const LANE = 12;
const STEP = 0.02;
/** x never reaches 0, where sin(1/x) has no value. */
const NEAREST = 0.02;

/** Lowest and highest height shown on the A, B and product strips. All use the same scale. */
const RANGES: Record<BId, Array<[number, number]>> = {
  line: [[0, 1.05], [0, 2.4], [0, 2.4]],
  wave: [[-0.1, 1.05], [-1.15, 1.15], [-1.15, 1.15]],
};

interface Props {
  a: AId;
  b: BId;
  /** Where x is in the view, from −1 to 1. */
  place: number;
  half: number;
  /** How much of the multiplication by A is done, from 0 to 1. */
  k: number;
  hidden: boolean;
  phone: boolean;
  onPlace: (place: number) => void;
}

export function FactorStrips({ a, b, place, half, k, hidden, phone, onPlace }: Props) {
  const dragging = useRef(false);
  const L = phone ? TALL : WIDE;
  const plotW = L.w - L.left - L.right;
  const px = (x: number) => L.left + ((x / half + 1) / 2) * plotW;
  const x = place * half;
  const wave = b === 'wave';

  const stretch = (t: number) => 1 - k + k * A[a].f(t);
  const fs = [A[a].f, B[b].f, (t: number) => stretch(t) * B[b].f(t)];
  const values = fs.map((f) => f(x));

  let y = TOP;
  const strips = RANGES[b].map(([low, high], i) => {
    const top = y + GAP;
    y = top + (high - low) * L.unit;
    return { f: fs[i], top, bottom: y, low, high, value: values[i], at: (v: number) => top + (high - v) * L.unit };
  });
  const product = strips[2];
  const height = y + 26;

  const join = (points: number[][]) => `M${points.map(([p, q]) => `${p.toFixed(1)} ${q.toFixed(1)}`).join('L')}`;
  const even = Array.from({ length: 121 }, (_, i) => half * (i / 60 - 1));
  // Closer to 0 than this, one cycle is under 1.5 units wide, so the wave is drawn as a solid block between its bounds.
  const solid = Math.sqrt((1.5 * 2 * half) / (2 * Math.PI * plotW));
  const waveXs = wave ? waveInputs(half, solid) : [];
  const block = [-solid, -solid / 2, 0, solid / 2, solid];

  const move = (next: number, direction: number) =>
    onPlace(Math.abs(next) < NEAREST - 1e-9 ? Math.sign(direction || 1) * NEAREST : clamp(next, -1, 1));
  const follow = (event: PointerEvent<SVGSVGElement>) => {
    if (event.type === 'pointerdown') {
      event.currentTarget.setPointerCapture(event.pointerId);
      dragging.current = true;
    }
    if (!dragging.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const next = ((((event.clientX - rect.left) / rect.width) * L.w - L.left) / plotW) * 2 - 1;
    move(next, next);
  };
  const release = () => { dragging.current = false; };
  const onKeyDown = (event: KeyboardEvent) => {
    const by: Record<string, number> = {
      ArrowRight: STEP, ArrowUp: STEP, ArrowLeft: -STEP, ArrowDown: -STEP, PageUp: 0.2, PageDown: -0.2, Home: -2, End: 2,
    };
    if (!(event.key in by)) return;
    event.preventDefault();
    move(place + by[event.key], by[event.key]);
  };

  const aText = a === 'line' ? `(${A[a].label})` : A[a].label;
  const names = [
    `A = ${A[a].label}`,
    `B = ${B[b].label}`,
    hidden ? 'A × B' : k === 1 ? `A × B = ${aText} ${wave ? B[b].label : `(${B[b].label})`}` : k === 0 ? 'a copy of B' : 'B, partly multiplied by A',
  ];
  const results = [
    show(values[0]),
    show(values[1]),
    hidden ? '' : k === 1 && !phone ? `${show(values[0])} × ${show(values[1])} ≈ ${show(values[2])}` : show(values[2]),
  ];
  const [left, right] = [px(-Math.abs(x)), px(Math.abs(x))];
  const text = { fontFamily: 'var(--font-mono)', fontSize: L.font, fill: 'var(--math-axis-label)' };

  return (
    <svg
      className="viz-svg"
      viewBox={`0 0 ${L.w} ${height}`}
      style={{ aspectRatio: `${L.w} / ${height}`, touchAction: 'pan-y', cursor: 'ew-resize' }}
      onPointerDown={follow}
      onPointerMove={follow}
      onPointerUp={release}
      onPointerCancel={release}
      role="group"
      aria-label="Factor A, factor B and their product on one x-axis, each with its shadow on the y-axis"
    >
      {/* The window around 0, with x at its edge */}
      <rect x={left} width={right - left} y={TOP} height={product.bottom - TOP} fill="var(--math-secant)" fillOpacity={0.1} />

      {strips.map((s, i) => {
        const covered = hidden && i === 2;
        const room = wave && i > 0;
        const bound = i === 1 ? () => 1 : stretch;
        const [low, high] = shadow(s.f, Math.abs(x));
        const barTop = s.at(high) - Math.max(0, 3 - (high - low) * L.unit) / 2;
        const curve = (xs: number[]) => join(xs.map((t) => [px(t), s.at(s.f(t))]));
        const edge = (sign: number) => join(even.map((t) => [px(t), s.at(sign * bound(t))]));
        return (
          <g key={i}>
            <clipPath id={`strip-${i}`}><rect x={L.left} y={s.top} width={plotW} height={s.bottom - s.top} /></clipPath>
            <rect x={L.left} y={s.top} width={plotW} height={s.bottom - s.top} fill="none" stroke="var(--math-grid-major)" />
            {(i === 1 ? [-1, 0, 1, 2] : [-1, -0.5, 0, 0.5, 1, 1.5, 2]).filter((v) => v >= s.low && v <= s.high).map((v) => (
              <g key={v}>
                <line x1={L.left} x2={L.w - L.right} y1={s.at(v)} y2={s.at(v)} stroke={v ? 'var(--math-grid-major)' : 'var(--math-axis)'} />
                <text x={L.left - LANE - 12} y={s.at(v) + 4} textAnchor="end" {...text}>{String(v).replace('-', '−')}</text>
              </g>
            ))}
            <line x1={px(0)} x2={px(0)} y1={s.top} y2={s.bottom} stroke="var(--math-axis)" strokeOpacity={0.5} />

            {covered ? (
              <g>
                <rect x={L.left + 4} y={s.top + 4} width={plotW - 8} height={s.bottom - s.top - 8} rx={8} fill="var(--bg-subtle)" stroke="var(--math-axis)" strokeDasharray="5 4" />
                <text x={px(0)} y={(s.top + s.bottom) / 2 + 16} textAnchor="middle" {...text} fontSize={44} fontWeight={700}>?</text>
              </g>
            ) : (
              <>
                <g clipPath={`url(#strip-${i})`} fill="none">
                  {/* The band from −1 to 1, or the heights of B, cut into slices. Multiplying by A stretches each slice. */}
                  {i > 0 && even.filter((_, j) => j % 5 === 0).map((t) => (
                    <line key={t} x1={px(t)} x2={px(t)} y1={s.at(room ? bound(t) : s.f(t))} y2={s.at(room ? -bound(t) : 0)} stroke="var(--math-area)" strokeOpacity={0.35} />
                  ))}
                  {room && (
                    <>
                      <path d={`${edge(1)}L${edge(-1).slice(1).split('L').reverse().join('L')}Z`} fill="var(--math-area)" fillOpacity={0.14} />
                      {[1, -1].map((sign) => <path key={sign} d={edge(sign)} stroke="var(--math-axis)" strokeWidth={1.6} strokeDasharray="6 4" />)}
                      <line x1={px(x)} x2={px(x)} y1={s.at(bound(x))} y2={s.at(-bound(x))} stroke="var(--math-area)" strokeWidth={12} strokeOpacity={0.3} />
                    </>
                  )}
                  <g stroke="var(--math-curve)" strokeWidth={room ? 2 : 'var(--math-curve-width)'} strokeLinejoin="round">
                    {room ? (
                      <>
                        <path d={curve(waveXs)} />
                        <path d={curve(waveXs.map((t) => -t))} />
                        <path d={`${join(block.map((t) => [px(t), s.at(bound(t))]))}L${join([...block].reverse().map((t) => [px(t), s.at(-bound(t))])).slice(1)}Z`} fill="var(--math-curve)" strokeWidth={1} />
                      </>
                    ) : <path d={curve(even)} />}
                  </g>
                </g>
                {i === 2 && k === 1 && wave && A[a].limit === 0 && (
                  <circle cx={px(0)} cy={s.at(0)} r={5} fill="var(--math-canvas-bg)" stroke="var(--math-curve)" strokeWidth={2.2} />
                )}
                <rect x={L.left - LANE - 5} y={barTop} width={LANE} height={Math.max(3, (high - low) * L.unit)} fill="var(--math-area)" />
              </>
            )}
          </g>
        );
      })}

      {/* x, and the height that each strip has there */}
      <g pointerEvents="none">
        <line x1={px(-x)} x2={px(-x)} y1={TOP} y2={product.bottom} stroke="var(--math-secant)" strokeDasharray="4 4" />
        <line x1={px(x)} x2={px(x)} y1={18} y2={product.bottom} stroke="var(--math-parameter)" strokeWidth={1.5} />
        {strips.map((s, i) => !(hidden && i === 2) && (
          <g key={i}>
            <line x1={px(x)} x2={px(x)} y1={s.at(0)} y2={s.at(s.value)} stroke="var(--math-area)" strokeWidth={4} />
            <circle cx={px(x)} cy={s.at(s.value)} r={5.5} fill="var(--math-curve)" {...KNOB} />
          </g>
        ))}
        {/* After the line at x, so that it does not cross out a minus sign */}
        {strips.map((s, i) => (
          <g key={i}>
            <text x={6} y={s.top - 12} {...text} fontWeight={700} {...HALO}>{names[i]}</text>
            <text x={L.w - L.right} y={s.top - 12} textAnchor="end" {...text} fontWeight={700} fill="var(--math-area)" {...HALO}>{results[i]}</text>
          </g>
        ))}
      </g>
      {(phone ? [-1, 0, 1] : [-1, -2 / 3, -1 / 3, 0, 1 / 3, 2 / 3, 1]).map((t) => (
        <text key={t} x={px(t * half)} y={product.bottom + 17} textAnchor={Math.abs(t) < 1 ? 'middle' : t < 0 ? 'start' : 'end'} {...text}>
          {t ? show(t * half, half < 0.1 ? 2 : 1) : '0'}
        </text>
      ))}
      <text x={6} y={22} {...text} fill="var(--math-area)" fontWeight={700}>shadow</text>

      <g
        role="slider" tabIndex={0} aria-label="Input x, the edge of the window around 0"
        aria-valuemin={-half} aria-valuemax={half} aria-valuenow={Number(x.toFixed(5))}
        aria-valuetext={`x = ${show(x)}, A = ${show(values[0])}, B = ${show(values[1])}${hidden ? '' : `, bottom strip ${show(values[2])}`}`}
        onKeyDown={onKeyDown}
      >
        <circle cx={px(x)} cy={18} r={20} fill="transparent" />
        <circle cx={px(x)} cy={18} r={8} fill="var(--math-parameter)" {...KNOB} />
        <text x={px(x) + (place > 0.5 ? -14 : 14)} y={22} textAnchor={place > 0.5 ? 'end' : 'start'} {...text} fontWeight={700} fill="var(--math-parameter)" {...HALO}>
          x = {show(x)}
        </text>
      </g>
    </svg>
  );
}
