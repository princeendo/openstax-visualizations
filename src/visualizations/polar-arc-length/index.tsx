import { useId, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  computeLocalPolarTriangle,
  getPolarArcPreset,
  integratePolarArcLength,
  POLAR_ARC_PRESETS,
  samplePolarArcCurve,
  unwrapArcThetaNear,
  type PolarArcPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 540;

const MAIN_BOX = { x: 14, y: 14, w: 500, h: 512 };
const INSET_BOX = { x: 528, y: 14, w: 258, h: 274 };
const STATS_BOX = { x: 528, y: 300, w: 258, h: 226 };

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: PolarArcPresetId;
  theta: number;
  dTheta: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'circle-dr-zero',
    title: '1. On a circle (dr = 0), arc length reduces to r·dθ',
    description:
      'At θ = 0 on 2.6 cos θ, r′(0) = 0 so dr ≈ 0 and the local step is purely angular r·dθ. Drag θ toward π/2: radial dr grows as r·dθ shrinks, keeping √(r² + r′²) = 2.6 constant!',
    preset: 'circle-offcenter',
    theta: 0,
    dTheta: 0.22,
  },
  {
    id: 'spiral-radial',
    title: '2. On a spiral, dr adds extra length every turn',
    description:
      'Unlike a centered circle, the spiral r(θ) = 0.35θ + 0.5 stretches radially by dr = 0.35 dθ on every turn, tilting ds outward via √((r dθ)² + dr²).',
    preset: 'spiral',
    theta: 4.2,
    dTheta: 0.35,
  },
  {
    id: 'cardioid-pinch',
    title: '3. Cardioid pinch at θ = π',
    description:
      'Near θ = π on 1.3(1 + cos θ), r shrinks toward 0 so both r·dθ and dr collapse at the origin cusp—leaving ds ≈ 0 right at the pinch.',
    preset: 'cardioid',
    theta: Math.PI - 0.16,
    dTheta: 0.24,
  },
];

function formatPiVal(rad: number): string {
  const ratio = rad / Math.PI;
  if (Math.abs(ratio) < 0.015) return '0';
  if (Math.abs(ratio - 1) < 0.015) return 'π';
  if (Math.abs(ratio - 0.5) < 0.015) return 'π/2';
  if (Math.abs(ratio + 0.5) < 0.015) return '−π/2';
  if (Math.abs(ratio - 2) < 0.015) return '2π';
  if (Math.abs(ratio - 3) < 0.015) return '3π';
  return `${formatNum(ratio, 2)}π`;
}

