import { useEffect, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { Axes3D } from '../shared/Axes3D';
import { clamp, formatNum } from '../shared/plot';
import {
  add3,
  arrowHead2D,
  build3DPolylinePath,
  project3D,
  scale3,
  type Camera3D,
} from '../shared/projection3d';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import {
  MOTION_PRESETS,
  buildOsculatingPlaneCorners,
  evaluateMotionTnb,
  getMotionPreset,
  sampleMotionCurve,
  type MotionPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: MotionPresetId;
  t: number;
  showB: boolean;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'helix-zero-at',
    title: '1. Uniform helix has a_T = 0 (a ⊥ v)',
    description:
      'On the Helix, speed |v| never changes, so tangential acceleration a_T = 0! All acceleration points straight inward along N (centripetal bending a = a_N N).',
    preset: 'helix',
    t: 2.1,
    showB: true,
  },
  {
    id: 'spiral-speed-up',
    title: '2. Speeding up aligns a_T with T',
    description:
      'On the Accelerating Spiral, the outward-widening path forces the particle faster and faster, creating a forward a_T T leg that tilts total acceleration a ahead of N.',
    preset: 'spiral',
    t: 4.8,
    showB: true,
  },
  {
    id: 'orbit-tight-bend',
    title: '3. Tight bends boost a_N = κv²',
    description:
      'Compare the sharp end of the Elliptical Orbit (t ≈ π) against its flatter middle: high curvature κ and speed combine to spike normal acceleration a_N = κ|v|².',
    preset: 'orbit',
    t: 2.95,
    showB: false,
  },
];

