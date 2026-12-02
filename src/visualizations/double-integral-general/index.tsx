import { useId, useMemo, useRef, useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import {
  buildPolylinePath,
  clamp,
  createPlotTransform,
  formatNum,
} from '../shared/plot';
import {
  buildIteratedIntegralTex,
  evaluateInnerStripIntegral,
  exactGeneralIntegral,
  GENERAL_REGIONS,
  getGeneralRegion,
  numericalIteratedIntegral,
  sampleBoundaryCurves,
  sampleRegionPolygon,
  type1BoundsAtX,
  type2BoundsAtY,
  type GeneralIntegrandId,
  type GeneralRegionId,
  type IntegrationOrder,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  region: GeneralRegionId;
  order: IntegrationOrder;
  integrand: GeneralIntegrandId;
  stripCoord: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'entry-exit-flip',
    title: '1. Vertical entry/exit becomes horizontal left/right',
    description:
      'On Quarter Disk in Type I (dy dx), a vertical ray enters at y = 0 and exits at y = √(4 − x²). Switch to Type II (dx dy) to watch the ray sweep left-to-right from x = 0 to x = √(4 − y²).',
    region: 'quarter-disk',
    order: 'type-1',
    integrand: 'one',
    stripCoord: 1.0,
  },
  {
    id: 'lens-symmetry',
    title: '2. Parabolic lens symmetry under x ↔ y',
    description:
      'Because y = x² and y = √x are inverse curves, flipping dy dx ↔ dx dy mirrors the inner limits from [x², √x] to [y², √y] while keeping area 1/3 exact.',
    region: 'parabolic-lens',
    order: 'type-1',
    integrand: 'one',
    stripCoord: 0.45,
  },
  {
    id: 'reverse-order-rescue',
    title: '3. Reversing order rescues hard inner integrals',
    description:
      'On Triangle 0 ≤ y ≤ x ≤ 2, swapping dy dx to dx dy turns 0 ≤ y ≤ x into y ≤ x ≤ 2. That exact bound-flip unlocks inner integrals like ∫ sin(y²) dy or ∫ (x + y) dx!',
    region: 'triangle',
    order: 'type-2',
    integrand: 'x-plus-y',
    stripCoord: 1.1,
  },
];

