import { useEffect, useMemo, useRef, useState } from 'react';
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
  SPACE_CURVE_PRESETS,
  evaluateSpaceCurve,
  getSpaceCurvePreset,
  projectShadowPoints,
  sampleSpaceCurveRange,
  type ShadowPlanes,
  type SpaceCurvePresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: SpaceCurvePresetId;
  t: number;
  showXY: boolean;
  showXZ: boolean;
  showYZ: boolean;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'helix-shadows',
    title: '1. Circular floor + linear height = Helix',
    description:
      'On the Circular Helix, the xy floor shadow stays on a circle of radius 2 while the xz and yz walls trace sine/cosine waves rising steadily with z = 0.32t.',
    preset: 'helix',
    t: Math.PI * 1.5,
    showXY: true,
    showXZ: true,
    showYZ: true,
  },
  {
    id: 'twisted-cubic-walls',
    title: '2. Twisted cubic: parabola & cubic on walls',
    description:
      'The Twisted Cubic casts a clean parabola y = 0.45x² onto the xy floor and a cubic z = 0.22x³ onto the xz wall—two simple 2D graphs woven into 3D.',
    preset: 'twisted-cubic',
    t: 1.65,
    showXY: true,
    showXZ: true,
    showYZ: true,
  },
  {
    id: 'toroidal-winding',
    title: '3. Toroidal coil winds 5 times per orbit',
    description:
      'Compare the star-like xy floor shadow against the undulating z = 0.7 sin(5t) wall shadows: the curve completes 5 vertical loops during one trip around the ring.',
    preset: 'toroidal-coil',
    t: Math.PI * 1.25,
    showXY: true,
    showXZ: true,
    showYZ: false,
  },
];

