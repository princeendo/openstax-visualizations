import { useId, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  LHOPITAL_PRESETS,
  clampProbeForZoom,
  evaluateLhopital,
  getLhopitalPreset,
  getZoomBounds,
  sampleLhopitalCurves,
  type LhopitalPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: LhopitalPresetId;
  zoom: number;
  xProbe: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'zoom-sin',
    title: '1. Zoom 25× into sin(2x)/x to see two straight lines',
    description:
      'At 25× zoom around (0, 0), sin(2x) becomes indistinguishable from its tangent 2x. Comparing the vertical bars at x shows f(x) stays almost exactly 2× as tall as g(x).',
    preset: 'sin-over-x',
    zoom: 25,
    xProbe: 0.05,
  },
  {
    id: 'second-order-flat',
    title: '2. Second-order (1 − cos x)/x²: both tangents flat!',
    description:
      'Here f′(0) = 0 and g′(0) = 0—both dashed tangent lines lie flat on y = 0, giving 0/0 again! Differentiating once more compares their curvatures f″(0)/g″(0) = 1/2.',
    preset: 'second-order',
    zoom: 6,
    xProbe: 0.18,
  },
  {
    id: 'ln-ratio',
    title: '3. Compare ln(1 + 3x) against 2x near zero',
    description:
      'At x = 0.08 under 12× zoom, ln(1 + 3x) hugs its tangent 3x, so the bar height ratio f(x)/g(x) locks tightly onto 3/2 = 1.5.',
    preset: 'ln-over-x',
    zoom: 12,
    xProbe: 0.08,
  },
];

const ZOOM_QUICK_STOPS = [1, 5, 15, 25, 30];

