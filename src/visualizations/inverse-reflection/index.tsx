import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  INVERSE_PRESETS,
  INVERSE_VIEWPORT,
  clampAnchorX,
  evaluateFunction,
  getInversePreset,
  horizontalLineIntersections,
  isInverseAFunction,
  sampleFunctionPoints,
  sampleReflectedBranches,
  type InversePresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: InversePresetId;
  anchorX: number;
  restrictDomain: boolean;
  showHLT: boolean;
  hltY: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'mirror-coords',
    title: '1. Mirror coordinates (a, b) ↔ (b, a)',
    description:
      'Drag P along the cubic curve. Every point (a, b) reflects across the 45° mirror line y = x to Q = (b, a), equidistant on the opposite side.',
    preset: 'cubic',
    anchorX: 1.2,
    restrictDomain: false,
    showHLT: false,
    hltY: 1.25,
  },
  {
    id: 'break-one-to-one',
    title: '2. Break one-to-one on unrestricted x² − 1',
    description:
      'The horizontal line y = 1.25 hits x² − 1 twice (at x = ±1.5). Reflected across y = x, those two hits stack vertically at x = 1.25—so the inverse fails to be a function.',
    preset: 'quadratic',
    anchorX: -1.5,
    restrictDomain: false,
    showHLT: true,
    hltY: 1.25,
  },
  {
    id: 'restrict-domain',
    title: '3. Restrict x ≥ 0 to unlock √(x + 1)',
    description:
      'Keep only the right half x ≥ 0 of x² − 1. Now every horizontal line hits at most once, and the reflection becomes the single-valued function f⁻¹(x) = √(x + 1).',
    preset: 'quadratic',
    anchorX: 1.5,
    restrictDomain: true,
    showHLT: true,
    hltY: 1.25,
  },
];

