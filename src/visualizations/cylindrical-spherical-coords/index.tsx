import { useMemo, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { Axes3D } from '../shared/Axes3D';
import { formatNum } from '../shared/plot';
import {
  arrowHead2D,
  build3DPolylinePath,
  project3D,
  scale3,
  type Camera3D,
} from '../shared/projection3d';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import {
  buildConeGenerators,
  buildCylinderRibs,
  fromCylindrical,
  fromSpherical,
  sampleAzimuthArc,
  sampleHorizontalCircle,
  sampleMeridianArc,
  sampleZenithArc,
  type CoordViewMode,
  type UnifiedPoint3D,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  mode: CoordViewMode;
  point: UnifiedPoint3D;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'equator',
    title: '1. Equator occurs at φ = π/2 where r = ρ and z = 0',
    description:
      'Set φ = π/2 (1.57 rad): sin φ = 1 and cos φ = 0, so P drops onto the xy-plane equator where cylindrical radius r equals spherical radius ρ.',
    mode: 'both',
    point: fromSpherical(2.6, 0.85, Math.PI / 2),
  },
  {
    id: 'poles',
    title: '2. North and south poles occur at φ = 0 and φ = π',
    description:
      'At φ = 0 (or π), sin φ = 0 collapses cylindrical radius r to 0 right onto the z-axis—the entire azimuth circle shrinks to a single pole!',
    mode: 'spherical',
    point: fromSpherical(2.6, 0.9, 0.0),
  },
  {
    id: 'cone-vs-cylinder',
    title: '3. Constant φ forms a cone while constant r forms a cylinder',
    description:
      'In Both Overlaid mode, compare the vertical cylinder cage (constant r) with the angled cone generators (constant φ) meeting at the same point P.',
    mode: 'both',
    point: fromSpherical(2.8, 0.78, 0.65),
  },
];

