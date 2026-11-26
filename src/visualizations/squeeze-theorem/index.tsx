import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  SQUEEZE_PRESETS,
  computeSqueezeViewport,
  evaluateSqueeze,
  getSqueezePreset,
  sampleSqueezePoints,
  type SqueezePresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: SqueezePresetId;
  zoom: number;
  xProbe: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'pinch-quad',
    title: '1. Pinch between ±x²',
    description:
      'Drag x₀ toward 0. No matter how fast sin(1/x) whips up and down, x² sin(1/x) is trapped inside the −x² and +x² funnel.',
    preset: 'quadratic-squeeze',
    zoom: 1,
    xProbe: 0.65,
  },
  {
    id: 'zoom-origin',
    title: '2. Zoom 15× into the origin',
    description:
      'At 15× magnification, the parabolic envelopes crush the oscillations into a razor-thin sliver around y = 0.',
    preset: 'quadratic-squeeze',
    zoom: 15,
    xProbe: 0.055,
  },
  {
    id: 'fail-squeeze',
    title: '3. Why sin(1/x) fails to squeeze',
    description:
      'Without x² or |x| in front, the envelopes −1 and +1 stay 2 units apart at x = 0. Zooming in only packs waves tighter—limit DNE!',
    preset: 'unsqueezed',
    zoom: 8,
    xProbe: 0.09,
  },
];

