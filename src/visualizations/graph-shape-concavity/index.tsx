import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  SHAPE_PRESETS,
  SHAPE_VIEWPORT,
  buildColoredSegments,
  evaluateShape,
  findExtremaPoints,
  findInflectionPoints,
  getShapePreset,
  sampleOsculatingArc,
  type ShapeColorMode,
  type ShapePresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: ShapePresetId;
  mode: ShapeColorMode;
  x0: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'concave-up-bowl',
    title: '1. Tangent sits below a concave-up bowl',
    description:
      'At the right valley of the quartic (x₀ ≈ 1.74), f′ = 0 and f″ > 0. Notice how the osculating cup lifts above the horizontal tangent.',
    preset: 'quartic',
    mode: 'concavity',
    x0: 1.74,
  },
  {
    id: 'inflection-flip',
    title: '2. Tangent flips sides at an inflection point',
    description:
      'At x₀ = 0 on the cubic, concavity changes from negative to positive (f″ = 0). Drag across 0 to watch the curve switch from below to above the tangent.',
    preset: 'cubic',
    mode: 'concavity',
    x0: 0,
  },
  {
    id: 'bell-two-inflections',
    title: '3. Bell curve has two inflection shoulders',
    description:
      'A Gaussian bell starts concave down near the peak, then flips to concave up at x = ±0.91 where the slope is steepest.',
    preset: 'bell',
    mode: 'concavity',
    x0: 0.91,
  },
];

