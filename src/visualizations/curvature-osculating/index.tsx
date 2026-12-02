import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import { arrowHead2D } from '../shared/projection3d';
import {
  CURVATURE_PRESETS,
  CURVATURE_VIEWPORT,
  evaluateCurvature,
  findNearestCurvatureT,
  getCurvaturePreset,
  sampleCurvatureCurve,
  type CurvaturePresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: CurvaturePresetId;
  t: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'parabola-vertex',
    title: '1. Parabola vertex has tightest kissing circle',
    description:
      'At the vertex (0, −1.5), curvature peaks at κ = 1 and the osculating circle shrinks to radius R = 1. Drag outward along the wings to watch R grow rapidly as the parabola flattens.',
    preset: 'parabola',
    t: 0,
  },
  {
    id: 'sine-inflection',
    title: '2. Inflection points flatten curvature to 0',
    description:
      'At x = 0 on y = 1.6 sin(x), concavity switches sign: κ drops to 0 and the osculating circle blows up into a straight tangent line (R → ∞).',
    preset: 'sine',
    t: 0,
  },
  {
    id: 'circle-uniform',
    title: '3. A circle’s curvature is uniform 1/R',
    description:
      'Drag anywhere around the Circle of radius 2.2: the osculating circle locks onto the curve itself with constant center C = (0, 0) and κ = 1/2.2 ≈ 0.455 everywhere.',
    preset: 'circle',
    t: 0.85,
  },
];

