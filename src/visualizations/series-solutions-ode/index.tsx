import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  DEGREE_MAX,
  DEGREE_MIN,
  PROBE_X_MAX,
  PROBE_X_MIN,
  SERIES_ODE_PRESETS,
  SERIES_VIEWPORT,
  computeSeriesCoefficients,
  estimateAgreementHorizon,
  evaluateExactODEAt,
  evaluatePartialSum,
  extractFirstNonZeroCoeffs,
  getSeriesPresetMeta,
  sampleExactODECurve,
  sampleSeriesCurve,
  type InitialConditionMode,
  type SeriesOdePresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: SeriesOdePresetId;
  mode: InitialConditionMode;
  degree: number;
  probeX: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'harmonic-even-jumps',
    title: '1. Harmonic recurrence builds cos(x) two powers at a time',
    description:
      'With y(0) = 1, y\'(0) = 0 on y\'\' + y = 0, the recurrence a_{n+2} = -a_n/((n+2)(n+1)) leaves every odd coefficient zero—jumping the lock-on horizon outward only on even degrees.',
    preset: 'harmonic',
    mode: 'even',
    degree: 6,
    probeX: 3.1,
  },
  {
    id: 'airy-non-elementary',
    title: '2. Airy y\'\' - xy = 0 has no elementary closed form',
    description:
      'Power series solves y\'\' = xy effortlessly via a_{n+3} = a_n/((n+3)(n+2)). Watch S_N(x) capture oscillatory waves for x < 0 and rapid growth for x > 0.',
    preset: 'airy',
    mode: 'even',
    degree: 12,
    probeX: -2.8,
  },
  {
    id: 'horizon-expansion',
    title: '3. Stepping N upward extends the lock-on horizon smoothly',
    description:
      'Try Gaussian y\'\' + 2xy\' + 2y = 0 (whose even solution is e^{-x²}). Step N from 4 to 16 and watch the shaded agreement band widen past |x| = 2.5.',
    preset: 'gaussian',
    mode: 'even',
    degree: 10,
    probeX: 1.85,
  },
];

