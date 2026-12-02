import { useId, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  A_MAX,
  A_MIN,
  FORCING_PRESETS,
  GHOST_Y0S,
  LINEAR_ODE_VIEWPORT,
  PROBE_T_MAX,
  PROBE_T_MIN,
  T_MAX,
  T_MIN,
  Y0_MAX,
  Y0_MIN,
  computeSineResponse,
  evaluateLinearOde,
  getForcingPreset,
  sampleForcingCurve,
  sampleParticularCurve,
  sampleSolutionCurve,
  type ForcingPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: ForcingPresetId;
  a: number;
  y0: number;
  tProbe: number;
  showForcing: boolean;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'funnel-to-steady',
    title: '1. All paths forget y₀ and merge onto yₚ(t)',
    description:
      'On constant forcing q(t) = 2a with a = 0.7, every ghost trajectory sheds its C·e^(−at) transient and funnels onto the single steady state yₚ = 2.0.',
    preset: 'constant',
    a: 0.7,
    y0: -2.0,
    tProbe: 1.6,
    showForcing: false,
  },
  {
    id: 'damping-crushes-transient',
    title: '2. Crank damping a to crush transients fast',
    description:
      'Raise a from 0.7 to 1.6 with y₀ = −2.0. Notice how the shaded transient gap |C|e^(−at) collapses in less than half the time.',
    preset: 'constant',
    a: 1.6,
    y0: -2.0,
    tProbe: 1.6,
    showForcing: false,
  },
  {
    id: 'sine-phase-lag',
    title: '3. Sinusoidal steady state lags behind forcing',
    description:
      'With q(t) = 2 sin(1.4t) and a = 0.6, solutions lock onto an oscillating steady state yₚ(t) whose peaks arrive later (and smaller) than the forcing wave q(t).',
    preset: 'sine',
    a: 0.6,
    y0: 2.6,
    tProbe: 2.5,
    showForcing: true,
  },
];

