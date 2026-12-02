import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  computePolarGrid,
  getPolarSectorPreset,
  POLAR_INTEGRANDS,
  POLAR_SECTOR_PRESETS,
  POLAR_VIEWPORT,
  unwrapAngleInSector,
  type PolarIntegrandId,
  type PolarPatch,
  type PolarSectorPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: PolarSectorPresetId;
  integrand: PolarIntegrandId;
  nr: number;
  nTheta: number;
  rIdx: number;
  thetaIdx: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'linear-stretch',
    title: '1. Outer cells grow linearly with radius r',
    description:
      'Compare the inner ring cell (amber) and outer cell (coral) along the same spoke. Both have identical Δr and Δθ, yet the outer arc length r·Δθ—and area dA = r Δr Δθ—stretches proportionally to r!',
    preset: 'annular-sector',
    integrand: 'one',
    nr: 5,
    nTheta: 8,
    rIdx: 4,
    thetaIdx: 2,
  },
  {
    id: 'origin-pinch',
    title: '2. Near origin r → 0, wedges pinch to triangles',
    description:
      'In Origin Wedge (r₀ = 0), drag the highlighted cell inward to Ring #1. As r_inner → 0, the inner arc vanishes and the cell collapses into a sharp triangle of area ½ (Δr)² Δθ.',
    preset: 'origin-wedge',
    integrand: 'one',
    nr: 6,
    nTheta: 10,
    rIdx: 0,
    thetaIdx: 3,
  },
  {
    id: 'refine-polar',
    title: '3. Refine nr, nθ to match exact integral',
    description:
      'With f = 1 + 0.5 cos θ on a coarse 3×4 grid, the Riemann sum slightly deviates from the exact value. Slide nr → 8 and nθ → 14 to watch Σ f(r*, θ*) r* Δr Δθ converge.',
    preset: 'full-ring',
    integrand: 'cos-mod',
    nr: 3,
    nTheta: 4,
    rIdx: 2,
    thetaIdx: 0,
  },
];

function buildPolarPatchPath(
  patch: PolarPatch,
  cx: number,
  cy: number,
  scale: number,
): string {
  const r0Px = patch.r0 * scale;
  const r1Px = patch.r1 * scale;
  const cos0 = Math.cos(patch.t0);
  const sin0 = Math.sin(patch.t0);
  const cos1 = Math.cos(patch.t1);
  const sin1 = Math.sin(patch.t1);

  // Screen coordinates: y flips sign
  const x1Out = cx + r1Px * cos0;
  const y1Out = cy - r1Px * sin0;
  const x2Out = cx + r1Px * cos1;
  const y2Out = cy - r1Px * sin1;
  const largeArc = patch.t1 - patch.t0 > Math.PI ? 1 : 0;

  if (patch.r0 <= 1e-6) {
    return `M ${cx.toFixed(2)} ${cy.toFixed(2)} L ${x1Out.toFixed(2)} ${y1Out.toFixed(2)} A ${r1Px.toFixed(2)} ${r1Px.toFixed(2)} 0 ${largeArc} 0 ${x2Out.toFixed(2)} ${y2Out.toFixed(2)} Z`;
  }

  const x1In = cx + r0Px * cos0;
  const y1In = cy - r0Px * sin0;
  const x2In = cx + r0Px * cos1;
  const y2In = cy - r0Px * sin1;

  return [
    `M ${x1In.toFixed(2)} ${y1In.toFixed(2)}`,
    `L ${x1Out.toFixed(2)} ${y1Out.toFixed(2)}`,
    `A ${r1Px.toFixed(2)} ${r1Px.toFixed(2)} 0 ${largeArc} 0 ${x2Out.toFixed(2)} ${y2Out.toFixed(2)}`,
    `L ${x2In.toFixed(2)} ${y2In.toFixed(2)}`,
    `A ${r0Px.toFixed(2)} ${r0Px.toFixed(2)} 0 ${largeArc} 1 ${x1In.toFixed(2)} ${y1In.toFixed(2)}`,
    'Z',
  ].join(' ');
}

