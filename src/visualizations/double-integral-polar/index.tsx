import { useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import {
  computePolarGrid,
  getPolarSectorPreset,
  POLAR_INTEGRANDS,
  POLAR_SECTOR_PRESETS,
  unwrapAngleInSector,
  type PolarIntegrandId,
  type PolarPatch,
  type PolarSectorPresetId,
} from './math';

const pin = 'var(--math-secant)',
  moving = 'var(--math-parameter)',
  area = 'var(--math-area)',
  ink = 'var(--math-axis-label)',
  curve = 'var(--math-curve)';
const btn = (selected: boolean) => 'btn btn-sm ' + (selected ? 'is-selected' : '');
const fmt = (v: number) => formatNum(v, 3);

// All grids have at least four angular divisions, so each arc is short.
function wedge(p: PolarPatch, x: number, y: number, k: number, theta = p.tMid) {
  const a = theta - p.dTheta / 2,
    b = theta + p.dTheta / 2;
  const point = (r: number, t: number) =>
    [x + k * r * Math.cos(t), y - k * r * Math.sin(t)].join(',');
  const arc = (r: number) => point(r, a) + ' A' + [k * r, k * r, 0, 0, 0, point(r, b)].join(' ');
  const back =
    p.r0 === 0
      ? ' L' + point(0, a)
      : ' L' + point(p.r0, b) + ' A' + [k * p.r0, k * p.r0, 0, 0, 1, point(p.r0, a)].join(' ');
  return { outline: 'M' + arc(p.r1) + back + 'Z', middle: 'M' + arc(p.rMid) };
}

export function DoubleIntegralPolarViz() {
  const [preset, setPreset] = useState<PolarSectorPresetId>('annular-sector');
  const [f, setF] = useState<PolarIntegrandId>('one');
  const [nr, setNr] = useState(5),
    [nt, setNt] = useState(8);
  const [ring, setRing] = useState(3),
    [sector, setSector] = useState(2);
  const [fixed, setFixed] = useState([0, 2]);
  const meta = getPolarSectorPreset(preset),
    grid = computePolarGrid(preset, f, nr, nt);
  const { rMin, rMax, tMin, tMax } = meta;
  const get = (i: number, j: number) =>
    grid.patches[Math.min(nr - 1, i) * nt + Math.min(nt - 1, j)];
  const selected = get(ring, sector),
    pinned = get(fixed[0], fixed[1]);
  const pair = [pinned, selected],
    ratio = selected.rMid / pinned.rMid;
  const full = preset === 'full-ring',
    cx = full ? 195 : 180,
    cy = full ? 126 : 201,
    k = (full ? 110 : 182) / rMax;
  const bottom = full ? 252 : 222;
  const half = grid.dTheta / 2;
  const zoom = Math.min(76 / (rMax * Math.sin(half)), 52 / (grid.dr + rMax * (1 - Math.cos(half))));
  function move(e: PointerEvent<SVGSVGElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      e.currentTarget.getScreenCTM()!.inverse(),
    );
    const x = p.x - cx,
      y = cy - p.y;
    const angle = unwrapAngleInSector(Math.atan2(y, x), tMin, tMax);
    setRing(clamp(Math.floor((Math.hypot(x, y) / k - rMin) / grid.dr), 0, nr - 1));
    setSector(clamp(Math.floor((angle - tMin) / grid.dTheta), 0, nt - 1));
  }
  const ranges = [
    {
      name: 'Active ring',
      value: selected.rIdx + 1,
      min: 1,
      max: nr,
      set: (v: number) => setRing(v - 1),
    },
    {
      name: 'Active sector',
      value: selected.thetaIdx + 1,
      min: 1,
      max: nt,
      set: (v: number) => setSector(v - 1),
    },
    { name: 'Rings', value: nr, min: 3, max: 8, set: setNr },
    { name: 'Sectors', value: nt, min: 4, max: 14, set: setNt },
  ];
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {POLAR_SECTOR_PRESETS.map((q, i) => (
            <button
              className={btn(q.id === preset)}
              aria-pressed={q.id === preset}
              key={q.id}
              onClick={() => {
                setPreset(q.id);
                setFixed([0, 1]);
                setRing(nr - 1);
                setSector(1);
              }}
            >
              {['Annular sector', 'Origin wedge', 'Full annulus'][i]}
            </button>
          ))}
        </div>
        <p>Drag outward from the pinned cell. With Δr and Δθ fixed, will the area stay the same?</p>
        <div className="preset-pills">
          <button
            className="btn btn-sm"
            onClick={() => setFixed([selected.rIdx, selected.thetaIdx])}
          >
            Pin active cell
          </button>
          <button
            className="btn btn-sm"
            onClick={() => {
              setFixed([0, selected.thetaIdx]);
              setRing(nr - 1);
            }}
          >
            Inner vs outer
          </button>
        </div>
        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            viewBox={'0 0 390 ' + (bottom + 158)}
            style={{ aspectRatio: '390 / ' + (bottom + 158) }}
            fill={ink}
            textAnchor="middle"
            fontSize={14}
          >
            <svg
              width={390}
              height={bottom}
              style={{ touchAction: 'none', cursor: 'crosshair' }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                move(e);
              }}
              onPointerMove={move}
            >
              <rect width={390} height={bottom} fill="transparent" />
              {grid.patches.map((p, i) => (
                <path
                  key={i}
                  d={wedge(p, cx, cy, k).outline}
                  fill={curve}
                  fillOpacity={0.05 + (0.23 * p.fVal) / (f === 'r' ? rMax : 1.5)}
                  stroke={ink}
                  strokeWidth={0.8}
                />
              ))}
              {pair.map((p, i) => {
                const color = i ? moving : pin,
                  shape = wedge(p, cx, cy, k);
                return (
                  <g key={i} stroke={color}>
                    <line
                      x1={cx}
                      y1={cy}
                      x2={cx + k * p.rMid * Math.cos(p.tMid)}
                      y2={cy - k * p.rMid * Math.sin(p.tMid)}
                      strokeDasharray="4 3"
                    />
                    <path d={shape.outline} strokeWidth={2} fill={color} fillOpacity={0.22} />
                    <path d={shape.middle} strokeWidth={i ? 3 : 5} fill="none" />
                  </g>
                );
              })}
              <circle cx={cx} cy={cy} r={3} fill={ink} />
            </svg>
            <g transform={'translate(0 ' + bottom + ')'}>
              <text x={195} y={14}>
                Δr ≈ {fmt(grid.dr)}　 Δθ ≈ {fmt(grid.dTheta)} rad
              </text>
              {pair.map((p, i) => {
                const x = i ? 289 : 101,
                  color = i ? moving : pin;
                const shape = wedge(p, x, 48 + p.r1 * zoom, zoom, Math.PI / 2);
                return (
                  <g key={i}>
                    <text x={x} y={37} fill={color}>
                      {i ? 'Active' : 'Pinned'} · r ≈ {fmt(p.rMid)}
                    </text>
                    <path d={shape.outline} stroke={color} fill={color} fillOpacity={0.18} />
                    <path d={shape.middle} fill="none" stroke={color} strokeWidth={3} />
                    <line
                      x1={x}
                      x2={x}
                      y1={48 + (zoom * p.dr) / 2}
                      y2={106}
                      stroke={color}
                      strokeDasharray="2 2"
                    />
                    <text x={x} y={121} fill={color}>
                      Arc ≈ {fmt(p.arcLengthMid)}
                    </text>
                    <text x={x} y={143} fill={area}>
                      Area ≈ {fmt(p.polarArea)}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>
        </div>
        <div className="math-readout-box">
          <strong>Active ÷ pinned</strong>
          <span>
            Radius ×{fmt(ratio)} · arc ×{fmt(selected.arcLengthMid / pinned.arcLengthMid)} · area ×
            {fmt(selected.polarArea / pinned.polarArea)}
          </span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          {ranges.map((r) => (
            <label key={r.name}>
              {r.name} {r.value}
              <input
                className="range-slider"
                type="range"
                min={r.min}
                max={r.max}
                value={r.value}
                onChange={(e) => r.set(+e.target.value)}
              />
            </label>
          ))}
        </div>
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Why multiply by r?</h2>
        <p>
          Both cells are turned upright at the same scale. The bold arc runs halfway between their
          curved edges. Its length is the midpoint radius times the angle in radians.
        </p>
        <div className="insight-callout">
          <MathTex tex="\Delta A=(r_{\rm mid}\Delta\theta)\Delta r" />
          <p>
            {preset === 'origin-wedge'
              ? 'In ring 1 the inner edge shrinks to a point. The middle arc is still half as long as the outer one.'
              : 'The middle arc averages the two edge lengths. Multiply by the common depth Δr to get the exact area.'}
          </p>
        </div>
        <h3>Sum the grid</h3>
        <MathTex tex={meta.boundsTex} />
        <div className="preset-pills">
          {POLAR_INTEGRANDS.map((q) => (
            <button
              className={btn(f === q.id)}
              aria-pressed={f === q.id}
              key={q.id}
              onClick={() => setF(q.id)}
            >
              {q.label}
            </button>
          ))}
        </div>
        <p>
          Deeper blue means a larger f. The active cell contributes {fmt(selected.fVal)} ×{' '}
          {fmt(selected.polarArea)} ≈ {fmt(selected.weightedVolume)}.
        </p>
        <div className="math-readout-box">
          <span>Σ f r Δr Δθ ≈ {formatNum(grid.riemannSum, 4)}</span>
          <span>Integral ≈ {formatNum(grid.exactIntegral, 4)}</span>
          <span>Omit r → {formatNum(grid.naiveSum, 4)}</span>
        </div>
        <p>Try f = r. As you refine the grid, which sum approaches the integral?</p>
      </aside>
    </div>
  );
}
export default DoubleIntegralPolarViz;
