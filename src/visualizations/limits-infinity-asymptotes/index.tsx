import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  INFINITY_PRESETS,
  analyzeInfinityProbe,
  computeInfinityViewport,
  evaluateAsymptote,
  getInfinityPreset,
  sampleInfinityBranches,
  type InfinityPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: InfinityPresetId;
  xSpan: number;
  xProbe: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'dominant-powers',
    title: '1. Zoom out to ±60: highest powers dominate',
    description:
      'Near 0 the rational curve dips to −2.5 and even crosses y = 2 at x = 4/3. Zoom out to ±60 to watch those lower-degree bumps vanish onto y = 2.',
    preset: 'horizontal',
    xSpan: 60,
    xProbe: 45,
  },
  {
    id: 'slant-asymptote',
    title: '2. Slant asymptote when deg(num) = deg(den) + 1',
    description:
      'Long division turns (x² + x − 2)/(x − 1.5) into x + 2.5 + 1.75/(x − 1.5). Away from the pole x = 1.5, the remainder fades to 0.',
    preset: 'slant',
    xSpan: 20,
    xProbe: 14,
  },
  {
    id: 'two-infinities',
    title: '3. Two different infinities on arctan(x)',
    description:
      'Unlike rational functions, arctan(x) approaches −π/2 as x → −∞ and +π/2 as x → +∞. Drag x₀ from negative to positive!',
    preset: 'arctan',
    xSpan: 20,
    xProbe: -15,
  },
];

function avoidPole(preset: InfinityPresetId, x: number): number {
  const pole = getInfinityPreset(preset).verticalAsymptoteX;
  if (pole === null) return x;
  if (Math.abs(x - pole) < 0.25) {
    return x >= pole ? pole + 0.25 : pole - 0.25;
  }
  return x;
}

