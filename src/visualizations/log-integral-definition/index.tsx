import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  LOG_A_MAX,
  LOG_A_MIN,
  LOG_B_MAX,
  LOG_B_MIN,
  LOG_VIEWPORT,
  buildUnderCurvePolygon,
  evaluateLogRegions,
  sampleReciprocalCurve,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  a: number;
  b: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'double-a',
    title: '1. Double a: half height, double width, same area',
    description:
      'Set a = 2.0 and b = 1.8: the interval [2.0, 3.6] is 2× as wide as [1, 1.8], while 1/t is 1/2 as tall—so the areas match identically at ln(1.8)!',
    a: 2.0,
    b: 1.8,
  },
  {
    id: 'equal-factors',
    title: '2. Equal factors a = b = 2 gives ln 4 = 2 ln 2',
    description:
      'Both [1, 2] and [2, 4] have area ln 2 ≈ 0.693. Together they fill [1, 4], visually proving ln(4) = 2 ln 2 ≈ 1.386.',
    a: 2.0,
    b: 2.0,
  },
  {
    id: 'shrink-b',
    title: '3. Shrink b → 1 to see area vanish',
    description:
      'Pull b down toward 1.1: both [1, b] and [a, ab] collapse to zero width, so ln b → 0 and ln(a·1) = ln a + 0.',
    a: 2.2,
    b: 1.1,
  },
];

function toPolygonPointsString(
  pts: ReadonlyArray<{ x: number; y: number }>,
  toScreenX: (wx: number) => number,
  toScreenY: (wy: number) => number,
): string {
  return pts
    .map((p) => `${toScreenX(p.x).toFixed(2)},${toScreenY(p.y).toFixed(2)}`)
    .join(' ');
}

