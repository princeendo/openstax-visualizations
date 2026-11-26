import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  FRUSTUM_PRESETS,
  computeSurfaceAreaSummary,
  getFrustumPreset,
  sampleFrustumProfile,
  type FrustumPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;
const ELLIPSE_DEPTH_RATIO = 0.25;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: FrustumPresetId;
  a: number;
  b: number;
  n: number;
  k: number;
  showFlat: boolean;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'exact-cone',
    title: '1. Exact match on a straight cone even at n = 2!',
    description:
      'A straight line revolved about the x-axis IS a frustum. Even with just n = 2 bands, tapered frustums match the exact surface area 100%—while flat cylinders miss by ~14%!',
    preset: 'cone',
    a: 0,
    b: 3.0,
    n: 2,
    k: 2,
    showFlat: true,
  },
  {
    id: 'staircase-paradox',
    title: '2. Flat cylinders underestimate slope (staircase paradox)',
    description:
      'Even at n = 16 thin slices on the paraboloid, flat cylinder rings only multiply 2πr by Δx instead of slant width ds = √(dx² + dr²), so their sum never converges to true surface area.',
    preset: 'parabola',
    a: 0,
    b: 2.4,
    n: 16,
    k: 12,
    showFlat: true,
  },
  {
    id: 'spherical-bands',
    title: '3. Spherical cap bands',
    description:
      'Every frustum band hugs the sphere of radius 2. By Archimedes’ hat-box theorem, total surface area is simply 4π(b − a), no matter where you slice!',
    preset: 'sphere',
    a: -1.8,
    b: 1.8,
    n: 8,
    k: 2,
    showFlat: true,
  },
];

