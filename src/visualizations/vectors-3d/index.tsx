import { useMemo, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { Axes3D } from '../shared/Axes3D';
import { clamp, formatNum } from '../shared/plot';
import {
  arrowHead2D,
  build3DPolylinePath,
  project3D,
  type Camera3D,
  type Vec3,
} from '../shared/projection3d';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import {
  buildCoordinateBoxEdges,
  buildRightAngleCorner3D,
  computeVector3DMetrics,
  sampleGreatCircle3D,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

const DEFAULT_VEC: Vec3 = { x: 2.5, y: 2.0, z: 2.25 };

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  vec: Vec3;
  showBox: boolean;
  showShadow: boolean;
  showSphere: boolean;
  compareOctants: boolean;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'two-step-pythagoras',
    title: '1. Two-step 3D Pythagorean theorem',
    description:
      'Orbit around the prism: first x² + y² builds the amber floor diagonal, then adding z² lifts vertically to form the space diagonal √(x² + y² + z²).',
    vec: { x: 2.5, y: 2.0, z: 2.25 },
    showBox: true,
    showShadow: true,
    showSphere: false,
    compareOctants: false,
  },
  {
    id: 'zero-component-plane',
    title: '2. Zeroing one component pins v to a coordinate plane',
    description:
      'With y = 0, the 3D coordinate box collapses into a flat rectangle inside the xz-plane, and cos β = 0 means v sits at 90° to the y-axis.',
    vec: { x: 3.0, y: 0, z: 2.25 },
    showBox: true,
    showShadow: true,
    showSphere: false,
    compareOctants: false,
  },
  {
    id: 'octant-sphere',
    title: '3. Opposite octants share the same sphere of radius |v|',
    description:
      'Negating components moves P into Octant VI (−, +, −) while its antipodal twin (−x, −y, −z) sits across the origin—both pinned to the exact same sphere.',
    vec: { x: -2.5, y: 2.0, z: -2.25 },
    showBox: true,
    showShadow: true,
    showSphere: true,
    compareOctants: true,
  },
];

function Svg3DBadge({
  x,
  y,
  text,
  color = 'var(--text-primary)',
}: {
  x: number;
  y: number;
  text: string;
  color?: string;
}) {
  const w = Math.max(44, text.length * 7.4 + 28);
  const h = 21;
  const cx = clamp(x, w / 2 + 8, SVG_WIDTH - w / 2 - 8);
  const cy = clamp(y, h / 2 + 8, SVG_HEIGHT - h / 2 - 8);
  return (
    <g style={{ pointerEvents: 'none' }}>
      <rect
        x={cx - w / 2}
        y={cy - h / 2}
        width={w}
        height={h}
        rx={10.5}
        fill="var(--math-callout-bg)"
        stroke="var(--math-callout-border)"
        strokeWidth={1}
      />
      <text
        x={cx}
        y={cy + 4}
        textAnchor="middle"
        fontSize="11"
        fontWeight="600"
        fontFamily="var(--font-mono)"
        fill={color}
      >
        {text}
      </text>
    </g>
  );
}

