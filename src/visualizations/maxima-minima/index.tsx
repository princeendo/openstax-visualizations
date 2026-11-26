import { useId, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  DOMAIN_MAX,
  DOMAIN_MIN,
  MAXIMA_PRESETS,
  MAXIMA_VIEWPORT,
  MIN_INTERVAL_SPAN,
  analyzeExtrema,
  getMaximaPreset,
  sampleMaximaCurve,
  type IntervalType,
  type MaximaPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: MaximaPresetId;
  a: number;
  b: number;
  intervalType: IntervalType;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'interior-wins',
    title: '1. Interior critical point wins',
    description:
      'On [−1.9, 1.8], both absolute extrema occur inside the interval at smooth critical points where f′(c) = 0.',
    preset: 'cubic',
    a: -1.9,
    b: 1.8,
    intervalType: 'closed',
  },
  {
    id: 'endpoint-steals',
    title: '2. Drag b rightward until endpoint steals the max',
    description:
      'Extending [−1.9, 2.6] lifts f(b) = 2.65 above the interior peak at c ≈ −1.10. Now the right endpoint owns the global max!',
    preset: 'cubic',
    a: -1.9,
    b: 2.6,
    intervalType: 'closed',
  },
  {
    id: 'open-breaks-evt',
    title: '3. Open interval (a, b) loses its maximum',
    description:
      'Removing the endpoints on (−1.9, 2.6) leaves a hollow circle at b = 2.6. Values climb arbitrarily close to 2.65 without ever attaining a maximum!',
    preset: 'cubic',
    a: -1.9,
    b: 2.6,
    intervalType: 'open',
  },
];

