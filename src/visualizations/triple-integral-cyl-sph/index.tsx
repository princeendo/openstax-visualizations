import { useMemo, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { Axes3D } from '../shared/Axes3D';
import { formatNum } from '../shared/plot';
import {
  build3DPolylinePath,
  project3D,
  sortByDepth,
  type Camera3D,
} from '../shared/projection3d';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import {
  buildCylindricalVoxelQuads,
  buildSphericalVoxelQuads,
  cylindricalToCartesian,
  getCylindricalMetrics,
  getSphericalIntervals,
  getSphericalMetrics,
  sampleArcPoints,
  sampleCircleXY,
  sampleMeridianArc,
  sphericalToCartesian,
  type VoxelMode,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  mode: VoxelMode;
  r: number;
  rho: number;
  theta: number;
  z: number;
  phi: number;
  delta: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'polar-pinch',
    title: '1. Why spherical dV carries sin(φ) near the poles',
    description:
      'Near φ = 0.14 rad (North Pole), the latitude circle radius r = ρ sin φ collapses toward the z-axis, pinching the θ-arc edge down to a thin wedge!',
    mode: 'spherical',
    r: 2.0,
    rho: 2.2,
    theta: 0.85,
    z: 1.0,
    phi: 0.14,
    delta: 0.42,
  },
  {
    id: 'cyl-one-r',
    title: '2. Why cylindrical dV has only ONE r factor',
    description:
      'In cylindrical coordinates, sliding z moves straight vertically without stretching, and sliding r moves straight radially—only the azimuth arc r dθ scales by r.',
    mode: 'cylindrical',
    r: 2.1,
    rho: 2.2,
    theta: 0.85,
    z: 1.0,
    phi: 0.9,
    delta: 0.45,
  },
  {
    id: 'equator-max',
    title: '3. Maximum voxel volume sits on the equator (φ = π/2)',
    description:
      'At φ = π/2, sin φ = 1 maximizes the parallel-of-latitude arc ρ sin φ dθ. Moving ρ outward doubles BOTH angular arcs, scaling dV as ρ²!',
    mode: 'spherical',
    r: 2.2,
    rho: 2.2,
    theta: 0.85,
    z: 0,
    phi: Number((Math.PI / 2).toFixed(2)),
    delta: 0.42,
  },
];

function EdgePill({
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
  const w = Math.max(36, text.length * 7.2 + 18);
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
        fontSize="11"
        fontWeight="700"
        fontFamily="var(--font-mono)"
      >
        {text}
      </text>
    </g>
  );
}

