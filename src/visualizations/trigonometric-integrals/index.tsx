import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  TRIG_INTEGRAL_PRESETS,
  TRIG_INT_VIEWPORT,
  TWO_PI,
  evaluateTrigIntegralState,
  evaluateTrigIntegrand,
  getTrigIntegralPreset,
  sampleTrigIntegrand,
  type TrigIntegralPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: TrigIntegralPresetId;
  b: number;
  showRipple: boolean;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'sin2-half-rect',
    title: '1. Why ∫₀²ᵖ sin²(x) dx = π (half the rectangle!)',
    description:
      'sin²(x) = ½ − ½cos(2x) oscillates symmetrically around the dashed midline y = ½. Over [0, 2π], every crest above y = ½ fills a trough below it, leaving area ½ · 2π = π.',
    preset: 'sin-squared',
    b: TWO_PI,
    showRipple: true,
  },
  {
    id: 'sin3-peel-cancel',
    title: '2. Odd-power sin³(x) cancels to 0 over [0, 2π]',
    description:
      'Peeling one sin(x) gives (1 − cos²x)sin x, setting up u = cos x. The positive arch on [0, π] has area +4/3, while the negative arch on [π, 2π] has area −4/3—canceling cleanly to 0.',
    preset: 'sin-cubed',
    b: TWO_PI,
    showRipple: true,
  },
  {
    id: 'sin2cos2-eighth',
    title: '3. sin²(x)cos²(x) settles at 1/8',
    description:
      'Applying half-angle reduction twice turns sin²x cos²x into ⅛(1 − cos 4x): a 4×-speed ripple centered at y = ⅛ = 0.125. Over [0, 2π], its average height is ⅛ and total area is π/4.',
    preset: 'sin2-cos2',
    b: TWO_PI,
    showRipple: true,
  },
];

const PI_MARKERS = [
  { label: 'π/2', aria: 'Set b to pi over 2', val: Math.PI / 2 },
  { label: 'π', aria: 'Set b to pi', val: Math.PI },
  { label: '3π/2', aria: 'Set b to 3 pi over 2', val: (3 * Math.PI) / 2 },
  { label: '2π', aria: 'Set b to 2 pi', val: TWO_PI },
];

function buildSignedPolygons(
  preset: TrigIntegralPresetId,
  b: number,
  baseline: number,
  transform: ReturnType<typeof createPlotTransform>,
  steps = 220,
): { abovePoints: string; belowPoints: string } {
  if (b < 1e-4) return { abovePoints: '', belowPoints: '' };
  const syBase = transform.toScreenY(baseline);
  const sx0 = transform.toScreenX(0);
  const sxB = transform.toScreenX(b);

  const above: string[] = [`${sx0.toFixed(2)},${syBase.toFixed(2)}`];
  const below: string[] = [`${sx0.toFixed(2)},${syBase.toFixed(2)}`];

  for (let i = 0; i <= steps; i += 1) {
    const x = (i / steps) * b;
    const y = evaluateTrigIntegrand(preset, x);
    const sx = transform.toScreenX(x).toFixed(2);
    const syAbove = transform.toScreenY(Math.max(baseline, y)).toFixed(2);
    const syBelow = transform.toScreenY(Math.min(baseline, y)).toFixed(2);
    above.push(`${sx},${syAbove}`);
    below.push(`${sx},${syBelow}`);
  }

  above.push(`${sxB.toFixed(2)},${syBase.toFixed(2)}`);
  below.push(`${sxB.toFixed(2)},${syBase.toFixed(2)}`);
  return {
    abovePoints: above.join(' '),
    belowPoints: below.join(' '),
  };
}

