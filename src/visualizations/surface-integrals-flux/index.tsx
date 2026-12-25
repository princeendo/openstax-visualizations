import { useMemo, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import {
  Picker,
  Slider,
  ink,
  first,
  tangent,
  second,
  curve,
  active,
  num,
} from '../shared/LinkedPlot';
import { ScreenArrow } from '../shared/ScreenArrow';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import { fitOrbit } from '../shared/fitOrbit';
import { add3, scale3, project3D, build3DPolylinePath, type Vec3 } from '../shared/projection3d';
import { FLUX_FIELDS, FLUX_SURFACES, evaluateSurfaceFlux, diskFlux } from './math';

export function SurfaceIntegralsFluxViz() {
  const [surface, S] = useState(FLUX_SURFACES[0]),
    [field, F] = useState(FLUX_FIELDS[0]);
  const [tilt, M] = useState(1),
    [angle, A] = useState(20),
    [orientation, O] = useState<1 | -1>(1),
    [scale, V] = useState(0.75),
    [compare, C] = useState(false);
  const orbit = useOrbitCamera({ yaw: 2.2, pitch: 0.4 });
  const r = surface.shadowRadius,
    plane = r === null,
    wind = plane && field.id === 'angled-wind';
  const model = useMemo(
    () =>
      evaluateSurfaceFlux(
        surface.id,
        field.id,
        { tilt, windAngleDeg: angle, orientation, steps: 11 },
        { yaw: 0, pitch: 0, scale: 1, distance: Infinity, cx: 0, cy: 0 },
      ),
    [surface, field, angle, orientation, tilt],
  );
  const sample = model.quads.find((q) => q.i === 5 && q.j === 5)!;
  const vectors = wind ? [sample] : model.quads.filter((q) => q.showVectorPair);
  const tips = vectors.map((q) => ({
    base: q.center,
    n: add3(q.center, scale3(q.normal, (wind ? 1.5 : 0.7) * scale)),
    f: add3(q.center, scale3(q.fieldVec, (wind ? 1.1 : 0.58) * scale)),
  }));
  const cam = fitOrbit(
    [...model.quads.flatMap((q) => q.points), ...tips.flatMap((a) => [a.n, a.f])],
    orbit.yaw,
    orbit.pitch,
    320,
    221,
  );
  const proj = (p: Vec3) => project3D(p, cam);
  const rim = Array.from({ length: 81 }, (_, i) => ({
    x: (r ?? 0) * Math.cos((i * Math.PI) / 40),
    y: (r ?? 0) * Math.sin((i * Math.PI) / 40),
    z: 0,
  }));
  const origin = { x: 74, y: 302 };
  const side = (p: Vec3, k: number) => ({ x: origin.x + k * p.x, y: origin.y - k * p.z });
  const n = side(sample.normal, 60),
    f = side(sample.fieldVec, 46),
    foot = side(sample.normal, sample.fluxDensity * 46);
  const size = wind ? 382 : compare && r ? 297 : 272;
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <Picker
          models={FLUX_SURFACES}
          current={surface}
          choose={(s) => {
            S(s);
            C(false);
          }}
        />
        <Picker models={FLUX_FIELDS} current={field} choose={F} />
        <p>
          {wind
            ? 'Which angle gives zero flux? Try the two settings below.'
            : plane
              ? 'What changes when you flip the normal?'
              : 'Will a flat disk with the same rim intercept the same flow?'}
        </p>
        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            viewBox={'0 0 320 ' + size}
            style={{
              aspectRatio: '320 / ' + size,
              maxWidth: 510,
              margin: 'auto',
              cursor: 'grab',
              touchAction: 'none',
            }}
            {...orbit.orbitHandlers}
            role="img"
            aria-label="Rotate the surface. Dashed arrows are oriented normals and solid arrows show the field."
            fontSize={12}
            fill={ink}
          >
            {model.quads.map((q) => {
              const value = q.fluxDensity;
              return (
                <path
                  key={q.i + '-' + q.j}
                  d={build3DPolylinePath(q.points, cam) + 'Z'}
                  fill={Math.abs(value) < 1e-9 ? ink : value > 0 ? second : tangent}
                  fillOpacity={
                    0.12 + (0.52 * Math.abs(value)) / Math.max(0.01, model.maxAbsFluxDensity)
                  }
                  stroke={ink}
                  strokeWidth={0.45}
                />
              );
            })}
            {r && (
              <path
                d={build3DPolylinePath(rim, cam) + 'Z'}
                stroke={active}
                strokeDasharray="5 3"
                fill={active}
                fillOpacity={compare ? 0.32 : 0}
              />
            )}
            {tips.map((a, i) => (
              <g key={i}>
                <ScreenArrow
                  from={proj(a.base)}
                  to={proj(a.n)}
                  color={curve}
                  dashed
                  width={wind ? 4 : 2}
                />
                <ScreenArrow
                  from={proj(a.base)}
                  to={proj(a.f)}
                  color={first}
                  width={wind ? 3 : 2}
                />
              </g>
            ))}
            <text x={8} y={226} fill={curve}>
              ┄ Normal n
            </text>
            <text x={118} y={226} fill={first}>
              — Field F
            </text>
            <text x={210} y={226}>
              Area ≈ {num(model.totalArea)}
            </text>
            {wind && (
              <g>
                <path
                  d={`M${origin.x - 60 / Math.hypot(1, tilt)} ${origin.y + (60 * tilt) / Math.hypot(1, tilt)}L${origin.x + 60 / Math.hypot(1, tilt)} ${origin.y - (60 * tilt) / Math.hypot(1, tilt)}`}
                  stroke={ink}
                  strokeWidth={3}
                />
                <ScreenArrow from={origin} to={n} color={curve} dashed width={4} />
                <ScreenArrow from={origin} to={f} color={first} />
                <line
                  x1={f.x}
                  y1={f.y}
                  x2={foot.x}
                  y2={foot.y}
                  stroke={active}
                  strokeDasharray="3 3"
                />
                <circle cx={foot.x} cy={foot.y} r={4} fill={active} />
                <text x={154} y={266}>
                  Side view · speed 1
                </text>
                <text x={154} y={292} fill={active}>
                  ● Normal projection
                </text>
                <text x={154} y={311} fill={active}>
                  F · n ≈ {num(sample.fluxDensity)}
                </text>
              </g>
            )}
            <text x={wind ? 154 : 8} y={wind ? 344 : 253} fontWeight="bold">
              Flux ≈ {num(model.totalFlux)}
            </text>
            {compare && r && (
              <text x={8} y={280} fill={active}>
                Disk flux ≈ {num(diskFlux(r, field.id, angle, orientation))} · Area ≈{' '}
                {num(Math.PI * r * r)}
              </text>
            )}
          </svg>
        </div>
        <div className="preset-pills">
          {wind &&
            [45, -45].map((a) => (
              <button
                className="btn btn-sm"
                key={a}
                onClick={() => {
                  M(1);
                  A(a);
                }}
              >
                {a}° at m = 1
              </button>
            ))}
          {r && (
            <button className="btn btn-sm" aria-pressed={compare} onClick={() => C(!compare)}>
              {compare ? 'Hide disk' : 'Compare disk'}
            </button>
          )}
          <button className="btn btn-sm" onClick={() => O(orientation === 1 ? -1 : 1)}>
            Flip normal ({orientation === 1 ? '+' : '−'}n)
          </button>
          <button className="btn btn-sm" onClick={orbit.resetView}>
            Reset view
          </button>
        </div>
        {field.id === 'angled-wind' && (
          <Slider
            label="Wind angle α (degrees)"
            min={-90}
            max={180}
            step={5}
            value={angle}
            change={A}
          />
        )}
        {plane && (
          <Slider label="Plane tilt m" min={-1.2} max={1.2} step={0.1} value={tilt} change={M} />
        )}
        <Slider label="3D arrow scale" min={0.4} max={1.3} value={scale} step={0.05} change={V} />
      </div>
      <aside className="surface-card viz-guide-panel">
        <h2 className="panel-heading">How much crosses the surface?</h2>
        <MathTex tex={surface.formulaTex} />
        <MathTex tex={field.formulaTex} />
        <p>
          Drag to orbit. Each tile contributes its signed normal component times its area. The
          dashed arrow marks the chosen normal. Flip it and track the sign.
        </p>
        <div style={{ color: second }}>+ Along the normal</div>
        <div style={{ color: tangent }}>− Against the normal</div>
        <p>Mean normal component ≈ {num(model.averageAlignment)}</p>
        {wind && (
          <p>
            The side view looks along the y-axis. Follow the dot as you turn the wind from 45° to
            −45°. At which setting does it land at the base of the arrow?
          </p>
        )}
        {r && (
          <p>
            The disk uses the same field and orientation at z = 0. Compare vertical updraft with
            radial outflow. Which gives different totals on the two surfaces?
          </p>
        )}
      </aside>
    </div>
  );
}
export default SurfaceIntegralsFluxViz;