export function GraphShapeConcavityViz() {
  const [preset, setPreset] = useState<ShapePresetId>('cubic');
  const [colorMode, setColorMode] = useState<ShapeColorMode>('concavity');
  const [x0, setX0] = useState<number>(1.35);
  const [activePromptId, setActivePromptId] = useState<string>('');
  const [dragging, setDragging] = useState<boolean>(false);

  const svgRef = useRef<SVGSVGElement | null>(null);

  const transform = useMemo(
    () => createPlotTransform(SHAPE_VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const presetMeta = getShapePreset(preset);
  const ev = useMemo(() => evaluateShape(preset, x0), [preset, x0]);
  const extrema = useMemo(() => findExtremaPoints(preset, SHAPE_VIEWPORT), [preset]);
  const inflections = useMemo(() => findInflectionPoints(preset, SHAPE_VIEWPORT), [preset]);
  const segments = useMemo(
    () => buildColoredSegments(preset, colorMode, SHAPE_VIEWPORT, 280),
    [preset, colorMode],
  );

  const segmentPaths = useMemo(
    () =>
      segments.map((seg) => ({
        ...seg,
        d: buildPolylinePath(seg.points, transform),
      })),
    [segments, transform],
  );

  const osculating = useMemo(() => sampleOsculatingArc(preset, x0, 0.72, 30), [preset, x0]);
  const osculatingArcPath = useMemo(
    () => buildPolylinePath(osculating.parabolaPoints, transform),
    [osculating.parabolaPoints, transform],
  );
  const osculatingWedgePath = useMemo(() => {
    const { tangentPoints, parabolaPoints } = osculating;
    if (tangentPoints.length === 0 || parabolaPoints.length === 0) return '';
    const top = parabolaPoints.map((pt, idx) => {
      const sx = transform.toScreenX(pt.x).toFixed(2);
      const sy = transform.toScreenY(pt.y).toFixed(2);
      return `${idx === 0 ? 'M' : 'L'} ${sx} ${sy}`;
    });
    const bottom = [...tangentPoints].reverse().map((pt) => {
      const sx = transform.toScreenX(pt.x).toFixed(2);
      const sy = transform.toScreenY(pt.y).toFixed(2);
      return `L ${sx} ${sy}`;
    });
    return `${top.join(' ')} ${bottom.join(' ')} Z`;
  }, [osculating, transform]);

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setColorMode(prompt.mode);
    setX0(prompt.x0);
    setActivePromptId(prompt.id);
  };

  const handlePointerDown = (event: React.PointerEvent<SVGGElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
    setActivePromptId('');
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const sx = ((event.clientX - rect.left) / rect.width) * SVG_WIDTH;
    const wx = transform.toWorldX(sx);
    setX0(clamp(wx, SHAPE_VIEWPORT.xMin + 0.15, SHAPE_VIEWPORT.xMax - 0.15));
  };

  const handleSvgPointerUp = () => setDragging(false);

  const probeSx = transform.toScreenX(x0);
  const probeSy = transform.toScreenY(ev.f);
  const axisYSy = transform.toScreenY(0);

  // Tangent line segment
  const tanHalf = 1.45;
  const tanX1 = x0 - tanHalf;
  const tanX2 = x0 + tanHalf;
  const tanY1 = ev.f + ev.df * (tanX1 - x0);
  const tanY2 = ev.f + ev.df * (tanX2 - x0);

  // Curvature indicator offset vectors at x0 ± 0.52
  const cupOffsets = [-0.52, 0.52].map((dx) => {
    const ux = x0 + dx;
    const uyTan = ev.f + ev.df * dx;
    const uyPara = uyTan + 0.5 * ev.ddf * dx * dx;
    return {
      sx: transform.toScreenX(ux),
      syTan: transform.toScreenY(uyTan),
      syPara: transform.toScreenY(uyPara),
    };
  });

  const isInflectionNear = Math.abs(ev.ddf) < 0.08;
  const isConcaveUp = ev.ddf >= 0.08;
  const isSlopeFlat = Math.abs(ev.df) < 0.06;

  // Keep probe label opposite the bending side so it never covers the cup/cap
  const preferBelow = ev.ddf >= 0;
  let pillY = preferBelow ? probeSy + 28 : probeSy - 28;
  if (pillY > SVG_HEIGHT - 44) pillY = probeSy - 28;
  if (pillY < 56) pillY = probeSy + 28;

  const bannerText = isInflectionNear
    ? 'Near Inflection (f″ ≈ 0): curvature flips'
    : isConcaveUp
      ? 'Concave Up (f″ > 0): curve bends ABOVE tangent'
      : 'Concave Down (f″ < 0): curve bends BELOW tangent';

  const bannerColor = isInflectionNear
    ? 'var(--math-curve)'
    : isConcaveUp
      ? 'var(--math-area)'
      : 'var(--math-secant)';

  const intuitionMessage = useMemo(() => {
    if (isInflectionNear) {
      return `At x₀ = ${formatNum(x0)}, f″(x₀) ≈ 0. The parabolic cup collapses flat—this is where the curve transitions between curving upward and downward.`;
    }
    const slopeDesc = isSlopeFlat
      ? 'tangent is nearly horizontal (critical point!)'
      : ev.df > 0
        ? `slope f′ = ${formatNum(ev.df)} > 0 (climbing)`
        : `slope f′ = ${formatNum(ev.df)} < 0 (falling)`;
    const curveDesc = isConcaveUp
      ? `f″ = ${formatNum(ev.ddf)} > 0 holds water like a bowl, so the tangent sits underneath the curve.`
      : `f″ = ${formatNum(ev.ddf)} < 0 sheds water like an arch, so the tangent sits above the curve.`;
    return `At x₀ = ${formatNum(x0)}, ${slopeDesc}, and ${curveDesc}`;
  }, [x0, ev.df, ev.ddf, isInflectionNear, isSlopeFlat, isConcaveUp]);

  const snapNearest = (pts: Array<{ x: number }>) => {
    if (pts.length === 0) return;
    let best = pts[0].x;
    for (const p of pts) {
      if (Math.abs(p.x - x0) < Math.abs(best - x0) && Math.abs(p.x - x0) > 0.02) {
        best = p.x;
      } else if (Math.abs(best - x0) <= 0.02 && Math.abs(p.x - x0) > 0.02) {
        best = p.x;
      }
    }
    setX0(best);
    setActivePromptId('');
  };

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose curve preset">
            {SHAPE_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${preset === item.id ? 'is-selected' : ''}`}
                onClick={() => {
                  setPreset(item.id);
                  setActivePromptId('');
                }}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm ${colorMode === 'slope' ? 'is-selected' : ''}`}
              onClick={() => setColorMode('slope')}
            >
              Color by Slope f′
            </button>
            <button
              type="button"
              className={`btn btn-sm ${colorMode === 'concavity' ? 'is-selected' : ''}`}
              onClick={() => setColorMode('concavity')}
            >
              Color by Concavity f″
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setPreset('cubic');
                setColorMode('concavity');
                setX0(1.35);
                setActivePromptId('');
              }}
            >
              Reset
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
            aria-label="Interactive First and Second Derivative Shape Lab"
          >
            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {/* Subtle background interval shading + bottom sign ribbon */}
            {segmentPaths.map((seg, idx) => {
              const x1 = transform.toScreenX(seg.xStart);
              const x2 = transform.toScreenX(seg.xEnd);
              const w = Math.max(0, x2 - x1);
              const color = seg.sign === 'pos' ? 'var(--math-area)' : 'var(--math-secant)';
              const midX = 0.5 * (x1 + x2);
              const label =
                colorMode === 'slope'
                  ? seg.sign === 'pos'
                    ? 'f′ > 0'
                    : 'f′ < 0'
                  : seg.sign === 'pos'
                    ? 'f″ > 0'
                    : 'f″ < 0';
              return (
                <g key={`band-${idx}`}>
                  <rect x={x1} y={0} width={w} height={SVG_HEIGHT} fill={color} opacity={0.055} />
                  <rect
                    x={x1 + 1}
                    y={SVG_HEIGHT - 24}
                    width={Math.max(0, w - 2)}
                    height={18}
                    rx={4}
                    fill={color}
                    opacity={0.22}
                  />
                  {w > 46 && (
                    <text
                      x={midX}
                      y={SVG_HEIGHT - 11}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                      fill="var(--text-primary)"
                    >
                      {label}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Color-coded function curve segments */}
            {segmentPaths.map((seg, idx) => (
              <path
                key={`seg-${idx}`}
                d={seg.d}
                fill="none"
                stroke={seg.sign === 'pos' ? 'var(--math-area)' : 'var(--math-secant)'}
                strokeWidth="var(--math-curve-width)"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ filter: 'var(--math-glow)' }}
              />
            ))}

            {/* Osculating cup/cap shaded wedge and quadratic hint arc */}
            {osculatingWedgePath && (
              <path
                d={osculatingWedgePath}
                fill={ev.ddf >= 0 ? 'var(--math-area)' : 'var(--math-secant)'}
                opacity={0.22}
              />
            )}
            {osculatingArcPath && (
              <path
                d={osculatingArcPath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth={2}
                strokeDasharray="4 3"
              />
            )}

            {/* Vertical curvature gap struts between tangent line and parabolic cup/cap */}
            {!isInflectionNear &&
              cupOffsets.map((pt, i) => (
                <line
                  key={`strut-${i}`}
                  x1={pt.sx}
                  y1={pt.syTan}
                  x2={pt.sx}
                  y2={pt.syPara}
                  stroke="var(--math-curve)"
                  strokeWidth={1.8}
                />
              ))}

            {/* Tangent line at x0 */}
            <line
              x1={transform.toScreenX(tanX1)}
              y1={transform.toScreenY(tanY1)}
              x2={transform.toScreenX(tanX2)}
              y2={transform.toScreenY(tanY2)}
              stroke="var(--math-tangent)"
              strokeWidth={2.7}
              strokeLinecap="round"
            />

            {/* Local extrema circles */}
            {extrema.map((pt, idx) => {
              const sx = transform.toScreenX(pt.x);
              const sy = transform.toScreenY(pt.y);
              return (
                <g
                  key={`ext-${idx}`}
                  onClick={() => {
                    setX0(pt.x);
                    setActivePromptId('');
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <circle cx={sx} cy={sy} r={12} fill="transparent" />
                  <circle
                    cx={sx}
                    cy={sy}
                    r={5.5}
                    fill="var(--math-canvas-bg)"
                    stroke="var(--text-primary)"
                    strokeWidth={2.2}
                  />
                </g>
              );
            })}

            {/* Inflection point diamond markers */}
            {inflections.map((pt, idx) => {
              const sx = transform.toScreenX(pt.x);
              const sy = transform.toScreenY(pt.y);
              const r = 6.8;
              const points = `${sx},${sy - r} ${sx + r},${sy} ${sx},${sy + r} ${sx - r},${sy}`;
              return (
                <g
                  key={`inf-${idx}`}
                  onClick={() => {
                    setX0(pt.x);
                    setActivePromptId('');
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <circle cx={sx} cy={sy} r={12} fill="transparent" />
                  <polygon
                    points={points}
                    fill="var(--math-curve)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={1.8}
                  />
                </g>
              );
            })}

            {/* Vertical guide line from x-axis to x0 */}
            <line
              x1={probeSx}
              y1={axisYSy}
              x2={probeSx}
              y2={probeSy}
              stroke="var(--math-delta-stroke)"
              strokeWidth={1.3}
              strokeDasharray="3 4"
            />

            {/* Top status callout banner */}
            <g>
              <rect
                x={205}
                y={14}
                width={390}
                height={30}
                rx={8}
                fill="var(--math-callout-bg)"
                stroke={bannerColor}
                strokeWidth={1.5}
              />
              <text
                x={400}
                y={33}
                textAnchor="middle"
                fontSize="12.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill={bannerColor}
              >
                {bannerText}
              </text>
            </g>

            {/* Draggable probe x0 handle */}
            <g
              onPointerDown={handlePointerDown}
              style={{ cursor: dragging ? 'grabbing' : 'ew-resize' }}
              role="slider"
              aria-label="Drag tangent probe x0"
              aria-valuenow={Number(x0.toFixed(2))}
            >
              <circle cx={probeSx} cy={probeSy} r={22} fill="transparent" />
              <circle
                cx={probeSx}
                cy={probeSy}
                r={8.5}
                fill="var(--math-tangent)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
              />
              <rect
                x={probeSx - 36}
                y={pillY - 10}
                width={72}
                height={20}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={probeSx}
                y={pillY + 4}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--text-primary)"
              >
                x₀={formatNum(x0)}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <span>{colorMode === 'slope' ? "f'(x) > 0 (Inc.)" : 'f″(x) > 0 (Concave Up)'}</span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            <span>{colorMode === 'slope' ? "f'(x) < 0 (Dec.)" : 'f″(x) < 0 (Concave Down)'}</span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            <span>Tangent</span>
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                background:
                  'repeating-linear-gradient(90deg, var(--math-curve) 0 4px, transparent 4px 7px)',
              }}
            />
            <span>Osculating Cup/Cap</span>
          </span>
          <span className="legend-item">
            <span
              style={{
                width: 9,
                height: 9,
                borderRadius: '999px',
                border: '2px solid var(--text-primary)',
                display: 'inline-block',
              }}
            />
            <span>Extremum</span>
          </span>
          <span className="legend-item">
            <span
              style={{
                width: 9,
                height: 9,
                background: 'var(--math-curve)',
                transform: 'rotate(45deg)',
                display: 'inline-block',
              }}
            />
            <span>Inflection</span>
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field" style={{ gridColumn: 'span 2' }}>
            <div className="control-label-row">
              <span>Tangent &amp; Curvature Probe x₀</span>
              <span className="mono-val">{formatNum(x0)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={SHAPE_VIEWPORT.xMin + 0.15}
              max={SHAPE_VIEWPORT.xMax - 0.15}
              step={0.01}
              value={x0}
              onChange={(e) => {
                setX0(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <div className="control-field">
            <div className="control-label-row">
              <span>Jump to Feature</span>
            </div>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => snapNearest(extrema)}
                disabled={extrema.length === 0}
              >
                Extremum
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => snapNearest(inflections)}
                disabled={inflections.length === 0}
              >
                Inflection
              </button>
            </div>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Slope &amp; Concavity Anatomy</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Function</span>
            <MathTex tex={presetMeta.tex} />
          </div>
          <div className="readout-row">
            <span>First derivative</span>
            <span
              className="mono-val"
              style={{
                color: isSlopeFlat
                  ? 'var(--text-primary)'
                  : ev.df > 0
                    ? 'var(--math-area)'
                    : 'var(--math-secant)',
              }}
            >
              f′({formatNum(x0)}) = {formatNum(ev.df)} (
              {isSlopeFlat ? 'Flat' : ev.df > 0 ? 'Increasing' : 'Decreasing'})
            </span>
          </div>
          <div className="readout-row">
            <span>Second derivative</span>
            <span
              className="mono-val"
              style={{
                color: isInflectionNear
                  ? 'var(--math-curve)'
                  : isConcaveUp
                    ? 'var(--math-area)'
                    : 'var(--math-secant)',
              }}
            >
              f″({formatNum(x0)}) = {formatNum(ev.ddf)} (
              {isInflectionNear ? 'Inflection' : isConcaveUp ? 'Concave Up' : 'Concave Down'})
            </span>
          </div>
          <div className="readout-row">
            <span>Curve vs. tangent</span>
            <span className="mono-val">
              {isInflectionNear
                ? 'Crosses tangent'
                : isConcaveUp
                  ? 'Curve sits above'
                  : 'Curve sits below'}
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

export default GraphShapeConcavityViz;