export function PolarArcLengthViz() {
  const [preset, setPreset] = useState<PolarArcPresetId>('spiral');
  const [theta, setTheta] = useState<number>(4.2);
  const [dTheta, setDTheta] = useState<number>(0.32);
  const [dragging, setDragging] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const mainClipId = useId();
  const insetClipId = useId();

  const meta = getPolarArcPreset(preset);

  const mainBounds = useMemo(() => {
    const halfY =
      preset === 'spiral' ? 4.25 : preset === 'cardioid' ? 2.25 : 1.9;
    const halfX = (halfY * MAIN_BOX.w) / MAIN_BOX.h;
    return {
      xMin: meta.centerWorldX - halfX,
      xMax: meta.centerWorldX + halfX,
      yMin: meta.centerWorldY - halfY,
      yMax: meta.centerWorldY + halfY,
    };
  }, [preset, meta.centerWorldX, meta.centerWorldY]);

  const mainTransform = useMemo(
    () => createPlotTransform(mainBounds, MAIN_BOX.w, MAIN_BOX.h),
    [mainBounds],
  );

  const toMainX = (wx: number) => MAIN_BOX.x + mainTransform.toScreenX(wx);
  const toMainY = (wy: number) => MAIN_BOX.y + mainTransform.toScreenY(wy);
  const mainScale = MAIN_BOX.h / (mainBounds.yMax - mainBounds.yMin);

  const maxStartTheta = Math.max(meta.thetaMin, meta.thetaMax - dTheta);
  const clampedTheta = clamp(theta, meta.thetaMin, maxStartTheta);

  const curveSamples = useMemo(
    () => samplePolarArcCurve(preset, meta.thetaMin, meta.thetaMax, 380),
    [preset, meta.thetaMin, meta.thetaMax],
  );

  const curvePath = useMemo(
    () =>
      curveSamples
        .map(
          (pt, idx) =>
            `${idx === 0 ? 'M' : 'L'} ${toMainX(pt.x).toFixed(2)} ${toMainY(pt.y).toFixed(2)}`,
        )
        .join(' '),
    [curveSamples, mainTransform],
  );

  const tri = useMemo(
    () => computeLocalPolarTriangle(preset, clampedTheta, dTheta),
    [preset, clampedTheta, dTheta],
  );

  const totalArcLength = useMemo(
    () => integratePolarArcLength(preset, meta.thetaMin, meta.thetaMax, 480),
    [preset, meta.thetaMin, meta.thetaMax],
  );

  const arcUpToTheta = useMemo(
    () => integratePolarArcLength(preset, meta.thetaMin, clampedTheta, 240),
    [preset, meta.thetaMin, clampedTheta],
  );

  // Main polar origin in screen coords
  const ox = toMainX(0);
  const oy = toMainY(0);

  // Main arc P1 -> Q (centered at origin, radius r1)
  const mainArcRadiusPx = Math.abs(tri.r1) * mainScale;
  const mainP1x = toMainX(tri.p1.x);
  const mainP1y = toMainY(tri.p1.y);
  const mainQx = toMainX(tri.q.x);
  const mainQy = toMainY(tri.q.y);
  const mainP2x = toMainX(tri.p2.x);
  const mainP2y = toMainY(tri.p2.y);

  // Zoomed inset transform centered on {P1, Q, P2}
  const insetGeometry = useMemo(() => {
    const xs = [tri.p1.x, tri.q.x, tri.p2.x];
    const ys = [tri.p1.y, tri.q.y, tri.p2.y];
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const span = Math.max(maxX - minX, maxY - minY, 0.08);
    const cxWorld = 0.5 * (minX + maxX);
    const cyWorld = 0.5 * (minY + maxY);
    const insetScale = clamp(148 / span, 50, 1200);
    const insetCenterX = INSET_BOX.x + INSET_BOX.w / 2;
    const insetCenterY = INSET_BOX.y + 152;

    const toIx = (wx: number) => insetCenterX + (wx - cxWorld) * insetScale;
    const toIy = (wy: number) => insetCenterY - (wy - cyWorld) * insetScale;

    const p1 = { x: toIx(tri.p1.x), y: toIy(tri.p1.y) };
    const q = { x: toIx(tri.q.x), y: toIy(tri.q.y) };
    const p2 = { x: toIx(tri.p2.x), y: toIy(tri.p2.y) };
    const origin = { x: toIx(0), y: toIy(0) };

    const snippetSamples = samplePolarArcCurve(
      preset,
      Math.max(meta.thetaMin, clampedTheta - dTheta * 0.6),
      Math.min(meta.thetaMax, clampedTheta + dTheta * 1.6),
      64,
    );
    const snippetPath = snippetSamples
      .map(
        (pt, idx) =>
          `${idx === 0 ? 'M' : 'L'} ${toIx(pt.x).toFixed(2)} ${toIy(pt.y).toFixed(2)}`,
      )
      .join(' ');

    // Right-angle corner square at Q
    const uRadScreen = {
      x: Math.cos(tri.theta2),
      y: -Math.sin(tri.theta2),
    };
    const uTanScreen = {
      x: Math.sin(tri.theta2),
      y: Math.cos(tri.theta2),
    };
    const sRad = tri.dr >= 0 ? 1 : -1;
    const sqSize = 11;
    const showRightAngle =
      Math.hypot(p1.x - q.x, p1.y - q.y) > 16 &&
      Math.hypot(p2.x - q.x, p2.y - q.y) > 16;

    const sqA = {
      x: q.x + uTanScreen.x * sqSize,
      y: q.y + uTanScreen.y * sqSize,
    };
    const sqB = {
      x: sqA.x + uRadScreen.x * sRad * sqSize,
      y: sqA.y + uRadScreen.y * sRad * sqSize,
    };
    const sqC = {
      x: q.x + uRadScreen.x * sRad * sqSize,
      y: q.y + uRadScreen.y * sRad * sqSize,
    };

    return {
      insetScale,
      p1,
      q,
      p2,
      origin,
      snippetPath,
      showRightAngle,
      rightAnglePath: `M ${sqA.x.toFixed(2)} ${sqA.y.toFixed(2)} L ${sqB.x.toFixed(2)} ${sqB.y.toFixed(2)} L ${sqC.x.toFixed(2)} ${sqC.y.toFixed(2)}`,
    };
  }, [tri, preset, meta.thetaMin, meta.thetaMax, clampedTheta, dTheta]);

  const toSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { sx: 0, sy: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      sx: clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH),
      sy: clamp(((clientY - rect.top) / rect.height) * SVG_HEIGHT, 0, SVG_HEIGHT),
    };
  };

  const updateThetaFromPointer = (sx: number, sy: number) => {
    const localX = sx - MAIN_BOX.x;
    const localY = sy - MAIN_BOX.y;
    const wx = mainTransform.toWorldX(localX);
    const wy = mainTransform.toWorldY(localY);
    if (Math.hypot(wx, wy) < 0.08) return;

    const rawAngle = Math.atan2(wy, wx);
    const nextTheta = unwrapArcThetaNear(
      rawAngle,
      clampedTheta,
      meta.thetaMin,
      maxStartTheta,
    );
    setTheta(nextTheta);
    setActivePromptId('');
  };

  const handlePointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    const { sx, sy } = toSvgCoords(event.clientX, event.clientY);
    if (sx > MAIN_BOX.x + MAIN_BOX.w) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
    updateThetaFromPointer(sx, sy);
  };

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const { sx, sy } = toSvgCoords(event.clientX, event.clientY);
    updateThetaFromPointer(sx, sy);
  };

  const handlePointerUp = () => {
    setDragging(false);
  };

  const selectPreset = (nextId: PolarArcPresetId) => {
    const nextMeta = getPolarArcPreset(nextId);
    setPreset(nextId);
    setTheta(nextMeta.defaultTheta);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setTheta(prompt.theta);
    setDTheta(prompt.dTheta);
    setActivePromptId(prompt.id);
  };

  // Energy split percentages for (r dTheta)^2 vs (dr)^2
  const dsSq = Math.max(1e-12, tri.dsApprox * tri.dsApprox);
  const angularSharePct = (tri.angularLeg * tri.angularLeg * 100) / dsSq;
  const radialSharePct = 100 - angularSharePct;

  const intuitionText = useMemo(() => {
    if (tri.dsApprox < 0.03) {
      return `At θ ≈ ${formatPiVal(clampedTheta)}, r is near 0 and r′ ≈ 0—the curve pinches to a cusp so both r·dθ and dr vanish.`;
    }
    if (Math.abs(tri.dr) < 0.15 * tri.angularLeg) {
      return `Right here dr = ${formatNum(tri.dr, 3)} is tiny compared to r·dθ = ${formatNum(tri.angularLeg, 3)} (${formatNum(angularSharePct, 0)}% angular), so ds ≈ r·dθ.`;
    }
    return `Every tiny step splits into two perpendicular legs: an angular swing r·dθ = ${formatNum(tri.angularLeg, 3)} and a radial stretch dr = ${formatNum(tri.dr, 3)}, forming ds = √((r dθ)² + dr²).`;
  }, [tri, clampedTheta, angularSharePct]);

  const spokeAngles = useMemo(() => {
    const arr: number[] = [];
    for (let k = 0; k < 12; k++) arr.push((k * Math.PI) / 6);
    return arr;
  }, []);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Polar arc length presets">
            {POLAR_ARC_PRESETS.map((item) => (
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
            aria-label="Polar arc length radial and angular decomposition"
          >
            <defs>
              <clipPath id={mainClipId}>
                <rect
                  x={MAIN_BOX.x}
                  y={MAIN_BOX.y}
                  width={MAIN_BOX.w}
                  height={MAIN_BOX.h}
                  rx={8}
                />
              </clipPath>
              <clipPath id={insetClipId}>
                <rect
                  x={INSET_BOX.x}
                  y={INSET_BOX.y + 32}
                  width={INSET_BOX.w}
                  height={INSET_BOX.h - 32}
                  rx={6}
                />
              </clipPath>
            </defs>

            {/* MAIN POLAR PANE */}
            <rect
              x={MAIN_BOX.x}
              y={MAIN_BOX.y}
              width={MAIN_BOX.w}
              height={MAIN_BOX.h}
              rx={8}
              fill="var(--math-canvas-bg)"
              stroke="var(--border-color)"
              strokeWidth={1}
            />

            <g clipPath={`url(#${mainClipId})`}>
              {/* Polar spokes */}
              {spokeAngles.map((ang, i) => {
                const isAxis = i % 3 === 0;
                const len = 6.0;
                return (
                  <line
                    key={`main-spoke-${i}`}
                    x1={ox}
                    y1={oy}
                    x2={toMainX(len * Math.cos(ang))}
                    y2={toMainY(len * Math.sin(ang))}
                    stroke={isAxis ? 'var(--math-axis)' : 'var(--math-grid-major)'}
                    strokeWidth={isAxis ? 1.3 : 0.9}
                    strokeOpacity={isAxis ? 0.75 : 0.65}
                  />
                );
              })}

              {/* Concentric circles */}
              {[1, 2, 3, 4].map((rad) => (
                <circle
                  key={`main-ring-${rad}`}
                  cx={ox}
                  cy={oy}
                  r={rad * mainScale}
                  fill="none"
                  stroke="var(--math-grid-major)"
                  strokeWidth={1}
                />
              ))}

              {/* Full polar curve */}
              <path
                d={curvePath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth={2.7}
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Radial guide rays at theta and theta + dTheta */}
              <line
                x1={ox}
                y1={oy}
                x2={mainP1x}
                y2={mainP1y}
                stroke="var(--math-handle-p)"
                strokeWidth={1.6}
                strokeDasharray="4 4"
              />
              <line
                x1={ox}
                y1={oy}
                x2={mainP2x}
                y2={mainP2y}
                stroke="var(--math-axis-label)"
                strokeWidth={1.3}
                strokeDasharray="4 4"
              />

              {/* Circular arc leg r*dTheta from P1 to Q */}
              {mainArcRadiusPx > 1 && (
                <path
                  d={`M ${mainP1x.toFixed(2)} ${mainP1y.toFixed(2)} A ${mainArcRadiusPx.toFixed(2)} ${mainArcRadiusPx.toFixed(2)} 0 0 0 ${mainQx.toFixed(2)} ${mainQy.toFixed(2)}`}
                  fill="none"
                  stroke="var(--math-area)"
                  strokeWidth={3.4}
                  strokeLinecap="round"
                />
              )}

              {/* Radial leg dr from Q to P2 */}
              <line
                x1={mainQx}
                y1={mainQy}
                x2={mainP2x}
                y2={mainP2y}
                stroke="var(--math-secant)"
                strokeWidth={3.4}
                strokeLinecap="round"
              />

              {/* Hypotenuse ds from P1 to P2 */}
              <line
                x1={mainP1x}
                y1={mainP1y}
                x2={mainP2x}
                y2={mainP2y}
                stroke="var(--math-tangent)"
                strokeWidth={2.6}
                strokeDasharray="5 3"
                strokeLinecap="round"
              />

              {/* Origin pole dot */}
              <circle cx={ox} cy={oy} r={3.5} fill="var(--math-axis)" />

              {/* P1 draggable handle, Q corner, P2 endpoint */}
              <circle cx={mainQx} cy={mainQy} r={4} fill="var(--math-area)" />
              <circle cx={mainP2x} cy={mainP2y} r={5} fill="var(--math-tangent)" />
              <circle
                cx={mainP1x}
                cy={mainP1y}
                r={7.5}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.2}
                style={{ cursor: 'grab' }}
              />
            </g>

            {/* Main pane top-left drag hint pill */}
            <g>
              <rect
                x={24}
                y={24}
                width={254}
                height={28}
                rx={14}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={151}
                y={42}
                textAnchor="middle"
                fontSize="11.5"
                fontFamily="var(--font-mono)"
                fontWeight="600"
                fill="var(--text-primary)"
              >
                {`Drag polar angle: θ = ${formatNum(clampedTheta, 2)} (${formatPiVal(clampedTheta)})`}
              </text>
            </g>

            {/* ZOOMED INSET BOX (Top Right) */}
            <rect
              x={INSET_BOX.x}
              y={INSET_BOX.y}
              width={INSET_BOX.w}
              height={INSET_BOX.h}
              rx={8}
              fill="var(--math-canvas-bg)"
              stroke="var(--border-strong)"
              strokeWidth={1.2}
            />
            <rect
              x={INSET_BOX.x + 1}
              y={INSET_BOX.y + 1}
              width={INSET_BOX.w - 2}
              height={30}
              rx={7}
              fill="var(--bg-subtle)"
            />
            <text
              x={INSET_BOX.x + INSET_BOX.w / 2}
              y={INSET_BOX.y + 20}
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="700"
              fontFamily="var(--font-mono)"
              fill="var(--text-primary)"
            >
              Zoomed Polar Right Triangle
            </text>

            <g clipPath={`url(#${insetClipId})`}>
              {/* Local curve snippet */}
              <path
                d={insetGeometry.snippetPath}
                fill="none"
                stroke="var(--math-curve)"
                strokeOpacity={0.45}
                strokeWidth={2.4}
              />

              {/* Circular arc P1 -> Q in inset */}
              {tri.r1 > 1e-4 ? (
                <path
                  d={`M ${insetGeometry.p1.x.toFixed(2)} ${insetGeometry.p1.y.toFixed(2)} A ${(tri.r1 * insetGeometry.insetScale).toFixed(2)} ${(tri.r1 * insetGeometry.insetScale).toFixed(2)} 0 0 0 ${insetGeometry.q.x.toFixed(2)} ${insetGeometry.q.y.toFixed(2)}`}
                  fill="none"
                  stroke="var(--math-area)"
                  strokeWidth={3.4}
                  strokeLinecap="round"
                />
              ) : (
                <line
                  x1={insetGeometry.p1.x}
                  y1={insetGeometry.p1.y}
                  x2={insetGeometry.q.x}
                  y2={insetGeometry.q.y}
                  stroke="var(--math-area)"
                  strokeWidth={3.4}
                />
              )}

              {/* Radial leg Q -> P2 in inset */}
              <line
                x1={insetGeometry.q.x}
                y1={insetGeometry.q.y}
                x2={insetGeometry.p2.x}
                y2={insetGeometry.p2.y}
                stroke="var(--math-secant)"
                strokeWidth={3.4}
                strokeLinecap="round"
              />

              {/* Right-angle marker at Q */}
              {insetGeometry.showRightAngle && (
                <path
                  d={insetGeometry.rightAnglePath}
                  fill="none"
                  stroke="var(--text-primary)"
                  strokeWidth={1.5}
                />
              )}

              {/* Hypotenuse chord P1 -> P2 */}
              <line
                x1={insetGeometry.p1.x}
                y1={insetGeometry.p1.y}
                x2={insetGeometry.p2.x}
                y2={insetGeometry.p2.y}
                stroke="var(--math-tangent)"
                strokeWidth={2.8}
                strokeDasharray="6 3.5"
              />

              {/* Vertices P1, Q, P2 */}
              <circle cx={insetGeometry.p1.x} cy={insetGeometry.p1.y} r={5} fill="var(--math-handle-p)" />
              <circle cx={insetGeometry.q.x} cy={insetGeometry.q.y} r={4.5} fill="var(--math-area)" />
              <circle cx={insetGeometry.p2.x} cy={insetGeometry.p2.y} r={5} fill="var(--math-tangent)" />

              {/* Leg labels inside inset with backing pills */}
              {(() => {
                const angLen = Math.hypot(
                  insetGeometry.p1.x - insetGeometry.q.x,
                  insetGeometry.p1.y - insetGeometry.q.y,
                );
                if (angLen <= 22) return null;
                const midX = (insetGeometry.p1.x + insetGeometry.q.x) / 2;
                const midY = (insetGeometry.p1.y + insetGeometry.q.y) / 2;
                const outX = midX - insetGeometry.p2.x;
                const outY = midY - insetGeometry.p2.y;
                const outLen = Math.hypot(outX, outY) || 1;
                const lx = clamp(midX + (outX / outLen) * 16, 30, INSET_BOX.w - 30);
                const ly = clamp(midY + (outY / outLen) * 16, 44, INSET_BOX.h - 14);
                return (
                  <g>
                    <rect
                      x={lx - 26}
                      y={ly - 10}
                      width={52}
                      height={20}
                      rx={6}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-area)"
                      strokeWidth={1}
                    />
                    <text
                      x={lx}
                      y={ly + 4}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                      fill="var(--math-area)"
                    >
                      r dθ
                    </text>
                  </g>
                );
              })()}

              {(() => {
                const radLen = Math.hypot(
                  insetGeometry.p2.x - insetGeometry.q.x,
                  insetGeometry.p2.y - insetGeometry.q.y,
                );
                if (radLen <= 22) return null;
                const midX = (insetGeometry.p2.x + insetGeometry.q.x) / 2;
                const midY = (insetGeometry.p2.y + insetGeometry.q.y) / 2;
                const outX = midX - insetGeometry.p1.x;
                const outY = midY - insetGeometry.p1.y;
                const outLen = Math.hypot(outX, outY) || 1;
                const lx = clamp(midX + (outX / outLen) * 16, 22, INSET_BOX.w - 22);
                const ly = clamp(midY + (outY / outLen) * 16, 44, INSET_BOX.h - 14);
                return (
                  <g>
                    <rect
                      x={lx - 18}
                      y={ly - 10}
                      width={36}
                      height={20}
                      rx={6}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-secant)"
                      strokeWidth={1}
                    />
                    <text
                      x={lx}
                      y={ly + 4}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                      fill="var(--math-secant)"
                    >
                      dr
                    </text>
                  </g>
                );
              })()}

              {(() => {
                const hypLen = Math.hypot(
                  insetGeometry.p2.x - insetGeometry.p1.x,
                  insetGeometry.p2.y - insetGeometry.p1.y,
                );
                if (hypLen <= 26) return null;
                const midX = (insetGeometry.p1.x + insetGeometry.p2.x) / 2;
                const midY = (insetGeometry.p1.y + insetGeometry.p2.y) / 2;
                const outX = midX - insetGeometry.q.x;
                const outY = midY - insetGeometry.q.y;
                const outLen = Math.hypot(outX, outY) || 1;
                const lx = clamp(midX + (outX / outLen) * 16, 22, INSET_BOX.w - 22);
                const ly = clamp(midY + (outY / outLen) * 16, 44, INSET_BOX.h - 14);
                return (
                  <g>
                    <rect
                      x={lx - 18}
                      y={ly - 10}
                      width={36}
                      height={20}
                      rx={6}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-tangent)"
                      strokeWidth={1}
                    />
                    <text
                      x={lx}
                      y={ly + 4}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                      fill="var(--math-tangent)"
                    >
                      ds
                    </text>
                  </g>
                );
              })()}
            </g>

            {/* PYTHAGOREAN BREAKDOWN CARD (Bottom Right) */}
            <rect
              x={STATS_BOX.x}
              y={STATS_BOX.y}
              width={STATS_BOX.w}
              height={STATS_BOX.h}
              rx={8}
              fill="var(--math-canvas-bg)"
              stroke="var(--border-strong)"
              strokeWidth={1.2}
            />
            <text
              x={STATS_BOX.x + 16}
              y={STATS_BOX.y + 26}
              fontSize="12"
              fontWeight="700"
              fontFamily="var(--font-mono)"
              fill="var(--text-primary)"
            >
              Orthogonal Step Breakdown
            </text>

            <text
              x={STATS_BOX.x + 16}
              y={STATS_BOX.y + 56}
              fontSize="12"
              fontFamily="var(--font-mono)"
              fontWeight="600"
              fill="var(--math-area)"
            >
              {`Angular (r·dθ): ${formatNum(tri.angularLeg, 4)}`}
            </text>
            <text
              x={STATS_BOX.x + 16}
              y={STATS_BOX.y + 82}
              fontSize="12"
              fontFamily="var(--font-mono)"
              fontWeight="600"
              fill="var(--math-secant)"
            >
              {`Radial (dr):    ${formatNum(tri.dr, 4)}`}
            </text>
            <text
              x={STATS_BOX.x + 16}
              y={STATS_BOX.y + 108}
              fontSize="12"
              fontFamily="var(--font-mono)"
              fontWeight="600"
              fill="var(--math-tangent)"
            >
              {`Hypotenuse ds:  ${formatNum(tri.dsApprox, 4)}`}
            </text>

            {/* Energy bar comparing (r dTheta)^2 vs (dr)^2 */}
            <text
              x={STATS_BOX.x + 16}
              y={STATS_BOX.y + 144}
              fontSize="11"
              fontFamily="var(--font-mono)"
              fill="var(--text-secondary)"
            >
              {`ds² share: ${formatNum(angularSharePct, 0)}% (r·dθ)² + ${formatNum(radialSharePct, 0)}% dr²`}
            </text>
            <rect
              x={STATS_BOX.x + 16}
              y={STATS_BOX.y + 156}
              width={226}
              height={14}
              rx={7}
              fill="var(--bg-subtle)"
              stroke="var(--border-color)"
              strokeWidth={1}
            />
            <rect
              x={STATS_BOX.x + 16}
              y={STATS_BOX.y + 156}
              width={(226 * clamp(angularSharePct, 0, 100)) / 100}
              height={14}
              rx={7}
              fill="var(--math-area)"
            />
            <rect
              x={STATS_BOX.x + 16 + (226 * clamp(angularSharePct, 0, 100)) / 100}
              y={STATS_BOX.y + 156}
              width={(226 * clamp(radialSharePct, 0, 100)) / 100}
              height={14}
              rx={4}
              fill="var(--math-secant)"
            />

            <text
              x={STATS_BOX.x + 16}
              y={STATS_BOX.y + 202}
              fontSize="11.5"
              fontFamily="var(--font-mono)"
              fill="var(--text-primary)"
              fontWeight="600"
            >
              {`Total L = ${formatNum(totalArcLength, 4)}`}
            </text>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={meta.formulaTex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <span>
              Angular <MathTex tex="r\,d\theta" />
            </span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            <span>
              Radial <MathTex tex="dr" />
            </span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            <span>
              Arc step <MathTex tex="ds" />
            </span>
          </span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Angle cursor θ</span>
              <span className="mono-val">
                {formatNum(clampedTheta, 2)} rad ({formatPiVal(clampedTheta)})
              </span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={meta.thetaMin}
              max={Number(maxStartTheta.toFixed(2))}
              step={0.02}
              value={clampedTheta}
              onChange={(e) => {
                setTheta(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Angle step dθ</span>
              <span className="mono-val">dθ = {formatNum(dTheta, 2)} rad</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0.08}
              max={0.55}
              step={0.01}
              value={dTheta}
              onChange={(e) => {
                setDTheta(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Polar Arc Length Decomposition</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Polar Pythagorean law</span>
            <MathTex tex={String.raw`ds = \sqrt{(r\,d\theta)^2 + dr^2}`} />
          </div>
          <div className="readout-row">
            <span>Local step</span>
            <MathTex
              tex={String.raw`\sqrt{(${formatNum(tri.angularLeg, 3)})^2 + (${formatNum(tri.dr, 3)})^2} = ${formatNum(tri.dsApprox, 4)}`}
            />
          </div>
          <div className="readout-row">
            <span>Arc swept to θ</span>
            <MathTex
              tex={String.raw`\int_{${formatPiVal(meta.thetaMin)}}^{${formatNum(clampedTheta, 2)}} \sqrt{r^2 + (r')^2}\,d\theta = ${formatNum(arcUpToTheta, 4)}`}
            />
          </div>
          <div className="readout-row">
            <span>Full curve length</span>
            <MathTex tex={String.raw`L = ${formatNum(totalArcLength, 4)}`} />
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

export default PolarArcLengthViz;
