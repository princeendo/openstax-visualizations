import { useEffect, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { fitOrbit } from '../shared/fitOrbit';
import { build3DPolylinePath, project3D, type Vec3 } from '../shared/projection3d';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import {
  SPACE_CURVE_PRESETS,
  closestTime,
  coordinates,
  planes,
  evaluateSpaceCurve,
  projectShadowPoints,
  projectToShadowPlane,
  sampleSpaceCurveRange,
  type Plane,
} from './math';

const axis = 'var(--math-axis-label)';
const curve = 'var(--math-curve)';
const active = 'var(--math-parameter)';
const colors = { xy: 'var(--math-area)', xz: 'var(--math-secant)', yz: 'var(--math-tangent)' };
const fmt = (v: number) => Number(v.toFixed(2));
const formula = {
  helix: 'z = 0.32t',
  'twisted-cubic': 'z = 0.22t³',
  'toroidal-coil': 'z = 0.7 sin(5t)',
  'cylinder-ellipse': 'z = 0.9 cos t + 0.6',
};
const floorOnly: Plane[] = ['xy'];
export function SpaceCurves3DViz() {
  const [meta, setMeta] = useState(SPACE_CURVE_PRESETS[0]);
  const [t, setT] = useState(meta.defaultT);
  const [lifted, setLifted] = useState(false);
  const [visible, setVisible] = useState<Plane[]>(floorOnly);
  const [play, setPlay] = useState(false);
  const dragging = useRef(false);
  const { yaw, pitch, orbitHandlers, resetView } = useOrbitCamera({ yaw: 0.7, pitch: 0.4 });
  const { id, tMin, tMax } = meta;
  const { point, speed } = evaluateSpaceCurve(id, t);
  const show = lifted ? visible : floorOnly;
  const samples = useMemo(() => sampleSpaceCurveRange(id, tMin, tMax, meta.sampleSteps), [meta]);
  const cam = useMemo(
    () =>
      fitOrbit(
        [...samples, ...planes.flatMap((plane) => projectShadowPoints(samples, plane))],
        yaw,
        pitch,
        220,
        300,
      ),
    [samples, yaw, pitch],
  );
  const pos = project3D(point, cam);
  const next = t + 2 * Math.PI;
  useEffect(() => {
    if (!play) return;
    let frame = 0,
      prev = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(100, now - prev) / 1000;
      prev = now;
      setT((value) => tMin + ((value - tMin + (dt * (tMax - tMin)) / 14) % (tMax - tMin)));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [play, tMin, tMax]);
  function move(e: React.PointerEvent<SVGSVGElement>, plane: Plane) {
    if (!dragging.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const u = (((e.clientX - rect.left) / rect.width - 0.5) * 100) / 12;
    const v = ((0.53 - (e.clientY - rect.top) / rect.height) * 100) / 12;
    setT(closestTime(meta, plane, u, v, t));
  }
  function diagram(plane: Plane) {
    const location = (p: Vec3) => {
      const { u, v } = coordinates(p, plane);
      return { x: 50 + u * 12, y: 53 - v * 12 };
    };
    const hit = location(point);
    return (
      <svg
        viewBox="0 0 100 100"
        role="img"
        aria-label={`${plane} projection. Drag to change time.`}
        style={{
          cursor: 'crosshair',
          touchAction: 'none',
          width: '100%',
          display: 'block',
          maxWidth: lifted ? '100%' : 365,
          margin: 'auto',
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          dragging.current = true;
          setPlay(false);
          move(e, plane);
        }}
        onPointerMove={(e) => move(e, plane)}
        onLostPointerCapture={() => (dragging.current = false)}
      >
        <path d="M6 53H94 M50 12V94" stroke={axis} strokeWidth=".7" opacity=".6" />
        <g fill={axis} fontSize={lifted ? 12 : 6}>
          <text x={89} y={48}>
            {plane[0]}
          </text>
          <text x={55} y={14}>
            {plane[1]}
          </text>
        </g>
        <polyline
          points={samples
            .map((p) => {
              const q = location(p);
              return `${q.x},${q.y}`;
            })
            .join(' ')}
          stroke={colors[plane]}
          fill="none"
          strokeWidth={lifted ? 2 : 1.2}
        />
        <circle cx={hit.x} cy={hit.y} r={lifted ? 4.5 : 2.1} fill={active} />
      </svg>
    );
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {SPACE_CURVE_PRESETS.map((m) => (
            <button
              key={m.id}
              className={`btn btn-sm ${m === meta ? 'is-selected' : ''}`}
              aria-pressed={m === meta}
              onClick={() => {
                setMeta(m);
                setT(m.defaultT);
                setPlay(false);
                setLifted(false);
                setVisible(floorOnly);
              }}
            >
              {m.label}
            </button>
          ))}
        </div>
        <div>
          {lifted
            ? show.length
              ? 'Drag the scene to orbit. Drag a flat shadow to move the point.'
              : 'Drag to orbit. Choose a shadow to see the projection.'
            : `Drag the floor shadow. If ${formula[id]}, will the path close?`}
        </div>
        <div className="preset-pills">
          <button className="btn btn-sm" onClick={() => setLifted(!lifted)}>
            {lifted ? 'Floor only' : 'Add height z'}
          </button>
          {lifted &&
            planes.map((plane) => (
              <button
                key={plane}
                className={`btn btn-sm ${visible.includes(plane) ? 'is-selected' : ''}`}
                aria-pressed={visible.includes(plane)}
                onClick={() =>
                  setVisible(
                    visible.includes(plane)
                      ? visible.filter((p) => p !== plane)
                      : [...visible, plane],
                  )
                }
              >
                {plane}
              </button>
            ))}
          {lifted && (
            <button className="btn btn-sm" onClick={resetView}>
              Reset view
            </button>
          )}
        </div>
        <div className="svg-stage-wrap">
          {!lifted ? (
            diagram('xy')
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: show.length ? '2.2fr 1fr' : '1fr',
                alignItems: 'center',
              }}
            >
              <svg
                viewBox="0 0 220 300"
                role="img"
                aria-label="Space curve joined to selected shadows by dashed projection lines"
                className="viz-svg"
                style={{ aspectRatio: '220 / 300', cursor: 'grab', maxWidth: 400, margin: 'auto' }}
                {...orbitHandlers}
              >
                {show.map((plane) => {
                  const shadow = projectToShadowPlane(point, plane);
                  const p = project3D(shadow, cam);
                  return (
                    <g key={plane}>
                      <path
                        d={build3DPolylinePath(projectShadowPoints(samples, plane), cam)}
                        stroke={colors[plane]}
                        strokeWidth={1.6}
                        fill="none"
                      />
                      <line
                        x1={pos.x}
                        y1={pos.y}
                        x2={p.x}
                        y2={p.y}
                        stroke={active}
                        strokeDasharray="3 2"
                      />
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={3.8}
                        stroke={active}
                        fill="var(--math-canvas-bg)"
                        strokeWidth={2}
                      />
                    </g>
                  );
                })}
                <path
                  d={build3DPolylinePath(samples, cam)}
                  stroke={curve}
                  strokeWidth={2.5}
                  fill="none"
                />
                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r={5}
                  fill={active}
                  stroke="var(--math-canvas-bg)"
                  strokeWidth={1.5}
                />
              </svg>
              {show.length > 0 && (
                <div>
                  {planes
                    .filter((p) => show.includes(p))
                    .map((p) => (
                      <div key={p}>{diagram(p)}</div>
                    ))}
                </div>
              )}
            </div>
          )}
        </div>
        <div className="readout-row">
          <button className="btn btn-sm" onClick={() => setPlay(!play)}>
            {play ? 'Pause' : 'Play'}
          </button>
          {id === 'helix' && (
            <button
              className="btn btn-sm"
              onClick={() => {
                setPlay(false);
                setT(next <= tMax ? next : t - 2 * Math.PI);
              }}
            >
              {next <= tMax ? '+1 turn' : '−1 turn'}
            </button>
          )}
          <span>
            ({fmt(point.x)}, {fmt(point.y)}
            {lifted ? `, ${fmt(point.z)}` : ''})
          </span>
        </div>
        <label>
          Time t ≈ {fmt(t)}
          <input
            className="range-slider"
            type="range"
            min={0}
            max={1000}
            value={Math.round((1000 * (t - tMin)) / (tMax - tMin))}
            aria-valuetext={String(fmt(t))}
            onChange={(e) => {
              setPlay(false);
              setT(tMin + ((tMax - tMin) * +e.target.value) / 1000);
            }}
          />
        </label>
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">What did the floor lose?</h2>
        <div>
          {id === 'helix'
            ? 'Try one full turn. Does returning to the same floor dot mean returning to the same point in space?'
            : id === 'cylinder-ellipse'
              ? 'This has the same floor circle as the helix. Compare their xz shadows.'
              : id === 'twisted-cubic'
                ? 'Compare times t and −t. Which coordinate stays the same?'
                : 'How many times does the point rise and fall in one lap?'}
        </div>
        <div className="math-readout-box">
          {id === 'toroidal-coil' ? (
            <>
              <MathTex tex="r=2+0.7\cos(5t)" />
              <MathTex tex="x=r\cos t,\;y=r\sin t" />
            </>
          ) : (
            <MathTex
              tex={id === 'twisted-cubic' ? 'x=t,\\;y=0.45t^2' : 'x=2\\cos t,\\;y=2\\sin t'}
            />
          )}
          <div>{formula[id]}</div>
        </div>
        {lifted && (
          <>
            <div className="insight-callout">
              {meta.summaryNote}.{' '}
              {show.length > 0
                ? 'Each dashed segment removes one coordinate. The flat views show the same shadows head-on.'
                : 'Turn on a projection to see which coordinate disappears.'}
            </div>
            <div>Speed ≈ {fmt(speed)}</div>
          </>
        )}
      </aside>
    </div>
  );
}
export default SpaceCurves3DViz;
