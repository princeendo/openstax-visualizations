import { useEffect, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import {
  THETA_MAX,
  THETA_MIN,
  buildAngleSectorPath,
  evaluateTrig,
  formatAngleDisplay,
  sampleTrigWave,
  snapSpecialAngle,
  unwrapAngle,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 460;

const CIRCLE_CX = 175;
const CIRCLE_CY = 230;
const CIRCLE_R = 115;

const WAVE_X_MIN = 355;
const WAVE_X_MAX = 775;
const PANE_SPLIT_X = 330;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  theta: number;
  showCos: boolean;
  showTan: boolean;
  showMirror: boolean;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'peak-pi-half',
    title: '1. Right-angle peak at π/2',
    description:
      'At θ = π/2 (90°), the radius points straight up: height sin(π/2) hits its maximum 1 while horizontal width cos(π/2) shrinks to 0.',
    theta: Math.PI / 2,
    showCos: true,
    showTan: true,
    showMirror: false,
  },
  {
    id: 'equal-pi-quarter',
    title: '2. Where sin(θ) = cos(θ) at π/4',
    description:
      'At θ = π/4 (45°), the triangle is isosceles so height and base match (√2/2 ≈ 0.707) and the two unrolled waves intersect.',
    theta: Math.PI / 4,
    showCos: true,
    showTan: true,
    showMirror: false,
  },
  {
    id: 'odd-symmetry',
    title: '3. Quadrant symmetry: sin(−θ) = −sin(θ)',
    description:
      'Compare θ = −π/3 with its mirror at +π/3: flipping across the x-axis keeps cos(θ) unchanged while negating the vertical height sin(θ).',
    theta: -Math.PI / 3,
    showCos: true,
    showTan: false,
    showMirror: true,
  },
];

const WAVE_TICKS: Array<{ theta: number; label: string }> = [
  { theta: -2 * Math.PI, label: '−2π' },
  { theta: -1.5 * Math.PI, label: '−3π/2' },
  { theta: -Math.PI, label: '−π' },
  { theta: -0.5 * Math.PI, label: '−π/2' },
  { theta: 0, label: '0' },
  { theta: 0.5 * Math.PI, label: 'π/2' },
  { theta: Math.PI, label: 'π' },
  { theta: 1.5 * Math.PI, label: '3π/2' },
  { theta: 2 * Math.PI, label: '2π' },
];

function toWaveX(theta: number): number {
  return (
    WAVE_X_MIN + ((theta - THETA_MIN) / (THETA_MAX - THETA_MIN)) * (WAVE_X_MAX - WAVE_X_MIN)
  );
}

function toWaveY(value: number): number {
  return CIRCLE_CY - value * CIRCLE_R;
}

function waveXToTheta(sx: number): number {
  const frac = clamp((sx - WAVE_X_MIN) / (WAVE_X_MAX - WAVE_X_MIN), 0, 1);
  return THETA_MIN + frac * (THETA_MAX - THETA_MIN);
}

function buildWavePath(samples: Array<{ theta: number; y: number }>): string {
  return samples
    .map(
      (pt, idx) =>
        `${idx === 0 ? 'M' : 'L'} ${toWaveX(pt.theta).toFixed(2)} ${toWaveY(pt.y).toFixed(2)}`,
    )
    .join(' ');
}