export function MaximaMinimaViz() {
  const uid = useId().replace(/:/g, '');
  const activeClipId = `mm-active-${uid}`;

  const [preset, setPreset] = useState<MaximaPresetId>('cubic');
  const [a, setA] = useState<number>(-1.9);
  const [b, setB] = useState<number>(1.8);
  const [intervalType, setIntervalType] = useState<IntervalType>('closed');
  const [dragging, setDragging] = useState<'a' | 'b' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('interior-wins');

  const svgRef = useRef<SVGSVGElement | null>(null);

  const transform = useMemo(
    () => createPlotTransform(MAXIMA_VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const presetMeta = getMaximaPreset(preset);
  const analysis = useMemo(
    () => analyzeExtrema(preset, a, b, intervalType),
    [preset, a, b, intervalType],
  );

  const curvePath = useMemo(() => {
    const pts = sampleMaximaCurve(preset, MAXIMA_VIEWPORT.xMin, MAXIMA_VIEWPORT.xMax, 260);
    return buildPolylinePath(pts, transform);
  }, [preset, transform]);

  const selectPreset = (nextPreset: MaximaPresetId) => {
    setPreset(nextPreset);
    if (nextPreset === 'quartic') {
      setA(-2.2);
      setB(2.2);
    } else if (nextPreset === 'corner') {
      setA(-1.4);
      setB(2.2);
    } else if (nextPreset === 'cusp') {
      setA(-1.8);
      setB(1.6);
    } else {
      setA(-1.9);
      setB(1.8);
    }
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setA(prompt.a);
    setB(prompt.b);
    setIntervalType(prompt.intervalType);
    setActivePromptId(prompt.id);
  };

  const clientToWorldX = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return 0;
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    return transform.toWorldX(sx);
  };

  const handlePointerDown =
    (which: 'a' | 'b') => (event: React.PointerEvent<SVGGElement>) => {
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(which);
      setActivePromptId('');
    };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const wx = clientToWorldX(event.clientX);
    if (dragging === 'a') {
      setA(clamp(wx, DOMAIN_MIN, analysis.b - MIN_INTERVAL_SPAN));
    } else if (dragging === 'b') {
      setB(clamp(wx, analysis.a + MIN_INTERVAL_SPAN, DOMAIN_MAX));
    }
  };

  const handleSvgPointerUp = () => setDragging(null);

  const aSx = transform.toScreenX(analysis.a);
  const bSx = transform.toScreenX(analysis.b);
  const faSy = transform.toScreenY(analysis.fa);
  const fbSy = transform.toScreenY(analysis.fb);
  const axisYSy = transform.toScreenY(0);

  const isMaxAtX = (xVal: number) =>
    analysis.maxLocations.some((m) => Math.abs(m.x - xVal) < 1e-4);
  const isMinAtX = (xVal: number) =>
    analysis.minLocations.some((m) => Math.abs(m.x - xVal) < 1e-4);

  const leftOpenMissingMax =
    intervalType === 'open' && analysis.missingMaxAt.includes('left');
  const rightOpenMissingMax =
    intervalType === 'open' && analysis.missingMaxAt.includes('right');
  const leftOpenMissingMin =
    intervalType === 'open' && analysis.missingMinAt.includes('left');
  const rightOpenMissingMin =
    intervalType === 'open' && analysis.missingMinAt.includes('right');

  const evtBannerText = useMemo(() => {
    if (!analysis.absMaxAttained && !analysis.absMinAttained) {
      return 'EVT Broken: no absolute max or min attained!';
    }
    if (!analysis.absMaxAttained) {
      return 'EVT Broken: no absolute maximum attained!';
    }
    if (!analysis.absMinAttained) {
      return 'EVT Broken: no absolute minimum attained!';
    }
    return '';
  }, [analysis.absMaxAttained, analysis.absMinAttained]);

  const insightMessage = useMemo(() => {
    if (analysis.evtBroken) {
      const missingParts = [];
      if (!analysis.absMaxAttained) missingParts.push('absolute maximum');
      if (!analysis.absMinAttained) missingParts.push('absolute minimum');
      return `Open interval (${formatNum(analysis.a)}, ${formatNum(analysis.b)}) excludes the extreme endpoint, so no ${missingParts.join(' or ')} is attained—breaking the Extreme Value Theorem!`;
    }
    const maxSource = analysis.maxLocations[0]?.source;
    const minSource = analysis.minLocations[0]?.source;
    if (maxSource !== 'critical' || minSource !== 'critical') {
      return `On closed [${formatNum(analysis.a)}, ${formatNum(analysis.b)}], EVT guarantees extrema—here an endpoint beats at least one interior critical point.`;
    }
    return `Every global extremum on [${formatNum(analysis.a)}, ${formatNum(analysis.b)}] occurs at an interior critical point (where f′ = 0 or DNE).`;
  }, [analysis]);

  const handlesClose = bSx - aSx < 92;

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose function preset">
            {MAXIMA_PRESETS.map((item) => (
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
              className={`btn btn-sm ${intervalType === 'closed' ? 'is-selected' : ''}`}
              onClick={() => {
                setIntervalType('closed');
                setActivePromptId('');
              }}
              aria-label="Use closed interval [a, b]"
            >
              Closed [a, b]
            </button>
            <button
              type="button"
              className={`btn btn-sm ${intervalType === 'open' ? 'is-selected' : ''}`}
              onClick={() => {
                setIntervalType('open');
                setActivePromptId('');
              }}
              aria-label="Use open interval (a, b)"
            >
              Open (a, b)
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
            aria-label="Interactive Critical Points and Extreme Value Theorem plot"
          >
            <defs>
              <clipPath id={activeClipId}>
                <rect x={aSx} y={0} width={Math.max(0, bSx - aSx)} height={SVG_HEIGHT} />
              </clipPath>
            </defs>

            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {/* Shaded active interval band */}
            <rect
              x={aSx}
              y={0}
              width={Math.max(0, bSx - aSx)}
              height={SVG_HEIGHT}
              fill="var(--math-delta-fill)"
            />

            {/* Interval boundary vertical lines */}
            <line
              x1={aSx}
              y1={0}
              x2={aSx}
              y2={SVG_HEIGHT}
              stroke="var(--math-delta-stroke)"
              strokeWidth={1.6}
              strokeDasharray={intervalType === 'open' ? '5 5' : 'none'}
            />
            <line
              x1={bSx}
              y1={0}
              x2={bSx}
              y2={SVG_HEIGHT}
              stroke="var(--math-delta-stroke)"
              strokeWidth={1.6}
              strokeDasharray={intervalType === 'open' ? '5 5' : 'none'}
            />

            {/* Full curve faded outside active interval */}
            <path
              d={curvePath}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth={2}
              opacity={0.28}
            />

            {/* Bright curve inside active interval */}
            <g clipPath={`url(#${activeClipId})`}>
              <path
                d={curvePath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth="var(--math-curve-width)"
                strokeLinecap="round"
                style={{ filter: 'var(--math-glow)' }}
              />
            </g>

            {/* Unattained sup/inf dashed horizontal reference lines when EVT breaks */}
            {!analysis.absMaxAttained && (
              <line
                x1={aSx}
                y1={transform.toScreenY(analysis.supValue)}
                x2={bSx}
                y2={transform.toScreenY(analysis.supValue)}
                stroke="var(--math-tangent)"
                strokeWidth={1.6}
                strokeDasharray="6 4"
                opacity={0.75}
              />
            )}
            {!analysis.absMinAttained && (
              <line
                x1={aSx}
                y1={transform.toScreenY(analysis.infValue)}
                x2={bSx}
                y2={transform.toScreenY(analysis.infValue)}
                stroke="var(--math-area)"
                strokeWidth={1.6}
                strokeDasharray="6 4"
                opacity={0.75}
              />
            )}

            {/* Critical points (outside shown subtly, interior marked prominently) */}
            {analysis.allCriticals.map((cp) => {
              const cx = transform.toScreenX(cp.x);
              const cy = transform.toScreenY(cp.y);
              if (!cp.inInterval) {
                return (
                  <circle
                    key={`cp-out-${cp.x}`}
                    cx={cx}
                    cy={cy}
                    r={4}
                    fill="var(--math-canvas-bg)"
                    stroke="var(--math-axis)"
                    strokeWidth={1.4}
                    opacity={0.55}
                  />
                );
              }
              const isMax = isMaxAtX(cp.x);
              const isMin = isMinAtX(cp.x);
              const color = isMax
                ? 'var(--math-tangent)'
                : isMin
                  ? 'var(--math-area)'
                  : 'var(--math-secant)';

              return (
                <g key={`cp-in-${cp.x}`}>
                  {/* Horizontal tangent bar if f'(c) = 0, or cusp/corner diamond if DNE */}
                  {cp.kind === 'zero' ? (
                    <line
                      x1={cx - 24}
                      y1={cy}
                      x2={cx + 24}
                      y2={cy}
                      stroke={color}
                      strokeWidth={2.3}
                      strokeLinecap="round"
                    />
                  ) : (
                    <polygon
                      points={`${cx},${cy - 10} ${cx + 9},${cy} ${cx},${cy + 10} ${cx - 9},${cy}`}
                      fill="none"
                      stroke={color}
                      strokeWidth={2}
                    />
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isMax || isMin ? 7.5 : 5.5}
                    fill={color}
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2.2}
                  />
                  {/* Label tag for critical point */}
                  {!isMax && !isMin && (
                    <g transform={`translate(${clamp(cx - 51, 12, SVG_WIDTH - 114)}, ${clamp(cy + 14, 16, SVG_HEIGHT - 30)})`}>
                      <rect
                        width={102}
                        height={20}
                        rx={5}
                        fill="var(--math-callout-bg)"
                        stroke="var(--math-secant)"
                        strokeWidth={1}
                      />
                      <text
                        x={51}
                        y={14}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="700"
                        fontFamily="var(--font-mono)"
                        fill="var(--math-secant)"
                      >
                        crit ({formatNum(cp.x, 2)})
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Endpoint dots (solid when closed, hollow when open) */}
            {[
              {
                key: 'left',
                x: analysis.a,
                sx: aSx,
                sy: faSy,
                missingMax: leftOpenMissingMax,
                missingMin: leftOpenMissingMin,
              },
              {
                key: 'right',
                x: analysis.b,
                sx: bSx,
                sy: fbSy,
                missingMax: rightOpenMissingMax,
                missingMin: rightOpenMissingMin,
              },
            ].map((ep) => {
              const isMax = isMaxAtX(ep.x);
              const isMin = isMinAtX(ep.x);
              const strokeCol =
                isMax || ep.missingMax
                  ? 'var(--math-tangent)'
                  : isMin || ep.missingMin
                    ? 'var(--math-area)'
                    : 'var(--math-curve)';
              return (
                <g key={ep.key}>
                  <circle
                    cx={ep.sx}
                    cy={ep.sy}
                    r={isMax || isMin || ep.missingMax || ep.missingMin ? 7.5 : 6}
                    fill={
                      intervalType === 'closed' ? strokeCol : 'var(--math-canvas-bg)'
                    }
                    stroke={intervalType === 'closed' ? 'var(--math-handle-ring)' : strokeCol}
                    strokeWidth={2.6}
                  />
                  {(ep.missingMax || ep.missingMin) && (
                    <g
                      transform={`translate(${clamp(ep.sx - 71, 10, SVG_WIDTH - 152)}, ${clamp(ep.sy + (ep.missingMax ? -34 : 14), 12, SVG_HEIGHT - 32)})`}
                    >
                      <rect
                        width={142}
                        height={22}
                        rx={5}
                        fill="var(--math-callout-bg)"
                        stroke={ep.missingMax ? 'var(--math-tangent)' : 'var(--math-area)'}
                        strokeWidth={1.2}
                      />
                      <text
                        x={71}
                        y={15}
                        textAnchor="middle"
                        fontSize="10.5"
                        fontWeight="700"
                        fontFamily="var(--font-mono)"
                        fill={ep.missingMax ? 'var(--math-tangent)' : 'var(--math-area)'}
                      >
                        {ep.missingMax ? 'sup not attained!' : 'inf not attained!'}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Attained ABS MAX badges */}
            {analysis.maxLocations.map((loc, idx) => {
              const sx = transform.toScreenX(loc.x);
              const sy = transform.toScreenY(loc.y);
              return (
                <g
                  key={`absmax-${idx}`}
                  transform={`translate(${clamp(sx - 54, 10, SVG_WIDTH - 118)}, ${clamp(sy - 36, 12, SVG_HEIGHT - 32)})`}
                >
                  <rect
                    width={108}
                    height={22}
                    rx={5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-tangent)"
                    strokeWidth={1.4}
                  />
                  <text
                    x={54}
                    y={15}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                    fill="var(--math-tangent)"
                  >
                    MAX = {formatNum(loc.y, 2)}
                  </text>
                </g>
              );
            })}

            {/* Attained ABS MIN badges */}
            {analysis.minLocations.map((loc, idx) => {
              const sx = transform.toScreenX(loc.x);
              const sy = transform.toScreenY(loc.y);
              return (
                <g
                  key={`absmin-${idx}`}
                  transform={`translate(${clamp(sx - 54, 10, SVG_WIDTH - 118)}, ${clamp(sy + 14, 12, SVG_HEIGHT - 32)})`}
                >
                  <rect
                    width={108}
                    height={22}
                    rx={5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-area)"
                    strokeWidth={1.4}
                  />
                  <text
                    x={54}
                    y={15}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                    fill="var(--math-area)"
                  >
                    MIN = {formatNum(loc.y, 2)}
                  </text>
                </g>
              );
            })}

            {/* Draggable endpoint handles on x-axis */}
            <g onPointerDown={handlePointerDown('a')} style={{ cursor: 'ew-resize' }}>
              <circle cx={aSx} cy={axisYSy} r={22} fill="transparent" />
              <circle
                cx={aSx}
                cy={axisYSy}
                r={8.5}
                fill={intervalType === 'closed' ? 'var(--math-handle-p)' : 'var(--math-canvas-bg)'}
                stroke={intervalType === 'closed' ? 'var(--math-handle-ring)' : 'var(--math-handle-p)'}
                strokeWidth={2.6}
              />
              <g
                transform={`translate(${clamp(handlesClose ? aSx - 84 : aSx - 39, 8, SVG_WIDTH - 88)}, ${axisYSy + 16})`}
              >
                <rect
                  width={78}
                  height={22}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-handle-p)"
                  strokeWidth={1.1}
                />
                <text
                  x={39}
                  y={15}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--text-primary)"
                >
                  a={formatNum(analysis.a, 2)}
                </text>
              </g>
            </g>

            <g onPointerDown={handlePointerDown('b')} style={{ cursor: 'ew-resize' }}>
              <circle cx={bSx} cy={axisYSy} r={22} fill="transparent" />
              <circle
                cx={bSx}
                cy={axisYSy}
                r={8.5}
                fill={intervalType === 'closed' ? 'var(--math-handle-q)' : 'var(--math-canvas-bg)'}
                stroke={intervalType === 'closed' ? 'var(--math-handle-ring)' : 'var(--math-handle-q)'}
                strokeWidth={2.6}
              />
              <g
                transform={`translate(${clamp(handlesClose ? bSx + 6 : bSx - 39, 8, SVG_WIDTH - 88)}, ${axisYSy + 16})`}
              >
                <rect
                  width={78}
                  height={22}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-handle-q)"
                  strokeWidth={1.1}
                />
                <text
                  x={39}
                  y={15}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--text-primary)"
                >
                  b={formatNum(analysis.b, 2)}
                </text>
              </g>
            </g>

            {/* EVT Status Banner in top-right */}
            {analysis.evtBroken ? (
              <g transform={`translate(${SVG_WIDTH - 374}, 14)`}>
                <rect
                  width={360}
                  height={48}
                  rx={8}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-tangent)"
                  strokeWidth={1.8}
                />
                <text x={14} y={20} fontSize="12" fontWeight="700" fill="var(--math-tangent)">
                  {evtBannerText}
                </text>
                <text
                  x={14}
                  y={37}
                  fontSize="11"
                  fontFamily="var(--font-mono)"
                  fill="var(--text-secondary)"
                >
                  Open ({formatNum(analysis.a)}, {formatNum(analysis.b)}) excludes endpoint
                </text>
              </g>
            ) : (
              <g transform={`translate(${SVG_WIDTH - 284}, 14)`}>
                <rect
                  width={270}
                  height={46}
                  rx={8}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-area)"
                  strokeWidth={1.5}
                />
                <text x={14} y={20} fontSize="12" fontWeight="700" fill="var(--math-area)">
                  {intervalType === 'closed'
                    ? 'EVT Guaranteed on [a, b]'
                    : 'Both Extrema Attained Inside (a, b)'}
                </text>
                <text
                  x={14}
                  y={36}
                  fontSize="11"
                  fontFamily="var(--font-mono)"
                  fill="var(--text-secondary)"
                >
                  Max {formatNum(analysis.supValue, 2)} · Min {formatNum(analysis.infValue, 2)}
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
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Absolute Max
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            Absolute Min
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            Critical points (<MathTex tex={String.raw`f'=0\text{ or DNE}`} />)
          </span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Left endpoint a</span>
              <span className="mono-val">{formatNum(analysis.a, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={DOMAIN_MIN}
              max={analysis.b - MIN_INTERVAL_SPAN}
              step={0.05}
              value={analysis.a}
              onChange={(e) => {
                setA(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Right endpoint b</span>
              <span className="mono-val">{formatNum(analysis.b, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={analysis.a + MIN_INTERVAL_SPAN}
              max={DOMAIN_MAX}
              step={0.05}
              value={analysis.b}
              onChange={(e) => {
                setB(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Critical Points &amp; Closed Endpoints Compete</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Active interval</span>
            <span className="mono-val">
              {intervalType === 'closed' ? '[' : '('}
              {formatNum(analysis.a, 2)}, {formatNum(analysis.b, 2)}
              {intervalType === 'closed' ? ']' : ')'}
            </span>
          </div>
          <div className="readout-row">
            <span>Interior critical pts</span>
            <span className="mono-val">
              {analysis.interiorCriticals.length > 0
                ? analysis.interiorCriticals.map((c) => formatNum(c.x, 2)).join(', ')
                : 'None in (a, b)'}
            </span>
          </div>
          <div className="readout-row">
            <span>Absolute Max</span>
            <span className="mono-val">
              {analysis.absMaxAttained
                ? `${formatNum(analysis.supValue, 2)} at x = ${analysis.maxLocations
                    .map((l) => formatNum(l.x, 2))
                    .join(', ')}`
                : `None (sup ≈ ${formatNum(analysis.supValue, 2)})`}
            </span>
          </div>
          <div className="readout-row">
            <span>Absolute Min</span>
            <span className="mono-val">
              {analysis.absMinAttained
                ? `${formatNum(analysis.infValue, 2)} at x = ${analysis.minLocations
                    .map((l) => formatNum(l.x, 2))
                    .join(', ')}`
                : `None (inf ≈ ${formatNum(analysis.infValue, 2)})`}
            </span>
          </div>
        </div>

        <div className="insight-callout">{insightMessage}</div>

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

export default MaximaMinimaViz;
