import { useMemo, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { Axes3D } from '../shared/Axes3D';
import { formatNum } from '../shared/plot';
import {
  add3,
  arrowHead2D,
  build3DPolylinePath,
  dot3,
  norm3,
  normalize3,
  project3D,
  scale3,
  type Camera3D,
  type Vec3,
} from '../shared/projection3d';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import {
  buildPlaneQuads,
  buildRightAngleAtPoint,
  computePlaneBasis,
  evaluateLinePlaneIntersection,
  evaluatePointToPlane,
  isPointInFrontOfPlane,
  type LinesPlanesMode,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  mode: LinesPlanesMode;
  normal: Vec3;
  d: number;
  r0: Vec3;
  v: Vec3;
  t: number;
  q: Vec3;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'normal-tilt',
    title: '1. Normal vector uniquely pins plane tilt',
    description:
      'Tilt n = <nx, ny, nz> and keep d fixed: the plane always pivots perpendicular to n, while shifting d slides the plane parallel to itself along n.',
    mode: 'plane-normal',
    normal: { x: 0.7, y: 0.5, z: 1.2 },
    d: 0.8,
    r0: { x: -1.6, y: -1.2, z: 2.0 },
    v: { x: 1.0, y: 0.8, z: -1.2 },
    t: 0.9,
    q: { x: 1.5, y: 0.6, z: 2.8 },
  },
  {
    id: 'parallel-line',
    title: '2. When does the plane contain the line?',
    description:
      'Keep n and v fixed. Move Plane offset d one step from 1.0 to 1.1. Does the shifted plane meet any point on the line?',
    mode: 'line-plane',
    normal: { x: 0.4, y: 0.3, z: 1.0 },
    d: 1.0,
    r0: { x: -1.5, y: -1.0, z: 2.0 },
    v: { x: 1.0, y: 0.8, z: -0.64 },
    t: 0.8,
    q: { x: 1.5, y: 0.6, z: 2.8 },
  },
  {
    id: 'orthogonal-dist',
    title: '3. Orthogonal projection minimizes distance from Q to plane',
    description:
      'Compare the dashed perpendicular segment QF against the slanted ray QP0: only projecting parallel to n hits the closest point F on the plane.',
    mode: 'point-distance',
    normal: { x: 0.4, y: 0.3, z: 1.0 },
    d: 0.6,
    r0: { x: -1.6, y: -1.2, z: 2.0 },
    v: { x: 1.0, y: 0.8, z: -1.2 },
    t: 0.9,
    q: { x: 1.4, y: 0.7, z: 2.8 },
  },
];

