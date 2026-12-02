import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum, type ViewportBounds } from '../shared/plot';
import {
  FORCE_F0,
  OMEGA_0,
  OMEGA_MAX,
  OMEGA_MIN,
  SPECTRUM_GAIN_MAX,
  SPECTRUM_W_MAX,
  SPECTRUM_W_MIN,
  ZETA_MAX,
  ZETA_MIN,
  classifyResonanceRegime,
  computePeakResponseGain,
  computeTimePlotBounds,
  evaluateSteadyStateGain,
  sampleGainSpectrum,
  solveForcedOscillationRK4,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

const TOP_X = 20;
const TOP_Y = 55;
const TOP_W = 760;
const TOP_H = 290;

const SPEC_X = 40;
const SPEC_Y = 376;
const SPEC_W = 720;
const SPEC_H = 144;

const SPECTRUM_VIEWPORT: ViewportBounds = {
  xMin: SPECTRUM_W_MIN,
  xMax: SPECTRUM_W_MAX,
  yMin: 0,
  yMax: SPECTRUM_GAIN_MAX,
};

interface PresetItem {
  id: string;
  label: string;
  omega: number;
  zeta: number;
}

const PRESETS: PresetItem[] = [
  { id: 'beats', label: 'Beats (ω = 2.2, ζ = 0)', omega: 2.2, zeta: 0 },
  { id: 'resonance', label: 'Pure Resonance (ω = ω₀, ζ = 0)', omega: OMEGA_0, zeta: 0 },
  { id: 'lightly-damped', label: 'Small Damping (ω = ω₀, ζ = 0.01)', omega: OMEGA_0, zeta: 0.01 },
  { id: 'damped', label: 'Damped Peak (ω = ω₀, ζ = 0.08)', omega: OMEGA_0, zeta: 0.08 },
];

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  omega: number;
  zeta: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'beats-interference',
    title: '1. Near ω₀ with ζ = 0: two frequencies weave slow beats',
    description:
      'Set ω = 2.2 and ζ = 0. Homogeneous cos(ω₀t) and forced cos(ωt) drift in and out of phase, modulating the fast oscillation inside a slow beat envelope.',
    omega: 2.2,
    zeta: 0,
  },
  {
    id: 'pure-resonance',
    title: '2. Exact match ω = ω₀, ζ = 0 triggers linear t sin(ω₀t) blow-up',
    description:
      'When driving frequency matches ω₀ = 2.5 with zero damping, every cycle pumps energy in phase with velocity—amplitude grows linearly without bound.',
    omega: OMEGA_0,
    zeta: 0,
  },
  {
    id: 'damped-cap',
    title: '3. Even tiny damping caps resonance to a finite peak',
    description:
      'Keep ω = ω₀ and move ζ one slider step above zero. Compare the long-term amplitude at ζ = 0 and ζ = 0.01.',
    omega: OMEGA_0,
    zeta: 0.01,
  },
];

