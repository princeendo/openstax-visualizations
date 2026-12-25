import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { sampleHeightSurface, sortByDepth, project3D } from '../shared/projection3d';
import { fitOrbit } from '../shared/fitOrbit';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import { clamp } from '../shared/plot';
import {
  SURFACE_PRESETS,
  getSurfacePreset,
  evaluateSurface,
  levelSegments,
  sampleHorizontalPlaneQuads,
  buildContourSvgPath,
  build3DContourSegments,
} from './math';

const axis = 'var(--math-axis-label)',
  surface = 'var(--math-curve)',
  live = 'var(--math-parameter)',
  fixed = 'var(--math-secant)';
const X = (x: number) => 295 + x * 30;
const Y = (y: number) => 103 - y * 30;
const range: [number, number] = [-2.5, 2.5];
const labels = ['Bowl', 'Saddle', 'Twin peaks', 'Egg crate'];

export function MultivariableSurfacesContoursViz() {
  const [meta, setMeta] = useState(getSurfacePreset('saddle'));
  const [h, setH] = useState(0);
  const [pin, setPin] = useState<number | null>(null);
  const [plane, setPlane] = useState(true);
  const drag = useRef(false);
  const { yaw, pitch, orbitHandlers, resetView } = useOrbitCamera({ yaw: 0.38, pitch: 0.55 });
  const { id } = meta;
  const camera = useMemo(
    () =>
      fitOrbit(
        range.flatMap((x) =>
          range.flatMap((y) => (id === 'bowl' ? [0, 6.25] : meta.zRange).map((z) => ({ x, y, z }))),
        ),
        yaw,
        pitch,
        202,
        206,
      ),
    [meta, yaw, pitch],
  );
  const quads = useMemo(
    () => sampleHeightSurface((x, y) => evaluateSurface(id, x, y), range, range, 22, 22, camera),
    [camera, id],
  );
  const map = useMemo(
    () => meta.contourLevels.map((c) => buildContourSvgPath(levelSegments(id, c), X, Y)),
    [meta],
  );
  const scene = sortByDepth([
    ...quads.map((q) => ({ ...q, plane: false })),
    ...(plane
      ? sampleHorizontalPlaneQuads(h, range, range, 8, camera).map((q) => ({ ...q, plane: true }))
      : []),
  ]);
  const levels = (pin === null || pin === h ? [h] : [h, pin]).map((c) => ({
    c,
    segs: levelSegments(id, c),
    color: c === h ? live : fixed,
  }));
  const cross = id === 'saddle' && (pin === 0 || h === 0);
  const selected = levels[0].segs[0];
  const pt = selected && project3D({ x: selected.x1, y: selected.y1, z: h }, camera);
  function move(e: React.PointerEvent<SVGRectElement>) {
    if (!drag.current) return;
    const r = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const x = clamp((((e.clientX - r.left) * 390) / r.width - 295) / 30, -2.5, 2.5);
    const y = clamp((103 - ((e.clientY - r.top) * 206) / r.height) / 30, -2.5, 2.5);
    setH(clamp(Math.round(evaluateSurface(id, x, y) * 20) / 20, meta.cMin, meta.cMax));
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {SURFACE_PRESETS.map((m, i) => (
            <button
              key={m.id}
              className={`btn btn-sm ${m === meta ? 'is-selected' : ''}`}
              aria-pressed={m === meta}
              onClick={() => {
                setMeta(m);
                setH(m.defaultC);
                setPin(null);
              }}
            >
              {labels[i]}
            </button>
          ))}
        </div>
        <div>
          Can two different heights cross on the map? Drag the map to choose a height or the surface
          to orbit.
        </div>
        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            viewBox="0 0 390 206"
            style={{ aspectRatio: '390 / 206' }}
            fill={axis}
            fontSize={13}
          >
            <svg
              width={202}
              height={206}
              {...orbitHandlers}
              role="img"
              aria-label="Surface and moving horizontal plane"
              style={{ cursor: 'grab' }}
            >
              <rect width={202} height={206} fill="transparent" />
              {scene.map((q, i) => (
                <polygon
                  key={i}
                  points={q.svgPoints}
                  fill={q.plane ? live : surface}
                  fillOpacity={q.plane ? 0.13 : 0.2 + 0.3 * q.shade}
                  stroke={q.plane ? live : surface}
                  strokeOpacity=".23"
                  strokeWidth=".6"
                />
              ))}
            </svg>
            <rect
              x={220}
              y={28}
              width={150}
              height={150}
              fill="none"
              stroke="var(--math-grid-major)"
            />
            <path d="M220 103H370 M295 28V178" stroke={axis} opacity=".6" />
            <text x={375} y={107}>
              x
            </text>
            <text x={291} y={20}>
              y
            </text>
            {map.map((d, i) => (
              <path key={i} d={d} stroke={axis} opacity=".24" fill="none" strokeWidth=".9" />
            ))}
            {levels.map(({ c, segs, color }) => (
              <g
                key={c}
                stroke={color}
                strokeWidth={c === h ? 2.7 : 2.2}
                fill="none"
                strokeLinecap="round"
              >
                <path d={build3DContourSegments(segs, c, camera)} />
                <path d={buildContourSvgPath(segs, X, Y)} />
                {c !== h && segs.length > 0 && (
                  <rect
                    x={X(segs[0].x1) - 2.5}
                    y={Y(segs[0].y1) - 2.5}
                    width="5"
                    height="5"
                    fill={fixed}
                  />
                )}
              </g>
            ))}
            {selected && pt && (
              <g stroke={live}>
                <line
                  x1={pt.x}
                  y1={pt.y}
                  x2={X(selected.x1)}
                  y2={Y(selected.y1)}
                  strokeDasharray="3 4"
                />
                <circle cx={pt.x} cy={pt.y} r={3} fill={live} />
                <circle cx={X(selected.x1)} cy={Y(selected.y1)} r={3} fill={live} />
              </g>
            )}
            {cross &&
              [220, 370].map((x) => (
                <text
                  key={x}
                  x={x}
                  y={20}
                  textAnchor={x === 220 ? 'start' : 'end'}
                  fill={h === 0 ? live : fixed}
                >
                  z = 0
                </text>
              ))}
            <rect
              x={215}
              y={24}
              width={160}
              height={160}
              fill="transparent"
              style={{ cursor: 'crosshair' }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                drag.current = true;
                move(e);
              }}
              onPointerMove={(e) => move(e)}
              onLostPointerCapture={() => (drag.current = false)}
            />
          </svg>
        </div>
        <div className="readout-row">
          <strong style={{ color: live }}>● Moving z = {h}</strong>
          {pin !== null && <strong style={{ color: fixed }}>■ Pinned z = {pin}</strong>}
        </div>
        <label>
          Height z
          <input
            type="range"
            className="range-slider"
            min={meta.cMin}
            max={meta.cMax}
            step=".05"
            value={h}
            onChange={(e) => setH(+e.target.value)}
          />
        </label>
        <div className="preset-pills">
          <button className="btn btn-sm" onClick={() => setPin(pin === null ? h : null)}>
            {pin === null ? 'Pin height' : 'Unpin'}
          </button>
          {id === 'saddle' && (
            <>
              <button
                className="btn btn-sm"
                onClick={() => {
                  setH(0.8);
                  setPin(-0.8);
                }}
              >
                Compare ±0.8
              </button>
              <button
                className="btn btn-sm"
                onClick={() => {
                  setH(0);
                  setPin(null);
                }}
              >
                Zero cut
              </button>
            </>
          )}
          <button className="btn btn-sm" aria-pressed={plane} onClick={() => setPlane(!plane)}>
            {plane ? 'Hide plane' : 'Show plane'}
          </button>
          <button className="btn btn-sm" onClick={resetView}>
            Reset view
          </button>
        </div>
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">One height per location</h2>
        <MathTex tex={meta.formulaTex} />
        {id === 'twin-peaks' && (
          <div>
            Here r₁² and r₂² are squared distances from (0.95, 0.45) and (−0.95, −0.5), each divided
            by 0.9.
          </div>
        )}
        <div>
          The map looks down at the surface. Each contour connects points of equal height. The two
          dots show one location.
        </div>
        <div className="insight-callout">
          {pin === null
            ? meta.note
            : pin === h
              ? 'The two cuts coincide. Move one height and watch them separate.'
              : `At a crossing one input (x, y) would have to give both ${h} and ${pin}. A function gives only one height.`}
        </div>
        {id === 'saddle' && (
          <div>At zero, x² = y². Both y = x and y = −x belong to the same level.</div>
        )}
      </aside>
    </div>
  );
}
export default MultivariableSurfacesContoursViz;