export function InverseReflectionViz() {
  const [preset, setPreset] = useState<InversePresetId>('cubic');
  const [anchorX, setAnchorX] = useState<number>(1.2);
  const [restrictDomain, setRestrictDomain] = useState<boolean>(false);
  const [showHLT, setShowHLT] = useState<boolean>(false);
  const [hltY, setHltY] = useState<number>(1.25);
  const [dragging, setDragging] = useState<'p' | 'hlt' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('mirror-coords');

  const svgRef = useRef<SVGSVGElement | null>(null);

  const transform = useMemo(
    () => createPlotTransform(INVERSE_VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const presetMeta = getInversePreset(preset);
  const safeAnchorX = clampAnchorX(preset, anchorX, restrictDomain);
  const anchorY = evaluateFunction(preset, safeAnchorX, restrictDomain) ?? 0;

  // Mirrored point Q = (b, a)
  const qx = anchorY;
  const qy = safeAnchorX;

  const inverseIsFunction = isInverseAFunction(preset, restrictDomain);
  const hltHits = useMemo(
    () => (showHLT ? horizontalLineIntersections(preset, hltY, restrictDomain) : []),
    [showHLT, preset, hltY, restrictDomain],
  );

  const curvePath = useMemo(() => {
    const pts = sampleFunctionPoints(
      preset,
      INVERSE_VIEWPORT.xMin,
      INVERSE_VIEWPORT.xMax,
      restrictDomain,
      240,
    );
    return buildPolylinePath(pts, transform);
  }, [preset, restrictDomain, transform]);

  // Ghost discarded half for restricted quadratic (x < 0)
  const discardedLeftPath = useMemo(() => {
    if (preset !== 'quadratic' || !restrictDomain) return '';
    const pts = sampleFunctionPoints('quadratic', INVERSE_VIEWPORT.xMin, 0, false, 120);
    return buildPolylinePath(pts, transform);
  }, [preset, restrictDomain, transform]);

  const inverseBranchPaths = useMemo(() => {
    const branches = sampleReflectedBranches(
      preset,
      INVERSE_VIEWPORT.xMin,
      INVERSE_VIEWPORT.xMax,
      restrictDomain,
      220,
    );
    return branches.map((pts) => buildPolylinePath(pts, transform));
  }, [preset, restrictDomain, transform]);

  const toWorldCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { wx: safeAnchorX, wy: hltY };
    const rect = svg.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH);
    const sy = clamp(((clientY - rect.top) / rect.height) * SVG_HEIGHT, 0, SVG_HEIGHT);
    return {
      wx: transform.toWorldX(sx),
      wy: transform.toWorldY(sy),
    };
  };

  const handlePointerDown = (which: 'p' | 'hlt') => (event: React.PointerEvent<SVGGElement>) => {
    event.stopPropagation();
    setActivePromptId('');
    svgRef.current?.setPointerCapture(event.pointerId);
    setDragging(which);
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const { wx, wy } = toWorldCoords(event.clientX, event.clientY);
    if (dragging === 'p') {
      setAnchorX(clampAnchorX(preset, wx, restrictDomain));
    } else {
      setHltY(clamp(wy, -2.9, 2.9));
    }
  };

  const handleSvgPointerUp = () => {
    setDragging(null);
  };

  const handleSelectPreset = (nextPreset: InversePresetId) => {
    setPreset(nextPreset);
    setActivePromptId('');
    const nextRestrict = nextPreset === 'quadratic' ? restrictDomain : false;
    setRestrictDomain(nextRestrict);
    setAnchorX((prev) => clampAnchorX(nextPreset, prev, nextRestrict));
  };

  const handleToggleRestrict = () => {
    if (preset !== 'quadratic') return;
    const next = !restrictDomain;
    setRestrictDomain(next);
    setActivePromptId('');
    setAnchorX((prev) => clampAnchorX('quadratic', prev, next));
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setRestrictDomain(prompt.restrictDomain);
    setAnchorX(prompt.anchorX);
    setShowHLT(prompt.showHLT);
    setHltY(prompt.hltY);
    setActivePromptId(prompt.id);
  };

  const pSx = transform.toScreenX(safeAnchorX);
  const pSy = transform.toScreenY(anchorY);
  const qSx = transform.toScreenX(qx);
  const qSy = transform.toScreenY(qy);
  const midWorld = 0.5 * (safeAnchorX + anchorY);
  const midSx = transform.toScreenX(midWorld);
  const midSy = transform.toScreenY(midWorld);

  const mirrorLineX1 = transform.toScreenX(INVERSE_VIEWPORT.yMin);
  const mirrorLineY1 = transform.toScreenY(INVERSE_VIEWPORT.yMin);
  const mirrorLineX2 = transform.toScreenX(INVERSE_VIEWPORT.yMax);
  const mirrorLineY2 = transform.toScreenY(INVERSE_VIEWPORT.yMax);

  const sliderMinX = preset === 'quadratic' && restrictDomain ? 0 : preset === 'sqrt' ? -2 : -2.6;
  const sliderMaxX = preset === 'sqrt' ? 3.4 : 2.6;

  const activeFormulaTex =
    preset === 'quadratic' && restrictDomain && presetMeta.restrictedFormulaTex
      ? presetMeta.restrictedFormulaTex
      : presetMeta.formulaTex;
  const activeInverseTex =
    preset === 'quadratic' && restrictDomain && presetMeta.restrictedInverseTex
      ? presetMeta.restrictedInverseTex
      : presetMeta.inverseTex;

  const intuitionMessage = useMemo(() => {
    if (preset === 'quadratic' && !restrictDomain) {
      if (showHLT && hltHits.length >= 2) {
        return `Horizontal line y = ${formatNum(hltY)} crosses f twice (x ≈ ±${formatNum(
          Math.abs(hltHits[0]),
        )}). Reflected across y = x, a single input x = ${formatNum(hltY)} tries to output two y-values!`;
      }
      return 'Without restricting x ≥ 0, f(x) = x² − 1 fails the Horizontal Line Test, so its mirror across y = x has two branches and is not a function.';
    }
    if (preset === 'quadratic' && restrictDomain) {
      return 'With x ≥ 0 kept (and x < 0 trimmed away), every output corresponds to one unique input—unlocking the inverse function f⁻¹(x) = √(x + 1).';
    }
    if (preset === 'sqrt') {
      return 'Notice the domain-range swap: f(x) = √(x + 2) only outputs y ≥ 0, so its inverse x² − 2 automatically inherits the domain x ≥ 0!';
    }
    return 'Reflecting across y = x literally swaps coordinates (a, b) ↔ (b, a): the domain of f becomes the range of f⁻¹ and vice versa.';
  }, [preset, restrictDomain, showHLT, hltHits, hltY]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose function preset">
            {INVERSE_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${preset === item.id ? 'is-selected' : ''}`}
                onClick={() => handleSelectPreset(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="preset-pills">
            {preset === 'quadratic' && (
              <button
                type="button"
                className={`btn btn-sm ${restrictDomain ? 'is-selected' : ''}`}
                onClick={handleToggleRestrict}
              >
                Restrict domain x ≥ 0
              </button>
            )}
            <button
              type="button"
              className={`btn btn-sm ${showHLT ? 'is-selected' : ''}`}
              onClick={() => {
                setShowHLT((v) => !v);
                setActivePromptId('');
              }}
            >
              Horizontal Line Test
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
            role="img"
            aria-label="Reflection of function f and its inverse across y = x"
          >
            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {/* Mirror line y = x */}
            <line
              x1={mirrorLineX1}
              y1={mirrorLineY1}
              x2={mirrorLineX2}
              y2={mirrorLineY2}
              stroke="var(--math-axis)"
              strokeWidth={1.7}
              strokeDasharray="6 5"
            />
            <text
              x={mirrorLineX2 - 48}
              y={mirrorLineY2 + 22}
              fontSize="12"
              fontWeight="700"
              fill="var(--math-axis-label)"
              fontFamily="var(--font-mono)"
            >
              y = x
            </text>

            {/* Discarded left half when domain restricted */}
            {discardedLeftPath && (
              <path
                d={discardedLeftPath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth={2}
                strokeDasharray="5 5"
                opacity={0.32}
              />
            )}

            {/* Original curve f */}
            <path
              d={curvePath}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth="var(--math-curve-width)"
              style={{ filter: 'var(--math-glow)' }}
            />

            {/* Reflected curve(s) f^-1 */}
            {inverseBranchPaths.map((d, idx) => (
              <path
                key={`inv-branch-${idx}`}
                d={d}
                fill="none"
                stroke="var(--math-area)"
                strokeWidth="var(--math-curve-width)"
                strokeDasharray={idx === 1 ? '6 4' : undefined}
              />
            ))}

            {/* Horizontal Line Test Sweep */}
            {showHLT && (
              <g
                onPointerDown={handlePointerDown('hlt')}
                style={{ cursor: dragging === 'hlt' ? 'grabbing' : 'ns-resize' }}
              >
                <line
                  x1={0}
                  y1={transform.toScreenY(hltY)}
                  x2={SVG_WIDTH}
                  y2={transform.toScreenY(hltY)}
                  stroke="transparent"
                  strokeWidth={18}
                />
                <line
                  x1={0}
                  y1={transform.toScreenY(hltY)}
                  x2={SVG_WIDTH}
                  y2={transform.toScreenY(hltY)}
                  stroke="var(--math-secant)"
                  strokeWidth={2}
                  strokeDasharray="7 4"
                />
                {hltHits.map((hx, idx) => (
                  <circle
                    key={`hlt-hit-${idx}`}
                    cx={transform.toScreenX(hx)}
                    cy={transform.toScreenY(hltY)}
                    r={6.5}
                    fill="var(--math-secant)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2}
                  />
                ))}
              </g>
            )}

            {/* Perpendicular mirror segment P <-> Q */}
            <line
              x1={pSx}
              y1={pSy}
              x2={qSx}
              y2={qSy}
              stroke="var(--math-delta-stroke)"
              strokeWidth={1.8}
              strokeDasharray="5 4"
            />
            <circle cx={midSx} cy={midSy} r={3.5} fill="var(--math-axis)" />

            {/* Reflected point Q = (b, a) */}
            <g pointerEvents="none">
              <circle
                cx={qSx}
                cy={qSy}
                r={8.5}
                fill="var(--math-area)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
              />
              <rect
                x={qSx + 11}
                y={qSy + 6}
                width={106}
                height={21}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={qSx + 64}
                y={qSy + 20}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="var(--math-area)"
                fontFamily="var(--font-mono)"
              >
                Q({formatNum(qx)}, {formatNum(qy)})
              </text>
            </g>

            {/* Draggable point P = (a, b) */}
            <g
              onPointerDown={handlePointerDown('p')}
              style={{ cursor: dragging === 'p' ? 'grabbing' : 'grab' }}
              role="slider"
              aria-label="Drag point P along f(x)"
              aria-valuenow={Number(safeAnchorX.toFixed(2))}
            >
              <circle cx={pSx} cy={pSy} r={22} fill="transparent" />
              <circle
                cx={pSx}
                cy={pSy}
                r={9.5}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.8}
              />
              <rect
                x={pSx - 116}
                y={pSy - 28}
                width={106}
                height={21}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={pSx - 63}
                y={pSy - 14}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="var(--math-curve)"
                fontFamily="var(--font-mono)"
              >
                P({formatNum(safeAnchorX)}, {formatNum(anchorY)})
              </text>
            </g>

            {/* Non-function warning callout on unrestricted quadratic */}
            {!inverseIsFunction && (
              <g transform={`translate(${SVG_WIDTH - 270}, 16)`}>
                <rect
                  width={254}
                  height={48}
                  rx={8}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-tangent)"
                  strokeWidth={1.5}
                />
                <text x={12} y={20} fontSize="12" fontWeight="700" fill="var(--math-tangent)">
                  Inverse is NOT a function
                </text>
                <text
                  x={12}
                  y={37}
                  fontSize="11"
                  fill="var(--text-secondary)"
                  fontFamily="var(--font-mono)"
                >
                  2 branches (±√(x+1)); toggle x ≥ 0
                </text>
              </g>
            )}
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={activeFormulaTex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <MathTex tex={activeInverseTex} />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                background:
                  'repeating-linear-gradient(90deg, var(--math-axis) 0 5px, transparent 5px 8px)',
              }}
            />
            Mirror y = x
          </span>
          {showHLT && (
            <span className="legend-item">
              <span
                className="legend-swatch"
                style={{
                  background:
                    'repeating-linear-gradient(90deg, var(--math-secant) 0 5px, transparent 5px 8px)',
                }}
              />
              Horizontal Line Test
            </span>
          )}
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Input a (Point P)</span>
              <span className="mono-val">{formatNum(safeAnchorX)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={sliderMinX}
              max={sliderMaxX}
              step={0.02}
              value={safeAnchorX}
              onChange={(e) => {
                setActivePromptId('');
                setAnchorX(clampAnchorX(preset, Number(e.target.value), restrictDomain));
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Horizontal Line y = c</span>
              <span className="mono-val">{formatNum(hltY)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-2.5}
              max={2.8}
              step={0.05}
              value={hltY}
              onChange={(e) => {
                setActivePromptId('');
                setShowHLT(true);
                setHltY(Number(e.target.value));
              }}
            />
          </label>

          <div className="control-field">
            <div className="control-label-row">
              <span>One-to-One Status</span>
              <span className="mono-val">{inverseIsFunction ? 'Invertible' : '2-to-1'}</span>
            </div>
            <div className="zoom-presets">
              {preset === 'quadratic' ? (
                <button
                  type="button"
                  className={`btn btn-sm ${restrictDomain ? 'btn-primary' : ''}`}
                  onClick={handleToggleRestrict}
                >
                  {restrictDomain ? 'Restricted: x ≥ 0' : 'Restrict to x ≥ 0'}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => handleSelectPreset('quadratic')}
                >
                  Try x² − 1 Restriction
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Why Inverses Reflect Across y = x</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Point on f</span>
            <MathTex
              tex={String.raw`P = (${formatNum(safeAnchorX)},\, ${formatNum(anchorY)})`}
            />
          </div>
          <div className="readout-row">
            <span>Reflected point</span>
            <MathTex
              tex={String.raw`Q = (${formatNum(qx)},\, ${formatNum(qy)})`}
            />
          </div>
          <div className="readout-row">
            <span>Inverse status</span>
            <span className="mono-val">
              {inverseIsFunction ? 'Clean function f⁻¹(x)' : 'Not a function (2 branches)'}
            </span>
          </div>
          {showHLT && (
            <div className="readout-row">
              <span>Line y = {formatNum(hltY)} hits</span>
              <span className="mono-val">
                {hltHits.length} {hltHits.length === 1 ? 'intersection' : 'intersections'}
              </span>
            </div>
          )}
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

export default InverseReflectionViz;
