import { useEffect, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import {
  DX_MAX,
  DX_MIN,
  PRODUCT_PRESETS,
  X_MAX,
  X_MIN,
  evaluateProductGeometry,
  fitDeltaXFromCorner,
  getProductPreset,
  type ProductPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

const BOX_X0 = 58;
const BOX_Y0 = 424;
const BOX_W = 462;
const BOX_H = 382;

const TRACK_X0 = 58;
const TRACK_X1 = 520;
const TRACK_Y = 492;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: ProductPresetId;
  x: number;
  dx: number;
  showTrap: boolean;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'shrink-corner',
    title: '1. Shrink Δx to crush the corner term',
    description:
      'Press "Shrink Δx → 0" or drag the amber corner inward. The two strips stay proportional to Δx, while Δu·Δv shrinks as (Δx)² and vanishes per unit Δx.',
    preset: 'linear',
    x: 0.9,
    dx: 0.95,
    showTrap: false,
  },
  {
    id: 'flat-side',
    title: '2. Hold one side nearly flat',
    description:
      'Near x = π/2 ≈ 1.57 on the wave preset, u′(x) ≈ 0. The right strip Δu·v nearly disappears, leaving almost only u·Δv!',
    preset: 'wave',
    x: 1.57,
    dx: 0.45,
    showTrap: false,
  },
  {
    id: 'naive-trap',
    title: '3. Compare naive u′v′ trap vs. L-border',
    description:
      'Why isn’t (uv)′ equal to u′v′? Because u′v′ only tracks the tiny corner Δu·Δv and ignores the two huge edge strips u·Δv + v·Δu!',
    preset: 'linear',
    x: 1.2,
    dx: 0.65,
    showTrap: true,
  },
];