export function SurfaceAreaFrustumsViz() {
  const [preset, setPreset] = useState<FrustumPresetId>('cone');
  const [a, setA] = useState<number>(0);
  const [b, setB] = useState<number>(3.0);
  const [n, setN] = useState<number>(6);
  const [selectedK, setSelectedK] = useState<number>(4);
  const [showFlatCylinders, setShowFlatCylinders] = useState<boolean>(true);
  const [dragging, setDragging] = useState<'a' | 'b' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const presetMeta = getFrustumPreset(preset);

  const transform = useMemo(
    () => createPlotTransform(presetMeta.viewport, SVG_WIDTH, SVG_HEIGHT),
    [presetMeta.viewport],
  );

  const topProfile = useMemo(
    () =>
      sampleFrustumProfile(
        preset,
        presetMeta.viewport.xMin,
        presetMeta.viewport.xMax,
        220,
      ),
    [preset, presetMeta.viewport.xMin, presetMeta.viewport.xMax],
  );
  const bottomProfile = useMemo(
    () => topProfile.map((pt) => ({ x: pt.x, y: -pt.y })),
    [topProfile],
  );

  const topCurvePath = useMemo(
    () => buildPolylinePath(topProfile, transform),
    [topProfile, transform],
  );
  const bottomCurvePath = useMemo(
    () => buildPolylinePath(bottomProfile, transform),
    [bottomProfile, transform],
  );

  const summary = useMemo(
    () => computeSurfaceAreaSummary(preset, a, b, n),
    [preset, a, b, n],
  );

  const clampedK = clamp(selectedK, 1, summary.bands.length);
  const activeBand = summary.bands[clampedK - 1] ?? summary.bands[0];

  const toWorldX = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return 0;
    const rect = svg.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH);
    return transform.toWorldX(sx);
  };

  const handlePointerDown =
    (which: 'a' | 'b') => (event: React.PointerEvent<SVGGElement>) => {
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(which);
    };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const wx = toWorldX(event.clientX);
    setActivePromptId('');
    if (dragging === 'a') {
      setA(clamp(wx, presetMeta.domainMin, b - 0.35));
    } else {
      setB(clamp(wx, a + 0.35, presetMeta.domainMax));
    }
  };

  const handleSvgPointerUp = () => {
    setDragging(null);
  };

  const selectPreset = (nextId: FrustumPresetId) => {
    const meta = getFrustumPreset(nextId);
    setPreset(nextId);
    setA(meta.defaultA);
    setB(meta.defaultB);
    setSelectedK(clamp(selectedK, 1, n));
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setA(prompt.a);
    setB(prompt.b);
    setN(prompt.n);
    setSelectedK(prompt.k);
    setShowFlatCylinders(prompt.showFlat);
    setActivePromptId(prompt.id);
  };

  const yCenter = transform.toScreenY(0);
  const aSx = transform.toScreenX(a);
  const bSx = transform.toScreenX(b);
  const handlesClose = Math.abs(bSx - aSx) < 92;

  // Highlighted band slant triangle geometry (along the top edge of band k)
  const bandX0 = transform.toScreenX(activeBand.x0);
  const bandX1 = transform.toScreenX(activeBand.x1);
  const bandY0 = transform.toScreenY(activeBand.r0);
  const bandY1 = transform.toScreenY(activeBand.r1);
  const slantCornerX = bandX1;
  const slantCornerY = bandY0;

  const bandMidX = (bandX0 + bandX1) / 2;
  const bandTopMinY = Math.min(bandY0, bandY1);
  const calloutW = 244;
  const calloutH = 64;
  const calloutX = clamp(bandMidX - calloutW / 2, 16, SVG_WIDTH - calloutW - 16);
  const calloutY = clamp(bandTopMinY - calloutH - 22, 14, yCenter - calloutH - 12);

  const slantFactor = activeBand.dx > 1e-9 ? activeBand.ds / activeBand.dx : 1;

  const intuitionMessage = useMemo(() => {
    if (preset === 'cone') {
      return `On a straight cone, frustum sum (${formatNum(summary.frustumTotal, 3)}) equals exact area (${formatNum(summary.exactArea, 3)}) at every n—while flat cylinders underestimate by ${formatNum(summary.cylinderError, 2)}!`;
    }
    if (showFlatCylinders && summary.cylinderError > summary.frustumError * 3) {
      return `Notice the dashed coral staircase: flat cylinders miss the slant factor ds/dx ≈ ${formatNum(slantFactor, 3)} on band #${activeBand.index}, leaving a permanent gap even at high n.`;
    }
    return `Click any band on the 3D surface to inspect its slant edge ds = √(dx² + dr²) = ${formatNum(activeBand.ds, 3)} and tapered area 2π r_avg ds.`;
  }, [preset, summary, showFlatCylinders, slantFactor, activeBand]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose a revolved curve">
            {FRUSTUM_PRESETS.map((item) => (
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
              className={`btn btn-sm ${showFlatCylinders ? 'is-selected' : ''}`}
              onClick={() => {
                setShowFlatCylinders((v) => !v);
                setActivePromptId('');
              }}
            >
              {showFlatCylinders ? 'Flat Cylinder Overlay: ON' : 'Flat Cylinder Overlay: OFF'}
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            aria-label="Interactive surface area of revolution frustum bands"
          >
            <PlotGrid transform={transform} xLabel="x" yLabel="r" />

            {/* Profile curve and reflected bottom outline */}
            <path
              d={topCurvePath}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth="var(--math-curve-width)"
              strokeLinecap="round"
              style={{ filter: 'var(--math-glow)' }}
            />
            <path
              d={bottomCurvePath}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth={1.6}
              strokeDasharray="5 4"
              opacity={0.55}
            />

            {/* 2.5D Frustum bands rendered back-to-front */}
            {summary.bands.map((band) => {
              const x0 = transform.toScreenX(band.x0);
              const x1 = transform.toScreenX(band.x1);
              const r0Px = Math.max(0.5, yCenter - transform.toScreenY(band.r0));
              const r1Px = Math.max(0.5, yCenter - transform.toScreenY(band.r1));
              const rx0 = Math.max(1, r0Px * ELLIPSE_DEPTH_RATIO);
              const rx1 = Math.max(1, r1Px * ELLIPSE_DEPTH_RATIO);
              const isSelected = band.index === clampedK;

              const bandPath = [
                `M ${x0.toFixed(2)} ${(yCenter - r0Px).toFixed(2)}`,
                `L ${x1.toFixed(2)} ${(yCenter - r1Px).toFixed(2)}`,
                `A ${rx1.toFixed(2)} ${r1Px.toFixed(2)} 0 0 1 ${x1.toFixed(2)} ${(yCenter + r1Px).toFixed(2)}`,
                `L ${x0.toFixed(2)} ${(yCenter + r0Px).toFixed(2)}`,
                `A ${rx0.toFixed(2)} ${r0Px.toFixed(2)} 0 0 1 ${x0.toFixed(2)} ${(yCenter - r0Px).toFixed(2)}`,
                'Z',
              ].join(' ');

              const rightFrontArc = `M ${x1.toFixed(2)} ${(yCenter - r1Px).toFixed(2)} A ${rx1.toFixed(2)} ${r1Px.toFixed(2)} 0 0 1 ${x1.toFixed(2)} ${(yCenter + r1Px).toFixed(2)}`;
              const rightBackArc = `M ${x1.toFixed(2)} ${(yCenter - r1Px).toFixed(2)} A ${rx1.toFixed(2)} ${r1Px.toFixed(2)} 0 0 0 ${x1.toFixed(2)} ${(yCenter + r1Px).toFixed(2)}`;
              const leftBackArc = `M ${x0.toFixed(2)} ${(yCenter - r0Px).toFixed(2)} A ${rx0.toFixed(2)} ${r0Px.toFixed(2)} 0 0 0 ${x0.toFixed(2)} ${(yCenter + r0Px).toFixed(2)}`;

              return (
                <g
                  key={band.index}
                  style={{ cursor: 'pointer' }}
                  onClick={() => {
                    setSelectedK(band.index);
                    setActivePromptId('');
                  }}
                >
                  <path
                    d={bandPath}
                    fill="var(--math-area)"
                    fillOpacity={isSelected ? 0.36 : 0.16}
                    stroke={isSelected ? 'var(--math-area)' : 'var(--math-curve)'}
                    strokeWidth={isSelected ? 2.2 : 1.1}
                    strokeOpacity={isSelected ? 1 : 0.65}
                  />
                  {band.index === 1 && (
                    <path
                      d={leftBackArc}
                      fill="none"
                      stroke="var(--math-area)"
                      strokeWidth={1.1}
                      strokeDasharray="3 3"
                      opacity={0.6}
                    />
                  )}
                  <path
                    d={rightBackArc}
                    fill="none"
                    stroke="var(--math-area)"
                    strokeWidth={1}
                    strokeDasharray="3 3"
                    opacity={isSelected ? 0.8 : 0.4}
                  />
                  <path
                    d={rightFrontArc}
                    fill="none"
                    stroke={isSelected ? 'var(--math-area)' : 'var(--math-curve)'}
                    strokeWidth={isSelected ? 2 : 1.1}
                    opacity={isSelected ? 0.95 : 0.6}
                  />
                </g>
              );
            })}

            {/* Optional Flat Cylinder Overlay (Staircase Paradox) */}
            {showFlatCylinders &&
              summary.bands.map((band) => {
                const x0 = transform.toScreenX(band.x0);
                const x1 = transform.toScreenX(band.x1);
                const rAvgPx = Math.max(0.5, yCenter - transform.toScreenY(band.rAvg));
                const rxAvg = Math.max(1, rAvgPx * ELLIPSE_DEPTH_RATIO);
                const isSelected = band.index === clampedK;

                return (
                  <g key={`cyl-${band.index}`} pointerEvents="none">
                    <line
                      x1={x0}
                      y1={yCenter - rAvgPx}
                      x2={x1}
                      y2={yCenter - rAvgPx}
                      stroke="var(--math-tangent)"
                      strokeWidth={isSelected ? 2.4 : 1.5}
                      strokeDasharray="5 3"
                    />
                    <line
                      x1={x0}
                      y1={yCenter + rAvgPx}
                      x2={x1}
                      y2={yCenter + rAvgPx}
                      stroke="var(--math-tangent)"
                      strokeWidth={isSelected ? 2.2 : 1.3}
                      strokeDasharray="5 3"
                      opacity={0.8}
                    />
                    <path
                      d={`M ${x1.toFixed(2)} ${(yCenter - rAvgPx).toFixed(2)} A ${rxAvg.toFixed(2)} ${rAvgPx.toFixed(2)} 0 0 1 ${x1.toFixed(2)} ${(yCenter + rAvgPx).toFixed(2)}`}
                      fill="none"
                      stroke="var(--math-tangent)"
                      strokeWidth={isSelected ? 1.6 : 0.9}
                      strokeDasharray="3 3"
                      opacity={0.7}
                    />
                  </g>
                );
              })}

            {/* Highlighted band k slant edge & triangle */}
            <g pointerEvents="none">
              <line
                x1={bandX0}
                y1={bandY0}
                x2={slantCornerX}
                y2={slantCornerY}
                stroke="var(--math-secant)"
                strokeWidth={2.2}
                strokeDasharray="4 3"
              />
              <line
                x1={slantCornerX}
                y1={slantCornerY}
                x2={bandX1}
                y2={bandY1}
                stroke="var(--math-tangent)"
                strokeWidth={2.2}
                strokeDasharray="4 3"
              />
              <line
                x1={bandX0}
                y1={bandY0}
                x2={bandX1}
                y2={bandY1}
                stroke="var(--math-area)"
                strokeWidth={3.6}
                strokeLinecap="round"
              />

              {/* Leader line from callout to band slant edge */}
              <line
                x1={bandMidX}
                y1={(bandY0 + bandY1) / 2}
                x2={calloutX + calloutW / 2}
                y2={calloutY + calloutH}
                stroke="var(--math-callout-border)"
                strokeWidth={1.2}
                strokeDasharray="3 3"
              />

              <rect
                x={calloutX}
                y={calloutY}
                width={calloutW}
                height={calloutH}
                rx={7}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1.2}
              />
              <text
                x={calloutX + 12}
                y={calloutY + 20}
                fontSize="11.5"
                fontWeight="700"
                fill="var(--math-area)"
                fontFamily="var(--font-mono)"
              >
                Band #{activeBand.index}: ds = {formatNum(activeBand.ds, 3)} (dx={formatNum(activeBand.dx, 2)})
              </text>
              <text
                x={calloutX + 12}
                y={calloutY + 38}
                fontSize="10.5"
                fill="var(--text-secondary)"
                fontFamily="var(--font-mono)"
              >
                r_avg={formatNum(activeBand.rAvg, 2)} | Frustum={formatNum(activeBand.frustumArea, 2)}
              </text>
              <text
                x={calloutX + 12}
                y={calloutY + 54}
                fontSize="10.5"
                fill="var(--math-tangent)"
                fontFamily="var(--font-mono)"
              >
                Flat cyl={formatNum(activeBand.cylinderArea, 2)} (ds/dx={formatNum(slantFactor, 3)})
              </text>
            </g>

            {/* Draggable bound handle a */}
            <g
              onPointerDown={handlePointerDown('a')}
              style={{ cursor: 'ew-resize' }}
            >
              <circle cx={aSx} cy={yCenter} r={14} fill="transparent" />
              <circle
                cx={aSx}
                cy={yCenter}
                r={7}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
              />
              <rect
                x={aSx - 34}
                y={yCenter + (handlesClose ? 14 : 12)}
                width={68}
                height={20}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={aSx}
                y={yCenter + (handlesClose ? 28 : 26)}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="var(--math-handle-p)"
                fontFamily="var(--font-mono)"
              >
                a={formatNum(a, 2)}
              </text>
            </g>

            {/* Draggable bound handle b */}
            <g
              onPointerDown={handlePointerDown('b')}
              style={{ cursor: 'ew-resize' }}
            >
              <circle cx={bSx} cy={yCenter} r={14} fill="transparent" />
              <circle
                cx={bSx}
                cy={yCenter}
                r={7}
                fill="var(--math-handle-q)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
              />
              <rect
                x={bSx - 34}
                y={yCenter + (handlesClose ? -34 : 12)}
                width={68}
                height={20}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={bSx}
                y={yCenter + (handlesClose ? -20 : 26)}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="var(--math-handle-q)"
                fontFamily="var(--font-mono)"
              >
                b={formatNum(b, 2)}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={presetMeta.formulaTex} />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{ height: 10, background: 'var(--math-area)', opacity: 0.45 }}
            />
            Tapered frustums (<MathTex tex={String.raw`2\pi r\,\Delta s`} />)
          </span>
          {showFlatCylinders && (
            <span className="legend-item">
              <span
                className="legend-swatch"
                style={{
                  background: 'transparent',
                  borderTop: '2px dashed var(--math-tangent)',
                }}
              />
              Flat cylinders (<MathTex tex={String.raw`2\pi r\,\Delta x`} />)
            </span>
          )}
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Frustum bands n</span>
              <span className="mono-val">n = {n}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={2}
              max={24}
              step={1}
              value={n}
              onChange={(e) => {
                const nextN = Number(e.target.value);
                setN(nextN);
                setSelectedK((prev) => clamp(prev, 1, nextN));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Inspect band k</span>
              <span className="mono-val">k = {clampedK} / {n}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={1}
              max={n}
              step={1}
              value={clampedK}
              onChange={(e) => {
                setSelectedK(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Upper bound b</span>
              <span className="mono-val">{formatNum(b, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={Number((a + 0.35).toFixed(2))}
              max={presetMeta.domainMax}
              step={0.05}
              value={b}
              onChange={(e) => {
                setB(clamp(Number(e.target.value), a + 0.35, presetMeta.domainMax));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Surface Area of Revolution</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Exact surface area</span>
            <MathTex
              tex={String.raw`\int_{${formatNum(a, 2)}}^{${formatNum(b, 2)}} 2\pi f\sqrt{1+(f')^2}\,dx = ${formatNum(summary.exactArea, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Frustum sum ({n} bands)</span>
            <MathTex
              tex={String.raw`\sum 2\pi r_{\text{avg}}\,\Delta s = ${formatNum(summary.frustumTotal, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Flat cylinder sum</span>
            <MathTex
              tex={String.raw`\sum 2\pi r_{\text{avg}}\,\Delta x = ${formatNum(summary.cylinderTotal, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Frustum vs flat error</span>
            <span className="mono-val">
              {formatNum(summary.frustumError, 3)} vs {formatNum(summary.cylinderError, 3)}
            </span>
          </div>
        </div>

        <div className="insight-callout">{intuitionMessage}</div>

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

export default SurfaceAreaFrustumsViz;