function buildPlaneQuadPoints(corners: [Vec3, Vec3, Vec3, Vec3], camera: Camera3D): string {
  return corners
    .map((pt) => {
      const p = project3D(pt, camera);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');
}

export function SpaceCurves3DViz() {
  const [preset, setPreset] = useState<SpaceCurvePresetId>('helix');
  const [t, setT] = useState<number>(1.6);
  const [showXY, setShowXY] = useState<boolean>(true);
  const [showXZ, setShowXZ] = useState<boolean>(true);
  const [showYZ, setShowYZ] = useState<boolean>(true);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const { yaw, pitch, resetView, isOrbiting, orbitHandlers } = useOrbitCamera({
    yaw: 0.68,
    pitch: 0.44,
  });

  const lastTimeRef = useRef<number | null>(null);
  const presetMeta = getSpaceCurvePreset(preset);

  const camera: Camera3D = useMemo(
    () => ({
      yaw,
      pitch,
      scale: 74,
      cx: 400,
      cy: 278,
      distance: 18,
    }),
    [yaw, pitch],
  );

  // Place wall shadows behind the curve relative to camera viewpoint
  const planes: ShadowPlanes = useMemo(
    () => ({
      floorZ: pitch >= -0.05 ? -3.0 : 3.0,
      wallY: Math.sin(yaw) >= 0 ? -3.2 : 3.2,
      wallX: Math.cos(yaw) >= 0 ? -3.2 : 3.2,
    }),
    [yaw, pitch],
  );

  useEffect(() => {
    if (!isPlaying) {
      lastTimeRef.current = null;
      return;
    }
    let rafId = 0;
    const speed = (presetMeta.tMax - presetMeta.tMin) / 8.5;
    const tick = (now: number) => {
      if (lastTimeRef.current !== null) {
        const dt = Math.min(0.05, (now - lastTimeRef.current) / 1000);
        setT((prev) => {
          const next = prev + dt * speed;
          return next > presetMeta.tMax ? presetMeta.tMin : next;
        });
      }
      lastTimeRef.current = now;
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, presetMeta.tMin, presetMeta.tMax]);

  const ev = useMemo(() => evaluateSpaceCurve(preset, t, planes), [preset, t, planes]);

  const fullCurvePoints = useMemo(
    () => sampleSpaceCurveRange(preset, presetMeta.tMin, presetMeta.tMax, presetMeta.sampleSteps),
    [preset, presetMeta.tMin, presetMeta.tMax, presetMeta.sampleSteps],
  );

  const activeTraceSteps = useMemo(() => {
    const frac = (ev.t - presetMeta.tMin) / Math.max(1e-6, presetMeta.tMax - presetMeta.tMin);
    return Math.max(8, Math.round(frac * presetMeta.sampleSteps));
  }, [ev.t, presetMeta.tMin, presetMeta.tMax, presetMeta.sampleSteps]);

  const tracedCurvePoints = useMemo(
    () => sampleSpaceCurveRange(preset, presetMeta.tMin, ev.t, activeTraceSteps),
    [preset, presetMeta.tMin, ev.t, activeTraceSteps],
  );

  // Projected paths
  const fullCurvePath = useMemo(
    () => build3DPolylinePath(fullCurvePoints, camera),
    [fullCurvePoints, camera],
  );
  const tracedCurvePath = useMemo(
    () => build3DPolylinePath(tracedCurvePoints, camera),
    [tracedCurvePoints, camera],
  );

  const xyFullPath = useMemo(
    () =>
      showXY
        ? build3DPolylinePath(projectShadowPoints(fullCurvePoints, 'xy', planes), camera)
        : '',
    [showXY, fullCurvePoints, planes, camera],
  );
  const xyTracedPath = useMemo(
    () =>
      showXY
        ? build3DPolylinePath(projectShadowPoints(tracedCurvePoints, 'xy', planes), camera)
        : '',
    [showXY, tracedCurvePoints, planes, camera],
  );

  const xzFullPath = useMemo(
    () =>
      showXZ
        ? build3DPolylinePath(projectShadowPoints(fullCurvePoints, 'xz', planes), camera)
        : '',
    [showXZ, fullCurvePoints, planes, camera],
  );
  const xzTracedPath = useMemo(
    () =>
      showXZ
        ? build3DPolylinePath(projectShadowPoints(tracedCurvePoints, 'xz', planes), camera)
        : '',
    [showXZ, tracedCurvePoints, planes, camera],
  );

  const yzFullPath = useMemo(
    () =>
      showYZ
        ? build3DPolylinePath(projectShadowPoints(fullCurvePoints, 'yz', planes), camera)
        : '',
    [showYZ, fullCurvePoints, planes, camera],
  );
  const yzTracedPath = useMemo(
    () =>
      showYZ
        ? build3DPolylinePath(projectShadowPoints(tracedCurvePoints, 'yz', planes), camera)
        : '',
    [showYZ, tracedCurvePoints, planes, camera],
  );

  const originProj = useMemo(() => project3D({ x: 0, y: 0, z: 0 }, camera), [camera]);
  const tipProj = useMemo(() => project3D(ev.point, camera), [ev.point, camera]);
  const xyTipProj = useMemo(() => project3D(ev.xyShadow, camera), [ev.xyShadow, camera]);
  const xzTipProj = useMemo(() => project3D(ev.xzShadow, camera), [ev.xzShadow, camera]);
  const yzTipProj = useMemo(() => project3D(ev.yzShadow, camera), [ev.yzShadow, camera]);

  const posArrowHead = useMemo(() => arrowHead2D(originProj, tipProj, 9), [originProj, tipProj]);

  const floorQuad = useMemo(
    () =>
      buildPlaneQuadPoints(
        [
          { x: -3.2, y: -3.2, z: planes.floorZ },
          { x: 3.2, y: -3.2, z: planes.floorZ },
          { x: 3.2, y: 3.2, z: planes.floorZ },
          { x: -3.2, y: 3.2, z: planes.floorZ },
        ],
        camera,
      ),
    [planes.floorZ, camera],
  );

  const xzWallQuad = useMemo(
    () =>
      buildPlaneQuadPoints(
        [
          { x: -3.2, y: planes.wallY, z: -3.0 },
          { x: 3.2, y: planes.wallY, z: -3.0 },
          { x: 3.2, y: planes.wallY, z: 3.0 },
          { x: -3.2, y: planes.wallY, z: 3.0 },
        ],
        camera,
      ),
    [planes.wallY, camera],
  );

  const yzWallQuad = useMemo(
    () =>
      buildPlaneQuadPoints(
        [
          { x: planes.wallX, y: -3.2, z: -3.0 },
          { x: planes.wallX, y: 3.2, z: -3.0 },
          { x: planes.wallX, y: 3.2, z: 3.0 },
          { x: planes.wallX, y: -3.2, z: 3.0 },
        ],
        camera,
      ),
    [planes.wallX, camera],
  );

  const selectPreset = (id: SpaceCurvePresetId) => {
    const meta = getSpaceCurvePreset(id);
    setIsPlaying(false);
    setPreset(id);
    setT(meta.defaultT);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setIsPlaying(false);
    setPreset(prompt.preset);
    setT(prompt.t);
    setShowXY(prompt.showXY);
    setShowXZ(prompt.showXZ);
    setShowYZ(prompt.showYZ);
    setActivePromptId(prompt.id);
  };

  const insightText = useMemo(() => {
    if (preset === 'helix') {
      return `On the helix, x(t) and y(t) trace a radius-2 circle in the xy shadow while z(t) = ${formatNum(ev.point.z, 2)} climbs steadily. Removing z collapses the helix onto a circle.`;
    }
    if (preset === 'twisted-cubic') {
      return `Each coordinate shadow isolates a 1D power law: the xy floor shows y = 0.45x², the xz wall shows z = 0.22x³, and together they twist through 3D space.`;
    }
    if (preset === 'toroidal-coil') {
      return `Fast harmonic 5t modulates both the radial distance in xy and the vertical height z = 0.7 sin(5t), wrapping 5 small coils around a ring of radius 2.`;
    }
    return `Intersecting cylinder x² + y² = 4 with tilted plane z = 0.45x + 0.6 casts a circle on the xy floor and a straight diagonal segment on the xz wall!`;
  }, [preset, ev.point.z]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Space curve presets">
            {SPACE_CURVE_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${preset === item.id ? 'is-selected' : ''}`}
                onClick={() => selectPreset(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="preset-pills">
            <button
              type="button"
              className={`btn btn-sm ${isPlaying ? 'btn-primary' : ''}`}
              onClick={() => setIsPlaying((v) => !v)}
            >
              {isPlaying ? 'Pause' : 'Play'}
            </button>
            <button type="button" className="btn btn-sm" onClick={resetView}>
              Reset View
            </button>
          </div>
        </div>

        <div className="viz-toolbar" style={{ marginBottom: '0.6rem' }}>
          <div className="preset-pills" role="group" aria-label="Shadow projection toggles">
            <button
              type="button"
              className={`btn btn-sm ${showXY ? 'is-selected' : ''}`}
              onClick={() => {
                setShowXY((v) => !v);
                setActivePromptId('');
              }}
            >
              xy Floor Shadow
            </button>
            <button
              type="button"
              className={`btn btn-sm ${showXZ ? 'is-selected' : ''}`}
              onClick={() => {
                setShowXZ((v) => !v);
                setActivePromptId('');
              }}
            >
              xz Wall Shadow
            </button>
            <button
              type="button"
              className={`btn btn-sm ${showYZ ? 'is-selected' : ''}`}
              onClick={() => {
                setShowYZ((v) => !v);
                setActivePromptId('');
              }}
            >
              yz Wall Shadow
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            role="img"
            aria-label={`3D space curve ${presetMeta.label} at t = ${formatNum(ev.t, 2)}`}
            style={{ cursor: isOrbiting ? 'grabbing' : 'grab' }}
            {...orbitHandlers}
          >
            {/* Background projection planes */}
            {showXY && (
              <polygon
                points={floorQuad}
                fill="var(--math-secant)"
                fillOpacity={0.07}
                stroke="var(--math-secant)"
                strokeOpacity={0.35}
                strokeWidth={1}
              />
            )}
            {showXZ && (
              <polygon
                points={xzWallQuad}
                fill="var(--math-area)"
                fillOpacity={0.06}
                stroke="var(--math-area)"
                strokeOpacity={0.32}
                strokeWidth={1}
              />
            )}
            {showYZ && (
              <polygon
                points={yzWallQuad}
                fill="var(--math-tangent)"
                fillOpacity={0.05}
                stroke="var(--math-tangent)"
                strokeOpacity={0.28}
                strokeWidth={1}
              />
            )}

            <Axes3D camera={camera} range={3.5} />

            {/* Shadow curve projections */}
            {showXY && xyFullPath && (
              <g>
                <path
                  d={xyFullPath}
                  fill="none"
                  stroke="var(--math-secant)"
                  strokeWidth={1.35}
                  strokeDasharray="4 4"
                  opacity={0.35}
                />
                <path
                  d={xyTracedPath}
                  fill="none"
                  stroke="var(--math-secant)"
                  strokeWidth={2.2}
                  strokeDasharray="6 4"
                  opacity={0.9}
                />
                <line
                  x1={tipProj.x}
                  y1={tipProj.y}
                  x2={xyTipProj.x}
                  y2={xyTipProj.y}
                  stroke="var(--math-secant)"
                  strokeWidth={1.35}
                  strokeDasharray="3 3"
                  opacity={0.75}
                />
                <circle
                  cx={xyTipProj.x}
                  cy={xyTipProj.y}
                  r={4.5}
                  fill="var(--math-secant)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={1.5}
                />
              </g>
            )}

            {showXZ && xzFullPath && (
              <g>
                <path
                  d={xzFullPath}
                  fill="none"
                  stroke="var(--math-area)"
                  strokeWidth={1.35}
                  strokeDasharray="4 4"
                  opacity={0.35}
                />
                <path
                  d={xzTracedPath}
                  fill="none"
                  stroke="var(--math-area)"
                  strokeWidth={2.2}
                  strokeDasharray="6 4"
                  opacity={0.9}
                />
                <line
                  x1={tipProj.x}
                  y1={tipProj.y}
                  x2={xzTipProj.x}
                  y2={xzTipProj.y}
                  stroke="var(--math-area)"
                  strokeWidth={1.35}
                  strokeDasharray="3 3"
                  opacity={0.75}
                />
                <circle
                  cx={xzTipProj.x}
                  cy={xzTipProj.y}
                  r={4.5}
                  fill="var(--math-area)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={1.5}
                />
              </g>
            )}

            {showYZ && yzFullPath && (
              <g>
                <path
                  d={yzFullPath}
                  fill="none"
                  stroke="var(--math-tangent)"
                  strokeWidth={1.35}
                  strokeDasharray="4 4"
                  opacity={0.32}
                />
                <path
                  d={yzTracedPath}
                  fill="none"
                  stroke="var(--math-tangent)"
                  strokeWidth={2.0}
                  strokeDasharray="6 4"
                  opacity={0.85}
                />
                <line
                  x1={tipProj.x}
                  y1={tipProj.y}
                  x2={yzTipProj.x}
                  y2={yzTipProj.y}
                  stroke="var(--math-tangent)"
                  strokeWidth={1.3}
                  strokeDasharray="3 3"
                  opacity={0.7}
                />
                <circle
                  cx={yzTipProj.x}
                  cy={yzTipProj.y}
                  r={4.2}
                  fill="var(--math-tangent)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={1.5}
                />
              </g>
            )}

            {/* Full preview ghost + active traced 3D space curve */}
            <path
              d={fullCurvePath}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth={1.7}
              opacity={0.24}
              strokeLinecap="round"
            />
            <path
              d={tracedCurvePath}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth={3.2}
              strokeLinecap="round"
              style={{ filter: 'var(--math-glow)' }}
            />

            {/* Position vector r(t) from origin */}
            <line
              x1={originProj.x}
              y1={originProj.y}
              x2={tipProj.x}
              y2={tipProj.y}
              stroke="var(--math-tangent)"
              strokeWidth={2.4}
              strokeLinecap="round"
            />
            {posArrowHead && <polygon points={posArrowHead} fill="var(--math-tangent)" />}

            {/* Glowing bead at tip r(t) */}
            <circle
              cx={tipProj.x}
              cy={tipProj.y}
              r={7.5}
              fill="var(--math-handle-p)"
              stroke="var(--math-handle-ring)"
              strokeWidth={2.4}
              style={{ filter: 'var(--math-glow)' }}
            />

            {/* Label badge next to tip */}
            <g
              transform={`translate(${clamp(tipProj.x + 12, 12, SVG_WIDTH - 92)}, ${clamp(tipProj.y - 26, 12, SVG_HEIGHT - 34)})`}
            >
              <rect
                width={76}
                height={22}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-handle-p)"
                strokeWidth={1.1}
              />
              <text
                x={38}
                y={15}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--text-primary)"
              >
                r({formatNum(ev.t, 2)})
              </text>
            </g>

            {/* Top-left coordinate HUD */}
            <g transform="translate(14, 14)">
              <rect
                width={266}
                height={52}
                rx={8}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1.2}
              />
              <text
                x={12}
                y={22}
                fontSize="11.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--text-primary)"
              >
                r(t) = &lt;{formatNum(ev.point.x, 2)}, {formatNum(ev.point.y, 2)},{' '}
                {formatNum(ev.point.z, 2)}&gt;
              </text>
              <text
                x={12}
                y={40}
                fontSize="10.5"
                fontFamily="var(--font-mono)"
                fill="var(--text-secondary)"
              >
                {presetMeta.summaryNote}
              </text>
            </g>

            {/* Bottom-left orbit cue */}
            <g transform={`translate(14, ${SVG_HEIGHT - 36})`}>
              <rect
                width={196}
                height={24}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={10}
                y={16}
                fontSize="10.5"
                fontFamily="var(--font-mono)"
                fill="var(--text-muted)"
              >
                Drag anywhere to orbit 3D
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            3D Curve <MathTex tex={String.raw`\vec{r}(t)`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Position <MathTex tex={String.raw`\vec{r}(t)`} /> / yz shadow
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                background:
                  'repeating-linear-gradient(90deg, var(--math-secant) 0 5px, transparent 5px 8px)',
              }}
            />
            xy Floor shadow
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                background:
                  'repeating-linear-gradient(90deg, var(--math-area) 0 5px, transparent 5px 8px)',
              }}
            />
            xz Wall shadow
          </span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: '1fr' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Parameter t</span>
              <span className="mono-val">{formatNum(ev.t, 3)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={presetMeta.tMin}
              max={presetMeta.tMax}
              step={0.02}
              value={ev.t}
              onChange={(e) => {
                setIsPlaying(false);
                setT(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">3D Curves Are Three 1D Waves</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row" style={{ flexWrap: 'wrap' }}>
            <span>Curve</span>
            <MathTex tex={presetMeta.formulaTex} />
          </div>
          <div className="readout-row">
            <span>Position</span>
            <MathTex
              tex={String.raw`\vec{r}(t) = \langle ${formatNum(ev.point.x, 2)},\; ${formatNum(ev.point.y, 2)},\; ${formatNum(ev.point.z, 2)} \rangle`}
            />
          </div>
          <div className="readout-row">
            <span>xy Shadow</span>
            <MathTex
              tex={String.raw`\langle ${formatNum(ev.point.x, 2)},\; ${formatNum(ev.point.y, 2)},\; 0 \rangle`}
            />
          </div>
          <div className="readout-row">
            <span>xz Shadow</span>
            <MathTex
              tex={String.raw`\langle ${formatNum(ev.point.x, 2)},\; 0,\; ${formatNum(ev.point.z, 2)} \rangle`}
            />
          </div>
          <div className="readout-row">
            <span>yz Shadow</span>
            <MathTex
              tex={String.raw`\langle 0,\; ${formatNum(ev.point.y, 2)},\; ${formatNum(ev.point.z, 2)} \rangle`}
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

export default SpaceCurves3DViz;