export function ProductRuleGeometryViz() {
  const [preset, setPreset] = useState<ProductPresetId>('linear');
  const [x, setX] = useState<number>(0.9);
  const [dx, setDx] = useState<number>(0.95);
  const [showTrap, setShowTrap] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('shrink-corner');
  const [dragging, setDragging] = useState<'corner' | 'x' | null>(null);
  const [isAnimating, setIsAnimating] = useState<boolean>(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const animRef = useRef<number | null>(null);

  const presetMeta = getProductPreset(preset);
  const g = evaluateProductGeometry(preset, x, dx);

  const scaleX = BOX_W / presetMeta.maxU;
  const scaleY = BOX_H / presetMeta.maxV;
  const toSvgX = (uVal: number) => BOX_X0 + uVal * scaleX;
  const toSvgY = (vVal: number) => BOX_Y0 - vVal * scaleY;

  useEffect(() => {
    return () => {
      if (animRef.current !== null) {
        cancelAnimationFrame(animRef.current);
      }
    };
  }, []);

  const stopAnimation = () => {
    if (animRef.current !== null) {
      cancelAnimationFrame(animRef.current);
      animRef.current = null;
    }
    setIsAnimating(false);
  };

  const handleShrinkDx = () => {
    stopAnimation();
    const startDx = dx <= 0.08 ? 1.05 : dx;
    const targetDx = DX_MIN;
    const durationMs = 1700;
    const startTime = performance.now();
    setIsAnimating(true);

    const step = (now: number) => {
      const t = clamp((now - startTime) / durationMs, 0, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      setDx(startDx + (targetDx - startDx) * eased);
      if (t < 1) {
        animRef.current = requestAnimationFrame(step);
      } else {
        animRef.current = null;
        setIsAnimating(false);
      }
    };

    animRef.current = requestAnimationFrame(step);
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    stopAnimation();
    setPreset(prompt.preset);
    setX(prompt.x);
    setDx(prompt.dx);
    setShowTrap(prompt.showTrap);
    setActivePromptId(prompt.id);
  };

  const clientToSvg = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { sx: 0, sy: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      sx: ((clientX - rect.left) / rect.width) * SVG_WIDTH,
      sy: ((clientY - rect.top) / rect.height) * SVG_HEIGHT,
    };
  };

  const handlePointerDownCorner = (event: React.PointerEvent<SVGGElement>) => {
    event.stopPropagation();
    stopAnimation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging('corner');
  };

  const handlePointerDownTrack = (event: React.PointerEvent<SVGGElement>) => {
    event.stopPropagation();
    stopAnimation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging('x');
    const { sx } = clientToSvg(event.clientX, event.clientY);
    const frac = clamp((sx - TRACK_X0) / (TRACK_X1 - TRACK_X0), 0, 1);
    setX(X_MIN + frac * (X_MAX - X_MIN));
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const { sx, sy } = clientToSvg(event.clientX, event.clientY);
    if (dragging === 'corner') {
      const targetU = (sx - BOX_X0) / scaleX;
      const targetV = (BOX_Y0 - sy) / scaleY;
      setDx(fitDeltaXFromCorner(preset, x, targetU, targetV));
    } else if (dragging === 'x') {
      const frac = clamp((sx - TRACK_X0) / (TRACK_X1 - TRACK_X0), 0, 1);
      setX(X_MIN + frac * (X_MAX - X_MIN));
    }
  };

  const handleSvgPointerUp = () => {
    setDragging(null);
  };

  // Geometric rectangle bounds in SVG space
  const baseX = toSvgX(0);
  const baseY = toSvgY(g.v);
  const baseW = Math.max(0, g.u * scaleX);
  const baseH = Math.max(0, g.v * scaleY);

  // Right strip: spans u..u+du horizontally, 0..v vertically
  const rightMinU = Math.min(g.u, g.uNext);
  const rightW = Math.abs(g.du) * scaleX;
  const rightX = toSvgX(rightMinU);

  // Top strip: spans 0..u horizontally, v..v+dv vertically
  const topMaxV = Math.max(g.v, g.vNext);
  const topH = Math.abs(g.dv) * scaleY;
  const topY = toSvgY(topMaxV);

  // Corner: spans u..u+du horizontally, v..v+dv vertically
  const cornerX = rightX;
  const cornerY = topY;
  const cornerW = rightW;
  const cornerH = topH;

  // Outer corner handle position
  const handleCornerX = toSvgX(g.uNext);
  const handleCornerY = toSvgY(g.vNext);

  // X track handle position
  const xTrackHandleX = TRACK_X0 + ((x - X_MIN) / (X_MAX - X_MIN)) * (TRACK_X1 - TRACK_X0);

  // Ticks
  const uTicks = useMemo(() => {
    const step = presetMeta.maxU > 3.2 ? 1 : 0.5;
    const list: number[] = [];
    for (let t = step; t <= presetMeta.maxU + 1e-6; t += step) {
      list.push(Number(t.toFixed(2)));
    }
    return list;
  }, [presetMeta.maxU]);

  const vTicks = useMemo(() => {
    const step = 0.5;
    const list: number[] = [];
    for (let t = step; t <= presetMeta.maxV + 1e-6; t += step) {
      list.push(Number(t.toFixed(2)));
    }
    return list;
  }, [presetMeta.maxV]);

  // Bar scale for right breakdown card
  const barMax = Math.max(
    4.5,
    Math.abs(g.totalRate) * 1.15,
    Math.abs(g.uDvDx) + Math.abs(g.vDuDx) + Math.abs(g.cornerRate),
    Math.abs(g.naiveRateTrap) * 1.15,
  );
  const barWidth = (val: number) => clamp((Math.abs(val) / barMax) * 190, 0, 190);

  const insightMessage = useMemo(() => {
    if (showTrap) {
      return `Naive trap u′·v′ = ${formatNum(g.naiveExactTrap, 2)} only captures the tiny corner, missing the two side strips that produce the real rate ${formatNum(g.exactDerivative, 2)}!`;
    }
    if (dx <= 0.06) {
      return `At Δx = ${formatNum(dx, 2)}, the corner term (Δu·Δv)/Δx is only ${formatNum(g.cornerRate, 3)}—virtually zero—while the L-border equals (uv)′ = ${formatNum(g.exactDerivative, 2)}.`;
    }
    if (Math.abs(g.duDxExact) < 0.08) {
      return `u(x) is nearly flat here (u′ = ${formatNum(g.duDxExact, 2)}), so the right strip v·Δu almost vanishes and u·Δv dominates.`;
    }
    return 'Watch the new area form an L-shaped border: two long edge strips u·Δv + v·Δu plus one tiny corner Δu·Δv.';
  }, [showTrap, dx, g]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose product factors">
            {PRODUCT_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${preset === item.id ? 'is-selected' : ''}`}
                onClick={() => {
                  stopAnimation();
                  setPreset(item.id);
                }}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={handleShrinkDx}
              disabled={isAnimating}
            >
              {isAnimating ? 'Shrinking Δx…' : 'Shrink Δx → 0'}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${showTrap ? 'is-selected' : ''}`}
              onClick={() => setShowTrap((prev) => !prev)}
            >
              {showTrap ? 'Hide u′v′ Trap' : 'Compare u′v′ Trap'}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                stopAnimation();
                setX(0.9);
                setDx(0.95);
                setShowTrap(false);
              }}
            >
              Reset
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            style={{ aspectRatio: `${SVG_WIDTH} / ${SVG_HEIGHT}` }}
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            aria-label="Geometric rectangle model of the product rule"
          >
            {/* Subtle background grid for u-v space */}
            <g>
              {uTicks.map((ut) => {
                const sx = toSvgX(ut);
                return (
                  <g key={`u-${ut}`}>
                    <line
                      x1={sx}
                      y1={BOX_Y0 - BOX_H}
                      x2={sx}
                      y2={BOX_Y0}
                      stroke="var(--math-grid-major)"
                      strokeWidth={1}
                    />
                    <text
                      x={sx}
                      y={BOX_Y0 + 16}
                      textAnchor="middle"
                      fontSize="11"
                      fontFamily="var(--font-mono)"
                      fill="var(--math-axis-label)"
                    >
                      {formatNum(ut, 1)}
                    </text>
                  </g>
                );
              })}

              {vTicks.map((vt) => {
                const sy = toSvgY(vt);
                return (
                  <g key={`v-${vt}`}>
                    <line
                      x1={BOX_X0}
                      y1={sy}
                      x2={BOX_X0 + BOX_W}
                      y2={sy}
                      stroke="var(--math-grid-major)"
                      strokeWidth={1}
                    />
                    <text
                      x={BOX_X0 - 8}
                      y={sy + 4}
                      textAnchor="end"
                      fontSize="11"
                      fontFamily="var(--font-mono)"
                      fill="var(--math-axis-label)"
                    >
                      {formatNum(vt, 1)}
                    </text>
                  </g>
                );
              })}

              {/* Axes */}
              <line
                x1={BOX_X0}
                y1={BOX_Y0}
                x2={BOX_X0 + BOX_W + 10}
                y2={BOX_Y0}
                stroke="var(--math-axis)"
                strokeWidth={1.6}
              />
              <line
                x1={BOX_X0}
                y1={BOX_Y0}
                x2={BOX_X0}
                y2={BOX_Y0 - BOX_H - 10}
                stroke="var(--math-axis)"
                strokeWidth={1.6}
              />
              <text
                x={BOX_X0 + BOX_W + 6}
                y={BOX_Y0 - 8}
                textAnchor="end"
                fontSize="12"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-axis-label)"
              >
                width u
              </text>
              <text
                x={BOX_X0 + 8}
                y={BOX_Y0 - BOX_H + 12}
                fontSize="12"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-axis-label)"
              >
                height v
              </text>
            </g>

            {/* Base rectangle: u * v */}
            <rect
              x={baseX}
              y={baseY}
              width={baseW}
              height={baseH}
              fill="var(--math-curve)"
              fillOpacity={0.14}
              stroke="var(--math-curve)"
              strokeWidth={2.2}
            />
            {baseW > 70 && baseH > 40 && (
              <g>
                <text
                  x={baseX + baseW / 2}
                  y={baseY + baseH / 2 - 4}
                  textAnchor="middle"
                  fontSize="15"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-curve)"
                >
                  u · v = {formatNum(g.baseArea, 2)}
                </text>
                <text
                  x={baseX + baseW / 2}
                  y={baseY + baseH / 2 + 15}
                  textAnchor="middle"
                  fontSize="11.5"
                  fontFamily="var(--font-mono)"
                  fill="var(--text-secondary)"
                >
                  {formatNum(g.u, 2)} × {formatNum(g.v, 2)}
                </text>
              </g>
            )}

            {/* Right strip: v * Δu */}
            {rightW > 0.5 && (
              <g>
                <rect
                  x={rightX}
                  y={baseY}
                  width={rightW}
                  height={baseH}
                  fill="var(--math-secant)"
                  fillOpacity={g.du >= 0 ? 0.24 : 0.14}
                  stroke="var(--math-secant)"
                  strokeWidth={1.8}
                  strokeDasharray={g.du < 0 ? '5 3' : undefined}
                />
                {rightW > 34 && baseH > 32 && (
                  <text
                    x={rightX + rightW / 2}
                    y={baseY + baseH / 2 + 4}
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                    fill="var(--math-secant)"
                  >
                    v·Δu
                  </text>
                )}
                {rightW > 24 && (
                  <text
                    x={rightX + rightW / 2}
                    y={baseY + baseH - 8}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontFamily="var(--font-mono)"
                    fill="var(--math-secant)"
                  >
                    {g.du >= 0 ? '+' : '−'}Δu
                  </text>
                )}
              </g>
            )}

            {/* Top strip: u * Δv */}
            {topH > 0.5 && (
              <g>
                <rect
                  x={baseX}
                  y={topY}
                  width={baseW}
                  height={topH}
                  fill="var(--math-area)"
                  fillOpacity={g.dv >= 0 ? 0.24 : 0.14}
                  stroke="var(--math-area)"
                  strokeWidth={1.8}
                  strokeDasharray={g.dv < 0 ? '5 3' : undefined}
                />
                {baseW > 55 && topH > 20 && (
                  <text
                    x={baseX + baseW / 2}
                    y={topY + topH / 2 + 4}
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                    fill="var(--math-area)"
                  >
                    u·Δv = {formatNum(g.topStripArea, 2)}
                  </text>
                )}
                {topH > 16 && (
                  <text
                    x={baseX + 8}
                    y={topY + topH / 2 + 4}
                    fontSize="10.5"
                    fontFamily="var(--font-mono)"
                    fill="var(--math-area)"
                  >
                    Δv
                  </text>
                )}
              </g>
            )}

            {/* Top-right corner: Δu * Δv */}
            {cornerW > 0.5 && cornerH > 0.5 && (
              <g>
                <rect
                  x={cornerX}
                  y={cornerY}
                  width={cornerW}
                  height={cornerH}
                  fill="var(--math-tangent)"
                  fillOpacity={showTrap ? 0.55 : 0.36}
                  stroke="var(--math-tangent)"
                  strokeWidth={showTrap ? 2.6 : 1.8}
                />
                {cornerW > 42 && cornerH > 24 && (
                  <text
                    x={cornerX + cornerW / 2}
                    y={cornerY + cornerH / 2 + 4}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                    fill="var(--math-tangent)"
                  >
                    Δu·Δv
                  </text>
                )}
              </g>
            )}

            {/* Naive trap callout pointing at corner when active */}
            {showTrap && (
              <g transform={`translate(${clamp(handleCornerX - 150, BOX_X0 + 10, 320)}, ${Math.max(12, cornerY - 46)})`}>
                <rect
                  width={185}
                  height={36}
                  rx={6}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-tangent)"
                  strokeWidth={1.5}
                />
                <text
                  x={10}
                  y={15}
                  fontSize="11"
                  fontWeight="700"
                  fill="var(--math-tangent)"
                >
                  Naive trap u′v′ ignores strips!
                </text>
                <text
                  x={10}
                  y={29}
                  fontSize="10.5"
                  fontFamily="var(--font-mono)"
                  fill="var(--text-secondary)"
                >
                  only tracks corner Δu·Δv
                </text>
              </g>
            )}

            {/* Draggable outer corner handle (u + Δu, v + Δv) */}
            <g
              onPointerDown={handlePointerDownCorner}
              style={{ cursor: dragging === 'corner' ? 'grabbing' : 'grab' }}
              role="slider"
              aria-label="Drag outer corner to change Δx"
              aria-valuenow={Number(dx.toFixed(2))}
            >
              <circle cx={handleCornerX} cy={handleCornerY} r={22} fill="transparent" />
              <circle
                cx={handleCornerX}
                cy={handleCornerY}
                r={8.5}
                fill="var(--math-handle-q)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
              />
              <rect
                x={clamp(handleCornerX + 10, BOX_X0 + 4, 434)}
                y={clamp(handleCornerY - 24, 10, BOX_Y0 - 30)}
                width={84}
                height={20}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={clamp(handleCornerX + 10, BOX_X0 + 4, 434) + 42}
                y={clamp(handleCornerY - 24, 10, BOX_Y0 - 30) + 14}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-secant)"
              >
                Δx = {formatNum(dx, 2)}
              </text>
            </g>

            {/* Bottom x scrubber track on canvas */}
            <g
              onPointerDown={handlePointerDownTrack}
              style={{ cursor: dragging === 'x' ? 'grabbing' : 'pointer' }}
              role="slider"
              aria-label="Drag x position along number line"
              aria-valuenow={Number(x.toFixed(2))}
            >
              <rect
                x={TRACK_X0 - 8}
                y={TRACK_Y - 18}
                width={TRACK_X1 - TRACK_X0 + 16}
                height={42}
                rx={8}
                fill="var(--bg-subtle)"
                stroke="var(--math-grid-major)"
                strokeWidth={1}
              />
              <line
                x1={TRACK_X0}
                y1={TRACK_Y}
                x2={TRACK_X1}
                y2={TRACK_Y}
                stroke="var(--math-axis)"
                strokeWidth={2.5}
                strokeLinecap="round"
              />
              {/* Active Δx span along x-axis */}
              <line
                x1={xTrackHandleX}
                y1={TRACK_Y}
                x2={TRACK_X0 + (clamp(x + dx, X_MIN, X_MAX + DX_MAX) / (X_MAX - X_MIN)) * (TRACK_X1 - TRACK_X0)}
                y2={TRACK_Y}
                stroke="var(--math-secant)"
                strokeWidth={4}
                opacity={0.75}
              />
              <text
                x={TRACK_X0 + 4}
                y={TRACK_Y + 17}
                fontSize="10.5"
                fontFamily="var(--font-mono)"
                fill="var(--text-muted)"
              >
                x = {formatNum(x, 2)}  (drag to slide base rectangle)
              </text>
              <circle
                cx={xTrackHandleX}
                cy={TRACK_Y}
                r={8}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.4}
              />
            </g>

            {/* Right-side Per-Δx Rate Breakdown Panel */}
            <g transform="translate(544, 34)">
              <rect
                x={0}
                y={0}
                width={238}
                height={478}
                rx={10}
                fill="var(--bg-subtle)"
                stroke="var(--math-grid-major)"
                strokeWidth={1.2}
              />
              <text
                x={16}
                y={26}
                fontSize="13"
                fontWeight="700"
                fill="var(--text-primary)"
              >
                Rate per Δx Breakdown
              </text>
              <text
                x={16}
                y={44}
                fontSize="11"
                fontFamily="var(--font-mono)"
                fill="var(--text-muted)"
              >
                Divide each piece by Δx = {formatNum(dx, 2)}
              </text>

              {/* Bar 1: u * (Δv/Δx) */}
              <g transform="translate(16, 68)">
                <text x={0} y={12} fontSize="11.5" fontWeight="700" fill="var(--math-area)">
                  Top strip: u·(Δv/Δx) = {formatNum(g.uDvDx, 3)}
                </text>
                <rect x={0} y={20} width={190} height={14} rx={4} fill="var(--bg-surface)" stroke="var(--math-grid-major)" />
                <rect x={0} y={20} width={barWidth(g.uDvDx)} height={14} rx={4} fill="var(--math-area)" opacity={0.85} />
              </g>

              {/* Bar 2: v * (Δu/Δx) */}
              <g transform="translate(16, 122)">
                <text x={0} y={12} fontSize="11.5" fontWeight="700" fill="var(--math-secant)">
                  Right strip: v·(Δu/Δx) = {formatNum(g.vDuDx, 3)}
                </text>
                <rect x={0} y={20} width={190} height={14} rx={4} fill="var(--bg-surface)" stroke="var(--math-grid-major)" />
                <rect x={0} y={20} width={barWidth(g.vDuDx)} height={14} rx={4} fill="var(--math-secant)" opacity={0.85} />
              </g>

              {/* Bar 3: Corner (Δu*Δv)/Δx */}
              <g transform="translate(16, 176)">
                <text x={0} y={12} fontSize="11.5" fontWeight="700" fill="var(--math-tangent)">
                  Corner: (Δu·Δv)/Δx = {formatNum(g.cornerRate, 3)}
                </text>
                <rect x={0} y={20} width={190} height={14} rx={4} fill="var(--bg-surface)" stroke="var(--math-grid-major)" />
                <rect x={0} y={20} width={barWidth(g.cornerRate)} height={14} rx={4} fill="var(--math-tangent)" opacity={0.9} />
                <text x={0} y={50} fontSize="10.5" fontFamily="var(--font-mono)" fill="var(--text-muted)">
                  {Math.abs(g.cornerRate) < 0.05 ? '≈ 0 (vanishes as Δx → 0!)' : 'shrinks linearly to 0'}
                </text>
              </g>

              <line x1={16} y1={246} x2={222} y2={246} stroke="var(--math-grid-major)" strokeWidth={1.2} />

              {/* Total Δ(uv)/Δx */}
              <g transform="translate(16, 264)">
                <text x={0} y={12} fontSize="12" fontWeight="700" fill="var(--text-primary)">
                  Total Δ(uv)/Δx = {formatNum(g.totalRate, 3)}
                </text>
                <rect x={0} y={20} width={190} height={16} rx={4} fill="var(--bg-surface)" stroke="var(--math-grid-major)" />
                <rect x={0} y={20} width={barWidth(g.totalRate)} height={16} rx={4} fill="var(--math-curve)" opacity={0.85} />
                <text x={0} y={52} fontSize="11" fontFamily="var(--font-mono)" fill="var(--math-curve)">
                  Exact (uv)′ = {formatNum(g.exactDerivative, 3)}
                </text>
              </g>

              {/* Naive trap comparison */}
              <g transform="translate(16, 350)">
                <rect
                  x={-6}
                  y={-8}
                  width={218}
                  height={106}
                  rx={8}
                  fill="var(--math-callout-bg)"
                  stroke={showTrap ? 'var(--math-tangent)' : 'var(--math-callout-border)'}
                  strokeWidth={showTrap ? 1.8 : 1}
                />
                <text x={4} y={12} fontSize="11.5" fontWeight="700" fill="var(--math-tangent)">
                  Common Mistake: (Δu/Δx)(Δv/Δx)
                </text>
                <rect x={4} y={22} width={190} height={14} rx={4} fill="var(--bg-surface)" stroke="var(--math-grid-major)" />
                <rect x={4} y={22} width={barWidth(g.naiveRateTrap)} height={14} rx={4} fill="var(--math-tangent)" opacity={0.55} />
                <text x={4} y={53} fontSize="11" fontFamily="var(--font-mono)" fill="var(--text-secondary)">
                  u′·v′ = {formatNum(g.naiveExactTrap, 3)} ≠ {formatNum(g.exactDerivative, 3)}
                </text>
                <text x={4} y={72} fontSize="10.5" fill="var(--text-muted)">
                  Dividing Δu·Δv by (Δx)² misses
                </text>
                <text x={4} y={86} fontSize="10.5" fill="var(--text-muted)">
                  both strips u·v′ and v·u′!
                </text>
              </g>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Base <MathTex tex={String.raw`u\cdot v`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            Right strip <MathTex tex={String.raw`v\,\Delta u`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            Top strip <MathTex tex={String.raw`u\,\Delta v`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Corner <MathTex tex={String.raw`\Delta u\,\Delta v`} />
          </span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Position x</span>
              <span className="mono-val">{formatNum(x, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={X_MIN}
              max={X_MAX}
              step={0.02}
              value={x}
              onChange={(e) => {
                stopAnimation();
                setX(Number(e.target.value));
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Step Δx</span>
              <span className="mono-val">{formatNum(dx, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={DX_MIN}
              max={DX_MAX}
              step={0.01}
              value={dx}
              onChange={(e) => {
                stopAnimation();
                setDx(Number(e.target.value));
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Why (uv)′ = uv′ + vu′</h2>
        </div>

        <div className="math-readout-box">
          <div style={{ overflowX: 'auto', paddingBottom: '0.2rem' }}>
            <MathTex
              display
              tex={String.raw`\frac{\Delta(uv)}{\Delta x} = u\frac{\Delta v}{\Delta x} + v\frac{\Delta u}{\Delta x} + \underbrace{\frac{\Delta u\,\Delta v}{\Delta x}}_{\to\, 0}`}
            />
          </div>
          <div className="readout-row">
            <span>Sum of terms</span>
            <MathTex
              tex={String.raw`${formatNum(g.uDvDx, 2)} + ${formatNum(g.vDuDx, 2)} + ${formatNum(g.cornerRate, 3)} = ${formatNum(g.totalRate, 2)}`}
            />
          </div>
          <div className="readout-row">
            <span>Exact <MathTex tex={String.raw`(uv)'`} /></span>
            <MathTex tex={String.raw`${formatNum(g.exactDerivative, 3)}`} />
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

export default ProductRuleGeometryViz;
