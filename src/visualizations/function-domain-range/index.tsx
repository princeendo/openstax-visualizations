import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import {
  buildPolylinePath,
  clamp,
  createPlotTransform,
  formatNum,
} from '../shared/plot';
import {
  computeSweptRangeSegments,
  DOMAIN_RANGE_BOUNDS,
  evaluateVerticalProbe,
  getDomainIntervals,
  getRangeIntervals,
  getRelationPreset,
  RELATION_PRESETS,
  sampleRelationBranches,
  type RelationPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;
const PROBE_MIN = -4.0;
const PROBE_MAX = 4.0;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: RelationPresetId;
  xProbe: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'domain-cliff',
    title: '1. Domain cliff on √(x + 2)',
    description:
      'Start at x = −2.60 where √(x + 2) has no real output, then drag right past x = −2 to watch the curve and y-axis shadow suddenly appear.',
    preset: 'sqrt',
    xProbe: -2.6,
  },
  {
    id: 'asymptote-gap',
    title: '2. Asymptote gap on 1/(x − 0.5)',
    description:
      'Sweep across x = 0.5. Outputs plunge toward −∞ on the left, vanish at x = 0.5, and reappear from +∞ on the right—skipping y = 0 forever.',
    preset: 'reciprocal',
    xProbe: 0.5,
  },
  {
    id: 'break-vlt',
    title: '3. Break the vertical line test on x² + y² = 4',
    description:
      'Inside (−2, 2), one vertical line pierces the circle twice. Because a single input x produces two outputs ±y, a circle is not a function.',
    preset: 'circle',
    xProbe: 1.0,
  },
];

function snapProbeX(preset: RelationPresetId, rawX: number): number {
  const clamped = clamp(rawX, PROBE_MIN, PROBE_MAX);
  if (preset === 'reciprocal' && Math.abs(clamped - 0.5) < 0.05) {
    return 0.5;
  }
  if ((preset === 'sqrt' || preset === 'bounded' || preset === 'circle') && Math.abs(clamped + 2) < 0.05) {
    return -2;
  }
  if ((preset === 'bounded' || preset === 'circle') && Math.abs(clamped - 2) < 0.05) {
    return 2;
  }
  return clamped;
}

