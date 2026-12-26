import { OrbitViews } from '../shared/OrbitViews';
import { useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import { build3DPolylinePath, project3D, type Vec3 } from '../shared/projection3d';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import {
  computeRectRiemann,
  evaluateRectSurface,
  exactXSliceIntegral,
  exactYSliceIntegral,
  getRectPreset,
  projectRiemannPillars,
  planeWedge,
  RECT_PRESETS,
  type FubiniSliceMode,
  type RectPresetId,
  type SampleRule,
} from './math';
import { fitOrbit } from '../shared/fitOrbit';

const area = 'var(--math-area)',
  roof = 'var(--math-curve)',
  over = 'var(--math-tangent)',
  under = 'var(--math-secant)',
  probe = 'var(--math-parameter)',
  ink = 'var(--math-axis-label)';
const btn = (on: boolean) => 'btn btn-sm ' + (on ? 'is-selected' : '');
const fmt = (v: number) => formatNum(v, 4);
export function DoubleIntegralRectViz() {
  const [preset, setPreset] = useState<RectPresetId>('tilted-plane');
  const [m, setM] = useState(3),
    [n, setN] = useState(3);
  const [rule, setRule] = useState<SampleRule>('midpoint');
  const [slice, setSlice] = useState<FubiniSliceMode>('none');
  const [all, setAll] = useState(false);
  const [col, setCol] = useState(1),
    [row, setRow] = useState(1);
  const orbit = useOrbitCamera({
    yaw: -0.96,
    pitch: 0.46,
  });
  const { yaw, pitch, orbitHandlers, setYaw } = orbit;
  const s = computeRectRiemann(preset, m, n, rule),
    i = Math.min(col, m - 1),
    j = Math.min(row, n - 1),
    p = s.pillars[i * n + j];
  const single = !all && preset === 'tilted-plane',
    fixedX = slice === 'x-slice';
  const wedges = ([1, -1] as const).map((sign) => ({
    ...planeWedge(p, sign),
    color: sign === 1 ? under : over,
  }));
  const points = (single ? [p] : s.pillars).flatMap((q) =>
    [q.x0, q.x1].flatMap((x) =>
      [q.y0, q.y1].flatMap((y) =>
        [0, q.height, evaluateRectSurface(preset, x, y)].map((z) => ({ x, y, z })),
      ),
    ),
  );
  const camera = fitOrbit(points, yaw, pitch, 254, 260);
  const path = (pts: Vec3[]) => build3DPolylinePath(pts, camera);
  const highlight = (a: number, b: number) =>
    slice === 'none' ? a === i && b === j : fixedX ? a === i : b === j;
  const mesh = Array.from({ length: 13 }, (_, k) => -1.5 + k / 4);
  const ranges = [
    { name: 'x divisions', v: m, set: setM, max: 8, min: 2 },
    { name: 'y divisions', v: n, set: setN, max: 8, min: 2 },
    { name: 'Column', v: i + 1, set: (v: number) => setCol(v - 1), max: m, min: 1 },
    { name: 'Row', v: j + 1, set: (v: number) => setRow(v - 1), max: n, min: 1 },
  ];
  function move(e: React.PointerEvent<SVGSVGElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const b = e.currentTarget.getBoundingClientRect();
    setCol(clamp(Math.floor(((e.clientX - b.left) / b.width) * m), 0, m - 1));
    setRow(clamp(Math.floor(((b.bottom - e.clientY) / b.height) * n), 0, n - 1));
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {RECT_PRESETS.map((q) => (
            <button
              key={q.id}
              aria-pressed={preset === q.id}
              className={btn(preset === q.id)}
              onClick={() => {
                setPreset(q.id);
                setAll(q.id !== 'tilted-plane');
                setSlice('none');
              }}
            >
              {q.label}
            </button>
          ))}
        </div>
        <MathTex tex={getRectPreset(preset).formulaTex} />
        <p>
          {single
            ? 'Does the extra volume on one side fill the gap on the other?'
            : preset === 'tilted-plane'
              ? 'Will changing the grid break the agreement at midpoints?'
              : preset === 'paraboloid-dome'
                ? 'Does refining both directions shrink the error?'
                : 'Can different slice areas add up to the same volume?'}
        </p>
        <div className="preset-pills">
          {(['midpoint', 'lower-left'] as const).map((r) => (
            <button
              className={btn(rule === r)}
              key={r}
              aria-pressed={rule === r}
              onClick={() => setRule(r)}
            >
              {r === 'midpoint' ? 'Midpoint' : 'Lower left'}
            </button>
          ))}
          {preset === 'tilted-plane' && (
            <button
              className="btn btn-sm"
              onClick={() => {
                setAll(!all);
                setSlice('none');
              }}
            >
              {single ? 'Add all columns' : 'Isolate one'}
            </button>
          )}
        </div>
        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            style={{ aspectRatio: '390 / 268' }}
            viewBox="0 0 390 268"
            fontSize={14}
            fill={ink}
          >
            <svg
              width={254}
              height={260}
              {...orbitHandlers}
              style={{ touchAction: 'none', cursor: 'grab' }}
              aria-label="Rotate the columns"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                  e.preventDefault();
                  setYaw(yaw + (e.key === 'ArrowRight' ? 0.15 : -0.15));
                }
              }}
            >
              <rect width={254} height={260} fill="transparent" />
              {projectRiemannPillars(single ? [p] : s.pillars, camera).map(
                ({ pillar: q, faces }) => (
                  <g key={q.i + '-' + q.j}>
                    {faces.map((f) => (
                      <polygon
                        key={f.kind}
                        points={f.svgPoints}
                        strokeWidth={0.85}
                        stroke={single ? area : highlight(q.i, q.j) ? probe : ink}
                        fill={single ? area : highlight(q.i, q.j) ? probe : area}
                        fillOpacity={single ? 0.16 : highlight(q.i, q.j) ? 0.72 : 0.34}
                      />
                    ))}
                  </g>
                ),
              )}
              {single
                ? wedges.map(({ roof: poly, color }) => {
                    const flat = poly.map((a) => ({ ...a, z: p.height }));
                    return (
                      poly.length >= 3 && (
                        <g key={color} stroke={color} fill={color} fillOpacity={0.28}>
                          <path d={path(poly) + 'Z'} />
                          <path d={path(flat) + 'Z'} strokeDasharray="4 3" />
                          {poly.map((a, k) => {
                            const l = (k + 1) % poly.length;
                            return <path key={k} d={path([a, poly[l], flat[l], flat[k]]) + 'Z'} />;
                          })}
                        </g>
                      )
                    );
                  })
                : mesh.flatMap((t) =>
                    [true, false].map((horizontal) => (
                      <path
                        key={t + String(horizontal)}
                        stroke={roof}
                        strokeOpacity={0.75}
                        fill="none"
                        d={path(
                          mesh.map((u) => {
                            const x = horizontal ? u : t,
                              y = horizontal ? t : u;
                            return { x, y, z: evaluateRectSurface(preset, x, y) };
                          }),
                        )}
                      />
                    )),
                  )}
              {(() => {
                const a = project3D({ x: p.xSample, y: p.ySample, z: p.height }, camera);
                return <circle cx={a.x} cy={a.y} r={5} fill={probe} stroke={ink} />;
              })()}
            </svg>
            <text x={315} y={28} textAnchor="middle">
              Pick a cell
            </text>
            <svg
              x={257}
              y={45}
              width={116}
              height={116}
              style={{ touchAction: 'none', cursor: 'crosshair' }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                move(e);
              }}
              onPointerMove={move}
            >
              {s.pillars.map((q) => (
                <rect
                  key={q.i + '-' + q.j}
                  x={(116 * q.i) / m}
                  y={(116 * (n - 1 - q.j)) / n}
                  width={116 / m}
                  height={116 / n}
                  stroke={ink}
                  fill={highlight(q.i, q.j) ? probe : area}
                  fillOpacity={highlight(q.i, q.j) ? 0.55 : 0.13}
                />
              ))}
              <circle
                cx={((p.xSample + 1.5) * 116) / 3}
                cy={((1.5 - p.ySample) * 116) / 3}
                r={4}
                fill={probe}
                stroke={ink}
              />
            </svg>
            <text x={315} y={181} textAnchor="middle">
              x →　 y ↑
            </text>
            <text x={315} y={209} textAnchor="middle">
              x* = {formatNum(p.xSample, 2)}
            </text>
            <text x={315} y={230} textAnchor="middle">
              y* = {formatNum(p.ySample, 2)}
            </text>
            <text x={127} y={257} textAnchor="middle">
              Drag to rotate
            </text>
          </svg>
        </div>
        {single ? (
          <div className="math-readout-box">
            <span style={{ color: over }}>Box excess {fmt(wedges[1].volume)}</span>
            <span style={{ color: under }}>Roof gap {fmt(wedges[0].volume)}</span>
          </div>
        ) : (
          <>
            <div className="preset-pills">
              {(['none', 'x-slice', 'y-slice'] as const).map((r, k) => (
                <button
                  key={r}
                  className={btn(slice === r)}
                  aria-pressed={slice === r}
                  onClick={() => setSlice(r)}
                >
                  {['One cell', 'Fix x', 'Fix y'][k]}
                </button>
              ))}
            </div>
            {slice !== 'none' && (
              <p>
                Slice area ≈ {fmt(fixedX ? s.xSliceAreas[i] : s.ySliceAreas[j])} · exact{' '}
                {fmt(
                  fixedX
                    ? exactXSliceIntegral(preset, p.xSample)
                    : exactYSliceIntegral(preset, p.ySample),
                )}
              </p>
            )}
            <div className="math-readout-box">
              Volume ≈ {fmt(s.riemannSum)} · exact {fmt(s.exactIntegral)} · error {fmt(s.absError)}
            </div>
          </>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          {ranges.map((r) => (
            <label key={r.name}>
              {r.name} {r.v}
              <input
                className="range-slider"
                type="range"
                min={r.min}
                max={r.max}
                value={r.v}
                onChange={(e) => r.set(+e.target.value)}
              />
            </label>
          ))}
        </div>
        <OrbitViews camera={orbit} />
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">{single ? 'Inside one column' : 'From cells to strips'}</h2>
        <p>Drag on the square [−1.5, 1.5]². The dot sets the box height at the sample point.</p>
        <div className="math-readout-box">
          Height {fmt(p.height)} × ΔA {fmt(s.dA)} ≈ {fmt(p.volume)}
        </div>
        {single ? (
          <div className="insight-callout">
            {rule === 'midpoint'
              ? 'Turn the footprint halfway around its center. Each point above the box top pairs with one equally far below. Try the lower left corner.'
              : 'The roof rises in both directions from this corner. Where could the missing volume come from?'}
          </div>
        ) : (
          <>
            <p>
              Group the same boxes by columns or rows. Multiply each slice area by its thickness.
            </p>
            <div className="math-readout-box">
              Σ (Σ f Δy) Δx ≈ {fmt(s.xIteratedSum)}
              <br />Σ (Σ f Δx) Δy ≈ {fmt(s.yIteratedSum)}
            </div>
            <div className="insight-callout">
              {preset === 'tilted-plane'
                ? rule === 'midpoint'
                  ? 'The wedges cancel inside every cell, even on a coarse grid.'
                  : 'Each corner box misses part of the roof. Try midpoints.'
                : preset === 'wavy-roof'
                  ? 'At fixed y, opposite x values cancel the sine terms in the exact slice. Compare several rows.'
                  : 'The dome bends away from its tangent plane. Look for the direction of the midpoint error as the boxes narrow.'}
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
export default DoubleIntegralRectViz;