export function TripleIntegralCylSphViz() {
  const [mode, setMode] = useState<VoxelMode>('spherical');
  const [r, setR] = useState(1.8);
  const [rho, setRho] = useState(2.2);
  const [theta, setTheta] = useState(0.85);
  const [z, setZ] = useState(1.0);
  const [phi, setPhi] = useState(0.88);
  const [delta, setDelta] = useState(0.42);
  const [activePromptId, setActivePromptId] = useState('');

  const { yaw, pitch, resetView, orbitHandlers } = useOrbitCamera({
    yaw: 0.68,
    pitch: 0.42,
  });

  const camera: Camera3D = useMemo(
    () => ({
      yaw,
      pitch,
      scale: 66,
      cx: 400,
      cy: 300,
      distance: 18,
    }),
    [yaw, pitch],
  );

  const cylMetrics = useMemo(
    () => getCylindricalMetrics({ r, theta, z, delta }),
    [r, theta, z, delta],
  );
  const sphIntervals = useMemo(
    () => getSphericalIntervals({ rho, theta, phi, delta }),
    [rho, theta, phi, delta],
  );
  const sphMetrics = useMemo(
    () => getSphericalMetrics({ rho, theta, phi, delta }),
    [rho, theta, phi, delta],
  );

  const activeMetrics = mode === 'cylindrical' ? cylMetrics : sphMetrics;

  const sortedQuads = useMemo(() => {
    const raw =
      mode === 'cylindrical'
        ? buildCylindricalVoxelQuads({ r, theta, z, delta }, camera)
        : buildSphericalVoxelQuads({ rho, theta, phi, delta }, camera);
    return sortByDepth(raw);
  }, [mode, r, rho, theta, z, phi, delta, camera]);

  // Skeleton paths
  const cylBaseCirclePath = useMemo(
    () => build3DPolylinePath(sampleCircleXY(r, 0), camera),
    [r, camera],
  );
  const cylLevelCirclePath = useMemo(
    () => build3DPolylinePath(sampleCircleXY(r, z), camera),
    [r, z, camera],
  );

  const sphEquatorPath = useMemo(
    () => build3DPolylinePath(sampleCircleXY(rho, 0), camera),
    [rho, camera],
  );
  const sphLatRadius = rho * Math.sin(sphIntervals.phiMid);
  const sphLatZ = rho * Math.cos(sphIntervals.phiMid);
  const sphLatitudePath = useMemo(
    () => build3DPolylinePath(sampleCircleXY(sphLatRadius, sphLatZ), camera),
    [sphLatRadius, sphLatZ, camera],
  );
  const sphMeridianPath = useMemo(
    () => build3DPolylinePath(sampleMeridianArc(rho, theta), camera),
    [rho, theta, camera],
  );

  // Highlighted edge ribs on the voxel
  const edgePaths = useMemo(() => {
    if (mode === 'cylindrical') {
      const dr = cylMetrics.dr;
      const dt = cylMetrics.dtheta;
      const dz = cylMetrics.dThird;
      const radialPts = sampleArcPoints((s) =>
        cylindricalToCartesian(r + s * dr, theta, z),
      );
      const thetaPts = sampleArcPoints((s) =>
        cylindricalToCartesian(r, theta + s * dt, z),
      );
      const zPts = sampleArcPoints((s) =>
        cylindricalToCartesian(r, theta, z + s * dz),
      );
      return {
        radialPath: build3DPolylinePath(radialPts, camera),
        thetaPath: build3DPolylinePath(thetaPts, camera),
        thirdPath: build3DPolylinePath(zPts, camera),
        radialLabelPt: project3D(radialPts[Math.floor(radialPts.length / 2)], camera),
        thetaLabelPt: project3D(thetaPts[Math.floor(thetaPts.length / 2)], camera),
        thirdLabelPt: project3D(zPts[Math.floor(zPts.length / 2)], camera),
        anchorPt: project3D(cylindricalToCartesian(r, theta, z), camera),
      };
    }

    const { rho0, rho1, theta0, theta1, phi0, phi1 } = sphIntervals;
    const radialPts = sampleArcPoints((s) =>
      sphericalToCartesian(rho0 + s * (rho1 - rho0), theta0, phi0),
    );
    const thetaPts = sampleArcPoints((s) =>
      sphericalToCartesian(rho0, theta0 + s * (theta1 - theta0), phi0),
    );
    const phiPts = sampleArcPoints((s) =>
      sphericalToCartesian(rho0, theta0, phi0 + s * (phi1 - phi0)),
    );
    return {
      radialPath: build3DPolylinePath(radialPts, camera),
      thetaPath: build3DPolylinePath(thetaPts, camera),
      thirdPath: build3DPolylinePath(phiPts, camera),
      radialLabelPt: project3D(radialPts[Math.floor(radialPts.length / 2)], camera),
      thetaLabelPt: project3D(thetaPts[Math.floor(thetaPts.length / 2)], camera),
      thirdLabelPt: project3D(phiPts[Math.floor(phiPts.length / 2)], camera),
      anchorPt: project3D(sphericalToCartesian(rho0, theta0, phi0), camera),
    };
  }, [mode, r, theta, z, cylMetrics, sphIntervals, camera]);

  const originProj = project3D({ x: 0, y: 0, z: 0 }, camera);
  const floorProj = project3D(
    mode === 'cylindrical'
      ? { x: r * Math.cos(theta), y: r * Math.sin(theta), z: 0 }
      : {
          x: rho * Math.sin(phi) * Math.cos(theta),
          y: rho * Math.sin(phi) * Math.sin(theta),
          z: 0,
        },
    camera,
  );

  const applyPrompt = (p: DiscoveryPrompt) => {
    setMode(p.mode);
    setR(p.r);
    setRho(p.rho);
    setTheta(p.theta);
    setZ(p.z);
    setPhi(p.phi);
    setDelta(p.delta);
    setActivePromptId(p.id);
  };

  const insightText = useMemo(() => {
    if (mode === 'cylindrical') {
      return `Cylindrical voxel edges have lengths dr = ${formatNum(cylMetrics.dr, 2)}, r dθ = ${formatNum(cylMetrics.arcTheta, 2)}, and dz = ${formatNum(cylMetrics.arcPhiOrZ, 2)}. Only the θ-arc grows with r, giving dV = r dz dr dθ.`;
    }
    if (phi < 0.25 || phi > Math.PI - 0.25) {
      return `Near the pole (φ = ${formatNum(phi, 2)} rad), sin φ = ${formatNum(Math.sin(phi), 2)} pinches the latitude arc ρ sin φ dθ down to ${formatNum(sphMetrics.arcTheta, 3)}, collapsing voxel volume!`;
    }
    return `Spherical voxel edges are dρ = ${formatNum(sphMetrics.radialThickness, 2)}, ρ dφ = ${formatNum(sphMetrics.arcPhiOrZ, 2)}, and ρ sin φ dθ = ${formatNum(sphMetrics.arcTheta, 2)}—multiplying them gives dV = ρ² sin φ dρ dφ dθ.`;
  }, [mode, cylMetrics, sphMetrics, phi]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Coordinate voxel system">
            <button
              type="button"
              className={`btn btn-sm preset-chip ${mode === 'cylindrical' ? 'is-selected is-active' : ''}`}
              onClick={() => {
                setMode('cylindrical');
                setActivePromptId('');
              }}
            >
              Cylindrical Voxel: dV = r dz dr dθ
            </button>
            <button
              type="button"
              className={`btn btn-sm preset-chip ${mode === 'spherical' ? 'is-selected is-active' : ''}`}
              onClick={() => {
                setMode('spherical');
                setActivePromptId('');
              }}
            >
              Spherical Voxel: dV = ρ² sin(φ) dρ dφ dθ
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
            aria-label="Cylindrical and spherical differential volume element 3D interactive stage"
            style={{ cursor: 'grab' }}
            {...orbitHandlers}
          >
            <Axes3D camera={camera} range={3.6} />

            {/* Faint reference skeleton */}
            {mode === 'cylindrical' ? (
              <g>
                <path
                  d={cylBaseCirclePath}
                  fill="none"
                  stroke="var(--math-grid-major)"
                  strokeWidth={1.3}
                  strokeDasharray="4 4"
                />
                <path
                  d={cylLevelCirclePath}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth={1.25}
                  strokeOpacity={0.35}
                />
                <line
                  x1={originProj.x}
                  y1={originProj.y}
                  x2={floorProj.x}
                  y2={floorProj.y}
                  stroke="var(--math-secant)"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  strokeOpacity={0.7}
                />
                <line
                  x1={floorProj.x}
                  y1={floorProj.y}
                  x2={edgePaths.anchorPt.x}
                  y2={edgePaths.anchorPt.y}
                  stroke="var(--math-curve)"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  strokeOpacity={0.7}
                />
              </g>
            ) : (
              <g>
                <path
                  d={sphEquatorPath}
                  fill="none"
                  stroke="var(--math-grid-major)"
                  strokeWidth={1.3}
                  strokeDasharray="4 4"
                />
                <path
                  d={sphLatitudePath}
                  fill="none"
                  stroke="var(--math-secant)"
                  strokeWidth={1.4}
                  strokeOpacity={0.45}
                />
                <path
                  d={sphMeridianPath}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth={1.4}
                  strokeOpacity={0.42}
                />
                <line
                  x1={originProj.x}
                  y1={originProj.y}
                  x2={edgePaths.anchorPt.x}
                  y2={edgePaths.anchorPt.y}
                  stroke="var(--math-tangent)"
                  strokeWidth={1.6}
                  strokeDasharray="4 4"
                  strokeOpacity={0.7}
                />
              </g>
            )}

            {/* Depth-sorted 3D Differential Voxel Block */}
            <g>
              {sortedQuads.map((q, idx) => (
                <polygon
                  key={`vq-${idx}`}
                  points={q.svgPoints}
                  fill="var(--math-area)"
                  fillOpacity={0.2 + 0.56 * q.shade}
                  stroke="var(--math-area)"
                  strokeOpacity={0.48}
                  strokeWidth={0.7}
                />
              ))}
            </g>

            {/* Highlighted 3 orthogonal differential arc/edge ribs */}
            <path
              d={edgePaths.radialPath}
              fill="none"
              stroke="var(--math-tangent)"
              strokeWidth={3.2}
              strokeLinecap="round"
            />
            <path
              d={edgePaths.thetaPath}
              fill="none"
              stroke="var(--math-secant)"
              strokeWidth={3.2}
              strokeLinecap="round"
            />
            <path
              d={edgePaths.thirdPath}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth={3.2}
              strokeLinecap="round"
            />

            <circle
              cx={edgePaths.anchorPt.x}
              cy={edgePaths.anchorPt.y}
              r={4.5}
              fill="var(--math-handle-p)"
              stroke="var(--math-handle-ring)"
              strokeWidth={1.6}
            />

            <EdgePill
              x={edgePaths.radialLabelPt.x + 22}
              y={edgePaths.radialLabelPt.y - 12}
              text={mode === 'cylindrical' ? 'dr' : 'dρ'}
              color="var(--math-tangent)"
            />
            <EdgePill
              x={edgePaths.thetaLabelPt.x - 18}
              y={edgePaths.thetaLabelPt.y + 18}
              text={mode === 'cylindrical' ? 'r dθ' : 'ρ sin(φ) dθ'}
              color="var(--math-secant)"
            />
            <EdgePill
              x={edgePaths.thirdLabelPt.x - 24}
              y={edgePaths.thirdLabelPt.y - 10}
              text={mode === 'cylindrical' ? 'dz' : 'ρ dφ'}
              color="var(--math-curve)"
            />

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
            <span>Differential voxel ΔV</span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            <span>{mode === 'cylindrical' ? 'Radial thickness dr' : 'Radial thickness dρ'}</span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            <span>{mode === 'cylindrical' ? 'Azimuth arc r dθ' : 'Latitude arc ρ sin φ dθ'}</span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <span>{mode === 'cylindrical' ? 'Vertical edge dz' : 'Meridian arc ρ dφ'}</span>
          </span>
        </div>

        <div
          className="viz-controls-row"
          style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}
        >
          {mode === 'cylindrical' ? (
            <>
              <label className="control-field">
                <div className="control-label-row">
                  <span>Radius r</span>
                  <span className="mono-val">{formatNum(r, 2)}</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={0.5}
                  max={2.8}
                  step={0.05}
                  value={r}
                  onChange={(e) => {
                    setR(Number(e.target.value));
                    setActivePromptId('');
                  }}
                />
              </label>
              <label className="control-field">
                <div className="control-label-row">
                  <span>Azimuth θ</span>
                  <span className="mono-val">{formatNum(theta, 2)} rad</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={0}
                  max={6.28}
                  step={0.05}
                  value={theta}
                  onChange={(e) => {
                    setTheta(Number(e.target.value));
                    setActivePromptId('');
                  }}
                />
              </label>
              <label className="control-field">
                <div className="control-label-row">
                  <span>Height z</span>
                  <span className="mono-val">{formatNum(z, 2)}</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={-1.5}
                  max={2.0}
                  step={0.05}
                  value={z}
                  onChange={(e) => {
                    setZ(Number(e.target.value));
                    setActivePromptId('');
                  }}
                />
              </label>
            </>
          ) : (
            <>
              <label className="control-field">
                <div className="control-label-row">
                  <span>Radius ρ</span>
                  <span className="mono-val">{formatNum(rho, 2)}</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={0.5}
                  max={2.8}
                  step={0.05}
                  value={rho}
                  onChange={(e) => {
                    setRho(Number(e.target.value));
                    setActivePromptId('');
                  }}
                />
              </label>
              <label className="control-field">
                <div className="control-label-row">
                  <span>Azimuth θ</span>
                  <span className="mono-val">{formatNum(theta, 2)} rad</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={0}
                  max={6.28}
                  step={0.05}
                  value={theta}
                  onChange={(e) => {
                    setTheta(Number(e.target.value));
                    setActivePromptId('');
                  }}
                />
              </label>
              <label className="control-field">
                <div className="control-label-row">
                  <span>Zenith φ</span>
                  <span className="mono-val">{formatNum(phi, 2)} rad</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={0.12}
                  max={3.0}
                  step={0.02}
                  value={phi}
                  onChange={(e) => {
                    setPhi(Number(e.target.value));
                    setActivePromptId('');
                  }}
                />
              </label>
            </>
          )}

          <label className="control-field">
            <div className="control-label-row">
              <span>Step size Δ</span>
              <span className="mono-val">{formatNum(delta, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0.2}
              max={0.65}
              step={0.02}
              value={delta}
              onChange={(e) => {
                setDelta(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Cylindrical & Spherical Volume Elements</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Volume element</span>
            <MathTex
              tex={
                mode === 'cylindrical'
                  ? String.raw`dV = r\,dz\,dr\,d\theta`
                  : String.raw`dV = \rho^2 \sin\phi\,d\rho\,d\phi\,d\theta`
              }
            />
          </div>
          <div className="readout-row">
            <span>Jacobian factor</span>
            <MathTex
              tex={
                mode === 'cylindrical'
                  ? String.raw`r = ${formatNum(activeMetrics.jacobian, 3)}`
                  : String.raw`\rho^2 \sin\phi = ${formatNum(activeMetrics.jacobian, 3)}`
              }
            />
          </div>
          <div className="readout-row">
            <span>Voxel edge lengths</span>
            <MathTex
              tex={
                mode === 'cylindrical'
                  ? String.raw`${formatNum(activeMetrics.radialThickness, 2)} \times ${formatNum(activeMetrics.arcTheta, 2)} \times ${formatNum(activeMetrics.arcPhiOrZ, 2)}`
                  : String.raw`${formatNum(activeMetrics.radialThickness, 2)} \times ${formatNum(activeMetrics.arcPhiOrZ, 2)} \times ${formatNum(activeMetrics.arcTheta, 2)}`
              }
            />
          </div>
          <div className="readout-row">
            <span>ΔV approx / exact</span>
            <MathTex
              tex={String.raw`${formatNum(activeMetrics.approxVolume, 4)} \;/\; ${formatNum(activeMetrics.exactVolume, 4)}`}
            />
          </div>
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

export default TripleIntegralCylSphViz;
