import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  classifyConic,
  CONIC_SEMI_LATUS_RECTUM,
  evaluateConicPoint,
  pickConicThetaFromPointer,
  sampleConicBranches,
  type ConicKind,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;
// 1:1 world aspect ratio containing [-4.5, 4.5] x [-3.4, 3.4]
const Y_HALF = 3.4;
const X_HALF = (Y_HALF * SVG_WIDTH) / SVG_HEIGHT;
const VIEWPORT = {
  xMin: -X_HALF,
  xMax: X_HALF,
  yMin: -Y_HALF,
  yMax: Y_HALF,
};

interface QuickEccentricity {
  label: string;
  e: number;
  defaultTheta: number;
}

const QUICK_ECCENTRICITIES: QuickEccentricity[] = [
  { label: 'Circle (e = 0)', e: 0, defaultTheta: 0.85 },
  { label: 'Ellipse (e = 0.6)', e: 0.6, defaultTheta: 0.95 },
  { label: 'Parabola (e = 1)', e: 1.0, defaultTheta: 1.15 },
  { label: 'Hyperbola (e = 1.5)', e: 1.5, defaultTheta: 0.55 },
];

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  e: number;
  theta: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'parabola-equal',
    title: '1. Parabola (e = 1) means PF = PD everywhere',
    description:
      'At e = 1, the focus-directrix ratio PF / PD is identically 1. Drag point P up and down the curve and watch the teal focus ray PF stay equal to the coral directrix distance PD.',
    e: 1.0,
    theta: 1.15,
  },
  {
    id: 'morph-across-one',
    title: '2. Morph ellipse into parabola and hyperbola across e = 1',
    description:
      'Slide e slowly from 0.6 through 1.0 up to 1.5: the left vertex shoots off to −∞ at e = 1, then wraps around to reappear on the right as the second branch of a hyperbola!',
    e: 1.5,
    theta: 0.55,
  },
  {
    id: 'circle-limit',
    title: '3. Circle limit e → 0 sends directrix to ∞',
    description:
      'Because the directrix sits at x = p / e, shrinking e toward 0 pushes the directrix out to +∞ while r(θ) = p / (1 + e cos θ) relaxes to the circle r = 1.6.',
    e: 0.0,
    theta: 0.85,
  },
];

const KIND_LABELS: Record<ConicKind, string> = {
  circle: 'Circle',
  ellipse: 'Ellipse',
  parabola: 'Parabola',
  hyperbola: 'Hyperbola',
};

