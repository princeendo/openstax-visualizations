import { useMemo, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { Axes3D } from '../shared/Axes3D';
import { clamp, formatNum } from '../shared/plot';
import {
  add3,
  arrowHead2D,
  build3DPolylinePath,
  project3D,
  scale3,
  type Camera3D,
} from '../shared/projection3d';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import {
  VECTOR_CALC_PRESETS,
  evaluateVectorCalc,
  evaluateVectorPos,
  getVectorCalcPreset,
  sampleVectorCalcCurve,
  type VectorCalcPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;
const PANE_SPLIT_X = 532;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: VectorCalcPresetId;
  t: number;
  h: number;
  showIntegral: boolean;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'finite-limit',
    title: '1. Dividing by Δt keeps the arrow finite',
    description:
      'Compare raw chord Δr (faint dashed) with scaled (r(t+Δt) − r(t))/Δt (amber) as Δt shrinks from 0.80 down to 0.05: the raw chord vanishes, while the scaled secant snaps onto r\'(t).',
    preset: 'elliptic-wave',
    t: 0.85,
    h: 0.08,
    showIntegral: false,
  },
  {
    id: 'orthogonal-circle',
    title: '2. Constant radius keeps r(t) · r\'(t) = 0',
    description:
      'On the Helix at t = 0 (z = 0), position r(0) and velocity r\'(0) are perpendicular (dot product = 0). In fact x·x\' + y·y\' = 0 everywhere because the xy radius stays 2!',
    preset: 'helix',
    t: 0,
    h: 0.55,
    showIntegral: false,
  },
  {
    id: 'componentwise',
    title: '3. Derivatives & integrals work componentwise',
    description:
      'Watch the three right-hand sparklines for x(t), y(t), and z(t): each 1D secant chord turns into its own 1D tangent, and toggling Component Integrals shades the signed area under each coordinate.',
    preset: 'twisted-cubic',
    t: 1.05,
    h: 0.45,
    showIntegral: true,
  },
];

type CompKey = 'x' | 'y' | 'z';

