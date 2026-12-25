import { useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { arrowHead2D, build3DPolylinePath, project3D, type Vec3 } from '../shared/projection3d';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import {
  boxCamera,
  views,
  buildCoordinateBoxEdges,
  buildRightAngleCorner3D,
  computeVector3DMetrics,
  sampleGreatCircle3D,
} from './math';

const zero = { x: 0, y: 0, z: 0 };
const initial = { x: 3, y: 2, z: 2.5 };
const axes = ['x', 'y', 'z'] as const;
const colors = { x: 'var(--math-secant)', y: 'var(--math-area)', z: 'var(--math-tangent)' };
const vector = 'var(--math-curve)';
const axis = 'var(--math-axis-label)';
const focus = 'var(--math-parameter)';
const names = Object.keys(views) as (keyof typeof views)[];
const fmt = (n: number) => Number(n.toFixed(3));

export function Vectors3DViz() {
  const [v, setV] = useState(initial);
  const [box, setBox] = useState(true);
  const [sphere, setSphere] = useState(false);
  const [opposite, setOpposite] = useState(false);
  const [floor, setFloor] = useState(true);
  const { yaw, pitch, setYaw, setPitch, orbitHandlers, isOrbiting } = useOrbitCamera(views['3D']);
  const view = names.find((name) => views[name].yaw === yaw && views[name].pitch === pitch);
  const hidden = view === 'Top' ? 'z' : view === 'Front' ? 'y' : view === 'Side' ? 'x' : null;
  const cam = boxCamera(v, yaw, pitch, sphere || opposite);
  const project = (p: Vec3) => project3D(p, cam);
  const path = (...pts: Vec3[]) => build3DPolylinePath(pts, cam);
  const foot = { ...v, z: 0 };
  const steps = [zero, { ...zero, x: v.x }, foot, v];
  const reverse = { x: -v.x, y: -v.y, z: -v.z };
  const corner = buildRightAngleCorner3D(v);
  const metrics = computeVector3DMetrics(v);
  const visibleLength = Math.hypot(project(v).x - cam.cx, project(v).y - cam.cy) / cam.scale;
  function camera(name: keyof typeof views) {
    setYaw(views[name].yaw);
    setPitch(views[name].pitch);
  }
  function reset() {
    setV(initial);
    setBox(true);
    setSphere(false);
    setFloor(true);
    setOpposite(false);
    camera('3D');
  }
  const overlays = [
    ['Box', box, setBox],
    ['Triangles', floor, setFloor],
    ['Sphere', sphere, setSphere],
    ['Opposite', opposite, setOpposite],
  ] as const;
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Camera">
            {names.map((name) => (
              <button
                key={name}
                className={`btn btn-sm ${view === name ? 'is-selected' : ''}`}
                aria-pressed={view === name}
                onClick={() => camera(name)}
              >
                {name}
              </button>
            ))}
          </div>
          <button className="btn btn-sm" onClick={reset}>
            Reset
          </button>
        </div>
        <div>
          {hidden
            ? `Try changing ${hidden}. Will the shadow move?`
            : 'Which step disappears from above? Try Top, or drag to orbit.'}
        </div>
        <div className="svg-stage-wrap">
          <svg
            viewBox="0 0 320 250"
            role="img"
            aria-label="Component steps from the origin to a vector tip and its projection."
            className="viz-svg"
            style={{ aspectRatio: '320 / 250', cursor: isOrbiting ? 'grabbing' : 'grab' }}
            {...orbitHandlers}
            fill={axis}
            fontSize={12}
          >
            {sphere && metrics.norm > 0 && (
              <g stroke={vector} fill="none" opacity=".4">
                <circle cx={160} cy={124} r={metrics.norm * cam.scale} />
                {(['xy', 'xz', 'yz'] as const).map((plane) => (
                  <path
                    key={plane}
                    d={path(...sampleGreatCircle3D(metrics.norm, plane))}
                    strokeDasharray="3 3"
                  />
                ))}
              </g>
            )}
            {box &&
              buildCoordinateBoxEdges(v).map(([p, q], i) => (
                <path key={i} d={path(p, q)} stroke={axis} opacity=".45" strokeDasharray="4 3" />
              ))}
            {floor && (
              <>
                <path d={path(zero, steps[1], foot) + ' Z'} fill={colors.y} opacity=".14" />
                <path d={path(zero, foot, v) + ' Z'} fill={vector} opacity=".12" />
                <path d={path(zero, foot)} stroke={axis} strokeWidth={2} strokeDasharray="4 3" />
                {corner && !hidden && <path d={path(...corner)} stroke={axis} fill="none" />}
              </>
            )}
            {opposite && (
              <g stroke={focus}>
                <path d={path(zero, reverse)} strokeWidth={2} strokeDasharray="5 3" />
                <circle
                  cx={project(reverse).x}
                  cy={project(reverse).y}
                  r={5}
                  fill="none"
                  strokeWidth={2}
                />
              </g>
            )}
            {axes.map((a, i) => {
              const p = project(steps[i]),
                q = project(steps[i + 1]);
              const len = Math.hypot(q.x - p.x, q.y - p.y);
              return (
                <g key={a}>
                  <path d={path(steps[i], steps[i + 1])} stroke={colors[a]} strokeWidth={5} />
                  <polygon points={arrowHead2D(p, q, Math.min(9, len * 0.5))} fill={colors[a]} />
                </g>
              );
            })}
            <path d={path(zero, v)} stroke={vector} strokeWidth={2.6} />
            <polygon
              points={arrowHead2D(
                project(zero),
                project(v),
                Math.min(13, visibleLength * cam.scale * 0.45),
              )}
              fill={vector}
            />
            <circle
              cx={cam.cx}
              cy={cam.cy}
              r={4}
              fill="var(--math-canvas-bg)"
              stroke={axis}
              strokeWidth={2}
            />
            {visibleLength < 0.001 && (
              <circle cx={cam.cx} cy={cam.cy} r={7} fill="none" stroke={vector} strokeWidth={2} />
            )}
            {axes.map((a, i) => {
              const p = project(steps[i]),
                q = project(steps[i + 1]);
              if (Math.hypot(q.x - p.x, q.y - p.y) < 28) return null;
              return (
                <text
                  key={a}
                  x={(p.x + q.x) / 2}
                  y={(p.y + q.y) / 2 + 4}
                  textAnchor="middle"
                  fill={colors[a]}
                  stroke="var(--math-canvas-bg)"
                  strokeWidth={4}
                  paintOrder="stroke"
                  fontWeight="bold"
                >
                  {a}
                </text>
              );
            })}
          </svg>
        </div>
        <div className="readout-row">
          <strong style={{ color: vector }}>Length ≈ {fmt(metrics.norm)}</strong>
          <span>Projection ≈ {fmt(visibleLength)}</span>
        </div>
        <div className="preset-pills">
          {overlays.map(([name, on, set]) => (
            <button
              className={`btn btn-sm ${on ? 'is-selected' : ''}`}
              key={name}
              aria-pressed={on}
              onClick={() => set(!on)}
            >
              {name}
            </button>
          ))}
        </div>
        <div
          className="viz-controls-row"
          style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}
        >
          {axes.map((a) => (
            <label key={a} style={{ color: colors[a] }}>
              {a} = {v[a]}
              <input
                type="range"
                className="range-slider"
                min={-3.5}
                max={3.5}
                step={0.25}
                value={v[a]}
                onChange={(e) => setV({ ...v, [a]: +e.target.value })}
              />
            </label>
          ))}
        </div>
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Two right triangles</h2>
        <div>
          Start at the open circle. Follow x, then y. The floor diagonal becomes one leg of the next
          triangle. The z step is its other leg.
        </div>
        <div className="math-readout-box">
          <div>
            Floor <MathTex tex="d=\sqrt{x^2+y^2}" /> ≈ {fmt(metrics.xyNorm)}
          </div>
          <div>
            Vector <MathTex tex="|v|=\sqrt{d^2+z^2}" /> ≈ {fmt(metrics.norm)}
          </div>
          <div>{metrics.octant}</div>
        </div>
        <div className="insight-callout">
          {metrics.norm === 0
            ? 'At the origin the vector has no direction.'
            : hidden
              ? `The ${hidden} step points along the line of sight. The arrow shows only the other two components.`
              : opposite
                ? 'Opposite vectors have equal lengths. Their tips are endpoints of a diameter.'
                : 'The solid arrow joins the start and finish. A tilted view can make it look shorter.'}
        </div>
        <button
          className="prompt-card"
          onClick={() => {
            setV({ ...v, y: 0 });
            camera('Front');
          }}
        >
          Set y = 0. Will the front view now show the whole length?
        </button>
        <button
          className="prompt-card"
          onClick={() => {
            setV({ x: -2.5, y: 2, z: -2.25 });
            setOpposite(true);
            setSphere(true);
            camera('3D');
          }}
        >
          Compare opposite octants. Does changing every sign change the radius?
        </button>
        {metrics.norm > 0 && (
          <details>
            <summary>Angles with the positive axes</summary>
            {axes.map((a, i) => (
              <div key={a}>
                {a} ≈ {fmt([metrics.alphaDeg, metrics.betaDeg, metrics.gammaDeg][i]!)}°
              </div>
            ))}
            <MathTex tex="\cos^2\alpha+\cos^2\beta+\cos^2\gamma=1" />
          </details>
        )}
      </aside>
    </div>
  );
}
export default Vectors3DViz;