export function Vectors3DViz() {
  const [vec, setVec] = useState<Vec3>(DEFAULT_VEC);
  const [showBox, setShowBox] = useState<boolean>(true);
  const [showShadow, setShowShadow] = useState<boolean>(true);
  const [showSphere, setShowSphere] = useState<boolean>(false);
  const [compareOctants, setCompareOctants] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const { yaw, pitch, isOrbiting, resetView, orbitHandlers } = useOrbitCamera({
    yaw: 0.65,
    pitch: 0.45,
  });

  const camera: Camera3D = useMemo(
    () => ({
      yaw,
      pitch,
      scale: 44,
      cx: 400,
      cy: 280,
      distance: 22,
    }),
    [yaw, pitch],
  );

  const metrics = useMemo(() => computeVector3DMetrics(vec), [vec]);

  const originProj = useMemo(() => project3D({ x: 0, y: 0, z: 0 }, camera), [camera]);
  const pProj = useMemo(() => project3D(vec, camera), [vec, camera]);
  const floorProj = useMemo(
    () => project3D({ x: vec.x, y: vec.y, z: 0 }, camera),
    [vec.x, vec.y, camera],
  );
  const pxProj = useMemo(() => project3D({ x: vec.x, y: 0, z: 0 }, camera), [vec.x, camera]);
  const pyProj = useMemo(() => project3D({ x: 0, y: vec.y, z: 0 }, camera), [vec.y, camera]);
  const pzProj = useMemo(() => project3D({ x: 0, y: 0, z: vec.z }, camera), [vec.z, camera]);

  const oppVec = useMemo(() => ({ x: -vec.x, y: -vec.y, z: -vec.z }), [vec]);
  const oppProj = useMemo(() => project3D(oppVec, camera), [oppVec, camera]);
  const oppFloorProj = useMemo(
    () => project3D({ x: oppVec.x, y: oppVec.y, z: 0 }, camera),
    [oppVec.x, oppVec.y, camera],
  );

  const boxEdges = useMemo(() => {
    if (!showBox) return [];
    return buildCoordinateBoxEdges(vec).map(([a, b], idx) => ({
      key: `box-${idx}`,
      a: project3D(a, camera),
      b: project3D(b, camera),
    }));
  }, [showBox, vec, camera]);

  const rightAnglePath = useMemo(() => {
    const corner = buildRightAngleCorner3D(vec, 0.32);
    if (!corner) return '';
    return build3DPolylinePath(corner, camera);
  }, [vec, camera]);

  const spherePaths = useMemo(() => {
    if (!showSphere || metrics.norm < 0.05) return [];
    return (['xy', 'xz', 'yz'] as const).map((plane) => ({
      plane,
      d: build3DPolylinePath(sampleGreatCircle3D(metrics.norm, plane, 72), camera),
    }));
  }, [showSphere, metrics.norm, camera]);

  const vArrow = useMemo(() => arrowHead2D(originProj, pProj, 10), [originProj, pProj]);
  const oppArrow = useMemo(() => arrowHead2D(originProj, oppProj, 9), [originProj, oppProj]);

  const floorMidProj = useMemo(
    () => project3D({ x: vec.x * 0.5, y: vec.y * 0.5, z: 0 }, camera),
    [vec.x, vec.y, camera],
  );
  const riseMidProj = useMemo(
    () => project3D({ x: vec.x, y: vec.y, z: vec.z * 0.5 }, camera),
    [vec.x, vec.y, vec.z, camera],
  );

  const updateComponent = (axis: keyof Vec3, value: number) => {
    setVec((prev) => ({ ...prev, [axis]: value }));
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setVec(prompt.vec);
    setShowBox(prompt.showBox);
    setShowShadow(prompt.showShadow);
    setShowSphere(prompt.showSphere);
    setCompareOctants(prompt.compareOctants);
    setActivePromptId(prompt.id);
  };

  const intuitionText = useMemo(() => {
    if (metrics.norm < 1e-6) {
      return 'At the origin ⟨0, 0, 0⟩, the box, shadow, and sphere all collapse to a single point with zero length.';
    }
    if (Math.abs(vec.x) < 1e-6 || Math.abs(vec.y) < 1e-6 || Math.abs(vec.z) < 1e-6) {
      return `One component is zero, so P lies flat in the ${metrics.octant}—its corresponding direction cosine is 0 (90° from that axis).`;
    }
    if (compareOctants) {
      return 'Antipodal twins P(x, y, z) and −P(−x, −y, −z) point into opposite octants yet have the exact same magnitude √(x² + y² + z²).';
    }
    return 'Space magnitude builds in two right triangles: first floor diagonal d = √(x² + y²), then vertical rise |z| yields |v| = √(d² + z²).';
  }, [metrics.norm, metrics.octant, vec.x, vec.y, vec.z, compareOctants]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="3D vector visual overlays">
            <button
              type="button"
              className={`btn btn-sm ${showBox ? 'is-selected' : ''}`}
              onClick={() => {
                setShowBox((prev) => !prev);
                setActivePromptId('');
              }}
            >
              Coordinate Box
            </button>
            <button
              type="button"
              className={`btn btn-sm ${showShadow ? 'is-selected' : ''}`}
              onClick={() => {
                setShowShadow((prev) => !prev);
                setActivePromptId('');
              }}
            >
              xy-Shadow Triangle
            </button>
            <button
              type="button"
              className={`btn btn-sm ${showSphere ? 'is-selected' : ''}`}
              onClick={() => {
                setShowSphere((prev) => !prev);
                setActivePromptId('');
              }}
            >
              Sphere r = |v|
            </button>
            <button
              type="button"
              className={`btn btn-sm ${compareOctants ? 'is-selected' : ''}`}
              onClick={() => {
                setCompareOctants((prev) => !prev);
                setActivePromptId('');
              }}
            >
              Compare Octants
            </button>
          </div>

          <div className="preset-pills">
            <button type="button" className="btn btn-sm" onClick={resetView}>
              Reset View
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            style={{ cursor: isOrbiting ? 'grabbing' : 'grab' }}
            {...orbitHandlers}
            role="img"
            aria-label="Interactive orbitable 3D vector, coordinate prism, and sphere of radius r"
          >
            {/* Orbitable 3D axes & xy-floor grid */}
            <Axes3D camera={camera} range={4} showFloorGrid />

            {/* Optional sphere of radius |v| wireframe great circles */}
            {spherePaths.map((circle) => (
              <path
                key={circle.plane}
                d={circle.d}
                fill="none"
                stroke={circle.plane === 'xy' ? 'var(--math-tangent)' : 'var(--math-curve)'}
                strokeWidth={circle.plane === 'xy' ? 1.5 : 1.15}
                strokeDasharray={circle.plane === 'xy' ? undefined : '4 4'}
                opacity={circle.plane === 'xy' ? 0.55 : 0.36}
              />
            ))}

            {/* Coordinate box dashed prism edges */}
            {boxEdges.map((edge) => (
              <line
                key={edge.key}
                x1={edge.a.x}
                y1={edge.a.y}
                x2={edge.b.x}
                y2={edge.b.y}
                stroke="var(--text-muted)"
                strokeWidth={1.35}
                strokeDasharray="4 4"
                opacity={0.75}
              />
            ))}

            {/* Shaded vertical right triangle: O -> (x,y,0) -> (x,y,z) */}
            {showShadow && metrics.norm > 0.05 && (
              <g>
                <polygon
                  points={`${originProj.x},${originProj.y} ${floorProj.x},${floorProj.y} ${pProj.x},${pProj.y}`}
                  fill="var(--math-area)"
                  fillOpacity={0.16}
                />
                {/* Floor diagonal (0,0,0) -> (x,y,0) */}
                {metrics.xyNorm > 0.05 && (
                  <line
                    x1={originProj.x}
                    y1={originProj.y}
                    x2={floorProj.x}
                    y2={floorProj.y}
                    stroke="var(--math-secant)"
                    strokeWidth={2.5}
                    strokeLinecap="round"
                  />
                )}
                {/* Vertical rise (x,y,0) -> (x,y,z) */}
                {Math.abs(vec.z) > 0.05 && (
                  <line
                    x1={floorProj.x}
                    y1={floorProj.y}
                    x2={pProj.x}
                    y2={pProj.y}
                    stroke="var(--math-area)"
                    strokeWidth={2.5}
                    strokeLinecap="round"
                  />
                )}
                {/* 3D right-angle corner at (x,y,0) */}
                {rightAnglePath && (
                  <path
                    d={rightAnglePath}
                    fill="none"
                    stroke="var(--math-area)"
                    strokeWidth={1.6}
                  />
                )}
                {/* Midpoint labels for two Pythagoras steps */}
                {metrics.xyNorm > 0.5 && (
                  <Svg3DBadge
                    x={floorMidProj.x}
                    y={floorMidProj.y + 16}
                    text={`d_xy=${formatNum(metrics.xyNorm, 2)}`}
                    color="var(--math-secant)"
                  />
                )}
                {Math.abs(vec.z) > 0.5 && (
                  <Svg3DBadge
                    x={riseMidProj.x + 36}
                    y={riseMidProj.y}
                    text={`|z|=${formatNum(Math.abs(vec.z), 2)}`}
                    color="var(--math-area)"
                  />
                )}
              </g>
            )}

            {/* Optional antipodal opposite octant vector -v */}
            {compareOctants && metrics.norm > 0.05 && (
              <g>
                <line
                  x1={originProj.x}
                  y1={originProj.y}
                  x2={oppFloorProj.x}
                  y2={oppFloorProj.y}
                  stroke="var(--math-tangent)"
                  strokeWidth={1.4}
                  strokeDasharray="4 4"
                  opacity={0.65}
                />
                <line
                  x1={oppFloorProj.x}
                  y1={oppFloorProj.y}
                  x2={oppProj.x}
                  y2={oppProj.y}
                  stroke="var(--math-tangent)"
                  strokeWidth={1.4}
                  strokeDasharray="4 4"
                  opacity={0.65}
                />
                <line
                  x1={originProj.x}
                  y1={originProj.y}
                  x2={oppProj.x}
                  y2={oppProj.y}
                  stroke="var(--math-tangent)"
                  strokeWidth={2.4}
                  strokeDasharray="6 4"
                />
                {oppArrow && <polygon points={oppArrow} fill="var(--math-tangent)" />}
                <circle
                  cx={oppProj.x}
                  cy={oppProj.y}
                  r={5.5}
                  fill="var(--math-tangent)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={1.8}
                />
                <Svg3DBadge
                  x={oppProj.x}
                  y={oppProj.y + 20}
                  text={`-v (${formatNum(oppVec.x, 1)}, ${formatNum(oppVec.y, 1)}, ${formatNum(oppVec.z, 1)})`}
                  color="var(--math-tangent)"
                />
              </g>
            )}

            {/* Axis intercept markers */}
            <circle cx={pxProj.x} cy={pxProj.y} r={3.2} fill="var(--math-axis)" opacity={0.75} />
            <circle cx={pyProj.x} cy={pyProj.y} r={3.2} fill="var(--math-axis)" opacity={0.75} />
            <circle cx={pzProj.x} cy={pzProj.y} r={3.2} fill="var(--math-axis)" opacity={0.75} />
            {showShadow && (
              <circle cx={floorProj.x} cy={floorProj.y} r={3.8} fill="var(--math-secant)" />
            )}

            {/* Main 3D position vector v from origin to P(x,y,z) */}
            {metrics.norm > 0.04 && (
              <g>
                <line
                  x1={originProj.x}
                  y1={originProj.y}
                  x2={pProj.x}
                  y2={pProj.y}
                  stroke="var(--math-curve)"
                  strokeWidth={3.2}
                  strokeLinecap="round"
                />
                {vArrow && <polygon points={vArrow} fill="var(--math-curve)" />}
              </g>
            )}

            {/* Origin & tip P dot */}
            <circle cx={originProj.x} cy={originProj.y} r={4} fill="var(--math-axis)" />
            <circle
              cx={pProj.x}
              cy={pProj.y}
              r={6.8}
              fill="var(--math-handle-p)"
              stroke="var(--math-handle-ring)"
              strokeWidth={2.2}
            />
            <Svg3DBadge
              x={pProj.x}
              y={pProj.y - 22}
              text={`P(${formatNum(vec.x, 2)}, ${formatNum(vec.y, 2)}, ${formatNum(vec.z, 2)})`}
              color="var(--math-curve)"
            />

            {/* Top-left octant & drag hint pill */}
            <g style={{ pointerEvents: 'none' }}>
              <rect
                x={14}
                y={14}
                width={236}
                height={26}
                rx={13}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={132}
                y={31}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="600"
                fontFamily="var(--font-mono)"
                fill="var(--text-primary)"
              >
                {`${metrics.octant}  |  Drag to orbit`}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <span>
              Position <MathTex tex={String.raw`\vec{v}=\langle x,y,z\rangle`} />
            </span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            <span>
              Floor diagonal <MathTex tex={String.raw`\sqrt{x^2+y^2}`} />
            </span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <span>
              Vertical rise <MathTex tex="|z|" />
            </span>
          </span>
          {compareOctants && (
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
              <span>
                Opposite octant <MathTex tex={String.raw`-\vec{v}`} />
              </span>
            </span>
          )}
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>
                <MathTex tex="x" />-component
              </span>
              <span className="mono-val">x = {formatNum(vec.x, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-3.5}
              max={3.5}
              step={0.25}
              value={vec.x}
              onChange={(e) => updateComponent('x', Number(e.target.value))}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>
                <MathTex tex="y" />-component
              </span>
              <span className="mono-val">y = {formatNum(vec.y, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-3.5}
              max={3.5}
              step={0.25}
              value={vec.y}
              onChange={(e) => updateComponent('y', Number(e.target.value))}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>
                <MathTex tex="z" />-component
              </span>
              <span className="mono-val">z = {formatNum(vec.z, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-3.5}
              max={3.5}
              step={0.25}
              value={vec.z}
              onChange={(e) => updateComponent('z', Number(e.target.value))}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">3D Prism &amp; Direction Cosines</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Floor diagonal</span>
            <MathTex
              tex={String.raw`\sqrt{x^2+y^2} = ${formatNum(metrics.xyNorm, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Space magnitude</span>
            <MathTex
              tex={String.raw`|\vec{v}| = \sqrt{x^2+y^2+z^2} = ${formatNum(metrics.norm, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Direction cosines</span>
            <MathTex
              tex={
                metrics.norm > 1e-6
                  ? String.raw`(${formatNum(metrics.cosAlpha, 2)},\; ${formatNum(metrics.cosBeta, 2)},\; ${formatNum(metrics.cosGamma, 2)})`
                  : String.raw`\text{undefined at }\vec{0}`
              }
            />
          </div>
          <div className="readout-row">
            <span>Axis angles</span>
            <span className="mono-val">
              {metrics.alphaDeg !== null && metrics.betaDeg !== null && metrics.gammaDeg !== null
                ? `α=${formatNum(metrics.alphaDeg, 1)}°, β=${formatNum(metrics.betaDeg, 1)}°, γ=${formatNum(metrics.gammaDeg, 1)}°`
                : '—'}
            </span>
          </div>
          <div className="readout-row">
            <span>Unit sphere identity</span>
            <MathTex
              tex={String.raw`\cos^2\alpha+\cos^2\beta+\cos^2\gamma = ${formatNum(metrics.cosSumSquares, 2)}`}
            />
          </div>
        </div>

        <div className="insight-callout">{intuitionText}</div>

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

export default Vectors3DViz;