export function VectorFuncCalculusViz() {
  const [preset, setPreset] = useState<VectorCalcPresetId>('helix');
  const [t, setT] = useState<number>(0.7);
  const [h, setH] = useState<number>(0.75);
  const [showIntegral, setShowIntegral] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const { yaw, pitch, resetView, isOrbiting, orbitHandlers } = useOrbitCamera({
    yaw: 0.65,
    pitch: 0.43,
  });

  const presetMeta = getVectorCalcPreset(preset);
  const ev = useMemo(() => evaluateVectorCalc(preset, t, h), [preset, t, h]);

  const camera: Camera3D = useMemo(
    () => ({
      yaw,
      pitch,
      scale: 65,
      cx: 270,
      cy: 285,
      distance: 18,
    }),
    [yaw, pitch],
  );

  const curveEnd = Math.max(presetMeta.tMax, ev.t + ev.h);
  const fullCurvePoints = useMemo(
    () => sampleVectorCalcCurve(preset, presetMeta.tMin, curveEnd, 200),
    [preset, presetMeta.tMin, curveEnd],
  );
  const sweptCurvePoints = useMemo(() => {
    const frac = (ev.t - presetMeta.tMin) / Math.max(1e-6, curveEnd - presetMeta.tMin);
    const steps = Math.max(8, Math.round(frac * 180));
    return sampleVectorCalcCurve(preset, presetMeta.tMin, ev.t, steps);
  }, [preset, presetMeta.tMin, ev.t, curveEnd]);

  const fullCurvePath = useMemo(
    () => build3DPolylinePath(fullCurvePoints, camera),
    [fullCurvePoints, camera],
  );
  const sweptCurvePath = useMemo(
    () => build3DPolylinePath(sweptCurvePoints, camera),
    [sweptCurvePoints, camera],
  );

  const pProj = useMemo(() => project3D(ev.p, camera), [ev.p, camera]);
  const qProj = useMemo(() => project3D(ev.q, camera), [ev.q, camera]);

  const secantTipWorld = useMemo(
    () => add3(ev.p, scale3(ev.secantQuotient, presetMeta.vectorScale)),
    [ev.p, ev.secantQuotient, presetMeta.vectorScale],
  );
  const derivTipWorld = useMemo(
    () => add3(ev.p, scale3(ev.derivative, presetMeta.vectorScale)),
    [ev.p, ev.derivative, presetMeta.vectorScale],
  );

  const secantTipProj = useMemo(() => project3D(secantTipWorld, camera), [secantTipWorld, camera]);
  const derivTipProj = useMemo(() => project3D(derivTipWorld, camera), [derivTipWorld, camera]);

  const chordArrow = useMemo(() => arrowHead2D(pProj, qProj, 7), [pProj, qProj]);
  const secantArrow = useMemo(() => arrowHead2D(pProj, secantTipProj, 9), [pProj, secantTipProj]);
  const derivArrow = useMemo(() => arrowHead2D(pProj, derivTipProj, 9), [pProj, derivTipProj]);

  // Right-pane 1D sparklines for x(t), y(t), z(t)
  const sparklines = useMemo(() => {
    const boxX = 548;
    const boxW = 236;
    const boxH = 148;
    const boxTops = [44, 206, 368];
    const keys: CompKey[] = ['x', 'y', 'z'];
    const labels: Record<CompKey, string> = {
      x: 'x(t)',
      y: 'y(t)',
      z: 'z(t)',
    };
    const tDomainMin = presetMeta.tMin;
    const tDomainMax = Math.max(presetMeta.tMax, presetMeta.tMax + 0.8);
    const tSpan = Math.max(1e-6, tDomainMax - tDomainMin);

    const sampleCount = 120;
    const rawSamples = Array.from({ length: sampleCount + 1 }, (_, i) => {
      const u = tDomainMin + (tSpan * i) / sampleCount;
      return { u, vec: evaluateVectorPos(preset, u) };
    });

    return keys.map((key, idx) => {
      const boxY = boxTops[idx];
      let minVal = 0;
      let maxVal = 0;
      for (const s of rawSamples) {
        const v = s.vec[key];
        if (v < minVal) minVal = v;
        if (v > maxVal) maxVal = v;
      }
      const pad = Math.max(0.45, (maxVal - minVal) * 0.2);
      const vMin = minVal - pad;
      const vMax = maxVal + pad;
      const vSpan = Math.max(1e-6, vMax - vMin);

      const toX = (u: number) => boxX + 12 + ((u - tDomainMin) / tSpan) * (boxW - 24);
      const toY = (val: number) => boxY + boxH - 16 - ((val - vMin) / vSpan) * (boxH - 42);

      const curvePts = rawSamples.map((s) => `${toX(s.u).toFixed(1)},${toY(s.vec[key]).toFixed(1)}`);
      const curvePath = `M ${curvePts.join(' L ')}`;

      const yZero = toY(0);
      const clampedT = clamp(ev.t, tDomainMin, tDomainMax);
      const clampedTH = clamp(ev.t + ev.h, tDomainMin, tDomainMax);

      // Signed area fill from tMin to t
      const areaSteps = 50;
      const areaTopPts: string[] = [];
      for (let i = 0; i <= areaSteps; i += 1) {
        const u = tDomainMin + ((clampedT - tDomainMin) * i) / areaSteps;
        const val = evaluateVectorPos(preset, u)[key];
        areaTopPts.push(`${toX(u).toFixed(1)},${toY(val).toFixed(1)}`);
      }
      const areaPath =
        areaTopPts.length >= 2
          ? `M ${toX(tDomainMin).toFixed(1)},${yZero.toFixed(1)} L ${areaTopPts.join(' L ')} L ${toX(clampedT).toFixed(1)},${yZero.toFixed(1)} Z`
          : '';

      const pVal = ev.p[key];
      const qVal = ev.q[key];
      const dVal = ev.derivative[key];

      const pSx = toX(clampedT);
      const pSy = toY(pVal);
      const qSx = toX(clampedTH);
      const qSy = toY(qVal);

      const tangHalfDt = Math.min(0.55, tSpan * 0.14);
      const t1 = clampedT - tangHalfDt;
      const t2 = clampedT + tangHalfDt;
      const tangLine = {
        x1: toX(t1),
        y1: toY(pVal - dVal * tangHalfDt),
        x2: toX(t2),
        y2: toY(pVal + dVal * tangHalfDt),
      };

      return {
        key,
        label: labels[key],
        boxX,
        boxY,
        boxW,
        boxH,
        yZero,
        curvePath,
        areaPath,
        pSx,
        pSy,
        qSx,
        qSy,
        tangLine,
        pVal,
        dVal,
        intVal: ev.integralComponents[key],
      };
    });
  }, [preset, presetMeta.tMin, presetMeta.tMax, ev]);

  const selectPreset = (id: VectorCalcPresetId) => {
    const meta = getVectorCalcPreset(id);
    setPreset(id);
    setT(meta.defaultT);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setT(prompt.t);
    setH(prompt.h);
    setShowIntegral(prompt.showIntegral);
    setActivePromptId(prompt.id);
  };

  const insightText = useMemo(() => {
    if (ev.h <= 0.15) {
      return `With Δt = ${formatNum(ev.h, 2)}, the scaled secant quotient is within ${formatNum(ev.alignmentDeg, 1)}° of the exact tangent vector r'(t)!`;
    }
    if (preset === 'helix' && Math.abs(ev.dotPosVel) < 0.08) {
      return `Near t = 0 on the Helix, r(t) · r'(t) ≈ 0! Because x² + y² = 4 stays constant, velocity is perpendicular to the radial direction.`;
    }
    return `Raw chord Δr shrinks toward zero as Δt → 0, but dividing by Δt stretches it into (r(t+Δt) − r(t))/Δt, aligning with r'(t) in all 3 components.`;
  }, [ev.h, ev.alignmentDeg, ev.dotPosVel, preset]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Space curve presets">
            {VECTOR_CALC_PRESETS.map((item) => (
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
              className={`btn btn-sm ${showIntegral ? 'is-selected' : ''}`}
              onClick={() => {
                setShowIntegral((v) => !v);
                setActivePromptId('');
              }}
            >
              Component Integrals
            </button>
            <button type="button" className="btn btn-sm" onClick={resetView}>
              Reset View
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            role="img"
            aria-label={`Vector function calculus for ${presetMeta.label} at t = ${formatNum(ev.t, 2)} with step Δt = ${formatNum(ev.h, 2)}`}
          >
            <defs>
              <clipPath id="vfc-3d-clip">
                <rect x={0} y={0} width={PANE_SPLIT_X} height={SVG_HEIGHT} />
              </clipPath>
              {sparklines.map((sp) => (
                <clipPath key={`clip-${sp.key}`} id={`vfc-spark-${sp.key}`}>
                  <rect
                    x={sp.boxX + 1}
                    y={sp.boxY + 22}
                    width={sp.boxW - 2}
                    height={sp.boxH - 23}
                  />
                </clipPath>
              ))}
            </defs>

            {/* Left 3D Pane (Orbitable) */}
            <g
              clipPath="url(#vfc-3d-clip)"
              style={{ cursor: isOrbiting ? 'grabbing' : 'grab' }}
              {...orbitHandlers}
            >
              <rect x={0} y={0} width={PANE_SPLIT_X} height={SVG_HEIGHT} fill="transparent" />

              <Axes3D camera={camera} range={3.2} />

              {/* Full curve */}
              <path
                d={fullCurvePath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth="var(--math-curve-width)"
                strokeLinecap="round"
                opacity={showIntegral ? 0.36 : 0.9}
                style={{ filter: 'var(--math-glow)' }}
              />

              {/* Swept accumulation segment */}
              {showIntegral && sweptCurvePath && (
                <path
                  d={sweptCurvePath}
                  fill="none"
                  stroke="var(--math-area)"
                  strokeWidth={3.6}
                  strokeLinecap="round"
                />
              )}

              {/* Raw chord Δr = r(t+h) - r(t) */}
              <line
                x1={pProj.x}
                y1={pProj.y}
                x2={qProj.x}
                y2={qProj.y}
                stroke="var(--math-delta-stroke)"
                strokeWidth={2}
                strokeDasharray="5 4"
              />
              {chordArrow && <polygon points={chordArrow} fill="var(--math-delta-stroke)" />}

              {/* Exact tangent derivative vector r'(t) */}
              <line
                x1={pProj.x}
                y1={pProj.y}
                x2={derivTipProj.x}
                y2={derivTipProj.y}
                stroke="var(--math-tangent)"
                strokeWidth={2.9}
                strokeLinecap="round"
              />
              {derivArrow && <polygon points={derivArrow} fill="var(--math-tangent)" />}

              {/* Scaled secant difference quotient (r(t+h) - r(t))/h */}
              <line
                x1={pProj.x}
                y1={pProj.y}
                x2={secantTipProj.x}
                y2={secantTipProj.y}
                stroke="var(--math-secant)"
                strokeWidth={2.6}
                strokeLinecap="round"
              />
              {secantArrow && <polygon points={secantArrow} fill="var(--math-secant)" />}

              {/* Point Q = r(t+h) */}
              <circle
                cx={qProj.x}
                cy={qProj.y}
                r={6.5}
                fill="var(--math-handle-q)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
              />
              <g
                transform={`translate(${clamp(qProj.x + 10, 12, PANE_SPLIT_X - 60)}, ${clamp(qProj.y - 24, 12, SVG_HEIGHT - 28)})`}
              >
                <rect
                  width={44}
                  height={20}
                  rx={4}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-handle-q)"
                  strokeWidth={1}
                />
                <text
                  x={22}
                  y={14}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--text-primary)"
                >
                  Q
                </text>
              </g>

              {/* Point P = r(t) */}
              <circle
                cx={pProj.x}
                cy={pProj.y}
                r={7.5}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.4}
              />
              <g
                transform={`translate(${clamp(pProj.x - 52, 12, PANE_SPLIT_X - 60)}, ${clamp(pProj.y + 10, 12, SVG_HEIGHT - 28)})`}
              >
                <rect
                  width={44}
                  height={20}
                  rx={4}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-handle-p)"
                  strokeWidth={1}
                />
                <text
                  x={22}
                  y={14}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--text-primary)"
                >
                  P
                </text>
              </g>

              {/* Top-left HUD */}
              <g transform="translate(14, 14)">
                <rect
                  width={266}
                  height={52}
                  rx={8}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-callout-border)"
                  strokeWidth={1.2}
                />
                <text
                  x={12}
                  y={22}
                  fontSize="11.5"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--text-primary)"
                >
                  Δt = {formatNum(ev.h, 2)} | angle = {formatNum(ev.alignmentDeg, 1)}°
                </text>
                <text
                  x={12}
                  y={40}
                  fontSize="10.5"
                  fontFamily="var(--font-mono)"
                  fill="var(--text-secondary)"
                >
                  |Δr| = {formatNum(ev.chordLength, 2)} → |Δr/Δt| = {formatNum(ev.secantLength, 2)}
                </text>
              </g>

              {/* Bottom-left orbit cue */}
              <g transform={`translate(14, ${SVG_HEIGHT - 36})`}>
                <rect
                  width={196}
                  height={24}
                  rx={6}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-callout-border)"
                  strokeWidth={1}
                />
                <text
                  x={10}
                  y={16}
                  fontSize="10.5"
                  fontFamily="var(--font-mono)"
                  fill="var(--text-muted)"
                >
                  Drag 3D pane to orbit
                </text>
              </g>
            </g>

            {/* Pane divider */}
            <line
              x1={PANE_SPLIT_X}
              y1={12}
              x2={PANE_SPLIT_X}
              y2={SVG_HEIGHT - 12}
              stroke="var(--math-grid-major)"
              strokeWidth={1.4}
            />

            {/* Right Pane Header */}
            <g transform="translate(548, 12)">
              <rect
                width={236}
                height={24}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={118}
                y={16}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-sans)"
                fill="var(--text-primary)"
              >
                Componentwise Calculus
              </text>
            </g>

            {/* 3 Stacked 1D Sparklines */}
            {sparklines.map((sp) => (
              <g key={sp.key}>
                <rect
                  x={sp.boxX}
                  y={sp.boxY}
                  width={sp.boxW}
                  height={sp.boxH}
                  rx={8}
                  fill="var(--bg-subtle)"
                  fillOpacity={0.55}
                  stroke="var(--math-callout-border)"
                  strokeWidth={1}
                />
                <text
                  x={sp.boxX + 10}
                  y={sp.boxY + 16}
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--text-primary)"
                >
                  {sp.label} = {formatNum(sp.pVal, 2)}
                </text>
                <text
                  x={sp.boxX + sp.boxW - 10}
                  y={sp.boxY + 16}
                  textAnchor="end"
                  fontSize="10.5"
                  fontFamily="var(--font-mono)"
                  fill={showIntegral ? 'var(--math-area)' : 'var(--math-tangent)'}
                >
                  {showIntegral
                    ? `∫=${formatNum(sp.intVal, 2)}`
                    : `d/dt=${formatNum(sp.dVal, 2)}`}
                </text>

                <g clipPath={`url(#vfc-spark-${sp.key})`}>
                  {/* Zero baseline */}
                  <line
                    x1={sp.boxX + 8}
                    y1={sp.yZero}
                    x2={sp.boxX + sp.boxW - 8}
                    y2={sp.yZero}
                    stroke="var(--math-axis)"
                    strokeWidth={0.9}
                    opacity={0.45}
                  />

                  {/* Signed area under component curve */}
                  {showIntegral && sp.areaPath && (
                    <path
                      d={sp.areaPath}
                      fill="var(--math-area)"
                      fillOpacity={0.24}
                    />
                  )}

                  {/* Component 1D curve */}
                  <path
                    d={sp.curvePath}
                    fill="none"
                    stroke="var(--math-curve)"
                    strokeWidth={2.0}
                  />

                  {/* Vertical cursor at t */}
                  <line
                    x1={sp.pSx}
                    y1={sp.boxY + 24}
                    x2={sp.pSx}
                    y2={sp.boxY + sp.boxH - 6}
                    stroke="var(--math-axis)"
                    strokeWidth={1}
                    strokeDasharray="3 3"
                    opacity={0.55}
                  />

                  {/* 1D tangent line */}
                  <line
                    x1={sp.tangLine.x1}
                    y1={sp.tangLine.y1}
                    x2={sp.tangLine.x2}
                    y2={sp.tangLine.y2}
                    stroke="var(--math-tangent)"
                    strokeWidth={2}
                  />

                  {/* 1D secant chord */}
                  <line
                    x1={sp.pSx}
                    y1={sp.pSy}
                    x2={sp.qSx}
                    y2={sp.qSy}
                    stroke="var(--math-secant)"
                    strokeWidth={2}
                    strokeDasharray="4 2"
                  />

                  {/* P and Q dots on sparkline */}
                  <circle
                    cx={sp.qSx}
                    cy={sp.qSy}
                    r={4}
                    fill="var(--math-handle-q)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={1.2}
                  />
                  <circle
                    cx={sp.pSx}
                    cy={sp.pSy}
                    r={4.5}
                    fill="var(--math-handle-p)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={1.3}
                  />
                </g>
              </g>
            ))}
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-delta-stroke)' }} />
            Chord <MathTex tex={String.raw`\Delta\vec{r}`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            Scaled <MathTex tex={String.raw`\frac{\vec{r}(t+\Delta t)-\vec{r}(t)}{\Delta t}`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Tangent <MathTex tex={String.raw`\vec{r}\,'(t)`} />
          </span>
          {showIntegral && (
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
              Swept / <MathTex tex={String.raw`\int \vec{r}(u)\,du`} />
            </span>
          )}
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Parameter t</span>
              <span className="mono-val">{formatNum(ev.t, 3)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={presetMeta.tMin}
              max={presetMeta.tMax}
              step={0.02}
              value={ev.t}
              onChange={(e) => {
                setT(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Step Δt (shrink toward 0)</span>
              <span className="mono-val">{formatNum(ev.h, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0.05}
              max={1.5}
              step={0.01}
              value={ev.h}
              onChange={(e) => {
                setH(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Secant Chord Becomes Velocity</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row" style={{ flexWrap: 'wrap' }}>
            <span>Curve</span>
            <MathTex tex={presetMeta.formulaTex} />
          </div>
          <div className="readout-row" style={{ flexWrap: 'wrap' }}>
            <span>Derivative</span>
            <MathTex tex={presetMeta.derivTex} />
          </div>
          <div className="readout-row">
            <span>Secant ratio</span>
            <MathTex
              tex={String.raw`\langle ${formatNum(ev.secantQuotient.x, 2)},\; ${formatNum(ev.secantQuotient.y, 2)},\; ${formatNum(ev.secantQuotient.z, 2)} \rangle`}
            />
          </div>
          <div className="readout-row">
            <span>Exact velocity</span>
            <MathTex
              tex={String.raw`\langle ${formatNum(ev.derivative.x, 2)},\; ${formatNum(ev.derivative.y, 2)},\; ${formatNum(ev.derivative.z, 2)} \rangle`}
            />
          </div>
          <div className="readout-row">
            <span>Alignment & dot</span>
            <MathTex
              tex={String.raw`\theta = ${formatNum(ev.alignmentDeg, 1)}^\circ,\quad \vec{r}\cdot\vec{r}\,' = ${formatNum(ev.dotPosVel, 2)}`}
            />
          </div>
        </div>

        <div className="insight-callout">{insightText}</div>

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

export default VectorFuncCalculusViz;