export function CurvatureOsculatingViz() {
  const [preset, setPreset] = useState<CurvaturePresetId>('parabola');
  const [t, setT] = useState<number>(0.9);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const presetMeta = getCurvaturePreset(preset);
  const ev = useMemo(() => evaluateCurvature(preset, t), [preset, t]);

  const transform = useMemo(
    () => createPlotTransform(CURVATURE_VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  // Isotropic scale in pixels per world unit
  const pxPerUnit = useMemo(
    () => SVG_WIDTH / (CURVATURE_VIEWPORT.xMax - CURVATURE_VIEWPORT.xMin),
    [],
  );

  const fullCurvePath = useMemo(() => {
    const pts = sampleCurvatureCurve(preset, presetMeta.tMin, presetMeta.tMax, 240);
    return buildPolylinePath(pts, transform);
  }, [preset, presetMeta.tMin, presetMeta.tMax, transform]);

  const arcLengthPath = useMemo(() => {
    const span = Math.max(1e-6, presetMeta.tMax - presetMeta.tMin);
    const frac = (ev.t - presetMeta.tMin) / span;
    if (frac <= 0.004) return '';
    const steps = Math.max(8, Math.round(frac * 220));
    const pts = sampleCurvatureCurve(preset, presetMeta.tMin, ev.t, steps);
    return buildPolylinePath(pts, transform);
  }, [preset, presetMeta.tMin, presetMeta.tMax, ev.t, transform]);

  const clientToWorld = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { wx: ev.x, wy: ev.y };
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    const sy = ((clientY - rect.top) / rect.height) * SVG_HEIGHT;
    return {
      wx: transform.toWorldX(sx),
      wy: transform.toWorldY(sy),
    };
  };

  const handlePointerDown = (event: React.PointerEvent<SVGGElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);
    setActivePromptId('');
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!isDragging) return;
    const { wx, wy } = clientToWorld(event.clientX, event.clientY);
    setT(findNearestCurvatureT(preset, wx, wy, ev.t));
  };

  const handleSvgPointerUp = () => setIsDragging(false);

  const pSx = transform.toScreenX(ev.x);
  const pSy = transform.toScreenY(ev.y);

  // Unit tangent T and inward unit normal N (drawn at 1.05 world unit length)
  const vecLen = 1.05;
  const tEnd = {
    x: transform.toScreenX(ev.x + ev.tx * vecLen),
    y: transform.toScreenY(ev.y + ev.ty * vecLen),
  };
  const nEnd = {
    x: transform.toScreenX(ev.x + ev.nx * vecLen),
    y: transform.toScreenY(ev.y + ev.ny * vecLen),
  };
  const tArrow = useMemo(() => arrowHead2D({ x: pSx, y: pSy }, tEnd, 9), [pSx, pSy, tEnd.x, tEnd.y]);
  const nArrow = useMemo(() => arrowHead2D({ x: pSx, y: pSy }, nEnd, 9), [pSx, pSy, nEnd.x, nEnd.y]);

  // Right-angle marker between T and N
  const rightAngleCorner = useMemo(() => {
    const size = 0.22;
    const p1x = transform.toScreenX(ev.x + ev.tx * size);
    const p1y = transform.toScreenY(ev.y + ev.ty * size);
    const p2x = transform.toScreenX(ev.x + (ev.tx + ev.nx) * size);
    const p2y = transform.toScreenY(ev.y + (ev.ty + ev.ny) * size);
    const p3x = transform.toScreenX(ev.x + ev.nx * size);
    const p3y = transform.toScreenY(ev.y + ev.ny * size);
    return `M ${p1x.toFixed(1)} ${p1y.toFixed(1)} L ${p2x.toFixed(1)} ${p2y.toFixed(1)} L ${p3x.toFixed(1)} ${p3y.toFixed(1)}`;
  }, [ev.x, ev.y, ev.tx, ev.ty, ev.nx, ev.ny, transform]);

  const cSx = ev.center ? transform.toScreenX(ev.center.x) : 0;
  const cSy = ev.center ? transform.toScreenY(ev.center.y) : 0;
  const rPx = ev.center ? ev.radius * pxPerUnit : 0;

  // Inflection tangent line endpoints
  const inflectionTangent = useMemo(() => {
    if (!ev.isInflection) return null;
    const span = 6;
    return {
      x1: transform.toScreenX(ev.x - ev.tx * span),
      y1: transform.toScreenY(ev.y - ev.ty * span),
      x2: transform.toScreenX(ev.x + ev.tx * span),
      y2: transform.toScreenY(ev.y + ev.ty * span),
    };
  }, [ev.isInflection, ev.x, ev.y, ev.tx, ev.ty, transform]);

  const selectPreset = (id: CurvaturePresetId) => {
    const meta = getCurvaturePreset(id);
    setPreset(id);
    setT(meta.defaultT);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setT(prompt.t);
    setActivePromptId(prompt.id);
  };

  const insightText = useMemo(() => {
    if (ev.isInflection) {
      return `Inflection stretch! Here κ = ${formatNum(ev.kappa, 3)} < 0.04, so the curve looks locally straight and the osculating circle radius R = 1/κ → ∞.`;
    }
    if (preset === 'circle') {
      return `On a circle of radius 2.2, curvature stays locked at κ = 1/2.2 ≈ 0.455 everywhere, so the kissing circle matches the curve at every point.`;
    }
    if (ev.radius > 10) {
      return `Gentle bend: κ = ${formatNum(ev.kappa, 3)} is small, inflating the osculating circle to a huge radius R = ${formatNum(ev.radius, 2)}.`;
    }
    return `Tighter bend! Curvature κ = ${formatNum(ev.kappa, 3)} pulls the center C = r + R·N close with osculating radius R = ${formatNum(ev.radius, 2)}.`;
  }, [ev.isInflection, ev.kappa, ev.radius, preset]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Plane curve presets">
            {CURVATURE_PRESETS.map((item) => (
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
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            role="img"
            aria-label={`Curvature and osculating circle for ${presetMeta.label} at t = ${formatNum(ev.t, 2)}`}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
          >
            <defs>
              <clipPath id="curv-clip">
                <rect x={0} y={0} width={SVG_WIDTH} height={SVG_HEIGHT} />
              </clipPath>
            </defs>

            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            <g clipPath="url(#curv-clip)">
              {/* Osculating Circle or Inflection Straight Tangent */}
              {!ev.isInflection && ev.center ? (
                <g>
                  <circle
                    cx={cSx}
                    cy={cSy}
                    r={rPx}
                    fill="var(--math-delta-fill)"
                    stroke="var(--math-delta-stroke)"
                    strokeWidth={2.1}
                    strokeDasharray="7 5"
                  />
                  {/* Radius of curvature line C -> P */}
                  <line
                    x1={pSx}
                    y1={pSy}
                    x2={cSx}
                    y2={cSy}
                    stroke="var(--math-delta-stroke)"
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                  />
                  {/* Center of curvature C */}
                  <circle
                    cx={cSx}
                    cy={cSy}
                    r={5}
                    fill="var(--math-handle-q)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={1.8}
                  />
                  <g
                    transform={`translate(${clamp(cSx + 10, 12, SVG_WIDTH - 48)}, ${clamp(cSy - 24, 12, SVG_HEIGHT - 28)})`}
                  >
                    <rect
                      width={34}
                      height={20}
                      rx={4}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-handle-q)"
                      strokeWidth={1}
                    />
                    <text
                      x={17}
                      y={14}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                      fill="var(--text-primary)"
                    >
                      C
                    </text>
                  </g>
                </g>
              ) : (
                inflectionTangent && (
                  <line
                    x1={inflectionTangent.x1}
                    y1={inflectionTangent.y1}
                    x2={inflectionTangent.x2}
                    y2={inflectionTangent.y2}
                    stroke="var(--math-delta-stroke)"
                    strokeWidth={2.2}
                    strokeDasharray="8 5"
                  />
                )
              )}

              {/* Base curve */}
              <path
                d={fullCurvePath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth="var(--math-curve-width)"
                strokeLinecap="round"
                style={{ filter: 'var(--math-glow)' }}
              />

              {/* Accumulated arc length highlight */}
              {arcLengthPath && (
                <path
                  d={arcLengthPath}
                  fill="none"
                  stroke="var(--math-area)"
                  strokeWidth={4.2}
                  strokeLinecap="round"
                  opacity={0.75}
                />
              )}

              {/* Right-angle marker between T and N */}
              <path
                d={rightAngleCorner}
                fill="none"
                stroke="var(--math-axis)"
                strokeWidth={1.3}
                opacity={0.7}
              />

              {/* Unit Tangent T */}
              <line
                x1={pSx}
                y1={pSy}
                x2={tEnd.x}
                y2={tEnd.y}
                stroke="var(--math-secant)"
                strokeWidth={2.6}
                strokeLinecap="round"
              />
              {tArrow && <polygon points={tArrow} fill="var(--math-secant)" />}
              <g
                transform={`translate(${clamp(tEnd.x + 8, 12, SVG_WIDTH - 36)}, ${clamp(tEnd.y - 10, 12, SVG_HEIGHT - 28)})`}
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

              {/* Inward Unit Normal N */}
              {!ev.isInflection && (
                <g>
                  <line
                    x1={pSx}
                    y1={pSy}
                    x2={nEnd.x}
                    y2={nEnd.y}
                    stroke="var(--math-tangent)"
                    strokeWidth={2.6}
                    strokeLinecap="round"
                  />
                  {nArrow && <polygon points={nArrow} fill="var(--math-tangent)" />}
                  <g
                    transform={`translate(${clamp(nEnd.x + 8, 12, SVG_WIDTH - 36)}, ${clamp(nEnd.y - 10, 12, SVG_HEIGHT - 28)})`}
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
                      N
                    </text>
                  </g>
                </g>
              )}
            </g>

            {/* Top-right HUD readout */}
            <g transform={`translate(${SVG_WIDTH - 278}, 14)`}>
              <rect
                width={264}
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
                κ = {formatNum(ev.kappa, 3)} | R ={' '}
                {ev.isInflection || !Number.isFinite(ev.radius) ? '∞' : formatNum(ev.radius, 2)}
              </text>
              <text
                x={12}
                y={41}
                fontSize="10.8"
                fontFamily="var(--font-mono)"
                fill={ev.isInflection ? 'var(--math-secant)' : 'var(--text-secondary)'}
              >
                {ev.isInflection
                  ? 'Near inflection: R → ∞ (flat)'
                  : !ev.center
                    ? `Osculating circle clipped (R > 20)`
                    : `Arc length s = ${formatNum(ev.arcLength, 2)}`}
              </text>
            </g>

            {/* Draggable Handle P */}
            <g onPointerDown={handlePointerDown} style={{ cursor: isDragging ? 'grabbing' : 'grab' }}>
              <circle cx={pSx} cy={pSy} r={24} fill="transparent" />
              <circle
                cx={pSx}
                cy={pSy}
                r={9}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.6}
                style={{ filter: 'var(--math-glow)' }}
              />
              <g
                transform={`translate(${clamp(pSx - 54, 12, SVG_WIDTH - 118)}, ${clamp(pSy - 34, 12, SVG_HEIGHT - 30)})`}
              >
                <rect
                  width={106}
                  height={22}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-handle-p)"
                  strokeWidth={1.1}
                />
                <text
                  x={53}
                  y={15}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--text-primary)"
                >
                  Drag P({formatNum(ev.t, 2)})
                </text>
              </g>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            Arc length <MathTex tex={String.raw`s`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            Unit tangent <MathTex tex={String.raw`\vec{T}`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Unit normal <MathTex tex={String.raw`\vec{N}`} />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                background:
                  'repeating-linear-gradient(90deg, var(--math-delta-stroke) 0 5px, transparent 5px 8px)',
              }}
            />
            Osculating circle (<MathTex tex={String.raw`R = 1/\kappa`} />)
          </span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: '1fr' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Parameter {preset === 'parabola' || preset === 'sine' ? 'x' : 't'} (or drag P along curve)</span>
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
          <h2 className="panel-heading">Curvature Measures How Tightly a Curve Turns</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row" style={{ flexWrap: 'wrap' }}>
            <span>Curve</span>
            <MathTex tex={presetMeta.formulaTex} />
          </div>
          <div className="readout-row">
            <span>Point P</span>
            <MathTex tex={String.raw`(${formatNum(ev.x, 2)},\; ${formatNum(ev.y, 2)})`} />
          </div>
          <div className="readout-row">
            <span>Arc length s</span>
            <MathTex tex={String.raw`s = \int \|\vec{r}\,'\|\,dt = ${formatNum(ev.arcLength, 3)}`} />
          </div>
          <div className="readout-row">
            <span>Curvature</span>
            <MathTex tex={String.raw`\kappa = \left\|\frac{d\vec{T}}{ds}\right\| = ${formatNum(ev.kappa, 3)}`} />
          </div>
          <div className="readout-row">
            <span>Osculating radius</span>
            <MathTex
              tex={
                ev.isInflection || !Number.isFinite(ev.radius)
                  ? String.raw`R = \frac{1}{\kappa} \to \infty`
                  : String.raw`R = \frac{1}{\kappa} = ${formatNum(ev.radius, 3)}`
              }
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

export default CurvatureOsculatingViz;