export function TrigonometricIntegralsViz() {
  const [preset, setPreset] = useState<TrigIntegralPresetId>('sin-squared');
  const [b, setB] = useState<number>(TWO_PI);
  const [showRipple, setShowRipple] = useState<boolean>(true);
  const [activePromptId, setActivePromptId] = useState<string>('sin2-half-rect');
  const [dragging, setDragging] = useState<boolean>(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const meta = getTrigIntegralPreset(preset);

  const transform = useMemo(
    () => createPlotTransform(TRIG_INT_VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const evalRes = useMemo(() => evaluateTrigIntegralState(preset, b), [preset, b]);

  const fullCurvePath = useMemo(() => {
    const pts = sampleTrigIntegrand(preset, 0, TWO_PI, 260);
    return buildPolylinePath(pts, transform);
  }, [preset, transform]);

  const signedPolys = useMemo(
    () => buildSignedPolygons(preset, evalRes.b, 0, transform, 220),
    [preset, evalRes.b, transform],
  );

  const ripplePolys = useMemo(
    () =>
      meta.midline > 0
        ? buildSignedPolygons(preset, evalRes.b, meta.midline, transform, 220)
        : { abovePoints: '', belowPoints: '' },
    [preset, evalRes.b, meta.midline, transform],
  );

  const handleSelectPreset = (nextId: TrigIntegralPresetId) => {
    const nextMeta = getTrigIntegralPreset(nextId);
    setPreset(nextId);
    setB(nextMeta.defaultB);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setB(prompt.b);
    setShowRipple(prompt.showRipple);
    setActivePromptId(prompt.id);
  };

  const updateBFromClientX = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    const worldX = transform.toWorldX(sx);
    setB(clamp(worldX, 0, TWO_PI));
    setActivePromptId('');
  };

  const handlePointerDown = (event: React.PointerEvent<Element>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
    updateBFromClientX(event.clientX);
  };

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    updateBFromClientX(event.clientX);
  };

  const handlePointerUp = () => {
    setDragging(false);
  };

  const sx0 = transform.toScreenX(0);
  const sxB = transform.toScreenX(evalRes.b);
  const sx2Pi = transform.toScreenX(TWO_PI);
  const sy0 = transform.toScreenY(0);
  const syMid = transform.toScreenY(meta.midline);
  const syFx = transform.toScreenY(evalRes.fx);

  const activePrompt = DISCOVERY_PROMPTS.find((p) => p.id === activePromptId) ?? null;

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Integrand presets">
            {TRIG_INTEGRAL_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-label={p.label}
                className={`btn btn-sm ${preset === p.id ? 'is-selected' : ''}`}
                onClick={() => handleSelectPreset(p.id)}
              >
                <MathTex tex={p.shortTex} />
              </button>
            ))}
          </div>

          <button
            type="button"
            className={`btn btn-sm ${showRipple ? 'is-selected' : ''}`}
            onClick={() => setShowRipple((prev) => !prev)}
          >
            {showRipple ? 'Hide Midline Ripple' : 'Show Midline Ripple'}
          </button>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            role="img"
            aria-label="Trigonometric integral area and midline oscillation explorer"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ cursor: dragging ? 'grabbing' : 'crosshair' }}
          >
            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {/* Subtle pi-multiple vertical reference lines + bottom badges */}
            {PI_MARKERS.map((m) => {
              const sx = transform.toScreenX(m.val);
              return (
                <g key={m.label}>
                  <line
                    x1={sx}
                    y1={36}
                    x2={sx}
                    y2={SVG_HEIGHT - 40}
                    stroke="var(--math-grid-major)"
                    strokeWidth={1.2}
                    strokeDasharray="3 5"
                  />
                  <g transform={`translate(${sx}, ${SVG_HEIGHT - 22})`}>
                    <rect
                      x={-22}
                      y={-11}
                      width={44}
                      height={22}
                      rx={6}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-callout-border)"
                      strokeWidth={1}
                    />
                    <text
                      x={0}
                      y={4}
                      textAnchor="middle"
                      fill="var(--text-secondary)"
                      fontSize="11"
                      fontWeight="600"
                      fontFamily="var(--font-mono)"
                    >
                      {m.label}
                    </text>
                  </g>
                </g>
              );
            })}

            {/* Shaded signed area between y=0 and f(x) */}
            {signedPolys.abovePoints && (
              <polygon
                points={signedPolys.abovePoints}
                fill="var(--math-area)"
                fillOpacity={0.27}
              />
            )}
            {signedPolys.belowPoints && (
              <polygon
                points={signedPolys.belowPoints}
                fill="var(--math-tangent)"
                fillOpacity={0.24}
              />
            )}

            {/* Midline rectangle & ripple lobes around midline */}
            {showRipple && meta.midline > 0 && evalRes.b > 0.02 && (
              <g>
                <rect
                  x={sx0}
                  y={syMid}
                  width={Math.max(0, sxB - sx0)}
                  height={Math.max(0, sy0 - syMid)}
                  fill="none"
                  stroke="var(--math-tangent)"
                  strokeWidth={1.5}
                  strokeDasharray="5 4"
                />
                {ripplePolys.abovePoints && (
                  <polygon
                    points={ripplePolys.abovePoints}
                    fill="var(--math-delta-fill)"
                    stroke="var(--math-delta-stroke)"
                    strokeWidth={1}
                  />
                )}
                {ripplePolys.belowPoints && (
                  <polygon
                    points={ripplePolys.belowPoints}
                    fill="var(--math-delta-fill)"
                    stroke="var(--math-delta-stroke)"
                    strokeWidth={1}
                  />
                )}
              </g>
            )}

            {/* Dashed identity midline */}
            <line
              x1={sx0}
              y1={syMid}
              x2={sx2Pi}
              y2={syMid}
              stroke="var(--math-tangent)"
              strokeWidth={2}
              strokeDasharray="8 5"
            />
            <g transform={`translate(${sx2Pi - 46}, ${syMid - 18})`}>
              <rect
                x={-44}
                y={-12}
                width={88}
                height={24}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-tangent)"
                strokeWidth={1.1}
              />
              <text
                x={0}
                y={4}
                textAnchor="middle"
                fill="var(--math-tangent)"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                {`mid: ${meta.midlineLabel}`}
              </text>
            </g>

            {/* Full integrand curve */}
            <path
              d={fullCurvePath}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth="var(--math-curve-width)"
              style={{ filter: 'var(--math-glow)' }}
            />

            {/* Vertical bound line at x = b */}
            <line
              x1={sxB}
              y1={sy0}
              x2={sxB}
              y2={syFx}
              stroke="var(--math-handle-p)"
              strokeWidth={2}
              strokeDasharray="4 4"
            />

            {/* Top strategy badge */}
            <g transform="translate(48, 18)">
              <rect
                x={0}
                y={0}
                width={318}
                height={28}
                rx={8}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={14}
                y={18}
                fill="var(--text-primary)"
                fontSize="11.5"
                fontWeight="700"
                fontFamily="var(--font-sans)"
              >
                {meta.strategyLabel}
              </text>
            </g>

            {/* Live area pill */}
            <g transform={`translate(${SVG_WIDTH - 244}, 18)`}>
              <rect
                x={0}
                y={0}
                width={226}
                height={28}
                rx={8}
                fill="var(--math-callout-bg)"
                stroke="var(--math-area)"
                strokeWidth={1.2}
              />
              <text
                x={113}
                y={18}
                textAnchor="middle"
                fill="var(--text-primary)"
                fontSize="11.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                {`∫₀ᵇ f(x)dx = ${formatNum(evalRes.integral, 4)}`}
              </text>
            </g>

            {/* Draggable curve handle (b, f(b)) */}
            <g
              onPointerDown={handlePointerDown}
              style={{ cursor: dragging ? 'grabbing' : 'grab' }}
            >
              <circle cx={sxB} cy={syFx} r={19} fill="transparent" />
              <circle
                cx={sxB}
                cy={syFx}
                r={7.5}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
              />
            </g>

            {/* Draggable x-axis handle (b, 0) */}
            <g
              onPointerDown={handlePointerDown}
              style={{ cursor: dragging ? 'grabbing' : 'grab' }}
            >
              <circle cx={sxB} cy={sy0} r={19} fill="transparent" />
              <circle
                cx={sxB}
                cy={sy0}
                r={7}
                fill="var(--math-handle-q)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.2}
              />
              <g
                transform={`translate(${clamp(sxB, 58, SVG_WIDTH - 64)}, ${sy0 + 25})`}
              >
                <rect
                  x={-44}
                  y={-11}
                  width={88}
                  height={22}
                  rx={6}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-handle-q)"
                  strokeWidth={1.1}
                />
                <text
                  x={0}
                  y={4}
                  textAnchor="middle"
                  fill="var(--text-primary)"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  {`b = ${formatNum(evalRes.b, 2)}`}
                </text>
              </g>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Integrand <MathTex tex={meta.shortTex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            Positive area
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Midline / negative area
          </span>
          {showRipple && meta.midline > 0 && (
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
              Oscillation around midline
            </span>
          )}
        </div>

        <div className="viz-controls-row">
          <div className="control-field" style={{ gridColumn: 'span 2' }}>
            <div className="control-label-row">
              <span>Upper bound b ∈ [0, 2π]</span>
              <span className="mono-val">
                {formatNum(evalRes.b, 3)} rad ({formatNum(evalRes.b / Math.PI, 2)}π)
              </span>
            </div>
            <input
              type="range"
              className="range-slider"
              min={0}
              max={TWO_PI}
              step={0.01}
              value={evalRes.b}
              onChange={(e) => {
                setB(clamp(Number(e.target.value), 0, TWO_PI));
                setActivePromptId('');
              }}
            />
          </div>

          <div className="control-field">
            <div className="control-label-row">
              <span>Snap b to π-multiples</span>
            </div>
            <div className="zoom-presets">
              {PI_MARKERS.map((m) => (
                <button
                  key={m.label}
                  type="button"
                  aria-label={m.aria}
                  className={`btn btn-sm ${Math.abs(evalRes.b - m.val) < 0.03 ? 'is-selected' : ''}`}
                  onClick={() => {
                    setB(m.val);
                    setActivePromptId('');
                  }}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Power Reduction vs. Peeling</h2>

        <div className="math-readout-box">
          <div className="readout-row">
            <MathTex tex={meta.identityTex} />
          </div>
          <div className="readout-row">
            <MathTex tex={meta.antiderivTex} />
          </div>
          <div className="readout-row">
            <span>Exact integral</span>
            <span className="mono-val">{formatNum(evalRes.integral, 4)}</span>
          </div>
          <div className="readout-row">
            <span>Average value on [0, b]</span>
            <span className="mono-val">{formatNum(evalRes.averageValue, 4)}</span>
          </div>
          <div className="readout-row">
            <span>Midline rectangle (μ · b)</span>
            <span className="mono-val">{formatNum(evalRes.midlineRectArea, 4)}</span>
          </div>
          <div className="readout-row">
            <span>Net ripple residual</span>
            <span className="mono-val">{formatNum(evalRes.oscillationResidual, 4)}</span>
          </div>
        </div>

        <div className="insight-callout">
          {activePrompt ? (
            activePrompt.description
          ) : meta.id === 'sin-cubed' ? (
            <>
              <strong>Odd-power rule:</strong> keep one <MathTex tex="\sin x\,dx" /> to form{' '}
              <MathTex tex="-du" /> and convert the remaining even factor{' '}
              <MathTex tex="\sin^2 x = 1 - \cos^2 x" /> into polynomials in{' '}
              <MathTex tex="u = \cos x" />.
            </>
          ) : (
            <>
              <strong>Even-power rule:</strong> squaring a wave lifts it onto a positive average
              height <MathTex tex={`\\mu = ${meta.midline}`} />. The remaining cosine ripple
              integrates to zero over every full ripple period.
            </>
          )}
        </div>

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
      </aside>
    </div>
  );
}

export default TrigonometricIntegralsViz;
