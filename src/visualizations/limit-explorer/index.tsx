import { useEffect, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  ANCHOR_X,
  LIMIT_PRESETS,
  LIMIT_VIEWPORT,
  evaluateLimitFunction,
  getLimitPreset,
  getLimitSummary,
  sampleLimitBranches,
  type LimitPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: LimitPresetId;
  xLeft: number;
  xRight: number;
  dotY: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'move-dot',
    title: '1. Move the dot away from the hole',
    description:
      'Drag the blue dot f(1) up and down, then press Approach x → 1. Both probes converge to 2 regardless of where f(1) sits.',
    preset: 'hole',
    xLeft: 0.25,
    xRight: 1.75,
    dotY: 3.5,
  },
  {
    id: 'jump-disagree',
    title: '2. Left & right disagree on a jump',
    description:
      'Slide both probes close to x = 1. The left height locks onto 1.3 while the right height approaches 2.8—so the two-sided limit does not exist.',
    preset: 'jump',
    xLeft: 0.45,
    xRight: 1.55,
    dotY: 2.05,
  },
  {
    id: 'blow-up',
    title: '3. Unbounded blow-up at a vertical asymptote',
    description:
      'Approach x = 1 on 0.6/(x − 1) + 1. Left values plunge toward −∞ while right values soar toward +∞.',
    preset: 'asymptote',
    xLeft: 0.6,
    xRight: 1.4,
    dotY: 2.0,
  },
];

function formatLimitVal(val: number | '-inf' | '+inf'): string {
  if (val === '-inf') return String.raw`-\infty`;
  if (val === '+inf') return String.raw`+\infty`;
  return formatNum(val, 2);
}