export function DoubleIntegralGeneralViz() {
  const [region, setRegion] = useState<GeneralRegionId>('parabolic-lens');
  const [order, setOrder] = useState<IntegrationOrder>('type-1');
  const [integrand, setIntegrand] = useState<GeneralIntegrandId>('one');
  const [stripCoord, setStripCoord] = useState<number>(0.45);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const regionClipId = useId();
  const meta = getGeneralRegion(region);

  const transform = useMemo(
    () => createPlotTransform(meta.viewport, SVG_WIDTH, SVG_HEIGHT),
    [meta.viewport],
  );

  const [outerMin, outerMax] = order === 'type-1' ? meta.xOuter : meta.yOuter;
  const safeStrip = clamp(stripCoord, outerMin + 0.04, outerMax - 0.04);

  const regionPolyPoints = useMemo(() => {
    const pts = sampleRegionPolygon(region, 96);
    return pts
      .map(
        (pt) =>
          `${transform.toScreenX(pt.x).toFixed(2)},${transform.toScreenY(pt.y).toFixed(2)}`,
      )
      .join(' ');
  }, [region, transform]);

  const { primaryCurve, secondaryCurve, primaryLabel, secondaryLabel } =
    useMemo(() => sampleBoundaryCurves(region, order, 96), [region, order]);

  const primaryPath = useMemo(
    () => buildPolylinePath(primaryCurve, transform),
    [primaryCurve, transform],
  );
  const secondaryPath = useMemo(
    () => buildPolylinePath(secondaryCurve, transform),
    [secondaryCurve, transform],
  );

  // Subtle diagonal density contours when integrand is f(x,y) = x + y
  const densityContours = useMemo(() => {
    if (integrand !== 'x-plus-y') return [];
    const lines: string[] = [];
    const maxSum = outerMax * 2;
    const step = maxSum / 8;
    for (let c = step; c < maxSum; c += step) {
      const p1 = { x: -0.2, y: c + 0.2 };
      const p2 = { x: c + 0.2, y: -0.2 };
      lines.push(
        `M ${transform.toScreenX(p1.x).toFixed(1)} ${transform.toScreenY(p1.y).toFixed(1)} L ${transform.toScreenX(p2.x).toFixed(1)} ${transform.toScreenY(p2.y).toFixed(1)}`,
      );
    }
    return lines;
  }, [integrand, outerMax, transform]);

  const type1Val = useMemo(
    () => numericalIteratedIntegral(region, 'type-1', integrand, 400),
    [region, integrand],
  );
  const type2Val = useMemo(
    () => numericalIteratedIntegral(region, 'type-2', integrand, 400),
    [region, integrand],
  );
  const exactVal = exactGeneralIntegral(region, integrand);
  const sliceVal = evaluateInnerStripIntegral(region, order, integrand, safeStrip);
  const integralTex = buildIteratedIntegralTex(region, order, integrand);

  const updateStripFromPointer = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH);
    const sy = clamp(((clientY - rect.top) / rect.height) * SVG_HEIGHT, 0, SVG_HEIGHT);
    const raw =
      order === 'type-1' ? transform.toWorldX(sx) : transform.toWorldY(sy);
    const next = clamp(raw, outerMin + 0.04, outerMax - 0.04);
    setStripCoord(Math.round(next * 50) / 50);
    setActivePromptId('');
  };

  const handlePointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    updateStripFromPointer(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!isDragging) return;
    updateStripFromPointer(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: PointerEvent<SVGSVGElement>) => {
    if (!isDragging) return;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const selectRegion = (nextId: GeneralRegionId) => {
    const nextMeta = getGeneralRegion(nextId);
    setRegion(nextId);
    setStripCoord(nextMeta.defaultStrip);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setRegion(prompt.region);
    setOrder(prompt.order);
    setIntegrand(prompt.integrand);
    setStripCoord(prompt.stripCoord);
    setActivePromptId(prompt.id);
  };

  // Strip screen geometry
  const stripGeometry = useMemo(() => {
    if (order === 'type-1') {
      const { yBot, yTop } = type1BoundsAtX(region, safeStrip);
      const sx = transform.toScreenX(safeStrip);
      const syTop = transform.toScreenY(yTop);
      const syBot = transform.toScreenY(yBot);
      const syMid = 0.5 * (syTop + syBot);
      const placeLeft = sx > SVG_WIDTH - 240;
      const calloutX = placeLeft ? sx - 196 : Math.max(sx + 18, transform.toScreenX(0) + 26);
      const calloutY = clamp(syMid - 30, 18, SVG_HEIGHT - 80);

      return {
        mode: 'type-1' as const,
        coord: safeStrip,
        lowVal: yBot,
        highVal: yTop,
        pLow: { x: sx, y: syBot },
        pHigh: { x: sx, y: syTop },
        handlePt: { x: sx, y: syMid },
        rect: {
          x: sx - 8,
          y: Math.min(syTop, syBot),
          w: 16,
          h: Math.max(2, Math.abs(syBot - syTop)),
        },
        calloutX: clamp(calloutX, 16, SVG_WIDTH - 200),
        calloutY,
      };
    }

    const { xLeft, xRight } = type2BoundsAtY(region, safeStrip);
    const sy = transform.toScreenY(safeStrip);
    const sxLeft = transform.toScreenX(xLeft);
    const sxRight = transform.toScreenX(xRight);
    const sxMid = 0.5 * (sxLeft + sxRight);
    const placeBelow = sy < 110;
    const calloutX = clamp(sxMid - 96, transform.toScreenX(0) + 18, SVG_WIDTH - 210);
    const calloutY = placeBelow ? sy + 20 : sy - 74;

    return {
      mode: 'type-2' as const,
      coord: safeStrip,
      lowVal: xLeft,
      highVal: xRight,
      pLow: { x: sxLeft, y: sy },
      pHigh: { x: sxRight, y: sy },
      handlePt: { x: sxMid, y: sy },
      rect: {
        x: Math.min(sxLeft, sxRight),
        y: sy - 8,
        w: Math.max(2, Math.abs(sxRight - sxLeft)),
        h: 16,
      },
      calloutX,
      calloutY: clamp(calloutY, 16, SVG_HEIGHT - 74),
    };
  }, [order, region, safeStrip, transform]);

  const intuitionText = useMemo(() => {
    if (order === 'type-1') {
      return `Vertical strip at x = ${formatNum(safeStrip, 2)}: shoot a ray upward in y. It enters D at ${secondaryLabel} (${formatNum(stripGeometry.lowVal, 2)}) and exits at ${primaryLabel} (${formatNum(stripGeometry.highVal, 2)}).`;
    }
    return `Horizontal strip at y = ${formatNum(safeStrip, 2)}: shoot a ray rightward in x. It enters D at ${secondaryLabel} (${formatNum(stripGeometry.lowVal, 2)}) and exits at ${primaryLabel} (${formatNum(stripGeometry.highVal, 2)}).`;
  }, [order, safeStrip, secondaryLabel, primaryLabel, stripGeometry]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Region D presets">
            {GENERAL_REGIONS.map((item) => {
              const active = region === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`btn btn-sm preset-chip ${active ? 'is-selected is-active' : ''}`}
                  onClick={() => selectRegion(item.id)}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="preset-pills" role="group" aria-label="Integration order">
            <button
              type="button"
              className={`btn btn-sm preset-chip ${order === 'type-1' ? 'is-selected is-active' : ''}`}
              onClick={() => {
                setOrder('type-1');
                setActivePromptId('');
              }}
            >
              Type I (dy dx vertical)
            </button>
            <button
              type="button"
              className={`btn btn-sm preset-chip ${order === 'type-2' ? 'is-selected is-active' : ''}`}
              onClick={() => {
                setOrder('type-2');
                setActivePromptId('');
              }}
            >
              Type II (dx dy horizontal)
            </button>
          </div>
        </div>

        <div className="viz-toolbar" style={{ marginTop: '-0.25rem' }}>
          <div className="preset-pills" role="group" aria-label="Integrand choice">
            <button
              type="button"
              className={`btn btn-sm preset-chip ${integrand === 'one' ? 'is-selected is-active' : ''}`}
              onClick={() => {
                setIntegrand('one');
                setActivePromptId('');
              }}
            >
              f(x,y) = 1 (Area)
            </button>
            <button
              type="button"
              className={`btn btn-sm preset-chip ${integrand === 'x-plus-y' ? 'is-selected is-active' : ''}`}
              onClick={() => {
                setIntegrand('x-plus-y');
                setActivePromptId('');
              }}
            >
              f(x,y) = x + y
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            role="img"
            aria-label="General region D with interactive Type I vertical or Type II horizontal scan strip"
            style={{ cursor: isDragging ? 'grabbing' : 'ew-resize' }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            <defs>
              <clipPath id={regionClipId}>
                <polygon points={regionPolyPoints} />
              </clipPath>
            </defs>

            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {/* Shaded general region D */}
            <polygon
              points={regionPolyPoints}
              fill="var(--math-area)"
              fillOpacity={integrand === 'one' ? 0.2 : 0.16}
              stroke="none"
            />

            {/* Optional f(x, y) = x + y density lines clipped to D */}
            {densityContours.length > 0 && (
              <g clipPath={`url(#${regionClipId})`} pointerEvents="none">
                {densityContours.map((d, idx) => (
                  <path
                    key={`iso-${idx}`}
                    d={d}
                    fill="none"
                    stroke="var(--math-area)"
                    strokeWidth={1.3}
                    strokeDasharray="4 4"
                    strokeOpacity={0.55}
                  />
                ))}
              </g>
            )}

            {/* Boundary curves */}
            <path
              d={secondaryPath}
              fill="none"
              stroke="var(--math-secant)"
              strokeWidth={2.8}
              strokeLinecap="round"
            />
            <path
              d={primaryPath}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth={2.8}
              strokeLinecap="round"
            />

            {/* Right-edge or bottom-edge closure line for Triangle / Quarter Disk */}
            {region === 'triangle' && (
              <line
                x1={transform.toScreenX(2)}
                y1={transform.toScreenY(0)}
                x2={transform.toScreenX(2)}
                y2={transform.toScreenY(2)}
                stroke={order === 'type-2' ? 'var(--math-curve)' : 'var(--math-axis)'}
                strokeWidth={order === 'type-2' ? 2.8 : 1.6}
              />
            )}
            {region === 'quarter-disk' && (
              <line
                x1={transform.toScreenX(0)}
                y1={transform.toScreenY(0)}
                x2={transform.toScreenX(0)}
                y2={transform.toScreenY(2)}
                stroke={order === 'type-2' ? 'var(--math-secant)' : 'var(--math-axis)'}
                strokeWidth={order === 'type-2' ? 2.8 : 1.6}
              />
            )}

            {/* Draggable scan strip */}
            <g>
              <rect
                x={stripGeometry.rect.x}
                y={stripGeometry.rect.y}
                width={stripGeometry.rect.w}
                height={stripGeometry.rect.h}
                rx={3}
                fill="var(--math-tangent)"
                fillOpacity={0.28}
                stroke="var(--math-tangent)"
                strokeWidth={1.8}
              />

              {/* Scan ray line + arrowhead */}
              <line
                x1={stripGeometry.pLow.x}
                y1={stripGeometry.pLow.y}
                x2={stripGeometry.pHigh.x}
                y2={stripGeometry.pHigh.y}
                stroke="var(--math-tangent)"
                strokeWidth={2}
                strokeDasharray="4 3"
              />

              {/* Entry (low) and Exit (high) dots */}
              <circle
                cx={stripGeometry.pLow.x}
                cy={stripGeometry.pLow.y}
                r={5.5}
                fill="var(--math-secant)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
              />
              <circle
                cx={stripGeometry.pHigh.x}
                cy={stripGeometry.pHigh.y}
                r={5.5}
                fill="var(--math-curve)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
              />

              {/* Center grab handle */}
              <circle
                cx={stripGeometry.handlePt.x}
                cy={stripGeometry.handlePt.y}
                r={8}
                fill="var(--math-tangent)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.2}
              />
              <circle
                cx={stripGeometry.handlePt.x}
                cy={stripGeometry.handlePt.y}
                r={2.5}
                fill="var(--math-handle-ring)"
              />
            </g>

            {/* Strip entry/exit boundary callout pill */}
            <g pointerEvents="none">
              <rect
                x={stripGeometry.calloutX}
                y={stripGeometry.calloutY}
                width={194}
                height={56}
                rx={9}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1.2}
              />
              <text
                x={stripGeometry.calloutX + 12}
                y={stripGeometry.calloutY + 20}
                fontSize="11.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-curve)"
              >
                {order === 'type-1' ? 'Exit y_top' : 'Exit x_right'} ={' '}
                {formatNum(stripGeometry.highVal, 2)}
              </text>
              <text
                x={stripGeometry.calloutX + 12}
                y={stripGeometry.calloutY + 40}
                fontSize="11.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-secant)"
              >
                {order === 'type-1' ? 'Entry y_bot' : 'Entry x_left'} ={' '}
                {formatNum(stripGeometry.lowVal, 2)}
              </text>
            </g>

            {/* Top-right info card clear of region D */}
            <g pointerEvents="none">
              <rect
                x={566}
                y={16}
                width={218}
                height={62}
                rx={10}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1.1}
              />
              <text
                x={675}
                y={36}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--text-primary)"
              >
                {order === 'type-1' ? 'Type I: Scan Vertical (dy dx)' : 'Type II: Scan Horiz. (dx dy)'}
              </text>
              <text
                x={675}
                y={56}
                textAnchor="middle"
                fontSize="11"
                fontFamily="var(--font-mono)"
                fill="var(--math-tangent)"
              >
                Drag strip · {order === 'type-1' ? `x = ${formatNum(safeStrip, 2)}` : `y = ${formatNum(safeStrip, 2)}`}
              </text>
              <text
                x={675}
                y={71}
                textAnchor="middle"
                fontSize="10.5"
                fontFamily="var(--font-mono)"
                fill="var(--text-secondary)"
              >
                Inner slice ≈ {formatNum(sliceVal, 3)}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{ background: 'var(--math-area)', height: 10 }}
            />
            <span>Region D ({meta.regionDesc})</span>
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{ background: 'var(--math-secant)' }}
            />
            <span>Entry: {secondaryLabel}</span>
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{ background: 'var(--math-curve)' }}
            />
            <span>Exit: {primaryLabel}</span>
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{ background: 'var(--math-tangent)', height: 10 }}
            />
            <span>Scan Strip</span>
          </span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>
                {order === 'type-1'
                  ? 'Vertical Strip Position (x)'
                  : 'Horizontal Strip Position (y)'}
              </span>
              <span className="mono-val">
                {order === 'type-1' ? 'x' : 'y'} = {formatNum(safeStrip, 2)}
              </span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={outerMin + 0.04}
              max={outerMax - 0.04}
              step={0.02}
              value={safeStrip}
              onChange={(e) => {
                setStripCoord(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <div className="control-field">
            <div className="control-label-row">
              <span>Active Inner Integral</span>
              <span className="mono-val">{formatNum(sliceVal, 4)}</span>
            </div>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              {order === 'type-1'
                ? `Integrating dy from ${formatNum(stripGeometry.lowVal, 2)} to ${formatNum(stripGeometry.highVal, 2)}`
                : `Integrating dx from ${formatNum(stripGeometry.lowVal, 2)} to ${formatNum(stripGeometry.highVal, 2)}`}
            </div>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore -&gt; Notice -&gt; Connect</span>
          <h2 className="panel-heading">Reversing Order on Region D</h2>
        </div>

        <div className="math-readout-box">
          <div style={{ overflowX: 'auto' }}>
            <MathTex display tex={integralTex} />
          </div>
          <div className="readout-row">
            <span>
              Type I (<MathTex tex="dy\,dx" />)
            </span>
            <span className="mono-val">{formatNum(type1Val, 4)}</span>
          </div>
          <div className="readout-row">
            <span>
              Type II (<MathTex tex="dx\,dy" />)
            </span>
            <span className="mono-val">{formatNum(type2Val, 4)}</span>
          </div>
          <div className="readout-row">
            <span>Exact Value</span>
            <span className="mono-val">{formatNum(exactVal, 4)}</span>
          </div>
        </div>

        <div className="insight-callout">{intuitionText}</div>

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
      </aside>
    </div>
  );
}

export default DoubleIntegralGeneralViz;
