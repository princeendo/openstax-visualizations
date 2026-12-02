import { useMemo, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { Axes3D } from '../shared/Axes3D';
import { formatNum } from '../shared/plot';
import {
  add3,
  arrowHead2D,
  build3DPolylinePath,
  project3D,
  scale3,
  type Camera3D,
  type Vec3,
} from '../shared/projection3d';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import {
  CROSS_PRESETS,
  buildAngleArc3D,
  buildParallelogramQuads,
  buildRightAngleSquare3D,
  evaluateCrossProduct,
  getCrossPreset,
  isVectorFacingCamera,
  type CrossOrder,
  type CrossPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  presetId?: CrossPresetId;
  u: Vec3;
  v: Vec3;
  order: CrossOrder;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'swap-order',
    title: '1. Swapping order reverses orientation',
    description:
      'Compare u × v against v × u on the same skewed vectors. The parallelogram area |u × v| stays identical, but the normal arrow flips 180° by the right-hand rule.',
    presetId: 'tilted-skew',
    u: { x: 2.4, y: 0.4, z: 0.4 },
    v: { x: 0.6, y: 2.2, z: 0.8 },
    order: 'vu',
  },
  {
    id: 'parallel-collapse',
    title: '2. Parallel vectors collapse parallelogram area to 0',
    description:
      'When v is a scalar multiple of u, sin θ = 0. The spanned parallelogram flattens into a line segment and u × v vanishes to the zero vector.',
    presetId: 'parallel',
    u: { x: 2.0, y: 1.0, z: 0.6 },
    v: { x: 1.0, y: 0.5, z: 0.3 },
    order: 'uv',
  },
  {
    id: 'unit-ij',
    title: '3. Unit i × j = k perpendicular max',
    description:
      'Unit basis vectors i and j meet at θ = 90° (sin θ = 1), spanning a unit square of area 1 and producing k = <0, 0, 1> straight up the +z axis.',
    presetId: 'ortho-ij',
    u: { x: 1.0, y: 0.0, z: 0.0 },
    v: { x: 0.0, y: 1.0, z: 0.0 },
    order: 'uv',
  },
];

