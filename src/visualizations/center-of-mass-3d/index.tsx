import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  computeLaminaProperties,
  getDefaultHotspot,
  getLaminaBoundaryPolygon,
  getLaminaViewport,
  sampleLaminaDensityCells,
  type LaminaPreset,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: LaminaPreset;
  kx: number;
  ky: number;
  hotspotWeight: number;
  hotspotX: number;
  hotspotY: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'uniform-centroid',
    title: '1. Uniform density locks center of mass onto centroid',
    description:
      'With ρ(x, y) = 1 (kx = 0, ky = 0, hotspot = 0), the weighted center of mass (x̄, ȳ) sits directly on the geometric centroid—for the semicircle, (0, 4R / 3π).',
    preset: 'semicircle',
    kx: 0,
    ky: 0,
    hotspotWeight: 0,
    hotspotX: 1.35,
    hotspotY: 0.85,
  },
  {
    id: 'l-bracket-air',
    title: '2. Concave L-plate puts balance point in thin air',
    description:
      'On the L-bracket, uniform mass averages to (x̄, ȳ) ≈ (1.10, 1.10)—right in the empty notch outside the metal plate!',
    preset: 'l-bracket',
    kx: 0,
    ky: 0,
    hotspotWeight: 0,
    hotspotX: 2.35,
    hotspotY: 0.5,
  },
  {
    id: 'inertia-outward',
    title: '3. Pushing mass outward increases I₀ = ∬ r² dm quadratically',
    description:
      'Tilt kx = 0.75, ky = 0.75 (or drag the dense hotspot toward an outer corner): because inertia weights mass by r², outer mass boosts I₀ dramatically.',
    preset: 'triangle',
    kx: 0.75,
    ky: 0.75,
    hotspotWeight: 2.8,
    hotspotX: 2.35,
    hotspotY: 0.45,
  },
];