export function LogIntegralDefinitionViz() {
  const [a, setA] = useState<number>(2.0);
  const [b, setB] = useState<number>(1.8);
  const [showCompareB, setShowCompareB] = useState<boolean>(true);
  const [showSlices, setShowSlices] = useState<boolean>(true);
  const [dragging, setDragging] = useState<'a' | 'b' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('double-a');

  const svgRef = useRef<SVGSVGElement | null>(null);

  const transform = useMemo(
    () => createPlotTransform(LOG_VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const evalData = useMemo(() => evaluateLogRegions(a, b), [a, b]);

  const curvePath = useMemo(() => {
    const pts = sampleReciprocalCurve(0.4, LOG_VIEWPORT.xMax, 240);
    return buildPolylinePath(pts, transform);
  }, [transform]);

  const poly1APoints = useMemo(
    () =>
      toPolygonPointsString(
        buildUnderCurvePolygon(1, evalData.a, 64),
        transform.toScreenX,
        transform.toScreenY,
      ),
    [evalData.a, transform],
  );

  const polyAABPoints = useMemo(
    () =>
      toPolygonPointsString(
        buildUnderCurvePolygon(evalData.a, evalData.ab, 72),
        transform.toScreenX,
        transform.toScreenY,
      ),
    [evalData.a, evalData.ab, transform],
  );

  const poly1BPoints = useMemo(
    () =>
      toPolygonPointsString(
        buildUnderCurvePolygon(1, evalData.b, 64),
        transform.toScreenX,
        transform.toScreenY,
      ),
    [evalData.b, transform],
  );

  const correspondenceSamples = useMemo(() => {
    const fractions = [0.25, 0.5, 0.75];
    return fractions.map((f) => {
      const t = 1 + f * (evalData.b - 1);
      const at = evalData.a * t;
      return { t, yT: 1 / t, at, yAT: 1 / at };
    });
  }, [evalData.a, evalData.b]);

  const clientToWorldX = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return 1.5;
    const rect = svg.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH);
    return transform.toWorldX(sx);
  };

  const handleHandlePointerDown =
    (which: 'a' | 'b') => (event: React.PointerEvent<SVGGElement>) => {
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(which);
      setActivePromptId('');
    };

  const handleSvgPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    const wx = clientToWorldX(event.clientX);
    const nearest = Math.abs(wx - evalData.a) <= Math.abs(wx - evalData.b) ? 'a' : 'b';
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(nearest);
    setActivePromptId('');
    if (nearest === 'a') {
      setA(clamp(wx, LOG_A_MIN, LOG_A_MAX));
    } else {
      setB(clamp(wx, LOG_B_MIN, LOG_B_MAX));
    }
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const wx = clientToWorldX(event.clientX);
    if (dragging === 'a') {
      const snapped = Math.abs(wx - 2.0) < 0.03 ? 2.0 : wx;
      setA(clamp(snapped, LOG_A_MIN, LOG_A_MAX));
    } else {
      const snapped = Math.abs(wx - 2.0) < 0.03 ? 2.0 : wx;
      setB(clamp(snapped, LOG_B_MIN, LOG_B_MAX));
    }
  };

  const handleSvgPointerUp = () => {
    setDragging(null);
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setA(prompt.a);
    setB(prompt.b);
    setActivePromptId(prompt.id);
  };

  const yZero = transform.toScreenY(0);
  const aSx = transform.toScreenX(evalData.a);
  const bSx = transform.toScreenX(evalData.b);
  const abSx = transform.toScreenX(evalData.ab);

  // Offset b handle vertically if very close to a on the t-axis so both remain independently grabbable
  const handlesClose = Math.abs(aSx - bSx) < 28;
  const bHandleSy = handlesClose ? yZero - 18 : yZero;

  // Position a badge below axis, ab badge to the right below axis, and b badge above axis
  const aBadgeX = clamp(aSx - 44, 8, SVG_WIDTH - 96);
  const aBadgeY = yZero + 15;

  const abMinX = aBadgeX + 96;
  const abBadgeX = clamp(Math.max(abSx - 48, abMinX), 8, SVG_WIDTH - 104);
  const abBadgeY = yZero + 15;

  const bBadgeX = clamp(bSx - 44, 8, SVG_WIDTH - 96);
  const bBadgeY = bHandleSy - 34;

  // Area label callout positions above the regions
  const mid1A = (1 + evalData.a) / 2;
  const midAAB = (evalData.a + evalData.ab) / 2;
  const mid1ASx = transform.toScreenX(mid1A);
  const midAABSx = transform.toScreenX(midAAB);
  const labelClose = Math.abs(midAABSx - mid1ASx) < 118;

  const lnABoxW = 112;
  const lnABoxX = clamp(
    labelClose ? mid1ASx - lnABoxW - 6 : mid1ASx - lnABoxW / 2,
    10,
    SVG_WIDTH - lnABoxW - 10,
  );
  const lnABoxY = clamp(transform.toScreenY(1 / mid1A) - (labelClose ? 54 : 36), 16, yZero - 62);

  const lnBBoxW = 112;
  const lnBBoxX = clamp(
    labelClose ? Math.max(midAABSx - 10, lnABoxX + lnABoxW + 8) : midAABSx - lnBBoxW / 2,
    10,
    SVG_WIDTH - lnBBoxW - 10,
  );
  const lnBBoxY = clamp(transform.toScreenY(1 / midAAB) - 36, 16, yZero - 62);

  const intuitionMessage = useMemo(() => {
    if (evalData.b <= 1.15) {
      return `As b → 1, the width b − 1 = ${formatNum(evalData.width1B, 2)} shrinks toward 0 and [a, ab] collapses—so ln(b) → 0 and ln(ab) approaches ln(a).`;
    }
    if (Math.abs(evalData.a - evalData.b) < 0.05) {
      return `Since a ≈ b ≈ ${formatNum(evalData.a, 2)}, the stretched region [a, a²] has the exact same area as [1, a]. Total area ln(a²) = 2 ln(a) = ${formatNum(evalData.lnAB, 3)}.`;
    }
    return `Stretching [1, ${formatNum(evalData.b, 2)}] horizontally by a = ${formatNum(evalData.a, 2)} widens it to ${formatNum(evalData.widthAAB, 2)} (${formatNum(evalData.a, 2)}× wider), while 1/(at) is 1/${formatNum(evalData.a, 2)} as tall—so area stays exactly ln(${formatNum(evalData.b, 2)}) = ${formatNum(evalData.lnB, 3)}!`;
  }, [evalData]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Visual overlays">
            <button
              type="button"
              className={`btn btn-sm ${showCompareB ? 'is-selected' : ''}`}
              onClick={() => setShowCompareB((v) => !v)}
            >
              Outline [1, b]
            </button>
            <button
              type="button"
              className={`btn btn-sm ${showSlices ? 'is-selected' : ''}`}
              onClick={() => setShowSlices((v) => !v)}
            >
              Stretch Strips
            </button>
          </div>

          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setA(2.0);
              setB(1.8);
              setShowCompareB(true);
              setShowSlices(true);
              setActivePromptId('double-a');
            }}
          >
            Reset
          </button>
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
            role="img"
            aria-label="Area proof of ln(ab) = ln(a) + ln(b) under y = 1/t"
          >
            <PlotGrid transform={transform} xLabel="t" yLabel="y" />

            {/* Region [1, a]: area = ln(a) */}
            <polygon
              points={poly1APoints}
              fill="var(--math-area)"
              fillOpacity={0.26}
              stroke="var(--math-area)"
              strokeWidth={1.6}
            />

            {/* Region [a, ab]: area = ln(b) */}
            <polygon
              points={polyAABPoints}
              fill="var(--math-secant)"
              fillOpacity={0.26}
              stroke="var(--math-secant)"
              strokeWidth={1.6}
            />

            {/* Comparison outline [1, b]: area = ln(b) */}
            {showCompareB && (
              <polygon
                points={poly1BPoints}
                fill="var(--math-tangent)"
                fillOpacity={0.07}
                stroke="var(--math-tangent)"
                strokeWidth={2.3}
                strokeDasharray="7 5"
              />
            )}

            {/* Corresponding stretch/squish strips inside [1, b] and [a, ab] */}
            {showSlices &&
              correspondenceSamples.map((s, idx) => (
                <g key={idx} opacity={0.75}>
                  {showCompareB && (
                    <line
                      x1={transform.toScreenX(s.t)}
                      y1={yZero}
                      x2={transform.toScreenX(s.t)}
                      y2={transform.toScreenY(s.yT)}
                      stroke="var(--math-tangent)"
                      strokeWidth={1.3}
                      strokeDasharray="3 3"
                    />
                  )}
                  <line
                    x1={transform.toScreenX(s.at)}
                    y1={yZero}
                    x2={transform.toScreenX(s.at)}
                    y2={transform.toScreenY(s.yAT)}
                    stroke="var(--math-secant)"
                    strokeWidth={1.4}
                    strokeDasharray="3 3"
                  />
                </g>
              ))}

            {/* Main curve y = 1/t */}
            <path
              d={curvePath}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth="var(--math-curve-width)"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ filter: 'var(--math-glow)' }}
            />

            {/* Region area callout pills */}
            <g>
              <line
                x1={mid1ASx}
                y1={transform.toScreenY(0.45 / mid1A)}
                x2={lnABoxX + lnABoxW / 2}
                y2={lnABoxY + 24}
                stroke="var(--math-area)"
                strokeWidth={1.2}
                strokeDasharray="3 3"
              />
              <rect
                x={lnABoxX}
                y={lnABoxY}
                width={lnABoxW}
                height={24}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-area)"
                strokeWidth={1.2}
              />
              <text
                x={lnABoxX + lnABoxW / 2}
                y={lnABoxY + 16}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-area)"
              >
                ln a = {formatNum(evalData.lnA, 3)}
              </text>
            </g>

            <g>
              <line
                x1={midAABSx}
                y1={transform.toScreenY(0.45 / midAAB)}
                x2={lnBBoxX + lnBBoxW / 2}
                y2={lnBBoxY + 24}
                stroke="var(--math-secant)"
                strokeWidth={1.2}
                strokeDasharray="3 3"
              />
              <rect
                x={lnBBoxX}
                y={lnBBoxY}
                width={lnBBoxW}
                height={24}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-secant)"
                strokeWidth={1.2}
              />
              <text
                x={lnBBoxX + lnBBoxW / 2}
                y={lnBBoxY + 16}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-secant)"
              >
                ln b = {formatNum(evalData.lnB, 3)}
              </text>
            </g>

            {/* Top-right summary pill comparing [1, b] vs [a, ab] */}
            <g transform={`translate(${SVG_WIDTH - 252}, 16)`}>
              <rect
                width={236}
                height={52}
                rx={8}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1.2}
              />
              <text
                x={12}
                y={20}
                fontSize="11.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--text-primary)"
              >
                [a, ab]: {formatNum(evalData.a, 2)}× wide · 1/{formatNum(evalData.a, 2)} tall
              </text>
              <text
                x={12}
                y={39}
                fontSize="11.5"
                fontFamily="var(--font-mono)"
                fill="var(--math-secant)"
              >
                Area[a,ab] = Area[1,b] = {formatNum(evalData.lnB, 3)}
              </text>
            </g>

            {/* Fixed marker at t = ab */}
            <g>
              <circle
                cx={abSx}
                cy={yZero}
                r={5}
                fill="var(--math-secant)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
              />
              {abBadgeX > abSx - 38 && (
                <line
                  x1={abSx}
                  y1={yZero + 4}
                  x2={abBadgeX + 48}
                  y2={abBadgeY}
                  stroke="var(--math-secant)"
                  strokeWidth={1}
                  strokeDasharray="2 2"
                />
              )}
              <rect
                x={abBadgeX}
                y={abBadgeY}
                width={96}
                height={22}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-secant)"
                strokeWidth={1.1}
              />
              <text
                x={abBadgeX + 48}
                y={abBadgeY + 15}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-secant)"
              >
                ab = {formatNum(evalData.ab, 2)}
              </text>
            </g>

            {/* Draggable handle for a on t-axis */}
            <g
              onPointerDown={handleHandlePointerDown('a')}
              style={{ cursor: dragging === 'a' ? 'grabbing' : 'grab' }}
              role="slider"
              aria-label="Drag handle a along the t-axis"
              aria-valuemin={LOG_A_MIN}
              aria-valuemax={LOG_A_MAX}
              aria-valuenow={Number(evalData.a.toFixed(2))}
            >
              <circle cx={aSx} cy={yZero} r={22} fill="transparent" />
              <circle
                cx={aSx}
                cy={yZero}
                r={8.5}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.6}
              />
              <rect
                x={aBadgeX}
                y={aBadgeY}
                width={88}
                height={22}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-handle-p)"
                strokeWidth={1.2}
              />
              <text
                x={aBadgeX + 44}
                y={aBadgeY + 15}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-handle-p)"
              >
                a = {formatNum(evalData.a, 2)}
              </text>
            </g>

            {/* Draggable handle for b on t-axis (slightly raised if overlapping a) */}
            <g
              onPointerDown={handleHandlePointerDown('b')}
              style={{ cursor: dragging === 'b' ? 'grabbing' : 'grab' }}
              role="slider"
              aria-label="Drag handle b along the t-axis"
              aria-valuemin={LOG_B_MIN}
              aria-valuemax={LOG_B_MAX}
              aria-valuenow={Number(evalData.b.toFixed(2))}
            >
              {handlesClose && (
                <line
                  x1={bSx}
                  y1={yZero}
                  x2={bSx}
                  y2={bHandleSy}
                  stroke="var(--math-handle-q)"
                  strokeWidth={2}
                  strokeDasharray="3 2"
                />
              )}
              <circle cx={bSx} cy={bHandleSy} r={22} fill="transparent" />
              <circle
                cx={bSx}
                cy={bHandleSy}
                r={8.5}
                fill="var(--math-handle-q)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.6}
              />
              <rect
                x={bBadgeX}
                y={bBadgeY}
                width={88}
                height={22}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-handle-q)"
                strokeWidth={1.2}
              />
              <text
                x={bBadgeX + 44}
                y={bBadgeY + 15}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-handle-q)"
              >
                b = {formatNum(evalData.b, 2)}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={String.raw`y = \frac{1}{t}`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <span>
              <MathTex tex={String.raw`[1, a]`} /> area <MathTex tex={String.raw`= \ln a`} />
            </span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            <span>
              <MathTex tex={String.raw`[a, ab]`} /> area <MathTex tex={String.raw`= \ln b`} />
            </span>
          </span>
          {showCompareB && (
            <span className="legend-item">
              <span
                className="legend-swatch"
                style={{
                  background:
                    'repeating-linear-gradient(90deg, var(--math-tangent) 0 5px, transparent 5px 8px)',
                }}
              />
              <span>
                Compare <MathTex tex={String.raw`[1, b]`} />
              </span>
            </span>
          )}
        </div>

        <div
          className="viz-controls-row"
          style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}
        >
          <label className="control-field">
            <div className="control-label-row">
              <span>Factor a (stretch &amp; squish)</span>
              <span className="mono-val">a = {formatNum(evalData.a, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={LOG_A_MIN}
              max={LOG_A_MAX}
              step={0.01}
              value={evalData.a}
              onChange={(e) => {
                setA(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Factor b</span>
              <span className="mono-val">b = {formatNum(evalData.b, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={LOG_B_MIN}
              max={LOG_B_MAX}
              step={0.01}
              value={evalData.b}
              onChange={(e) => {
                setB(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Area Proof of ln(ab) = ln a + ln b</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Width of [a, ab]</span>
            <MathTex
              tex={String.raw`a(b-1) = ${formatNum(evalData.a, 2)}(${formatNum(evalData.width1B, 2)}) = ${formatNum(evalData.widthAAB, 2)}`}
            />
          </div>
          <div className="readout-row">
            <span>Height scaling</span>
            <MathTex
              tex={String.raw`\frac{1}{at} = \frac{1}{${formatNum(evalData.a, 2)}} \cdot \frac{1}{t} = ${formatNum(evalData.heightMultiplier, 3)}\,\frac{1}{t}`}
            />
          </div>
          <div className="readout-row">
            <span>Preserved area</span>
            <MathTex
              tex={String.raw`\text{Area}[a,ab] = \text{Area}[1,b] = \ln(${formatNum(evalData.b, 2)}) = ${formatNum(evalData.lnB, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Total area [1, ab]</span>
            <MathTex
              tex={String.raw`\ln(${formatNum(evalData.ab, 2)}) = ${formatNum(evalData.lnA, 3)} + ${formatNum(evalData.lnB, 3)} = ${formatNum(evalData.lnAB, 3)}`}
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

export default LogIntegralDefinitionViz;