export function LhopitalsRuleViz() {
  const uid = useId().replace(/:/g, '');
  const clipId = `lh-clip-${uid}`;

  const [presetId, setPresetId] = useState<LhopitalPresetId>('sin-over-x');
  const [zoom, setZoom] = useState<number>(getLhopitalPreset('sin-over-x').defaultZoom);
  const [xProbe, setXProbe] = useState<number>(getLhopitalPreset('sin-over-x').defaultProbe);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const meta = getLhopitalPreset(presetId);
  const safeProbe = clampProbeForZoom(presetId, xProbe, zoom);
  const bounds = useMemo(() => getZoomBounds(zoom), [zoom]);
  const transform = useMemo(() => createPlotTransform(bounds, SVG_WIDTH, SVG_HEIGHT), [bounds]);
  const evaluation = useMemo(
    () => evaluateLhopital(presetId, safeProbe),
    [presetId, safeProbe],
  );

  const { fPath, gPath } = useMemo(() => {
    const { fPts, gPts } = sampleLhopitalCurves(presetId, bounds.xMin, bounds.xMax, 220);
    return {
      fPath: buildPolylinePath(fPts, transform),
      gPath: buildPolylinePath(gPts, transform),
    };
  }, [presetId, bounds.xMin, bounds.xMax, transform]);

  const handleZoomChange = (nextZoom: number) => {
    const z = clamp(nextZoom, 1, 30);
    setZoom(z);
    setXProbe((prev) => clampProbeForZoom(presetId, prev, z));
    setActivePromptId('');
  };

  const handleSelectPreset = (nextId: LhopitalPresetId) => {
    const nextMeta = getLhopitalPreset(nextId);
    setPresetId(nextId);
    setZoom(nextMeta.defaultZoom);
    setXProbe(nextMeta.defaultProbe);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPresetId(prompt.preset);
    setZoom(prompt.zoom);
    setXProbe(prompt.xProbe);
    setActivePromptId(prompt.id);
  };

  const clientToWorldX = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return safeProbe;
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    return transform.toWorldX(sx);
  };

  const handlePointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);
    setActivePromptId('');
    setXProbe(clampProbeForZoom(presetId, clientToWorldX(event.clientX), zoom));
  };

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!isDragging) return;
    setXProbe(clampProbeForZoom(presetId, clientToWorldX(event.clientX), zoom));
  };

  const handlePointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    if (isDragging) {
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore if already released
      }
    }
    setIsDragging(false);
  };

  const originSx = transform.toScreenX(0);
  const originSy = transform.toScreenY(0);
  const probeSx = transform.toScreenX(evaluation.x);
  const fProbeSy = evaluation.isDomainValid ? transform.toScreenY(evaluation.fx) : originSy;
  const gProbeSy = transform.toScreenY(evaluation.gx);

  // Tangent lines at 0 across viewport
  const fTanLeftSy = transform.toScreenY(meta.fPrime0 * bounds.xMin);
  const fTanRightSy = transform.toScreenY(meta.fPrime0 * bounds.xMax);
  const gTanLeftSy = transform.toScreenY(meta.gPrime0 * bounds.xMin);
  const gTanRightSy = transform.toScreenY(meta.gPrime0 * bounds.xMax);

  const probeMin = Math.max(bounds.xMin * 0.86, meta.minDomainX);
  const probeMax = bounds.xMax * 0.86;
  const probeStep = Math.max(0.0005, (probeMax - probeMin) / 220);

  // Offset comparison bars cleanly around probeSx
  const barOffset = 5;
  const fBarX = probeSx - barOffset;
  const gBarX = probeSx + barOffset;

  // Non-overlapping floating labels for f(x) and g(x)
  const fLabelOnLeft = evaluation.x >= 0;
  const fPillX = clamp(
    fLabelOnLeft ? probeSx - 146 : probeSx + 18,
    12,
    SVG_WIDTH - 142,
  );
  const gPillX = clamp(
    fLabelOnLeft ? probeSx + 18 : probeSx - 146,
    12,
    SVG_WIDTH - 142,
  );
  const fPillY = clamp(fProbeSy - 13, 52, SVG_HEIGHT - 44);
  const gPillY = clamp(
    Math.abs(gProbeSy - fPillY) < 28 && Math.abs(fPillX - gPillX) < 120
      ? fPillY + 30
      : gProbeSy - 13,
    52,
    SVG_HEIGHT - 44,
  );

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="0/0 indeterminate form presets">
            {LHOPITAL_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-label={`Preset ${p.label}`}
                className={`btn btn-sm ${presetId === p.id ? 'is-selected' : ''}`}
                onClick={() => handleSelectPreset(p.id)}
              >
                <MathTex tex={p.shortTex} />
              </button>
            ))}
          </div>

          <span className="mono-val">Zoom: {formatNum(zoom, 1)}×</span>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            role="img"
            aria-label="Local linearity zoom comparing numerator f(x) and denominator g(x) around 0/0"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            <defs>
              <clipPath id={clipId}>
                <rect x={0} y={0} width={SVG_WIDTH} height={SVG_HEIGHT} />
              </clipPath>
            </defs>

            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            <g clipPath={`url(#${clipId})`}>
              {/* Tangent lines at x = 0 */}
              <line
                x1={0}
                y1={fTanLeftSy}
                x2={SVG_WIDTH}
                y2={fTanRightSy}
                stroke="var(--math-curve)"
                strokeWidth={1.8}
                strokeDasharray="6 5"
                opacity={0.55}
              />
              <line
                x1={0}
                y1={gTanLeftSy}
                x2={SVG_WIDTH}
                y2={gTanRightSy}
                stroke="var(--math-area)"
                strokeWidth={1.8}
                strokeDasharray="6 5"
                opacity={0.55}
              />

              {/* Curve g(x) */}
              <path
                d={gPath}
                fill="none"
                stroke="var(--math-area)"
                strokeWidth={2.6}
              />

              {/* Curve f(x) */}
              <path
                d={fPath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth="var(--math-curve-width)"
                style={{ filter: 'var(--math-glow)' }}
              />

              {/* Vertical guide at xProbe */}
              <line
                x1={probeSx}
                y1={0}
                x2={probeSx}
                y2={SVG_HEIGHT}
                stroke="var(--math-grid-major)"
                strokeWidth={1.2}
                strokeDasharray="4 4"
              />

              {/* Vertical comparison bars at xProbe */}
              {evaluation.isDomainValid && (
                <line
                  x1={fBarX}
                  y1={originSy}
                  x2={fBarX}
                  y2={fProbeSy}
                  stroke="var(--math-curve)"
                  strokeWidth={6}
                  strokeLinecap="round"
                  opacity={0.82}
                />
              )}
              <line
                x1={gBarX}
                y1={originSy}
                x2={gBarX}
                y2={gProbeSy}
                stroke="var(--math-area)"
                strokeWidth={6}
                strokeLinecap="round"
                opacity={0.82}
              />

              {/* Endpoints on f(x) and g(x) */}
              {evaluation.isDomainValid && (
                <circle
                  cx={fBarX}
                  cy={fProbeSy}
                  r={5.5}
                  fill="var(--math-curve)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
              )}
              <circle
                cx={gBarX}
                cy={gProbeSy}
                r={5.5}
                fill="var(--math-area)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
              />

              {/* 0/0 hollow hole at (0, 0) */}
              <circle
                cx={originSx}
                cy={originSy}
                r={6.5}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-tangent)"
                strokeWidth={2.4}
              />

              {/* Draggable xProbe handle on x-axis */}
              <circle
                cx={probeSx}
                cy={originSy}
                r={8.5}
                fill="var(--math-handle-q)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
                style={{ cursor: 'ew-resize' }}
              />

              {/* Floating f(x) height pill */}
              {evaluation.isDomainValid && (
                <g>
                  <rect
                    x={fPillX}
                    y={fPillY}
                    width={130}
                    height={24}
                    rx={6}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-curve)"
                  />
                  <text
                    x={fPillX + 65}
                    y={fPillY + 16}
                    textAnchor="middle"
                    fill="var(--math-curve)"
                    fontSize="11.5"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                  >
                    {`f(x) = ${formatNum(evaluation.fx, 4)}`}
                  </text>
                </g>
              )}

              {/* Floating g(x) height pill */}
              <g>
                <rect
                  x={gPillX}
                  y={gPillY}
                  width={130}
                  height={24}
                  rx={6}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-area)"
                />
                <text
                  x={gPillX + 65}
                  y={gPillY + 16}
                  textAnchor="middle"
                  fill="var(--math-area)"
                  fontSize="11.5"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  {`g(x) = ${formatNum(evaluation.gx, 4)}`}
                </text>
              </g>

              {/* Top-left live ratio readout badge */}
              <rect
                x={14}
                y={14}
                width={318}
                height={30}
                rx={7}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
              />
              <text
                x={26}
                y={33}
                fill="var(--text-primary)"
                fontSize="12.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                {`f(x)/g(x) = ${formatNum(evaluation.ratio, 4)}   (limit = ${formatNum(
                  evaluation.exactLimit,
                  2,
                )})`}
              </text>

              {/* Second-order alert pill when both tangents are flat */}
              {meta.lhopitalOrder === 2 && (
                <g>
                  <rect
                    x={SVG_WIDTH - 318}
                    y={14}
                    width={304}
                    height={28}
                    rx={7}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-tangent)"
                  />
                  <text
                    x={SVG_WIDTH - 166}
                    y={32}
                    textAnchor="middle"
                    fill="var(--math-tangent)"
                    fontSize="11.5"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                  >
                    f'(0) = g'(0) = 0 → use f''(0)/g''(0)
                  </text>
                </g>
              )}
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Numerator <MathTex tex="f(x)" /> (dashed: <MathTex tex="f'(0)x" />)
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            Denominator <MathTex tex="g(x)" /> (dashed: <MathTex tex="g'(0)x" />)
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-handle-q)' }} />
            Probe <MathTex tex="x \neq 0" /> (drag on canvas)
          </span>
        </div>

        <div className="viz-controls-row">
          <div className="control-field" style={{ gridColumn: 'span 2' }}>
            <div className="control-label-row">
              <label htmlFor="lh-zoom-slider">Zoom around (0, 0)</label>
              <span className="mono-val">{formatNum(zoom, 1)}×</span>
            </div>
            <input
              id="lh-zoom-slider"
              className="range-slider"
              type="range"
              min={1}
              max={30}
              step={0.5}
              value={zoom}
              onChange={(e) => handleZoomChange(Number(e.target.value))}
            />
            <div className="zoom-presets">
              {ZOOM_QUICK_STOPS.map((zStop) => (
                <button
                  key={zStop}
                  type="button"
                  className={`btn btn-sm ${Math.abs(zoom - zStop) < 0.25 ? 'is-selected' : ''}`}
                  onClick={() => handleZoomChange(zStop)}
                >
                  {zStop}×
                </button>
              ))}
            </div>
          </div>

          <div className="control-field">
            <div className="control-label-row">
              <label htmlFor="lh-probe-slider">
                Probe <MathTex tex="x" />
              </label>
              <span className="mono-val">{formatNum(evaluation.x, 4)}</span>
            </div>
            <input
              id="lh-probe-slider"
              className="range-slider"
              type="range"
              min={probeMin}
              max={probeMax}
              step={probeStep}
              value={evaluation.x}
              onChange={(e) => {
                setXProbe(clampProbeForZoom(presetId, Number(e.target.value), zoom));
                setActivePromptId('');
              }}
            />
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">L’Hôpital’s Rule: Local Ratio Zoom</h2>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Numerator</span>
            <MathTex tex={meta.fTex} />
          </div>
          <div className="readout-row">
            <span>Denominator</span>
            <MathTex tex={meta.gTex} />
          </div>
          <div className="readout-row">
            <span>At probe x</span>
            <span className="mono-val">
              {formatNum(evaluation.fx, 4)} / {formatNum(evaluation.gx, 4)} ={' '}
              {formatNum(evaluation.ratio, 4)}
            </span>
          </div>
          <div className="readout-row">
            <span>L’Hôpital limit</span>
            <MathTex tex={meta.limitTex} />
          </div>
        </div>

        <div className="insight-callout">
          <strong>Why L’Hôpital works:</strong> Smooth curves look like straight tangent lines when
          you zoom in! Near <MathTex tex="x = 0" />, <MathTex tex="f(x) \approx f'(0)\,x" /> and{' '}
          <MathTex tex="g(x) \approx g'(0)\,x" />, so the <MathTex tex="x" /> cancels out of the
          height ratio <MathTex tex="f(x)/g(x) \to f'(0)/g'(0)" />.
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

export default LhopitalsRuleViz;