function LabelPill({
  x,
  y,
  text,
  color,
}: {
  x: number;
  y: number;
  text: string;
  color: string;
}) {
  const w = Math.max(26, text.length * 7.8 + 16);
  const h = 20;
  return (
    <g transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)})`} pointerEvents="none">
      <rect
        x={-w / 2}
        y={-h / 2}
        width={w}
        height={h}
        rx={5}
        fill="var(--math-callout-bg)"
        stroke="var(--math-callout-border)"
        strokeWidth={1}
      />
      <text
        x={0}
        y={4}
        textAnchor="middle"
        fill={color}
        fontSize="11.5"
        fontWeight="700"
        fontFamily="var(--font-mono)"
      >
        {text}
      </text>
    </g>
  );
}

export function LinesPlanes3DViz() {
  const [mode, setMode] = useState<LinesPlanesMode>('plane-normal');
  const [normal, setNormal] = useState<Vec3>({ x: 0.4, y: 0.3, z: 1.0 });
  const [d, setD] = useState<number>(0.6);
  const [r0, setR0] = useState<Vec3>({ x: -1.6, y: -1.2, z: 2.0 });
  const [v, setV] = useState<Vec3>({ x: 1.0, y: 0.8, z: -1.2 });
  const [t, setT] = useState<number>(0.9);
  const [q, setQ] = useState<Vec3>({ x: 1.4, y: 0.7, z: 2.8 });
  const [activePromptId, setActivePromptId] = useState<string>('');

  const { yaw, pitch, resetView, orbitHandlers } = useOrbitCamera({
    yaw: 0.72,
    pitch: 0.42,
  });

  const camera: Camera3D = useMemo(
    () => ({
      yaw,
      pitch,
      scale: 48,
      cx: 400,
      cy: 295,
      distance: 18,
    }),
    [yaw, pitch],
  );

  const basis = useMemo(() => computePlaneBasis(normal, d), [normal, d]);
  const planeQuads = useMemo(
    () => buildPlaneQuads(normal, d, camera, 2.75, 8),
    [normal, d, camera],
  );

  const lineEval = useMemo(
    () => evaluateLinePlaneIntersection(normal, d, r0, v, t),
    [normal, d, r0, v, t],
  );

  const pointEval = useMemo(() => evaluatePointToPlane(normal, d, q), [normal, d, q]);

  // Normal display arrow from P0 (clamped visually to length <= 2.2)
  const nLen = norm3(basis.nSafe);
  const nArrowVec = scale3(basis.nHat, Math.min(2.2, Math.max(0.8, nLen)));
  const nTipWorld = add3(basis.p0, nArrowVec);
  const p0Proj = project3D(basis.p0, camera);
  const nTipProj = project3D(nTipWorld, camera);
  const nArrowHead = arrowHead2D(p0Proj, nTipProj, 9);
  const nLabelProj = project3D(add3(nTipWorld, scale3(basis.nHat, 0.28)), camera);
  const normalSq = buildRightAngleAtPoint(basis.p0, basis.e1, basis.nHat, 0.32);
  const normalSqPath = normalSq ? build3DPolylinePath(normalSq, camera) : '';
  const normalInFront = isPointInFrontOfPlane(nTipWorld, normal, d, camera);

  // Line segments split by plane when intersecting
  const lineParts = useMemo(() => {
    if (lineEval.isParallel || lineEval.tInt === null || !lineEval.intersection) {
      const mid = add3(r0, scale3(v, (lineEval.tMin + lineEval.tMax) / 2));
      return {
        behind: [] as Array<{ a: Vec3; b: Vec3 }>,
        front: [] as Array<{ a: Vec3; b: Vec3 }>,
        whole: [{ a: lineEval.lineStart, b: lineEval.lineEnd }],
        wholeInFront: isPointInFrontOfPlane(mid, normal, d, camera),
      };
    }

    const tInt = lineEval.tInt;
    const pInt = lineEval.intersection;
    const behind: Array<{ a: Vec3; b: Vec3 }> = [];
    const front: Array<{ a: Vec3; b: Vec3 }> = [];

    if (tInt > lineEval.tMin + 1e-3) {
      const mid1 = add3(r0, scale3(v, (lineEval.tMin + tInt) / 2));
      const seg = { a: lineEval.lineStart, b: pInt };
      if (isPointInFrontOfPlane(mid1, normal, d, camera)) front.push(seg);
      else behind.push(seg);
    }
    if (lineEval.tMax > tInt + 1e-3) {
      const mid2 = add3(r0, scale3(v, (tInt + lineEval.tMax) / 2));
      const seg = { a: pInt, b: lineEval.lineEnd };
      if (isPointInFrontOfPlane(mid2, normal, d, camera)) front.push(seg);
      else behind.push(seg);
    }
    return { behind, front, whole: [] as Array<{ a: Vec3; b: Vec3 }>, wholeInFront: true };
  }, [lineEval, r0, v, normal, d, camera]);

  const pointTProj = project3D(lineEval.pointAtT, camera);
  const r0Proj = project3D(r0, camera);
  const vTipWorld = add3(r0, normalize3(v));
  const vTipProj = project3D(vTipWorld, camera);
  const vArrowHead = arrowHead2D(r0Proj, vTipProj, 8);
  const pointTInFront = isPointInFrontOfPlane(lineEval.pointAtT, normal, d, camera);

  const qProj = project3D(pointEval.q, camera);
  const footProj = project3D(pointEval.foot, camera);
  const qInFront = isPointInFrontOfPlane(pointEval.q, normal, d, camera);
  const footDir =
    norm3({
      x: pointEval.foot.x - basis.p0.x,
      y: pointEval.foot.y - basis.p0.y,
      z: pointEval.foot.z - basis.p0.z,
    }) > 0.12
      ? {
          x: basis.p0.x - pointEval.foot.x,
          y: basis.p0.y - pointEval.foot.y,
          z: basis.p0.z - pointEval.foot.z,
        }
      : basis.e1;
  const footSq = buildRightAngleAtPoint(
    pointEval.foot,
    footDir,
    {
      x: pointEval.q.x - pointEval.foot.x,
      y: pointEval.q.y - pointEval.foot.y,
      z: pointEval.q.z - pointEval.foot.z,
    },
    0.3,
  );
  const footSqPath = footSq ? build3DPolylinePath(footSq, camera) : '';

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setMode(prompt.mode);
    setNormal(prompt.normal);
    setD(prompt.d);
    setR0(prompt.r0);
    setV(prompt.v);
    setT(prompt.t);
    setQ(prompt.q);
    setActivePromptId(prompt.id);
  };

  const renderNormalVector = () => (
    <g>
      {normalSqPath && (
        <path
          d={normalSqPath}
          fill="none"
          stroke="var(--math-tangent)"
          strokeWidth={1.35}
          strokeOpacity={0.8}
        />
      )}
      <line
        x1={p0Proj.x}
        y1={p0Proj.y}
        x2={nTipProj.x}
        y2={nTipProj.y}
        stroke="var(--math-tangent)"
        strokeWidth={2.8}
        strokeLinecap="round"
      />
      {nArrowHead && <polygon points={nArrowHead} fill="var(--math-tangent)" />}
      <circle
        cx={p0Proj.x}
        cy={p0Proj.y}
        r={4.2}
        fill="var(--math-area)"
        stroke="var(--math-canvas-bg)"
        strokeWidth={1.5}
      />
      <LabelPill x={nLabelProj.x} y={nLabelProj.y} text="n" color="var(--math-tangent)" />
      <LabelPill x={p0Proj.x - 20} y={p0Proj.y + 16} text="P0" color="var(--math-area)" />
    </g>
  );

  const renderLineSegment = (seg: { a: Vec3; b: Vec3 }, key: string) => {
    const p1 = project3D(seg.a, camera);
    const p2 = project3D(seg.b, camera);
    return (
      <line
        key={key}
        x1={p1.x}
        y1={p1.y}
        x2={p2.x}
        y2={p2.y}
        stroke="var(--math-curve)"
        strokeWidth={2.7}
        strokeLinecap="round"
      />
    );
  };

  const renderPointDistance = () => (
    <g>
      {/* Comparison slanted line Q -> P0 */}
      <line
        x1={qProj.x}
        y1={qProj.y}
        x2={p0Proj.x}
        y2={p0Proj.y}
        stroke="var(--text-muted)"
        strokeWidth={1.3}
        strokeDasharray="3 4"
        opacity={0.7}
      />
      {/* Orthogonal projection Q -> F */}
      <line
        x1={qProj.x}
        y1={qProj.y}
        x2={footProj.x}
        y2={footProj.y}
        stroke="var(--math-tangent)"
        strokeWidth={2.6}
        strokeDasharray="6 4"
      />
      {footSqPath && (
        <path
          d={footSqPath}
          fill="none"
          stroke="var(--math-tangent)"
          strokeWidth={1.4}
        />
      )}
      <circle
        cx={footProj.x}
        cy={footProj.y}
        r={4.5}
        fill="var(--math-area)"
        stroke="var(--math-canvas-bg)"
        strokeWidth={1.5}
      />
      <circle
        cx={qProj.x}
        cy={qProj.y}
        r={5.5}
        fill="var(--math-handle-q)"
        stroke="var(--math-handle-ring)"
        strokeWidth={2}
      />
      <LabelPill x={qProj.x + 18} y={qProj.y - 16} text="Q" color="var(--math-handle-q)" />
      <LabelPill x={footProj.x + 18} y={footProj.y + 14} text="F" color="var(--math-area)" />
    </g>
  );

  const insightText = useMemo(() => {
    if (mode === 'plane-normal') {
      return `Every vector P − P0 lying inside the plane is perpendicular to n = ⟨${formatNum(basis.nSafe.x, 1)}, ${formatNum(basis.nSafe.y, 1)}, ${formatNum(basis.nSafe.z, 1)}⟩, giving n · (P − P0) = 0.`;
    }
    if (mode === 'line-plane') {
      if (lineEval.isParallel) {
        const outcome = lineEval.liesInPlane
          ? 'The plane has the same offset, so it contains the entire line.'
          : 'The plane has a different offset, so it misses the entire line.';
        return `Since n · v = 0, every point on the line has n · r(t) = n · r₀ = ${formatNum(dot3(basis.nSafe, r0), 2)}. ${outcome}`;
      }
      return `Solving n · (r0 + t v) = d gives t = ${formatNum(lineEval.tInt ?? 0, 2)}. Slide t toward ${formatNum(lineEval.tInt ?? 0, 2)} to land right on the piercing point P_int!`;
    }
    return `Dropping perpendicular from Q parallel to n gives the shortest possible distance D = |n · (Q − P0)| / |n| = ${formatNum(pointEval.distance, 3)} at foot F.`;
  }, [mode, basis.nSafe, lineEval, r0, pointEval.distance]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Lines and planes 3D modes">
            <button
              type="button"
              className={`btn btn-sm ${mode === 'plane-normal' ? 'is-selected' : ''}`}
              onClick={() => {
                setMode('plane-normal');
                setActivePromptId('');
              }}
            >
              Plane & Normal
            </button>
            <button
              type="button"
              className={`btn btn-sm ${mode === 'line-plane' ? 'is-selected' : ''}`}
              onClick={() => {
                setMode('line-plane');
                setActivePromptId('');
              }}
            >
              Line Piercing Plane
            </button>
            <button
              type="button"
              className={`btn btn-sm ${mode === 'point-distance' ? 'is-selected' : ''}`}
              onClick={() => {
                setMode('point-distance');
                setActivePromptId('');
              }}
            >
              Point-to-Plane Distance
            </button>
          </div>
          <button type="button" className="btn btn-sm" onClick={resetView}>
            Reset View
          </button>
        </div>

        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            role="img"
            aria-label="3D Lines, planes, and normal vectors interactive stage"
            style={{ cursor: 'grab' }}
            {...orbitHandlers}
          >
            <Axes3D camera={camera} range={4} />

            {/* Elements behind plane */}
            {!normalInFront && renderNormalVector()}
            {mode === 'line-plane' && (
              <g>
                {lineParts.whole.length > 0 &&
                  !lineParts.wholeInFront &&
                  lineParts.whole.map((seg, i) => renderLineSegment(seg, `lw-b-${i}`))}
                {lineParts.behind.map((seg, i) => renderLineSegment(seg, `lb-${i}`))}
                {!pointTInFront && (
                  <g>
                    <circle
                      cx={pointTProj.x}
                      cy={pointTProj.y}
                      r={5.5}
                      fill="var(--math-handle-p)"
                      stroke="var(--math-handle-ring)"
                      strokeWidth={2}
                    />
                    <LabelPill
                      x={pointTProj.x + 24}
                      y={pointTProj.y - 14}
                      text="r(t)"
                      color="var(--math-handle-p)"
                    />
                  </g>
                )}
              </g>
            )}
            {mode === 'point-distance' && !qInFront && renderPointDistance()}

            {/* Tilted Plane Surface */}
            <g>
              {planeQuads.map((quad, idx) => (
                <polygon
                  key={`pl-${idx}`}
                  points={quad.svgPoints}
                  fill="var(--math-area)"
                  fillOpacity={0.14 + 0.24 * quad.shade}
                  stroke="var(--math-area)"
                  strokeOpacity={0.28}
                  strokeWidth={0.75}
                />
              ))}
            </g>

            {/* Elements in front of plane */}
            {normalInFront && renderNormalVector()}

            {mode === 'line-plane' && (
              <g>
                {lineParts.whole.length > 0 &&
                  lineParts.wholeInFront &&
                  lineParts.whole.map((seg, i) => renderLineSegment(seg, `lw-f-${i}`))}
                {lineParts.front.map((seg, i) => renderLineSegment(seg, `lf-${i}`))}

                {/* Direction vector v arrow at r0 */}
                <line
                  x1={r0Proj.x}
                  y1={r0Proj.y}
                  x2={vTipProj.x}
                  y2={vTipProj.y}
                  stroke="var(--math-secant)"
                  strokeWidth={2.6}
                />
                {vArrowHead && <polygon points={vArrowHead} fill="var(--math-secant)" />}

                {/* Exact piercing point P_int */}
                {lineEval.intersection && (
                  <g>
                    {(() => {
                      const pIntProj = project3D(lineEval.intersection, camera);
                      return (
                        <>
                          <circle
                            cx={pIntProj.x}
                            cy={pIntProj.y}
                            r={6.5}
                            fill="var(--math-tangent)"
                            stroke="var(--math-canvas-bg)"
                            strokeWidth={2}
                          />
                          <LabelPill
                            x={pIntProj.x - 28}
                            y={pIntProj.y + 18}
                            text="P_int"
                            color="var(--math-tangent)"
                          />
                        </>
                      );
                    })()}
                  </g>
                )}

                {pointTInFront && (
                  <g>
                    <circle
                      cx={pointTProj.x}
                      cy={pointTProj.y}
                      r={5.5}
                      fill="var(--math-handle-p)"
                      stroke="var(--math-handle-ring)"
                      strokeWidth={2}
                    />
                    <LabelPill
                      x={pointTProj.x + 24}
                      y={pointTProj.y - 14}
                      text="r(t)"
                      color="var(--math-handle-p)"
                    />
                  </g>
                )}
              </g>
            )}

            {mode === 'point-distance' && qInFront && renderPointDistance()}

            <g transform="translate(14, 14)" pointerEvents="none">
              <rect
                x={0}
                y={0}
                width={208}
                height={24}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={10}
                y={16}
                fill="var(--text-secondary)"
                fontSize="11"
                fontFamily="var(--font-mono)"
              >
                Drag anywhere to orbit 3D
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <span>Plane</span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            <span>
              {mode === 'point-distance'
                ? 'Normal n & distance QF'
                : mode === 'line-plane'
                  ? 'Normal n & piercing P_int'
                  : 'Normal vector n'}
            </span>
          </span>
          {mode === 'line-plane' && (
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
              <span>Line r(t) = r0 + t v</span>
            </span>
          )}
          {mode === 'point-distance' && (
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: 'var(--math-handle-q)' }} />
              <span>Point Q</span>
            </span>
          )}
        </div>

        <div
          className="viz-controls-row"
          style={{
            gridTemplateColumns:
              mode === 'plane-normal'
                ? 'repeat(4, minmax(0, 1fr))'
                : 'repeat(3, minmax(0, 1fr))',
          }}
        >
          {mode === 'plane-normal' && (
            <>
              <label className="control-field">
                <div className="control-label-row">
                  <span>Normal nₓ</span>
                  <span className="mono-val">{formatNum(normal.x, 1)}</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={-2}
                  max={2}
                  step={0.1}
                  value={normal.x}
                  onChange={(e) => {
                    setNormal((prev) => ({ ...prev, x: Number(e.target.value) }));
                    setActivePromptId('');
                  }}
                />
              </label>
              <label className="control-field">
                <div className="control-label-row">
                  <span>Normal nᵧ</span>
                  <span className="mono-val">{formatNum(normal.y, 1)}</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={-2}
                  max={2}
                  step={0.1}
                  value={normal.y}
                  onChange={(e) => {
                    setNormal((prev) => ({ ...prev, y: Number(e.target.value) }));
                    setActivePromptId('');
                  }}
                />
              </label>
              <label className="control-field">
                <div className="control-label-row">
                  <span>Normal n_z</span>
                  <span className="mono-val">{formatNum(normal.z, 1)}</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={-2}
                  max={2}
                  step={0.1}
                  value={normal.z}
                  onChange={(e) => {
                    setNormal((prev) => ({ ...prev, z: Number(e.target.value) }));
                    setActivePromptId('');
                  }}
                />
              </label>
              <label className="control-field">
                <div className="control-label-row">
                  <span>Offset d</span>
                  <span className="mono-val">{formatNum(d, 1)}</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={-2.5}
                  max={2.5}
                  step={0.1}
                  value={d}
                  onChange={(e) => {
                    setD(Number(e.target.value));
                    setActivePromptId('');
                  }}
                />
              </label>
            </>
          )}

          {mode === 'line-plane' && (
            <>
              <label className="control-field">
                <div className="control-label-row">
                  <span>Line parameter t</span>
                  <span className="mono-val">{formatNum(t, 2)}</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={-2.5}
                  max={2.5}
                  step={0.05}
                  value={t}
                  onChange={(e) => {
                    setT(Number(e.target.value));
                    setActivePromptId('');
                  }}
                />
              </label>
              <label className="control-field">
                <div className="control-label-row">
                  <span>Direction v_z</span>
                  <span className="mono-val">{formatNum(v.z, 2)}</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={-2}
                  max={2}
                  step={0.04}
                  value={v.z}
                  onChange={(e) => {
                    setV((prev) => ({ ...prev, z: Number(e.target.value) }));
                    setActivePromptId('');
                  }}
                />
              </label>
              <label className="control-field">
                <div className="control-label-row">
                  <span>Plane offset d</span>
                  <span className="mono-val">{formatNum(d, 1)}</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={-2.5}
                  max={2.5}
                  step={0.1}
                  value={d}
                  onChange={(e) => {
                    setD(Number(e.target.value));
                    setActivePromptId('');
                  }}
                />
              </label>
            </>
          )}

          {mode === 'point-distance' && (
            <>
              <label className="control-field">
                <div className="control-label-row">
                  <span>Point z_Q</span>
                  <span className="mono-val">{formatNum(q.z, 1)}</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={-3.2}
                  max={3.2}
                  step={0.1}
                  value={q.z}
                  onChange={(e) => {
                    setQ((prev) => ({ ...prev, z: Number(e.target.value) }));
                    setActivePromptId('');
                  }}
                />
              </label>
              <label className="control-field">
                <div className="control-label-row">
                  <span>Point x_Q</span>
                  <span className="mono-val">{formatNum(q.x, 1)}</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={-2.5}
                  max={2.5}
                  step={0.1}
                  value={q.x}
                  onChange={(e) => {
                    setQ((prev) => ({ ...prev, x: Number(e.target.value) }));
                    setActivePromptId('');
                  }}
                />
              </label>
              <label className="control-field">
                <div className="control-label-row">
                  <span>Plane offset d</span>
                  <span className="mono-val">{formatNum(d, 1)}</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={-2.5}
                  max={2.5}
                  step={0.1}
                  value={d}
                  onChange={(e) => {
                    setD(Number(e.target.value));
                    setActivePromptId('');
                  }}
                />
              </label>
            </>
          )}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Lines, Planes & Normals in Space</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Plane equation</span>
            <MathTex
              tex={String.raw`${formatNum(basis.nSafe.x, 1)}x + ${formatNum(basis.nSafe.y, 1)}y + ${formatNum(basis.nSafe.z, 1)}z = ${formatNum(d, 1)}`}
            />
          </div>
          <div className="readout-row">
            <span>Anchor point P₀</span>
            <MathTex
              tex={String.raw`P_0 = (${formatNum(basis.p0.x, 2)},\; ${formatNum(basis.p0.y, 2)},\; ${formatNum(basis.p0.z, 2)})`}
            />
          </div>
          {mode === 'line-plane' && (
            <>
              <div className="readout-row">
                <span>Dot test n · v</span>
                <MathTex tex={String.raw`\vec{n}\cdot\vec{v} = ${formatNum(lineEval.nDotV, 2)}`} />
              </div>
              <div className="readout-row">
                <span>Intersection</span>
                <MathTex
                  tex={
                    lineEval.intersection && lineEval.tInt !== null
                      ? String.raw`t = ${formatNum(lineEval.tInt, 2)},\; (${formatNum(lineEval.intersection.x, 2)}, ${formatNum(lineEval.intersection.y, 2)}, ${formatNum(lineEval.intersection.z, 2)})`
                      : lineEval.liesInPlane
                        ? String.raw`\text{Entire line}`
                        : String.raw`\text{No intersection}`
                  }
                />
              </div>
            </>
          )}
          {mode === 'point-distance' && (
            <>
              <div className="readout-row">
                <span>Point Q</span>
                <MathTex
                  tex={String.raw`Q = (${formatNum(q.x, 1)},\; ${formatNum(q.y, 1)},\; ${formatNum(q.z, 1)})`}
                />
              </div>
              <div className="readout-row">
                <span>Distance formula</span>
                <MathTex
                  tex={String.raw`D = \frac{|\vec{n}\cdot(Q - P_0)|}{|\vec{n}|} = ${formatNum(pointEval.distance, 3)}`}
                />
              </div>
            </>
          )}
        </div>

        <div className="insight-callout">{insightText}</div>

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>
            Try These Discoveries
          </h3>
          <div className="prompt-list">
            {DISCOVERY_PROMPTS.map((prompt) => (
              <button
                key={prompt.id}
                type="button"
                className={`prompt-card ${activePromptId === prompt.id ? 'is-active' : ''}`}
                onClick={() => applyPrompt(prompt)}
              >
                <span className="prompt-title">{prompt.title}</span>
                <span className="prompt-desc">{prompt.description}</span>
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}

export default LinesPlanes3DViz;
