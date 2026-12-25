import { useMemo, useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import {
  Picker,
  Slider,
  ink,
  paper,
  curve,
  first,
  second,
  active,
  tangent,
  num,
} from '../shared/LinkedPlot';
import { fitOrbit } from '../shared/fitOrbit';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import { build3DPolylinePath, project3D, sortByDepth } from '../shared/projection3d';
import {
  getSolidSummary,
  verticalStick,
  buildSolidWireframeEdges,
  buildSolidShellQuads,
  sampleHorizontalSliceOutline,
  getSliceArea,
  densityFn,
  getYMaxAt,
  getXMaxAtZ,
} from './math';
const solids = [
  { id: 'tetrahedron', label: 'Sloping roof', bound: '2.4-x-y' },
  { id: 'dome', label: 'Quarter dome', bound: '2.2-(x^2+y^2)/2' },
  { id: 'block', label: 'Block', bound: '2' },
] as const;
export function TripleIntegralBoxViz() {
  const [m, M] = useState<(typeof solids)[number]>(solids[0]),
    [mass, W] = useState(false),
    [slice, S] = useState(false),
    [h, H] = useState(0.8);
  const [base, B] = useState({ x: 0.55, y: 0.65 });
  const id = m.id,
    mode = mass ? 'mass' : 'volume';
  const summary = useMemo(() => getSolidSummary(id, mode), [id, mode]);
  const { xMaxBase: L, zMax } = summary;
  const { x, y, top, yMax } = verticalStick(id, base.x, base.y);
  const orbit = useOrbitCamera({ yaw: 0.72, pitch: 0.47 });
  const edges = useMemo(() => buildSolidWireframeEdges(id), [id]);
  const camera = useMemo(
    () =>
      fitOrbit(
        edges.flatMap((a) => a.points),
        orbit.yaw,
        orbit.pitch,
        209,
        203,
      ),
    [edges, orbit.yaw, orbit.pitch],
  );
  const shell = useMemo(() => sortByDepth(buildSolidShellQuads(id, camera)), [id, camera]);
  const X = (a: number) => 18 + (136 * a) / L,
    Y = (a: number) => 177 - (136 * a) / L;
  const floor = { x, y, z: 0 },
    cap = { x, y, z: top };
  const p = project3D(floor, camera),
    q = project3D(cap, camera);
  const poly = (z: number) =>
    sampleHorizontalSliceOutline(id, z)
      .map((a) => X(a.x) + ',' + Y(a.y))
      .join(' ');
  function drag(ev: PointerEvent<SVGSVGElement>) {
    const svg = ev.currentTarget;
    if (ev.type === 'pointerdown') svg.setPointerCapture(ev.pointerId);
    else if (!svg.hasPointerCapture(ev.pointerId)) return;
    const pt = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
    B(verticalStick(id, ((pt.x - 18) * L) / 136, ((177 - pt.y) * L) / 136));
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <Picker
          models={solids}
          current={m}
          choose={(a) => {
            M(a);
            B({ x: 0.55, y: 0.65 });
            H(0.8);
          }}
        />
        <p>Drag the floor dot. Where will the vertical stick be longest?</p>
        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            viewBox="0 0 390 277"
            style={{ aspectRatio: '390 / 277', touchAction: 'none' }}
            fontSize={13}
            fill={ink}
            role="img"
            aria-label="Top view with draggable floor point and rotating solid with its vertical stick"
          >
            <text x={12} y={19}>
              1 · Choose (x, y)
            </text>
            <text x={200} y={19}>
              2 · Rise to the roof
            </text>
            <svg
              width={180}
              height={205}
              onPointerDown={drag}
              onPointerMove={drag}
              style={{ cursor: 'crosshair' }}
            >
              <rect width="180" height="205" fill="transparent" />
              <polygon
                points={poly(0)}
                fill={curve}
                fillOpacity=".16"
                stroke={curve}
                strokeWidth={2}
              />
              {slice && <polygon points={poly(h)} fill={second} fillOpacity=".3" stroke={second} />}
              <path d={`M18 ${Y(y)}H${X(x)}`} stroke={ink} strokeDasharray="3 3" />
              <path d={`M${X(x)} 177V${Y(yMax)}`} stroke={first} strokeWidth={3} />
              <circle cx={X(x)} cy={Y(y)} r={5} fill={active} stroke={paper} />
              <text x={7} y={36}>
                y
              </text>
              <text x={160} y={190}>
                x
              </text>
              <text x={4} y={191}>
                0
              </text>
            </svg>
            <svg
              x={181}
              y={21}
              width={209}
              height={203}
              {...orbit.orbitHandlers}
              style={{ cursor: 'grab' }}
            >
              <rect width={209} height={203} fill="transparent" />
              {shell.map((a, i) => (
                <polygon
                  key={i}
                  points={a.svgPoints}
                  fill={curve}
                  fillOpacity={0.09 + 0.18 * a.shade}
                  stroke={curve}
                  strokeOpacity=".28"
                  strokeWidth=".55"
                />
              ))}
              {edges.map((a, i) => (
                <path
                  key={i}
                  d={build3DPolylinePath(a.points, camera)}
                  stroke={curve}
                  fill="none"
                />
              ))}
              {slice && (
                <g>
                  <path
                    d={build3DPolylinePath(sampleHorizontalSliceOutline(id, h), camera) + 'Z'}
                    stroke={second}
                    fill={second}
                    fillOpacity=".35"
                  />
                  {x <= getXMaxAtZ(id, h) && (
                    <path
                      d={build3DPolylinePath(
                        [
                          { x, y: 0, z: h },
                          { x, y: getYMaxAt(id, x, h), z: h },
                        ],
                        camera,
                      )}
                      stroke={first}
                      strokeWidth={2}
                    />
                  )}
                </g>
              )}
              <path
                d={build3DPolylinePath(
                  [
                    { x, y: 0, z: 0 },
                    { x, y: yMax, z: 0 },
                  ],
                  camera,
                )}
                stroke={first}
                strokeWidth={2}
              />
              <path
                d={build3DPolylinePath([floor, cap], camera)}
                stroke={tangent}
                strokeWidth={5}
              />
              <circle cx={q.x} cy={q.y} r={6} fill={paper} stroke={tangent} strokeWidth={2} />
              <circle cx={p.x} cy={p.y} r={4} fill={active} />
            </svg>
            <text x={12} y={224} fill={active}>
              ({num(x)}, {num(y)})
            </text>
            <text x={12} y={248}>
              0 ≤ y ≤ {num(yMax)}
            </text>
            <text x={195} y={248} fill={tangent} fontWeight="bold">
              0 ≤ z ≤ {num(top)}
            </text>
            <text x={12} y={269}>
              0 ≤ x ≤ {num(L)}
            </text>
            <text x={195} y={269}>
              {top === 0
                ? 'Floor meets roof'
                : slice
                  ? h <= top + 1e-12
                    ? 'Slice meets stick'
                    : 'Slice above stick'
                  : '● Floor   ○ Roof'}
            </text>
          </svg>
        </div>
        <div className="preset-pills">
          <button className="btn btn-sm" onClick={() => B({ x: 0, y: 0 })}>
            Origin
          </button>
          <button className="btn btn-sm" onClick={() => B({ x, y: yMax })}>
            Far edge
          </button>
          <button className="btn btn-sm" onClick={orbit.resetView}>
            Reset view
          </button>
        </div>
        <Slider
          label="Floor x"
          min={0}
          max={L}
          value={x}
          change={(u) => B(verticalStick(id, u, y))}
        />
        {yMax > 0 ? (
          <Slider label="Floor y" min={0} max={yMax} value={y} change={(v) => B({ x, y: v })} />
        ) : (
          <div>Only y = 0 fits at this x.</div>
        )}
        <label style={{ display: 'block', marginTop: 8 }}>
          <input type="checkbox" checked={slice} onChange={() => S(!slice)} /> Compare horizontal
          slices
        </label>
        {slice && (
          <>
            <Slider label="Slice z" min={0} max={zMax} value={h} change={H} />
            <div>
              Area ≈ {num(getSliceArea(id, h))} · Density ≈ {num(densityFn(h, mode))}
            </div>
            <div className="preset-pills">
              <button className="btn btn-sm" onClick={() => H(top)}>
                Through roof dot
              </button>
              <button className="btn btn-sm" onClick={() => H(summary.halfVolumeZ)}>
                Split volume equally
              </button>
            </div>
          </>
        )}
        <label style={{ display: 'block', marginTop: 8 }}>
          <input type="checkbox" checked={mass} onChange={() => W(!mass)} /> Use density 1 + z/2
        </label>
      </div>
      <aside className="surface-card viz-guide-panel">
        <h2 className="panel-heading">Where can the stick start?</h2>
        <p>
          Choose x. The bright line on the floor gives every allowed y at that x. Pick one and
          rotate the solid to follow the stick upward.
        </p>
        <MathTex tex={`0\\le z\\le ${m.bound}`} />
        <p>
          Integrate in z first to count one stick. Sweep through y to fill a vertical sheet, then
          through x to fill the solid. Compare the far edge with the origin.
        </p>
        <div className="math-readout-box">
          Volume ≈ {num(summary.volume)} · Mass ≈ {num(summary.mass)}
          <br />
          Balance height ≈ {num(summary.zCentroidMass)}
        </div>
        <p>
          Try horizontal slices. At a fixed height the shaded footprint shows which sticks reach it.
          If you split volume equally, will the top half hold half the mass?
        </p>
        {slice && (
          <div>
            Share of mass above the equal-volume cut ≈{' '}
            {num((100 * summary.massAboveHalfVol) / summary.mass)}%
          </div>
        )}
      </aside>
    </div>
  );
}
export default TripleIntegralBoxViz;
