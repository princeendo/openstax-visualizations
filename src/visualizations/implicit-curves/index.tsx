import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  IMPLICIT_PRESETS,
  IMPLICIT_PLOT_HEIGHT as SVG_HEIGHT,
  IMPLICIT_PLOT_WIDTH as SVG_WIDTH,
  IMPLICIT_VIEWPORT,
  computeTangentSegment,
  evaluateImplicitPoint,
  findNearestT,
  foliumSliderToT,
  foliumTToSlider,
  getImplicitPreset,
  getSpecialTangentPoints,
  sampleImplicitBranches,
  type ImplicitPresetId,
} from './math';


interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: ImplicitPresetId;
  t: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'circle-vertical',
    title: '1. Vertical tangents on the circle at y = 0',
    description:
      'At (2, 0) and (−2, 0), Fy = 2y vanishes while Fx ≠ 0. Notice how dy/dx = −Fx/Fy diverges to ∞ and the tangent turns vertical.',
    preset: 'circle',
    t: 0,
  },
  {
    id: 'tilted-ellipse',
    title: '2. Tilted ellipse x² − xy + y² = 3',
    description:
      'The cross term −xy tilts the ellipse 45°. Horizontal tangents (Fx = 0) and vertical tangents (Fy = 0) move off the coordinate axes!',
    preset: 'rotated-ellipse',
    t: Math.PI / 6,
  },
  {
    id: 'folium-loop',
    title: '3. Folium of Descartes loop & asymptote',
    description:
      'Explore x³ + y³ = 3xy around its first-quadrant loop (1.5, 1.5), then slide onto the wings approaching the dashed asymptote x + y = −1.',
    preset: 'folium',
    t: 1.0,
  },
];

