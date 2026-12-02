import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  evaluatePolarR,
  getPolarPreset,
  POLAR_PRESETS,
  polarToCartesian,
  samplePolarCurve,
  splitPolarBySign,
  unwrapThetaNear,
  type PolarPoint,
  type PolarPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 520;

// Left Cartesian pane box (leaves margin for y-ticks on left and theta-ticks below)
const LEFT_BOX = { x: 42, y: 46, w: 342, h: 404 };
// Right Polar pane box
const RIGHT_BOX = { x: 416, y: 46, w: 368, h: 404 };
const POLAR_CX = RIGHT_BOX.x + RIGHT_BOX.w / 2;
const POLAR_CY = RIGHT_BOX.y + RIGHT_BOX.h / 2;
const POLAR_RADIUS_PX = 166;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: PolarPresetId;
  theta: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'limacon-loop',
    title: '1. Inner loop of 1 + 2 cos θ comes from r < 0',
    description:
      'At θ = π, r(π) = −1. Because r is negative, the polar spoke reflects backward across the origin along θ + π = 0 to carve the inner loop.',
    preset: 'limacon',
    theta: Math.PI,
  },
  {
    id: 'rose3-pi',
    title: '2. Why cos(3θ) finishes 3 petals in π radians',
    description:
      'Set θ = π on 2.4 cos(3θ): all 3 petals are already painted! From π to 2π, negative and positive lobes exactly retrace the first half.',
    preset: 'rose-3',
    theta: Math.PI,
  },
  {
    id: 'cardioid-pinch',
    title: '3. Cardioid pinch at the origin',
    description:
      'At θ = π on 1.4(1 + cos θ), r dips smoothly down to 0 without crossing negative—creating a cusp pinch instead of an inner loop.',
    preset: 'cardioid',
    theta: Math.PI,
  },
];

function formatPiFraction(theta: number): string {
  const ratio = theta / Math.PI;
  if (Math.abs(ratio) < 0.01) return '0';
  if (Math.abs(ratio - 1) < 0.015) return 'π';
  if (Math.abs(ratio - 2) < 0.015) return '2π';
  if (Math.abs(ratio - 3) < 0.015) return '3π';
  if (Math.abs(ratio - 4) < 0.015) return '4π';
  if (Math.abs(ratio - 0.5) < 0.015) return 'π/2';
  if (Math.abs(ratio - 1.5) < 0.015) return '3π/2';
  return `${formatNum(ratio, 2)}π`;
}

