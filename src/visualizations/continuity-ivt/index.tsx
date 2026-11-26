import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  IVT_BREAK_X,
  IVT_HOLE_DOT_Y,
  IVT_HOLE_Y,
  IVT_PRESETS,
  IVT_VIEWPORT,
  analyzeIvt,
  getIvtPreset,
  sampleIvtBranches,
  type IvtPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: IvtPresetId;
  a: number;
  b: number;
  targetL: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'guaranteed-crossing',
    title: '1. Guaranteed crossing on a smooth curve',
    description:
      'Because f is continuous on [0.5, 2.2] and L = 1.6 sits between f(a) and f(b), at least one c must exist.',
    preset: 'continuous',
    a: 0.5,
    b: 2.2,
    targetL: 1.6,
  },
  {
    id: 'three-crossings',
    title: '2. Find a height with 3 crossings',
    description:
      'IVT guarantees “at least one” c—not uniqueness! On [−2, 2] at L = 1.2, the cubic crosses the target line three times.',
    preset: 'continuous',
    a: -2.0,
    b: 2.0,
    targetL: 1.2,
  },
  {
    id: 'jump-over',
    title: '3. Jump right over L without hitting it',
    description:
      'On the jump preset, f(−1.5) < 1.6 < f(2.5), yet c vanishes because continuity breaks at x = 0.8.',
    preset: 'jump-break',
    a: -1.5,
    b: 2.5,
    targetL: 1.6,
  },
];