export function DoubleIntegralPolarViz() {
  const [preset, setPreset] = useState<PolarSectorPresetId>('annular-sector');
  const [integrand, setIntegrand] = useState<PolarIntegrandId>('one');
  const [nr, setNr] = useState<number>(5);
  const [nTheta, setNTheta] = useState<number>(8);
  const [rIdx, setRIdx] = useState<number>(4);
  const [thetaIdx, setThetaIdx] = useState<number>(2);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const presetMeta = getPolarSectorPreset(preset);

  const transform = useMemo(
    () => createPlotTransform(POLAR_VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const cx = transform.toScreenX(0);
  const cy = transform.toScreenY(0);
  const scale = SVG_HEIGHT / (POLAR_VIEWPORT.yMax - POLAR_VIEWPORT.yMin);

  const safeRIdx = clamp(rIdx, 0, nr - 1);
  const safeThetaIdx = clamp(thetaIdx, 0, nTheta - 1);

  const grid = useMemo(
    () => computePolarGrid(preset, integrand, nr, nTheta),
    [preset, integrand, nr, nTheta],
  );

  const maxFVal = useMemo(() => {
    let mx = 1;
    for (const p of grid.patches) {
      if (p.fVal > mx) mx = p.fVal;
    }
    return mx;
  }, [grid.patches]);

  const innerRefPatch = useMemo(
    () =>
      grid.patches.find(
        (p) => p.rIdx === 0 && p.thetaIdx === safeThetaIdx,
      ) ?? grid.patches[0],
    [grid.patches, safeThetaIdx],
  );

  const activePatch = useMemo(
    () =>
      grid.patches.find(
        (p) => p.rIdx === safeRIdx && p.thetaIdx === safeThetaIdx,
      ) ?? grid.patches[0],
    [grid.patches, safeRIdx, safeThetaIdx],
  );

  const updateSelectionFromPointer = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    const sy = ((clientY - rect.top) / rect.height) * SVG_HEIGHT;
    if (sx > 570) return;

    const wx = transform.toWorldX(sx);
    const wy = transform.toWorldY(sy);
    const r = Math.hypot(wx, wy);
    const nextRIdx = clamp(
      Math.floor((r - presetMeta.rMin) / grid.dr),
      0,
      nr - 1,
    );

    if (r > 0.08) {
      const unwrapped = unwrapAngleInSector(
        Math.atan2(wy, wx),
        presetMeta.tMin,
        presetMeta.tMax,
      );
      const nextTIdx = clamp(
        Math.floor((unwrapped - presetMeta.tMin) / grid.dTheta),
        0,
        nTheta - 1,
      );
      setThetaIdx(nextTIdx);
    }

    setRIdx(nextRIdx);
    setActivePromptId('');
  };

  const handlePointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const svg = svgRef.current;
    if (svg) {
      const rect = svg.getBoundingClientRect();
      const sx = ((e.clientX - rect.left) / rect.width) * SVG_WIDTH;
      if (sx > 570) return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    updateSelectionFromPointer(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!isDragging) return;
    updateSelectionFromPointer(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: PointerEvent<SVGSVGElement>) => {
    if (!isDragging) return;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setIntegrand(prompt.integrand);
    setNr(prompt.nr);
    setNTheta(prompt.nTheta);
    setRIdx(prompt.rIdx);
    setThetaIdx(prompt.thetaIdx);
    setActivePromptId(prompt.id);
  };

  const ratio =
    innerRefPatch.polarArea > 1e-9
      ? activePatch.polarArea / innerRefPatch.polarArea
      : 1;

  const activeHandleX = transform.toScreenX(
    activePatch.rMid * Math.cos(activePatch.tMid),
  );
  const activeHandleY = transform.toScreenY(
    activePatch.rMid * Math.sin(activePatch.tMid),
  );

  // Right-side comparison bars
  const maxBarArea = Math.max(
    activePatch.naiveArea,
    innerRefPatch.polarArea,
    activePatch.polarArea,
    1e-4,
  );
  const barMaxWidth = 176;

  // Unwrapped patch schematic dimensions
  const maxArcVisual = Math.max(presetMeta.rMax * grid.dTheta, 0.25);
  const schematicW = clamp(
    (activePatch.arcLengthMid / maxArcVisual) * 142,
    16,
    148,
  );
  const schematicH = clamp((grid.dr / 1.0) * 44, 24, 62);

  const intuitionText = useMemo(() => {
    if (safeRIdx === 0 && presetMeta.rMin === 0) {
      return `At Ring #1 with r₀ = 0, the inner arc collapses to 0 and the patch pinches into a triangle. Drag outward to watch the arc r·Δθ expand linearly!`;
    }
    if (safeRIdx === 0) {
      return `You're inspecting the innermost ring (r* = ${formatNum(activePatch.rMid, 2)}). Drag radially outward to compare a farther patch with identical Δr and Δθ.`;
    }
    return `Same Δr = ${formatNum(grid.dr, 2)} and Δθ = ${formatNum(grid.dTheta, 2)}, yet the outer patch at r* = ${formatNum(activePatch.rMid, 2)} has ${formatNum(ratio, 2)}× the area of the inner ring patch (r_in* = ${formatNum(innerRefPatch.rMid, 2)})!`;
  }, [safeRIdx, presetMeta.rMin, activePatch, innerRefPatch, grid.dr, grid.dTheta, ratio]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Polar region presets">
            {POLAR_SECTOR_PRESETS.map((item) => {
              const active = preset === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`btn btn-sm preset-chip ${active ? 'is-selected is-active' : ''}`}
                  onClick={() => {
                    setPreset(item.id);
                    setActivePromptId('');
                  }}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="preset-pills" role="group" aria-label="Polar integrand">
            {POLAR_INTEGRANDS.map((item) => {
              const active = integrand === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`btn btn-sm preset-chip ${active ? 'is-selected is-active' : ''}`}
                  onClick={() => {
                    setIntegrand(item.id);
                    setActivePromptId('');
                  }}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            role="img"
            aria-label="Polar grid subdividing a sector into r dr dtheta patches with radial area comparison"
            style={{ cursor: isDragging ? 'grabbing' : 'pointer' }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {/* Reference concentric circles r = 1, 2, 3 */}
            {[1, 2, 3].map((rad) => (
              <circle
                key={`ref-r-${rad}`}
                cx={cx}
                cy={cy}
                r={rad * scale}
                fill="none"
                stroke="var(--math-grid-major)"
                strokeWidth={1}
                strokeDasharray="4 4"
                opacity={0.75}
              />
            ))}

            {/* Polar grid patches */}
            <g>
              {grid.patches.map((patch) => {
                const isActive =
                  patch.rIdx === safeRIdx && patch.thetaIdx === safeThetaIdx;
                const isInnerRef =
                  patch.rIdx === 0 && patch.thetaIdx === safeThetaIdx;
                if (isActive || isInnerRef) return null;

                const densityRatio =
                  integrand === 'one'
                    ? 0.22
                    : 0.14 + 0.44 * clamp(patch.fVal / maxFVal, 0, 1);

                return (
                  <path
                    key={`cell-${patch.rIdx}-${patch.thetaIdx}`}
                    d={buildPolarPatchPath(patch, cx, cy, scale)}
                    fill="var(--math-area)"
                    fillOpacity={densityRatio}
                    stroke="var(--math-curve)"
                    strokeWidth={0.9}
                    strokeOpacity={0.55}
                  />
                );
              })}

              {/* Inner reference ring cell */}
              <path
                d={buildPolarPatchPath(innerRefPatch, cx, cy, scale)}
                fill="var(--math-secant)"
                fillOpacity={0.42}
                stroke="var(--math-secant)"
                strokeWidth={2.2}
              />

              {/* Active movable outer/selected cell */}
              <path
                d={buildPolarPatchPath(activePatch, cx, cy, scale)}
                fill="var(--math-tangent)"
                fillOpacity={safeRIdx === 0 ? 0.38 : 0.48}
                stroke="var(--math-tangent)"
                strokeWidth={2.5}
              />

              {/* Highlighted midpoint arc curve inside active cell */}
              <path
                d={(() => {
                  const rMidPx = activePatch.rMid * scale;
                  const xA = cx + rMidPx * Math.cos(activePatch.t0);
                  const yA = cy - rMidPx * Math.sin(activePatch.t0);
                  const xB = cx + rMidPx * Math.cos(activePatch.t1);
                  const yB = cy - rMidPx * Math.sin(activePatch.t1);
                  const large = activePatch.dTheta > Math.PI ? 1 : 0;
                  return `M ${xA.toFixed(2)} ${yA.toFixed(2)} A ${rMidPx.toFixed(2)} ${rMidPx.toFixed(2)} 0 ${large} 0 ${xB.toFixed(2)} ${yB.toFixed(2)}`;
                })()}
                fill="none"
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
                strokeDasharray="3 3"
              />

              {/* Radial handle on active patch */}
              <circle
                cx={activeHandleX}
                cy={activeHandleY}
                r={7}
                fill="var(--math-tangent)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.2}
              />
            </g>

            {/* Top-left instruction pill */}
            <g pointerEvents="none">
              <rect
                x={14}
                y={14}
                width={296}
                height={26}
                rx={13}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={162}
                y={31}
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fontFamily="var(--font-mono)"
                fill="var(--text-primary)"
              >
                Click or drag patch radially / angularly
              </text>
            </g>

            {/* Dedicated right-side comparison panel (x = 574..788) */}
            <g pointerEvents="none">
              {/* Top Card: Naive vs True Polar Area Bars */}
              <rect
                x={574}
                y={16}
                width={212}
                height={246}
                rx={10}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1.2}
              />
              <text
                x={680}
                y={38}
                textAnchor="middle"
                fontSize="12"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--text-primary)"
              >
                Patch Area Comparison
              </text>
              <text
                x={680}
                y={55}
                textAnchor="middle"
                fontSize="10.5"
                fontFamily="var(--font-mono)"
                fill="var(--text-muted)"
              >
                Same Δr={formatNum(grid.dr, 2)}, Δθ={formatNum(grid.dTheta, 2)}
              </text>

              {/* Bar 1: Naive dr * dtheta */}
              <text
                x={590}
                y={82}
                fontSize="10.5"
                fontWeight="600"
                fontFamily="var(--font-mono)"
                fill="var(--text-secondary)"
              >
                Naive Δr·Δθ = {formatNum(activePatch.naiveArea, 3)}
              </text>
              <rect
                x={590}
                y={89}
                width={Math.max(6, (activePatch.naiveArea / maxBarArea) * barMaxWidth)}
                height={14}
                rx={4}
                fill="var(--math-axis)"
                fillOpacity={0.35}
                stroke="var(--math-axis)"
                strokeDasharray="3 2"
                strokeWidth={1}
              />

              {/* Bar 2: Inner Ring dA */}
              <text
                x={590}
                y={128}
                fontSize="10.5"
                fontWeight="600"
                fontFamily="var(--font-mono)"
                fill="var(--math-secant)"
              >
                Inner dA_in = {formatNum(innerRefPatch.polarArea, 3)}
              </text>
              <rect
                x={590}
                y={135}
                width={Math.max(
                  6,
                  (innerRefPatch.polarArea / maxBarArea) * barMaxWidth,
                )}
                height={14}
                rx={4}
                fill="var(--math-secant)"
                fillOpacity={0.78}
              />

              {/* Bar 3: Active Outer dA */}
              <text
                x={590}
                y={174}
                fontSize="10.5"
                fontWeight="600"
                fontFamily="var(--font-mono)"
                fill="var(--math-tangent)"
              >
                Active dA_out = {formatNum(activePatch.polarArea, 3)}
              </text>
              <rect
                x={590}
                y={181}
                width={Math.max(
                  6,
                  (activePatch.polarArea / maxBarArea) * barMaxWidth,
                )}
                height={14}
                rx={4}
                fill="var(--math-tangent)"
                fillOpacity={0.85}
              />

              {/* Ratio summary */}
              <line
                x1={590}
                y1={212}
                x2={770}
                y2={212}
                stroke="var(--border-color)"
                strokeWidth={1}
              />
              <text
                x={680}
                y={232}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--text-primary)"
              >
                dA_out / dA_in = {formatNum(ratio, 2)}x
              </text>
              <text
                x={680}
                y={249}
                textAnchor="middle"
                fontSize="10.5"
                fontFamily="var(--font-mono)"
                fill="var(--text-secondary)"
              >
                (= r_out / r_in = {formatNum(activePatch.rMid, 2)}/{formatNum(innerRefPatch.rMid, 2)})
              </text>

              {/* Bottom Card: Unwrapped Polar Patch Geometry */}
              <rect
                x={574}
                y={276}
                width={212}
                height={256}
                rx={10}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1.2}
              />
              <text
                x={680}
                y={298}
                textAnchor="middle"
                fontSize="12"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--text-primary)"
              >
                Why dA = (r* Δθ) · Δr
              </text>

              {/* Scaled unwrapped rectangle */}
              <rect
                x={680 - schematicW / 2}
                y={355 - schematicH / 2}
                width={schematicW}
                height={schematicH}
                rx={3}
                fill="var(--math-tangent)"
                fillOpacity={0.34}
                stroke="var(--math-tangent)"
                strokeWidth={2}
              />
              <text
                x={680}
                y={355 - schematicH / 2 - 8}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-tangent)"
              >
                arc = r*·Δθ = {formatNum(activePatch.arcLengthMid, 2)}
              </text>
              <text
                x={680}
                y={355 + schematicH / 2 + 16}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="600"
                fontFamily="var(--font-mono)"
                fill="var(--text-secondary)"
              >
                height Δr = {formatNum(grid.dr, 2)}
              </text>

              <line
                x1={590}
                y1={444}
                x2={770}
                y2={444}
                stroke="var(--border-color)"
                strokeWidth={1}
              />
              <text
                x={680}
                y={466}
                textAnchor="middle"
                fontSize="11"
                fontFamily="var(--font-mono)"
                fill="var(--text-primary)"
              >
                Ring #{safeRIdx + 1}: r* = {formatNum(activePatch.rMid, 2)}
              </text>
              <text
                x={680}
                y={486}
                textAnchor="middle"
                fontSize="11"
                fontFamily="var(--font-mono)"
                fill="var(--math-tangent)"
              >
                dA = {formatNum(activePatch.polarArea, 4)}
              </text>
              <text
                x={680}
                y={508}
                textAnchor="middle"
                fontSize="10.5"
                fontFamily="var(--font-mono)"
                fill="var(--text-secondary)"
              >
                f(r*, θ*) = {formatNum(activePatch.fVal, 2)}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{ background: 'var(--math-area)', height: 10 }}
            />
            <span>
              Polar Domain (<MathTex tex={presetMeta.boundsTex} />)
            </span>
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{ background: 'var(--math-secant)', height: 10 }}
            />
            <span>Inner Reference Cell</span>
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{ background: 'var(--math-tangent)', height: 10 }}
            />
            <span>Movable Comparison Cell</span>
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Radial Rings (nr)</span>
              <span className="mono-val">
                nr = {nr} (Δr = {formatNum(grid.dr, 2)})
              </span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={3}
              max={8}
              step={1}
              value={nr}
              onChange={(e) => {
                const nextNr = Number(e.target.value);
                setNr(nextNr);
                setRIdx((prev) => clamp(prev, 0, nextNr - 1));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Angular Sectors (nθ)</span>
              <span className="mono-val">
                nθ = {nTheta} (Δθ = {formatNum(grid.dTheta, 2)})
              </span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={4}
              max={14}
              step={1}
              value={nTheta}
              onChange={(e) => {
                const nextNt = Number(e.target.value);
                setNTheta(nextNt);
                setThetaIdx((prev) => clamp(prev, 0, nextNt - 1));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Highlighted Ring (rIdx)</span>
              <span className="mono-val">
                Ring #{safeRIdx + 1} (r* = {formatNum(activePatch.rMid, 2)})
              </span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={nr - 1}
              step={1}
              value={safeRIdx}
              onChange={(e) => {
                setRIdx(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore -&gt; Notice -&gt; Connect</span>
          <h2 className="panel-heading">Why Polar dA Has an Extra r</h2>
        </div>

        <div className="math-readout-box">
          <div style={{ overflowX: 'auto' }}>
            <MathTex
              display
              tex={String.raw`\Delta A_{ij} \approx \underbrace{(r_i^*\,\Delta\theta)}_{\text{arc}} \cdot \underbrace{\Delta r}_{\text{depth}} = r_i^*\,\Delta r\,\Delta\theta`}
            />
          </div>
          <div className="readout-row">
            <span>
              Polar Sum <MathTex tex={String.raw`\sum f\,r^*\,\Delta r\,\Delta\theta`} />
            </span>
            <span className="mono-val">{formatNum(grid.riemannSum, 4)}</span>
          </div>
          <div className="readout-row">
            <span>
              Exact <MathTex tex={String.raw`\iint f\,r\,dr\,d\theta`} />
            </span>
            <span className="mono-val">{formatNum(grid.exactIntegral, 4)}</span>
          </div>
          <div className="readout-row">
            <span>
              Naive <MathTex tex={String.raw`\sum f\,\Delta r\,\Delta\theta`} /> (missing r!)
            </span>
            <span className="mono-val">{formatNum(grid.naiveSum, 4)}</span>
          </div>
        </div>

        <div className="insight-callout">{intuitionText}</div>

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
      </aside>
    </div>
  );
}

export default DoubleIntegralPolarViz;