export function ImplicitCurvesViz() {
  const [preset, setPreset] = useState<ImplicitPresetId>('circle');
  const [tParam, setTParam] = useState<number>(0.9);
  const [dragging, setDragging] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const presetMeta = getImplicitPreset(preset);

  const transform = useMemo(
    () => createPlotTransform(IMPLICIT_VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const branches = useMemo(() => sampleImplicitBranches(preset, 260), [preset]);
  const branchPaths = useMemo(
    () => branches.map((pts) => buildPolylinePath(pts, transform)),
    [branches, transform],
  );

  const specialPoints = useMemo(() => getSpecialTangentPoints(preset), [preset]);
  const currentPoint = useMemo(
    () => evaluateImplicitPoint(preset, tParam),
    [preset, tParam],
  );

  const tangentSeg = useMemo(
    () => computeTangentSegment(currentPoint, 3.2),
    [currentPoint],
  );

  const clientToWorld = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { wx: currentPoint.x, wy: currentPoint.y };
    const rect = svg.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH);
    const sy = clamp(((clientY - rect.top) / rect.height) * SVG_HEIGHT, 0, SVG_HEIGHT);
    return {
      wx: transform.toWorldX(sx),
      wy: transform.toWorldY(sy),
    };
  };

  const updateFromPointer = (clientX: number, clientY: number) => {
    const { wx, wy } = clientToWorld(clientX, clientY);
    const nearestT = findNearestT(preset, wx, wy, branches);
    setTParam(nearestT);
    setActivePromptId('');
  };

  const handleHandlePointerDown = (event: React.PointerEvent<SVGGElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  };

  const handleSvgPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
    updateFromPointer(event.clientX, event.clientY);
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    updateFromPointer(event.clientX, event.clientY);
  };

  const handleSvgPointerUp = () => {
    setDragging(false);
  };

  const selectPreset = (nextId: ImplicitPresetId) => {
    const meta = getImplicitPreset(nextId);
    setPreset(nextId);
    setTParam(meta.defaultT);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setTParam(prompt.t);
    setActivePromptId(prompt.id);
  };

  const sliderValue = preset === 'folium' ? foliumTToSlider(tParam) : ((tParam % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);

  const handleSliderChange = (value: number) => {
    setActivePromptId('');
    if (preset === 'folium') {
      setTParam(foliumSliderToT(value));
    } else {
      setTParam(value);
    }
  };

  // Near-special detection for visual badge
  const nearHorizontal =
    !currentPoint.isSingular && Math.abs(currentPoint.fx) < 0.14 && Math.abs(currentPoint.fy) > 0.1;
  const nearVertical =
    !currentPoint.isSingular && Math.abs(currentPoint.fy) < 0.14 && Math.abs(currentPoint.fx) > 0.1;

  const pSx = transform.toScreenX(currentPoint.x);
  const pSy = transform.toScreenY(currentPoint.y);

  // Asymptote line x + y = -1 for Folium
  const asymptoteCoords = useMemo(() => {
    if (preset !== 'folium') return null;
    const x1 = IMPLICIT_VIEWPORT.xMin;
    const y1 = -1 - x1;
    const x2 = IMPLICIT_VIEWPORT.xMax;
    const y2 = -1 - x2;
    return {
      x1: transform.toScreenX(x1),
      y1: transform.toScreenY(y1),
      x2: transform.toScreenX(x2),
      y2: transform.toScreenY(y2),
    };
  }, [preset, transform]);

  const intuitionMessage = useMemo(() => {
    if (currentPoint.isSingular) {
      return 'At (0, 0) on the Folium, both Fx = 0 and Fy = 0: the curve crosses itself with both a horizontal and a vertical branch.';
    }
    if (nearVertical) {
      return 'Vertical tangent! Because Fy ≈ 0 while Fx ≠ 0, −Fx/Fy blows up—no y = f(x) function can stay single-valued past this turn.';
    }
    if (nearHorizontal) {
      return 'Horizontal tangent! Here Fx ≈ 0 while Fy ≠ 0, so the curve momentarily runs flat with dy/dx = 0.';
    }
    if (preset === 'rotated-ellipse') {
      return 'Notice how x² − xy + y² = 3 needs both x and y in dy/dx = (2x − y)/(x − 2y)—every point’s slope depends on its full (x, y) position.';
    }
    if (preset === 'folium') {
      return 'Impossible to isolate y = f(x) globally, yet implicit differentiation gives dy/dx = (y − x²)/(y² − x) effortlessly at every smooth point.';
    }
    return 'Drag P anywhere around the curve. Implicit differentiation computes dy/dx = −Fx / Fy directly from the level curve F(x, y) = 0.';
  }, [currentPoint.isSingular, nearVertical, nearHorizontal, preset]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose an implicit curve">
            {IMPLICIT_PRESETS.map((item) => (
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

          <button
            type="button"
            className="btn btn-sm"
            onClick={() => selectPreset(preset)}
          >
            Reset
          </button>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            onPointerDown={handleSvgPointerDown}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            aria-label="Interactive implicit curve tangent explorer"
          >
            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {/* Folium asymptote x + y = -1 */}
            {asymptoteCoords && (
              <g>
                <line
                  x1={asymptoteCoords.x1}
                  y1={asymptoteCoords.y1}
                  x2={asymptoteCoords.x2}
                  y2={asymptoteCoords.y2}
                  stroke="var(--math-axis-label)"
                  strokeWidth={1.5}
                  strokeDasharray="6 6"
                  opacity={0.7}
                />
                <text
                  x={transform.toScreenX(-2.85)}
                  y={transform.toScreenY(2.1)}
                  fill="var(--math-axis-label)"
                  fontSize="11"
                  fontFamily="var(--font-mono)"
                >
                  asymptote: x + y = −1
                </text>
              </g>
            )}

            {/* Implicit curve branches */}
            {branchPaths.map((d, idx) => (
              <path
                key={`branch-${idx}`}
                d={d}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth="var(--math-curve-width)"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ filter: 'var(--math-glow)' }}
              />
            ))}

            {/* Special horizontal & vertical tangent markers */}
            {specialPoints.map((sp, idx) => {
              const sx = transform.toScreenX(sp.x);
              const sy = transform.toScreenY(sp.y);
              const isHoriz = sp.kind === 'horizontal';
              return (
                <g
                  key={`sp-${idx}`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setTParam(sp.t);
                    setActivePromptId('');
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <circle cx={sx} cy={sy} r={13} fill="transparent" />
                  {isHoriz ? (
                    <circle
                      cx={sx}
                      cy={sy}
                      r={5.5}
                      fill="var(--bg-surface)"
                      stroke="var(--math-area)"
                      strokeWidth={2.4}
                    />
                  ) : (
                    <rect
                      x={sx - 5}
                      y={sy - 5}
                      width={10}
                      height={10}
                      rx={2}
                      transform={`rotate(45 ${sx} ${sy})`}
                      fill="var(--bg-surface)"
                      stroke="var(--math-secant)"
                      strokeWidth={2.4}
                    />
                  )}
                </g>
              );
            })}

            {/* Tangent line */}
            {tangentSeg && (
              <line
                x1={transform.toScreenX(tangentSeg.x1)}
                y1={transform.toScreenY(tangentSeg.y1)}
                x2={transform.toScreenX(tangentSeg.x2)}
                y2={transform.toScreenY(tangentSeg.y2)}
                stroke={nearVertical ? 'var(--math-secant)' : 'var(--math-tangent)'}
                strokeWidth={2.6}
                strokeLinecap="round"
              />
            )}

            {/* Draggable curve handle P */}
            {Number.isFinite(pSx) && Number.isFinite(pSy) && (
              <g
                onPointerDown={handleHandlePointerDown}
                style={{ cursor: dragging ? 'grabbing' : 'grab' }}
                role="slider"
                aria-label="Drag point P along the implicit curve"
                aria-valuenow={Number(tParam.toFixed(2))}
              >
                <circle cx={pSx} cy={pSy} r={22} fill="transparent" />
                <circle
                  cx={pSx}
                  cy={pSy}
                  r={9}
                  fill="var(--math-handle-p)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2.8}
                />
                <rect
                  x={clamp(pSx + 12, 8, SVG_WIDTH - 118)}
                  y={clamp(pSy - 28, 8, SVG_HEIGHT - 30)}
                  width={106}
                  height={22}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-callout-border)"
                  strokeWidth={1}
                />
                <text
                  x={clamp(pSx + 12, 8, SVG_WIDTH - 118) + 53}
                  y={clamp(pSy - 28, 8, SVG_HEIGHT - 30) + 15}
                  textAnchor="middle"
                  fontSize="11.5"
                  fontWeight="700"
                  fill="var(--math-curve)"
                  fontFamily="var(--font-mono)"
                >
                  ({formatNum(currentPoint.x, 2)}, {formatNum(currentPoint.y, 2)})
                </text>
              </g>
            )}

            {/* Special tangent status badge */}
            {(nearHorizontal || nearVertical || currentPoint.isSingular) && (
              <g transform={`translate(${SVG_WIDTH - 246}, 16)`}>
                <rect
                  width={230}
                  height={48}
                  rx={8}
                  fill="var(--math-callout-bg)"
                  stroke={nearVertical ? 'var(--math-secant)' : 'var(--math-area)'}
                  strokeWidth={1.6}
                />
                <text
                  x={12}
                  y={20}
                  fontSize="12"
                  fontWeight="700"
                  fill={nearVertical ? 'var(--math-secant)' : 'var(--math-area)'}
                >
                  {currentPoint.isSingular
                    ? 'Self-intersection at (0, 0)'
                    : nearVertical
                      ? 'Vertical Tangent (Fy ≈ 0)'
                      : 'Horizontal Tangent (Fx ≈ 0)'}
                </text>
                <text
                  x={12}
                  y={37}
                  fontSize="11"
                  fill="var(--text-secondary)"
                  fontFamily="var(--font-mono)"
                >
                  {currentPoint.isSingular
                    ? 'Fx = 0 and Fy = 0'
                    : nearVertical
                      ? 'dy/dx = −Fx/Fy → ±∞'
                      : 'dy/dx = −Fx/Fy ≈ 0'}
                </text>
              </g>
            )}
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={presetMeta.equationTex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Tangent line
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                width: 10,
                height: 10,
                borderRadius: '50%',
                border: '2px solid var(--math-area)',
                background: 'var(--bg-surface)',
              }}
            />
            Horizontal (<MathTex tex={String.raw`F_x = 0`} />)
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                width: 9,
                height: 9,
                transform: 'rotate(45deg)',
                border: '2px solid var(--math-secant)',
                background: 'var(--bg-surface)',
              }}
            />
            Vertical (<MathTex tex={String.raw`F_y = 0`} />)
          </span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>{preset === 'folium' ? 'Curve Sweep (parameter t)' : 'Parameter t (radians)'}</span>
              <span className="mono-val">t = {formatNum(tParam, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={preset === 'folium' ? 1 : 2 * Math.PI}
              step={preset === 'folium' ? 0.005 : 0.01}
              value={sliderValue}
              onChange={(e) => handleSliderChange(Number(e.target.value))}
            />
          </label>

          <div className="control-field">
            <div className="control-label-row">
              <span>Jump to Special Tangent</span>
              <span className="mono-val">
                {specialPoints.length} points
              </span>
            </div>
            <div className="zoom-presets" style={{ flexWrap: 'wrap' }}>
              {specialPoints.map((sp, idx) => (
                <button
                  key={`jump-${idx}`}
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setTParam(sp.t);
                    setActivePromptId('');
                  }}
                >
                  {sp.kind === 'horizontal' ? 'H' : 'V'} ({formatNum(sp.x, 1)}, {formatNum(sp.y, 1)})
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Implicit Differentiation</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Derivative rule</span>
            <MathTex tex={presetMeta.derivativeTex} />
          </div>
          <div className="readout-row">
            <span>Point (x, y)</span>
            <span className="mono-val">
              ({formatNum(currentPoint.x, 3)}, {formatNum(currentPoint.y, 3)})
            </span>
          </div>
          <div className="readout-row">
            <span>Partials Fx, Fy</span>
            <span className="mono-val">
              Fx = {formatNum(currentPoint.fx, 2)}, Fy = {formatNum(currentPoint.fy, 2)}
            </span>
          </div>
          <div className="readout-row">
            <span>Tangent slope</span>
            <MathTex
              tex={
                currentPoint.isSingular
                  ? String.raw`\text{indeterminate } (0/0)`
                  : currentPoint.dydx === null
                    ? String.raw`\frac{dy}{dx} \to \pm\infty \text{ (vertical)}`
                    : String.raw`\frac{dy}{dx} = ${formatNum(currentPoint.dydx, 3)}`
              }
            />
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

export default ImplicitCurvesViz;
