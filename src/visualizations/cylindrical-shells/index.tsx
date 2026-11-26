import { useEffect, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import {
  SHELL_PRESETS,
  computeExactShellVolume,
  evaluateShell,
  evaluateShellHeight,
  getShellPreset,
  sampleUnrollingProfile,
  type ShellPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 530;
const PANE_SPLIT_X = 390;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: ShellPresetId;
  radius: number;
  unroll: number;
  dx: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'unroll-slab',
    title: '1. Unroll a shell to see 2πx · f(x)',
    description:
      'Peel the cylindrical shell from 0% to 100%: a thin cylinder of radius x and height f(x) flattens into a slab of width 2πx and height f(x).',
    preset: 'bump',
    radius: 1.5,
    unroll: 1.0,
    dx: 0.16,
  },
  {
    id: 'tiny-radius',
    title: '2. Tiny radius near x = 0 has tiny circumference',
    description:
      'Slide radius x down to 0.25: even if height f(x) is moderate, the circumference 2πx is narrow, so the unrolled slab contributes very little volume.',
    preset: 'bump',
    radius: 0.25,
    unroll: 0.85,
    dx: 0.16,
  },
  {
    id: 'peak-shell-area',
    title: '3. Peak radius x maximizes shell area',
    description:
      'On f(x) = x(3 − x), height peaks at x = 1.5, yet shell surface area 2πx·f(x) peaks farther out at x = 2.0 because larger radius widens circumference 2πx!',
    preset: 'bump',
    radius: 2.0,
    unroll: 1.0,
    dx: 0.16,
  },
];

function buildHorizontalEllipsePath(
  cx: number,
  cy: number,
  radiusPx: number,
  tiltY: number,
  segments = 48,
): string {
  if (radiusPx <= 0.5) return '';
  const parts: string[] = [];
  for (let i = 0; i <= segments; i += 1) {
    const theta = (i / segments) * Math.PI * 2;
    const sx = cx + radiusPx * Math.cos(theta);
    const sy = cy + radiusPx * tiltY * Math.sin(theta);
    parts.push(`${i === 0 ? 'M' : 'L'} ${sx.toFixed(1)} ${sy.toFixed(1)}`);
  }
  return `${parts.join(' ')} Z`;
}

function buildHorizontalAnnulusPath(
  cx: number,
  cy: number,
  rOuterPx: number,
  rInnerPx: number,
  tiltY: number,
  segments = 48,
): string {
  const outer = buildHorizontalEllipsePath(cx, cy, rOuterPx, tiltY, segments);
  if (rInnerPx <= 0.5) return outer;
  const innerParts: string[] = [];
  for (let i = 0; i <= segments; i += 1) {
    const theta = ((segments - i) / segments) * Math.PI * 2;
    const sx = cx + rInnerPx * Math.cos(theta);
    const sy = cy + rInnerPx * tiltY * Math.sin(theta);
    innerParts.push(`${i === 0 ? 'M' : 'L'} ${sx.toFixed(1)} ${sy.toFixed(1)}`);
  }
  return `${outer} ${innerParts.join(' ')} Z`;
}

function buildCylinderHalfCurtain(
  cx: number,
  yBottom: number,
  yTop: number,
  radiusPx: number,
  tiltY: number,
  frontHalf: boolean,
  steps = 24,
): string {
  const startTheta = frontHalf ? 0 : Math.PI;
  const endTheta = frontHalf ? Math.PI : Math.PI * 2;
  const pts: string[] = [];

  for (let i = 0; i <= steps; i += 1) {
    const theta = startTheta + (i / steps) * (endTheta - startTheta);
    const sx = cx + radiusPx * Math.cos(theta);
    const sy = yBottom + radiusPx * tiltY * Math.sin(theta);
    pts.push(`${i === 0 ? 'M' : 'L'} ${sx.toFixed(1)} ${sy.toFixed(1)}`);
  }
  for (let i = steps; i >= 0; i -= 1) {
    const theta = startTheta + (i / steps) * (endTheta - startTheta);
    const sx = cx + radiusPx * Math.cos(theta);
    const sy = yTop + radiusPx * tiltY * Math.sin(theta);
    pts.push(`L ${sx.toFixed(1)} ${sy.toFixed(1)}`);
  }
  return `${pts.join(' ')} Z`;
}