export function FirstOrderLinearViz() {
  const uid = useId().replace(/:/g, '');
  const clipId = `fol-clip-${uid}`;

  const [preset, setPreset] = useState<ForcingPresetId>('constant');
  const [a, setA] = useState<number>(0.7);
  const [y0, setY0] = useState<number>(-2.0);
  const [tProbe, setTProbe] = useState<number>(1.6);
  const [showForcing, setShowForcing] = useState<boolean>(false);
  const [dragging, setDragging] = useState<'y0' | 'probe' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('funnel-to-steady');

  const svgRef = useRef<SVGSVGElement | null>(null);

  const transform = useMemo(
    () => createPlotTransform(LINEAR_ODE_VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const presetMeta = getForcingPreset(preset);
  const probeEval = useMemo(
    () => evaluateLinearOde(preset, a, y0, tProbe),
    [preset, a, y0, tProbe],
  );
  const sineResp = useMemo(() => computeSineResponse(a), [a]);

  const ghostPaths = useMemo(
    () =>
      GHOST_Y0S.map((seed) =>
        buildPolylinePath(sampleSolutionCurve(preset, a, seed), transform),
      ),
    [preset, a, transform],
  );

  const particularPath = useMemo(
    () => buildPolylinePath(sampleParticularCurve(preset, a), transform),
    [preset, a, transform],
  );

  const forcingPath = useMemo(
    () => buildPolylinePath(sampleForcingCurve(preset, a), transform),
    [preset, a, transform],
  );

  const activePath = useMemo(
    () => buildPolylinePath(sampleSolutionCurve(preset, a, y0), transform),
    [preset, a, y0, transform],
  );

  const transientGapPolygon = useMemo(() => {
    const steps = 120;
    const topPts: string[] = [];
    const botPts: string[] = [];
    for (let i = 0; i <= steps; i += 1) {
      const t = T_MIN + ((T_MAX - T_MIN) * i) / steps;
      const ev = evaluateLinearOde(preset, a, y0, t);
      const sx = transform.toScreenX(t).toFixed(2);
      topPts.push(`${sx},${transform.toScreenY(ev.y).toFixed(2)}`);
      botPts.push(`${sx},${transform.toScreenY(ev.yp).toFixed(2)}`);
    }
    return [...topPts, ...botPts.reverse()].join(' ');
  }, [preset, a, y0, transform]);

  const clientToWorld = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { wx: tProbe, wy: y0 };
    const rect = svg.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH);
    const sy = clamp(((clientY - rect.top) / rect.height) * SVG_HEIGHT, 0, SVG_HEIGHT);
    return { wx: transform.toWorldX(sx), wy: transform.toWorldY(sy) };
  };

  const handleHandlePointerDown =
    (which: 'y0' | 'probe') => (event: React.PointerEvent<SVGGElement>) => {
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(which);
      setActivePromptId('');
    };

  const handleSvgPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    const { wx, wy } = clientToWorld(event.clientX, event.clientY);
    event.currentTarget.setPointerCapture(event.pointerId);
    setActivePromptId('');

    if (wx < 0.85) {
      setDragging('y0');
      setY0(clamp(wy, Y0_MIN, Y0_MAX));
    } else {
      setDragging('probe');
      setTProbe(clamp(wx, PROBE_T_MIN, PROBE_T_MAX));
    }
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const { wx, wy } = clientToWorld(event.clientX, event.clientY);
    if (dragging === 'y0') {
      setY0(clamp(wy, Y0_MIN, Y0_MAX));
    } else if (dragging === 'probe') {
      setTProbe(clamp(wx, PROBE_T_MIN, PROBE_T_MAX));
    }
  };

  const handleSvgPointerUp = () => setDragging(null);

  const selectPreset = (nextPreset: ForcingPresetId) => {
    setPreset(nextPreset);
    setShowForcing(nextPreset === 'sine');
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setA(prompt.a);
    setY0(prompt.y0);
    setTProbe(prompt.tProbe);
    setShowForcing(prompt.showForcing);
    setActivePromptId(prompt.id);
  };

  const zeroSx = transform.toScreenX(0);
  const y0Sy = transform.toScreenY(y0);
  const probeSx = transform.toScreenX(tProbe);
  const probeYSy = clamp(transform.toScreenY(probeEval.y), 14, SVG_HEIGHT - 14);
  const probeYpSy = clamp(transform.toScreenY(probeEval.yp), 14, SVG_HEIGHT - 14);
  const probeMidSy = 0.5 * (probeYSy + probeYpSy);

  const probeBadgeX =
    probeSx > SVG_WIDTH - 200 ? probeSx - 176 : probeSx + 14;
  const probeBadgeY = clamp(probeMidSy - 16, 20, SVG_HEIGHT - 46);

  const intuitionMessage = useMemo(() => {
    if (preset === 'sine') {
      return `At damping a = ${formatNum(a, 2)}, the transient e^(−${formatNum(a, 2)}t) fades out and every path locks onto yₚ(t) with amplitude ${formatNum(sineResp.amplitude, 2)} and lag Δt ≈ ${formatNum(sineResp.timeLag, 2)} behind q(t).`;
    }
    if (preset === 'ramp') {
      return `Every initial curve decays at rate e^(−${formatNum(a, 2)}t) onto the steady-state ramp yₚ(t) = ${formatNum(0.6 / a, 2)}t − ${formatNum(0.6 / (a * a), 2)}, trailing the input because of system inertia.`;
    }
    const halfLife = Math.LN2 / a;
    return `Every seed y₀ splits into yₚ = 2.0 plus a transient C·e^(−${formatNum(a, 2)}t) that halves every ${formatNum(halfLife, 2)} time units—so by t = ${formatNum(tProbe, 2)}, |C|e^(−at) shrinks to ${formatNum(probeEval.absTransient, 3)}.`;
  }, [preset, a, sineResp, tProbe, probeEval.absTransient]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose forcing function q(t)">
            {FORCING_PRESETS.map((item) => (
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

          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm ${showForcing ? 'is-selected' : ''}`}
              onClick={() => {
                setShowForcing((prev) => !prev);
                setActivePromptId('');
              }}
            >
              {showForcing ? 'Hide q(t)' : 'Show q(t)'}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => applyPrompt(DISCOVERY_PROMPTS[0])}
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
            onPointerDown={handleSvgPointerDown}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            aria-label="Interactive first-order linear ODE transient and steady-state visualization"
          >
            <defs>
              <clipPath id={clipId}>
                <rect x={0} y={0} width={SVG_WIDTH} height={SVG_HEIGHT} />
              </clipPath>
            </defs>

            <PlotGrid transform={transform} xLabel="t" yLabel="y" />

            <g clipPath={`url(#${clipId})`}>
              {/* Shaded transient gap |y(t) - y_p(t)| = |C|e^(-at) */}
              <polygon
                points={transientGapPolygon}
                fill="var(--math-delta-fill)"
              />

              {/* Faint ghost trajectories from y0 = -2, -1, 0, 1, 2, 3 */}
              {ghostPaths.map((d, idx) => (
                <path
                  key={`ghost-${GHOST_Y0S[idx]}`}
                  d={d}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth={1.35}
                  opacity={0.26}
                />
              ))}

              {/* Optional forcing curve q(t) */}
              {showForcing && (
                <path
                  d={forcingPath}
                  fill="none"
                  stroke="var(--math-secant)"
                  strokeWidth={1.8}
                  strokeDasharray="3 4"
                  opacity={0.75}
                />
              )}

              {/* Steady-state particular solution y_p(t) */}
              <path
                d={particularPath}
                fill="none"
                stroke="var(--math-area)"
                strokeWidth={2.5}
                strokeDasharray="7 5"
              />

              {/* Highlighted solution y(t) */}
              <path
                d={activePath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth="var(--math-curve-width)"
                style={{ filter: 'var(--math-glow)' }}
              />

              {/* Vertical probe line & transient gap bar */}
              <line
                x1={probeSx}
                y1={0}
                x2={probeSx}
                y2={SVG_HEIGHT}
                stroke="var(--math-axis)"
                strokeWidth={1}
                strokeDasharray="4 4"
                opacity={0.55}
              />
              <line
                x1={probeSx}
                y1={probeYpSy}
                x2={probeSx}
                y2={probeYSy}
                stroke="var(--math-secant)"
                strokeWidth={3}
                strokeLinecap="round"
              />
              <circle
                cx={probeSx}
                cy={probeYpSy}
                r={5.5}
                fill="var(--math-area)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
              />

              {/* Draggable probe handle */}
              <g
                onPointerDown={handleHandlePointerDown('probe')}
                style={{ cursor: 'ew-resize' }}
              >
                <circle cx={probeSx} cy={probeYSy} r={22} fill="transparent" />
                <circle
                  cx={probeSx}
                  cy={probeYSy}
                  r={7.5}
                  fill="var(--math-handle-q)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2.2}
                />
              </g>

              {/* Transient gap badge */}
              <g transform={`translate(${probeBadgeX}, ${probeBadgeY})`}>
                <rect
                  width={162}
                  height={32}
                  rx={6}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-secant)"
                  strokeWidth={1.2}
                />
                <text
                  x={10}
                  y={20}
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-secant)"
                >
                  |transient| = {formatNum(probeEval.absTransient, 3)}
                </text>
              </g>

              {/* Draggable y0 handle on t = 0 */}
              <g
                onPointerDown={handleHandlePointerDown('y0')}
                style={{ cursor: 'ns-resize' }}
              >
                <circle cx={zeroSx + 4} cy={y0Sy} r={24} fill="transparent" />
                <circle
                  cx={zeroSx + 5}
                  cy={y0Sy}
                  r={8}
                  fill="var(--math-handle-p)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2.4}
                />
                <rect
                  x={48}
                  y={clamp(y0Sy - 13, 14, SVG_HEIGHT - 36)}
                  width={98}
                  height={24}
                  rx={6}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-handle-p)"
                  strokeWidth={1.3}
                />
                <text
                  x={97}
                  y={clamp(y0Sy + 3, 30, SVG_HEIGHT - 20)}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-handle-p)"
                >
                  y₀ = {formatNum(y0, 2)}
                </text>
              </g>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Active <MathTex tex={String.raw`y(t) = y_p(t) + Ce^{-at}`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            Steady state <MathTex tex={presetMeta.particularTex} />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                background: 'var(--math-delta-stroke)',
                height: '8px',
                opacity: 0.55,
              }}
            />
            Transient gap <MathTex tex={String.raw`|C|e^{-at}`} />
          </span>
          {showForcing && (
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
              Forcing <MathTex tex={presetMeta.forcingTex} />
            </span>
          )}
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Initial value y₀</span>
              <span className="mono-val">{formatNum(y0, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={Y0_MIN}
              max={Y0_MAX}
              step={0.05}
              value={y0}
              onChange={(e) => {
                setY0(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Damping / rate a</span>
              <span className="mono-val">{formatNum(a, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={A_MIN}
              max={A_MAX}
              step={0.05}
              value={a}
              onChange={(e) => {
                setA(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Inspect time t</span>
              <span className="mono-val">{formatNum(tProbe, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={PROBE_T_MIN}
              max={PROBE_T_MAX}
              step={0.05}
              value={tProbe}
              onChange={(e) => {
                setTProbe(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Transient Decay Meets Steady Forcing</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Linear ODE</span>
            <MathTex
              tex={String.raw`y' + ${formatNum(a, 2)}\,y = ${preset === 'constant' ? formatNum(2 * a, 2) : preset === 'sine' ? String.raw`2\sin(1.4t)` : String.raw`0.6t`}`}
            />
          </div>
          <div className="readout-row">
            <span>Transient coeff C</span>
            <MathTex
              tex={String.raw`y_0 - y_p(0) = ${formatNum(probeEval.constantC, 2)}`}
            />
          </div>
          <div className="readout-row">
            <span>Steady state at t = {formatNum(tProbe, 2)}</span>
            <span className="mono-val" style={{ color: 'var(--math-area)' }}>
              {formatNum(probeEval.yp, 3)}
            </span>
          </div>
          <div className="readout-row">
            <span>Transient at t = {formatNum(tProbe, 2)}</span>
            <span className="mono-val" style={{ color: 'var(--math-secant)' }}>
              {probeEval.transient >= 0 ? '+' : ''}
              {formatNum(probeEval.transient, 3)}
            </span>
          </div>
          <div className="readout-row">
            <span>Total y({formatNum(tProbe, 2)})</span>
            <span className="mono-val" style={{ color: 'var(--math-curve)' }}>
              {formatNum(probeEval.y, 3)}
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

export default FirstOrderLinearViz;