export function ContinuityIvtViz() {
  const [preset, setPreset] = useState<IvtPresetId>('continuous');
  const [a, setA] = useState<number>(0.5);
  const [b, setB] = useState<number>(2.2);
  const [targetL, setTargetL] = useState<number>(1.6);
  const [activePromptId, setActivePromptId] = useState<string>('guaranteed-crossing');
  const [dragging, setDragging] = useState<'a' | 'b' | 'L' | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);

  const transform = useMemo(
    () => createPlotTransform(IVT_VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const presetMeta = getIvtPreset(preset);
  const analysis = useMemo(
    () => analyzeIvt(preset, a, b, targetL),
    [preset, a, b, targetL],
  );

  const branches = useMemo(() => sampleIvtBranches(preset), [preset]);
  const branchPaths = useMemo(
    () => branches.map((pts) => buildPolylinePath(pts, transform)),
    [branches, transform],
  );

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setA(prompt.a);
    setB(prompt.b);
    setTargetL(prompt.targetL);
    setActivePromptId(prompt.id);
  };

  const clientToWorld = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { wx: 0, wy: 1 };
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    const sy = ((clientY - rect.top) / rect.height) * SVG_HEIGHT;
    return {
      wx: transform.toWorldX(sx),
      wy: transform.toWorldY(sy),
    };
  };

  const handlePointerDown =
    (which: 'a' | 'b' | 'L') => (event: React.PointerEvent<SVGGElement>) => {
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(which);
    };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const { wx, wy } = clientToWorld(event.clientX, event.clientY);
    if (dragging === 'a') {
      setA(clamp(wx, IVT_VIEWPORT.xMin + 0.15, b - 0.25));
    } else if (dragging === 'b') {
      setB(clamp(wx, a + 0.25, IVT_VIEWPORT.xMax - 0.15));
    } else if (dragging === 'L') {
      const nextL = clamp(wy, IVT_VIEWPORT.yMin + 0.2, IVT_VIEWPORT.yMax - 0.2);
      // Gentle snap to the hole height on hole-break so students can easily hit L = 1.48
      setTargetL(preset === 'hole-break' && Math.abs(nextL - IVT_HOLE_Y) < 0.08 ? IVT_HOLE_Y : nextL);
    }
  };

  const handleSvgPointerUp = () => setDragging(null);

  const aSx = transform.toScreenX(a);
  const bSx = transform.toScreenX(b);
  const faSy = transform.toScreenY(analysis.fa);
  const fbSy = transform.toScreenY(analysis.fb);
  const lSy = transform.toScreenY(targetL);
  const axisXSx = transform.toScreenX(0);
  const axisYSy = transform.toScreenY(0);

  const yBandTop = Math.min(faSy, fbSy);
  const yBandHeight = Math.abs(fbSy - faSy);

  const intuitionMessage = useMemo(() => {
    if (analysis.ivtViolation) {
      return `IVT broken! Target L = ${formatNum(targetL, 2)} lies strictly between f(a) and f(b), yet discontinuity at x = 0.8 lets the curve skip right past it.`;
    }
    if (analysis.ivtGuaranteed) {
      return `Continuous on [${formatNum(a)}, ${formatNum(b)}] with L between f(a) and f(b) → IVT guarantees at least one crossing (found ${analysis.crossings.length}).`;
    }
    if (!analysis.lBetweenEndpoints) {
      return `L = ${formatNum(targetL, 2)} is outside [min(f(a), f(b)), max(f(a), f(b))], so IVT makes no guarantee—drag L between the two endpoint heights.`;
    }
    return `Discontinuity at x = 0.8 lies inside [${formatNum(a)}, ${formatNum(b)}], though the curve still crosses L here (${analysis.crossings.length} hit${analysis.crossings.length === 1 ? '' : 's'}).`;
  }, [analysis, targetL, a, b]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose continuity preset">
            {IVT_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${preset === item.id ? 'is-selected' : ''}`}
                onClick={() => {
                  setPreset(item.id);
                  if (item.id === 'hole-break') {
                    setA(-1.5);
                    setB(2.5);
                    setTargetL(IVT_HOLE_Y);
                  } else if (item.id === 'jump-break') {
                    setA(-1.5);
                    setB(2.5);
                    setTargetL(1.6);
                  }
                }}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setA(0.5);
              setB(2.2);
              setTargetL(1.6);
              setPreset('continuous');
              setActivePromptId('guaranteed-crossing');
            }}
          >
            Reset
          </button>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            aria-label="Interactive Continuity and Intermediate Value Theorem graph"
          >
            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {/* Highlighted [a, b] domain band */}
            <rect
              x={aSx}
              y={0}
              width={Math.max(0, bSx - aSx)}
              height={SVG_HEIGHT}
              fill="var(--math-delta-fill)"
            />

            {/* Highlighted [f(a), f(b)] range strip along y-axis */}
            <rect
              x={axisXSx - 5}
              y={yBandTop}
              width={10}
              height={Math.max(2, yBandHeight)}
              rx={3}
              fill="var(--math-area)"
              opacity={0.28}
            />

            {/* Interval boundary lines & endpoint projections */}
            <line
              x1={aSx}
              y1={axisYSy}
              x2={aSx}
              y2={faSy}
              stroke="var(--math-delta-stroke)"
              strokeWidth={1.6}
              strokeDasharray="4 4"
            />
            <line
              x1={bSx}
              y1={axisYSy}
              x2={bSx}
              y2={fbSy}
              stroke="var(--math-delta-stroke)"
              strokeWidth={1.6}
              strokeDasharray="4 4"
            />
            <line
              x1={aSx}
              y1={faSy}
              x2={axisXSx}
              y2={faSy}
              stroke="var(--math-area)"
              strokeWidth={1.3}
              strokeDasharray="4 4"
              opacity={0.75}
            />
            <line
              x1={bSx}
              y1={fbSy}
              x2={axisXSx}
              y2={fbSy}
              stroke="var(--math-area)"
              strokeWidth={1.3}
              strokeDasharray="4 4"
              opacity={0.75}
            />

            {/* Highlighted [a, b] segment on x-axis */}
            <line
              x1={aSx}
              y1={axisYSy}
              x2={bSx}
              y2={axisYSy}
              stroke="var(--math-secant)"
              strokeWidth={4.5}
              strokeLinecap="round"
            />

            {/* Curve branches */}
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

            {/* Discontinuity markers at x = 0.8 */}
            {preset === 'jump-break' && (
              <g>
                <circle
                  cx={transform.toScreenX(IVT_BREAK_X)}
                  cy={transform.toScreenY(0.35 * IVT_BREAK_X + 0.4)}
                  r={6}
                  fill="var(--math-canvas-bg)"
                  stroke="var(--math-curve)"
                  strokeWidth={2.5}
                />
                <circle
                  cx={transform.toScreenX(IVT_BREAK_X)}
                  cy={transform.toScreenY(0.35 * IVT_BREAK_X + 2.2)}
                  r={6}
                  fill="var(--math-curve)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
              </g>
            )}

            {preset === 'hole-break' && (
              <g>
                <circle
                  cx={transform.toScreenX(IVT_BREAK_X)}
                  cy={transform.toScreenY(IVT_HOLE_Y)}
                  r={6}
                  fill="var(--math-canvas-bg)"
                  stroke="var(--math-curve)"
                  strokeWidth={2.5}
                />
                <circle
                  cx={transform.toScreenX(IVT_BREAK_X)}
                  cy={transform.toScreenY(IVT_HOLE_DOT_Y)}
                  r={6}
                  fill="var(--math-curve)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
              </g>
            )}

            {/* Endpoint points (a, f(a)) and (b, f(b)) */}
            <circle cx={aSx} cy={faSy} r={5.5} fill="var(--math-secant)" />
            <circle cx={bSx} cy={fbSy} r={5.5} fill="var(--math-secant)" />

            {/* Horizontal target line y = L */}
            <line
              x1={0}
              y1={lSy}
              x2={SVG_WIDTH}
              y2={lSy}
              stroke="var(--math-tangent)"
              strokeWidth={2.2}
              strokeDasharray="8 5"
            />

            {/* Crossing markers c in (a, b) */}
            {analysis.crossings.map((cVal, index) => {
              const cx = transform.toScreenX(cVal);
              const label = analysis.crossings.length > 1 ? `c${index + 1}` : 'c';
              return (
                <g key={`c-${cVal.toFixed(4)}`}>
                  <line
                    x1={cx}
                    y1={lSy}
                    x2={cx}
                    y2={axisYSy}
                    stroke="var(--math-area)"
                    strokeWidth={2}
                    strokeDasharray="4 3"
                  />
                  <circle
                    cx={cx}
                    cy={lSy}
                    r={7}
                    fill="var(--math-area)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2.2}
                  />
                  <circle
                    cx={cx}
                    cy={axisYSy}
                    r={5.5}
                    fill="var(--math-area)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={1.8}
                  />
                  <rect
                    x={cx - 14}
                    y={axisYSy + 10}
                    width={28}
                    height={19}
                    rx={5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-area)"
                    strokeWidth={1.2}
                  />
                  <text
                    x={cx}
                    y={axisYSy + 23}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                    fill="var(--math-area)"
                  >
                    {label}
                  </text>
                </g>
              );
            })}

            {/* Draggable endpoint handle a */}
            <g
              onPointerDown={handlePointerDown('a')}
              style={{ cursor: dragging === 'a' ? 'grabbing' : 'ew-resize' }}
              role="slider"
              aria-label="Drag interval start a"
              aria-valuenow={Number(a.toFixed(2))}
            >
              <circle cx={aSx} cy={axisYSy} r={20} fill="transparent" />
              <circle
                cx={aSx}
                cy={axisYSy}
                r={8}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.4}
              />
              <rect
                x={aSx - 12}
                y={axisYSy - 30}
                width={24}
                height={19}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={aSx}
                y={axisYSy - 17}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-handle-p)"
              >
                a
              </text>
            </g>

            {/* Draggable endpoint handle b */}
            <g
              onPointerDown={handlePointerDown('b')}
              style={{ cursor: dragging === 'b' ? 'grabbing' : 'ew-resize' }}
              role="slider"
              aria-label="Drag interval end b"
              aria-valuenow={Number(b.toFixed(2))}
            >
              <circle cx={bSx} cy={axisYSy} r={20} fill="transparent" />
              <circle
                cx={bSx}
                cy={axisYSy}
                r={8}
                fill="var(--math-handle-q)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.4}
              />
              <rect
                x={bSx - 12}
                y={axisYSy - 30}
                width={24}
                height={19}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={bSx}
                y={axisYSy - 17}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-secant)"
              >
                b
              </text>
            </g>

            {/* Draggable target height handle L */}
            <g
              onPointerDown={handlePointerDown('L')}
              style={{ cursor: dragging === 'L' ? 'grabbing' : 'ns-resize' }}
              role="slider"
              aria-label="Drag horizontal target height L"
              aria-valuenow={Number(targetL.toFixed(2))}
            >
              <rect x={0} y={lSy - 16} width={110} height={32} fill="transparent" />
              <rect
                x={12}
                y={lSy - 12}
                width={74}
                height={24}
                rx={6}
                fill="var(--math-tangent)"
                stroke="var(--math-handle-ring)"
                strokeWidth={1.8}
              />
              <text
                x={49}
                y={lSy + 4}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-handle-ring)"
              >
                L = {formatNum(targetL, 2)}
              </text>
            </g>

            {/* IVT status / violation banner */}
            {analysis.ivtViolation && (
              <g transform={`translate(${SVG_WIDTH - 292}, 16)`}>
                <rect
                  width={276}
                  height={50}
                  rx={8}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-tangent)"
                  strokeWidth={1.8}
                />
                <text
                  x={12}
                  y={21}
                  fontSize="12"
                  fontWeight="700"
                  fill="var(--math-tangent)"
                >
                  IVT Violated: continuity broken!
                </text>
                <text
                  x={12}
                  y={38}
                  fontSize="11"
                  fill="var(--text-secondary)"
                  fontFamily="var(--font-mono)"
                >
                  L is between f(a) &amp; f(b), yet c = ∅
                </text>
              </g>
            )}

            {analysis.ivtGuaranteed && (
              <g transform={`translate(${SVG_WIDTH - 266}, 16)`}>
                <rect
                  width={250}
                  height={46}
                  rx={8}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-area)"
                  strokeWidth={1.6}
                />
                <text
                  x={12}
                  y={20}
                  fontSize="12"
                  fontWeight="700"
                  fill="var(--math-area)"
                >
                  IVT Guaranteed: {analysis.crossings.length} crossing{analysis.crossings.length === 1 ? '' : 's'}
                </text>
                <text
                  x={12}
                  y={36}
                  fontSize="11"
                  fill="var(--text-secondary)"
                  fontFamily="var(--font-mono)"
                >
                  continuous on [a, b] ⇒ ∃ c ∈ (a, b)
                </text>
              </g>
            )}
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
              style={{
                background: 'repeating-linear-gradient(90deg, var(--math-tangent) 0 6px, transparent 6px 9px)',
              }}
            />
            Target line <MathTex tex={String.raw`y = L`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            Crossings <MathTex tex={String.raw`f(c) = L`} />
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Left endpoint a</span>
              <span className="mono-val">{formatNum(a, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-2.8}
              max={b - 0.25}
              step={0.05}
              value={a}
              onChange={(e) => setA(Number(e.target.value))}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Right endpoint b</span>
              <span className="mono-val">{formatNum(b, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={a + 0.25}
              max={3.3}
              step={0.05}
              value={b}
              onChange={(e) => setB(Number(e.target.value))}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Target height L</span>
              <span className="mono-val">{formatNum(targetL, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-2.2}
              max={3.7}
              step={0.02}
              value={targetL}
              onChange={(e) => setTargetL(Number(e.target.value))}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">No Jumping Over Target Heights</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Endpoint heights</span>
            <MathTex
              tex={String.raw`f(a) = ${formatNum(analysis.fa, 2)},\; f(b) = ${formatNum(analysis.fb, 2)}`}
            />
          </div>
          <div className="readout-row">
            <span>Continuous on [a, b]?</span>
            <span className="mono-val">{analysis.isContinuousOnInterval ? 'Yes' : 'No (break at 0.8)'}</span>
          </div>
          <div className="readout-row">
            <span>Solutions f(c) = L</span>
            <span className="mono-val">
              {analysis.crossings.length > 0
                ? analysis.crossings.map((c) => formatNum(c, 2)).join(', ')
                : 'None (0 crossings)'}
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

export default ContinuityIvtViz;