function VectorLabelPill({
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
  const w = Math.max(26, text.length * 8.2 + 16);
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

export function CrossProductAreaViz() {
  const defaultPreset = getCrossPreset('tilted-skew');
  const [u, setU] = useState<Vec3>(defaultPreset.u);
  const [v, setV] = useState<Vec3>(defaultPreset.v);
  const [order, setOrder] = useState<CrossOrder>('uv');
  const [activePresetId, setActivePresetId] = useState<CrossPresetId | ''>('tilted-skew');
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

  const evalResult = useMemo(
    () => evaluateCrossProduct(u, v, order, 3.6),
    [u, v, order],
  );

  const paraQuads = useMemo(
    () => buildParallelogramQuads(u, v, camera, 6),
    [u, v, camera],
  );

  const angleArcPts = useMemo(() => buildAngleArc3D(u, v, 0.72, 24), [u, v]);
  const angleArcPath = useMemo(
    () => build3DPolylinePath(angleArcPts, camera),
    [angleArcPts, camera],
  );

  const rightSquareU = useMemo(
    () => (evalResult.isCollinear ? null : buildRightAngleSquare3D(u, evalResult.wDisplay, 0.34)),
    [u, evalResult.isCollinear, evalResult.wDisplay],
  );
  const rightSquareV = useMemo(
    () => (evalResult.isCollinear ? null : buildRightAngleSquare3D(v, evalResult.wDisplay, 0.34)),
    [v, evalResult.isCollinear, evalResult.wDisplay],
  );

  const originPt = project3D({ x: 0, y: 0, z: 0 }, camera);
  const uTipPt = project3D(u, camera);
  const vTipPt = project3D(v, camera);
  const uvCornerPt = project3D(add3(u, v), camera);
  const wTipPt = project3D(evalResult.wDisplay, camera);

  const uArrow = arrowHead2D(originPt, uTipPt, 9);
  const vArrow = arrowHead2D(originPt, vTipPt, 9);
  const wArrow = !evalResult.isCollinear ? arrowHead2D(originPt, wTipPt, 10) : '';

  const wFront = isVectorFacingCamera(evalResult.wDisplay, camera);

  const uLabelPt = project3D(scale3(u, 1.12), camera);
  const vLabelPt = project3D(scale3(v, 1.12), camera);
  const wLabelPt = project3D(
    add3(evalResult.wDisplay, scale3(evalResult.wDisplay, 0.14)),
    camera,
  );
  const areaLabelPt = project3D(scale3(add3(u, v), 0.5), camera);
  const thetaLabelPt =
    angleArcPts.length > 0
      ? project3D(scale3(angleArcPts[Math.floor(angleArcPts.length / 2)], 1.25), camera)
      : null;

  const updateU = (axis: keyof Vec3, value: number) => {
    setU((prev) => ({ ...prev, [axis]: value }));
    setActivePresetId('');
    setActivePromptId('');
  };

  const updateV = (axis: keyof Vec3, value: number) => {
    setV((prev) => ({ ...prev, [axis]: value }));
    setActivePresetId('');
    setActivePromptId('');
  };

  const applyPreset = (presetId: CrossPresetId) => {
    const preset = getCrossPreset(presetId);
    setU(preset.u);
    setV(preset.v);
    setActivePresetId(presetId);
    setActivePromptId('');
  };

  const swapVectors = () => {
    setU(v);
    setV(u);
    setActivePresetId('');
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setU(prompt.u);
    setV(prompt.v);
    setOrder(prompt.order);
    setActivePresetId(prompt.presetId ?? '');
    setActivePromptId(prompt.id);
  };

  const wSymbolText = order === 'uv' ? 'u x v' : 'v x u';
  const wSymbolTex = order === 'uv' ? String.raw`\vec{u}\times\vec{v}` : String.raw`\vec{v}\times\vec{u}`;

  const insightText = useMemo(() => {
    if (evalResult.isCollinear) {
      return 'Because u and v point along the same line (sin θ ≈ 0), the spanned parallelogram collapses to zero area and the cross product equals ⟨0, 0, 0⟩.';
    }
    const signNote =
      order === 'uv'
        ? 'Curving your right fingers from u toward v makes your thumb point along u × v.'
        : 'Reversing to v × u flips your right thumb 180°, keeping |v × u| = Area while negating orientation.';
    return `Area = |u||v| sin(${formatNum((evalResult.theta * 180) / Math.PI, 1)}°) = ${formatNum(evalResult.magW, 2)}, matching |${wSymbolText}|. ${signNote}`;
  }, [evalResult.isCollinear, evalResult.theta, evalResult.magW, order, wSymbolText]);

  const renderCrossVector = () => {
    if (evalResult.isCollinear) return null;
    const sqUPath = rightSquareU ? build3DPolylinePath(rightSquareU, camera) : '';
    const sqVPath = rightSquareV ? build3DPolylinePath(rightSquareV, camera) : '';
    return (
      <g>
        {sqUPath && (
          <path
            d={sqUPath}
            fill="none"
            stroke="var(--math-tangent)"
            strokeWidth={1.35}
            strokeOpacity={0.75}
          />
        )}
        {sqVPath && (
          <path
            d={sqVPath}
            fill="none"
            stroke="var(--math-tangent)"
            strokeWidth={1.35}
            strokeOpacity={0.75}
          />
        )}
        <line
          x1={originPt.x}
          y1={originPt.y}
          x2={wTipPt.x}
          y2={wTipPt.y}
          stroke="var(--math-tangent)"
          strokeWidth={3}
          strokeLinecap="round"
        />
        {wArrow && <polygon points={wArrow} fill="var(--math-tangent)" />}
        <VectorLabelPill
          x={wLabelPt.x}
          y={wLabelPt.y}
          text={wSymbolText}
          color="var(--math-tangent)"
        />
      </g>
    );
  };

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Cross product presets and order">
            <button
              type="button"
              className={`btn btn-sm ${order === 'uv' ? 'is-selected' : ''}`}
              onClick={() => {
                setOrder('uv');
                setActivePromptId('');
              }}
            >
              Order: u × v
            </button>
            <button
              type="button"
              className={`btn btn-sm ${order === 'vu' ? 'is-selected' : ''}`}
              onClick={() => {
                setOrder('vu');
                setActivePromptId('');
              }}
            >
              Swap: v × u
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={swapVectors}
              title="Exchange vector u and vector v values"
            >
              Swap u ↔ v
            </button>
            {CROSS_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`btn btn-sm ${activePresetId === preset.id ? 'is-selected' : ''}`}
                onClick={() => applyPreset(preset.id)}
              >
                {preset.label}
              </button>
            ))}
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
            aria-label="3D Cross product parallelogram area and right-hand normal stage"
            style={{ cursor: 'grab' }}
            {...orbitHandlers}
          >
            <Axes3D camera={camera} range={4} />

            {/* Cross product behind parallelogram when pointing away from camera */}
            {!wFront && renderCrossVector()}

            {/* Spanned Parallelogram */}
            {!evalResult.isCollinear && (
              <g>
                {paraQuads.map((q, idx) => (
                  <polygon
                    key={`pq-${idx}`}
                    points={q.svgPoints}
                    fill="var(--math-area)"
                    fillOpacity={0.18 + 0.34 * q.shade}
                    stroke="var(--math-area)"
                    strokeOpacity={0.22}
                    strokeWidth={0.7}
                  />
                ))}
                {/* Outer edges completing parallelogram */}
                <line
                  x1={uTipPt.x}
                  y1={uTipPt.y}
                  x2={uvCornerPt.x}
                  y2={uvCornerPt.y}
                  stroke="var(--math-area)"
                  strokeWidth={1.6}
                  strokeDasharray="5 4"
                />
                <line
                  x1={vTipPt.x}
                  y1={vTipPt.y}
                  x2={uvCornerPt.x}
                  y2={uvCornerPt.y}
                  stroke="var(--math-area)"
                  strokeWidth={1.6}
                  strokeDasharray="5 4"
                />
                <VectorLabelPill
                  x={areaLabelPt.x}
                  y={areaLabelPt.y}
                  text={`Area = ${formatNum(evalResult.magW, 2)}`}
                  color="var(--math-area)"
                />
              </g>
            )}

            {/* Angle theta arc */}
            {angleArcPath && (
              <g>
                <path
                  d={angleArcPath}
                  fill="none"
                  stroke="var(--text-secondary)"
                  strokeWidth={1.6}
                />
                {thetaLabelPt && (
                  <VectorLabelPill
                    x={thetaLabelPt.x}
                    y={thetaLabelPt.y}
                    text="θ"
                    color="var(--text-primary)"
                  />
                )}
              </g>
            )}

            {/* Vector u */}
            <line
              x1={originPt.x}
              y1={originPt.y}
              x2={uTipPt.x}
              y2={uTipPt.y}
              stroke="var(--math-curve)"
              strokeWidth={3}
              strokeLinecap="round"
            />
            {uArrow && <polygon points={uArrow} fill="var(--math-curve)" />}
            <VectorLabelPill
              x={uLabelPt.x}
              y={uLabelPt.y}
              text="u"
              color="var(--math-curve)"
            />

            {/* Vector v */}
            <line
              x1={originPt.x}
              y1={originPt.y}
              x2={vTipPt.x}
              y2={vTipPt.y}
              stroke="var(--math-secant)"
              strokeWidth={3}
              strokeLinecap="round"
            />
            {vArrow && <polygon points={vArrow} fill="var(--math-secant)" />}
            <VectorLabelPill
              x={vLabelPt.x}
              y={vLabelPt.y}
              text="v"
              color="var(--math-secant)"
            />

            {/* Cross product in front of parallelogram when facing camera */}
            {wFront && renderCrossVector()}

            {/* Origin anchor dot */}
            <circle
              cx={originPt.x}
              cy={originPt.y}
              r={4}
              fill="var(--text-primary)"
              stroke="var(--math-canvas-bg)"
              strokeWidth={1.5}
            />

            {/* Drag hint + scale badge */}
            <g transform="translate(14, 14)" pointerEvents="none">
              <rect
                x={0}
                y={0}
                width={evalResult.displayScale < 1 ? 372 : 204}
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
                {evalResult.displayScale < 1
                  ? `Drag to orbit 3D | Arrow scaled (|w| = ${formatNum(evalResult.magW, 2)})`
                  : 'Drag anywhere to orbit 3D'}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={String.raw`\vec{u}`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            <MathTex tex={String.raw`\vec{v}`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            <MathTex tex={wSymbolTex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <span>Spanned parallelogram</span>
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>uₓ</span>
              <span className="mono-val">{formatNum(u.x, 1)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-3}
              max={3}
              step={0.1}
              value={u.x}
              onChange={(e) => updateU('x', Number(e.target.value))}
            />
          </label>
          <label className="control-field">
            <div className="control-label-row">
              <span>uᵧ</span>
              <span className="mono-val">{formatNum(u.y, 1)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-3}
              max={3}
              step={0.1}
              value={u.y}
              onChange={(e) => updateU('y', Number(e.target.value))}
            />
          </label>
          <label className="control-field">
            <div className="control-label-row">
              <span>u_z</span>
              <span className="mono-val">{formatNum(u.z, 1)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-3}
              max={3}
              step={0.1}
              value={u.z}
              onChange={(e) => updateU('z', Number(e.target.value))}
            />
          </label>
          <label className="control-field">
            <div className="control-label-row">
              <span>vₓ</span>
              <span className="mono-val">{formatNum(v.x, 1)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-3}
              max={3}
              step={0.1}
              value={v.x}
              onChange={(e) => updateV('x', Number(e.target.value))}
            />
          </label>
          <label className="control-field">
            <div className="control-label-row">
              <span>vᵧ</span>
              <span className="mono-val">{formatNum(v.y, 1)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-3}
              max={3}
              step={0.1}
              value={v.y}
              onChange={(e) => updateV('y', Number(e.target.value))}
            />
          </label>
          <label className="control-field">
            <div className="control-label-row">
              <span>v_z</span>
              <span className="mono-val">{formatNum(v.z, 1)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-3}
              max={3}
              step={0.1}
              value={v.z}
              onChange={(e) => updateV('z', Number(e.target.value))}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Oriented Area & Right-Hand Normal</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Vector u</span>
            <MathTex
              tex={String.raw`\vec{u} = \langle ${formatNum(u.x, 1)},\; ${formatNum(u.y, 1)},\; ${formatNum(u.z, 1)} \rangle`}
            />
          </div>
          <div className="readout-row">
            <span>Vector v</span>
            <MathTex
              tex={String.raw`\vec{v} = \langle ${formatNum(v.x, 1)},\; ${formatNum(v.y, 1)},\; ${formatNum(v.z, 1)} \rangle`}
            />
          </div>
          <div className="readout-row">
            <span>Cross product</span>
            <MathTex
              tex={String.raw`${wSymbolTex} = \langle ${formatNum(evalResult.w.x, 2)},\; ${formatNum(evalResult.w.y, 2)},\; ${formatNum(evalResult.w.z, 2)} \rangle`}
            />
          </div>
          <div className="readout-row">
            <span>Magnitude = Area</span>
            <MathTex
              tex={String.raw`|${wSymbolTex}| = |\vec{u}||\vec{v}|\sin\theta = ${formatNum(evalResult.magW, 2)}`}
            />
          </div>
          <div className="readout-row">
            <span>Orthogonality check</span>
            <MathTex
              tex={String.raw`\vec{u}\cdot\vec{w} = ${formatNum(evalResult.dotUW, 2)},\; \vec{v}\cdot\vec{w} = ${formatNum(evalResult.dotVW, 2)}`}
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

export default CrossProductAreaViz;