export function SeriesSolutionsOdeViz() {
  const uid = useId().replace(/:/g, '');
  const clipId = `series-clip-${uid}`;

  const [preset, setPreset] = useState<SeriesOdePresetId>('airy');
  const [mode, setMode] = useState<InitialConditionMode>('even');
  const [degree, setDegree] = useState<number>(9);
  const [probeX, setProbeX] = useState<number>(-2.6);
  const [isAnimating, setIsAnimating] = useState<boolean>(false);
  const [draggingProbe, setDraggingProbe] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const presetMeta = useMemo(() => getSeriesPresetMeta(preset), [preset]);

  const transform = useMemo(
    () => createPlotTransform(SERIES_VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  useEffect(() => {
    if (!isAnimating) return;
    const timer = window.setInterval(() => {
      setDegree((prev) => {
        if (prev >= DEGREE_MAX) {
          setIsAnimating(false);
          return DEGREE_MAX;
        }
        return prev + 1;
      });
    }, 520);
    return () => window.clearInterval(timer);
  }, [isAnimating]);

  const coeffs = useMemo(
    () => computeSeriesCoefficients(preset, mode, degree),
    [preset, mode, degree],
  );

  const nonZeroCoeffs = useMemo(() => extractFirstNonZeroCoeffs(coeffs, 6), [coeffs]);

  const exactPath = useMemo(() => {
    const pts = sampleExactODECurve(preset, mode, SERIES_VIEWPORT, 150);
    return buildPolylinePath(pts, transform);
  }, [preset, mode, transform]);

  const seriesPath = useMemo(() => {
    const pts = sampleSeriesCurve(coeffs, SERIES_VIEWPORT, 300);
    return buildPolylinePath(pts, transform);
  }, [coeffs, transform]);

  const horizon = useMemo(
    () => estimateAgreementHorizon(coeffs, preset, mode, 0.05),
    [coeffs, preset, mode],
  );

  const probeExactY = useMemo(
    () => evaluateExactODEAt(preset, mode, probeX),
    [preset, mode, probeX],
  );
  const probeSeriesY = useMemo(
    () => evaluatePartialSum(coeffs, probeX),
    [coeffs, probeX],
  );
  const probeError = Math.abs(probeSeriesY - probeExactY);

  const updateProbeFromClientX = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    const wx = clamp(transform.toWorldX(sx), PROBE_X_MIN, PROBE_X_MAX);
    setProbeX(Number(wx.toFixed(2)));
    setActivePromptId('');
  };

  const handleSvgPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraggingProbe(true);
    updateProbeFromClientX(event.clientX);
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingProbe) return;
    updateProbeFromClientX(event.clientX);
  };

  const handleSvgPointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    if (draggingProbe && event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDraggingProbe(false);
  };

  const selectPreset = (nextPreset: SeriesOdePresetId) => {
    const meta = getSeriesPresetMeta(nextPreset);
    setIsAnimating(false);
    setPreset(nextPreset);
    setDegree(meta.defaultDegree);
    setProbeX(meta.defaultProbeX);
    setActivePromptId('');
  };

  const toggleAnimate = () => {
    setActivePromptId('');
    if (isAnimating) {
      setIsAnimating(false);
      return;
    }
    if (degree >= DEGREE_MAX) {
      setDegree(DEGREE_MIN);
    }
    setIsAnimating(true);
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setIsAnimating(false);
    setPreset(prompt.preset);
    setMode(prompt.mode);
    setDegree(prompt.degree);
    setProbeX(prompt.probeX);
    setActivePromptId(prompt.id);
  };

  const probeSx = transform.toScreenX(probeX);
  const probeExactSy = transform.toScreenY(clamp(probeExactY, SERIES_VIEWPORT.yMin - 0.5, SERIES_VIEWPORT.yMax + 0.5));
  const probeSeriesSy = transform.toScreenY(clamp(probeSeriesY, SERIES_VIEWPORT.yMin - 0.5, SERIES_VIEWPORT.yMax + 0.5));
  const axisSy = transform.toScreenY(0);

  const horizonLeftSx = transform.toScreenX(-horizon);
  const horizonRightSx = transform.toScreenX(horizon);

  const stripTop = Math.min(probeExactSy, probeSeriesSy);
  const stripHeight = Math.abs(probeExactSy - probeSeriesSy);

  const badgeX = clamp(probeSx + 14, 16, SVG_WIDTH - 226);
  const badgeY = clamp((probeExactSy + probeSeriesSy) / 2 - 24, 52, SVG_HEIGHT - 74);

  const insightCopy = useMemo(() => {
    if (probeError < 0.01) {
      return `Locked on! At x = ${formatNum(probeX, 2)}, degree N = ${degree} matches the true solution within ${formatNum(probeError, 4)}. Watch the shaded horizon |x| ≤ ${formatNum(horizon, 2)} expand as N grows.`;
    }
    return `At x = ${formatNum(probeX, 2)}, the degree-${degree} tail diverges from y(x) by ${formatNum(probeError, 2)}. Step N upward to pull the convergence horizon past the probe!`;
  }, [probeX, degree, probeError, horizon]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose ODE preset">
            {SERIES_ODE_PRESETS.map((item) => {
              const active = preset === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`btn btn-sm preset-chip ${active ? 'is-selected is-active' : ''}`}
                  onClick={() => selectPreset(item.id)}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="preset-pills">
            <button
              type="button"
              className={`btn btn-sm ${mode === 'even' ? 'is-selected' : ''}`}
              onClick={() => {
                setMode('even');
                setActivePromptId('');
              }}
            >
              y(0)=1, y&apos;(0)=0
            </button>
            <button
              type="button"
              className={`btn btn-sm ${mode === 'odd' ? 'is-selected' : ''}`}
              onClick={() => {
                setMode('odd');
                setActivePromptId('');
              }}
            >
              y(0)=0, y&apos;(0)=1
            </button>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={toggleAnimate}
            >
              {isAnimating ? 'Pause' : 'Animate N'}
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            style={{ cursor: draggingProbe ? 'grabbing' : 'ew-resize' }}
            aria-label="Power series partial sum compared to exact RK4 ODE solution with draggable error probe"
            onPointerDown={handleSvgPointerDown}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
          >
            <defs>
              <clipPath id={clipId}>
                <rect x={0} y={0} width={SVG_WIDTH} height={SVG_HEIGHT} />
              </clipPath>
            </defs>

            <rect
              x={0}
              y={0}
              width={SVG_WIDTH}
              height={SVG_HEIGHT}
              fill="var(--math-canvas-bg)"
            />

            <g clipPath={`url(#${clipId})`}>
              {/* Agreement horizon shaded band */}
              {horizon > 0.05 && (
                <rect
                  x={horizonLeftSx}
                  y={0}
                  width={Math.max(0, horizonRightSx - horizonLeftSx)}
                  height={SVG_HEIGHT}
                  fill="var(--math-area)"
                  fillOpacity={0.07}
                />
              )}

              <PlotGrid transform={transform} xLabel="x" yLabel="y" />

              {/* Exact RK4 reference solution */}
              <path
                d={exactPath}
                fill="none"
                stroke="var(--math-area)"
                strokeWidth={4.2}
                strokeOpacity={0.75}
                strokeLinecap="round"
              />

              {/* Power series partial sum S_N(x) */}
              <path
                d={seriesPath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth="var(--math-curve-width)"
                strokeLinecap="round"
                style={{ filter: 'var(--math-glow)' }}
              />

              {/* Vertical error strip at xProbe */}
              <line
                x1={probeSx}
                y1={0}
                x2={probeSx}
                y2={SVG_HEIGHT}
                stroke="var(--math-grid-major)"
                strokeWidth={1}
                strokeDasharray="3 4"
              />
              {stripHeight > 2 && (
                <rect
                  x={probeSx - 5}
                  y={stripTop}
                  width={10}
                  height={stripHeight}
                  rx={3}
                  fill="var(--math-delta-fill)"
                  stroke="var(--math-delta-stroke)"
                  strokeWidth={1}
                />
              )}
              <line
                x1={probeSx}
                y1={probeExactSy}
                x2={probeSx}
                y2={probeSeriesSy}
                stroke="var(--math-tangent)"
                strokeWidth={2.6}
              />

              {/* Exact point on y(x) */}
              <circle
                cx={probeSx}
                cy={probeExactSy}
                r={5.5}
                fill="var(--math-area)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
              />

              {/* Series point on S_N(x) */}
              <circle
                cx={probeSx}
                cy={probeSeriesSy}
                r={5.5}
                fill="var(--math-curve)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
              />

              {/* Draggable probe handle on x-axis */}
              <g style={{ filter: 'var(--math-glow)' }}>
                <circle
                  cx={probeSx}
                  cy={axisSy}
                  r={12}
                  fill="var(--math-handle-p)"
                  fillOpacity={0.2}
                />
                <circle
                  cx={probeSx}
                  cy={axisSy}
                  r={6.5}
                  fill="var(--math-handle-p)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
              </g>

              {/* Floating error badge */}
              <rect
                x={badgeX}
                y={badgeY}
                width={210}
                height={48}
                rx={8}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1.1}
              />
              <text
                x={badgeX + 10}
                y={badgeY + 19}
                fill="var(--text-primary)"
                fontSize={11.5}
                fontWeight={700}
                fontFamily="var(--font-mono)"
              >
                x = {formatNum(probeX, 2)} | S_{degree} = {formatNum(probeSeriesY, 3)}
              </text>
              <text
                x={badgeX + 10}
                y={badgeY + 37}
                fill="var(--math-tangent)"
                fontSize={11}
                fontWeight={600}
                fontFamily="var(--font-mono)"
              >
                |S_{degree} - y| = {probeError < 100 ? formatNum(probeError, 4) : '> 100'}
              </text>

              {/* Top-left lock-on horizon pill */}
              <rect
                x={14}
                y={14}
                width={266}
                height={30}
                rx={8}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={24}
                y={33}
                fill="var(--text-primary)"
                fontSize={11.5}
                fontWeight={600}
                fontFamily="var(--font-mono)"
              >
                Lock-on horizon (err ≤ 0.05): |x| ≤ {formatNum(horizon, 2)}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            Exact ODE solution <MathTex tex="y(x)" />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Series partial sum <MathTex tex={String.raw`S_{${degree}}(x)`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Error strip <MathTex tex={String.raw`|S_{${degree}} - y|`} />
          </span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
          <div className="control-field">
            <div className="control-label-row">
              <span>
                Polynomial Degree <MathTex tex="N" />
              </span>
              <span className="mono-val">N = {degree}</span>
            </div>
            <input
              type="range"
              className="range-slider"
              aria-label="Polynomial degree N"
              min={DEGREE_MIN}
              max={DEGREE_MAX}
              step={1}
              value={degree}
              onChange={(e) => {
                setIsAnimating(false);
                setDegree(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </div>

          <div className="control-field">
            <div className="control-label-row">
              <span>
                Probe <MathTex tex="x" />
              </span>
              <span className="mono-val">{formatNum(probeX, 2)}</span>
            </div>
            <input
              type="range"
              className="range-slider"
              aria-label="Probe position x"
              min={PROBE_X_MIN}
              max={PROBE_X_MAX}
              step={0.05}
              value={probeX}
              onChange={(e) => {
                setProbeX(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore -&gt; Notice -&gt; Connect</span>
          <h2 className="panel-heading">Power Series &amp; Recurrence</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>ODE</span>
            <MathTex tex={presetMeta.odeTex} />
          </div>
          <div className="readout-row">
            <span>Recurrence</span>
            <MathTex tex={presetMeta.recurrenceTex} />
          </div>
          <div className="readout-row">
            <span>Non-zero Terms</span>
            <span className="mono-val" style={{ textAlign: 'right', fontSize: '0.73rem' }}>
              {nonZeroCoeffs
                .map((c) => `a${c.index}=${formatNum(c.value, 3)}`)
                .join(', ')}
            </span>
          </div>
          <div className="readout-row">
            <span>Probe Error</span>
            <span className="mono-val">
              {probeError < 100 ? formatNum(probeError, 4) : '> 100'}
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

export default SeriesSolutionsOdeViz;
