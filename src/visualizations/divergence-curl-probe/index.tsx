import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { clamp, createPlotTransform, formatNum, type ViewportBounds } from '../shared/plot';
import { arrowHead2D } from '../shared/projection3d';
import {
  getProbeField,
  PROBE_FIELDS,
  sampleRingFlux,
  type ProbeFieldId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

// 1:1 geometric aspect ratio containing [-3.4, 3.4] x [-3.0, 3.0]
const Y_HALF = 3.0;
const X_HALF = (Y_HALF * SVG_WIDTH) / SVG_HEIGHT;
const VIEWPORT: ViewportBounds = {
  xMin: -X_HALF,
  xMax: X_HALF,
  yMin: -Y_HALF,
  yMax: Y_HALF,
};

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  fieldId: ProbeFieldId;
  px: number;
  py: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'shear-spin',
    title: '1. Straight shear spins the paddlewheel',
    description:
      'In Linear Shear ⟨y, 0⟩ every arrow points horizontally, yet stronger flow on top pushes the upper blades harder than the bottom blades—making curl = −1 (CW spin) with div = 0!',
    fieldId: 'shear',
    px: 0,
    py: 0.9,
  },
  {
    id: 'vortex-zero-div',
    title: '2. Pure vortex has zero divergence',
    description:
      'For ⟨−y, x⟩, fluid enters one side of the ring at the exact rate it exits the other, so div F = 0 everywhere while the paddlewheel spins CCW at curl = +2.',
    fieldId: 'vortex',
    px: 1.2,
    py: 0.9,
  },
  {
    id: 'dipole-flip',
    title: '3. Dragging across source → sink flips div F',
    description:
      'Start over the source at (−1.35, 0) where all rim arrows point outward (div > 0), then drag horizontally across x = 0 toward (+1.4, 0) to watch div F flip negative while curl stays 0.',
    fieldId: 'dipole',
    px: -1.35,
    py: 0.05,
  },
];

function MeterBar({
  value,
  maxAbs,
  positiveColor,
  negativeColor,
}: {
  value: number;
  maxAbs: number;
  positiveColor: string;
  negativeColor: string;
}) {
  const norm = clamp(value / maxAbs, -1, 1);
  const pct = Math.abs(norm) * 50;
  const leftPct = norm >= 0 ? 50 : 50 - pct;
  const color = norm >= 0 ? positiveColor : negativeColor;

  return (
    <div
      style={{
        position: 'relative',
        height: '8px',
        borderRadius: '999px',
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-color)',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: 0,
          bottom: 0,
          width: '1px',
          background: 'var(--border-strong)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: `${leftPct}%`,
          width: `${pct}%`,
          top: 0,
          bottom: 0,
          background: color,
          transition: 'left 60ms linear, width 60ms linear',
        }}
      />
    </div>
  );
}