export function LimitExplorerViz() {
  const [preset, setPreset] = useState<LimitPresetId>('hole');
  const [xLeft, setXLeft] = useState<number>(0.25);
  const [xRight, setXRight] = useState<number>(1.75);
  const [dotY, setDotY] = useState<number>(3.5);
  const [activePromptId, setActivePromptId] = useState<string>('move-dot');
  const [dragging, setDragging] = useState<'left' | 'right' | 'dot' | null>(null);
  const [isAnimating, setIsAnimating] = useState<boolean>(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const animRef = useRef<number | null>(null);

  const transform = useMemo(
    () => createPlotTransform(LIMIT_VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const presetMeta = getLimitPreset(preset);
  const summary = getLimitSummary(preset, dotY);

  const yLeft = evaluateLimitFunction(preset, xLeft, dotY);
  const yRight = evaluateLimitFunction(preset, xRight, dotY);

  const branches = useMemo(() => sampleLimitBranches(preset), [preset]);
  const leftPath = useMemo(
    () => buildPolylinePath(branches.leftPoints, transform),
    [branches.leftPoints, transform],
  );
  const rightPath = useMemo(
    () => buildPolylinePath(branches.rightPoints, transform),
    [branches.rightPoints, transform],
  );

  useEffect(() => {
    return () => {
      if (animRef.current !== null) cancelAnimationFrame(animRef.current);
    };
  }, []);

  const stopAnimation = () => {
    if (animRef.current !== null) {
      cancelAnimationFrame(animRef.current);
      animRef.current = null;
    }
    setIsAnimating(false);
  };

  const handleAnimateApproach = () => {
    stopAnimation();
    const startLeft = ANCHOR_X - xLeft < 0.05 ? 0.25 : xLeft;
    const startRight = xRight - ANCHOR_X < 0.05 ? 1.75 : xRight;
    const targetLeft = ANCHOR_X - 0.008;
    const targetRight = ANCHOR_X + 0.008;
    const durationMs = 1500;
    const startTime = performance.now();
    setIsAnimating(true);

    const tick = (now: number) => {
      const t = clamp((now - startTime) / durationMs, 0, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      setXLeft(startLeft + (targetLeft - startLeft) * eased);
      setXRight(startRight + (targetRight - startRight) * eased);
      if (t < 1) {
        animRef.current = requestAnimationFrame(tick);
      } else {
        animRef.current = null;
        setIsAnimating(false);
      }
    };

    animRef.current = requestAnimationFrame(tick);
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    stopAnimation();
    setPreset(prompt.preset);
    setXLeft(prompt.xLeft);
    setXRight(prompt.xRight);
    setDotY(prompt.dotY);
    setActivePromptId(prompt.id);
  };

  const clientToWorld = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { wx: ANCHOR_X, wy: 2 };
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    const sy = ((clientY - rect.top) / rect.height) * SVG_HEIGHT;
    return {
      wx: transform.toWorldX(sx),
      wy: transform.toWorldY(sy),
    };
  };

  const handlePointerDown =
    (which: 'left' | 'right' | 'dot') => (event: React.PointerEvent<SVGGElement>) => {
      event.stopPropagation();
      stopAnimation();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(which);
    };

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const { wx, wy } = clientToWorld(event.clientX, event.clientY);
    if (dragging === 'left') {
      setXLeft(clamp(wx, LIMIT_VIEWPORT.xMin + 0.15, ANCHOR_X - 0.01));
    } else if (dragging === 'right') {
      setXRight(clamp(wx, ANCHOR_X + 0.01, LIMIT_VIEWPORT.xMax - 0.15));
    } else if (dragging === 'dot') {
      setDotY(clamp(wy, LIMIT_VIEWPORT.yMin + 0.2, LIMIT_VIEWPORT.yMax - 0.2));
    }
  };

  const handlePointerUp = () => setDragging(null);

  const anchorSx = transform.toScreenX(ANCHOR_X);
  const axisXSx = transform.toScreenX(0);
  const axisYSy = transform.toScreenY(0);

  const leftProbeSx = transform.toScreenX(xLeft);
  const leftProbeSy =
    yLeft !== null ? clamp(transform.toScreenY(yLeft), -40, SVG_HEIGHT + 40) : null;
  const rightProbeSx = transform.toScreenX(xRight);
  const rightProbeSy =
    yRight !== null ? clamp(transform.toScreenY(yRight), -40, SVG_HEIGHT + 40) : null;

  const leftOnCanvas =
    yLeft !== null && yLeft >= LIMIT_VIEWPORT.yMin && yLeft <= LIMIT_VIEWPORT.yMax;
  const rightOnCanvas =
    yRight !== null && yRight >= LIMIT_VIEWPORT.yMin && yRight <= LIMIT_VIEWPORT.yMax;

  const intuitionMessage = useMemo(() => {
    if (preset === 'hole') {
      if (summary.isContinuousAtAnchor) {
        return 'You plugged the hole! Now f(1) matches the limit 2, making the function continuous at x = 1.';
      }
      return `Even though f(1) = ${formatNum(dotY)}, the left and right probes both close in on 2.00. The limit ignores the dot at x = 1.`;
    }
    if (preset === 'jump') {
      return 'No matter how close x⁻ and x⁺ get to 1, the left heights stay near 1.30 while right heights stay near 2.80. Disagreement means no limit.';
    }
    if (preset === 'asymptote') {
      return 'Near the vertical asymptote x = 1, f(x) grows without bound in opposite directions—no finite limit exists.';
    }
    return 'On a smooth continuous curve, left approach, right approach, and the dot f(1) all agree at 2.00.';
  }, [preset, dotY, summary.isContinuousAtAnchor]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose a discontinuity type">
            {LIMIT_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${preset === item.id ? 'is-selected' : ''}`}
                onClick={() => {
                  stopAnimation();
                  setPreset(item.id);
                }}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={handleAnimateApproach}
              disabled={isAnimating}
            >
              {isAnimating ? 'Approaching x = 1…' : 'Approach x → 1'}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                stopAnimation();
                setXLeft(0.25);
                setXRight(1.75);
                setDotY(3.5);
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
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            aria-label="Interactive two-sided limit and discontinuity explorer"
          >
            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {/* Vertical guide / asymptote at x = a = 1 */}
            <line
              x1={anchorSx}
              y1={0}
              x2={anchorSx}
              y2={SVG_HEIGHT}
              stroke={preset === 'asymptote' ? 'var(--math-tangent)' : 'var(--math-axis)'}
              strokeWidth={preset === 'asymptote' ? 2 : 1.3}
              strokeDasharray="6 5"
              opacity={0.75}
            />
            <text
              x={anchorSx + 6}
              y={22}
              fontSize="12"
              fontWeight="700"
              fontFamily="var(--font-mono)"
              fill={preset === 'asymptote' ? 'var(--math-tangent)' : 'var(--text-muted)'}
            >
              x = 1
            </text>

            {/* Left & Right curve branches */}
            <path
              d={leftPath}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth="var(--math-curve-width)"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ filter: 'var(--math-glow)' }}
            />
            <path
              d={rightPath}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth="var(--math-curve-width)"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ filter: 'var(--math-glow)' }}
            />

            {/* Dashed projections to axes for left probe */}
            {leftProbeSy !== null && leftOnCanvas && (
              <g>
                <line
                  x1={leftProbeSx}
                  y1={leftProbeSy}
                  x2={axisXSx}
                  y2={leftProbeSy}
                  stroke="var(--math-area)"
                  strokeWidth={1.6}
                  strokeDasharray="5 4"
                />
                <line
                  x1={leftProbeSx}
                  y1={leftProbeSy}
                  x2={leftProbeSx}
                  y2={axisYSy}
                  stroke="var(--math-area)"
                  strokeWidth={1.3}
                  strokeDasharray="3 4"
                  opacity={0.7}
                />
                <circle cx={axisXSx} cy={leftProbeSy} r={4.5} fill="var(--math-area)" />
                <text
                  x={axisXSx - 8}
                  y={leftProbeSy + 4}
                  textAnchor="end"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-area)"
                >
                  {formatNum(yLeft!, 2)}
                </text>
              </g>
            )}

            {/* Dashed projections to axes for right probe */}
            {rightProbeSy !== null && rightOnCanvas && (
              <g>
                <line
                  x1={rightProbeSx}
                  y1={rightProbeSy}
                  x2={axisXSx}
                  y2={rightProbeSy}
                  stroke="var(--math-secant)"
                  strokeWidth={1.6}
                  strokeDasharray="5 4"
                />
                <line
                  x1={rightProbeSx}
                  y1={rightProbeSy}
                  x2={rightProbeSx}
                  y2={axisYSy}
                  stroke="var(--math-secant)"
                  strokeWidth={1.3}
                  strokeDasharray="3 4"
                  opacity={0.7}
                />
                <circle cx={axisXSx} cy={rightProbeSy} r={4.5} fill="var(--math-secant)" />
                <text
                  x={axisXSx - 8}
                  y={rightProbeSy - 6}
                  textAnchor="end"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-secant)"
                >
                  {formatNum(yRight!, 2)}
                </text>
              </g>
            )}

            {/* Open circles at x = 1 */}
            {summary.openCircles.map((cy) => (
              <circle
                key={`hole-${cy}`}
                cx={anchorSx}
                cy={transform.toScreenY(cy)}
                r={6.5}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-curve)"
                strokeWidth={2.6}
              />
            ))}

            {/* Continuous point at x = 1 for smooth preset */}
            {preset === 'oscillate' && (
              <circle
                cx={anchorSx}
                cy={transform.toScreenY(2)}
                r={6.5}
                fill="var(--math-curve)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
              />
            )}

            {/* Draggable value dot (1, dotY) on hole & jump */}
            {summary.hasDraggableDot && (
              <g
                onPointerDown={handlePointerDown('dot')}
                style={{ cursor: dragging === 'dot' ? 'grabbing' : 'ns-resize' }}
                role="slider"
                aria-label="Drag function value f(1) vertically"
                aria-valuenow={Number(dotY.toFixed(2))}
              >
                <circle cx={anchorSx} cy={transform.toScreenY(dotY)} r={22} fill="transparent" />
                <circle
                  cx={anchorSx}
                  cy={transform.toScreenY(dotY)}
                  r={8.5}
                  fill="var(--math-handle-p)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2.5}
                />
                <rect
                  x={anchorSx + 12}
                  y={transform.toScreenY(dotY) - 11}
                  width={84}
                  height={22}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-callout-border)"
                  strokeWidth={1}
                />
                <text
                  x={anchorSx + 54}
                  y={transform.toScreenY(dotY) + 4}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-handle-p)"
                >
                  f(1)={formatNum(dotY, 2)}
                </text>
              </g>
            )}

            {/* Draggable Left Probe x^- */}
            {leftProbeSy !== null && (
              <g
                onPointerDown={handlePointerDown('left')}
                style={{ cursor: dragging === 'left' ? 'grabbing' : 'grab' }}
                role="slider"
                aria-label="Drag left probe x minus"
                aria-valuenow={Number(xLeft.toFixed(2))}
              >
                <circle
                  cx={leftProbeSx}
                  cy={clamp(leftProbeSy, 16, SVG_HEIGHT - 16)}
                  r={20}
                  fill="transparent"
                />
                <circle
                  cx={leftProbeSx}
                  cy={clamp(leftProbeSy, 16, SVG_HEIGHT - 16)}
                  r={8}
                  fill="var(--math-area)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2.5}
                />
                <rect
                  x={leftProbeSx - 34}
                  y={clamp(leftProbeSy, 28, SVG_HEIGHT - 16) - 27}
                  width={26}
                  height={19}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-callout-border)"
                  strokeWidth={1}
                />
                <text
                  x={leftProbeSx - 21}
                  y={clamp(leftProbeSy, 28, SVG_HEIGHT - 16) - 14}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-area)"
                >
                  x⁻
                </text>
              </g>
            )}

            {/* Draggable Right Probe x^+ */}
            {rightProbeSy !== null && (
              <g
                onPointerDown={handlePointerDown('right')}
                style={{ cursor: dragging === 'right' ? 'grabbing' : 'grab' }}
                role="slider"
                aria-label="Drag right probe x plus"
                aria-valuenow={Number(xRight.toFixed(2))}
              >
                <circle
                  cx={rightProbeSx}
                  cy={clamp(rightProbeSy, 16, SVG_HEIGHT - 16)}
                  r={20}
                  fill="transparent"
                />
                <circle
                  cx={rightProbeSx}
                  cy={clamp(rightProbeSy, 16, SVG_HEIGHT - 16)}
                  r={8}
                  fill="var(--math-handle-q)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2.5}
                />
                <rect
                  x={rightProbeSx + 10}
                  y={clamp(rightProbeSy, 28, SVG_HEIGHT - 16) - 27}
                  width={26}
                  height={19}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-callout-border)"
                  strokeWidth={1}
                />
                <text
                  x={rightProbeSx + 23}
                  y={clamp(rightProbeSy, 28, SVG_HEIGHT - 16) - 14}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-secant)"
                >
                  x⁺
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
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            Left probe <MathTex tex={String.raw`x^- \to 1^-`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-handle-q)' }} />
            Right probe <MathTex tex={String.raw`x^+ \to 1^+`} />
          </span>
          {summary.hasDraggableDot && (
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: 'var(--math-handle-p)' }} />
              Value dot <MathTex tex={String.raw`f(1)`} />
            </span>
          )}
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Left probe x⁻ (&lt; 1)</span>
              <span className="mono-val">{formatNum(xLeft, 3)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-2.3}
              max={0.99}
              step={0.01}
              value={xLeft}
              onChange={(e) => {
                stopAnimation();
                setXLeft(Number(e.target.value));
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Right probe x⁺ (&gt; 1)</span>
              <span className="mono-val">{formatNum(xRight, 3)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={1.01}
              max={4.3}
              step={0.01}
              value={xRight}
              onChange={(e) => {
                stopAnimation();
                setXRight(Number(e.target.value));
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Dot height f(1)</span>
              <span className="mono-val">
                {summary.hasDraggableDot ? formatNum(dotY, 2) : summary.functionValue !== null ? formatNum(summary.functionValue, 2) : 'Undefined'}
              </span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-1.2}
              max={4.5}
              step={0.05}
              disabled={!summary.hasDraggableDot}
              value={dotY}
              onChange={(e) => setDotY(Number(e.target.value))}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Limits Care About Approach, Not the Dot</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Left approach</span>
            <MathTex
              tex={String.raw`f(${formatNum(xLeft, 2)}) = ${yLeft !== null ? formatNum(yLeft, 2) : String.raw`\text{undef}`}\;\;(\to ${formatLimitVal(summary.leftLimit)})`}
            />
          </div>
          <div className="readout-row">
            <span>Right approach</span>
            <MathTex
              tex={String.raw`f(${formatNum(xRight, 2)}) = ${yRight !== null ? formatNum(yRight, 2) : String.raw`\text{undef}`}\;\;(\to ${formatLimitVal(summary.rightLimit)})`}
            />
          </div>
          <div className="readout-row">
            <span>Two-sided limit</span>
            <MathTex
              tex={
                summary.limitExists && summary.limitValue !== null
                  ? String.raw`\lim_{x\to 1} f(x) = ${formatNum(summary.limitValue, 2)}`
                  : String.raw`\lim_{x\to 1} f(x)\text{ DNE}`
              }
            />
          </div>
          <div className="readout-row">
            <span>Function value</span>
            <MathTex
              tex={
                summary.functionValue !== null
                  ? String.raw`f(1) = ${formatNum(summary.functionValue, 2)}`
                  : String.raw`f(1)\text{ undefined}`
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

export default LimitExplorerViz;