export function ConicSectionsViz() {
  const [eccentricity, setEccentricity] = useState<number>(0.6);
  const [theta, setTheta] = useState<number>(0.95);
  const [dragging, setDragging] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);

  const transform = useMemo(
    () => createPlotTransform(VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const conicData = useMemo(
    () => sampleConicBranches(eccentricity, CONIC_SEMI_LATUS_RECTUM, 260),
    [eccentricity],
  );

  const branchPaths = useMemo(
    () => conicData.branches.map((pts) => buildPolylinePath(pts, transform, SVG_HEIGHT * 2)),
    [conicData.branches, transform],
  );

  const pointP = useMemo(
    () => evaluateConicPoint(eccentricity, theta, CONIC_SEMI_LATUS_RECTUM),
    [eccentricity, theta],
  );

  const safePoint = pointP.valid
    ? pointP
    : evaluateConicPoint(eccentricity, 0.75, CONIC_SEMI_LATUS_RECTUM);

  const handleEccentricityChange = (nextE: number) => {
    const clampedE = clamp(nextE, 0, 2);
    setEccentricity(clampedE);
    setActivePromptId('');

    // Keep point P visible and away from asymptote singularities
    const candidate = evaluateConicPoint(clampedE, theta, CONIC_SEMI_LATUS_RECTUM);
    if (!candidate.valid || Math.abs(candidate.r) > 7.5 || (clampedE <= 1.02 && candidate.r < 0)) {
      setTheta(0.75);
    }
  };

  const toSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { sx: 0, sy: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      sx: clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH),
      sy: clamp(((clientY - rect.top) / rect.height) * SVG_HEIGHT, 0, SVG_HEIGHT),
    };
  };

  const updatePointFromPointer = (sx: number, sy: number) => {
    const wx = transform.toWorldX(sx);
    const wy = transform.toWorldY(sy);
    if (Math.hypot(wx, wy) < 0.08) return;
    const nextTheta = pickConicThetaFromPointer(
      eccentricity,
      wx,
      wy,
      CONIC_SEMI_LATUS_RECTUM,
    );
    setTheta(nextTheta);
    setActivePromptId('');
  };

  const handlePointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
    const { sx, sy } = toSvgCoords(event.clientX, event.clientY);
    updatePointFromPointer(sx, sy);
  };

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const { sx, sy } = toSvgCoords(event.clientX, event.clientY);
    updatePointFromPointer(sx, sy);
  };

  const handlePointerUp = () => {
    setDragging(false);
  };

  const selectQuickEccentricity = (preset: QuickEccentricity) => {
    setEccentricity(preset.e);
    setTheta(preset.defaultTheta);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setEccentricity(prompt.e);
    setTheta(prompt.theta);
    setActivePromptId(prompt.id);
  };

  const kind = classifyConic(eccentricity);
  const fx = transform.toScreenX(0);
  const fy = transform.toScreenY(0);
  const px = transform.toScreenX(safePoint.x);
  const py = transform.toScreenY(safePoint.y);

  const directrixX = conicData.directrixX;
  const directrixVisible =
    directrixX !== null && directrixX >= VIEWPORT.xMin && directrixX <= VIEWPORT.xMax;
  const directrixSx = directrixX !== null ? transform.toScreenX(directrixX) : null;

  // PD endpoint D = (directrixX, y_P)
  const dxScreen = directrixSx !== null ? clamp(directrixSx, 0, SVG_WIDTH + 40) : null;

  const intuitionText = useMemo(() => {
    if (kind === 'circle') {
      return `At e = 0, the directrix sits at infinity and r(θ) = 1.6 everywhere—a pure circle centered on focus F.`;
    }
    if (kind === 'ellipse') {
      return `Because e = ${formatNum(eccentricity, 2)} < 1, point P stays closer to focus F than to the directrix (PF = ${formatNum(eccentricity, 2)}·PD), closing into an ellipse.`;
    }
    if (kind === 'parabola') {
      return `Right at e = 1, PF = PD = ${formatNum(safePoint.pf, 2)} at every point P! The curve opens forever without closing.`;
    }
    return `With e = ${formatNum(eccentricity, 2)} > 1, PF outpaces PD by ${formatNum(eccentricity, 2)}×. Drag P onto either the near or far branch—PF / PD = e holds on both!`;
  }, [kind, eccentricity, safePoint.pf]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Conic section presets">
            {QUICK_ECCENTRICITIES.map((item) => (
              <button
                key={item.label}
                type="button"
                className={`btn btn-sm ${Math.abs(eccentricity - item.e) < 0.015 ? 'is-selected' : ''}`}
                onClick={() => selectQuickEccentricity(item)}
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
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            role="img"
            aria-label="Conic sections focus-directrix interactive canvas"
          >
            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {/* Hyperbola asymptotes (when e > 1) */}
            {conicData.asymptotes.map((asym, idx) => (
              <line
                key={`asym-${idx}`}
                x1={transform.toScreenX(asym.x1)}
                y1={transform.toScreenY(asym.y1)}
                x2={transform.toScreenX(asym.x2)}
                y2={transform.toScreenY(asym.y2)}
                stroke="var(--text-muted)"
                strokeOpacity={0.45}
                strokeWidth={1.3}
                strokeDasharray="6 5"
              />
            ))}

            {/* Vertical directrix x = p / e */}
            {directrixVisible && directrixSx !== null && (
              <g>
                <line
                  x1={directrixSx}
                  y1={0}
                  x2={directrixSx}
                  y2={SVG_HEIGHT}
                  stroke="var(--math-secant)"
                  strokeWidth={2}
                  strokeDasharray="7 5"
                />
                <rect
                  x={clamp(directrixSx - 54, 8, SVG_WIDTH - 116)}
                  y={SVG_HEIGHT - 36}
                  width={108}
                  height={24}
                  rx={6}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-secant)"
                  strokeWidth={1}
                />
                <text
                  x={clamp(directrixSx, 62, SVG_WIDTH - 62)}
                  y={SVG_HEIGHT - 20}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="600"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-secant)"
                >
                  {`x = ${formatNum(directrixX!, 2)}`}
                </text>
              </g>
            )}

            {/* Off-screen directrix indicator when 0 < e < ~0.32 */}
            {directrixX !== null && !directrixVisible && (
              <g>
                <rect
                  x={SVG_WIDTH - 196}
                  y={SVG_HEIGHT - 40}
                  width={182}
                  height={26}
                  rx={13}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-secant)"
                  strokeWidth={1}
                />
                <text
                  x={SVG_WIDTH - 105}
                  y={SVG_HEIGHT - 23}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="600"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-secant)"
                >
                  {`Directrix x = ${formatNum(directrixX, 1)} →`}
                </text>
              </g>
            )}

            {/* Conic curve branches */}
            {branchPaths.map((pathD, idx) => (
              <path
                key={`conic-branch-${idx}`}
                d={pathD}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth={3}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}

            {/* Distance PF segment */}
            <line
              x1={fx}
              y1={fy}
              x2={px}
              y2={py}
              stroke="var(--math-area)"
              strokeWidth={2.6}
              strokeLinecap="round"
            />

            {/* Distance PD horizontal perpendicular segment to directrix */}
            {dxScreen !== null && safePoint.pd !== null && (
              <g>
                <line
                  x1={px}
                  y1={py}
                  x2={dxScreen}
                  y2={py}
                  stroke="var(--math-tangent)"
                  strokeWidth={2.6}
                  strokeLinecap="round"
                />
                {directrixVisible && directrixSx !== null && (
                  <>
                    {/* Right-angle square at D */}
                    <path
                      d={`M ${directrixSx + (px < directrixSx ? -10 : 10)} ${py} L ${directrixSx + (px < directrixSx ? -10 : 10)} ${py - 10} L ${directrixSx} ${py - 10}`}
                      fill="none"
                      stroke="var(--math-tangent)"
                      strokeWidth={1.4}
                    />
                    <circle cx={directrixSx} cy={py} r={4.5} fill="var(--math-tangent)" />
                  </>
                )}
              </g>
            )}

            {/* Focus F = (0, 0) */}
            <circle
              cx={fx}
              cy={fy}
              r={6}
              fill="var(--math-area)"
              stroke="var(--math-handle-ring)"
              strokeWidth={2}
            />
            <g>
              <rect
                x={fx - 46}
                y={fy + 12}
                width={52}
                height={22}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={fx - 20}
                y={fy + 27}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-area)"
              >
                F (0,0)
              </text>
            </g>

            {/* Draggable point P */}
            <g style={{ cursor: 'grab' }}>
              <circle
                cx={px}
                cy={py}
                r={8.5}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.3}
              />
              <rect
                x={clamp(px + 12, 8, SVG_WIDTH - 46)}
                y={clamp(py - 28, 8, SVG_HEIGHT - 32)}
                width={28}
                height={20}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-handle-p)"
                strokeWidth={1}
              />
              <text
                x={clamp(px + 26, 22, SVG_WIDTH - 32)}
                y={clamp(py - 14, 22, SVG_HEIGHT - 18)}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-handle-p)"
              >
                P
              </text>
            </g>

            {/* Top-left live Focus-Directrix Ratio Badge */}
            <g>
              <rect
                x={14}
                y={14}
                width={318}
                height={54}
                rx={8}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={28}
                y={35}
                fontSize="12"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--text-primary)"
              >
                {`${KIND_LABELS[kind]}  |  e = ${formatNum(eccentricity, 2)}`}
              </text>
              <text
                x={28}
                y={56}
                fontSize="11.5"
                fontWeight="600"
                fontFamily="var(--font-mono)"
                fill="var(--math-area)"
              >
                {safePoint.pd !== null && safePoint.ratio !== null
                  ? `PF = ${formatNum(safePoint.pf, 2)},  PD = ${formatNum(safePoint.pd, 2)}  ⇒  PF/PD = ${formatNum(safePoint.ratio, 2)}`
                  : `PF = ${formatNum(safePoint.pf, 2)}  (directrix at ∞)`}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex
              tex={String.raw`r(\theta) = \frac{1.6}{1 + ${formatNum(eccentricity, 2)}\cos\theta}`}
            />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <span>Focus distance PF</span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            <span>Directrix distance PD</span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            <span>Directrix</span>
          </span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Eccentricity e</span>
              <span className="mono-val">
                e = {formatNum(eccentricity, 2)} ({KIND_LABELS[kind]})
              </span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={2}
              step={0.02}
              value={eccentricity}
              onChange={(e) => handleEccentricityChange(Number(e.target.value))}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Point angle θ (or drag P directly)</span>
              <span className="mono-val">{formatNum(theta, 2)} rad</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={Number((2 * Math.PI).toFixed(2))}
              step={0.02}
              value={theta < 0 ? theta + 2 * Math.PI : theta}
              onChange={(e) => {
                const nextT = Number(e.target.value);
                const test = evaluateConicPoint(
                  eccentricity,
                  nextT,
                  CONIC_SEMI_LATUS_RECTUM,
                );
                if (test.valid && Math.abs(test.r) < 12) {
                  setTheta(nextT);
                  setActivePromptId('');
                }
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Focus-Directrix Conic Lab</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Polar conic equation</span>
            <MathTex
              tex={String.raw`r(\theta) = \frac{1.6}{1 + ${formatNum(eccentricity, 2)}\cos\theta}`}
            />
          </div>
          <div className="readout-row">
            <span>Focus distance</span>
            <MathTex tex={String.raw`PF = ${formatNum(safePoint.pf, 3)}`} />
          </div>
          <div className="readout-row">
            <span>Directrix distance</span>
            <MathTex
              tex={
                safePoint.pd !== null
                  ? String.raw`PD = ${formatNum(safePoint.pd, 3)}`
                  : String.raw`PD \to \infty`
              }
            />
          </div>
          <div className="readout-row">
            <span>Ratio law</span>
            <MathTex
              tex={
                safePoint.ratio !== null
                  ? String.raw`\frac{PF}{PD} = ${formatNum(safePoint.ratio, 3)} = e`
                  : String.raw`e = 0\text{ (Circle)}`
              }
            />
          </div>
        </div>

        <div className="insight-callout">{intuitionText}</div>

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

export default ConicSectionsViz;
