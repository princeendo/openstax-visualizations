import { useEffect, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import {
  SLICE_PRESETS,
  buildCylinderRimPath,
  buildProjectedAnnulusPath,
  buildProjectedCirclePath,
  computeCumulativeVolume,
  computeExactVolume,
  evaluateSlice,
  getProjectionConfig,
  getSlicePreset,
  project3D,
  type SlicePresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;
const LEFT_PANE_SPLIT_X = 516;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: SlicePresetId;
  xSlice: number;
  dx: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'tapered-disk',
    title: '1. Tapered disk paraboloid',
    description:
      'Rotate y = √(x + 0.2) around the x-axis. Squaring the radius cancels the root, so cross-sectional area A(x) = π(x + 0.2) grows linearly with x.',
    preset: 'disk-paraboloid',
    xSlice: 1.8,
    dx: 0.2,
  },
  {
    id: 'washer-ring',
    title: '2. Hollow washer as r(x) approaches R(x)',
    description:
      'Slide x toward 3 on the washer solid: inner radius r(x) = 0.4x + 0.3 expands toward R = 1.6, squeezing the solid wall R − r thin.',
    preset: 'washer-lens',
    xSlice: 2.6,
    dx: 0.2,
  },
  {
    id: 'square-cross',
    title: '3. Non-circular square cross-sections',
    description:
      'Even with a circular base x² + y² ≤ 4, perpendicular cuts are squares of side s = 2y = 2√(4 − x²), giving area A(x) = 4(4 − x²).',
    preset: 'square-slices',
    xSlice: 0.0,
    dx: 0.22,
  },
];