export function MotionTnbFrameViz() {
  const [preset, setPreset] = useState<MotionPresetId>('helix');
  const [t, setT] = useState<number>(1.8);
  const [showB, setShowB] = useState<boolean>(true);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const { yaw, pitch, resetView, isOrbiting, orbitHandlers } = useOrbitCamera({
    yaw: 0.68,
    pitch: 0.44,
  });

  const lastTimeRef = useRef<number | null>(null);
  const presetMeta = getMotionPreset(preset);
  const ev = useMemo(() => evaluateMotionTnb(preset, t), [preset, t]);

  const camera: Camera3D = useMemo(
    () => ({
      yaw,
      pitch,
      scale: 65,
      cx: 400,
      cy: 290,
      distance: 18,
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

  const curvePoints = useMemo(
    () => sampleMotionCurve(preset, presetMeta.tMin, presetMeta.tMax, presetMeta.sampleSteps),
    [preset, presetMeta.tMin, presetMeta.tMax, presetMeta.sampleSteps],
  );

  const curvePath = useMemo(
    () => build3DPolylinePath(curvePoints, camera),
    [curvePoints, camera],
  );

  const pProj = useMemo(() => project3D(ev.position, camera), [ev.position, camera]);

  // Osculating plane rectangle spanned by T and N at P
  const oscPlaneSvgPoints = useMemo(() => {
    const corners = buildOsculatingPlaneCorners(ev.position, ev.T, ev.N, 1.15, 1.15);
    return corners
      .map((c) => {
        const p = project3D(c, camera);
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      })
      .join(' ');
  }, [ev.position, ev.T, ev.N, camera]);

  // Unit TNB triad vectors (length 1.05 world units)
  const triadLen = 1.05;
  const tTip = useMemo(
    () => project3D(add3(ev.position, scale3(ev.T, triadLen)), camera),
    [ev.position, ev.T, camera],
  );
  const nTip = useMemo(
    () => project3D(add3(ev.position, scale3(ev.N, triadLen)), camera),
    [ev.position, ev.N, camera],
  );
  const bTip = useMemo(
    () => project3D(add3(ev.position, scale3(ev.B, triadLen)), camera),
    [ev.position, ev.B, camera],
  );

  const tArrow = useMemo(() => arrowHead2D(pProj, tTip, 8), [pProj, tTip]);
  const nArrow = useMemo(() => arrowHead2D(pProj, nTip, 8), [pProj, nTip]);
  const bArrow = useMemo(() => arrowHead2D(pProj, bTip, 8), [pProj, bTip]);

  // Scaled acceleration and its orthogonal components a_T T and a_N N
  const aScale = presetMeta.accelScale;
  const aTip = useMemo(
    () => project3D(add3(ev.position, scale3(ev.acceleration, aScale)), camera),
    [ev.position, ev.acceleration, aScale, camera],
  );
  const aTTip = useMemo(
    () => project3D(add3(ev.position, scale3(ev.aTVec, aScale)), camera),
    [ev.position, ev.aTVec, aScale, camera],
  );
  const aNTip = useMemo(
    () => project3D(add3(ev.position, scale3(ev.aNVec, aScale)), camera),
    [ev.position, ev.aNVec, aScale, camera],
  );

  const aArrow = useMemo(() => arrowHead2D(pProj, aTip, 10), [pProj, aTip]);
  const aTArrow = useMemo(() => arrowHead2D(pProj, aTTip, 8), [pProj, aTTip]);
  const aNArrow = useMemo(() => arrowHead2D(pProj, aNTip, 8), [pProj, aNTip]);

  const selectPreset = (id: MotionPresetId) => {
    const meta = getMotionPreset(id);
    setIsPlaying(false);
    setPreset(id);
    setT(meta.defaultT);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setIsPlaying(false);
    setPreset(prompt.preset);
    setT(prompt.t);
    setShowB(prompt.showB);
    setActivePromptId(prompt.id);
  };

  const insightText = useMemo(() => {
    if (Math.abs(ev.aT) < 0.05) {
      return `Purely normal acceleration (a_T ≈ 0): speed |v| = ${formatNum(ev.speed, 2)} is steady, so 100% of acceleration bends the path inward along N (a_N = ${formatNum(ev.aN, 2)}).`;
    }
    if (ev.aT > 0.05) {
      return `Speeding up! Positive a_T = +${formatNum(ev.aT, 2)} pulls forward along T while a_N = ${formatNum(ev.aN, 2)} curves the trajectory inside the osculating plane.`;
    }
    return `Slowing down! Negative a_T = ${formatNum(ev.aT, 2)} brakes opposite to T while a_N = ${formatNum(ev.aN, 2)} steers around the bend.`;
  }, [ev.aT, ev.aN, ev.speed]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Space motion presets">
            {MOTION_PRESETS.map((item) => (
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
              className={`btn btn-sm ${showB ? 'is-selected' : ''}`}
              onClick={() => {
                setShowB((v) => !v);
                setActivePromptId('');
              }}
            >
              Show B
            </button>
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

        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            role="img"
            aria-label={`Frenet TNB frame and acceleration decomposition for ${presetMeta.label} at t = ${formatNum(ev.t, 2)}`}
            style={{ cursor: isOrbiting ? 'grabbing' : 'grab' }}
            {...orbitHandlers}
          >
            <Axes3D camera={camera} range={3.5} />

            {/* Trajectory curve */}
            <path
              d={curvePath}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth="var(--math-curve-width)"
              strokeLinecap="round"
              opacity={0.75}
              style={{ filter: 'var(--math-glow)' }}
            />

            {/* Shaded osculating plane spanned by T and N */}
            <polygon
              points={oscPlaneSvgPoints}
              fill="var(--math-area)"
              fillOpacity={0.14}
              stroke="var(--math-area)"
              strokeOpacity={0.5}
              strokeWidth={1.2}
            />

            {/* Orthogonal decomposition rectangle for a = a_T T + a_N N */}
            {Math.abs(ev.aT) > 0.04 && (
              <g>
                <line
                  x1={aTTip.x}
                  y1={aTTip.y}
                  x2={aTip.x}
                  y2={aTip.y}
                  stroke="var(--math-area)"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  opacity={0.85}
                />
                <line
                  x1={aNTip.x}
                  y1={aNTip.y}
                  x2={aTip.x}
                  y2={aTip.y}
                  stroke="var(--math-secant)"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  opacity={0.85}
                />
              </g>
            )}

            {/* Unit vectors T, N, and optional B */}
            <line
              x1={pProj.x}
              y1={pProj.y}
              x2={tTip.x}
              y2={tTip.y}
              stroke="var(--math-secant)"
              strokeWidth={2.0}
              opacity={0.78}
            />
            {tArrow && <polygon points={tArrow} fill="var(--math-secant)" opacity={0.85} />}

            <line
              x1={pProj.x}
              y1={pProj.y}
              x2={nTip.x}
              y2={nTip.y}
              stroke="var(--math-area)"
              strokeWidth={2.0}
              opacity={0.78}
            />
            {nArrow && <polygon points={nArrow} fill="var(--math-area)" opacity={0.85} />}

            {showB && (
              <g>
                <line
                  x1={pProj.x}
                  y1={pProj.y}
                  x2={bTip.x}
                  y2={bTip.y}
                  stroke="var(--math-curve)"
                  strokeWidth={2.1}
                  strokeDasharray="5 3"
                />
                {bArrow && <polygon points={bArrow} fill="var(--math-curve)" />}
                <g
                  transform={`translate(${clamp(bTip.x + 7, 10, SVG_WIDTH - 36)}, ${clamp(bTip.y - 12, 10, SVG_HEIGHT - 28)})`}
                >
                  <rect
                    width={24}
                    height={20}
                    rx={4}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-curve)"
                    strokeWidth={1}
                  />
                  <text
                    x={12}
                    y={14}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                    fill="var(--math-curve)"
                  >
                    B
                  </text>
                </g>
              </g>
            )}

            {/* Tangential acceleration component a_T T */}
            {Math.abs(ev.aT) > 0.04 && (
              <g>
                <line
                  x1={pProj.x}
                  y1={pProj.y}
                  x2={aTTip.x}
                  y2={aTTip.y}
                  stroke="var(--math-secant)"
                  strokeWidth={3.1}
                  strokeLinecap="round"
                />
                {aTArrow && <polygon points={aTArrow} fill="var(--math-secant)" />}
              </g>
            )}

            {/* Normal acceleration component a_N N */}
            {ev.aN > 0.04 && (
              <g>
                <line
                  x1={pProj.x}
                  y1={pProj.y}
                  x2={aNTip.x}
                  y2={aNTip.y}
                  stroke="var(--math-area)"
                  strokeWidth={3.1}
                  strokeLinecap="round"
                />
                {aNArrow && <polygon points={aNArrow} fill="var(--math-area)" />}
              </g>
            )}

            {/* Total acceleration vector a */}
            <line
              x1={pProj.x}
              y1={pProj.y}
              x2={aTip.x}
              y2={aTip.y}
              stroke="var(--math-tangent)"
              strokeWidth={3.2}
              strokeLinecap="round"
            />
            {aArrow && <polygon points={aArrow} fill="var(--math-tangent)" />}

            {/* Labels for T, N, and a */}
            <g
              transform={`translate(${clamp(tTip.x + 8, 10, SVG_WIDTH - 36)}, ${clamp(tTip.y - 10, 10, SVG_HEIGHT - 28)})`}
            >
              <rect
                width={24}
                height={20}
                rx={4}
                fill="var(--math-callout-bg)"
                stroke="var(--math-secant)"
                strokeWidth={1}
              />
              <text
                x={12}
                y={14}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-secant)"
              >
                T
              </text>
            </g>

            <g
              transform={`translate(${clamp(nTip.x + 8, 10, SVG_WIDTH - 36)}, ${clamp(nTip.y - 10, 10, SVG_HEIGHT - 28)})`}
            >
              <rect
                width={24}
                height={20}
                rx={4}
                fill="var(--math-callout-bg)"
                stroke="var(--math-area)"
                strokeWidth={1}
              />
              <text
                x={12}
                y={14}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-area)"
              >
                N
              </text>
            </g>

            <g
              transform={`translate(${clamp(aTip.x + 8, 10, SVG_WIDTH - 36)}, ${clamp(aTip.y - 10, 10, SVG_HEIGHT - 28)})`}
            >
              <rect
                width={24}
                height={20}
                rx={4}
                fill="var(--math-callout-bg)"
                stroke="var(--math-tangent)"
                strokeWidth={1}
              />
              <text
                x={12}
                y={14}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-tangent)"
              >
                a
              </text>
            </g>

            {/* Moving particle */}
            <circle
              cx={pProj.x}
              cy={pProj.y}
              r={7.5}
              fill="var(--math-handle-p)"
              stroke="var(--math-handle-ring)"
              strokeWidth={2.4}
              style={{ filter: 'var(--math-glow)' }}
            />

            {/* Top-left HUD */}
            <g transform="translate(14, 14)">
              <rect
                width={296}
                height={54}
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
                |v| = {formatNum(ev.speed, 2)} | κ = {formatNum(ev.curvature, 3)}
              </text>
              <text
                x={12}
                y={41}
                fontSize="10.8"
                fontFamily="var(--font-mono)"
                fill="var(--text-secondary)"
              >
                a_T = {formatNum(ev.aT, 2)} | a_N = {formatNum(ev.aN, 2)}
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
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Total <MathTex tex={String.raw`\vec{a}`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            <MathTex tex={String.raw`a_T\vec{T}`} /> (speed change)
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <MathTex tex={String.raw`a_N\vec{N}`} /> & osculating plane
          </span>
          {showB && (
            <span className="legend-item">
              <span
                className="legend-swatch"
                style={{
                  background:
                    'repeating-linear-gradient(90deg, var(--math-curve) 0 5px, transparent 5px 8px)',
                }}
              />
              Binormal <MathTex tex={String.raw`\vec{B} = \vec{T}\times\vec{N}`} />
            </span>
          )}
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: '1fr' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Time t</span>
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
          <h2 className="panel-heading">Acceleration Splits Along T and N</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row" style={{ flexWrap: 'wrap' }}>
            <span>Motion</span>
            <MathTex tex={presetMeta.formulaTex} />
          </div>
          <div className="readout-row">
            <span>Speed</span>
            <MathTex tex={String.raw`\|\vec{v}\| = ${formatNum(ev.speed, 3)}`} />
          </div>
          <div className="readout-row">
            <span>Tangential</span>
            <MathTex
              tex={String.raw`a_T = \frac{\vec{v}\cdot\vec{a}}{\|\vec{v}\|} = ${formatNum(ev.aT, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Normal</span>
            <MathTex
              tex={String.raw`a_N = \frac{\|\vec{v}\times\vec{a}\|}{\|\vec{v}\|} = ${formatNum(ev.aN, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Curvature</span>
            <MathTex
              tex={String.raw`\kappa = \frac{a_N}{\|\vec{v}\|^2} = ${formatNum(ev.curvature, 3)}`}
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

export default MotionTnbFrameViz;