export function LimitsInfinityAsymptotesViz() {
  const [preset, setPreset] = useState<InfinityPresetId>('horizontal');
  const [xSpan, setXSpan] = useState<number>(6);
  const [xProbe, setXProbe] = useState<number>(3.6);
  const [activePromptId, setActivePromptId] = useState<string>('');
  const [dragging, setDragging] = useState<boolean>(false);

  const svgRef = useRef<SVGSVGElement | null>(null);

  const presetMeta = getInfinityPreset(preset);
  const viewport = useMemo(() => computeInfinityViewport(preset, xSpan), [preset, xSpan]);
  const transform = useMemo(
    () => createPlotTransform(viewport, SVG_WIDTH, SVG_HEIGHT),
    [viewport],
  );

  const maxProbe = xSpan * 0.94;
  const safeProbe = useMemo(
    () => avoidPole(preset, clamp(xProbe, -maxProbe, maxProbe)),
    [preset, xProbe, maxProbe],
  );

  const probe = useMemo(
    () => analyzeInfinityProbe(preset, safeProbe),
    [preset, safeProbe],
  );

  const branches = useMemo(
    () => sampleInfinityBranches(preset, viewport, 680),
    [preset, viewport],
  );
  const branchPaths = useMemo(
    () => branches.map((pts) => buildPolylinePath(pts, transform, SVG_HEIGHT * 1.4)),
    [branches, transform],
  );

  const handleSpanChange = (nextSpan: number) => {
    const safeSpan = clamp(nextSpan, 6, 60);
    setXSpan(safeSpan);
    setXProbe((prev) => avoidPole(preset, clamp(prev, -safeSpan * 0.94, safeSpan * 0.94)));
    setActivePromptId('');
  };

  const handlePresetChange = (nextPreset: InfinityPresetId) => {
    setPreset(nextPreset);
    setActivePromptId('');
    if (nextPreset === 'slant') {
      setXSpan(10);
      setXProbe(6.5);
    } else if (nextPreset === 'arctan') {
      setXSpan(12);
      setXProbe(-8.0);
    } else if (nextPreset === 'damped') {
      setXSpan(20);
      setXProbe(12.0);
    } else {
      setXSpan(6);
      setXProbe(3.6);
    }
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setXSpan(prompt.xSpan);
    setXProbe(prompt.xProbe);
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
    setXProbe(avoidPole(preset, clamp(wx, -maxProbe, maxProbe)));
  };

  const handleSvgPointerUp = () => setDragging(false);

  const probeSx = transform.toScreenX(safeProbe);
  const axisYSy = clamp(transform.toScreenY(0), 26, SVG_HEIGHT - 30);
  const fxSy = probe.fx !== null ? transform.toScreenY(probe.fx) : axisYSy;
  const lxSy = transform.toScreenY(probe.lx);

  const decimals = probe.error !== null && probe.error < 0.05 ? 3 : 2;

  const intuitionMessage = useMemo(() => {
    if (preset === 'arctan') {
      const side = safeProbe >= 0 ? '+∞' : '−∞';
      const target = safeProbe >= 0 ? '+π/2' : '−π/2';
      return `On the ${safeProbe >= 0 ? 'right' : 'left'} side (x → ${side}), arctan(x) settles toward ${target}. Currently |f(x₀) − L| = ${formatNum(probe.error ?? 0, 3)}.`;
    }
    if (preset === 'damped') {
      return `Notice how f(x) crosses y = 1.2 repeatedly! An asymptote does not forbid crossing—it only requires |f(x) − 1.2| → 0 as |x| → ∞.`;
    }
    if (preset === 'slant') {
      return `At x₀ = ${formatNum(safeProbe, 1)}, the remainder 1.75 / (x₀ − 1.5) is just ${formatNum(probe.error ?? 0, 3)}, locking the curve onto the slant line y = x + 2.5.`;
    }
    if (xSpan >= 40) {
      return `Zoomed out to ±${xSpan}, the +3x − 2 and +1 terms barely matter compared to 2x² / x², pinning f(x) tightly to y = 2.`;
    }
    return `Near the origin, lower-degree terms create bumps (and even cross y = 2 at x = 4/3). Zoom out to ±60 to watch those transients fade away.`;
  }, [preset, safeProbe, probe.error, xSpan]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose end-behavior preset">
            {INFINITY_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${preset === item.id ? 'is-selected' : ''}`}
                onClick={() => handlePresetChange(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setPreset('horizontal');
              setXSpan(6);
              setXProbe(3.6);
              setActivePromptId('');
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
            aria-label="Interactive Limits at Infinity and Asymptotes graph"
          >
            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {/* Vertical asymptote if present */}
            {presetMeta.verticalAsymptoteX !== null && (
              <g>
                <line
                  x1={transform.toScreenX(presetMeta.verticalAsymptoteX)}
                  y1={0}
                  x2={transform.toScreenX(presetMeta.verticalAsymptoteX)}
                  y2={SVG_HEIGHT}
                  stroke="var(--math-secant)"
                  strokeWidth={2}
                  strokeDasharray="6 5"
                />
                <rect
                  x={transform.toScreenX(presetMeta.verticalAsymptoteX) + 8}
                  y={14}
                  width={106}
                  height={22}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-secant)"
                  strokeWidth={1.2}
                />
                <text
                  x={transform.toScreenX(presetMeta.verticalAsymptoteX) + 61}
                  y={29}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-secant)"
                >
                  VA: x = {presetMeta.verticalAsymptoteX}
                </text>
              </g>
            )}

            {/* Dashed horizontal / slant asymptote(s) */}
            {preset === 'arctan' ? (
              <g>
                <line
                  x1={0}
                  y1={transform.toScreenY(Math.PI / 2)}
                  x2={SVG_WIDTH}
                  y2={transform.toScreenY(Math.PI / 2)}
                  stroke="var(--math-tangent)"
                  strokeWidth={2.2}
                  strokeDasharray="8 5"
                />
                <line
                  x1={0}
                  y1={transform.toScreenY(-Math.PI / 2)}
                  x2={SVG_WIDTH}
                  y2={transform.toScreenY(-Math.PI / 2)}
                  stroke="var(--math-tangent)"
                  strokeWidth={2.2}
                  strokeDasharray="8 5"
                />
                <rect
                  x={SVG_WIDTH - 164}
                  y={transform.toScreenY(Math.PI / 2) - 28}
                  width={150}
                  height={22}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-tangent)"
                  strokeWidth={1.2}
                />
                <text
                  x={SVG_WIDTH - 89}
                  y={transform.toScreenY(Math.PI / 2) - 13}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-tangent)"
                >
                  y = +π/2 (x → +∞)
                </text>
                <rect
                  x={14}
                  y={transform.toScreenY(-Math.PI / 2) + 8}
                  width={150}
                  height={22}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-tangent)"
                  strokeWidth={1.2}
                />
                <text
                  x={89}
                  y={transform.toScreenY(-Math.PI / 2) + 23}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-tangent)"
                >
                  y = −π/2 (x → −∞)
                </text>
              </g>
            ) : (
              <g>
                <line
                  x1={transform.toScreenX(viewport.xMin)}
                  y1={transform.toScreenY(evaluateAsymptote(preset, viewport.xMin))}
                  x2={transform.toScreenX(viewport.xMax)}
                  y2={transform.toScreenY(evaluateAsymptote(preset, viewport.xMax))}
                  stroke="var(--math-tangent)"
                  strokeWidth={2.2}
                  strokeDasharray="8 5"
                />
                <rect
                  x={14}
                  y={
                    preset === 'slant'
                      ? SVG_HEIGHT - 38
                      : clamp(
                          transform.toScreenY(evaluateAsymptote(preset, 0)) - 28,
                          14,
                          SVG_HEIGHT - 36,
                        )
                  }
                  width={156}
                  height={22}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-tangent)"
                  strokeWidth={1.2}
                />
                <text
                  x={92}
                  y={
                    preset === 'slant'
                      ? SVG_HEIGHT - 23
                      : clamp(
                          transform.toScreenY(evaluateAsymptote(preset, 0)) - 13,
                          29,
                          SVG_HEIGHT - 21,
                        )
                  }
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-tangent)"
                >
                  {preset === 'horizontal'
                    ? 'Asymptote: y = 2'
                    : preset === 'slant'
                      ? 'Slant: y = x + 2.5'
                      : 'Asymptote: y = 1.2'}
                </text>
              </g>
            )}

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

            {/* Probe vertical guide and |f(x) - L(x)| gap segment */}
            <line
              x1={probeSx}
              y1={axisYSy}
              x2={probeSx}
              y2={fxSy}
              stroke="var(--math-delta-stroke)"
              strokeWidth={1.3}
              strokeDasharray="4 4"
            />
            {probe.fx !== null && (
              <g>
                <line
                  x1={probeSx}
                  y1={fxSy}
                  x2={probeSx}
                  y2={lxSy}
                  stroke="var(--math-secant)"
                  strokeWidth={3.4}
                  strokeLinecap="round"
                />
                <circle cx={probeSx} cy={lxSy} r={5} fill="var(--math-tangent)" />
                <circle
                  cx={probeSx}
                  cy={fxSy}
                  r={6.5}
                  fill="var(--math-handle-p)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
              </g>
            )}

            {/* Draggable probe handle on x-axis */}
            <g
              onPointerDown={handlePointerDown}
              style={{ cursor: dragging ? 'grabbing' : 'ew-resize' }}
              role="slider"
              aria-label="Drag probe x0 horizontally"
              aria-valuenow={Number(safeProbe.toFixed(2))}
            >
              <circle cx={probeSx} cy={axisYSy} r={22} fill="transparent" />
              <circle
                cx={probeSx}
                cy={axisYSy}
                r={8.5}
                fill="var(--math-handle-q)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
              />
              <rect
                x={clamp(probeSx - 40, 8, SVG_WIDTH - 88)}
                y={axisYSy + 12}
                width={80}
                height={20}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={clamp(probeSx, 48, SVG_WIDTH - 48)}
                y={axisYSy + 26}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-secant)"
              >
                x₀={formatNum(safeProbe, 1)}
              </text>
            </g>

            {/* Top-right live error badge */}
            {probe.error !== null && (
              <g>
                <rect
                  x={14}
                  y={14}
                  width={220}
                  height={30}
                  rx={8}
                  fill="var(--math-callout-bg)"
                  stroke={probe.error < 0.05 ? 'var(--math-area)' : 'var(--math-callout-border)'}
                  strokeWidth={1.5}
                />
                <text
                  x={124}
                  y={33}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill={probe.error < 0.05 ? 'var(--math-area)' : 'var(--text-primary)'}
                >
                  |f(x₀) − L(x₀)| = {formatNum(probe.error, decimals)}
                </text>
              </g>
            )}
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={presetMeta.tex} />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                background:
                  'repeating-linear-gradient(90deg, var(--math-tangent) 0 6px, transparent 6px 10px)',
              }}
            />
            <span>Asymptote L(x)</span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            <span>Gap |f(x₀) − L(x₀)|</span>
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Probe x₀</span>
              <span className="mono-val">{formatNum(safeProbe, 1)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-maxProbe}
              max={maxProbe}
              step={Math.max(0.1, xSpan / 140)}
              value={safeProbe}
              onChange={(e) => {
                setXProbe(avoidPole(preset, Number(e.target.value)));
                setActivePromptId('');
              }}
            />
          </label>

          <div className="control-field" style={{ gridColumn: 'span 2' }}>
            <div className="control-label-row">
              <span>Horizontal Window (±xSpan)</span>
              <span className="mono-val">±{xSpan}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={6}
              max={60}
              step={1}
              value={xSpan}
              onChange={(e) => handleSpanChange(Number(e.target.value))}
            />
            <div className="zoom-presets">
              {[6, 20, 60].map((span) => (
                <button
                  key={span}
                  type="button"
                  className={`btn btn-sm ${xSpan === span ? 'is-selected' : ''}`}
                  onClick={() => handleSpanChange(span)}
                >
                  ±{span}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">End Behavior &amp; Asymptotes</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Dominant form</span>
            <MathTex tex={presetMeta.dominantTex} />
          </div>
          <div className="readout-row">
            <span>Limit behavior</span>
            <MathTex tex={presetMeta.asymptoteTex} />
          </div>
          <div className="readout-row">
            <span>Value f(x₀)</span>
            <span className="mono-val">
              {probe.fx === null ? 'undefined' : formatNum(probe.fx, 3)}
            </span>
          </div>
          <div className="readout-row">
            <span>Asymptote L(x₀)</span>
            <span className="mono-val">{formatNum(probe.lx, 3)}</span>
          </div>
          <div className="readout-row">
            <span>Gap |f(x₀) − L(x₀)|</span>
            <span
              className="mono-val"
              style={{
                color:
                  probe.error !== null && probe.error < 0.05
                    ? 'var(--math-area)'
                    : 'var(--text-primary)',
                fontWeight: 700,
              }}
            >
              {probe.error === null ? '—' : formatNum(probe.error, 4)}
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

export default LimitsInfinityAsymptotesViz;