export function FunctionDomainRangeViz() {
  const [preset, setPreset] = useState<RelationPresetId>('sqrt');
  const [xProbe, setXProbe] = useState<number>(0.25);
  const [sweptY, setSweptY] = useState<number[]>(() =>
    evaluateVerticalProbe('sqrt', 0.25).yValues,
  );
  const [activePromptId, setActivePromptId] = useState<string>('domain-cliff');
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const svgRef = useRef<SVGSVGElement | null>(null);

  const transform = useMemo(
    () => createPlotTransform(DOMAIN_RANGE_BOUNDS, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const presetMeta = getRelationPreset(preset);
  const probe = evaluateVerticalProbe(preset, xProbe);
  const domainIntervals = useMemo(() => getDomainIntervals(preset), [preset]);
  const rangeIntervals = useMemo(() => getRangeIntervals(preset), [preset]);
  const sweptSegments = useMemo(
    () => computeSweptRangeSegments(preset, sweptY),
    [preset, sweptY],
  );

  const branchPaths = useMemo(() => {
    const branches = sampleRelationBranches(preset, DOMAIN_RANGE_BOUNDS, 180);
    return branches.map((pts) => buildPolylinePath(pts, transform));
  }, [preset, transform]);

  const updateProbe = (nextX: number, targetPreset: RelationPresetId = preset) => {
    const snapped = snapProbeX(targetPreset, nextX);
    setXProbe(snapped);
    const evalResult = evaluateVerticalProbe(targetPreset, snapped);
    if (evalResult.yValues.length > 0) {
      const clipped = evalResult.yValues.filter(
        (y) =>
          y >= DOMAIN_RANGE_BOUNDS.yMin - 0.5 &&
          y <= DOMAIN_RANGE_BOUNDS.yMax + 0.5,
      );
      if (clipped.length > 0) {
        setSweptY((prev) => [...prev.slice(-260), ...clipped]);
      }
    }
  };

  const selectPreset = (nextPreset: RelationPresetId, nextProbeX?: number) => {
    const meta = getRelationPreset(nextPreset);
    const targetX = nextProbeX ?? meta.defaultProbeX;
    setPreset(nextPreset);
    setXProbe(targetX);
    setSweptY(evaluateVerticalProbe(nextPreset, targetX).yValues);
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setActivePromptId(prompt.id);
    selectPreset(prompt.preset, prompt.xProbe);
  };

  const clientToWorldX = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return xProbe;
    const rect = svg.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH);
    return transform.toWorldX(sx);
  };

  const handleSvgPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);
    updateProbe(clientToWorldX(event.clientX));
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!isDragging) return;
    updateProbe(clientToWorldX(event.clientX));
  };

  const handleSvgPointerUp = () => {
    setIsDragging(false);
  };

  const axisXScreen = transform.toScreenX(0);
  const axisYScreen = transform.toScreenY(0);
  const probeSx = transform.toScreenX(xProbe);

  const probeStroke =
    probe.status === 'fails-vlt'
      ? 'var(--math-tangent)'
      : probe.status === 'outside-domain'
        ? 'var(--math-secant)'
        : 'var(--math-area)';

  const intuitionMessage = useMemo(() => {
    if (probe.status === 'fails-vlt') {
      return `At x = ${formatNum(xProbe)}, the vertical line hits TWO points (y = +${formatNum(probe.yValues[0])} and y = ${formatNum(probe.yValues[1])}). A function can only assign one output per input.`;
    }
    if (probe.status === 'outside-domain') {
      if (preset === 'sqrt') {
        return `At x = ${formatNum(xProbe)}, x + 2 = ${formatNum(xProbe + 2)} is negative, so √(x + 2) has no real output. You are outside the domain [−2, ∞).`;
      }
      if (preset === 'reciprocal') {
        return 'At x = 0.50, the denominator x − 0.5 equals zero. Division by zero leaves a vertical asymptote gap in the domain.';
      }
      return `At x = ${formatNum(xProbe)}, 4 − x² is negative, so the point lies outside the domain [−2, 2].`;
    }
    if (preset === 'circle' && probe.yValues.length === 1) {
      return 'Right at the tangent edge x = ±2 there is only 1 output (y = 0), but sliding slightly inward immediately produces 2 outputs—failing the vertical line test.';
    }
    return 'Drag anywhere across the canvas to sweep x through the domain. Watch each input project its y-shadow onto the vertical axis.';
  }, [probe, preset, xProbe]);

  const outsideReason = useMemo(() => {
    if (preset === 'sqrt') return 'x + 2 < 0 (negative under radical)';
    if (preset === 'reciprocal') return 'x = 0.50 causes division by 0';
    return '|x| > 2 makes 4 − x² < 0';
  }, [preset]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose a function or relation">
            {RELATION_PRESETS.map((item) => (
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
            onClick={() => {
              const cur = evaluateVerticalProbe(preset, xProbe).yValues;
              setSweptY(cur);
            }}
          >
            Clear y-shadow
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
            style={{ cursor: isDragging ? 'grabbing' : 'crosshair' }}
            aria-label="Interactive domain, range projection, and vertical line test graph"
          >
            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {/* Asymptotes for reciprocal */}
            {preset === 'reciprocal' && (
              <g>
                <line
                  x1={transform.toScreenX(0.5)}
                  y1={0}
                  x2={transform.toScreenX(0.5)}
                  y2={SVG_HEIGHT}
                  stroke="var(--math-secant)"
                  strokeWidth={1.5}
                  strokeDasharray="6 5"
                  opacity={0.75}
                />
                <line
                  x1={0}
                  y1={transform.toScreenY(0)}
                  x2={SVG_WIDTH}
                  y2={transform.toScreenY(0)}
                  stroke="var(--math-secant)"
                  strokeWidth={1.5}
                  strokeDasharray="6 5"
                  opacity={0.55}
                />
              </g>
            )}

            {/* Domain highlight along x-axis */}
            <g aria-label="Domain interval on x-axis">
              {domainIntervals.map((seg, idx) => {
                const x1 = transform.toScreenX(clamp(seg.min, DOMAIN_RANGE_BOUNDS.xMin, DOMAIN_RANGE_BOUNDS.xMax));
                const x2 = transform.toScreenX(clamp(seg.max, DOMAIN_RANGE_BOUNDS.xMin, DOMAIN_RANGE_BOUNDS.xMax));
                return (
                  <g key={`dom-${idx}`}>
                    <line
                      x1={x1}
                      y1={axisYScreen}
                      x2={x2}
                      y2={axisYScreen}
                      stroke="var(--math-area)"
                      strokeWidth={6}
                      strokeLinecap="round"
                      opacity={0.45}
                    />
                    {!seg.leftArrow && seg.min > DOMAIN_RANGE_BOUNDS.xMin && (
                      <circle
                        cx={x1}
                        cy={axisYScreen}
                        r={4.5}
                        fill={seg.minClosed ? 'var(--math-area)' : 'var(--math-canvas-bg)'}
                        stroke="var(--math-area)"
                        strokeWidth={2}
                      />
                    )}
                    {!seg.rightArrow && seg.max < DOMAIN_RANGE_BOUNDS.xMax && (
                      <circle
                        cx={x2}
                        cy={axisYScreen}
                        r={4.5}
                        fill={seg.maxClosed ? 'var(--math-area)' : 'var(--math-canvas-bg)'}
                        stroke="var(--math-area)"
                        strokeWidth={2}
                      />
                    )}
                  </g>
                );
              })}
            </g>

            {/* Theoretical range shadow (soft) + live swept range shadow (bright) on y-axis */}
            <g aria-label="Range shadow on y-axis">
              {rangeIntervals.map((seg, idx) => {
                const y1 = transform.toScreenY(clamp(seg.min, DOMAIN_RANGE_BOUNDS.yMin, DOMAIN_RANGE_BOUNDS.yMax));
                const y2 = transform.toScreenY(clamp(seg.max, DOMAIN_RANGE_BOUNDS.yMin, DOMAIN_RANGE_BOUNDS.yMax));
                return (
                  <g key={`rng-${idx}`}>
                    <line
                      x1={axisXScreen}
                      y1={y1}
                      x2={axisXScreen}
                      y2={y2}
                      stroke="var(--math-tangent)"
                      strokeWidth={7}
                      strokeLinecap="round"
                      opacity={0.2}
                    />
                    {!seg.leftArrow && seg.min > DOMAIN_RANGE_BOUNDS.yMin && (
                      <circle
                        cx={axisXScreen}
                        cy={y1}
                        r={4.5}
                        fill={seg.minClosed ? 'var(--math-tangent)' : 'var(--math-canvas-bg)'}
                        stroke="var(--math-tangent)"
                        strokeWidth={2}
                        opacity={0.75}
                      />
                    )}
                    {!seg.rightArrow && seg.max < DOMAIN_RANGE_BOUNDS.yMax && (
                      <circle
                        cx={axisXScreen}
                        cy={y2}
                        r={4.5}
                        fill={seg.maxClosed ? 'var(--math-tangent)' : 'var(--math-canvas-bg)'}
                        stroke="var(--math-tangent)"
                        strokeWidth={2}
                        opacity={0.75}
                      />
                    )}
                  </g>
                );
              })}

              {sweptSegments.map((seg, idx) => {
                const y1 = transform.toScreenY(clamp(seg.min, DOMAIN_RANGE_BOUNDS.yMin, DOMAIN_RANGE_BOUNDS.yMax));
                const y2 = transform.toScreenY(clamp(seg.max, DOMAIN_RANGE_BOUNDS.yMin, DOMAIN_RANGE_BOUNDS.yMax));
                return (
                  <line
                    key={`swept-${idx}`}
                    x1={axisXScreen}
                    y1={y1}
                    x2={axisXScreen}
                    y2={y2}
                    stroke="var(--math-tangent)"
                    strokeWidth={5}
                    strokeLinecap="round"
                    opacity={0.85}
                  />
                );
              })}
            </g>

            {/* Curve / Relation branches */}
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

            {/* Vertical test line at xProbe */}
            <line
              x1={probeSx}
              y1={0}
              x2={probeSx}
              y2={SVG_HEIGHT}
              stroke={probeStroke}
              strokeWidth={2.2}
              strokeDasharray={probe.status === 'outside-domain' ? '6 5' : undefined}
              opacity={0.88}
            />

            {/* Horizontal projection rays + y-axis shadow dots + curve intersection dots */}
            {probe.yValues.map((yVal, idx) => {
              const py = transform.toScreenY(yVal);
              const dotColor = probe.hitsMultiple ? 'var(--math-tangent)' : 'var(--math-area)';
              const inView = py >= -30 && py <= SVG_HEIGHT + 30;
              if (!inView) return null;
              return (
                <g key={`hit-${idx}`}>
                  <line
                    x1={probeSx}
                    y1={py}
                    x2={axisXScreen}
                    y2={py}
                    stroke={dotColor}
                    strokeWidth={1.7}
                    strokeDasharray="4 4"
                    opacity={0.85}
                  />
                  {/* Shadow dot on y-axis */}
                  <circle
                    cx={axisXScreen}
                    cy={py}
                    r={5.5}
                    fill="var(--math-tangent)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2}
                  />
                  {/* Intersection dot on curve */}
                  <circle
                    cx={probeSx}
                    cy={py}
                    r={7.5}
                    fill={dotColor}
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2.4}
                  />
                </g>
              );
            })}

            {/* Draggable xProbe handle on x-axis */}
            <g
              role="slider"
              aria-label="Drag x along the x-axis"
              aria-valuenow={Number(xProbe.toFixed(2))}
              style={{ cursor: isDragging ? 'grabbing' : 'grab' }}
            >
              <circle cx={probeSx} cy={axisYScreen} r={20} fill="transparent" />
              <circle
                cx={probeSx}
                cy={axisYScreen}
                r={8.5}
                fill={probe.status === 'fails-vlt' ? 'var(--math-tangent)' : 'var(--math-handle-p)'}
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
              />
              <rect
                x={clamp(probeSx - 34, 8, SVG_WIDTH - 76)}
                y={axisYScreen + 14}
                width={68}
                height={21}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={clamp(probeSx, 42, SVG_WIDTH - 42)}
                y={axisYScreen + 28}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="700"
                fill="var(--text-primary)"
                fontFamily="var(--font-mono)"
              >
                x = {formatNum(xProbe)}
              </text>
            </g>

            {/* Status callout on canvas */}
            {probe.status === 'fails-vlt' && (
              <g transform={`translate(${SVG_WIDTH - 270}, 18)`}>
                <rect
                  width={252}
                  height={50}
                  rx={8}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-tangent)"
                  strokeWidth={1.6}
                />
                <text
                  x={12}
                  y={21}
                  fontSize="12"
                  fontWeight="700"
                  fill="var(--math-tangent)"
                >
                  Fails Vertical Line Test!
                </text>
                <text
                  x={12}
                  y={38}
                  fontSize="11"
                  fill="var(--text-secondary)"
                  fontFamily="var(--font-mono)"
                >
                  2 outputs: y = ±{formatNum(Math.abs(probe.yValues[0]))}
                </text>
              </g>
            )}

            {probe.status === 'outside-domain' && (
              <g transform={`translate(${SVG_WIDTH - 266}, 18)`}>
                <rect
                  width={248}
                  height={50}
                  rx={8}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-secant)"
                  strokeWidth={1.6}
                />
                <text
                  x={12}
                  y={21}
                  fontSize="12"
                  fontWeight="700"
                  fill="var(--math-secant)"
                >
                  Outside Domain (no output)
                </text>
                <text
                  x={12}
                  y={38}
                  fontSize="11"
                  fill="var(--text-secondary)"
                  fontFamily="var(--font-mono)"
                >
                  {outsideReason}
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
            Domain (x-axis)
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Range shadow (y-axis)
          </span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: '1fr' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Vertical Test Line x</span>
              <span className="mono-val">{formatNum(xProbe)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={PROBE_MIN}
              max={PROBE_MAX}
              step={0.05}
              value={xProbe}
              onChange={(e) => updateProbe(Number(e.target.value))}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Inputs, Shadows &amp; the Vertical Line Test</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Domain</span>
            <MathTex tex={presetMeta.domainTex} />
          </div>
          <div className="readout-row">
            <span>Range</span>
            <MathTex tex={presetMeta.rangeTex} />
          </div>
          <div className="readout-row">
            <span>Probe output(s)</span>
            <span className="mono-val">
              {probe.yValues.length === 0
                ? 'undefined'
                : probe.yValues.map((y) => formatNum(y)).join(', ')}
            </span>
          </div>
          <div className="readout-row">
            <span>Function test</span>
            <span className="mono-val">
              {presetMeta.isFunction ? 'Passes (≤ 1 hit)' : 'Fails (2 hits)'}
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

export default FunctionDomainRangeViz;