function CoordPill({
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
  const w = Math.max(24, text.length * 7.8 + 14);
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

export function CylindricalSphericalCoordsViz() {
  const [mode, setMode] = useState<CoordViewMode>('both');
  const [point, setPoint] = useState<UnifiedPoint3D>(() =>
    fromSpherical(2.8, 0.82, 0.72),
  );
  const [activePromptId, setActivePromptId] = useState<string>('');

  const { yaw, pitch, resetView, orbitHandlers } = useOrbitCamera({
    yaw: 0.68,
    pitch: 0.44,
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

  const showCylindrical = mode === 'cylindrical' || mode === 'both';
  const showSpherical = mode === 'spherical' || mode === 'both';

  const originProj = project3D({ x: 0, y: 0, z: 0 }, camera);
  const pProj = project3D({ x: point.x, y: point.y, z: point.z }, camera);
  const floorProj = project3D({ x: point.x, y: point.y, z: 0 }, camera);
  const zAxisProj = project3D({ x: 0, y: 0, z: point.z }, camera);

  // Cylindrical curves
  const cylBaseCirclePath = useMemo(
    () => build3DPolylinePath(sampleHorizontalCircle(point.r, 0, 64), camera),
    [point.r, camera],
  );
  const cylTopCirclePath = useMemo(
    () =>
      Math.abs(point.z) > 0.06
        ? build3DPolylinePath(sampleHorizontalCircle(point.r, point.z, 64), camera)
        : '',
    [point.r, point.z, camera],
  );
  const cylRibs = useMemo(
    () => buildCylinderRibs(point.r, point.z),
    [point.r, point.z],
  );
  const azimuthArcPts = useMemo(
    () => sampleAzimuthArc(point.theta, Math.min(0.75, Math.max(0.45, point.r * 0.55)), 28),
    [point.theta, point.r],
  );
  const azimuthArcPath = useMemo(
    () => build3DPolylinePath(azimuthArcPts, camera),
    [azimuthArcPts, camera],
  );

  // Spherical curves
  const equatorCirclePath = useMemo(
    () => build3DPolylinePath(sampleHorizontalCircle(point.rho, 0, 64), camera),
    [point.rho, camera],
  );
  const latitudeCirclePath = useMemo(
    () => build3DPolylinePath(sampleHorizontalCircle(point.r, point.z, 64), camera),
    [point.r, point.z, camera],
  );
  const meridianPath = useMemo(
    () => build3DPolylinePath(sampleMeridianArc(point.rho, point.theta, 48), camera),
    [point.rho, point.theta, camera],
  );
  const zenithArcPts = useMemo(
    () => sampleZenithArc(point.phi, point.theta, Math.min(0.82, point.rho * 0.48), 24),
    [point.phi, point.theta, point.rho],
  );
  const zenithArcPath = useMemo(
    () => build3DPolylinePath(zenithArcPts, camera),
    [zenithArcPts, camera],
  );
  const coneGenerators = useMemo(
    () => buildConeGenerators(point.rho, point.phi),
    [point.rho, point.phi],
  );

  const rhoArrow = point.rho > 0.15 ? arrowHead2D(originProj, pProj, 9) : '';
  const rMidProj = project3D({ x: point.x * 0.5, y: point.y * 0.5, z: 0 }, camera);
  const zMidProj = project3D({ x: point.x, y: point.y, z: point.z * 0.5 }, camera);
  const rhoMidProj = project3D(
    { x: point.x * 0.52, y: point.y * 0.52, z: point.z * 0.52 },
    camera,
  );
  const thetaLabelPt =
    azimuthArcPts.length > 0
      ? project3D(scale3(azimuthArcPts[Math.floor(azimuthArcPts.length / 2)], 1.28), camera)
      : null;
  const phiLabelPt =
    zenithArcPts.length > 0
      ? project3D(scale3(zenithArcPts[Math.floor(zenithArcPts.length / 2)], 1.28), camera)
      : null;

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setMode(prompt.mode);
    setPoint(prompt.point);
    setActivePromptId(prompt.id);
  };

  const insightText = useMemo(() => {
    if (point.phi < 0.04 || point.phi > Math.PI - 0.04) {
      return `At φ = ${formatNum(point.phi, 2)} rad, P sits on the z-axis (r = 0). Every azimuth θ points to the exact same pole!`;
    }
    if (Math.abs(point.phi - Math.PI / 2) < 0.05) {
      return `At φ ≈ π/2, P lies on the xy-plane equator: z ≈ 0 and cylindrical radius r = ${formatNum(point.r, 2)} equals spherical radius ρ = ${formatNum(point.rho, 2)}.`;
    }
    return `Same point P = (${formatNum(point.x, 2)}, ${formatNum(point.y, 2)}, ${formatNum(point.z, 2)}): the right triangle connects cylindrical (r, z) and spherical (ρ, φ) via r = ρ sin φ and z = ρ cos φ.`;
  }, [point]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Coordinate system view">
            <button
              type="button"
              className={`btn btn-sm ${mode === 'cylindrical' ? 'is-selected' : ''}`}
              onClick={() => {
                setMode('cylindrical');
                setActivePromptId('');
              }}
            >
              Cylindrical (r, θ, z)
            </button>
            <button
              type="button"
              className={`btn btn-sm ${mode === 'spherical' ? 'is-selected' : ''}`}
              onClick={() => {
                setMode('spherical');
                setActivePromptId('');
              }}
            >
              Spherical (ρ, θ, φ)
            </button>
            <button
              type="button"
              className={`btn btn-sm ${mode === 'both' ? 'is-selected' : ''}`}
              onClick={() => {
                setMode('both');
                setActivePromptId('');
              }}
            >
              Both Overlaid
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
            aria-label="Cylindrical and spherical coordinates 3D interactive stage"
            style={{ cursor: 'grab' }}
            {...orbitHandlers}
          >
            <Axes3D camera={camera} range={4} />

            {/* Cylindrical Cage */}
            {showCylindrical && (
              <g>
                {cylBaseCirclePath && (
                  <path
                    d={cylBaseCirclePath}
                    fill="none"
                    stroke="var(--math-secant)"
                    strokeWidth={1.6}
                    strokeOpacity={0.65}
                  />
                )}
                {cylTopCirclePath && (
                  <path
                    d={cylTopCirclePath}
                    fill="none"
                    stroke="var(--math-secant)"
                    strokeWidth={1.3}
                    strokeDasharray="4 4"
                    strokeOpacity={0.45}
                  />
                )}
                {cylRibs.map(([a, b], idx) => {
                  const pa = project3D(a, camera);
                  const pb = project3D(b, camera);
                  return (
                    <line
                      key={`rib-${idx}`}
                      x1={pa.x}
                      y1={pa.y}
                      x2={pb.x}
                      y2={pb.y}
                      stroke="var(--math-secant)"
                      strokeWidth={1.1}
                      strokeDasharray="3 4"
                      strokeOpacity={0.32}
                    />
                  );
                })}

                {/* Floor radius vector r */}
                {point.r > 0.04 && (
                  <>
                    <line
                      x1={originProj.x}
                      y1={originProj.y}
                      x2={floorProj.x}
                      y2={floorProj.y}
                      stroke="var(--math-secant)"
                      strokeWidth={2.6}
                    />
                    <CoordPill
                      x={rMidProj.x}
                      y={rMidProj.y + 14}
                      text={`r=${formatNum(point.r, 1)}`}
                      color="var(--math-secant)"
                    />
                  </>
                )}

                {/* Vertical height edge z */}
                {Math.abs(point.z) > 0.05 && (
                  <>
                    <line
                      x1={floorProj.x}
                      y1={floorProj.y}
                      x2={pProj.x}
                      y2={pProj.y}
                      stroke="var(--math-area)"
                      strokeWidth={2.5}
                      strokeDasharray="5 4"
                    />
                    <CoordPill
                      x={zMidProj.x + 24}
                      y={zMidProj.y}
                      text={`z=${formatNum(point.z, 1)}`}
                      color="var(--math-area)"
                    />
                  </>
                )}
              </g>
            )}

            {/* Azimuth arc theta (shared by both systems!) */}
            {azimuthArcPath && (
              <g>
                <path
                  d={azimuthArcPath}
                  fill="none"
                  stroke="var(--math-secant)"
                  strokeWidth={2}
                />
                {thetaLabelPt && (
                  <CoordPill
                    x={thetaLabelPt.x}
                    y={thetaLabelPt.y}
                    text="θ"
                    color="var(--math-secant)"
                  />
                )}
              </g>
            )}

            {/* Spherical Cage */}
            {showSpherical && (
              <g>
                {equatorCirclePath && (
                  <path
                    d={equatorCirclePath}
                    fill="none"
                    stroke="var(--math-curve)"
                    strokeWidth={1.3}
                    strokeOpacity={0.38}
                  />
                )}
                {latitudeCirclePath && (
                  <path
                    d={latitudeCirclePath}
                    fill="none"
                    stroke="var(--math-curve)"
                    strokeWidth={1.3}
                    strokeDasharray="4 4"
                    strokeOpacity={0.45}
                  />
                )}
                {coneGenerators.map(([a, b], idx) => {
                  const pa = project3D(a, camera);
                  const pb = project3D(b, camera);
                  return (
                    <line
                      key={`cone-${idx}`}
                      x1={pa.x}
                      y1={pa.y}
                      x2={pb.x}
                      y2={pb.y}
                      stroke="var(--math-curve)"
                      strokeWidth={1.1}
                      strokeOpacity={0.22}
                    />
                  );
                })}
                {meridianPath && (
                  <path
                    d={meridianPath}
                    fill="none"
                    stroke="var(--math-curve)"
                    strokeWidth={2.2}
                    strokeOpacity={0.8}
                  />
                )}

                {/* Right-triangle top leg from z-axis (0,0,z) to P */}
                {point.r > 0.05 && (
                  <line
                    x1={zAxisProj.x}
                    y1={zAxisProj.y}
                    x2={pProj.x}
                    y2={pProj.y}
                    stroke="var(--math-area)"
                    strokeWidth={1.8}
                    strokeDasharray="4 4"
                    strokeOpacity={0.8}
                  />
                )}

                {/* Zenith angle arc phi */}
                {zenithArcPath && (
                  <>
                    <path
                      d={zenithArcPath}
                      fill="none"
                      stroke="var(--math-tangent)"
                      strokeWidth={2.2}
                    />
                    {phiLabelPt && (
                      <CoordPill
                        x={phiLabelPt.x}
                        y={phiLabelPt.y}
                        text="φ"
                        color="var(--math-tangent)"
                      />
                    )}
                  </>
                )}

                {/* Radial vector OP of length rho */}
                {point.rho > 0.05 && (
                  <>
                    <line
                      x1={originProj.x}
                      y1={originProj.y}
                      x2={pProj.x}
                      y2={pProj.y}
                      stroke="var(--math-tangent)"
                      strokeWidth={2.8}
                      strokeLinecap="round"
                    />
                    {rhoArrow && <polygon points={rhoArrow} fill="var(--math-tangent)" />}
                    <CoordPill
                      x={rhoMidProj.x - 24}
                      y={rhoMidProj.y - 10}
                      text={`ρ=${formatNum(point.rho, 1)}`}
                      color="var(--math-tangent)"
                    />
                  </>
                )}
              </g>
            )}

            {/* Point P */}
            <circle
              cx={pProj.x}
              cy={pProj.y}
              r={6}
              fill="var(--math-handle-p)"
              stroke="var(--math-handle-ring)"
              strokeWidth={2}
            />
            <CoordPill
              x={pProj.x + 18}
              y={pProj.y - 18}
              text="P"
              color="var(--math-handle-p)"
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
          {showCylindrical && (
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
              <span>Cylinder radius r & azimuth θ</span>
            </span>
          )}
          {showSpherical && (
            <>
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
                <span>Sphere meridian & latitude ring</span>
              </span>
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
                <span>Radius ρ & zenith angle φ</span>
              </span>
            </>
          )}
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <span>Right-triangle legs (r, z)</span>
          </span>
        </div>

        <div className="viz-controls-row">
          {mode === 'cylindrical' ? (
            <>
              <label className="control-field">
                <div className="control-label-row">
                  <span>Radius r</span>
                  <span className="mono-val">{formatNum(point.r, 2)}</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={0}
                  max={3}
                  step={0.05}
                  value={point.r}
                  onChange={(e) => {
                    setPoint(fromCylindrical(Number(e.target.value), point.theta, point.z));
                    setActivePromptId('');
                  }}
                />
              </label>
              <label className="control-field">
                <div className="control-label-row">
                  <span>Azimuth θ</span>
                  <span className="mono-val">{formatNum(point.theta, 2)} rad</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={0}
                  max={Number((Math.PI * 2).toFixed(2))}
                  step={0.03}
                  value={point.theta}
                  onChange={(e) => {
                    setPoint(fromCylindrical(point.r, Number(e.target.value), point.z));
                    setActivePromptId('');
                  }}
                />
              </label>
              <label className="control-field">
                <div className="control-label-row">
                  <span>Height z</span>
                  <span className="mono-val">{formatNum(point.z, 2)}</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={-2.8}
                  max={2.8}
                  step={0.05}
                  value={point.z}
                  onChange={(e) => {
                    setPoint(fromCylindrical(point.r, point.theta, Number(e.target.value)));
                    setActivePromptId('');
                  }}
                />
              </label>
            </>
          ) : (
            <>
              <label className="control-field">
                <div className="control-label-row">
                  <span>Sphere radius ρ</span>
                  <span className="mono-val">{formatNum(point.rho, 2)}</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={0.2}
                  max={3.4}
                  step={0.05}
                  value={point.rho}
                  onChange={(e) => {
                    setPoint(fromSpherical(Number(e.target.value), point.theta, point.phi));
                    setActivePromptId('');
                  }}
                />
              </label>
              <label className="control-field">
                <div className="control-label-row">
                  <span>Azimuth θ</span>
                  <span className="mono-val">{formatNum(point.theta, 2)} rad</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={0}
                  max={Number((Math.PI * 2).toFixed(2))}
                  step={0.03}
                  value={point.theta}
                  onChange={(e) => {
                    setPoint(fromSpherical(point.rho, Number(e.target.value), point.phi));
                    setActivePromptId('');
                  }}
                />
              </label>
              <label className="control-field">
                <div className="control-label-row">
                  <span>Zenith angle φ</span>
                  <span className="mono-val">{formatNum(point.phi, 2)} rad</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={0}
                  max={Number(Math.PI.toFixed(3))}
                  step={0.02}
                  value={point.phi}
                  onChange={(e) => {
                    setPoint(fromSpherical(point.rho, point.theta, Number(e.target.value)));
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
          <h2 className="panel-heading">Cylindrical vs. Spherical Coordinates</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Cartesian</span>
            <MathTex
              tex={String.raw`(x, y, z) = (${formatNum(point.x, 2)},\; ${formatNum(point.y, 2)},\; ${formatNum(point.z, 2)})`}
            />
          </div>
          <div className="readout-row">
            <span>Cylindrical</span>
            <MathTex
              tex={String.raw`(r, \theta, z) = (${formatNum(point.r, 2)},\; ${formatNum(point.theta, 2)},\; ${formatNum(point.z, 2)})`}
            />
          </div>
          <div className="readout-row">
            <span>Spherical</span>
            <MathTex
              tex={String.raw`(\rho, \theta, \phi) = (${formatNum(point.rho, 2)},\; ${formatNum(point.theta, 2)},\; ${formatNum(point.phi, 2)})`}
            />
          </div>
          <div className="readout-row">
            <span>Bridge laws</span>
            <MathTex
              tex={String.raw`r = \rho\sin\phi = ${formatNum(point.r, 2)},\; z = \rho\cos\phi = ${formatNum(point.z, 2)}`}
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

export default CylindricalSphericalCoordsViz;
