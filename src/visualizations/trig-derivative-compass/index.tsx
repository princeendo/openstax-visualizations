import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import {
  buildPolylinePath,
  clamp,
  createPlotTransform,
  formatNum,
} from '../shared/plot';
import {
  TWO_PI,
  angleFromVector,
  evaluateTrigCompass,
  evaluateTrigMode,
  formatAngleLabel,
  normalizeAngle,
  sampleTrigWave,
  type TrigMode,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 520;

const CIRCLE_CX = 192;
const CIRCLE_CY = 272;
const CIRCLE_R = 102;
const PANEL_DIVIDER_X = 378;

const PLOT_X = 418;
const PLOT_W = 356;
const PLOT_TOP_Y = 66;
const PLOT_BOT_Y = 286;
const PLOT_H = 176;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  mode: TrigMode;
  theta: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'theta-zero',
    title: '1. At θ = 0, velocity points straight up (+1)',
    description:
      'At P = (1, 0), counter-clockwise rotation sends P straight upward: v = (0, 1), so (sin θ)\' = cos 0 = +1.',
    mode: 'sin',
    theta: 0,
  },
  {
    id: 'theta-half-pi-sin',
    title: '2. At θ = π/2, vertical velocity vanishes',
    description:
      'At the crest P = (0, 1), motion is momentarily purely horizontal. Vertical speed cos(π/2) = 0 matches the flat peak of sin θ.',
    mode: 'sin',
    theta: Math.PI / 2,
  },
  {
    id: 'theta-half-pi-cos',
    title: '3. Why (cos θ)\' = −sin θ points left at π/2',
    description:
      'In cos θ mode at θ = π/2, counter-clockwise motion pushes P to the left (vₓ = −sin(π/2) = −1), making (cos θ)\' negative.',
    mode: 'cos',
    theta: Math.PI / 2,
  },
];

const PI_TICKS = [
  { value: 0, label: '0' },
  { value: Math.PI / 2, label: 'π/2' },
  { value: Math.PI, label: 'π' },
  { value: (3 * Math.PI) / 2, label: '3π/2' },
  { value: TWO_PI, label: '2π' },
];

