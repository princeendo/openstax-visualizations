import { useEffect, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  LOOP_CROSSING_T,
  PARAM_CALC_PRESETS,
  type ParamCalcPresetId,
  evaluateParamCalc,
  findNearestParamCalcT,
  getCriticalFeatures,
  getParamCalcPreset,
  sampleParamCalcCurve,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: ParamCalcPresetId;
  t: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'two-slopes-crossing',
    title: '1. Two different slopes at the same crossing (1, 0)',
    description:
      'At t = √3 ≈ 1.73, the particle crosses (1, 0) with slope dy/dx = +√3 ≈ +1.73. Compare the ghost tangent from t = −√3 where it passed (1, 0) earlier with slope −√3!',
    preset: 'loop',
    t: LOOP_CROSSING_T,
  },
  {
    id: 'vertical-tangent',
    title: '2. Vertical tangent where dx/dt = 0',
    description:
      'At t = 0 on the cubic loop, dx/dt = 0 while dy/dt = −3 ≠ 0. The velocity vector points straight down and dy/dx blows up into a vertical tangent.',
    preset: 'loop',
    t: 0,
  },
  {
    id: 'cusp-stall',
    title: '3. Cusp stall where BOTH rates hit zero',
    description:
      'At the top tip (0, 2.6) of the astroid (t = π/2), BOTH dx/dt = 0 and dy/dt = 0! The particle stalls completely before reversing into a sharp cusp.',
    preset: 'astroid',
    t: Math.PI / 2,
  },
];

