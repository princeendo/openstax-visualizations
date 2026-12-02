import { useMemo, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { Axes3D } from '../shared/Axes3D';
import { clamp, formatNum } from '../shared/plot';
import {
  build3DPolylinePath,
  project3D,
  sortByDepth,
  type Camera3D,
} from '../shared/projection3d';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import {
  BLOCK_S,
  TETRA_L,
  buildSolidShellQuads,
  buildSolidWireframeEdges,
  densityFn,
  getSliceArea,
  getSolidSummary,
  getSolidXMaxBase,
  getSolidZMax,
  getXMaxAtZ,
  getYMaxAt,
  getZTopAt,
  sampleHorizontalSliceOutline,
  type DensityMode,
  type SolidPreset,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: SolidPreset;
  densityMode: DensityMode;
  zSlice: number;
  xSlice: number;
  ySlice: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'tetra-slices',
    title: '1. Tetrahedron slices shrink as triangles (2.4 − z)²',
    description:
      'Scrub z upward on the tetrahedron: each horizontal slab R(z) is a right triangle of leg (2.4 − z), so A(z) = ½(2.4 − z)² shrinks quadratically to a point.',
    preset: 'tetrahedron',
    densityMode: 'volume',
    zSlice: 0.9,
    xSlice: 0.45,
    ySlice: 0.55,
  },
  {
    id: 'stick-bounds',
    title: '2. Vertical stick hits slanted plane z = 2.4 − x − y',
    description:
      'Slide x and y inside the base triangle: the vertical stick stops at the slanted roof z = 2.4 − x − y, while outside x + y = 2.4 the stick vanishes.',
    preset: 'tetrahedron',
    densityMode: 'volume',
    zSlice: 0.5,
    xSlice: 0.85,
    ySlice: 0.75,
  },
  {
    id: 'upward-mass',
    title: '3. Non-uniform density shifts mass above half-volume',
    description:
      'Switch to ρ = 1 + 0.5z on the parabolic dome or tetrahedron: even though half the volume sits below z½, more than half the mass sits above it!',
    preset: 'dome',
    densityMode: 'mass',
    zSlice: 0.64,
    xSlice: 0.65,
    ySlice: 0.65,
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
  const w = Math.max(40, text.length * 7.4 + 18);
  const h = 21;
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

export function TripleIntegralBoxViz() {
  const [preset, setPreset] = useState<SolidPreset>('tetrahedron');
  const [densityMode, setDensityMode] = useState<DensityMode>('volume');
  const [zSlice, setZSlice] = useState(0.8);
  const [xSlice, setXSlice] = useState(0.55);
  const [ySlice, setYSlice] = useState(0.65);
  const [activePromptId, setActivePromptId] = useState('');

  const { yaw, pitch, resetView, orbitHandlers } = useOrbitCamera({
    yaw: 0.72,
    pitch: 0.44,
  });

  const camera: Camera3D = useMemo(
    () => ({
      yaw,
      pitch,
      scale: 88,
      cx: 410,
      cy: 345,
      distance: 18,
    }),
    [yaw, pitch],
  );

  const zMax = getSolidZMax(preset);
  const xMaxBase = getSolidXMaxBase(preset);
  const clampedZ = clamp(zSlice, 0.05, zMax - 0.02);
  const clampedX = clamp(xSlice, 0.05, xMaxBase);
  const clampedY = clamp(ySlice, 0.05, xMaxBase);

  const summary = useMemo(
    () => getSolidSummary(preset, densityMode),
    [preset, densityMode],
  );

  const sliceArea = getSliceArea(preset, clampedZ);
  const rhoAtZ = densityFn(clampedZ, densityMode);
  const xMaxAtZ = getXMaxAtZ(preset, clampedZ);
  const yRibMaxOnSlice = getYMaxAt(preset, clampedX, clampedZ);
  const yRibMaxOnBase = getYMaxAt(preset, clampedX, 0);
  const zTopAtStick = getZTopAt(preset, clampedX, clampedY);
  const stickInsideBase = zTopAtStick > 0.01;

  const sortedQuads = useMemo(
    () => sortByDepth(buildSolidShellQuads(preset, camera)),
    [preset, camera],
  );

  const wireframePaths = useMemo(
    () =>
      buildSolidWireframeEdges(preset).map((edge) =>
        build3DPolylinePath(edge.points, camera),
      ),
    [preset, camera],
  );

  const sliceOutlinePts = useMemo(
    () => sampleHorizontalSliceOutline(preset, clampedZ, 40),
    [preset, clampedZ],
  );

  const slicePolygonPoints = useMemo(
    () =>
      sliceOutlinePts
        .map((pt) => {
          const p = project3D(pt, camera);
          return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
        })
        .join(' '),
    [sliceOutlinePts, camera],
  );

  const yRibSliceStart = project3D({ x: clampedX, y: 0, z: clampedZ }, camera);
  const yRibSliceEnd = project3D(
    { x: clampedX, y: yRibMaxOnSlice, z: clampedZ },
    camera,
  );

  const yRibBaseStart = project3D({ x: clampedX, y: 0, z: 0 }, camera);
  const yRibBaseEnd = project3D({ x: clampedX, y: yRibMaxOnBase, z: 0 }, camera);

  const stickBase = project3D({ x: clampedX, y: clampedY, z: 0 }, camera);
  const stickTop = project3D({ x: clampedX, y: clampedY, z: zTopAtStick }, camera);
  const stickPierce = project3D({ x: clampedX, y: clampedY, z: clampedZ }, camera);
  const stickPiercesSlab = stickInsideBase && clampedZ <= zTopAtStick;

  const zSliceMarker = project3D({ x: 0, y: 0, z: clampedZ }, camera);
  const slabCenter = project3D(
    {
      x: Math.min(0.7, xMaxAtZ * 0.45),
      y: Math.min(0.7, xMaxAtZ * 0.45),
      z: clampedZ,
    },
    camera,
  );

  const applyPrompt = (p: DiscoveryPrompt) => {
    setPreset(p.preset);
    setDensityMode(p.densityMode);
    setZSlice(p.zSlice);
    setXSlice(p.xSlice);
    setYSlice(p.ySlice);
    setActivePromptId(p.id);
  };

  const handlePresetChange = (nextPreset: SolidPreset) => {
    setPreset(nextPreset);
    setActivePromptId('');
    const nextZMax = getSolidZMax(nextPreset);
    setZSlice((prev) => clamp(prev, 0.1, nextZMax - 0.05));
    const nextXMax = getSolidXMaxBase(nextPreset);
    setXSlice((prev) => clamp(prev, 0.1, nextXMax - 0.1));
    setYSlice((prev) => clamp(prev, 0.1, nextXMax - 0.1));
  };

  const boundsFormulaTex = useMemo(() => {
    if (preset === 'tetrahedron') {
      return String.raw`0 \le z \le ${TETRA_L - clampedX - clampedY > 0 ? formatNum(TETRA_L - clampedX - clampedY, 2) : '0'} \;\; (\text{roof } z = 2.4 - x - y)`;
    }
    if (preset === 'dome') {
      return String.raw`0 \le z \le ${formatNum(zTopAtStick, 2)} \;\; (\text{roof } z = 2.2 - 0.5(x^2+y^2))`;
    }
    return String.raw`0 \le z \le ${formatNum(BLOCK_S, 2)} \;\; (\text{box } [0,2]^3)`;
  }, [preset, clampedX, clampedY, zTopAtStick]);

  const insightText = useMemo(() => {
    if (!stickInsideBase) {
      return `Point (${formatNum(clampedX, 2)}, ${formatNum(clampedY, 2)}) sits outside the 2D base footprint D_xy, so the vertical z-stick has length 0! Slide x or y back inside D_xy.`;
    }
    if (densityMode === 'mass') {
      const upperShare = (100 * summary.massAboveHalfVol) / summary.mass;
      return `With ρ(z) = 1 + 0.5z, upper slabs weigh more per unit area: ${formatNum(upperShare, 1)}% of total mass sits above the half-volume plane z½ = ${formatNum(summary.halfVolumeZ, 2)}, lifting z̄ to ${formatNum(summary.zCentroidMass, 2)}.`;
    }
    if (preset === 'tetrahedron') {
      return `3D → 2D → 1D: fixing z = ${formatNum(clampedZ, 2)} cuts a triangle R(z) of area A(z) = ${formatNum(sliceArea, 2)}; fixing x = ${formatNum(clampedX, 2)} cuts a y-rib of length ${formatNum(yRibMaxOnSlice, 2)}.`;
    }
    if (preset === 'dome') {
      return `At height z = ${formatNum(clampedZ, 2)}, the horizontal slab is a quarter-disk of radius r = ${formatNum(xMaxAtZ, 2)} and area A(z) = ${formatNum(sliceArea, 2)}.`;
    }
    return `On the [0, 2]³ block, every horizontal slab R(z) has constant area A(z) = 4.00 and every vertical stick spans z ∈ [0, 2.00].`;
  }, [
    stickInsideBase,
    clampedX,
    clampedY,
    densityMode,
    summary,
    preset,
    clampedZ,
    sliceArea,
    yRibMaxOnSlice,
    xMaxAtZ,
  ]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Solid shape preset">
            <button
              type="button"
              className={`btn btn-sm preset-chip ${preset === 'tetrahedron' ? 'is-selected is-active' : ''}`}
              onClick={() => handlePresetChange('tetrahedron')}
            >
              Tetrahedron
            </button>
            <button
              type="button"
              className={`btn btn-sm preset-chip ${preset === 'dome' ? 'is-selected is-active' : ''}`}
              onClick={() => handlePresetChange('dome')}
            >
              Parabolic Dome
            </button>
            <button
              type="button"
              className={`btn btn-sm preset-chip ${preset === 'block' ? 'is-selected is-active' : ''}`}
              onClick={() => handlePresetChange('block')}
            >
              Rectangular Block
            </button>
          </div>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm preset-chip ${densityMode === 'volume' ? 'is-selected is-active' : ''}`}
              onClick={() => {
                setDensityMode('volume');
                setActivePromptId('');
              }}
            >
              ρ = 1 (Volume)
            </button>
            <button
              type="button"
              className={`btn btn-sm preset-chip ${densityMode === 'mass' ? 'is-selected is-active' : ''}`}
              onClick={() => {
                setDensityMode('mass');
                setActivePromptId('');
              }}
            >
              ρ = 1 + 0.5z (Mass)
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
            aria-label="Triple integral 3D solid with movable z-slab, y-rib, and vertical z-stick"
            style={{ cursor: 'grab' }}
            {...orbitHandlers}
          >
            <Axes3D camera={camera} range={3.2} />

            {/* Translucent outer shell of solid */}
            <g>
              {sortedQuads.map((q, idx) => (
                <polygon
                  key={`shell-${idx}`}
                  points={q.svgPoints}
                  fill="var(--math-curve)"
                  fillOpacity={
                    densityMode === 'mass'
                      ? 0.08 + 0.14 * q.shade + 0.06 * clamp(q.zMid / zMax, 0, 1)
                      : 0.08 + 0.14 * q.shade
                  }
                  stroke="var(--math-curve)"
                  strokeOpacity={0.18}
                  strokeWidth={0.6}
                />
              ))}
            </g>

            {/* Crisp solid wireframe */}
            <g>
              {wireframePaths.map((d, idx) => (
                <path
                  key={`wf-${idx}`}
                  d={d}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth={1.75}
                  strokeOpacity={0.78}
                />
              ))}
            </g>

            {/* Base xy-plane y-rib at x = clampedX */}
            {yRibMaxOnBase > 0.01 && (
              <line
                x1={yRibBaseStart.x}
                y1={yRibBaseStart.y}
                x2={yRibBaseEnd.x}
                y2={yRibBaseEnd.y}
                stroke="var(--math-secant)"
                strokeWidth={2}
                strokeDasharray="5 4"
                strokeOpacity={0.8}
              />
            )}

            {/* Horizontal 2D cross-section R(z) */}
            {slicePolygonPoints && (
              <polygon
                points={slicePolygonPoints}
                fill="var(--math-area)"
                fillOpacity={0.34}
                stroke="var(--math-area)"
                strokeWidth={2.4}
              />
            )}

            {/* 1D y-rib inside the z-slab at x = clampedX */}
            {yRibMaxOnSlice > 0.01 && (
              <g>
                <line
                  x1={yRibSliceStart.x}
                  y1={yRibSliceStart.y}
                  x2={yRibSliceEnd.x}
                  y2={yRibSliceEnd.y}
                  stroke="var(--math-secant)"
                  strokeWidth={3.2}
                  strokeLinecap="round"
                />
                <circle
                  cx={yRibSliceStart.x}
                  cy={yRibSliceStart.y}
                  r={3.5}
                  fill="var(--math-secant)"
                />
                <circle
                  cx={yRibSliceEnd.x}
                  cy={yRibSliceEnd.y}
                  r={3.5}
                  fill="var(--math-secant)"
                />
              </g>
            )}

            {/* 1D Vertical stick at (clampedX, clampedY) */}
            {stickInsideBase ? (
              <g>
                <line
                  x1={stickBase.x}
                  y1={stickBase.y}
                  x2={stickTop.x}
                  y2={stickTop.y}
                  stroke="var(--math-tangent)"
                  strokeWidth={3.4}
                  strokeLinecap="round"
                />
                <circle
                  cx={stickBase.x}
                  cy={stickBase.y}
                  r={4.2}
                  fill="var(--math-tangent)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={1.5}
                />
                <circle
                  cx={stickTop.x}
                  cy={stickTop.y}
                  r={4.8}
                  fill="var(--math-tangent)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={1.5}
                />
                {stickPiercesSlab && (
                  <circle
                    cx={stickPierce.x}
                    cy={stickPierce.y}
                    r={5.2}
                    fill="var(--math-handle-p)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={1.8}
                  />
                )}
              </g>
            ) : (
              <g>
                <circle
                  cx={stickBase.x}
                  cy={stickBase.y}
                  r={4.5}
                  fill="none"
                  stroke="var(--math-tangent)"
                  strokeWidth={2}
                />
                <LabelPill
                  x={stickBase.x}
                  y={stickBase.y - 20}
                  text="Outside base D_xy"
                  color="var(--math-tangent)"
                />
              </g>
            )}

            {/* Z-slice tick on z-axis & slab area label */}
            <circle
              cx={zSliceMarker.x}
              cy={zSliceMarker.y}
              r={4.2}
              fill="var(--math-area)"
              stroke="var(--math-handle-ring)"
              strokeWidth={1.5}
            />
            <LabelPill
              x={zSliceMarker.x - 46}
              y={zSliceMarker.y}
              text={`z=${formatNum(clampedZ, 2)}`}
              color="var(--math-area)"
            />
            {sliceArea > 0.08 && (
              <LabelPill
                x={slabCenter.x + 26}
                y={slabCenter.y - 16}
                text={`A(z)=${formatNum(sliceArea, 2)}`}
                color="var(--math-area)"
              />
            )}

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
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <span>3D solid E</span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <span>2D horizontal slab R(z)</span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            <span>1D y-rib at x</span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            <span>1D vertical stick z(x, y)</span>
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Slab height z</span>
              <span className="mono-val">{formatNum(clampedZ, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0.1}
              max={Number((zMax - 0.02).toFixed(2))}
              step={0.02}
              value={clampedZ}
              onChange={(e) => {
                setZSlice(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Rib position x</span>
              <span className="mono-val">{formatNum(clampedX, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0.05}
              max={Number(xMaxBase.toFixed(2))}
              step={0.03}
              value={clampedX}
              onChange={(e) => {
                setXSlice(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Stick position y</span>
              <span className="mono-val">{formatNum(clampedY, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0.05}
              max={Number(xMaxBase.toFixed(2))}
              step={0.03}
              value={clampedY}
              onChange={(e) => {
                setYSlice(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Triple Integrals: 3D → 2D → 1D</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>{densityMode === 'volume' ? 'Volume V' : 'Mass M'}</span>
            <MathTex
              tex={
                densityMode === 'volume'
                  ? String.raw`\iiint_E 1\,dV = ${formatNum(summary.volume, 3)}`
                  : String.raw`\iiint_E (1 + 0.5z)\,dV = ${formatNum(summary.mass, 3)}`
              }
            />
          </div>
          <div className="readout-row">
            <span>Slab A(z)</span>
            <MathTex
              tex={String.raw`A(${formatNum(clampedZ, 2)}) = ${formatNum(sliceArea, 2)},\; \rho = ${formatNum(rhoAtZ, 2)}`}
            />
          </div>
          <div className="readout-row">
            <span>Stick bounds</span>
            <MathTex tex={boundsFormulaTex} />
          </div>
          <div className="readout-row">
            <span>Balance height</span>
            <MathTex
              tex={String.raw`\bar{z}_{\text{vol}} = ${formatNum(summary.zCentroidVolume, 2)} \;\to\; \bar{z} = ${formatNum(summary.zCentroidMass, 2)}`}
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

export default TripleIntegralBoxViz;