export function UnitCircleTrigViz() {
  const [theta, setTheta] = useState<number>(Math.PI / 4);
  const [showCos, setShowCos] = useState<boolean>(true);
  const [showTan, setShowTan] = useState<boolean>(true);
  const [showMirror, setShowMirror] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<number>(1.0);
  const [dragTarget, setDragTarget] = useState<'circle' | 'wave' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('equal-pi-quarter');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const thetaRef = useRef<number>(theta);
  thetaRef.current = theta;

  const trig = evaluateTrig(theta);
  const mirrorTrig = evaluateTrig(-theta);
  const angleDisplay = formatAngleDisplay(theta);

  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      setTheta((prev) => {
        let next = prev + dt * 1.15 * speed;
        if (next > THETA_MAX) {
          next = THETA_MIN + (next - THETA_MAX);
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, speed]);

  const sinPath = useMemo(() => buildWavePath(sampleTrigWave('sin', THETA_MIN, THETA_MAX, 260)), []);
  const cosPath = useMemo(() => buildWavePath(sampleTrigWave('cos', THETA_MIN, THETA_MAX, 260)), []);

  const toSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { sx: CIRCLE_CX, sy: CIRCLE_CY };
    const rect = svg.getBoundingClientRect();
    return {
      sx: ((clientX - rect.left) / rect.width) * SVG_WIDTH,
      sy: ((clientY - rect.top) / rect.height) * SVG_HEIGHT,
    };
  };

  const updateFromPointer = (target: 'circle' | 'wave', clientX: number, clientY: number) => {
    const { sx, sy } = toSvgCoords(clientX, clientY);
    if (target === 'circle') {
      const dx = sx - CIRCLE_CX;
      const dy = -(sy - CIRCLE_CY);
      if (Math.hypot(dx, dy) < 6) return;
      const rawAngle = Math.atan2(dy, dx);
      const unwrapped = unwrapAngle(thetaRef.current, rawAngle, THETA_MIN, THETA_MAX);
      setTheta(snapSpecialAngle(unwrapped, 0.035));
    } else {
      const next = waveXToTheta(sx);
      setTheta(snapSpecialAngle(next, 0.045));
    }
  };

  const handleSvgPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    const { sx } = toSvgCoords(event.clientX, event.clientY);
    const target: 'circle' | 'wave' = sx < PANE_SPLIT_X ? 'circle' : 'wave';
    setIsPlaying(false);
    setActivePromptId('');
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragTarget(target);
    updateFromPointer(target, event.clientX, event.clientY);
  };

  const handleHandlePointerDown =
    (target: 'circle' | 'wave') => (event: React.PointerEvent<SVGGElement>) => {
      event.stopPropagation();
      setIsPlaying(false);
      setActivePromptId('');
      svgRef.current?.setPointerCapture(event.pointerId);
      setDragTarget(target);
    };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragTarget) return;
    updateFromPointer(dragTarget, event.clientX, event.clientY);
  };

  const handleSvgPointerUp = () => {
    setDragTarget(null);
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setIsPlaying(false);
    setTheta(prompt.theta);
    setShowCos(prompt.showCos);
    setShowTan(prompt.showTan);
    setShowMirror(prompt.showMirror);
    setActivePromptId(prompt.id);
  };

  const px = CIRCLE_CX + CIRCLE_R * trig.cos;
  const py = CIRCLE_CY - CIRCLE_R * trig.sin;
  const waveX = toWaveX(theta);
  const sinWaveY = toWaveY(trig.sin);
  const cosWaveY = toWaveY(trig.cos);

  const mirrorPx = CIRCLE_CX + CIRCLE_R * mirrorTrig.cos;
  const mirrorPy = CIRCLE_CY - CIRCLE_R * mirrorTrig.sin;
  const mirrorWaveX = toWaveX(-theta);
  const mirrorSinWaveY = toWaveY(mirrorTrig.sin);

  const sectorPath = buildAngleSectorPath(CIRCLE_CX, CIRCLE_CY, 34, theta);

  // Tangent line geometry on unit circle at x = 1 (when |cos| is not tiny)
  const tanDisplayLimit = 1.65;
  const tanY = trig.tan !== null ? clamp(trig.tan, -tanDisplayLimit, tanDisplayLimit) : null;
  const tanClipped = trig.tan !== null && Math.abs(trig.tan) > tanDisplayLimit;
  const tanScreenX = CIRCLE_CX + CIRCLE_R;
  const tanScreenY = tanY !== null ? CIRCLE_CY - tanY * CIRCLE_R : CIRCLE_CY;

  const intuitionMessage = useMemo(() => {
    if (showMirror && Math.abs(theta) > 0.15) {
      return `Comparing θ (${angleDisplay.label}) and −θ: sin(−θ) = ${formatNum(
        mirrorTrig.sin,
        3,
      )} flips sign, while cos(−θ) = ${formatNum(mirrorTrig.cos, 3)} stays identical.`;
    }
    if (Math.abs(Math.abs(trig.sin) - Math.abs(trig.cos)) < 0.03) {
      return 'Height and width have equal magnitude (|sin θ| ≈ |cos θ| ≈ 0.707)—the unit triangle is an isosceles 45° right triangle!';
    }
    if (trig.tan === null) {
      return 'At cos(θ) = 0, the radius is vertical: sin(θ) reaches ±1 while tan(θ) = sin(θ)/cos(θ) blows up (undefined).';
    }
    return 'Watch the horizontal beam carry the circle’s exact vertical height y = sin(θ) straight across to trace the sine wave.';
  }, [showMirror, theta, angleDisplay.label, mirrorTrig.sin, mirrorTrig.cos, trig.sin, trig.cos, trig.tan]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Animation and wave overlays">
            <button
              type="button"
              className={`btn btn-sm ${isPlaying ? 'btn-primary' : ''}`}
              onClick={() => setIsPlaying((p) => !p)}
            >
              {isPlaying ? 'Pause θ' : 'Animate θ'}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${showCos ? 'is-selected' : ''}`}
              onClick={() => setShowCos((v) => !v)}
            >
              Show cos(θ)
            </button>
            <button
              type="button"
              className={`btn btn-sm ${showTan ? 'is-selected' : ''}`}
              onClick={() => setShowTan((v) => !v)}
            >
              Show tan(θ)
            </button>
            <button
              type="button"
              className={`btn btn-sm ${showMirror ? 'is-selected' : ''}`}
              onClick={() => setShowMirror((v) => !v)}
            >
              Show −θ Mirror
            </button>
          </div>
          <span className="mono-val">
            θ = {angleDisplay.label} ({formatNum(angleDisplay.degrees, 1)}°)
          </span>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            style={{ aspectRatio: `${SVG_WIDTH} / ${SVG_HEIGHT}` }}
            onPointerDown={handleSvgPointerDown}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            role="img"
            aria-label="Synchronized unit circle and sine cosine wave unroller"
          >
            {/* Subtle pane divider */}
            <line
              x1={PANE_SPLIT_X}
              y1={24}
              x2={PANE_SPLIT_X}
              y2={SVG_HEIGHT - 24}
              stroke="var(--math-grid-major)"
              strokeWidth={1}
              strokeDasharray="4 4"
            />

            {/* Pane Headers */}
            <text
              x={30}
              y={32}
              fontSize="11"
              fontWeight="700"
              letterSpacing="0.06em"
              fill="var(--text-muted)"
              fontFamily="var(--font-mono)"
            >
              UNIT CIRCLE (r = 1)
            </text>
            <text
              x={WAVE_X_MIN}
              y={32}
              fontSize="11"
              fontWeight="700"
              letterSpacing="0.06em"
              fill="var(--text-muted)"
              fontFamily="var(--font-mono)"
            >
              UNROLLED WAVES: θ ∈ [−2π, 2π]
            </text>

            {/* Right Pane Grid */}
            {[-1, -0.5, 0, 0.5, 1].map((val) => {
              const y = toWaveY(val);
              const isAxis = val === 0;
              return (
                <g key={`wy-${val}`}>
                  <line
                    x1={WAVE_X_MIN}
                    y1={y}
                    x2={WAVE_X_MAX}
                    y2={y}
                    stroke={isAxis ? 'var(--math-axis)' : 'var(--math-grid-major)'}
                    strokeWidth={isAxis ? 1.5 : 1}
                  />
                  <text
                    x={WAVE_X_MIN - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="10.5"
                    fill="var(--math-axis-label)"
                    fontFamily="var(--font-mono)"
                  >
                    {val === 0 ? '0' : val.toFixed(1)}
                  </text>
                </g>
              );
            })}

            {WAVE_TICKS.map((tick) => {
              const x = toWaveX(tick.theta);
              const isAxis = tick.theta === 0;
              return (
                <g key={`wx-${tick.label}`}>
                  <line
                    x1={x}
                    y1={toWaveY(1.22)}
                    x2={x}
                    y2={toWaveY(-1.22)}
                    stroke={isAxis ? 'var(--math-axis)' : 'var(--math-grid-major)'}
                    strokeWidth={isAxis ? 1.5 : 1}
                  />
                  <text
                    x={x}
                    y={toWaveY(-1.22) + 16}
                    textAnchor="middle"
                    fontSize="10.5"
                    fill="var(--math-axis-label)"
                    fontFamily="var(--font-mono)"
                  >
                    {tick.label}
                  </text>
                </g>
              );
            })}

            {/* Left Pane Unit Circle Axes */}
            <line
              x1={CIRCLE_CX - CIRCLE_R - 26}
              y1={CIRCLE_CY}
              x2={CIRCLE_CX + CIRCLE_R + 34}
              y2={CIRCLE_CY}
              stroke="var(--math-axis)"
              strokeWidth={1.5}
            />
            <line
              x1={CIRCLE_CX}
              y1={CIRCLE_CY - CIRCLE_R - 28}
              x2={CIRCLE_CX}
              y2={CIRCLE_CY + CIRCLE_R + 28}
              stroke="var(--math-axis)"
              strokeWidth={1.5}
            />

            {/* Unit Circle Ring */}
            <circle
              cx={CIRCLE_CX}
              cy={CIRCLE_CY}
              r={CIRCLE_R}
              fill="none"
              stroke="var(--math-axis)"
              strokeWidth={1.6}
              opacity={0.75}
            />

            {/* Cardinal labels */}
            <text
              x={CIRCLE_CX + CIRCLE_R + 6}
              y={CIRCLE_CY + 14}
              fontSize="10.5"
              fill="var(--math-axis-label)"
              fontFamily="var(--font-mono)"
            >
              1
            </text>
            <text
              x={CIRCLE_CX - CIRCLE_R - 18}
              y={CIRCLE_CY + 14}
              fontSize="10.5"
              fill="var(--math-axis-label)"
              fontFamily="var(--font-mono)"
            >
              −1
            </text>
            <text
              x={CIRCLE_CX + 6}
              y={CIRCLE_CY - CIRCLE_R - 8}
              fontSize="10.5"
              fill="var(--math-axis-label)"
              fontFamily="var(--font-mono)"
            >
              1
            </text>
            <text
              x={CIRCLE_CX + 6}
              y={CIRCLE_CY + CIRCLE_R + 16}
              fontSize="10.5"
              fill="var(--math-axis-label)"
              fontFamily="var(--font-mono)"
            >
              −1
            </text>

            {/* Shaded Angle Sector */}
            {sectorPath && (
              <path
                d={sectorPath}
                fill="var(--math-delta-fill)"
                stroke="var(--math-delta-stroke)"
                strokeWidth={1.4}
              />
            )}

            {/* Optional Geometric tan(θ) segment on x = 1 */}
            {showTan && (
              <g>
                <line
                  x1={tanScreenX}
                  y1={CIRCLE_CY - CIRCLE_R * tanDisplayLimit}
                  x2={tanScreenX}
                  y2={CIRCLE_CY + CIRCLE_R * tanDisplayLimit}
                  stroke="var(--math-grid-major)"
                  strokeWidth={1}
                  strokeDasharray="3 3"
                />
                {tanY !== null && (
                  <>
                    <line
                      x1={CIRCLE_CX}
                      y1={CIRCLE_CY}
                      x2={tanScreenX}
                      y2={tanScreenY}
                      stroke="var(--math-secant)"
                      strokeWidth={1.3}
                      strokeDasharray="4 4"
                      opacity={0.8}
                    />
                    <line
                      x1={tanScreenX}
                      y1={CIRCLE_CY}
                      x2={tanScreenX}
                      y2={tanScreenY}
                      stroke="var(--math-secant)"
                      strokeWidth={3}
                      strokeLinecap="round"
                    />
                    {!tanClipped && (
                      <circle cx={tanScreenX} cy={tanScreenY} r={4} fill="var(--math-secant)" />
                    )}
                  </>
                )}
              </g>
            )}

            {/* Right-triangle legs on circle */}
            {showCos && (
              <line
                x1={CIRCLE_CX}
                y1={CIRCLE_CY}
                x2={px}
                y2={CIRCLE_CY}
                stroke="var(--math-tangent)"
                strokeWidth={3.5}
                strokeLinecap="round"
              />
            )}
            <line
              x1={px}
              y1={CIRCLE_CY}
              x2={px}
              y2={py}
              stroke="var(--math-curve)"
              strokeWidth={3.5}
              strokeLinecap="round"
            />
            <line
              x1={CIRCLE_CX}
              y1={CIRCLE_CY}
              x2={px}
              y2={py}
              stroke="var(--text-primary)"
              strokeWidth={2}
            />

            {/* Optional -θ Mirror Overlay */}
            {showMirror && (
              <g opacity={0.82}>
                <line
                  x1={CIRCLE_CX}
                  y1={CIRCLE_CY}
                  x2={mirrorPx}
                  y2={mirrorPy}
                  stroke="var(--math-area)"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                />
                <line
                  x1={px}
                  y1={py}
                  x2={mirrorPx}
                  y2={mirrorPy}
                  stroke="var(--math-area)"
                  strokeWidth={1.4}
                  strokeDasharray="3 3"
                />
                <circle
                  cx={mirrorPx}
                  cy={mirrorPy}
                  r={6}
                  fill="var(--math-area)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
                <text
                  x={mirrorPx + (mirrorTrig.cos >= 0 ? 10 : -34)}
                  y={mirrorPy + (mirrorTrig.sin >= 0 ? -8 : 16)}
                  fontSize="11"
                  fontWeight="700"
                  fill="var(--math-area)"
                  fontFamily="var(--font-mono)"
                >
                  −θ
                </text>
              </g>
            )}

            {/* Cosine Wave */}
            {showCos && (
              <path
                d={cosPath}
                fill="none"
                stroke="var(--math-tangent)"
                strokeWidth={2.3}
                opacity={0.9}
              />
            )}

            {/* Sine Wave */}
            <path
              d={sinPath}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth="var(--math-curve-width)"
              style={{ filter: 'var(--math-glow)' }}
            />

            {/* Active θ vertical cursor on wave */}
            <line
              x1={waveX}
              y1={toWaveY(1.22)}
              x2={waveX}
              y2={toWaveY(-1.22)}
              stroke="var(--math-axis)"
              strokeWidth={1.2}
              strokeDasharray="3 3"
              opacity={0.7}
            />

            {/* Horizontal projection beam from circle height P.y to (θ, sin θ) */}
            <line
              x1={px}
              y1={py}
              x2={waveX}
              y2={sinWaveY}
              stroke="var(--math-curve)"
              strokeWidth={1.8}
              strokeDasharray="6 4"
              opacity={0.85}
            />

            {/* Mirror wave point & odd-symmetry chord */}
            {showMirror && (
              <g opacity={0.85}>
                <line
                  x1={mirrorWaveX}
                  y1={mirrorSinWaveY}
                  x2={waveX}
                  y2={sinWaveY}
                  stroke="var(--math-area)"
                  strokeWidth={1.4}
                  strokeDasharray="4 4"
                />
                <circle
                  cx={mirrorWaveX}
                  cy={mirrorSinWaveY}
                  r={5.5}
                  fill="var(--math-area)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
              </g>
            )}

            {/* Wave markers */}
            {showCos && (
              <circle
                cx={waveX}
                cy={cosWaveY}
                r={6}
                fill="var(--math-tangent)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
              />
            )}

            <g
              onPointerDown={handleHandlePointerDown('wave')}
              style={{ cursor: dragTarget === 'wave' ? 'grabbing' : 'ew-resize' }}
              role="slider"
              aria-label="Drag along wave plot to set θ"
              aria-valuenow={Number(theta.toFixed(2))}
            >
              <circle cx={waveX} cy={sinWaveY} r={18} fill="transparent" />
              <circle
                cx={waveX}
                cy={sinWaveY}
                r={7.5}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.4}
              />
            </g>

            {/* Draggable Handle P on Circle */}
            <g
              onPointerDown={handleHandlePointerDown('circle')}
              style={{ cursor: dragTarget === 'circle' ? 'grabbing' : 'grab' }}
              role="slider"
              aria-label="Drag point P around unit circle"
              aria-valuenow={Number(theta.toFixed(2))}
            >
              <circle cx={px} cy={py} r={22} fill="transparent" />
              <circle
                cx={px}
                cy={py}
                r={9}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.8}
              />
              <rect
                x={px + (trig.cos >= 0 ? 11 : -35)}
                y={py - 26}
                width={24}
                height={20}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={px + (trig.cos >= 0 ? 23 : -23)}
                y={py - 12}
                textAnchor="middle"
                fontSize="12"
                fontWeight="700"
                fill="var(--math-curve)"
                fontFamily="var(--font-mono)"
              >
                P
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={String.raw`\sin(\theta) \text{ (height)}`} />
          </span>
          {showCos && (
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
              <MathTex tex={String.raw`\cos(\theta) \text{ (width)}`} />
            </span>
          )}
          {showTan && (
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
              <MathTex tex={String.raw`\tan(\theta)`} />
            </span>
          )}
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                background:
                  'repeating-linear-gradient(90deg, var(--math-curve) 0 5px, transparent 5px 8px)',
              }}
            />
            Height projection beam
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Angle θ (radians)</span>
              <span className="mono-val">{formatNum(theta, 2)} rad</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={THETA_MIN}
              max={THETA_MAX}
              step={0.01}
              value={theta}
              onChange={(e) => {
                setIsPlaying(false);
                setActivePromptId('');
                setTheta(snapSpecialAngle(Number(e.target.value), 0.025));
              }}
            />
          </label>

          <div className="control-field">
            <div className="control-label-row">
              <span>Benchmark Angles</span>
              <span className="mono-val">{angleDisplay.label}</span>
            </div>
            <div className="zoom-presets">
              {[
                { label: '−π/3', val: -Math.PI / 3 },
                { label: '0', val: 0 },
                { label: 'π/4', val: Math.PI / 4 },
                { label: 'π/2', val: Math.PI / 2 },
                { label: 'π', val: Math.PI },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  className={`btn btn-sm ${Math.abs(theta - item.val) < 0.02 ? 'is-selected' : ''}`}
                  onClick={() => {
                    setIsPlaying(false);
                    setActivePromptId('');
                    setTheta(item.val);
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <label className="control-field">
            <div className="control-label-row">
              <span>Playback Speed</span>
              <span className="mono-val">{formatNum(speed, 1)}×</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0.4}
              max={2.2}
              step={0.1}
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Circular Motion to Waves</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Angle</span>
            <MathTex
              tex={String.raw`\theta = ${angleDisplay.tex} \approx ${formatNum(theta, 3)}\text{ rad}`}
            />
          </div>
          <div className="readout-row">
            <span>Vertical height</span>
            <MathTex tex={String.raw`\sin(\theta) = ${formatNum(trig.sin, 3)}`} />
          </div>
          {showCos && (
            <div className="readout-row">
              <span>Horizontal width</span>
              <MathTex tex={String.raw`\cos(\theta) = ${formatNum(trig.cos, 3)}`} />
            </div>
          )}
          {showTan && (
            <div className="readout-row">
              <span>Slope ratio</span>
              <MathTex
                tex={
                  trig.tan !== null
                    ? String.raw`\tan(\theta) = \frac{\sin\theta}{\cos\theta} = ${formatNum(trig.tan, 3)}`
                    : String.raw`\tan(\theta)\text{ undefined (}\cos\theta = 0\text{)}`
                }
              />
            </div>
          )}
          <div className="readout-row">
            <span>Pythagorean check</span>
            <MathTex
              tex={String.raw`\sin^2\theta + \cos^2\theta = ${formatNum(
                trig.sin * trig.sin + trig.cos * trig.cos,
                3,
              )}`}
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

export default UnitCircleTrigViz;