export function PolarCoordinatesViz() {
  const [preset, setPreset] = useState<PolarPresetId>('limacon');
  const [theta, setTheta] = useState<number>(Math.PI);
  const [isAnimating, setIsAnimating] = useState<boolean>(false);
  const [draggingPane, setDraggingPane] = useState<'cartesian' | 'polar' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('limacon-loop');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const leftClipId = useId();
  const rightClipId = useId();

  const meta = getPolarPreset(preset);

  // Animation loop
  useEffect(() => {
    if (!isAnimating) return;
    let frameId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const speed = meta.thetaMax > 7 ? 1.4 : 1.05;
      setTheta((prev) => {
        const next = prev + dt * speed;
        return next > meta.thetaMax ? meta.thetaMin : next;
      });
      frameId = requestAnimationFrame(step);
    };

    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [isAnimating, meta.thetaMax, meta.thetaMin]);

  // Cartesian left-pane transform (world -> local box -> SVG coords)
  const cartTransform = useMemo(
    () =>
      createPlotTransform(
        {
          xMin: meta.thetaMin,
          xMax: meta.thetaMax,
          yMin: meta.rMin,
          yMax: meta.rMax,
        },
        LEFT_BOX.w,
        LEFT_BOX.h,
      ),
    [meta.thetaMin, meta.thetaMax, meta.rMin, meta.rMax],
  );

  const toCartScreenX = (t: number) => LEFT_BOX.x + cartTransform.toScreenX(t);
  const toCartScreenY = (rVal: number) => LEFT_BOX.y + cartTransform.toScreenY(rVal);

  const polarScale = POLAR_RADIUS_PX / meta.maxRadius;
  const toPolarScreenX = (wx: number) => POLAR_CX + wx * polarScale;
  const toPolarScreenY = (wy: number) => POLAR_CY - wy * polarScale;

  // Full ghost curve samples
  const ghostSamples = useMemo(
    () => samplePolarCurve(preset, meta.thetaMin, meta.thetaMax, 360),
    [preset, meta.thetaMin, meta.thetaMax],
  );

  const ghostCartPath = useMemo(() => {
    return ghostSamples
      .map(
        (pt, idx) =>
          `${idx === 0 ? 'M' : 'L'} ${toCartScreenX(pt.theta).toFixed(2)} ${toCartScreenY(pt.r).toFixed(2)}`,
      )
      .join(' ');
  }, [ghostSamples, cartTransform]);

  const ghostPolarPath = useMemo(() => {
    return ghostSamples
      .map(
        (pt, idx) =>
          `${idx === 0 ? 'M' : 'L'} ${toPolarScreenX(pt.x).toFixed(2)} ${toPolarScreenY(pt.y).toFixed(2)}`,
      )
      .join(' ');
  }, [ghostSamples, polarScale]);

  // Traced sign-split segments from 0 to theta
  const tracedSegments = useMemo(
    () => splitPolarBySign(preset, meta.thetaMin, theta, Math.max(40, Math.round(theta * 60))),
    [preset, meta.thetaMin, theta],
  );

  const buildCartSegmentPath = (pts: PolarPoint[]) =>
    pts
      .map(
        (pt, idx) =>
          `${idx === 0 ? 'M' : 'L'} ${toCartScreenX(pt.theta).toFixed(2)} ${toCartScreenY(pt.r).toFixed(2)}`,
      )
      .join(' ');

  const buildCartAreaPath = (pts: PolarPoint[]) => {
    if (pts.length < 2) return '';
    const zeroY = toCartScreenY(0);
    const firstX = toCartScreenX(pts[0].theta);
    const lastX = toCartScreenX(pts[pts.length - 1].theta);
    const topPart = pts
      .map(
        (pt, idx) =>
          `${idx === 0 ? 'M' : 'L'} ${toCartScreenX(pt.theta).toFixed(2)} ${toCartScreenY(pt.r).toFixed(2)}`,
      )
      .join(' ');
    return `${topPart} L ${lastX.toFixed(2)} ${zeroY.toFixed(2)} L ${firstX.toFixed(2)} ${zeroY.toFixed(2)} Z`;
  };

  const buildPolarSegmentPath = (pts: PolarPoint[]) =>
    pts
      .map(
        (pt, idx) =>
          `${idx === 0 ? 'M' : 'L'} ${toPolarScreenX(pt.x).toFixed(2)} ${toPolarScreenY(pt.y).toFixed(2)}`,
      )
      .join(' ');

  const currentR = evaluatePolarR(preset, theta);
  const currentCart = polarToCartesian(currentR, theta);
  const isNegativeR = currentR < -1e-6;

  // Forward ray endpoint in polar view (direction theta)
  const forwardRayTip = polarToCartesian(meta.maxRadius * 0.96, theta);

  // Angle arc near origin (from 0 to theta mod 2pi)
  const arcRadiusPx = 24;
  const modTheta = ((theta % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const arcEndX = POLAR_CX + arcRadiusPx * Math.cos(modTheta);
  const arcEndY = POLAR_CY - arcRadiusPx * Math.sin(modTheta);
  const arcLargeFlag = modTheta > Math.PI ? 1 : 0;

  const toSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { sx: 0, sy: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      sx: clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH),
      sy: clamp(((clientY - rect.top) / rect.height) * SVG_HEIGHT, 0, SVG_HEIGHT),
    };
  };

  const updateFromPointer = (pane: 'cartesian' | 'polar', sx: number, sy: number) => {
    setIsAnimating(false);
    setActivePromptId('');
    if (pane === 'cartesian') {
      const localX = clamp(sx - LEFT_BOX.x, 0, LEFT_BOX.w);
      const nextTheta = clamp(
        cartTransform.toWorldX(localX),
        meta.thetaMin,
        meta.thetaMax,
      );
      setTheta(nextTheta);
    } else {
      const wx = sx - POLAR_CX;
      const wy = POLAR_CY - sy;
      if (Math.hypot(wx, wy) < 4) return;
      const rawAngle = Math.atan2(wy, wx);
      const nextTheta = unwrapThetaNear(rawAngle, theta, meta.thetaMin, meta.thetaMax);
      setTheta(nextTheta);
    }
  };

  const handlePointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    const { sx, sy } = toSvgCoords(event.clientX, event.clientY);
    const pane: 'cartesian' | 'polar' = sx < 400 ? 'cartesian' : 'polar';
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraggingPane(pane);
    updateFromPointer(pane, sx, sy);
  };

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingPane) return;
    const { sx, sy } = toSvgCoords(event.clientX, event.clientY);
    updateFromPointer(draggingPane, sx, sy);
  };

  const handlePointerUp = () => {
    setDraggingPane(null);
  };

  const selectPreset = (nextId: PolarPresetId) => {
    const nextMeta = getPolarPreset(nextId);
    setIsAnimating(false);
    setPreset(nextId);
    setTheta(nextMeta.defaultTheta);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setIsAnimating(false);
    setPreset(prompt.preset);
    setTheta(prompt.theta);
    setActivePromptId(prompt.id);
  };

  // Axis ticks for left Cartesian pane
  const thetaTicks = useMemo(() => {
    if (meta.thetaMax > 7) {
      return [0, Math.PI, 2 * Math.PI, 3 * Math.PI, 4 * Math.PI];
    }
    return [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2, 2 * Math.PI];
  }, [meta.thetaMax]);

  const rTicks = useMemo(() => {
    const list: number[] = [];
    const start = Math.ceil(meta.rMin);
    const end = Math.floor(meta.rMax);
    for (let v = start; v <= end; v++) list.push(v);
    return list;
  }, [meta.rMin, meta.rMax]);

  const polarCircles = useMemo(() => {
    const list: number[] = [];
    for (let rVal = 1; rVal <= Math.floor(meta.maxRadius); rVal++) {
      list.push(rVal);
    }
    return list;
  }, [meta.maxRadius]);

  const spokeAngles = useMemo(() => {
    const list: number[] = [];
    for (let k = 0; k < 12; k++) {
      list.push((k * Math.PI) / 6);
    }
    return list;
  }, []);

  const cartCursorX = toCartScreenX(theta);
  const cartCursorY = toCartScreenY(currentR);
  const cartZeroY = toCartScreenY(0);
  const polarPtX = toPolarScreenX(currentCart.x);
  const polarPtY = toPolarScreenY(currentCart.y);

  const intuitionText = useMemo(() => {
    if (isNegativeR) {
      return `Right now r(θ) = ${formatNum(currentR, 2)} < 0: the ray points toward θ = ${formatPiFraction(theta)}, so the plotted point reflects backward across the origin along θ + π.`;
    }
    if (Math.abs(currentR) < 0.08) {
      return `At θ = ${formatPiFraction(theta)}, r(θ) ≈ 0: the polar curve passes directly through the pole (origin).`;
    }
    if (preset === 'rose-3' && theta >= Math.PI - 0.04) {
      return `Notice that by θ = π, all 3 petals are complete—continuing past π retraces the exact same petals because cos(3(θ + π)) = −cos(3θ).`;
    }
    return `${meta.note} Drag either pane to scrub θ and compare the Cartesian wave height with the polar spoke length.`;
  }, [isNegativeR, currentR, theta, preset, meta.note]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Polar curve presets">
            {POLAR_PRESETS.map((item) => (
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
              className={`btn btn-sm ${isAnimating ? 'btn-primary' : ''}`}
              onClick={() => {
                if (!isAnimating && theta >= meta.thetaMax - 0.02) {
                  setTheta(meta.thetaMin);
                }
                setIsAnimating((prev) => !prev);
                setActivePromptId('');
              }}
            >
              {isAnimating ? 'Pause θ' : 'Animate θ'}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setIsAnimating(false);
                setTheta(meta.thetaMin);
                setActivePromptId('');
              }}
              aria-label="Reset angle theta to zero"
            >
              θ = 0
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            style={{ aspectRatio: `${SVG_WIDTH} / ${SVG_HEIGHT}` }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            role="img"
            aria-label="Dual pane Cartesian wave r(theta) and polar spoke plot"
          >
            <defs>
              <clipPath id={leftClipId}>
                <rect
                  x={LEFT_BOX.x}
                  y={LEFT_BOX.y}
                  width={LEFT_BOX.w}
                  height={LEFT_BOX.h}
                  rx={6}
                />
              </clipPath>
              <clipPath id={rightClipId}>
                <rect
                  x={RIGHT_BOX.x}
                  y={RIGHT_BOX.y}
                  width={RIGHT_BOX.w}
                  height={RIGHT_BOX.h}
                  rx={6}
                />
              </clipPath>
            </defs>

            {/* Pane Header Pills */}
            <g>
              <rect
                x={LEFT_BOX.x}
                y={12}
                width={198}
                height={24}
                rx={12}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={LEFT_BOX.x + 99}
                y={28}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="600"
                fontFamily="var(--font-mono)"
                fill="var(--text-primary)"
              >
                Cartesian Wave: r(θ)
              </text>

              <rect
                x={RIGHT_BOX.x}
                y={12}
                width={236}
                height={24}
                rx={12}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={RIGHT_BOX.x + 118}
                y={28}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="600"
                fontFamily="var(--font-mono)"
                fill="var(--text-primary)"
              >
                Polar Spoke: (r cos θ, r sin θ)
              </text>
            </g>

            {/* Center Divider */}
            <line
              x1={400}
              y1={14}
              x2={400}
              y2={474}
              stroke="var(--border-color)"
              strokeWidth={1.2}
            />

            {/* LEFT PANE: Cartesian r(theta) vs theta */}
            <rect
              x={LEFT_BOX.x}
              y={LEFT_BOX.y}
              width={LEFT_BOX.w}
              height={LEFT_BOX.h}
              rx={6}
              fill="var(--math-canvas-bg)"
              stroke="var(--border-color)"
              strokeWidth={1}
            />

            <g clipPath={`url(#${leftClipId})`}>
              {/* Horizontal r grid lines */}
              {rTicks.map((rv) => {
                const sy = toCartScreenY(rv);
                const isZero = rv === 0;
                return (
                  <line
                    key={`r-grid-${rv}`}
                    x1={LEFT_BOX.x}
                    y1={sy}
                    x2={LEFT_BOX.x + LEFT_BOX.w}
                    y2={sy}
                    stroke={isZero ? 'var(--math-axis)' : 'var(--math-grid-major)'}
                    strokeWidth={isZero ? 1.6 : 1}
                  />
                );
              })}

              {/* Vertical theta grid lines */}
              {thetaTicks.map((tv) => {
                const sx = toCartScreenX(tv);
                const isZero = Math.abs(tv) < 1e-6;
                return (
                  <line
                    key={`t-grid-${tv.toFixed(3)}`}
                    x1={sx}
                    y1={LEFT_BOX.y}
                    x2={sx}
                    y2={LEFT_BOX.y + LEFT_BOX.h}
                    stroke={isZero ? 'var(--math-axis)' : 'var(--math-grid-major)'}
                    strokeWidth={isZero ? 1.6 : 1}
                  />
                );
              })}

              {/* Ghost full Cartesian wave */}
              <path
                d={ghostCartPath}
                fill="none"
                stroke="var(--text-muted)"
                strokeOpacity={0.35}
                strokeWidth={1.8}
                strokeDasharray="4 4"
              />

              {/* Shaded positive/negative regions up to theta */}
              {tracedSegments.map((seg, idx) => (
                <path
                  key={`cart-fill-${idx}`}
                  d={buildCartAreaPath(seg.points)}
                  fill={seg.sign === 'pos' ? 'var(--math-curve)' : 'var(--math-tangent)'}
                  fillOpacity={seg.sign === 'pos' ? 0.16 : 0.22}
                />
              ))}

              {/* Traced Cartesian wave segments colored by sign */}
              {tracedSegments.map((seg, idx) => (
                <path
                  key={`cart-line-${idx}`}
                  d={buildCartSegmentPath(seg.points)}
                  fill="none"
                  stroke={seg.sign === 'pos' ? 'var(--math-curve)' : 'var(--math-tangent)'}
                  strokeWidth={2.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}

              {/* Vertical cursor line at theta */}
              <line
                x1={cartCursorX}
                y1={LEFT_BOX.y}
                x2={cartCursorX}
                y2={LEFT_BOX.y + LEFT_BOX.h}
                stroke="var(--math-secant)"
                strokeWidth={1.5}
                strokeDasharray="4 4"
              />
              <line
                x1={cartCursorX}
                y1={cartZeroY}
                x2={cartCursorX}
                y2={cartCursorY}
                stroke={isNegativeR ? 'var(--math-tangent)' : 'var(--math-curve)'}
                strokeWidth={3}
              />

              {/* Draggable point handle on Cartesian curve */}
              <circle
                cx={cartCursorX}
                cy={cartCursorY}
                r={7.5}
                fill={isNegativeR ? 'var(--math-tangent)' : 'var(--math-handle-p)'}
                stroke="var(--math-handle-ring)"
                strokeWidth={2.2}
                style={{ cursor: 'ew-resize' }}
              />
            </g>

            {/* Left pane Y tick labels (outside clip) */}
            {rTicks.map((rv) => {
              const sy = toCartScreenY(rv);
              if (sy < LEFT_BOX.y + 8 || sy > LEFT_BOX.y + LEFT_BOX.h - 6) return null;
              return (
                <text
                  key={`r-lbl-${rv}`}
                  x={LEFT_BOX.x - 6}
                  y={sy + 4}
                  textAnchor="end"
                  fontSize="11"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-axis-label)"
                >
                  {rv}
                </text>
              );
            })}

            {/* Left pane theta tick labels below box */}
            {thetaTicks.map((tv) => {
              const sx = toCartScreenX(tv);
              return (
                <text
                  key={`t-lbl-${tv.toFixed(3)}`}
                  x={sx}
                  y={LEFT_BOX.y + LEFT_BOX.h + 16}
                  textAnchor="middle"
                  fontSize="11"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-axis-label)"
                >
                  {formatPiFraction(tv)}
                </text>
              );
            })}

            {/* RIGHT PANE: Polar Grid & Spoke */}
            <rect
              x={RIGHT_BOX.x}
              y={RIGHT_BOX.y}
              width={RIGHT_BOX.w}
              height={RIGHT_BOX.h}
              rx={6}
              fill="var(--math-canvas-bg)"
              stroke="var(--border-color)"
              strokeWidth={1}
            />

            <g clipPath={`url(#${rightClipId})`}>
              {/* Angle spokes */}
              {spokeAngles.map((ang, i) => {
                const isAxis = i % 3 === 0;
                const ex = POLAR_CX + (POLAR_RADIUS_PX + 14) * Math.cos(ang);
                const ey = POLAR_CY - (POLAR_RADIUS_PX + 14) * Math.sin(ang);
                return (
                  <line
                    key={`spoke-${i}`}
                    x1={POLAR_CX}
                    y1={POLAR_CY}
                    x2={ex}
                    y2={ey}
                    stroke={isAxis ? 'var(--math-axis)' : 'var(--math-grid-major)'}
                    strokeWidth={isAxis ? 1.3 : 0.9}
                    strokeOpacity={isAxis ? 0.85 : 0.75}
                  />
                );
              })}

              {/* Concentric circles */}
              {polarCircles.map((rVal) => {
                const radPx = rVal * polarScale;
                return (
                  <g key={`ring-${rVal}`}>
                    <circle
                      cx={POLAR_CX}
                      cy={POLAR_CY}
                      r={radPx}
                      fill="none"
                      stroke="var(--math-grid-major)"
                      strokeWidth={1}
                    />
                    <text
                      x={POLAR_CX + radPx + 3}
                      y={POLAR_CY - 4}
                      fontSize="10"
                      fontFamily="var(--font-mono)"
                      fill="var(--math-axis-label)"
                    >
                      {rVal}
                    </text>
                  </g>
                );
              })}

              {/* Cardinal angle labels */}
              <text
                x={POLAR_CX + POLAR_RADIUS_PX + 12}
                y={POLAR_CY + 14}
                fontSize="11"
                fontFamily="var(--font-mono)"
                fill="var(--math-axis-label)"
              >
                0
              </text>
              <text
                x={POLAR_CX + 6}
                y={POLAR_CY - POLAR_RADIUS_PX - 8}
                fontSize="11"
                fontFamily="var(--font-mono)"
                fill="var(--math-axis-label)"
              >
                π/2
              </text>
              <text
                x={POLAR_CX - POLAR_RADIUS_PX - 15}
                y={POLAR_CY + 14}
                fontSize="11"
                fontFamily="var(--font-mono)"
                fill="var(--math-axis-label)"
              >
                π
              </text>
              <text
                x={POLAR_CX + 6}
                y={POLAR_CY + POLAR_RADIUS_PX + 16}
                fontSize="11"
                fontFamily="var(--font-mono)"
                fill="var(--math-axis-label)"
              >
                3π/2
              </text>

              {/* Ghost full polar curve */}
              <path
                d={ghostPolarPath}
                fill="none"
                stroke="var(--text-muted)"
                strokeOpacity={0.32}
                strokeWidth={1.8}
                strokeDasharray="4 4"
              />

              {/* Traced polar curve colored by sign */}
              {tracedSegments.map((seg, idx) => (
                <path
                  key={`polar-line-${idx}`}
                  d={buildPolarSegmentPath(seg.points)}
                  fill="none"
                  stroke={seg.sign === 'pos' ? 'var(--math-curve)' : 'var(--math-tangent)'}
                  strokeWidth={2.9}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}

              {/* Angle sweep arc around pole */}
              {modTheta > 0.04 && modTheta < 2 * Math.PI - 0.04 && (
                <path
                  d={`M ${POLAR_CX + arcRadiusPx} ${POLAR_CY} A ${arcRadiusPx} ${arcRadiusPx} 0 ${arcLargeFlag} 0 ${arcEndX.toFixed(2)} ${arcEndY.toFixed(2)}`}
                  fill="none"
                  stroke="var(--math-secant)"
                  strokeWidth={1.8}
                />
              )}

              {/* Forward direction guide ray along +theta */}
              <line
                x1={POLAR_CX}
                y1={POLAR_CY}
                x2={toPolarScreenX(forwardRayTip.x)}
                y2={toPolarScreenY(forwardRayTip.y)}
                stroke="var(--math-secant)"
                strokeWidth={1.4}
                strokeDasharray="4 4"
                strokeOpacity={0.75}
              />

              {/* Active rotating spoke (solid if r >= 0, dashed backward if r < 0) */}
              <line
                x1={POLAR_CX}
                y1={POLAR_CY}
                x2={polarPtX}
                y2={polarPtY}
                stroke={isNegativeR ? 'var(--math-tangent)' : 'var(--math-curve)'}
                strokeWidth={2.8}
                strokeDasharray={isNegativeR ? '6 4' : undefined}
                strokeLinecap="round"
              />

              {/* Origin dot */}
              <circle cx={POLAR_CX} cy={POLAR_CY} r={3.5} fill="var(--math-axis)" />

              {/* Polar point P */}
              <circle
                cx={polarPtX}
                cy={polarPtY}
                r={7.5}
                fill={isNegativeR ? 'var(--math-tangent)' : 'var(--math-handle-p)'}
                stroke="var(--math-handle-ring)"
                strokeWidth={2.2}
                style={{ cursor: 'grab' }}
              />
            </g>

            {/* Bottom status pill inside SVG */}
            <g>
              <rect
                x={92}
                y={482}
                width={616}
                height={28}
                rx={14}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={400}
                y={500}
                textAnchor="middle"
                fontSize="12"
                fontFamily="var(--font-mono)"
                fill={isNegativeR ? 'var(--math-tangent)' : 'var(--text-primary)'}
                fontWeight="600"
              >
                {`θ = ${formatNum(theta, 2)} (${formatPiFraction(theta)})   |   r(θ) = ${formatNum(currentR, 3)}   |   ${
                  isNegativeR
                    ? 'r < 0: reflected backward along θ + π'
                    : 'r ≥ 0: forward along θ'
                }`}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <span>
              <MathTex tex={meta.formulaTex} /> (<MathTex tex="r \ge 0" />)
            </span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            <span>
              Reflected (<MathTex tex="r < 0" />)
            </span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            <span>
              Forward ray <MathTex tex="\theta" />
            </span>
          </span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: '1.6fr 1fr' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Angle θ (drag either graph directly!)</span>
              <span className="mono-val">
                {formatNum(theta, 2)} rad ({formatPiFraction(theta)})
              </span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={meta.thetaMin}
              max={meta.thetaMax}
              step={0.01}
              value={theta}
              onChange={(e) => {
                setIsAnimating(false);
                setTheta(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <div className="control-field">
            <div className="control-label-row">
              <span>Jump to Landmark Angle</span>
            </div>
            <div className="zoom-presets">
              {[
                { label: 'π/2', val: Math.PI / 2 },
                { label: '2π/3', val: (2 * Math.PI) / 3 },
                { label: 'π', val: Math.PI },
                { label: '3π/2', val: (3 * Math.PI) / 2 },
                { label: '2π', val: 2 * Math.PI },
              ].map((snap) => (
                <button
                  key={snap.label}
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setIsAnimating(false);
                    setTheta(clamp(snap.val, meta.thetaMin, meta.thetaMax));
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
          <h2 className="panel-heading">Cartesian Wave to Polar Spoke</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Polar curve</span>
            <MathTex tex={meta.formulaTex} />
          </div>
          <div className="readout-row">
            <span>Angle &amp; Radius</span>
            <MathTex
              tex={String.raw`\theta = ${formatNum(theta, 2)},\quad r = ${formatNum(currentR, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Cartesian coords</span>
            <MathTex
              tex={String.raw`(x, y) = (${formatNum(currentCart.x, 2)},\; ${formatNum(currentCart.y, 2)})`}
            />
          </div>
        </div>

        <div className="insight-callout">{intuitionText}</div>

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

export default PolarCoordinatesViz;