export function NonhomogeneousResonanceViz() {
  const [omega, setOmega] = useState<number>(2.2);
  const [zeta, setZeta] = useState<number>(0.0);
  const [draggingSpectrum, setDraggingSpectrum] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('beats-interference');

  const spectrumRef = useRef<SVGSVGElement | null>(null);

  const samples = useMemo(() => solveForcedOscillationRK4(omega, zeta), [omega, zeta]);
  const timeViewport = useMemo(() => computeTimePlotBounds(samples), [samples]);

  const timeTransform = useMemo(
    () => createPlotTransform(timeViewport, TOP_W, TOP_H),
    [timeViewport],
  );
  const specTransform = useMemo(
    () => createPlotTransform(SPECTRUM_VIEWPORT, SPEC_W, SPEC_H),
    [],
  );

  const yPath = useMemo(
    () => buildPolylinePath(samples.map((s) => ({ x: s.t, y: s.y })), timeTransform),
    [samples, timeTransform],
  );

  const forcingPath = useMemo(
    () => buildPolylinePath(samples.map((s) => ({ x: s.t, y: s.forcingGuide })), timeTransform),
    [samples, timeTransform],
  );

  const envelopePaths = useMemo(() => {
    const hasEnv = samples.some((s) => s.envelope !== null);
    if (!hasEnv) return null;
    const upper = buildPolylinePath(
      samples.map((s) => ({ x: s.t, y: s.envelope ?? 0 })),
      timeTransform,
    );
    const lower = buildPolylinePath(
      samples.map((s) => ({ x: s.t, y: -(s.envelope ?? 0) })),
      timeTransform,
    );
    return { upper, lower };
  }, [samples, timeTransform]);

  const spectrumPts = useMemo(() => sampleGainSpectrum(zeta), [zeta]);
  const spectrumPath = useMemo(
    () => buildPolylinePath(spectrumPts, specTransform),
    [spectrumPts, specTransform],
  );
  const spectrumAreaPath = useMemo(() => {
    if (spectrumPts.length === 0) return '';
    const baseY = specTransform.toScreenY(0);
    const firstX = specTransform.toScreenX(spectrumPts[0].x);
    const lastX = specTransform.toScreenX(spectrumPts[spectrumPts.length - 1].x);
    return `${spectrumPath} L ${lastX.toFixed(2)} ${baseY.toFixed(2)} L ${firstX.toFixed(2)} ${baseY.toFixed(2)} Z`;
  }, [spectrumPts, spectrumPath, specTransform]);

  const gain = useMemo(() => evaluateSteadyStateGain(omega, zeta), [omega, zeta]);
  const peakGain = useMemo(() => computePeakResponseGain(zeta), [zeta]);
  const regime = useMemo(() => classifyResonanceRegime(omega, zeta), [omega, zeta]);

  const cursorX = specTransform.toScreenX(omega);
  const clampedGainY = Number.isFinite(gain) ? Math.min(gain, SPECTRUM_GAIN_MAX - 0.12) : SPECTRUM_GAIN_MAX - 0.12;
  const cursorY = specTransform.toScreenY(clampedGainY);
  const w0ScreenX = specTransform.toScreenX(OMEGA_0);

  const updateOmegaFromClientX = (clientX: number) => {
    const pane = spectrumRef.current;
    if (!pane) return;
    const rect = pane.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * SPEC_W, 0, SPEC_W);
    const nextW = clamp(specTransform.toWorldX(sx), OMEGA_MIN, OMEGA_MAX);
    setOmega(Number(nextW.toFixed(2)));
    setActivePromptId('');
  };

  const handleSpectrumPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraggingSpectrum(true);
    updateOmegaFromClientX(event.clientX);
  };

  const handleSpectrumPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingSpectrum) return;
    updateOmegaFromClientX(event.clientX);
  };

  const handleSpectrumPointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    if (draggingSpectrum && event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDraggingSpectrum(false);
  };

  const applyPreset = (item: PresetItem) => {
    setOmega(item.omega);
    setZeta(item.zeta);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setOmega(prompt.omega);
    setZeta(prompt.zeta);
    setActivePromptId(prompt.id);
  };

  const odeTex = useMemo(
    () =>
      String.raw`y'' + ${formatNum(2 * zeta * OMEGA_0, 2)}\,y' + ${formatNum(OMEGA_0 * OMEGA_0, 2)}\,y = ${formatNum(FORCE_F0, 1)}\cos(${formatNum(omega, 2)}t)`,
    [omega, zeta],
  );

  const insightCopy = useMemo(() => {
    if (regime === 'pure-resonance') {
      return `Pure resonance! Driving at ω = ω₀ = ${OMEGA_0} with ζ = 0 makes |H(ω₀)| → ∞, so displacement grows linearly inside ±(F₀/2ω₀)t.`;
    }
    if (regime === 'beats') {
      const beatPeriod = (2 * Math.PI) / Math.abs(OMEGA_0 - omega);
      return `Beat interference: ω = ${formatNum(omega, 2)} is close to ω₀ = ${OMEGA_0}. Amplitude swells and vanishes every ${formatNum(beatPeriod, 1)} s as the two waves drift in and out of phase.`;
    }
    if (regime === 'undamped-forced') {
      return `Undamped and off resonance: oscillations at ω₀ and ω both persist, with bounded displacement. The driven component has amplitude ${formatNum(gain, 2)}.`;
    }
    return `Damped forced response (ζ = ${formatNum(zeta, 2)}): transients decay away, leaving steady oscillation at driving frequency ω = ${formatNum(omega, 2)} with gain |H(ω)| = ${formatNum(gain, 2)}.`;
  }, [regime, omega, zeta, gain]);

  const specTicks = [1, 2, 2.5, 3, 4, 5];
  const badgeX = clamp(cursorX + 14, 10, SPEC_W - 154);
  const badgeY = clamp(cursorY - 14, 10, SPEC_H - 36);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Forced oscillation presets">
            {PRESETS.map((item) => {
              const active =
                Math.abs(omega - item.omega) < 0.015 && Math.abs(zeta - item.zeta) < 0.005;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`btn btn-sm preset-chip ${active ? 'is-selected is-active' : ''}`}
                  onClick={() => applyPreset(item)}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            aria-label="Forced oscillation displacement over time and steady-state frequency response spectrum"
          >
            <rect
              x={0}
              y={0}
              width={SVG_WIDTH}
              height={SVG_HEIGHT}
              fill="var(--math-canvas-bg)"
            />

            {/* Top header */}
            <text
              x={TOP_X}
              y={32}
              fill="var(--text-primary)"
              fontSize={14}
              fontWeight={700}
              fontFamily="var(--font-sans)"
            >
              Forced Time Response y(t)
            </text>
            <text
              x={TOP_X}
              y={47}
              fill="var(--text-muted)"
              fontSize={11}
              fontFamily="var(--font-mono)"
            >
              Natural frequency ω₀ = {OMEGA_0}, Forcing F₀ = {FORCE_F0}, y(0) = 0, y&apos;(0) = 0
            </text>

            {/* Top Time Plot */}
            <svg
              x={TOP_X}
              y={TOP_Y}
              width={TOP_W}
              height={TOP_H}
              viewBox={`0 0 ${TOP_W} ${TOP_H}`}
            >
              <rect
                x={0}
                y={0}
                width={TOP_W}
                height={TOP_H}
                rx={6}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-grid-major)"
                strokeWidth={1}
              />
              <PlotGrid transform={timeTransform} xLabel="t" yLabel="y(t)" />

              {/* Forcing wave guide */}
              <path
                d={forcingPath}
                fill="none"
                stroke="var(--math-secant)"
                strokeWidth={1.3}
                strokeDasharray="4 4"
                strokeOpacity={0.55}
              />

              {/* Beat / linear resonance envelope */}
              {envelopePaths && (
                <>
                  <path
                    d={envelopePaths.upper}
                    fill="none"
                    stroke="var(--math-tangent)"
                    strokeWidth={1.6}
                    strokeDasharray="6 4"
                    strokeOpacity={0.8}
                  />
                  <path
                    d={envelopePaths.lower}
                    fill="none"
                    stroke="var(--math-tangent)"
                    strokeWidth={1.6}
                    strokeDasharray="6 4"
                    strokeOpacity={0.8}
                  />
                </>
              )}

              {/* Solution y(t) */}
              <path
                d={yPath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth="var(--math-curve-width)"
                strokeLinecap="round"
                style={{ filter: 'var(--math-glow)' }}
              />
            </svg>

            {/* Spectrum Section Header */}
            <text
              x={SPEC_X}
              y={367}
              fill="var(--text-primary)"
              fontSize={13}
              fontWeight={700}
              fontFamily="var(--font-sans)"
            >
              Frequency Response Spectrum |H(ω)| — Drag horizontally to sweep ω
            </text>

            {/* Bottom Frequency Response Spectrum Inset */}
            <svg
              ref={spectrumRef}
              x={SPEC_X}
              y={SPEC_Y}
              width={SPEC_W}
              height={SPEC_H}
              viewBox={`0 0 ${SPEC_W} ${SPEC_H}`}
              style={{ cursor: draggingSpectrum ? 'grabbing' : 'ew-resize' }}
              onPointerDown={handleSpectrumPointerDown}
              onPointerMove={handleSpectrumPointerMove}
              onPointerUp={handleSpectrumPointerUp}
              onPointerCancel={handleSpectrumPointerUp}
            >
              <rect
                x={0}
                y={0}
                width={SPEC_W}
                height={SPEC_H}
                rx={6}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-grid-major)"
                strokeWidth={1.2}
              />

              {/* Natural frequency vertical marker */}
              <line
                x1={w0ScreenX}
                y1={6}
                x2={w0ScreenX}
                y2={SPEC_H - 22}
                stroke="var(--math-tangent)"
                strokeWidth={1.4}
                strokeDasharray="4 4"
                strokeOpacity={0.7}
              />
              <text
                x={w0ScreenX + 5}
                y={18}
                fill="var(--math-tangent)"
                fontSize={10.5}
                fontWeight={700}
                fontFamily="var(--font-mono)"
              >
                ω₀ = {OMEGA_0}
              </text>

              {/* Baseline */}
              <line
                x1={10}
                y1={SPEC_H - 22}
                x2={SPEC_W - 10}
                y2={SPEC_H - 22}
                stroke="var(--math-axis)"
                strokeWidth={1.2}
              />

              {/* Frequency ticks */}
              {specTicks.map((tick) => {
                const sx = specTransform.toScreenX(tick);
                return (
                  <g key={`w-${tick}`}>
                    <line
                      x1={sx}
                      y1={SPEC_H - 22}
                      x2={sx}
                      y2={SPEC_H - 17}
                      stroke="var(--math-axis)"
                      strokeWidth={1.2}
                    />
                    <text
                      x={sx}
                      y={SPEC_H - 5}
                      textAnchor="middle"
                      fill="var(--math-axis-label)"
                      fontSize={10.5}
                      fontFamily="var(--font-mono)"
                    >
                      {tick === 2.5 ? '2.5' : tick}
                    </text>
                  </g>
                );
              })}

              {/* Shaded gain curve */}
              <path
                d={spectrumAreaPath}
                fill="var(--math-area)"
                fillOpacity={0.16}
              />
              <path
                d={spectrumPath}
                fill="none"
                stroke="var(--math-area)"
                strokeWidth={2.4}
                strokeLinecap="round"
              />

              {/* Active frequency vertical guide */}
              <line
                x1={cursorX}
                y1={cursorY}
                x2={cursorX}
                y2={SPEC_H - 22}
                stroke="var(--math-handle-p)"
                strokeWidth={1.5}
                strokeDasharray="3 3"
              />

              {/* Draggable frequency cursor */}
              <circle
                cx={cursorX}
                cy={cursorY}
                r={12}
                fill="var(--math-handle-p)"
                fillOpacity={0.22}
              />
              <circle
                cx={cursorX}
                cy={cursorY}
                r={6.5}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
              />

              {/* Floating badge for current ω and |H(ω)| */}
              <rect
                x={badgeX}
                y={badgeY}
                width={142}
                height={26}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={badgeX + 8}
                y={badgeY + 17}
                fill="var(--text-primary)"
                fontSize={10.5}
                fontWeight={600}
                fontFamily="var(--font-mono)"
              >
                ω={formatNum(omega, 2)} |H|={Number.isFinite(gain) ? formatNum(gain, 2) : '∞'}
              </text>
            </svg>

            <text
              x={SPEC_X}
              y={539}
              fill="var(--text-muted)"
              fontSize={11}
              fontFamily="var(--font-sans)"
            >
              Frequency ratio ω / ω₀ = {formatNum(omega / OMEGA_0, 2)} — match ω = ω₀ with ζ = 0 to watch resonance blow up.
            </text>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Displacement <MathTex tex="y(t)" />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                background: 'transparent',
                borderTop: '2px dashed var(--math-secant)',
                height: 0,
              }}
            />
            Driving guide <MathTex tex="\cos(\omega t)" />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                background: 'transparent',
                borderTop: '2px dashed var(--math-tangent)',
                height: 0,
              }}
            />
            Beat / resonance envelope
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            Gain <MathTex tex="|H(\omega)|" />
          </span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
          <div className="control-field">
            <div className="control-label-row">
              <span>
                Driving Frequency <MathTex tex="\omega" />
              </span>
              <span className="mono-val">{formatNum(omega, 2)} rad/s</span>
            </div>
            <input
              type="range"
              className="range-slider"
              aria-label="Driving frequency omega"
              min={OMEGA_MIN}
              max={OMEGA_MAX}
              step={0.02}
              value={omega}
              onChange={(e) => {
                setOmega(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </div>

          <div className="control-field">
            <div className="control-label-row">
              <span>
                Damping Ratio <MathTex tex="\zeta" />
              </span>
              <span className="mono-val">{formatNum(zeta, 2)}</span>
            </div>
            <input
              type="range"
              className="range-slider"
              aria-label="Damping ratio zeta"
              min={ZETA_MIN}
              max={ZETA_MAX}
              step={0.01}
              value={zeta}
              onChange={(e) => {
                setZeta(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore -&gt; Notice -&gt; Connect</span>
          <h2 className="panel-heading">Beats &amp; Resonance</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Equation</span>
            <MathTex tex={odeTex} />
          </div>
          <div className="readout-row">
            <span>Ratio</span>
            <MathTex tex={String.raw`\omega / \omega_0 = ${formatNum(omega / OMEGA_0, 2)}`} />
          </div>
          <div className="readout-row">
            <span>Gain</span>
            <MathTex
              tex={
                Number.isFinite(gain)
                  ? String.raw`|H(\omega)| = ${formatNum(gain, 2)}`
                  : String.raw`|H(\omega_0)| = \infty`
              }
            />
          </div>
          <div className="readout-row">
            <span>Peak Gain</span>
            <span className="mono-val">
              {Number.isFinite(peakGain) ? formatNum(peakGain, 2) : '∞ (undamped)'}
            </span>
          </div>
        </div>

        <div className="insight-callout">{insightCopy}</div>

        <div className="prompt-list">
          {DISCOVERY_PROMPTS.map((prompt) => {
            const active = activePromptId === prompt.id;
            return (
              <button
                key={prompt.id}
                type="button"
                className={`prompt-card ${active ? 'is-active' : ''}`}
                onClick={() => applyPrompt(prompt)}
              >
                <span className="prompt-title">{prompt.title}</span>
                <span className="prompt-desc">{prompt.description}</span>
              </button>
            );
          })}
        </div>
      </aside>
    </div>
  );
}

export default NonhomogeneousResonanceViz;