export function ParametricCalculusViz() {
  const [preset, setPreset] = useState<ParamCalcPresetId>('loop');
  const [t, setT] = useState<number>(1.35);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const lastTimeRef = useRef<number | null>(null);

  const presetMeta = getParamCalcPreset(preset);
  const ev = useMemo(() => evaluateParamCalc(preset, t), [preset, t]);

  const transform = useMemo(
    () => createPlotTransform(presetMeta.viewport, SVG_WIDTH, SVG_HEIGHT),
    [presetMeta.viewport],
  );

  const curvePath = useMemo(() => {
    const pts = sampleParamCalcCurve(preset, 320);
    return buildPolylinePath(pts, transform);
  }, [preset, transform]);

  const features = useMemo(() => getCriticalFeatures(preset), [preset]);

  useEffect(() => {
    if (!isPlaying) {
      lastTimeRef.current = null;
      return;
    }
    let rafId = 0;
    const speed = (presetMeta.tMax - presetMeta.tMin) / 7.5;
    const tick = (now: number) => {
      if (lastTimeRef.current !== null) {
        const dt = Math.min(0.05, (now - lastTimeRef.current) / 1000);
        setT((prev) => {
          const next = prev + dt * speed;
          return next > presetMeta.tMax ? presetMeta.tMin : next;
        });
      }
      lastTimeRef.current = now;
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, presetMeta.tMin, presetMeta.tMax]);

  const selectPreset = (nextId: ParamCalcPresetId) => {
    const meta = getParamCalcPreset(nextId);
    setIsPlaying(false);
    setPreset(nextId);
    setT(meta.defaultT);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setIsPlaying(false);
    setPreset(prompt.preset);
    setT(prompt.t);
    setActivePromptId(prompt.id);
  };

  const clientToWorld = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { wx: ev.x, wy: ev.y };
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    const sy = ((clientY - rect.top) / rect.height) * SVG_HEIGHT;
    return {
      wx: transform.toWorldX(sx),
      wy: transform.toWorldY(sy),
    };
  };

  const handlePointerDown = (event: React.PointerEvent<SVGGElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsPlaying(false);
    setIsDragging(true);
    setActivePromptId('');
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!isDragging) return;
    const { wx, wy } = clientToWorld(event.clientX, event.clientY);
    setT(findNearestParamCalcT(preset, wx, wy, ev.t));
  };

  const handleSvgPointerUp = () => setIsDragging(false);

  const pSx = transform.toScreenX(ev.x);
  const pSy = transform.toScreenY(ev.y);

  // Tangent line segment endpoints (unit vector direction avoids division by zero at vertical tangents)
  const tangentEndpoints = useMemo(() => {
    if (ev.speed < 0.04) return null;
    const ux = ev.dx / ev.speed;
    const uy = ev.dy / ev.speed;
    const span = 12;
    return {
      x1: transform.toScreenX(ev.x - ux * span),
      y1: transform.toScreenY(ev.y - uy * span),
      x2: transform.toScreenX(ev.x + ux * span),
      y2: transform.toScreenY(ev.y + uy * span),
    };
  }, [ev.x, ev.y, ev.dx, ev.dy, ev.speed, transform]);

  // Other crossing branch ghost tangent on loop near (1, 0)
  const ghostCrossingTangent = useMemo(() => {
    if (preset !== 'loop' || Math.abs(Math.abs(ev.t) - LOOP_CROSSING_T) > 0.14) {
      return null;
    }
    const otherT = ev.t >= 0 ? -LOOP_CROSSING_T : LOOP_CROSSING_T;
    const other = evaluateParamCalc('loop', otherT);
    const ux = other.dx / other.speed;
    const uy = other.dy / other.speed;
    const span = 12;
    return {
      x1: transform.toScreenX(other.x - ux * span),
      y1: transform.toScreenY(other.y - uy * span),
      x2: transform.toScreenX(other.x + ux * span),
      y2: transform.toScreenY(other.y + uy * span),
    };
  }, [preset, ev.t, transform]);

  // Velocity vector screen coordinates
  const vxWorld = ev.x + ev.dx * presetMeta.vectorScale;
  const vyWorld = ev.y + ev.dy * presetMeta.vectorScale;
  const vxSx = transform.toScreenX(vxWorld);
  const vySy = transform.toScreenY(vyWorld);
  const vecLenPx = Math.hypot(vxSx - pSx, vySy - pSy);

  const arrowHeadPoints = useMemo(() => {
    if (vecLenPx < 8) return '';
    const angle = Math.atan2(vySy - pSy, vxSx - pSx);
    const headLen = 10;
    const leftX = vxSx - headLen * Math.cos(angle - Math.PI / 6);
    const leftY = vySy - headLen * Math.sin(angle - Math.PI / 6);
    const rightX = vxSx - headLen * Math.cos(angle + Math.PI / 6);
    const rightY = vySy - headLen * Math.sin(angle + Math.PI / 6);
    return `${vxSx.toFixed(1)},${vySy.toFixed(1)} ${leftX.toFixed(1)},${leftY.toFixed(1)} ${rightX.toFixed(1)},${rightY.toFixed(1)}`;
  }, [pSx, pSy, vxSx, vySy, vecLenPx]);

  const insightMessage = useMemo(() => {
    if (ev.tangentState === 'cusp') {
      return `Cusp stall! Both dx/dt ≈ 0 and dy/dt ≈ 0 here—so dy/dx = 0/0 is indeterminate and the tangent direction flips abruptly.`;
    }
    if (ev.tangentState === 'vertical') {
      return `Vertical tangent! dx/dt ≈ 0 while dy/dt = ${formatNum(ev.dy, 2)} ≠ 0. Horizontal motion pauses as vertical motion continues.`;
    }
    if (ev.tangentState === 'horizontal') {
      return `Horizontal tangent! dy/dt ≈ 0 while dx/dt = ${formatNum(ev.dx, 2)} ≠ 0, giving dy/dx = 0.`;
    }
    if (preset === 'loop' && Math.abs(Math.abs(ev.t) - LOOP_CROSSING_T) < 0.14) {
      return `Passing through (1, 0) with slope dy/dx = ${formatNum(ev.slope ?? 0, 2)}! Even though both branches share the same (x, y) coordinates, opposite signs of dx/dt give opposite tangent slopes.`;
    }
    return `Slope dy/dx = (${formatNum(ev.dy, 2)}) / (${formatNum(ev.dx, 2)}) = ${formatNum(ev.slope ?? 0, 2)}. Watch dx/dt and dy/dt change sign as the particle rounds bends.`;
  }, [ev, preset]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Parametric calculus presets">
            {PARAM_CALC_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`btn btn-sm ${preset === p.id ? 'is-selected' : ''}`}
                onClick={() => selectPreset(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className={`btn btn-sm ${isPlaying ? 'btn-primary' : ''}`}
            onClick={() => setIsPlaying((v) => !v)}
          >
            {isPlaying ? 'Pause' : 'Play'}
          </button>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            role="img"
            aria-label={`Parametric calculus view of ${presetMeta.label} at t = ${formatNum(ev.t, 2)}`}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
          >
            <defs>
              <clipPath id="pcalc-clip">
                <rect x={0} y={0} width={SVG_WIDTH} height={SVG_HEIGHT} />
              </clipPath>
            </defs>

            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            <g clipPath="url(#pcalc-clip)">
              {/* Curve */}
              <path
                d={curvePath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth="var(--math-curve-width)"
                strokeLinecap="round"
                style={{ filter: 'var(--math-glow)' }}
              />

              {/* Ghost other-branch tangent near cubic loop self-crossing */}
              {ghostCrossingTangent && (
                <line
                  x1={ghostCrossingTangent.x1}
                  y1={ghostCrossingTangent.y1}
                  x2={ghostCrossingTangent.x2}
                  y2={ghostCrossingTangent.y2}
                  stroke="var(--math-tangent)"
                  strokeWidth={2}
                  strokeDasharray="4 5"
                  opacity={0.45}
                />
              )}

              {/* Live tangent line */}
              {tangentEndpoints && (
                <line
                  x1={tangentEndpoints.x1}
                  y1={tangentEndpoints.y1}
                  x2={tangentEndpoints.x2}
                  y2={tangentEndpoints.y2}
                  stroke="var(--math-tangent)"
                  strokeWidth={2.3}
                  strokeDasharray="8 5"
                />
              )}

              {/* Velocity vector component legs (dx/dt and dy/dt) */}
              {vecLenPx >= 6 && (
                <g>
                  <line
                    x1={pSx}
                    y1={pSy}
                    x2={vxSx}
                    y2={pSy}
                    stroke="var(--math-delta-stroke)"
                    strokeWidth={1.7}
                    strokeDasharray="4 3"
                  />
                  <line
                    x1={vxSx}
                    y1={pSy}
                    x2={vxSx}
                    y2={vySy}
                    stroke="var(--math-delta-stroke)"
                    strokeWidth={1.7}
                    strokeDasharray="4 3"
                  />
                  <line
                    x1={pSx}
                    y1={pSy}
                    x2={vxSx}
                    y2={vySy}
                    stroke="var(--math-secant)"
                    strokeWidth={2.8}
                    strokeLinecap="round"
                  />
                  {arrowHeadPoints && (
                    <polygon points={arrowHeadPoints} fill="var(--math-secant)" />
                  )}
                  <g
                    transform={`translate(${clamp((pSx + vxSx) / 2 + 8, 12, SVG_WIDTH - 42)}, ${clamp((pSy + vySy) / 2 - 22, 12, SVG_HEIGHT - 30)})`}
                  >
                    <rect
                      width={26}
                      height={20}
                      rx={4}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-secant)"
                      strokeWidth={1}
                    />
                    <text
                      x={13}
                      y={14}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                      fill="var(--math-secant)"
                    >
                      v
                    </text>
                  </g>
                </g>
              )}

              {/* Critical feature markers (H, V, Cusp) */}
              {features.map((feat) => {
                const fx = transform.toScreenX(feat.x);
                const fy = transform.toScreenY(feat.y);
                const color =
                  feat.kind === 'horizontal'
                    ? 'var(--math-area)'
                    : feat.kind === 'vertical'
                      ? 'var(--math-tangent)'
                      : 'var(--math-secant)';
                const shortBadge =
                  feat.kind === 'horizontal'
                    ? 'H'
                    : feat.kind === 'vertical'
                      ? 'V'
                      : 'Cusp';
                const pillWidth = shortBadge === 'Cusp' ? 46 : 24;
                return (
                  <g
                    key={`${feat.kind}-${feat.t.toFixed(3)}`}
                    style={{ cursor: 'pointer' }}
                    onClick={() => {
                      setIsPlaying(false);
                      setT(feat.t);
                      setActivePromptId('');
                    }}
                  >
                    <circle cx={fx} cy={fy} r={14} fill="transparent" />
                    <circle
                      cx={fx}
                      cy={fy}
                      r={5.5}
                      fill="var(--math-canvas-bg)"
                      stroke={color}
                      strokeWidth={2.2}
                    />
                    <g
                      transform={`translate(${clamp(fx + 9, 10, SVG_WIDTH - pillWidth - 10)}, ${clamp(fy + 8, 12, SVG_HEIGHT - 26)})`}
                    >
                      <rect
                        width={pillWidth}
                        height={18}
                        rx={4}
                        fill="var(--math-callout-bg)"
                        stroke={color}
                        strokeWidth={1}
                      />
                      <text
                        x={pillWidth / 2}
                        y={13}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="700"
                        fontFamily="var(--font-mono)"
                        fill="var(--text-primary)"
                      >
                        {shortBadge}
                      </text>
                    </g>
                  </g>
                );
              })}
            </g>

            {/* Top-right HUD readout */}
            <g transform={`translate(${SVG_WIDTH - 268}, 14)`}>
              <rect
                width={254}
                height={54}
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
                v = ({formatNum(ev.dx, 2)}, {formatNum(ev.dy, 2)})
              </text>
              <text
                x={12}
                y={41}
                fontSize="11"
                fontFamily="var(--font-mono)"
                fill={
                  ev.tangentState === 'cusp'
                    ? 'var(--math-secant)'
                    : ev.tangentState === 'vertical'
                      ? 'var(--math-tangent)'
                      : ev.tangentState === 'horizontal'
                        ? 'var(--math-area)'
                        : 'var(--text-secondary)'
                }
              >
                {ev.tangentState === 'cusp'
                  ? 'Tangent: Cusp (0/0 stall)'
                  : ev.tangentState === 'vertical'
                    ? 'Tangent: Vertical (dx/dt = 0)'
                    : ev.tangentState === 'horizontal'
                      ? 'Tangent: Horizontal (dy/dx = 0)'
                      : `Slope dy/dx = ${formatNum(ev.slope ?? 0, 3)}`}
              </text>
            </g>

            {/* Draggable particle handle P(t) */}
            <g onPointerDown={handlePointerDown} style={{ cursor: 'grab' }}>
              <circle cx={pSx} cy={pSy} r={24} fill="transparent" />
              <circle
                cx={pSx}
                cy={pSy}
                r={9.5}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.8}
                style={{ filter: 'var(--math-glow)' }}
              />
              <g
                transform={`translate(${clamp(pSx - 68, 12, SVG_WIDTH - 144)}, ${clamp(pSy - 34, 12, SVG_HEIGHT - 32)})`}
              >
                <rect
                  width={132}
                  height={22}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-handle-p)"
                  strokeWidth={1.1}
                />
                <text
                  x={66}
                  y={15}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--text-primary)"
                >
                  P(t={formatNum(ev.t, 2)})
                </text>
              </g>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Trajectory <MathTex tex={String.raw`(x(t),\,y(t))`} />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                background:
                  'repeating-linear-gradient(90deg, var(--math-tangent) 0 6px, transparent 6px 9px)',
              }}
            />
            Tangent line
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            Velocity <MathTex tex={String.raw`\vec{v} = (x'(t),\,y'(t))`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            H: Horizontal (<MathTex tex={String.raw`y'=0`} />)
          </span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: '1fr' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Parameter t (or click H / V / Cusp markers)</span>
              <span className="mono-val">{formatNum(ev.t, 3)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={presetMeta.tMin}
              max={presetMeta.tMax}
              step={0.01}
              value={ev.t}
              onChange={(e) => {
                setIsPlaying(false);
                setT(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Slope Comes from Dividing Two Rates</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row" style={{ flexWrap: 'wrap' }}>
            <span>Curve</span>
            <MathTex tex={presetMeta.formulaTex} />
          </div>
          <div className="readout-row" style={{ flexWrap: 'wrap' }}>
            <span>Rates</span>
            <MathTex tex={presetMeta.derivTex} />
          </div>
          <div className="readout-row">
            <span>Horizontal rate</span>
            <MathTex tex={String.raw`\frac{dx}{dt} = ${formatNum(ev.dx, 3)}`} />
          </div>
          <div className="readout-row">
            <span>Vertical rate</span>
            <MathTex tex={String.raw`\frac{dy}{dt} = ${formatNum(ev.dy, 3)}`} />
          </div>
          <div className="readout-row">
            <span>Tangent slope</span>
            <MathTex
              tex={
                ev.tangentState === 'cusp'
                  ? String.raw`\frac{dy}{dx} = \frac{0}{0}\text{ (cusp)}`
                  : ev.tangentState === 'vertical'
                    ? String.raw`\frac{dy}{dx} = \text{undefined (vertical)}`
                    : String.raw`\frac{dy}{dx} = \frac{dy/dt}{dx/dt} = ${formatNum(ev.slope ?? 0, 3)}`
              }
            />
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

export default ParametricCalculusViz;