export function TrigDerivativeCompassViz() {
  const [theta, setTheta] = useState<number>(0.72);
  const [mode, setMode] = useState<TrigMode>('sin');
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [dragging, setDragging] = useState<'circle' | 'plot' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const lastFrameRef = useRef<number | null>(null);
  const markerId = useId().replace(/:/g, '');

  const compass = useMemo(() => evaluateTrigCompass(theta), [theta]);
  const reading = useMemo(() => evaluateTrigMode(mode, theta), [mode, theta]);
  const angleInfo = useMemo(() => formatAngleLabel(theta), [theta]);

  const topTransform = useMemo(
    () =>
      createPlotTransform(
        { xMin: 0, xMax: TWO_PI, yMin: -1.25, yMax: 1.25 },
        PLOT_W,
        PLOT_H,
      ),
    [],
  );

  const botTransform = useMemo(
    () =>
      createPlotTransform(
        { xMin: 0, xMax: TWO_PI, yMin: -1.25, yMax: 1.25 },
        PLOT_W,
        PLOT_H,
      ),
    [],
  );

  const topWavePath = useMemo(() => {
    const fn = mode === 'sin' ? Math.sin : Math.cos;
    return buildPolylinePath(sampleTrigWave(fn, 0, TWO_PI, 180), topTransform);
  }, [mode, topTransform]);

  const botWavePath = useMemo(() => {
    const fn = mode === 'sin' ? Math.cos : (t: number) => -Math.sin(t);
    return buildPolylinePath(sampleTrigWave(fn, 0, TWO_PI, 180), botTransform);
  }, [mode, botTransform]);

  useEffect(() => {
    if (!isPlaying) {
      lastFrameRef.current = null;
      return;
    }

    let rafId = 0;
    const angularSpeed = 0.75; // rad/s

    const tick = (now: number) => {
      if (lastFrameRef.current !== null) {
        const dt = Math.min(0.05, (now - lastFrameRef.current) / 1000);
        setTheta((prev) => normalizeAngle(prev + angularSpeed * dt));
      }
      lastFrameRef.current = now;
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  const clientToSvgPoint = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: CIRCLE_CX, y: CIRCLE_CY };
    const rect = svg.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    const y = ((clientY - rect.top) / rect.height) * SVG_HEIGHT;
    return { x, y };
  };

  const updateAngleFromSvg = (sx: number, sy: number, zone: 'circle' | 'plot') => {
    if (zone === 'circle') {
      const dx = sx - CIRCLE_CX;
      const dy = CIRCLE_CY - sy; // flip screen Y to world Y
      setTheta(angleFromVector(dx, dy));
    } else {
      const rawTheta = topTransform.toWorldX(clamp(sx - PLOT_X, 0, PLOT_W));
      setTheta(clamp(rawTheta, 0, TWO_PI - 1e-4));
    }
    setActivePromptId('');
  };

  const handleSvgPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    const { x, y } = clientToSvgPoint(event.clientX, event.clientY);
    const zone: 'circle' | 'plot' = x < PANEL_DIVIDER_X ? 'circle' : 'plot';
    setIsPlaying(false);
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(zone);
    updateAngleFromSvg(x, y, zone);
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const { x, y } = clientToSvgPoint(event.clientX, event.clientY);
    updateAngleFromSvg(x, y, dragging);
  };

  const handleSvgPointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    if (dragging && event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDragging(null);
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setIsPlaying(false);
    setMode(prompt.mode);
    setTheta(prompt.theta);
    setActivePromptId(prompt.id);
  };

  // Circle screen coordinates
  const px = CIRCLE_CX + compass.x * CIRCLE_R;
  const py = CIRCLE_CY - compass.y * CIRCLE_R;
  const vxScreen = compass.vx * CIRCLE_R;
  const vyScreen = -compass.vy * CIRCLE_R;
  const tipX = px + vxScreen;
  const tipY = py + vyScreen;
  const cornerX = px + vxScreen;
  const cornerY = py;

  // Angle arc path from 0 to theta (CCW on screen = sweep-flag 0)
  const arcR = 26;
  const arcEndX = CIRCLE_CX + arcR * compass.x;
  const arcEndY = CIRCLE_CY - arcR * compass.y;
  const largeArc = compass.theta > Math.PI ? 1 : 0;
  const arcPath =
    compass.theta > 0.04
      ? `M ${CIRCLE_CX + arcR} ${CIRCLE_CY} A ${arcR} ${arcR} 0 ${largeArc} 0 ${arcEndX.toFixed(2)} ${arcEndY.toFixed(2)}`
      : '';

  // 90-degree square marker at P between -r (inward) and +v (tangent)
  const sq = 10;
  const inX = -compass.x * sq;
  const inY = compass.y * sq;
  const tanX = compass.vx * sq;
  const tanY = -compass.vy * sq;
  const rightAnglePath = `M ${(px + inX).toFixed(2)} ${(py + inY).toFixed(2)} L ${(
    px +
    inX +
    tanX
  ).toFixed(2)} ${(py + inY + tanY).toFixed(2)} L ${(px + tanX).toFixed(2)} ${(
    py + tanY
  ).toFixed(2)}`;

  // Synced plot coordinates
  const cursorPlotX = topTransform.toScreenX(compass.theta);
  const topValY = topTransform.toScreenY(reading.fnValue);
  const topZeroY = topTransform.toScreenY(0);
  const botValY = botTransform.toScreenY(reading.derivValue);
  const botZeroY = botTransform.toScreenY(0);

  // Tangent segment on top wave at (theta, fnValue) with slope derivValue
  const segHalfDt = 0.42;
  const t1 = compass.theta - segHalfDt;
  const t2 = compass.theta + segHalfDt;
  const y1 = reading.fnValue - reading.derivValue * segHalfDt;
  const y2 = reading.fnValue + reading.derivValue * segHalfDt;

  const activeLegColor = mode === 'sin' ? 'var(--math-area)' : 'var(--math-secant)';

  const intuitionNote =
    mode === 'sin'
      ? `Rotating CCW turns radius r = (cos θ, sin θ) by +90° into velocity v = (−sin θ, cos θ). Its vertical leg is cos θ = ${formatNum(
          compass.vy,
          2,
        )}, which is why (sin θ)' = cos θ.`
      : `The same unit tangent vector v = (−sin θ, cos θ) has horizontal leg −sin θ = ${formatNum(
          compass.vx,
          2,
        )}. When θ ∈ (0, π), P drifts left, so (cos θ)' = −sin θ < 0.`;

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Select trig function">
            <button
              type="button"
              aria-label="Sine derivative identity: (sin theta) prime equals cos theta"
              className={`btn btn-sm ${mode === 'sin' ? 'is-selected' : ''}`}
              onClick={() => {
                setMode('sin');
                setActivePromptId('');
              }}
            >
              <MathTex tex={String.raw`(\sin\theta)' = \cos\theta`} />
            </button>
            <button
              type="button"
              aria-label="Cosine derivative identity: (cos theta) prime equals minus sin theta"
              className={`btn btn-sm ${mode === 'cos' ? 'is-selected' : ''}`}
              onClick={() => {
                setMode('cos');
                setActivePromptId('');
              }}
            >
              <MathTex tex={String.raw`(\cos\theta)' = -\sin\theta`} />
            </button>
          </div>

          <div className="preset-pills">
            <button
              type="button"
              className={`btn btn-sm ${isPlaying ? 'btn-primary' : ''}`}
              onClick={() => setIsPlaying((prev) => !prev)}
            >
              {isPlaying ? 'Pause spin' : 'Spin θ'}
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
            style={{ cursor: dragging ? 'grabbing' : 'grab' }}
            role="img"
            aria-label="Unit circle tangent velocity vector and synchronized trigonometric derivative plots"
          >
            <defs>
              <marker
                id={`arrow-v-${markerId}`}
                viewBox="0 0 10 10"
                refX="8.5"
                refY="5"
                markerWidth="6.5"
                markerHeight="6.5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="var(--math-tangent)" />
              </marker>
              <marker
                id={`arrow-r-${markerId}`}
                viewBox="0 0 10 10"
                refX="8.5"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--math-curve)" />
              </marker>
              <clipPath id={`top-clip-${markerId}`}>
                <rect x={0} y={0} width={PLOT_W} height={PLOT_H} />
              </clipPath>
            </defs>

            {/* Panel divider & titles */}
            <line
              x1={PANEL_DIVIDER_X}
              y1={16}
              x2={PANEL_DIVIDER_X}
              y2={SVG_HEIGHT - 16}
              stroke="var(--math-grid-major)"
              strokeWidth={1.2}
            />

            <text
              x={24}
              y={32}
              fill="var(--text-muted)"
              fontSize="11"
              fontWeight="700"
              fontFamily="var(--font-mono)"
            >
              UNIT CIRCLE COMPASS (DRAG P)
            </text>
            <text
              x={PLOT_X}
              y={32}
              fill="var(--text-muted)"
              fontSize="11"
              fontWeight="700"
              fontFamily="var(--font-mono)"
            >
              {mode === 'sin'
                ? 'HEIGHT sin θ & VERTICAL VELOCITY cos θ'
                : 'X-POSITION cos θ & HORIZONTAL VELOCITY −sin θ'}
            </text>

            {/* Left Unit Circle Axes & Circle */}
            <line
              x1={CIRCLE_CX - CIRCLE_R - 46}
              y1={CIRCLE_CY}
              x2={CIRCLE_CX + CIRCLE_R + 46}
              y2={CIRCLE_CY}
              stroke="var(--math-axis)"
              strokeWidth={1.3}
            />
            <line
              x1={CIRCLE_CX}
              y1={CIRCLE_CY - CIRCLE_R - 46}
              x2={CIRCLE_CX}
              y2={CIRCLE_CY + CIRCLE_R + 46}
              stroke="var(--math-axis)"
              strokeWidth={1.3}
            />
            <circle
              cx={CIRCLE_CX}
              cy={CIRCLE_CY}
              r={CIRCLE_R}
              fill="none"
              stroke="var(--math-grid-major)"
              strokeWidth={2}
            />

            {/* Coordinate axis labels */}
            <text
              x={CIRCLE_CX + CIRCLE_R + 12}
              y={CIRCLE_CY + 14}
              fill="var(--math-axis-label)"
              fontSize="11"
              fontFamily="var(--font-mono)"
            >
              1
            </text>
            <text
              x={CIRCLE_CX - CIRCLE_R - 22}
              y={CIRCLE_CY + 14}
              fill="var(--math-axis-label)"
              fontSize="11"
              fontFamily="var(--font-mono)"
            >
              −1
            </text>
            <text
              x={CIRCLE_CX + 6}
              y={CIRCLE_CY - CIRCLE_R - 8}
              fill="var(--math-axis-label)"
              fontSize="11"
              fontFamily="var(--font-mono)"
            >
              1
            </text>

            {/* Angle arc */}
            {arcPath && (
              <path
                d={arcPath}
                fill="none"
                stroke="var(--math-secant)"
                strokeWidth={2}
              />
            )}
            <text
              x={CIRCLE_CX + 38 * Math.cos(compass.theta * 0.5)}
              y={CIRCLE_CY - 38 * Math.sin(compass.theta * 0.5) + 4}
              textAnchor="middle"
              fill="var(--math-secant)"
              fontSize="12"
              fontWeight="700"
              fontFamily="var(--font-mono)"
            >
              θ
            </text>

            {/* Projection of active coordinate onto circle axes */}
            {mode === 'sin' ? (
              <line
                x1={px}
                y1={CIRCLE_CY}
                x2={px}
                y2={py}
                stroke="var(--math-curve)"
                strokeWidth={2}
                strokeDasharray="4 4"
                opacity={0.75}
              />
            ) : (
              <line
                x1={CIRCLE_CX}
                y1={py}
                x2={px}
                y2={py}
                stroke="var(--math-curve)"
                strokeWidth={2}
                strokeDasharray="4 4"
                opacity={0.75}
              />
            )}

            {/* Right-angle marker at P */}
            <path
              d={rightAnglePath}
              fill="none"
              stroke="var(--math-axis-label)"
              strokeWidth={1.3}
            />

            {/* Radius vector r */}
            <line
              x1={CIRCLE_CX}
              y1={CIRCLE_CY}
              x2={px}
              y2={py}
              stroke="var(--math-curve)"
              strokeWidth={2.6}
              markerEnd={`url(#arrow-r-${markerId})`}
            />

            {/* Velocity component triangle attached to P */}
            {(Math.abs(compass.vx) > 0.03 || Math.abs(compass.vy) > 0.03) && (
              <polygon
                points={`${px.toFixed(2)},${py.toFixed(2)} ${cornerX.toFixed(2)},${cornerY.toFixed(2)} ${tipX.toFixed(2)},${tipY.toFixed(2)}`}
                fill="var(--math-delta-fill)"
              />
            )}

            {/* Horizontal component vx = -sin(theta) */}
            {Math.abs(compass.vx) > 0.03 && (
              <g>
                <line
                  x1={px}
                  y1={py}
                  x2={cornerX}
                  y2={cornerY}
                  stroke="var(--math-secant)"
                  strokeWidth={mode === 'cos' ? 3.2 : 1.8}
                  strokeDasharray={mode === 'cos' ? undefined : '4 3'}
                />
                <text
                  x={(px + cornerX) / 2}
                  y={py + (compass.y >= 0 ? -13 : 20)}
                  textAnchor="middle"
                  fill="var(--math-secant)"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  −sin θ = {formatNum(compass.vx, 2)}
                </text>
              </g>
            )}

            {/* Vertical component vy = cos(theta) */}
            {Math.abs(compass.vy) > 0.03 && (
              <g>
                <line
                  x1={cornerX}
                  y1={cornerY}
                  x2={tipX}
                  y2={tipY}
                  stroke="var(--math-area)"
                  strokeWidth={mode === 'sin' ? 3.2 : 1.8}
                  strokeDasharray={mode === 'sin' ? undefined : '4 3'}
                />
                <text
                  x={cornerX + (compass.vx >= 0 ? 8 : -8)}
                  y={(cornerY + tipY) / 2 + 4}
                  textAnchor={compass.vx >= 0 ? 'start' : 'end'}
                  fill="var(--math-area)"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  cos θ = {formatNum(compass.vy, 2)}
                </text>
              </g>
            )}

            {/* Tangent velocity vector v anchored at P */}
            <line
              x1={px}
              y1={py}
              x2={tipX}
              y2={tipY}
              stroke="var(--math-tangent)"
              strokeWidth={3.2}
              markerEnd={`url(#arrow-v-${markerId})`}
              style={{ filter: 'var(--math-glow)' }}
            />

            {/* Velocity tip dot & label */}
            <circle cx={tipX} cy={tipY} r={3.5} fill="var(--math-tangent)" />
            <text
              x={tipX + compass.vx * 14}
              y={tipY - compass.vy * 14 + 4}
              textAnchor="middle"
              fill="var(--math-tangent)"
              fontSize="12"
              fontWeight="700"
              fontFamily="var(--font-mono)"
            >
              v
            </text>

            {/* Draggable handle P on the unit circle */}
            <g role="slider" aria-label="Angle theta on unit circle" aria-valuenow={Number(theta.toFixed(2))}>
              <circle cx={px} cy={py} r={22} fill="transparent" />
              <circle
                cx={px}
                cy={py}
                r={8.5}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
              />
              <rect
                x={px - 12}
                y={py + 13}
                width={24}
                height={18}
                rx={4}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={px}
                y={py + 26}
                textAnchor="middle"
                fill="var(--math-curve)"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                P
              </text>
            </g>

            {/* Compass angle badge */}
            <g transform="translate(24, 448)">
              <rect
                width={326}
                height={50}
                rx={8}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={12}
                y={20}
                fill="var(--text-primary)"
                fontSize="12"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                θ = {angleInfo.text}   P = ({formatNum(compass.x, 2)}, {formatNum(compass.y, 2)})
              </text>
              <text
                x={12}
                y={38}
                fill="var(--math-tangent)"
                fontSize="12"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                v = (−sin θ, cos θ) = ({formatNum(compass.vx, 2)}, {formatNum(compass.vy, 2)})
              </text>
            </g>

            {/* RIGHT TOP PLOT: sin(theta) or cos(theta) */}
            <g transform={`translate(${PLOT_X}, ${PLOT_TOP_Y})`}>
              <rect
                x={0}
                y={0}
                width={PLOT_W}
                height={PLOT_H}
                rx={6}
                fill="var(--bg-subtle)"
                opacity={0.35}
              />
              {PI_TICKS.map((tk) => {
                const sx = topTransform.toScreenX(tk.value);
                return (
                  <line
                    key={`top-x-${tk.label}`}
                    x1={sx}
                    y1={0}
                    x2={sx}
                    y2={PLOT_H}
                    stroke="var(--math-grid-major)"
                    strokeWidth={1}
                  />
                );
              })}
              {[-1, 0, 1].map((yv) => {
                const sy = topTransform.toScreenY(yv);
                return (
                  <g key={`top-y-${yv}`}>
                    <line
                      x1={0}
                      y1={sy}
                      x2={PLOT_W}
                      y2={sy}
                      stroke={yv === 0 ? 'var(--math-axis)' : 'var(--math-grid-major)'}
                      strokeWidth={yv === 0 ? 1.4 : 1}
                    />
                    <text
                      x={-8}
                      y={sy + 4}
                      textAnchor="end"
                      fill="var(--math-axis-label)"
                      fontSize="10"
                      fontFamily="var(--font-mono)"
                    >
                      {yv}
                    </text>
                  </g>
                );
              })}

              <text
                x={8}
                y={16}
                fill="var(--math-curve)"
                fontSize="12"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                {mode === 'sin' ? 'y = sin θ' : 'x = cos θ'}
              </text>

              <g clipPath={`url(#top-clip-${markerId})`}>
                <path
                  d={topWavePath}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth="var(--math-curve-width)"
                  strokeLinecap="round"
                />
                {/* Local tangent segment showing instantaneous slope */}
                <line
                  x1={topTransform.toScreenX(t1)}
                  y1={topTransform.toScreenY(y1)}
                  x2={topTransform.toScreenX(t2)}
                  y2={topTransform.toScreenY(y2)}
                  stroke="var(--math-tangent)"
                  strokeWidth={2.4}
                />
              </g>

              {/* Vertical height stem & cursor */}
              <line
                x1={cursorPlotX}
                y1={0}
                x2={cursorPlotX}
                y2={PLOT_H}
                stroke="var(--math-axis)"
                strokeWidth={1.2}
                strokeDasharray="4 4"
              />
              <line
                x1={cursorPlotX}
                y1={topZeroY}
                x2={cursorPlotX}
                y2={topValY}
                stroke="var(--math-curve)"
                strokeWidth={3}
              />
              <circle
                cx={cursorPlotX}
                cy={topValY}
                r={6.5}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
              />
            </g>

            {/* RIGHT BOTTOM PLOT: Derivative */}
            <g transform={`translate(${PLOT_X}, ${PLOT_BOT_Y})`}>
              <rect
                x={0}
                y={0}
                width={PLOT_W}
                height={PLOT_H}
                rx={6}
                fill="var(--bg-subtle)"
                opacity={0.35}
              />
              {PI_TICKS.map((tk) => {
                const sx = botTransform.toScreenX(tk.value);
                return (
                  <g key={`bot-x-${tk.label}`}>
                    <line
                      x1={sx}
                      y1={0}
                      x2={sx}
                      y2={PLOT_H}
                      stroke="var(--math-grid-major)"
                      strokeWidth={1}
                    />
                    <text
                      x={sx}
                      y={PLOT_H + 16}
                      textAnchor="middle"
                      fill="var(--math-axis-label)"
                      fontSize="11"
                      fontFamily="var(--font-mono)"
                    >
                      {tk.label}
                    </text>
                  </g>
                );
              })}
              {[-1, 0, 1].map((yv) => {
                const sy = botTransform.toScreenY(yv);
                return (
                  <g key={`bot-y-${yv}`}>
                    <line
                      x1={0}
                      y1={sy}
                      x2={PLOT_W}
                      y2={sy}
                      stroke={yv === 0 ? 'var(--math-axis)' : 'var(--math-grid-major)'}
                      strokeWidth={yv === 0 ? 1.4 : 1}
                    />
                    <text
                      x={-8}
                      y={sy + 4}
                      textAnchor="end"
                      fill="var(--math-axis-label)"
                      fontSize="10"
                      fontFamily="var(--font-mono)"
                    >
                      {yv}
                    </text>
                  </g>
                );
              })}

              <text
                x={8}
                y={16}
                fill="var(--math-tangent)"
                fontSize="12"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                {mode === 'sin' ? "(sin θ)' = cos θ" : "(cos θ)' = −sin θ"}
              </text>

              <path
                d={botWavePath}
                fill="none"
                stroke="var(--math-tangent)"
                strokeWidth="var(--math-curve-width)"
                strokeLinecap="round"
              />

              {/* Synced cursor & component bar */}
              <line
                x1={cursorPlotX}
                y1={0}
                x2={cursorPlotX}
                y2={PLOT_H}
                stroke="var(--math-axis)"
                strokeWidth={1.2}
                strokeDasharray="4 4"
              />
              <line
                x1={cursorPlotX}
                y1={botZeroY}
                x2={cursorPlotX}
                y2={botValY}
                stroke={activeLegColor}
                strokeWidth={4}
                strokeLinecap="round"
              />
              <circle
                cx={cursorPlotX}
                cy={botValY}
                r={6.5}
                fill="var(--math-tangent)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
              />
            </g>

            {/* Connector bridge line between top and bottom cursor */}
            <line
              x1={PLOT_X + cursorPlotX}
              y1={PLOT_TOP_Y + PLOT_H}
              x2={PLOT_X + cursorPlotX}
              y2={PLOT_BOT_Y}
              stroke="var(--math-axis)"
              strokeWidth={1.2}
              strokeDasharray="3 3"
            />
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <span>
              Radius <MathTex tex={String.raw`\vec{r}`} /> &amp; <MathTex tex={reading.fnTex} />
            </span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            <span>
              Velocity <MathTex tex={String.raw`\vec{v}`} /> &amp; derivative
            </span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <MathTex tex={String.raw`v_y = \cos\theta`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            <MathTex tex={String.raw`v_x = -\sin\theta`} />
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Angle θ</span>
              <span className="mono-val">
                {angleInfo.text} ({formatNum(compass.theta, 2)})
              </span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={TWO_PI - 0.001}
              step={0.01}
              value={compass.theta}
              onChange={(e) => {
                setIsPlaying(false);
                setTheta(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <div className="control-field" style={{ gridColumn: 'span 2' }}>
            <div className="control-label-row">
              <span>Snap to Cardinal Angles</span>
              <span className="mono-val">CCW unit speed</span>
            </div>
            <div className="zoom-presets">
              {[
                { label: '0', val: 0 },
                { label: 'π/4', val: Math.PI / 4 },
                { label: 'π/2', val: Math.PI / 2 },
                { label: 'π', val: Math.PI },
                { label: '3π/2', val: (3 * Math.PI) / 2 },
              ].map((snap) => (
                <button
                  key={snap.label}
                  type="button"
                  className={`btn btn-sm ${
                    Math.abs(compass.theta - snap.val) < 0.025 ? 'is-selected' : ''
                  }`}
                  onClick={() => {
                    setIsPlaying(false);
                    setTheta(snap.val);
                    setActivePromptId('');
                  }}
                >
                  {snap.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Circular Motion Gives Trig Slopes</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Position</span>
            <MathTex
              tex={String.raw`P = (${formatNum(compass.x, 2)},\; ${formatNum(compass.y, 2)})`}
            />
          </div>
          <div className="readout-row">
            <span>Tangent velocity</span>
            <MathTex
              tex={String.raw`\vec{v} = (-\sin\theta, \cos\theta) = (${formatNum(compass.vx, 2)}, ${formatNum(compass.vy, 2)})`}
            />
          </div>
          <div className="readout-row">
            <span>{mode === 'sin' ? 'Vertical rate' : 'Horizontal rate'}</span>
            <MathTex
              tex={String.raw`${reading.derivTex} = ${formatNum(reading.derivValue, 3)}`}
            />
          </div>
        </div>

        <div className="insight-callout">{intuitionNote}</div>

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

export default TrigDerivativeCompassViz;