export function SqueezeTheoremViz() {
  const [preset, setPreset] = useState<SqueezePresetId>('quadratic-squeeze');
  const [zoom, setZoom] = useState<number>(1);
  const [xProbe, setXProbe] = useState<number>(0.65);
  const [activePromptId, setActivePromptId] = useState<string>('pinch-quad');
  const [dragging, setDragging] = useState<boolean>(false);

  const svgRef = useRef<SVGSVGElement | null>(null);

  const presetMeta = getSqueezePreset(preset);
  const viewport = useMemo(() => computeSqueezeViewport(preset, zoom), [preset, zoom]);
  const transform = useMemo(
    () => createPlotTransform(viewport, SVG_WIDTH, SVG_HEIGHT),
    [viewport],
  );

  // Keep probe inside current visible window and safely away from 0
  const minProbeGap = (viewport.xMax - viewport.xMin) * 0.005;
  const maxProbeAbs = viewport.xMax * 0.92;
  const clampedProbe = useMemo(() => {
    const sign = xProbe >= 0 ? 1 : -1;
    const mag = clamp(Math.abs(xProbe), minProbeGap, maxProbeAbs);
    return sign * mag;
  }, [xProbe, minProbeGap, maxProbeAbs]);

  const probeEval = useMemo(
    () => evaluateSqueeze(preset, clampedProbe),
    [preset, clampedProbe],
  );

  const samples = useMemo(
    () => sampleSqueezePoints(preset, viewport, 600, 160),
    [preset, viewport],
  );

  const leftFPath = useMemo(
    () => buildPolylinePath(samples.leftF, transform, SVG_HEIGHT * 2.5),
    [samples.leftF, transform],
  );
  const rightFPath = useMemo(
    () => buildPolylinePath(samples.rightF, transform, SVG_HEIGHT * 2.5),
    [samples.rightF, transform],
  );
  const lowerGPath = useMemo(
    () => buildPolylinePath(samples.lowerG, transform),
    [samples.lowerG, transform],
  );
  const upperHPath = useMemo(
    () => buildPolylinePath(samples.upperH, transform),
    [samples.upperH, transform],
  );

  const pinchAreaPath = useMemo(() => {
    if (samples.upperH.length === 0 || samples.lowerG.length === 0) return '';
    const topParts = samples.upperH.map((pt, i) => {
      const sx = transform.toScreenX(pt.x).toFixed(2);
      const sy = transform.toScreenY(pt.y).toFixed(2);
      return `${i === 0 ? 'M' : 'L'} ${sx} ${sy}`;
    });
    const bottomParts = [...samples.lowerG].reverse().map((pt) => {
      const sx = transform.toScreenX(pt.x).toFixed(2);
      const sy = transform.toScreenY(pt.y).toFixed(2);
      return `L ${sx} ${sy}`;
    });
    return `${topParts.join(' ')} ${bottomParts.join(' ')} Z`;
  }, [samples.upperH, samples.lowerG, transform]);

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setZoom(prompt.zoom);
    setXProbe(prompt.xProbe);
    setActivePromptId(prompt.id);
  };

  const handleZoomChange = (nextZoom: number) => {
    const safeZoom = clamp(nextZoom, 1, 25);
    const nextViewport = computeSqueezeViewport(preset, safeZoom);
    const nextMax = nextViewport.xMax * 0.9;
    const nextMin = (nextViewport.xMax - nextViewport.xMin) * 0.005;
    setZoom(safeZoom);
    setXProbe((prev) => {
      const sign = prev >= 0 ? 1 : -1;
      return sign * clamp(Math.abs(prev), nextMin, nextMax);
    });
  };

  const updateProbeFromClientX = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    const wx = transform.toWorldX(sx);
    const bounded = clamp(wx, -maxProbeAbs, maxProbeAbs);
    if (Math.abs(bounded) < minProbeGap) {
      setXProbe(bounded >= 0 ? minProbeGap : -minProbeGap);
    } else {
      setXProbe(bounded);
    }
  };

  const handlePointerDown = (event: React.PointerEvent<SVGGElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    updateProbeFromClientX(event.clientX);
  };

  const handleSvgPointerUp = () => setDragging(false);

  const probeSx = transform.toScreenX(clampedProbe);
  const gSy = transform.toScreenY(probeEval.g);
  const hSy = transform.toScreenY(probeEval.h);
  const fSy = probeEval.f !== null ? transform.toScreenY(probeEval.f) : hSy;
  const originSx = transform.toScreenX(0);
  const originSy = transform.toScreenY(0);
  const decimals = zoom >= 10 ? 4 : 3;

  const intuitionMessage = useMemo(() => {
    if (!presetMeta.pinchesToZero) {
      return `Gap at x = 0 stays h(0) − g(0) = 2.00. Since −1 ≠ +1, the Squeeze Theorem cannot pin down a limit for sin(1/x).`;
    }
    const gap = probeEval.h - probeEval.g;
    if (gap < 0.02) {
      return `At x₀ = ${formatNum(clampedProbe, decimals)}, the envelope gap is just ${formatNum(gap, 4)}—f(x₀) has nowhere left to go except 0!`;
    }
    return `Both g(x) and h(x) converge to 0 at x = 0. Because g(x) ≤ f(x) ≤ h(x), the trapped wave is forced to 0 as well.`;
  }, [presetMeta.pinchesToZero, probeEval.h, probeEval.g, clampedProbe, decimals]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose a squeeze theorem example">
            {SQUEEZE_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${preset === item.id ? 'is-selected' : ''}`}
                onClick={() => setPreset(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setZoom(1);
              setXProbe(0.65);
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
            aria-label="Interactive Squeeze Theorem envelope graph"
          >
            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {/* Shaded pinch region between g(x) and h(x) */}
            <path d={pinchAreaPath} fill="var(--math-delta-fill)" />

            {/* Lower envelope g(x) */}
            <path
              d={lowerGPath}
              fill="none"
              stroke="var(--math-area)"
              strokeWidth={2.2}
              strokeDasharray="7 5"
            />

            {/* Upper envelope h(x) */}
            <path
              d={upperHPath}
              fill="none"
              stroke="var(--math-tangent)"
              strokeWidth={2.2}
              strokeDasharray="7 5"
            />

            {/* Oscillating curve f(x) */}
            <path
              d={leftFPath}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth="var(--math-curve-width)"
              strokeLinejoin="round"
              style={{ filter: 'var(--math-glow)' }}
            />
            <path
              d={rightFPath}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth="var(--math-curve-width)"
              strokeLinejoin="round"
              style={{ filter: 'var(--math-glow)' }}
            />

            {/* Pinch target at (0, 0) for squeezed presets */}
            {presetMeta.pinchesToZero && (
              <circle
                cx={originSx}
                cy={originSy}
                r={5.5}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-curve)"
                strokeWidth={2.4}
              />
            )}

            {/* Vertical sandwich slice at xProbe */}
            <g>
              <line
                x1={probeSx}
                y1={0}
                x2={probeSx}
                y2={SVG_HEIGHT}
                stroke="var(--math-delta-stroke)"
                strokeWidth={1.2}
                strokeDasharray="4 4"
              />
              <line
                x1={probeSx}
                y1={hSy}
                x2={probeSx}
                y2={gSy}
                stroke="var(--math-secant)"
                strokeWidth={3.2}
                strokeLinecap="round"
              />
              <circle cx={probeSx} cy={hSy} r={5.5} fill="var(--math-tangent)" />
              <circle cx={probeSx} cy={gSy} r={5.5} fill="var(--math-area)" />
              {probeEval.f !== null && (
                <circle
                  cx={probeSx}
                  cy={fSy}
                  r={6.5}
                  fill="var(--math-handle-p)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
              )}
            </g>

            {/* Draggable probe handle on x-axis */}
            <g
              onPointerDown={handlePointerDown}
              style={{ cursor: dragging ? 'grabbing' : 'ew-resize' }}
              role="slider"
              aria-label="Drag probe x0 horizontally"
              aria-valuenow={Number(clampedProbe.toFixed(3))}
            >
              <circle cx={probeSx} cy={originSy} r={22} fill="transparent" />
              <circle
                cx={probeSx}
                cy={originSy}
                r={8.5}
                fill="var(--math-handle-q)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
              />
              <rect
                x={probeSx - 20}
                y={originSy + 14}
                width={40}
                height={20}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={probeSx}
                y={originSy + 28}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-secant)"
              >
                x₀
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={presetMeta.fTex} />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                background: 'repeating-linear-gradient(90deg, var(--math-tangent) 0 5px, transparent 5px 8px)',
              }}
            />
            <MathTex tex={presetMeta.hTex} />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                background: 'repeating-linear-gradient(90deg, var(--math-area) 0 5px, transparent 5px 8px)',
              }}
            />
            <MathTex tex={presetMeta.gTex} />
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Probe x₀</span>
              <span className="mono-val">{formatNum(clampedProbe, decimals)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-maxProbeAbs}
              max={maxProbeAbs}
              step={maxProbeAbs / 120}
              value={clampedProbe}
              onChange={(e) => {
                const val = Number(e.target.value);
                setXProbe(Math.abs(val) < minProbeGap ? (val >= 0 ? minProbeGap : -minProbeGap) : val);
              }}
            />
          </label>

          <div className="control-field" style={{ gridColumn: 'span 2' }}>
            <div className="control-label-row">
              <span>Origin Magnification</span>
              <span className="mono-val">{zoom}×</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={1}
              max={25}
              step={1}
              value={zoom}
              onChange={(e) => handleZoomChange(Number(e.target.value))}
            />
            <div className="zoom-presets">
              {[1, 5, 15, 25].map((z) => (
                <button
                  key={z}
                  type="button"
                  className={`btn btn-sm ${zoom === z ? 'is-selected' : ''}`}
                  onClick={() => handleZoomChange(z)}
                >
                  {z}×
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Pinched Between Two Envelopes</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Inequality at x₀</span>
            <MathTex
              tex={String.raw`${formatNum(probeEval.g, decimals)} \le ${probeEval.f !== null ? formatNum(probeEval.f, decimals) : '?'} \le ${formatNum(probeEval.h, decimals)}`}
            />
          </div>
          <div className="readout-row">
            <span>Envelope gap h − g</span>
            <span className="mono-val">{formatNum(probeEval.h - probeEval.g, decimals)}</span>
          </div>
          <div className="readout-row">
            <span>Limit as x → 0</span>
            <MathTex
              tex={
                presetMeta.pinchesToZero
                  ? String.raw`\lim_{x\to 0} f(x) = 0`
                  : String.raw`\lim_{x\to 0} \sin(1/x)\text{ DNE}`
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

export default SqueezeTheoremViz;