export function CylindricalShellsViz() {
  const [preset, setPreset] = useState<ShellPresetId>('bump');
  const [radius, setRadius] = useState<number>(1.5);
  const [unroll, setUnroll] = useState<number>(0.65);
  const [dx, setDx] = useState<number>(0.16);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [draggingPane, setDraggingPane] = useState<'left' | 'right' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const presetMeta = getShellPreset(preset);
  const clampedR = clamp(radius, presetMeta.xMin, presetMeta.xMax);
  const shellEval = useMemo(() => evaluateShell(preset, clampedR), [preset, clampedR]);
  const totalVolume = useMemo(() => computeExactShellVolume(preset), [preset]);

  // Animate unrolling 0 -> 100%
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let prev = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      setUnroll((curr) => {
        const next = curr + 0.42 * dt;
        if (next >= 1) {
          setIsPlaying(false);
          return 1;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  const handleTogglePlay = () => {
    setActivePromptId('');
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (unroll >= 0.99) {
      setUnroll(0);
    }
    setIsPlaying(true);
  };

  // Left pane geometry constants
  const leftCx = 196;
  const leftCy = 428;
  const scaleX = 56;
  const scaleY = 112;
  const tiltY = 0.28;

  // Right pane geometry constants
  const rightCardX = 396;
  const rightCardY = 14;
  const rightCardW = 390;
  const rightCardH = 502;
  const rightCx = rightCardX + rightCardW / 2;
  const rightBaseY = 368;
  const slabScaleW = 18.2;
  const slabScaleH = 104;
  const slabDepthY = 0.42;

  const toSvgCoords = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg) return 0;
    const rect = svg.getBoundingClientRect();
    return ((clientX - rect.left) / rect.width) * SVG_WIDTH;
  };

  const handlePointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    const sx = toSvgCoords(event.clientX);
    event.currentTarget.setPointerCapture(event.pointerId);
    setActivePromptId('');

    if (sx <= PANE_SPLIT_X) {
      setDraggingPane('left');
      const nextR = clamp(Math.abs(sx - leftCx) / scaleX, presetMeta.xMin, presetMeta.xMax);
      setRadius(nextR);
    } else {
      setDraggingPane('right');
      setIsPlaying(false);
      const frac = clamp((sx - (rightCardX + 40)) / (rightCardW - 80), 0, 1);
      setUnroll(frac);
    }
  };

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingPane) return;
    const sx = toSvgCoords(event.clientX);
    if (draggingPane === 'left') {
      const nextR = clamp(Math.abs(sx - leftCx) / scaleX, presetMeta.xMin, presetMeta.xMax);
      setRadius(nextR);
    } else {
      const frac = clamp((sx - (rightCardX + 40)) / (rightCardW - 80), 0, 1);
      setUnroll(frac);
    }
  };

  const handlePointerUp = () => {
    setDraggingPane(null);
  };

  const selectPreset = (nextId: ShellPresetId) => {
    const nextMeta = getShellPreset(nextId);
    setPreset(nextId);
    setRadius(nextMeta.defaultRadius);
    setIsPlaying(false);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setRadius(prompt.radius);
    setUnroll(prompt.unroll);
    setDx(prompt.dx);
    setIsPlaying(false);
    setActivePromptId(prompt.id);
  };

  // Solid profile curves for left pane
  const solidWireframe = useMemo(() => {
    const rightProfile: string[] = [];
    const leftProfile: string[] = [];
    const steps = 48;

    for (let i = 0; i <= steps; i += 1) {
      const x = presetMeta.xMin + (i / steps) * (presetMeta.xMax - presetMeta.xMin);
      const y = evaluateShellHeight(preset, x);
      const sxRight = leftCx + x * scaleX;
      const sxLeft = leftCx - x * scaleX;
      const sy = leftCy - y * scaleY;
      rightProfile.push(`${sxRight.toFixed(1)},${sy.toFixed(1)}`);
      leftProfile.push(`${sxLeft.toFixed(1)},${sy.toFixed(1)}`);
    }

    const ringRadii = [0.6, 1.2, 1.8, 2.4, 2.8];
    const rings = ringRadii.map((r) => {
      const h = evaluateShellHeight(preset, r);
      return {
        r,
        topPath: buildHorizontalEllipsePath(leftCx, leftCy - h * scaleY, r * scaleX, tiltY, 44),
        basePath: buildHorizontalEllipsePath(leftCx, leftCy, r * scaleX, tiltY, 44),
      };
    });

    return {
      rightPoly: rightProfile.join(' '),
      leftPoly: leftProfile.join(' '),
      rings,
    };
  }, [preset, presetMeta.xMin, presetMeta.xMax]);

  // Active shell dimensions on left pane
  const rInner = Math.max(0.08, clampedR - dx * 0.5);
  const rOuter = clampedR + dx * 0.5;
  const rOutPx = rOuter * scaleX;
  const rInPx = rInner * scaleX;
  const shellTopY = leftCy - shellEval.height * scaleY;

  // Unrolling 3D slab quads on right pane (sorted back-to-front by z)
  const unrollQuads = useMemo(() => {
    const samples = sampleUnrollingProfile(clampedR, dx, unroll, 42);
    const heightPx = shellEval.height * slabScaleH;

    const toSlabPt = (xW: number, zW: number, yPx: number) => ({
      sx: rightCx + xW * slabScaleW,
      sy: rightBaseY - yPx + zW * slabScaleW * slabDepthY,
    });

    interface QuadItem {
      key: string;
      zOrder: number;
      points: string;
      isOuter: boolean;
    }

    const wallQuads: QuadItem[] = [];
    const topQuads: QuadItem[] = [];

    for (let i = 0; i < samples.length - 1; i += 1) {
      const a = samples[i];
      const b = samples[i + 1];

      // Outer vertical strip
      const ob1 = toSlabPt(a.xOuter, a.zOuter, 0);
      const ob2 = toSlabPt(b.xOuter, b.zOuter, 0);
      const ot2 = toSlabPt(b.xOuter, b.zOuter, heightPx);
      const ot1 = toSlabPt(a.xOuter, a.zOuter, heightPx);
      wallQuads.push({
        key: `ow-${i}`,
        zOrder: 0.5 * (a.zOuter + b.zOuter),
        points: `${ob1.sx.toFixed(1)},${ob1.sy.toFixed(1)} ${ob2.sx.toFixed(1)},${ob2.sy.toFixed(1)} ${ot2.sx.toFixed(1)},${ot2.sy.toFixed(1)} ${ot1.sx.toFixed(1)},${ot1.sy.toFixed(1)}`,
        isOuter: true,
      });

      // Inner vertical strip
      const ib1 = toSlabPt(a.xInner, a.zInner, 0);
      const ib2 = toSlabPt(b.xInner, b.zInner, 0);
      const it2 = toSlabPt(b.xInner, b.zInner, heightPx);
      const it1 = toSlabPt(a.xInner, a.zInner, heightPx);
      wallQuads.push({
        key: `iw-${i}`,
        zOrder: 0.5 * (a.zInner + b.zInner),
        points: `${ib1.sx.toFixed(1)},${ib1.sy.toFixed(1)} ${ib2.sx.toFixed(1)},${ib2.sy.toFixed(1)} ${it2.sx.toFixed(1)},${it2.sy.toFixed(1)} ${it1.sx.toFixed(1)},${it1.sy.toFixed(1)}`,
        isOuter: false,
      });

      // Top rim strip
      topQuads.push({
        key: `top-${i}`,
        zOrder: 0.25 * (a.zOuter + b.zOuter + a.zInner + b.zInner),
        points: `${ot1.sx.toFixed(1)},${ot1.sy.toFixed(1)} ${ot2.sx.toFixed(1)},${ot2.sy.toFixed(1)} ${it2.sx.toFixed(1)},${it2.sy.toFixed(1)} ${it1.sx.toFixed(1)},${it1.sy.toFixed(1)}`,
        isOuter: true,
      });
    }

    wallQuads.sort((q1, q2) => q1.zOrder - q2.zOrder);
    topQuads.sort((q1, q2) => q1.zOrder - q2.zOrder);

    // End caps showing thickness dx when peeled open
    const startSample = samples[0];
    const endSample = samples[samples.length - 1];
    const capLeft = [
      toSlabPt(startSample.xOuter, startSample.zOuter, 0),
      toSlabPt(startSample.xInner, startSample.zInner, 0),
      toSlabPt(startSample.xInner, startSample.zInner, heightPx),
      toSlabPt(startSample.xOuter, startSample.zOuter, heightPx),
    ]
      .map((p) => `${p.sx.toFixed(1)},${p.sy.toFixed(1)}`)
      .join(' ');
    const capRight = [
      toSlabPt(endSample.xOuter, endSample.zOuter, 0),
      toSlabPt(endSample.xInner, endSample.zInner, 0),
      toSlabPt(endSample.xInner, endSample.zInner, heightPx),
      toSlabPt(endSample.xOuter, endSample.zOuter, heightPx),
    ]
      .map((p) => `${p.sx.toFixed(1)},${p.sy.toFixed(1)}`)
      .join(' ');

    const flatHalfPx = 0.5 * shellEval.circumference * slabScaleW;
    return {
      wallQuads,
      topQuads,
      capLeft,
      capRight,
      flatHalfPx,
      heightPx,
    };
  }, [clampedR, dx, unroll, shellEval.height, shellEval.circumference, rightCx]);

  const handleSx = leftCx + clampedR * scaleX;
  const intuitionText = useMemo(() => {
    if (unroll >= 0.9) {
      return `Fully unrolled! The cylinder becomes a rectangular slab of length 2πx = ${formatNum(shellEval.circumference, 2)}, height f(x) = ${formatNum(shellEval.height, 2)}, and thickness dx.`;
    }
    if (clampedR < 0.5) {
      return `Near the y-axis (x = ${formatNum(clampedR, 2)}), circumference 2πx = ${formatNum(shellEval.circumference, 2)} is tiny—so this shell contributes very little volume.`;
    }
    return `Drag radius x on the left or scrub Unroll on the right to see how each ring of thickness dx peels flat into 2πx · f(x) · dx.`;
  }, [unroll, clampedR, shellEval]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose solid profile">
            {SHELL_PRESETS.map((item) => (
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
            onClick={handleTogglePlay}
          >
            {isPlaying ? 'Pause Unroll' : 'Unroll Shell'}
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
            style={{ cursor: draggingPane ? 'grabbing' : 'ew-resize' }}
            aria-label="Interactive cylindrical shell unrolling into a flat rectangular slab"
          >
            {/* Left pane title pill */}
            <rect
              x={14}
              y={14}
              width={204}
              height={28}
              rx={7}
              fill="var(--math-callout-bg)"
              stroke="var(--math-callout-border)"
              strokeWidth={1}
            />
            <text
              x={26}
              y={32}
              fontSize="12"
              fontWeight="700"
              fill="var(--text-primary)"
              fontFamily="var(--font-sans)"
            >
              Solid Around y-Axis
            </text>

            {/* Vertical y-axis of revolution */}
            <line
              x1={leftCx}
              y1={56}
              x2={leftCx}
              y2={468}
              stroke="var(--math-axis)"
              strokeWidth={1.6}
              strokeDasharray="6 4"
            />
            <text
              x={leftCx + 10}
              y={66}
              fontSize="12"
              fontWeight="700"
              fill="var(--math-axis-label)"
              fontFamily="var(--font-mono)"
            >
              y
            </text>
            {/* Subtle rotation arc near top of y-axis */}
            <path
              d={`M ${leftCx - 20} 82 A 20 7 0 1 0 ${leftCx + 18} 80`}
              fill="none"
              stroke="var(--math-secant)"
              strokeWidth={1.6}
            />
            <polygon
              points={`${leftCx + 18},80 ${leftCx + 11},76 ${leftCx + 13},84`}
              fill="var(--math-secant)"
            />

            {/* Horizontal x-axis */}
            <line
              x1={24}
              y1={leftCy}
              x2={372}
              y2={leftCy}
              stroke="var(--math-axis)"
              strokeWidth={1.5}
            />
            <text
              x={376}
              y={leftCy + 4}
              fontSize="12"
              fontWeight="700"
              fill="var(--math-axis-label)"
              fontFamily="var(--font-mono)"
            >
              x
            </text>

            {/* Wireframe horizontal rings */}
            {solidWireframe.rings.map((ring) => (
              <g key={`ring-${ring.r}`}>
                <path
                  d={ring.basePath}
                  fill="none"
                  stroke="var(--math-grid-major)"
                  strokeWidth={1}
                />
                <path
                  d={ring.topPath}
                  fill="none"
                  stroke="var(--math-grid-major)"
                  strokeWidth={1.15}
                />
              </g>
            ))}

            {/* Left & Right silhouette profiles */}
            <polyline
              points={solidWireframe.rightPoly}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth={2.4}
            />
            <polyline
              points={solidWireframe.leftPoly}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth={1.9}
              strokeOpacity={0.6}
            />

            {/* Active Cylindrical Shell on Left Pane */}
            {/* Back outer wall */}
            <path
              d={buildCylinderHalfCurtain(leftCx, leftCy, shellTopY, rOutPx, tiltY, false, 24)}
              fill="var(--math-area)"
              fillOpacity={0.22}
              stroke="var(--math-area)"
              strokeOpacity={0.6}
              strokeWidth={1.2}
            />
            {/* Base annulus */}
            <path
              d={buildHorizontalAnnulusPath(leftCx, leftCy, rOutPx, rInPx, tiltY, 44)}
              fill="var(--math-area)"
              fillOpacity={0.22}
              fillRule="evenodd"
              stroke="var(--math-area)"
              strokeWidth={1.2}
            />
            {/* Front outer wall */}
            <path
              d={buildCylinderHalfCurtain(leftCx, leftCy, shellTopY, rOutPx, tiltY, true, 24)}
              fill="var(--math-area)"
              fillOpacity={0.34}
              stroke="var(--math-curve)"
              strokeWidth={1.6}
            />
            {/* Top annulus rim */}
            <path
              d={buildHorizontalAnnulusPath(leftCx, shellTopY, rOutPx, rInPx, tiltY, 44)}
              fill="var(--math-area)"
              fillOpacity={0.52}
              fillRule="evenodd"
              stroke="var(--math-curve)"
              strokeWidth={2}
            />

            {/* Radius segment from y-axis to shell */}
            <line
              x1={leftCx}
              y1={leftCy}
              x2={handleSx}
              y2={leftCy}
              stroke="var(--math-secant)"
              strokeWidth={2.4}
            />
            <circle cx={leftCx} cy={leftCy} r={3.5} fill="var(--text-primary)" />

            {/* Draggable radius handle x */}
            <g
              role="slider"
              aria-label="Shell radius x"
              aria-valuenow={Number(clampedR.toFixed(2))}
            >
              <circle cx={handleSx} cy={leftCy} r={20} fill="transparent" />
              <circle
                cx={handleSx}
                cy={leftCy}
                r={8}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.4}
              />
              <rect
                x={clamp(handleSx - 40, 20, 300)}
                y={leftCy + 16}
                width={80}
                height={22}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={clamp(handleSx, 60, 340)}
                y={leftCy + 31}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="var(--math-curve)"
                fontFamily="var(--font-mono)"
              >
                x={formatNum(clampedR, 2)}
              </text>
            </g>

            {/* Right Pane: Live Unrolling Slab Card */}
            <rect
              x={rightCardX}
              y={rightCardY}
              width={rightCardW}
              height={rightCardH}
              rx={12}
              fill="var(--math-callout-bg)"
              stroke="var(--math-callout-border)"
              strokeWidth={1.4}
            />
            <text
              x={rightCardX + 18}
              y={rightCardY + 28}
              fontSize="13.5"
              fontWeight="700"
              fill="var(--text-primary)"
              fontFamily="var(--font-sans)"
            >
              Live Unrolling Slab
            </text>
            <rect
              x={rightCardX + rightCardW - 122}
              y={rightCardY + 12}
              width={106}
              height={24}
              rx={6}
              fill="var(--bg-subtle)"
              stroke="var(--math-callout-border)"
              strokeWidth={1}
            />
            <text
              x={rightCardX + rightCardW - 69}
              y={rightCardY + 28}
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              fill="var(--math-curve)"
              fontFamily="var(--font-mono)"
            >
              Unroll: {Math.round(unroll * 100)}%
            </text>

            {/* Unrolling 3D slab vertical walls (depth-sorted back-to-front) */}
            {unrollQuads.wallQuads.map((q) => (
              <polygon
                key={q.key}
                points={q.points}
                fill={q.isOuter ? 'var(--math-area)' : 'var(--math-delta-fill)'}
                fillOpacity={q.isOuter ? 0.34 : 0.72}
                stroke="var(--math-curve)"
                strokeOpacity={q.isOuter ? 0.42 : 0.25}
                strokeWidth={0.75}
              />
            ))}

            {/* Cut end caps when unrolled > 2% */}
            {unroll > 0.02 && (
              <>
                <polygon
                  points={unrollQuads.capLeft}
                  fill="var(--math-secant)"
                  fillOpacity={0.55}
                  stroke="var(--math-secant)"
                  strokeWidth={1.3}
                />
                <polygon
                  points={unrollQuads.capRight}
                  fill="var(--math-secant)"
                  fillOpacity={0.55}
                  stroke="var(--math-secant)"
                  strokeWidth={1.3}
                />
              </>
            )}

            {/* Top rim thickness strip */}
            {unrollQuads.topQuads.map((q) => (
              <polygon
                key={q.key}
                points={q.points}
                fill="var(--math-area)"
                fillOpacity={0.62}
                stroke="var(--math-curve)"
                strokeOpacity={0.55}
                strokeWidth={0.75}
              />
            ))}

            {/* Width = 2πx dimension bracket below slab */}
            <line
              x1={rightCx - unrollQuads.flatHalfPx}
              y1={rightBaseY + 28}
              x2={rightCx + unrollQuads.flatHalfPx}
              y2={rightBaseY + 28}
              stroke="var(--math-secant)"
              strokeWidth={1.8}
              strokeDasharray={unroll < 0.95 ? '4 3' : undefined}
            />
            <line
              x1={rightCx - unrollQuads.flatHalfPx}
              y1={rightBaseY + 22}
              x2={rightCx - unrollQuads.flatHalfPx}
              y2={rightBaseY + 34}
              stroke="var(--math-secant)"
              strokeWidth={1.8}
            />
            <line
              x1={rightCx + unrollQuads.flatHalfPx}
              y1={rightBaseY + 22}
              x2={rightCx + unrollQuads.flatHalfPx}
              y2={rightBaseY + 34}
              stroke="var(--math-secant)"
              strokeWidth={1.8}
            />
            <rect
              x={rightCx - 76}
              y={rightBaseY + 38}
              width={152}
              height={22}
              rx={5}
              fill="var(--bg-surface)"
              stroke="var(--math-callout-border)"
              strokeWidth={1}
            />
            <text
              x={rightCx}
              y={rightBaseY + 53}
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              fill="var(--math-secant)"
              fontFamily="var(--font-mono)"
            >
              2πx = {formatNum(shellEval.circumference, 2)}
            </text>

            {/* Bottom slab volume summary box inside right pane */}
            <rect
              x={rightCardX + 18}
              y={rightCardY + rightCardH - 74}
              width={rightCardW - 36}
              height={58}
              rx={8}
              fill="var(--bg-subtle)"
              stroke="var(--math-callout-border)"
              strokeWidth={1}
            />
            <text
              x={rightCx}
              y={rightCardY + rightCardH - 49}
              textAnchor="middle"
              fontSize="12"
              fontWeight="700"
              fill="var(--math-area)"
              fontFamily="var(--font-mono)"
            >
              Slab Area = 2πx·f(x) = {formatNum(shellEval.shellArea, 3)}
            </text>
            <text
              x={rightCx}
              y={rightCardY + rightCardH - 27}
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="600"
              fill="var(--text-primary)"
              fontFamily="var(--font-mono)"
            >
              Height f(x) = {formatNum(shellEval.height, 2)} · dV ={' '}
              {formatNum(shellEval.shellArea * dx, 3)}
            </text>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Profile <MathTex tex="f(x)" />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{ height: 10, background: 'var(--math-area)', opacity: 0.45 }}
            />
            Shell wall (height <MathTex tex="f(x)" />)
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            Circumference <MathTex tex="2\pi x" /> &amp; thickness <MathTex tex="dx" />
          </span>
          <span className="legend-item" style={{ marginLeft: 'auto', opacity: 0.88 }}>
            <MathTex tex={presetMeta.formulaTex} />
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Shell radius x</span>
              <span className="mono-val">x = {formatNum(clampedR, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={presetMeta.xMin}
              max={presetMeta.xMax}
              step={0.02}
              value={clampedR}
              onChange={(e) => {
                setRadius(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Unroll Shell</span>
              <span className="mono-val">{Math.round(unroll * 100)}%</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={unroll}
              onChange={(e) => {
                setUnroll(Number(e.target.value));
                setIsPlaying(false);
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Thickness dx</span>
              <span className="mono-val">dx = {formatNum(dx, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0.05}
              max={0.3}
              step={0.01}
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
          <h2 className="panel-heading">Cylindrical Shells</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Circumference</span>
            <MathTex
              tex={String.raw`2\pi x = 2\pi(${formatNum(clampedR, 2)}) = ${formatNum(shellEval.circumference, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Shell height</span>
            <MathTex
              tex={String.raw`f(${formatNum(clampedR, 2)}) = ${formatNum(shellEval.height, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Slab volume</span>
            <MathTex
              tex={String.raw`dV = 2\pi x f(x)\,dx = ${formatNum(shellEval.shellArea * dx, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Total volume</span>
            <MathTex
              tex={String.raw`\int_{${presetMeta.xMin}}^{${presetMeta.xMax}} 2\pi x f(x)\,dx = ${formatNum(totalVolume, 3)}`}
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

export default CylindricalShellsViz;