export function DivergenceCurlProbeViz() {
  const [fieldId, setFieldId] = useState<ProbeFieldId>('dipole');
  const [px, setPx] = useState<number>(-1.35);
  const [py, setPy] = useState<number>(0.15);
  const [ringRadius, setRingRadius] = useState<number>(0.58);
  const [spinning, setSpinning] = useState<boolean>(true);
  const [wheelAngle, setWheelAngle] = useState<number>(0);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef<boolean>(false);

  const transform = useMemo(
    () => createPlotTransform(VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );
  const pxPerWorld = SVG_HEIGHT / (VIEWPORT.yMax - VIEWPORT.yMin);

  const field = useMemo(() => getProbeField(fieldId), [fieldId]);
  const probeEval = useMemo(() => field.evaluate(px, py), [field, px, py]);

  const ringFlux = useMemo(
    () => sampleRingFlux(field, px, py, ringRadius, 12),
    [field, px, py, ringRadius],
  );

  // Animate paddlewheel rotation proportional to local curl
  const curlRef = useRef<number>(probeEval.curl);
  curlRef.current = probeEval.curl;

  useEffect(() => {
    if (!spinning) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const omega = curlRef.current * 0.95;
      if (Math.abs(omega) > 1e-4) {
        setWheelAngle((prev) => (prev + omega * dt) % (Math.PI * 2));
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [spinning]);

  // Ambient vector field arrows
  const fieldArrows = useMemo(() => {
    const arrows: Array<{
      key: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      head: string;
      opacity: number;
    }> = [];
    for (let wx = -3.8; wx <= 3.81; wx += 0.63) {
      for (let wy = -2.5; wy <= 2.51; wy += 0.62) {
        const ev = field.evaluate(wx, wy);
        const mag = Math.hypot(ev.vx, ev.vy);
        if (mag < 1e-4) continue;
        const lenWorld = clamp(0.18 * Math.sqrt(mag), 0.14, 0.44);
        const ux = ev.vx / mag;
        const uy = ev.vy / mag;
        const x1 = transform.toScreenX(wx);
        const y1 = transform.toScreenY(wy);
        const x2 = transform.toScreenX(wx + ux * lenWorld);
        const y2 = transform.toScreenY(wy + uy * lenWorld);
        const head = arrowHead2D({ x: x1, y: y1 }, { x: x2, y: y2 }, 6.5);
        arrows.push({
          key: `vf-${wx.toFixed(2)}-${wy.toFixed(2)}`,
          x1,
          y1,
          x2,
          y2,
          head,
          opacity: clamp(0.24 + 0.18 * Math.min(mag, 3), 0.24, 0.56),
        });
      }
    }
    return arrows;
  }, [field, transform]);

  const moveProbeFromPointer = (event: PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const sx = ((event.clientX - rect.left) / rect.width) * SVG_WIDTH;
    const sy = ((event.clientY - rect.top) / rect.height) * SVG_HEIGHT;
    setPx(clamp(transform.toWorldX(sx), -3.4, 3.4));
    setPy(clamp(transform.toWorldY(sy), -2.4, 2.4));
    setActivePromptId('');
  };

  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    event.currentTarget.setPointerCapture(event.pointerId);
    draggingRef.current = true;
    moveProbeFromPointer(event);
  };

  const handlePointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (!draggingRef.current) return;
    moveProbeFromPointer(event);
  };

  const handlePointerUp = (event: PointerEvent<SVGSVGElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const probeScreenX = transform.toScreenX(px);
  const probeScreenY = transform.toScreenY(py);
  const ringScreenR = ringRadius * pxPerWorld;
  const wheelScreenR = Math.max(18, ringScreenR * 0.48);

  const divPositive = probeEval.divergence > 0.03;
  const divNegative = probeEval.divergence < -0.03;
  const ringColor = divPositive
    ? 'var(--math-area)'
    : divNegative
      ? 'var(--math-tangent)'
      : 'var(--math-axis)';

  const ringFill = divPositive
    ? 'var(--math-area)'
    : divNegative
      ? 'var(--math-tangent)'
      : 'var(--bg-subtle)';
  const ringFillOpacity =
    Math.abs(probeEval.divergence) < 0.03
      ? 0.22
      : clamp(0.14 + 0.12 * Math.min(Math.abs(probeEval.divergence), 3), 0.14, 0.34);

  // Spin indicator arc around paddlewheel
  const curlSign = probeEval.curl > 0.03 ? 1 : probeEval.curl < -0.03 ? -1 : 0;
  const spinArcR = wheelScreenR + 9;
  const spinArcStart = -Math.PI * 0.35;
  const spinArcEnd = Math.PI * 0.35;
  const arcSx = probeScreenX + spinArcR * Math.cos(spinArcStart);
  const arcSy = probeScreenY - spinArcR * Math.sin(spinArcStart);
  const arcEx = probeScreenX + spinArcR * Math.cos(spinArcEnd);
  const arcEy = probeScreenY - spinArcR * Math.sin(spinArcEnd);
  const spinHead =
    curlSign > 0
      ? arrowHead2D(
          { x: arcEx + 5, y: arcEy + 8 },
          { x: arcEx, y: arcEy },
          7.5,
        )
      : curlSign < 0
        ? arrowHead2D(
            { x: arcSx + 5, y: arcSy - 8 },
            { x: arcSx, y: arcSy },
            7.5,
          )
        : '';

  const applyPrompt = (p: DiscoveryPrompt) => {
    setFieldId(p.fieldId);
    setPx(p.px);
    setPy(p.py);
    setActivePromptId(p.id);
  };

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Vector field preset">
            {PROBE_FIELDS.map((f) => {
              const active = fieldId === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  className={`btn btn-sm preset-chip ${active ? 'is-selected is-active' : ''}`}
                  onClick={() => {
                    setFieldId(f.id);
                    setPx(f.defaultPos.x);
                    setPy(f.defaultPos.y);
                    setActivePromptId('');
                  }}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            className={`btn btn-sm preset-chip ${spinning ? 'is-selected is-active' : ''}`}
            aria-pressed={spinning}
            onClick={() => setSpinning((s) => !s)}
          >
            {spinning ? 'Pause Wheel' : 'Spin Wheel'}
          </button>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            role="img"
            aria-label="Interactive divergence ring and curl paddlewheel probe on 2D vector field"
            style={{ cursor: 'grab' }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            <rect x={0} y={0} width={SVG_WIDTH} height={SVG_HEIGHT} fill="var(--math-canvas-bg)" />
            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {/* Ambient vector field */}
            <g style={{ pointerEvents: 'none' }}>
              {fieldArrows.map((a) => (
                <g key={a.key} opacity={a.opacity}>
                  <line
                    x1={a.x1}
                    y1={a.y1}
                    x2={a.x2}
                    y2={a.y2}
                    stroke="var(--math-curve)"
                    strokeWidth={1.5}
                    strokeLinecap="round"
                  />
                  {a.head && <polygon points={a.head} fill="var(--math-curve)" />}
                </g>
              ))}
            </g>

            {/* Dipole source & sink markers */}
            {fieldId === 'dipole' && (
              <g style={{ pointerEvents: 'none' }}>
                {[
                  { x: -1.4, y: 0, label: 'Source (+)', color: 'var(--math-area)' },
                  { x: 1.4, y: 0, label: 'Sink (-)', color: 'var(--math-tangent)' },
                ].map((pole) => {
                  const sx = transform.toScreenX(pole.x);
                  const sy = transform.toScreenY(pole.y);
                  return (
                    <g key={pole.label}>
                      <circle
                        cx={sx}
                        cy={sy}
                        r={10}
                        fill="var(--math-callout-bg)"
                        stroke={pole.color}
                        strokeWidth={2}
                        strokeDasharray="3 2"
                      />
                      <rect
                        x={sx - 44}
                        y={sy + 16}
                        width={88}
                        height={20}
                        rx={8}
                        fill="var(--math-callout-bg)"
                        stroke="var(--math-callout-border)"
                      />
                      <text
                        x={sx}
                        y={sy + 30}
                        textAnchor="middle"
                        fill={pole.color}
                        fontSize="11"
                        fontWeight="700"
                        fontFamily="var(--font-mono)"
                      >
                        {pole.label}
                      </text>
                    </g>
                  );
                })}
              </g>
            )}

            {/* Divergence Flux Ring + Radial Boundary Flux Arrows */}
            <g style={{ pointerEvents: 'none' }}>
              <circle
                cx={probeScreenX}
                cy={probeScreenY}
                r={ringScreenR}
                fill={ringFill}
                fillOpacity={ringFillOpacity}
                stroke={ringColor}
                strokeWidth={2.2}
                strokeDasharray="6 4"
              />

              {ringFlux.samples.map((s, idx) => {
                const bx = transform.toScreenX(s.x);
                const by = transform.toScreenY(s.y);
                const mag = Math.abs(s.normalFlux);
                if (mag < 0.04) return null;
                const arrowLenPx = clamp(mag * 13, 8, 32);
                const sign = s.normalFlux >= 0 ? 1 : -1;
                // In SVG, +y is downward, so screen normal is (nx, -ny)
                const snx = s.nx;
                const sny = -s.ny;
                const from =
                  sign > 0
                    ? { x: bx, y: by }
                    : { x: bx + snx * arrowLenPx, y: by + sny * arrowLenPx };
                const to =
                  sign > 0
                    ? { x: bx + snx * arrowLenPx, y: by + sny * arrowLenPx }
                    : { x: bx, y: by };
                const col = sign > 0 ? 'var(--math-area)' : 'var(--math-tangent)';
                const head = arrowHead2D(from, to, 6.8);

                return (
                  <g key={`rim-${idx}`}>
                    <line
                      x1={from.x}
                      y1={from.y}
                      x2={to.x}
                      y2={to.y}
                      stroke={col}
                      strokeWidth={2}
                      strokeLinecap="round"
                    />
                    {head && <polygon points={head} fill={col} />}
                  </g>
                );
              })}
            </g>

            {/* Rotating 4-Blade Curl Paddlewheel */}
            <g style={{ pointerEvents: 'none' }}>
              {[0, 1, 2, 3].map((k) => {
                const ang = wheelAngle + (k * Math.PI) / 2;
                const bx = probeScreenX + wheelScreenR * Math.cos(ang);
                const by = probeScreenY - wheelScreenR * Math.sin(ang);
                const tipAngle = ang + (curlSign >= 0 ? Math.PI / 2 : -Math.PI / 2);
                const bladeLen = 6;
                const px1 = bx - Math.cos(tipAngle) * 1.5;
                const py1 = by + Math.sin(tipAngle) * 1.5;
                const px2 = bx + Math.cos(tipAngle) * bladeLen;
                const py2 = by - Math.sin(tipAngle) * bladeLen;
                return (
                  <g key={`blade-${k}`}>
                    <line
                      x1={probeScreenX}
                      y1={probeScreenY}
                      x2={bx}
                      y2={by}
                      stroke="var(--math-secant)"
                      strokeWidth={2.4}
                      strokeLinecap="round"
                    />
                    <line
                      x1={px1}
                      y1={py1}
                      x2={px2}
                      y2={py2}
                      stroke="var(--math-secant)"
                      strokeWidth={3.5}
                      strokeLinecap="round"
                    />
                  </g>
                );
              })}

              {curlSign !== 0 && (
                <g opacity={0.9}>
                  <path
                    d={`M ${arcSx.toFixed(2)} ${arcSy.toFixed(2)} A ${spinArcR.toFixed(2)} ${spinArcR.toFixed(2)} 0 0 0 ${arcEx.toFixed(2)} ${arcEy.toFixed(2)}`}
                    fill="none"
                    stroke="var(--math-secant)"
                    strokeWidth={2}
                    strokeLinecap="round"
                  />
                  {spinHead && <polygon points={spinHead} fill="var(--math-secant)" />}
                </g>
              )}

              {/* Center Draggable Hub */}
              <circle
                cx={probeScreenX}
                cy={probeScreenY}
                r={7}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
              />
            </g>

            {/* Floating probe readout pill clear of axes */}
            <g style={{ pointerEvents: 'none' }}>
              <rect
                x={14}
                y={14}
                width={318}
                height={32}
                rx={10}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
              />
              <text
                x={26}
                y={34}
                fill="var(--text-primary)"
                fontSize="12"
                fontWeight="600"
                fontFamily="var(--font-mono)"
              >
                {`(${formatNum(px, 2)}, ${formatNum(py, 2)}) | div=${formatNum(probeEval.divergence, 2)} | curl=${formatNum(probeEval.curl, 2)}`}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            Outflow (<MathTex tex={String.raw`\operatorname{div}\vec{F} > 0`} />)
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Inflow (<MathTex tex={String.raw`\operatorname{div}\vec{F} < 0`} />)
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            Paddlewheel spin (<MathTex tex={String.raw`\operatorname{curl}_z\vec{F}`} />)
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <span className="control-label-row">
              <span>Probe x</span>
              <span className="mono-val">{formatNum(px, 2)}</span>
            </span>
            <input
              className="range-slider"
              type="range"
              min={-3.4}
              max={3.4}
              step={0.05}
              value={px}
              onChange={(e) => {
                setPx(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <span className="control-label-row">
              <span>Probe y</span>
              <span className="mono-val">{formatNum(py, 2)}</span>
            </span>
            <input
              className="range-slider"
              type="range"
              min={-2.4}
              max={2.4}
              step={0.05}
              value={py}
              onChange={(e) => {
                setPy(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <span className="control-label-row">
              <span>Flux Ring Radius</span>
              <span className="mono-val">{formatNum(ringRadius, 2)}</span>
            </span>
            <input
              className="range-slider"
              type="range"
              min={0.35}
              max={0.85}
              step={0.05}
              value={ringRadius}
              onChange={(e) => setRingRadius(Number(e.target.value))}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Measuring Local Outflow & Spin</h2>

        <div className="math-readout-box">
          <div className="readout-row">
            <MathTex tex={field.formulaTex} />
          </div>

          <div>
            <div className="readout-row" style={{ marginBottom: '0.25rem' }}>
              <span>
                <MathTex tex={String.raw`\operatorname{div}\vec{F} = P_x + Q_y`} />
              </span>
              <span className="mono-val">{formatNum(probeEval.divergence, 3)}</span>
            </div>
            <MeterBar
              value={probeEval.divergence}
              maxAbs={5}
              positiveColor="var(--math-area)"
              negativeColor="var(--math-tangent)"
            />
          </div>

          <div>
            <div className="readout-row" style={{ marginBottom: '0.25rem' }}>
              <span>
                <MathTex tex={String.raw`\operatorname{curl}_z\vec{F} = Q_x - P_y`} />
              </span>
              <span className="mono-val">{formatNum(probeEval.curl, 3)}</span>
            </div>
            <MeterBar
              value={probeEval.curl}
              maxAbs={2.5}
              positiveColor="var(--math-secant)"
              negativeColor="var(--math-tangent)"
            />
          </div>

          <div className="readout-row" style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            <span>
              <MathTex
                tex={String.raw`P_x=${formatNum(probeEval.px, 2)},\; Q_y=${formatNum(probeEval.qy, 2)}`}
              />
            </span>
            <span>
              <MathTex
                tex={String.raw`Q_x=${formatNum(probeEval.qx, 2)},\; P_y=${formatNum(probeEval.py, 2)}`}
              />
            </span>
          </div>
        </div>

        <div className="insight-callout">
          Drag the probe anywhere across the plane. The dashed ring checks net{' '}
          <strong>outward vs. inward</strong> flow (<MathTex tex={String.raw`\operatorname{div}\vec{F}`} />
          ), while the spinning paddlewheel measures microscopic <strong>torque</strong> (
          <MathTex tex={String.raw`\operatorname{curl}_z\vec{F}`} />). Notice how they vary
          independently!
        </div>

        <div className="prompt-list">
          {DISCOVERY_PROMPTS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`prompt-card ${activePromptId === p.id ? 'is-active' : ''}`}
              onClick={() => applyPrompt(p)}
            >
              <span className="prompt-title">{p.title}</span>
              <span className="prompt-desc">{p.description}</span>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}

export default DivergenceCurlProbeViz;