export function VolumesSlicingDisksViz() {
  const [preset, setPreset] = useState<SlicePresetId>('disk-paraboloid');
  const [xSlice, setXSlice] = useState<number>(1.5);
  const [dx, setDx] = useState<number>(0.2);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [dragging, setDragging] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const sweepDirRef = useRef<1 | -1>(1);
  const presetMeta = getSlicePreset(preset);
  const projCfg = useMemo(() => getProjectionConfig(preset), [preset]);

  const clampedX = clamp(xSlice, presetMeta.xMin, presetMeta.xMax);
  const sliceEval = useMemo(() => evaluateSlice(preset, clampedX), [preset, clampedX]);
  const exactVolume = useMemo(() => computeExactVolume(preset), [preset]);
  const cumulativeVol = useMemo(
    () => computeCumulativeVolume(preset, clampedX),
    [preset, clampedX],
  );

  // Animate slice sweep when playing
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let prevTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - prevTime) / 1000);
      prevTime = now;
      const span = presetMeta.xMax - presetMeta.xMin;
      const speed = span * 0.36;

      setXSlice((prev) => {
        let next = prev + sweepDirRef.current * speed * dt;
        if (next >= presetMeta.xMax) {
          next = presetMeta.xMax;
          sweepDirRef.current = -1;
        } else if (next <= presetMeta.xMin) {
          next = presetMeta.xMin;
          sweepDirRef.current = 1;
        }
        return next;
      });
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, presetMeta.xMin, presetMeta.xMax]);

  const toWorldXFromPointer = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return clampedX;
    const rect = svg.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, LEFT_PANE_SPLIT_X);
    const wx = (sx - projCfg.originX) / projCfg.scale;
    return clamp(wx, presetMeta.xMin, presetMeta.xMax);
  };

  const handlePointerDown = (event: React.PointerEvent<SVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const sx = ((event.clientX - rect.left) / rect.width) * SVG_WIDTH;
    if (sx > LEFT_PANE_SPLIT_X) return;

    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
    setIsPlaying(false);
    setActivePromptId('');
    setXSlice(toWorldXFromPointer(event.clientX));
  };

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    setXSlice(toWorldXFromPointer(event.clientX));
  };

  const handlePointerUp = () => {
    setDragging(false);
  };

  const selectPreset = (nextId: SlicePresetId) => {
    const nextMeta = getSlicePreset(nextId);
    setPreset(nextId);
    setXSlice(nextMeta.defaultSlice);
    setIsPlaying(false);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setXSlice(prompt.xSlice);
    setDx(prompt.dx);
    setIsPlaying(false);
    setActivePromptId(prompt.id);
  };

  // Precompute solid wireframe geometry
  const wireframeData = useMemo(() => {
    const ribCount = 11;
    const ribs: Array<{
      x: number;
      outerPath: string;
      innerPath: string;
      squarePath: string;
    }> = [];

    for (let i = 0; i < ribCount; i += 1) {
      const x = presetMeta.xMin + (i / (ribCount - 1)) * (presetMeta.xMax - presetMeta.xMin);
      const ev = evaluateSlice(preset, x);
      if (ev.shape === 'square') {
        const hb = ev.outerRadius;
        const s = ev.sideLength;
        const p1 = project3D(x, 0, -hb, projCfg);
        const p2 = project3D(x, s, -hb, projCfg);
        const p3 = project3D(x, s, hb, projCfg);
        const p4 = project3D(x, 0, hb, projCfg);
        ribs.push({
          x,
          outerPath: '',
          innerPath: '',
          squarePath: `M ${p1.sx.toFixed(1)} ${p1.sy.toFixed(1)} L ${p2.sx.toFixed(1)} ${p2.sy.toFixed(1)} L ${p3.sx.toFixed(1)} ${p3.sy.toFixed(1)} L ${p4.sx.toFixed(1)} ${p4.sy.toFixed(1)} Z`,
        });
      } else {
        ribs.push({
          x,
          outerPath: buildProjectedCirclePath(x, ev.outerRadius, projCfg, 40),
          innerPath:
            ev.innerRadius > 0
              ? buildProjectedCirclePath(x, ev.innerRadius, projCfg, 36)
              : '',
          squarePath: '',
        });
      }
    }

    const silhouetteSteps = 72;
    const upperPts: string[] = [];
    const lowerPts: string[] = [];
    const innerUpperPts: string[] = [];
    const innerLowerPts: string[] = [];

    for (let i = 0; i <= silhouetteSteps; i += 1) {
      const x =
        presetMeta.xMin + (i / silhouetteSteps) * (presetMeta.xMax - presetMeta.xMin);
      const ev = evaluateSlice(preset, x);
      if (ev.shape === 'square') {
        const hb = ev.outerRadius;
        const s = ev.sideLength;
        const frontRidge = project3D(x, s, -hb, projCfg);
        const backRidge = project3D(x, s, hb, projCfg);
        const frontBase = project3D(x, 0, -hb, projCfg);
        const backBase = project3D(x, 0, hb, projCfg);
        upperPts.push(`${frontRidge.sx.toFixed(1)},${frontRidge.sy.toFixed(1)}`);
        lowerPts.push(`${backRidge.sx.toFixed(1)},${backRidge.sy.toFixed(1)}`);
        innerUpperPts.push(`${frontBase.sx.toFixed(1)},${frontBase.sy.toFixed(1)}`);
        innerLowerPts.push(`${backBase.sx.toFixed(1)},${backBase.sy.toFixed(1)}`);
      } else {
        const pTop = project3D(x, ev.outerRadius, 0, projCfg);
        const pBot = project3D(x, -ev.outerRadius, 0, projCfg);
        upperPts.push(`${pTop.sx.toFixed(1)},${pTop.sy.toFixed(1)}`);
        lowerPts.push(`${pBot.sx.toFixed(1)},${pBot.sy.toFixed(1)}`);
        if (ev.innerRadius > 0) {
          const iTop = project3D(x, ev.innerRadius, 0, projCfg);
          const iBot = project3D(x, -ev.innerRadius, 0, projCfg);
          innerUpperPts.push(`${iTop.sx.toFixed(1)},${iTop.sy.toFixed(1)}`);
          innerLowerPts.push(`${iBot.sx.toFixed(1)},${iBot.sy.toFixed(1)}`);
        }
      }
    }

    return {
      ribs,
      upperPoly: upperPts.join(' '),
      lowerPoly: lowerPts.join(' '),
      innerUpperPoly: innerUpperPts.join(' '),
      innerLowerPoly: innerLowerPts.join(' '),
    };
  }, [preset, presetMeta.xMin, presetMeta.xMax, projCfg]);

  // Active 2.5D slice slab geometry
  const x0 = clamp(clampedX - dx * 0.5, presetMeta.xMin, presetMeta.xMax - 0.02);
  const x1 = clamp(clampedX + dx * 0.5, x0 + 0.02, presetMeta.xMax);

  const axisStart = project3D(presetMeta.xMin - 0.35, 0, 0, projCfg);
  const axisEnd = project3D(presetMeta.xMax + 0.45, 0, 0, projCfg);
  const handlePt = project3D(clampedX, 0, 0, projCfg);

  const xTicks = useMemo(() => {
    const start = Math.ceil(presetMeta.xMin);
    const end = Math.floor(presetMeta.xMax);
    const list: number[] = [];
    for (let t = start; t <= end; t += 1) list.push(t);
    return list;
  }, [presetMeta.xMin, presetMeta.xMax]);

  // Inset card coordinates
  const cardX = 528;
  const cardY = 20;
  const cardW = 256;
  const cardH = 510;
  const faceCx = cardX + cardW / 2;
  const faceCy = 238;
  const faceScale = preset === 'square-slices' ? 38 : 50;

  const intuitionText = useMemo(() => {
    if (preset === 'disk-paraboloid') {
      return `At x = ${formatNum(clampedX, 2)}, the vertical height R(x) = ${formatNum(sliceEval.outerRadius, 2)} spins into a disk of area πR² = ${formatNum(sliceEval.area, 2)}. Thin slab volume ≈ ${formatNum(sliceEval.area * dx, 3)}.`;
    }
    if (preset === 'washer-lens') {
      const gap = sliceEval.outerRadius - sliceEval.innerRadius;
      return `Washer area subtracts the inner hole: π(${formatNum(sliceEval.outerRadius, 2)}² − ${formatNum(sliceEval.innerRadius, 2)}²) = ${formatNum(sliceEval.area, 2)}. Wall thickness R − r = ${formatNum(gap, 2)}.`;
    }
    return `Base half-width y = ${formatNum(sliceEval.outerRadius, 2)} sets the square side s = 2y = ${formatNum(sliceEval.sideLength, 2)}, giving cross-section area s² = ${formatNum(sliceEval.area, 2)}.`;
  }, [preset, clampedX, sliceEval, dx]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose solid preset">
            {SLICE_PRESETS.map((item) => (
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

          <button
            type="button"
            className={`btn btn-sm ${isPlaying ? 'is-selected' : ''}`}
            onClick={() => setIsPlaying((p) => !p)}
          >
            {isPlaying ? 'Pause Sweep' : 'Play Sweep'}
          </button>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ cursor: dragging ? 'grabbing' : 'ew-resize' }}
            aria-label="Interactive 2.5D solid of revolution and cross-section slicer"
          >
            {/* Left pane label */}
            <rect
              x={16}
              y={16}
              width={214}
              height={28}
              rx={7}
              fill="var(--math-callout-bg)"
              stroke="var(--math-callout-border)"
              strokeWidth={1}
            />
            <text
              x={28}
              y={34}
              fontSize="12"
              fontWeight="700"
              fill="var(--text-primary)"
              fontFamily="var(--font-sans)"
            >
              2.5D Solid &amp; Active Slice
            </text>

            {/* X-axis of revolution / base */}
            <line
              x1={axisStart.sx}
              y1={axisStart.sy}
              x2={axisEnd.sx}
              y2={axisEnd.sy}
              stroke="var(--math-axis)"
              strokeWidth={1.6}
              strokeDasharray="6 4"
            />
            <text
              x={axisEnd.sx + 8}
              y={axisEnd.sy + 4}
              fontSize="12"
              fontWeight="700"
              fill="var(--math-axis-label)"
              fontFamily="var(--font-mono)"
            >
              x
            </text>

            {xTicks.map((tx) => {
              const pt = project3D(tx, 0, 0, projCfg);
              return (
                <g key={`xt-${tx}`}>
                  <line
                    x1={pt.sx}
                    y1={pt.sy - 4}
                    x2={pt.sx}
                    y2={pt.sy + 4}
                    stroke="var(--math-axis)"
                    strokeWidth={1.4}
                  />
                  <rect
                    x={pt.sx - 12}
                    y={pt.sy + 8}
                    width={24}
                    height={16}
                    rx={4}
                    fill="var(--math-callout-bg)"
                    fillOpacity={0.85}
                  />
                  <text
                    x={pt.sx}
                    y={pt.sy + 20}
                    textAnchor="middle"
                    fontSize="10.5"
                    fill="var(--math-axis-label)"
                    fontFamily="var(--font-mono)"
                  >
                    {tx}
                  </text>
                </g>
              );
            })}

            {/* Wireframe ribs */}
            {wireframeData.ribs.map((rib, idx) =>
              preset === 'square-slices' ? (
                <path
                  key={`rib-${idx}`}
                  d={rib.squarePath}
                  fill="none"
                  stroke="var(--math-grid-major)"
                  strokeWidth={1.2}
                />
              ) : (
                <g key={`rib-${idx}`}>
                  <path
                    d={rib.outerPath}
                    fill="none"
                    stroke="var(--math-grid-major)"
                    strokeWidth={1.2}
                  />
                  {rib.innerPath && (
                    <path
                      d={rib.innerPath}
                      fill="none"
                      stroke="var(--math-secant)"
                      strokeOpacity={0.45}
                      strokeWidth={1.05}
                      strokeDasharray="3 3"
                    />
                  )}
                </g>
              ),
            )}

            {/* Silhouette profiles */}
            <polyline
              points={wireframeData.upperPoly}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth={2.2}
              strokeOpacity={0.85}
            />
            <polyline
              points={wireframeData.lowerPoly}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth={1.8}
              strokeOpacity={0.55}
            />
            {wireframeData.innerUpperPoly && (
              <>
                <polyline
                  points={wireframeData.innerUpperPoly}
                  fill="none"
                  stroke={preset === 'square-slices' ? 'var(--math-curve)' : 'var(--math-secant)'}
                  strokeWidth={1.8}
                  strokeOpacity={0.75}
                  strokeDasharray={preset === 'square-slices' ? undefined : '5 4'}
                />
                <polyline
                  points={wireframeData.innerLowerPoly}
                  fill="none"
                  stroke={preset === 'square-slices' ? 'var(--math-curve)' : 'var(--math-secant)'}
                  strokeWidth={1.6}
                  strokeOpacity={0.55}
                  strokeDasharray={preset === 'square-slices' ? undefined : '5 4'}
                />
              </>
            )}

            {/* Active 2.5D slice slab */}
            {preset === 'square-slices' ? (
              (() => {
                const hb = sliceEval.outerRadius;
                const s = sliceEval.sideLength;
                const b1 = project3D(x0, 0, -hb, projCfg);
                const b2 = project3D(x0, s, -hb, projCfg);
                const b3 = project3D(x0, s, hb, projCfg);
                const b4 = project3D(x0, 0, hb, projCfg);
                const f1 = project3D(x1, 0, -hb, projCfg);
                const f2 = project3D(x1, s, -hb, projCfg);
                const f3 = project3D(x1, s, hb, projCfg);
                const f4 = project3D(x1, 0, hb, projCfg);
                return (
                  <g>
                    {/* Back square */}
                    <polygon
                      points={`${b1.sx},${b1.sy} ${b2.sx},${b2.sy} ${b3.sx},${b3.sy} ${b4.sx},${b4.sy}`}
                      fill="var(--math-area)"
                      fillOpacity={0.22}
                      stroke="var(--math-area)"
                      strokeWidth={1.4}
                    />
                    {/* Top face */}
                    <polygon
                      points={`${b2.sx},${b2.sy} ${b3.sx},${b3.sy} ${f3.sx},${f3.sy} ${f2.sx},${f2.sy}`}
                      fill="var(--math-area)"
                      fillOpacity={0.38}
                      stroke="var(--math-area)"
                      strokeWidth={1.6}
                    />
                    {/* Near z = -hb face */}
                    <polygon
                      points={`${b1.sx},${b1.sy} ${b2.sx},${b2.sy} ${f2.sx},${f2.sy} ${f1.sx},${f1.sy}`}
                      fill="var(--math-delta-fill)"
                      stroke="var(--math-secant)"
                      strokeWidth={1.5}
                    />
                    {/* Front square */}
                    <polygon
                      points={`${f1.sx},${f1.sy} ${f2.sx},${f2.sy} ${f3.sx},${f3.sy} ${f4.sx},${f4.sy}`}
                      fill="var(--math-area)"
                      fillOpacity={0.44}
                      stroke="var(--math-curve)"
                      strokeWidth={2.2}
                    />
                  </g>
                );
              })()
            ) : (
              <g>
                {/* Back face */}
                <path
                  d={buildProjectedAnnulusPath(
                    x0,
                    sliceEval.outerRadius,
                    sliceEval.innerRadius,
                    projCfg,
                    48,
                  )}
                  fill="var(--math-area)"
                  fillOpacity={0.22}
                  fillRule="evenodd"
                  stroke="var(--math-area)"
                  strokeWidth={1.3}
                />
                {/* Inner bore mantle for washer */}
                {sliceEval.innerRadius > 1e-4 && (
                  <path
                    d={buildCylinderRimPath(x0, x1, sliceEval.innerRadius, projCfg, 20)}
                    fill="var(--math-secant)"
                    fillOpacity={0.24}
                    stroke="var(--math-secant)"
                    strokeWidth={1.2}
                  />
                )}
                {/* Outer mantle */}
                <path
                  d={buildCylinderRimPath(x0, x1, sliceEval.outerRadius, projCfg, 24)}
                  fill="var(--math-area)"
                  fillOpacity={0.34}
                  stroke="var(--math-curve)"
                  strokeWidth={1.4}
                />
                {/* Front face */}
                <path
                  d={buildProjectedAnnulusPath(
                    x1,
                    sliceEval.outerRadius,
                    sliceEval.innerRadius,
                    projCfg,
                    48,
                  )}
                  fill="var(--math-area)"
                  fillOpacity={0.44}
                  fillRule="evenodd"
                  stroke="var(--math-curve)"
                  strokeWidth={2.2}
                />
              </g>
            )}

            {/* Draggable slice handle on x-axis */}
            <g role="slider" aria-label="Slice position x" aria-valuenow={Number(clampedX.toFixed(2))}>
              <circle cx={handlePt.sx} cy={handlePt.sy} r={20} fill="transparent" />
              <circle
                cx={handlePt.sx}
                cy={handlePt.sy}
                r={8}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.4}
              />
              <rect
                x={handlePt.sx - 40}
                y={handlePt.sy + 28}
                width={80}
                height={22}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1.1}
              />
              <text
                x={handlePt.sx}
                y={handlePt.sy + 43}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="var(--math-curve)"
                fontFamily="var(--font-mono)"
              >
                x={formatNum(clampedX, 2)}
              </text>
            </g>

            {/* Right Inset Card: True Face-On Cross-Section */}
            <rect
              x={cardX}
              y={cardY}
              width={cardW}
              height={cardH}
              rx={12}
              fill="var(--math-callout-bg)"
              stroke="var(--math-callout-border)"
              strokeWidth={1.4}
            />
            <text
              x={faceCx}
              y={cardY + 28}
              textAnchor="middle"
              fontSize="13.5"
              fontWeight="700"
              fill="var(--text-primary)"
              fontFamily="var(--font-sans)"
            >
              Face-On Cross-Section
            </text>
            <text
              x={faceCx}
              y={cardY + 48}
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="600"
              fill="var(--text-muted)"
              fontFamily="var(--font-mono)"
            >
              at x = {formatNum(clampedX, 2)}
            </text>

            {/* Subtle crosshairs inside cross-section card */}
            <line
              x1={cardX + 22}
              y1={faceCy}
              x2={cardX + cardW - 22}
              y2={faceCy}
              stroke="var(--math-grid-major)"
              strokeWidth={1}
            />
            <line
              x1={faceCx}
              y1={faceCy - 108}
              x2={faceCx}
              y2={faceCy + 108}
              stroke="var(--math-grid-major)"
              strokeWidth={1}
            />

            {preset === 'square-slices' ? (
              (() => {
                const sidePx = Math.max(2, sliceEval.sideLength * faceScale);
                const left = faceCx - sidePx / 2;
                const top = faceCy - sidePx / 2;
                return (
                  <g>
                    <rect
                      x={left}
                      y={top}
                      width={sidePx}
                      height={sidePx}
                      fill="var(--math-area)"
                      fillOpacity={0.32}
                      stroke="var(--math-curve)"
                      strokeWidth={2.4}
                    />
                    <rect
                      x={faceCx - 56}
                      y={top + sidePx + 10}
                      width={112}
                      height={22}
                      rx={5}
                      fill="var(--bg-surface)"
                      stroke="var(--math-callout-border)"
                      strokeWidth={1}
                    />
                    <text
                      x={faceCx}
                      y={top + sidePx + 25}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fill="var(--math-curve)"
                      fontFamily="var(--font-mono)"
                    >
                      s = {formatNum(sliceEval.sideLength, 2)}
                    </text>
                  </g>
                );
              })()
            ) : (
              (() => {
                const rOuterPx = Math.max(2, sliceEval.outerRadius * faceScale);
                const rInnerPx = Math.max(0, sliceEval.innerRadius * faceScale);
                const outerPath = `M ${faceCx + rOuterPx} ${faceCy} A ${rOuterPx} ${rOuterPx} 0 1 0 ${faceCx - rOuterPx} ${faceCy} A ${rOuterPx} ${rOuterPx} 0 1 0 ${faceCx + rOuterPx} ${faceCy} Z`;
                const innerPath =
                  rInnerPx > 0.5
                    ? `M ${faceCx + rInnerPx} ${faceCy} A ${rInnerPx} ${rInnerPx} 0 1 1 ${faceCx - rInnerPx} ${faceCy} A ${rInnerPx} ${rInnerPx} 0 1 1 ${faceCx + rInnerPx} ${faceCy} Z`
                    : '';

                // R radius points at -35 deg, r points at 145 deg so badges never collide
                const rOuterEndX = faceCx + rOuterPx * Math.cos(-0.6);
                const rOuterEndY = faceCy + rOuterPx * Math.sin(-0.6);
                const rInnerEndX = faceCx + rInnerPx * Math.cos(2.5);
                const rInnerEndY = faceCy + rInnerPx * Math.sin(2.5);

                return (
                  <g>
                    <path
                      d={`${outerPath} ${innerPath}`}
                      fill="var(--math-area)"
                      fillOpacity={0.32}
                      fillRule="evenodd"
                      stroke="var(--math-curve)"
                      strokeWidth={2.4}
                    />
                    {rInnerPx > 0.5 && (
                      <circle
                        cx={faceCx}
                        cy={faceCy}
                        r={rInnerPx}
                        fill="none"
                        stroke="var(--math-secant)"
                        strokeWidth={2}
                        strokeDasharray="4 3"
                      />
                    )}

                    {/* Outer R vector */}
                    <line
                      x1={faceCx}
                      y1={faceCy}
                      x2={rOuterEndX}
                      y2={rOuterEndY}
                      stroke="var(--math-curve)"
                      strokeWidth={2.2}
                    />
                    <rect
                      x={faceCx + 10}
                      y={faceCy - rOuterPx - 26}
                      width={84}
                      height={22}
                      rx={5}
                      fill="var(--bg-surface)"
                      stroke="var(--math-callout-border)"
                      strokeWidth={1}
                    />
                    <text
                      x={faceCx + 52}
                      y={faceCy - rOuterPx - 11}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fill="var(--math-curve)"
                      fontFamily="var(--font-mono)"
                    >
                      R={formatNum(sliceEval.outerRadius, 2)}
                    </text>

                    {/* Inner r vector for washer */}
                    {rInnerPx > 0.5 && (
                      <>
                        <line
                          x1={faceCx}
                          y1={faceCy}
                          x2={rInnerEndX}
                          y2={rInnerEndY}
                          stroke="var(--math-secant)"
                          strokeWidth={2.2}
                        />
                        <rect
                          x={faceCx - 98}
                          y={faceCy + rOuterPx + 8}
                          width={84}
                          height={22}
                          rx={5}
                          fill="var(--bg-surface)"
                          stroke="var(--math-callout-border)"
                          strokeWidth={1}
                        />
                        <text
                          x={faceCx - 56}
                          y={faceCy + rOuterPx + 23}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="700"
                          fill="var(--math-secant)"
                          fontFamily="var(--font-mono)"
                        >
                          r={formatNum(sliceEval.innerRadius, 2)}
                        </text>
                      </>
                    )}
                    <circle cx={faceCx} cy={faceCy} r={3.5} fill="var(--text-primary)" />
                  </g>
                );
              })()
            )}

            {/* Area & slab volume summary box inside card */}
            <rect
              x={cardX + 18}
              y={cardY + cardH - 118}
              width={cardW - 36}
              height={98}
              rx={8}
              fill="var(--bg-subtle)"
              stroke="var(--math-callout-border)"
              strokeWidth={1}
            />
            <text
              x={faceCx}
              y={cardY + cardH - 93}
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="700"
              fill="var(--text-secondary)"
              fontFamily="var(--font-sans)"
            >
              Slice Area &amp; Slab Volume
            </text>
            <text
              x={faceCx}
              y={cardY + cardH - 68}
              textAnchor="middle"
              fontSize="12.5"
              fontWeight="700"
              fill="var(--math-area)"
              fontFamily="var(--font-mono)"
            >
              A(x) = {formatNum(sliceEval.area, 3)}
            </text>
            <text
              x={faceCx}
              y={cardY + cardH - 44}
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="600"
              fill="var(--text-primary)"
              fontFamily="var(--font-mono)"
            >
              dV = A·dx = {formatNum(sliceEval.area * dx, 3)}
            </text>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Outer profile
          </span>
          {preset === 'washer-lens' && (
            <span className="legend-item">
              <span
                className="legend-swatch"
                style={{
                  background: 'transparent',
                  borderTop: '2.5px dashed var(--math-secant)',
                }}
              />
              Inner hole r(x)
            </span>
          )}
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{ height: 10, background: 'var(--math-area)', opacity: 0.45 }}
            />
            Active slice
          </span>
          <span className="legend-item" style={{ marginLeft: 'auto', opacity: 0.88 }}>
            <MathTex tex={presetMeta.formulaTex} />
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Slice position x</span>
              <span className="mono-val">x = {formatNum(clampedX, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={presetMeta.xMin}
              max={presetMeta.xMax}
              step={0.02}
              value={clampedX}
              onChange={(e) => {
                setXSlice(Number(e.target.value));
                setIsPlaying(false);
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Slice thickness dx</span>
              <span className="mono-val">dx = {formatNum(dx, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0.06}
              max={0.4}
              step={0.02}
              value={dx}
              onChange={(e) => {
                setDx(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Volumes by Slicing</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Cross-section</span>
            <MathTex tex={presetMeta.areaTex} />
          </div>
          <div className="readout-row">
            <span>Area at x</span>
            <MathTex
              tex={String.raw`A(${formatNum(clampedX, 2)}) = ${formatNum(sliceEval.area, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Accumulated V</span>
            <MathTex
              tex={String.raw`\int_{${presetMeta.xMin}}^{${formatNum(clampedX, 2)}} A(t)\,dt = ${formatNum(cumulativeVol, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Total solid V</span>
            <MathTex
              tex={String.raw`\int_{${presetMeta.xMin}}^{${presetMeta.xMax}} A(x)\,dx = ${formatNum(exactVolume, 3)}`}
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

export default VolumesSlicingDisksViz;