function MapPill({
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
  const w = Math.max(44, text.length * 7.2 + 18);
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

export function CenterOfMass3DViz() {
  const [preset, setPreset] = useState<LaminaPreset>('triangle');
  const [kx, setKx] = useState(0.35);
  const [ky, setKy] = useState(0.2);
  const [hotspotWeight, setHotspotWeight] = useState(0);
  const [hotspotPos, setHotspotPos] = useState<{ x: number; y: number }>(() =>
    getDefaultHotspot('triangle'),
  );
  const [draggingHotspot, setDraggingHotspot] = useState(false);
  const [activePromptId, setActivePromptId] = useState('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const activePointerId = useRef<number | null>(null);

  const bounds = useMemo(() => getLaminaViewport(preset), [preset]);
  const transform = useMemo(
    () => createPlotTransform(bounds, SVG_WIDTH, SVG_HEIGHT),
    [bounds],
  );

  const densityParams = useMemo(
    () => ({
      kx,
      ky,
      hotspot: {
        x: hotspotPos.x,
        y: hotspotPos.y,
        weight: hotspotWeight,
      },
    }),
    [kx, ky, hotspotPos, hotspotWeight],
  );

  const props = useMemo(
    () => computeLaminaProperties(preset, densityParams),
    [preset, densityParams],
  );

  const cells = useMemo(
    () => sampleLaminaDensityCells(preset, densityParams, 34),
    [preset, densityParams],
  );

  const boundaryPts = useMemo(() => getLaminaBoundaryPolygon(preset), [preset]);
  const boundarySvgPoints = useMemo(
    () =>
      boundaryPts
        .map(
          (p) =>
            `${transform.toScreenX(p.x).toFixed(1)},${transform.toScreenY(p.y).toFixed(1)}`,
        )
        .join(' '),
    [boundaryPts, transform],
  );

  const centroidScreen = {
    x: transform.toScreenX(props.centroidX),
    y: transform.toScreenY(props.centroidY),
  };
  const comScreen = {
    x: transform.toScreenX(props.xBar),
    y: transform.toScreenY(props.yBar),
  };
  const hotspotScreen = {
    x: transform.toScreenX(hotspotPos.x),
    y: transform.toScreenY(hotspotPos.y),
  };

  const markerDist = Math.hypot(
    comScreen.x - centroidScreen.x,
    comScreen.y - centroidScreen.y,
  );

  const updateHotspotFromPointer = (event: PointerEvent<Element>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const sx = ((event.clientX - rect.left) / rect.width) * SVG_WIDTH;
    const sy = ((event.clientY - rect.top) / rect.height) * SVG_HEIGHT;
    const wx = clamp(transform.toWorldX(sx), bounds.xMin + 0.15, bounds.xMax - 0.15);
    const wy = clamp(transform.toWorldY(sy), bounds.yMin + 0.15, bounds.yMax - 0.15);
    setHotspotPos({ x: wx, y: wy });
  };

  const handleHotspotPointerDown = (event: PointerEvent<SVGGElement>) => {
    event.stopPropagation();
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    event.currentTarget.setPointerCapture(event.pointerId);
    activePointerId.current = event.pointerId;
    setDraggingHotspot(true);
    setActivePromptId('');
    if (hotspotWeight < 0.4) {
      setHotspotWeight(2.5);
    }
    updateHotspotFromPointer(event);
  };

  const handleHotspotPointerMove = (event: PointerEvent<SVGGElement>) => {
    if (activePointerId.current !== event.pointerId) return;
    updateHotspotFromPointer(event);
  };

  const endHotspotDrag = (event: PointerEvent<SVGGElement>) => {
    if (activePointerId.current !== event.pointerId) return;
    activePointerId.current = null;
    setDraggingHotspot(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const handlePresetChange = (next: LaminaPreset) => {
    setPreset(next);
    setHotspotPos(getDefaultHotspot(next));
    setActivePromptId('');
  };

  const applyPrompt = (p: DiscoveryPrompt) => {
    setPreset(p.preset);
    setKx(p.kx);
    setKy(p.ky);
    setHotspotWeight(p.hotspotWeight);
    setHotspotPos({ x: p.hotspotX, y: p.hotspotY });
    setActivePromptId(p.id);
  };

  const insightText = useMemo(() => {
    if (!props.centerInsideLamina) {
      return `Notice (x̄, ȳ) = (${formatNum(props.xBar, 2)}, ${formatNum(props.yBar, 2)}) hovers outside the solid plate! Because the lamina is concave, the average of its mass sits in empty air.`;
    }
    if (markerDist < 8) {
      return `Density is uniform here, so the weighted center of mass (x̄, ȳ) coincides with the purely geometric centroid (${formatNum(props.centroidX, 2)}, ${formatNum(props.centroidY, 2)}).`;
    }
    return `Weighted density pulls (x̄, ȳ) away from the geometric centroid toward heavier regions, while I₀ = ${formatNum(props.i0, 2)} measures rotational resistance around the origin.`;
  }, [props, markerDist]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Lamina shape preset">
            <button
              type="button"
              className={`btn btn-sm preset-chip ${preset === 'triangle' ? 'is-selected is-active' : ''}`}
              onClick={() => handlePresetChange('triangle')}
            >
              Right Triangle (b=3, h=3)
            </button>
            <button
              type="button"
              className={`btn btn-sm preset-chip ${preset === 'semicircle' ? 'is-selected is-active' : ''}`}
              onClick={() => handlePresetChange('semicircle')}
            >
              Semicircle Disk (R=2.2)
            </button>
            <button
              type="button"
              className={`btn btn-sm preset-chip ${preset === 'l-bracket' ? 'is-selected is-active' : ''}`}
              onClick={() => handlePresetChange('l-bracket')}
            >
              L-Bracket
            </button>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setKx(0);
              setKy(0);
              setHotspotWeight(0);
              setActivePromptId('');
            }}
          >
            Reset Uniform ρ = 1
          </button>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            role="img"
            aria-label="2D lamina density shading, geometric centroid, and center of mass"
          >
            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {/* Density-shaded lamina cells */}
            <g>
              {cells.map((cell, idx) => {
                const xLeft = transform.toScreenX(cell.x - cell.dx * 0.5);
                const xRight = transform.toScreenX(cell.x + cell.dx * 0.5);
                const yTop = transform.toScreenY(cell.y + cell.dy * 0.5);
                const yBottom = transform.toScreenY(cell.y - cell.dy * 0.5);
                return (
                  <rect
                    key={`cell-${idx}`}
                    x={xLeft}
                    y={yTop}
                    width={Math.max(1, xRight - xLeft + 0.6)}
                    height={Math.max(1, yBottom - yTop + 0.6)}
                    fill="var(--math-area)"
                    fillOpacity={0.12 + 0.68 * cell.normIntensity}
                  />
                );
              })}
            </g>

            {/* Crisp lamina boundary */}
            <polygon
              points={boundarySvgPoints}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth={2.4}
              strokeLinejoin="round"
            />

            {/* Connecting shift vector from centroid to center of mass */}
            {markerDist > 6 && (
              <line
                x1={centroidScreen.x}
                y1={centroidScreen.y}
                x2={comScreen.x}
                y2={comScreen.y}
                stroke="var(--math-tangent)"
                strokeWidth={2}
                strokeDasharray="5 4"
              />
            )}

            {/* Geometric Centroid (uniform density) */}
            <g>
              <circle
                cx={centroidScreen.x}
                cy={centroidScreen.y}
                r={8.5}
                fill="var(--math-canvas-bg)"
                fillOpacity={0.85}
                stroke="var(--math-secant)"
                strokeWidth={2.5}
              />
              <MapPill
                x={centroidScreen.x}
                y={centroidScreen.y + (markerDist < 28 ? 24 : 22)}
                text={`Centroid (${formatNum(props.centroidX, 2)}, ${formatNum(props.centroidY, 2)})`}
                color="var(--math-secant)"
              />
            </g>

            {/* True Center of Mass (xBar, yBar) */}
            <g>
              <line
                x1={comScreen.x - 11}
                y1={comScreen.y}
                x2={comScreen.x + 11}
                y2={comScreen.y}
                stroke="var(--math-tangent)"
                strokeWidth={2.2}
              />
              <line
                x1={comScreen.x}
                y1={comScreen.y - 11}
                x2={comScreen.x}
                y2={comScreen.y + 11}
                stroke="var(--math-tangent)"
                strokeWidth={2.2}
              />
              <circle
                cx={comScreen.x}
                cy={comScreen.y}
                r={6}
                fill="var(--math-tangent)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
              />
              <MapPill
                x={comScreen.x}
                y={comScreen.y - (markerDist < 28 ? 26 : 22)}
                text={
                  props.centerInsideLamina
                    ? `CM (${formatNum(props.xBar, 2)}, ${formatNum(props.yBar, 2)})`
                    : `CM (${formatNum(props.xBar, 2)}, ${formatNum(props.yBar, 2)}) outside!`
                }
                color="var(--math-tangent)"
              />
            </g>

            {/* Draggable dense hotspot weight */}
            <g
              style={{ cursor: draggingHotspot ? 'grabbing' : 'grab' }}
              onPointerDown={handleHotspotPointerDown}
              onPointerMove={handleHotspotPointerMove}
              onPointerUp={endHotspotDrag}
              onPointerCancel={endHotspotDrag}
            >
              <circle
                cx={hotspotScreen.x}
                cy={hotspotScreen.y}
                r={hotspotWeight > 0 ? 18 : 14}
                fill="var(--math-handle-p)"
                fillOpacity={hotspotWeight > 0 ? 0.18 : 0.08}
                stroke="var(--math-handle-p)"
                strokeWidth={1.6}
                strokeDasharray={hotspotWeight > 0 ? undefined : '4 3'}
              />
              <circle
                cx={hotspotScreen.x}
                cy={hotspotScreen.y}
                r={7}
                fill={hotspotWeight > 0 ? 'var(--math-handle-p)' : 'var(--math-canvas-bg)'}
                stroke="var(--math-handle-p)"
                strokeWidth={2.2}
              />
              <MapPill
                x={hotspotScreen.x}
                y={hotspotScreen.y - 24}
                text={
                  hotspotWeight > 0
                    ? `Hotspot +${formatNum(hotspotWeight, 1)}`
                    : 'Drag weight'
                }
                color="var(--math-handle-p)"
              />
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <span>Density ρ(x, y) shading</span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            <span>Geometric centroid (ρ = 1)</span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            <span>Center of mass (x̄, ȳ)</span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-handle-p)' }} />
            <span>Draggable dense hotspot</span>
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Horizontal tilt kx</span>
              <span className="mono-val">{formatNum(kx, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-0.4}
              max={0.8}
              step={0.05}
              value={kx}
              onChange={(e) => {
                setKx(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Vertical tilt ky</span>
              <span className="mono-val">{formatNum(ky, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-0.4}
              max={0.8}
              step={0.05}
              value={ky}
              onChange={(e) => {
                setKy(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Hotspot mass</span>
              <span className="mono-val">{formatNum(hotspotWeight, 1)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={4}
              step={0.2}
              value={hotspotWeight}
              onChange={(e) => {
                setHotspotWeight(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Centers of Mass & Moments of Inertia</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Total mass M</span>
            <MathTex
              tex={String.raw`M = \iint_R \rho\,dA = ${formatNum(props.mass, 2)}`}
            />
          </div>
          <div className="readout-row">
            <span>Moments (Mₓ, Mᵧ)</span>
            <MathTex
              tex={String.raw`(${formatNum(props.mx, 2)},\; ${formatNum(props.my, 2)})`}
            />
          </div>
          <div className="readout-row">
            <span>Center (x̄, ȳ)</span>
            <MathTex
              tex={String.raw`(${formatNum(props.xBar, 2)},\; ${formatNum(props.yBar, 2)})`}
            />
          </div>
          <div className="readout-row">
            <span>Inertia Iₓ, Iᵧ, I₀</span>
            <MathTex
              tex={String.raw`${formatNum(props.ix, 2)},\; ${formatNum(props.iy, 2)},\; I_0 = ${formatNum(props.i0, 2)}`}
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

export default CenterOfMass3DViz;
