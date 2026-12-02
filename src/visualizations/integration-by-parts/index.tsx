import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  IBP_PRESETS,
  MIN_T_GAP,
  clampIbpBounds,
  evaluateIbp,
  evaluateUV,
  getIbpPreset,
  projectPointToT,
  samplePhaseCurve,
  type IbpPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

const LEFT_X = 52;
const TOP_Y = 44;
const LEFT_W = 448;
const LEFT_H = 406;

const TRACK_Y = 508;

const RIGHT_X = 524;
const RIGHT_W = 258;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: IbpPresetId;
  a: number;
  b: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'rectangle-split',
    title: '1. Rectangle splits into two complementary tiles',
    description:
      'Drag endpoint (v(b), u(b)) along the curve. The L-shaped difference u(b)v(b) − u(a)v(a) always tiles cleanly into the teal area ∫ u dv below the curve and the amber area ∫ v du left of the curve.',
    preset: 't-exp',
    a: 0.45,
    b: 2.25,
  },
  {
    id: 'ln-geometry',
    title: '2. Integrate ln(t) from geometry alone',
    description:
      'Set u = ln(t) and v = t from a = 1. Because ln(1) = 0, the inner rectangle vanishes! The left-of-curve region has width v = t and height du = dt/t, so its area is simply b − 1, leaving ∫ ln(t) dt = b ln(b) − b + 1.',
    preset: 'ln-t',
    a: 1.0,
    b: 3.4,
  },
  {
    id: 'equal-tiles',
    title: '3. Equalize the two tiles on a symmetric diagonal',
    description:
      'When u(t) = v(t) = t, the curve bisects the outer square along the 45° diagonal. Both complementary regions are congruent triangles, forcing ∫ u dv = ∫ v du = ½(b² − a²).',
    preset: 'diagonal',
    a: 0.0,
    b: 2.4,
  },
];

export function IntegrationByPartsViz() {
  const [preset, setPreset] = useState<IbpPresetId>('t-exp');
  const [a, setA] = useState<number>(0.45);
  const [b, setB] = useState<number>(2.25);
  const [activePromptId, setActivePromptId] = useState<string>('rectangle-split');
  const [dragging, setDragging] = useState<'a' | 'b' | 'ta' | 'tb' | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const meta = getIbpPreset(preset);

  const evalRes = useMemo(() => evaluateIbp(preset, a, b), [preset, a, b]);

  const phaseTransform = useMemo(
    () =>
      createPlotTransform(
        { xMin: 0, xMax: meta.vMax, yMin: 0, yMax: meta.uMax },
        LEFT_W,
        LEFT_H,
      ),
    [meta.vMax, meta.uMax],
  );

  const miniW = RIGHT_W - 24;
  const miniH = 112;
  const miniTransform = useMemo(
    () =>
      createPlotTransform(
        { xMin: meta.tMin, xMax: meta.tMax, yMin: 0, yMax: meta.integrandMax },
        miniW,
        miniH,
      ),
    [meta.tMin, meta.tMax, meta.integrandMax, miniW],
  );

  const fullCurvePts = useMemo(
    () => samplePhaseCurve(preset, meta.tMin, meta.tMax, 140),
    [preset, meta.tMin, meta.tMax],
  );

  const activeCurvePts = useMemo(
    () => samplePhaseCurve(preset, evalRes.a, evalRes.b, 100),
    [preset, evalRes.a, evalRes.b],
  );

  const fullCurvePath = useMemo(
    () =>
      buildPolylinePath(
        fullCurvePts.map((p) => ({ x: p.v, y: p.u })),
        phaseTransform,
      ),
    [fullCurvePts, phaseTransform],
  );

  const activeCurvePath = useMemo(
    () =>
      buildPolylinePath(
        activeCurvePts.map((p) => ({ x: p.v, y: p.u })),
        phaseTransform,
      ),
    [activeCurvePts, phaseTransform],
  );

  // Below-curve polygon: ∫ u dv (horizontal variable is v, height is u)
  const belowCurvePolygon = useMemo(() => {
    const syZero = phaseTransform.toScreenY(0);
    const sxVa = phaseTransform.toScreenX(evalRes.va);
    const sxVb = phaseTransform.toScreenX(evalRes.vb);
    const pts: string[] = [
      `${sxVa.toFixed(2)},${syZero.toFixed(2)}`,
      `${sxVb.toFixed(2)},${syZero.toFixed(2)}`,
    ];
    for (let i = activeCurvePts.length - 1; i >= 0; i -= 1) {
      const p = activeCurvePts[i];
      pts.push(
        `${phaseTransform.toScreenX(p.v).toFixed(2)},${phaseTransform.toScreenY(p.u).toFixed(2)}`,
      );
    }
    return pts.join(' ');
  }, [activeCurvePts, evalRes.va, evalRes.vb, phaseTransform]);

  // Left-of-curve polygon: ∫ v du (vertical variable is u, width is v)
  const leftCurvePolygon = useMemo(() => {
    const sxZero = phaseTransform.toScreenX(0);
    const syUa = phaseTransform.toScreenY(evalRes.ua);
    const syUb = phaseTransform.toScreenY(evalRes.ub);
    const pts: string[] = [`${sxZero.toFixed(2)},${syUa.toFixed(2)}`];
    for (const p of activeCurvePts) {
      pts.push(
        `${phaseTransform.toScreenX(p.v).toFixed(2)},${phaseTransform.toScreenY(p.u).toFixed(2)}`,
      );
    }
    pts.push(`${sxZero.toFixed(2)},${syUb.toFixed(2)}`);
    return pts.join(' ');
  }, [activeCurvePts, evalRes.ua, evalRes.ub, phaseTransform]);

  // Mini plot curves: u(t)*v'(t) and v(t)*u'(t)
  const miniUdvPath = useMemo(
    () =>
      buildPolylinePath(
        fullCurvePts.map((p) => ({ x: p.t, y: p.u * p.dv })),
        miniTransform,
      ),
    [fullCurvePts, miniTransform],
  );

  const miniVduPath = useMemo(
    () =>
      buildPolylinePath(
        fullCurvePts.map((p) => ({ x: p.t, y: p.v * p.du })),
        miniTransform,
      ),
    [fullCurvePts, miniTransform],
  );

  const miniUdvArea = useMemo(() => {
    const sy0 = miniTransform.toScreenY(0);
    const sxA = miniTransform.toScreenX(evalRes.a);
    const sxB = miniTransform.toScreenX(evalRes.b);
    const pts = [`${sxA.toFixed(2)},${sy0.toFixed(2)}`];
    for (const p of activeCurvePts) {
      pts.push(
        `${miniTransform.toScreenX(p.t).toFixed(2)},${miniTransform.toScreenY(p.u * p.dv).toFixed(2)}`,
      );
    }
    pts.push(`${sxB.toFixed(2)},${sy0.toFixed(2)}`);
    return pts.join(' ');
  }, [activeCurvePts, evalRes.a, evalRes.b, miniTransform]);

  const miniVduArea = useMemo(() => {
    const sy0 = miniTransform.toScreenY(0);
    const sxA = miniTransform.toScreenX(evalRes.a);
    const sxB = miniTransform.toScreenX(evalRes.b);
    const pts = [`${sxA.toFixed(2)},${sy0.toFixed(2)}`];
    for (const p of activeCurvePts) {
      pts.push(
        `${miniTransform.toScreenX(p.t).toFixed(2)},${miniTransform.toScreenY(p.v * p.du).toFixed(2)}`,
      );
    }
    pts.push(`${sxB.toFixed(2)},${sy0.toFixed(2)}`);
    return pts.join(' ');
  }, [activeCurvePts, evalRes.a, evalRes.b, miniTransform]);

  const handleSelectPreset = (nextId: IbpPresetId) => {
    const nextMeta = getIbpPreset(nextId);
    setPreset(nextId);
    setA(nextMeta.defaultA);
    setB(nextMeta.defaultB);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    const clamped = clampIbpBounds(prompt.preset, prompt.a, prompt.b);
    setA(clamped.a);
    setB(clamped.b);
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

  const updateFromPhasePointer = (which: 'a' | 'b', clientX: number, clientY: number) => {
    const { sx, sy } = clientToSvg(clientX, clientY);
    const localX = clamp(sx - LEFT_X, 0, LEFT_W);
    const localY = clamp(sy - TOP_Y, 0, LEFT_H);
    const targetV = phaseTransform.toWorldX(localX);
    const targetU = phaseTransform.toWorldY(localY);

    if (which === 'b') {
      const nextT = projectPointToT(preset, targetV, targetU, evalRes.a + MIN_T_GAP, meta.tMax);
      setB(clamp(nextT, evalRes.a + MIN_T_GAP, meta.tMax));
    } else {
      const nextT = projectPointToT(preset, targetV, targetU, meta.tMin, evalRes.b - MIN_T_GAP);
      setA(clamp(nextT, meta.tMin, evalRes.b - MIN_T_GAP));
    }
    setActivePromptId('');
  };

  const updateFromTrackPointer = (which: 'ta' | 'tb', clientX: number) => {
    const { sx } = clientToSvg(clientX, 0);
    const frac = clamp((sx - LEFT_X) / LEFT_W, 0, 1);
    const tVal = meta.tMin + frac * (meta.tMax - meta.tMin);
    if (which === 'tb') {
      setB(clamp(tVal, evalRes.a + MIN_T_GAP, meta.tMax));
    } else {
      setA(clamp(tVal, meta.tMin, evalRes.b - MIN_T_GAP));
    }
    setActivePromptId('');
  };

  const handlePointerDown =
    (which: 'a' | 'b' | 'ta' | 'tb') => (event: React.PointerEvent<SVGGElement>) => {
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(which);
      if (which === 'a' || which === 'b') {
        updateFromPhasePointer(which, event.clientX, event.clientY);
      } else {
        updateFromTrackPointer(which, event.clientX);
      }
    };

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    if (dragging === 'a' || dragging === 'b') {
      updateFromPhasePointer(dragging, event.clientX, event.clientY);
    } else {
      updateFromTrackPointer(dragging, event.clientX);
    }
  };

  const handlePointerUp = () => {
    setDragging(null);
  };

  // Screen coordinates in phase plane
  const sxZero = phaseTransform.toScreenX(0);
  const syZero = phaseTransform.toScreenY(0);
  const sxVa = phaseTransform.toScreenX(evalRes.va);
  const syUa = phaseTransform.toScreenY(evalRes.ua);
  const sxVb = phaseTransform.toScreenX(evalRes.vb);
  const syUb = phaseTransform.toScreenY(evalRes.ub);

  // Label centroids inside each complementary tile
  const midT = 0.5 * (evalRes.a + evalRes.b);
  const midPt = evaluateUV(preset, midT);
  const udvLabelX = 0.5 * (sxVa + sxVb);
  const udvLabelY = 0.5 * (syZero + phaseTransform.toScreenY(midPt.u));
  const vduLabelX = 0.5 * (sxZero + phaseTransform.toScreenX(midPt.v));
  const vduLabelY = 0.5 * (syUa + syUb);

  const showUdvLabel = sxVb - sxVa > 58 && syZero - phaseTransform.toScreenY(midPt.u) > 36;
  const showVduLabel = phaseTransform.toScreenX(midPt.v) - sxZero > 58 && syUa - syUb > 36;

  // Parameter track coordinates
  const tToTrackX = (tVal: number) =>
    LEFT_X + ((tVal - meta.tMin) / (meta.tMax - meta.tMin)) * LEFT_W;
  const trackXa = tToTrackX(evalRes.a);
  const trackXb = tToTrackX(evalRes.b);

  // Proportional bar metrics in top right card
  const barCardY = TOP_Y;
  const barCardH = 204;
  const barBaseY = barCardY + 178;
  const barMaxH = 126;
  const barScale = barMaxH / Math.max(evalRes.outerRect, 0.25);
  const innerH = evalRes.innerRect * barScale;
  const deltaH = evalRes.rectDelta * barScale;
  const udvH = evalRes.intUdv * barScale;
  const vduH = evalRes.intVdu * barScale;
  const totalBarH = innerH + deltaH;

  const activePrompt = DISCOVERY_PROMPTS.find((p) => p.id === activePromptId) ?? null;

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Curve presets">
            {IBP_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`btn btn-sm ${preset === p.id ? 'is-selected' : ''}`}
                onClick={() => handleSelectPreset(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="btn btn-sm"
            onClick={() => handleSelectPreset(preset)}
          >
            Reset [a, b]
          </button>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            role="img"
            aria-label="Integration by parts complementary area tiling diagram"
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            <defs>
              <clipPath id="ibp-phase-clip">
                <rect x={0} y={0} width={LEFT_W} height={LEFT_H} />
              </clipPath>
              <clipPath id="ibp-mini-clip">
                <rect x={0} y={0} width={miniW} height={miniH} />
              </clipPath>
            </defs>

            {/* Top banner */}
            <text
              x={LEFT_X}
              y={26}
              fill="var(--text-primary)"
              fontSize="13"
              fontWeight="700"
              fontFamily="var(--font-sans)"
            >
              Phase Plane (v, u) — Outer Rectangle Split
            </text>
            <text
              x={RIGHT_X}
              y={26}
              fill="var(--text-primary)"
              fontSize="13"
              fontWeight="700"
              fontFamily="var(--font-sans)"
            >
              Area Conservation &amp; t-Integrands
            </text>

            {/* Left Main Phase Plane */}
            <g transform={`translate(${LEFT_X}, ${TOP_Y})`}>
              <rect
                x={0}
                y={0}
                width={LEFT_W}
                height={LEFT_H}
                fill="var(--math-canvas-bg)"
                stroke="var(--border-color)"
                strokeWidth={1}
              />

              <g clipPath="url(#ibp-phase-clip)">
                <PlotGrid transform={phaseTransform} xLabel="v" yLabel="u" />

                {/* Inner rectangle u(a)v(a) */}
                {evalRes.innerRect > 1e-4 && (
                  <rect
                    x={sxZero}
                    y={syUa}
                    width={Math.max(0, sxVa - sxZero)}
                    height={Math.max(0, syZero - syUa)}
                    fill="var(--bg-subtle)"
                    fillOpacity={0.85}
                    stroke="var(--math-axis)"
                    strokeWidth={1.1}
                    strokeDasharray="4 4"
                  />
                )}

                {/* Below-curve area: ∫ u dv */}
                <polygon
                  points={belowCurvePolygon}
                  fill="var(--math-area)"
                  fillOpacity={0.26}
                  stroke="var(--math-area)"
                  strokeWidth={1.2}
                />

                {/* Left-of-curve area: ∫ v du */}
                <polygon
                  points={leftCurvePolygon}
                  fill="var(--math-secant)"
                  fillOpacity={0.25}
                  stroke="var(--math-secant)"
                  strokeWidth={1.2}
                />

                {/* Outer rectangle guide lines */}
                <line
                  x1={sxZero}
                  y1={syUb}
                  x2={sxVb}
                  y2={syUb}
                  stroke="var(--math-axis)"
                  strokeWidth={1.5}
                  strokeDasharray="6 4"
                />
                <line
                  x1={sxVb}
                  y1={syUb}
                  x2={sxVb}
                  y2={syZero}
                  stroke="var(--math-axis)"
                  strokeWidth={1.5}
                  strokeDasharray="6 4"
                />

                {/* Faint full curve + active curve */}
                <path
                  d={fullCurvePath}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth={1.6}
                  strokeOpacity={0.25}
                />
                <path
                  d={activeCurvePath}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth="var(--math-curve-width)"
                  style={{ filter: 'var(--math-glow)' }}
                />

                {/* Inner rectangle label if large enough */}
                {sxVa - sxZero > 68 && syZero - syUa > 36 && (
                  <g transform={`translate(${0.5 * (sxZero + sxVa)}, ${0.5 * (syZero + syUa)})`}>
                    <rect
                      x={-36}
                      y={-12}
                      width={72}
                      height={24}
                      rx={6}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-callout-border)"
                      strokeWidth={1}
                    />
                    <text
                      x={0}
                      y={4}
                      textAnchor="middle"
                      fill="var(--text-secondary)"
                      fontSize="11"
                      fontWeight="600"
                      fontFamily="var(--font-mono)"
                    >
                      {`uv|a=${formatNum(evalRes.innerRect, 2)}`}
                    </text>
                  </g>
                )}

                {/* ∫ u dv tile label */}
                {showUdvLabel && (
                  <g transform={`translate(${udvLabelX}, ${udvLabelY})`}>
                    <rect
                      x={-48}
                      y={-13}
                      width={96}
                      height={26}
                      rx={6}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-area)"
                      strokeWidth={1.2}
                    />
                    <text
                      x={0}
                      y={4}
                      textAnchor="middle"
                      fill="var(--math-area)"
                      fontSize="11.5"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                    >
                      {`∫u dv = ${formatNum(evalRes.intUdv, 2)}`}
                    </text>
                  </g>
                )}

                {/* ∫ v du tile label */}
                {showVduLabel && (
                  <g transform={`translate(${vduLabelX}, ${vduLabelY})`}>
                    <rect
                      x={-48}
                      y={-13}
                      width={96}
                      height={26}
                      rx={6}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-secant)"
                      strokeWidth={1.2}
                    />
                    <text
                      x={0}
                      y={4}
                      textAnchor="middle"
                      fill="var(--math-secant)"
                      fontSize="11.5"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                    >
                      {`∫v du = ${formatNum(evalRes.intVdu, 2)}`}
                    </text>
                  </g>
                )}

                {/* Draggable start point t = a */}
                <g
                  onPointerDown={handlePointerDown('a')}
                  style={{ cursor: dragging === 'a' ? 'grabbing' : 'grab' }}
                >
                  <circle cx={sxVa} cy={syUa} r={18} fill="transparent" />
                  <circle
                    cx={sxVa}
                    cy={syUa}
                    r={6.5}
                    fill="var(--math-handle-q)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2.2}
                  />
                  <g
                    transform={`translate(${clamp(sxVa + 12, 34, LEFT_W - 44)}, ${clamp(
                      syUa + 18,
                      18,
                      LEFT_H - 16,
                    )})`}
                  >
                    <rect
                      x={-28}
                      y={-10}
                      width={56}
                      height={20}
                      rx={5}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-handle-q)"
                      strokeWidth={1}
                    />
                    <text
                      x={0}
                      y={4}
                      textAnchor="middle"
                      fill="var(--text-primary)"
                      fontSize="10.5"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                    >
                      {`a=${formatNum(evalRes.a, 2)}`}
                    </text>
                  </g>
                </g>

                {/* Draggable endpoint t = b */}
                <g
                  onPointerDown={handlePointerDown('b')}
                  style={{ cursor: dragging === 'b' ? 'grabbing' : 'grab' }}
                >
                  <circle cx={sxVb} cy={syUb} r={20} fill="transparent" />
                  <circle
                    cx={sxVb}
                    cy={syUb}
                    r={8}
                    fill="var(--math-handle-p)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2.5}
                  />
                  <g
                    transform={`translate(${clamp(sxVb - 40, 44, LEFT_W - 48)}, ${clamp(
                      syUb - 22,
                      18,
                      LEFT_H - 18,
                    )})`}
                  >
                    <rect
                      x={-34}
                      y={-11}
                      width={68}
                      height={22}
                      rx={6}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-handle-p)"
                      strokeWidth={1.2}
                    />
                    <text
                      x={0}
                      y={4}
                      textAnchor="middle"
                      fill="var(--text-primary)"
                      fontSize="11"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                    >
                      {`b=${formatNum(evalRes.b, 2)}`}
                    </text>
                  </g>
                </g>
              </g>
            </g>

            {/* Right Pane Top: Proportional Area Conservation Card */}
            <g transform={`translate(${RIGHT_X}, ${barCardY})`}>
              <rect
                x={0}
                y={0}
                width={RIGHT_W}
                height={barCardH}
                rx={8}
                fill="var(--bg-subtle)"
                stroke="var(--border-color)"
                strokeWidth={1}
              />
              <text
                x={12}
                y={20}
                fill="var(--text-muted)"
                fontSize="10.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                EXACT RECTANGLE BALANCE
              </text>

              {/* Equality ceiling line */}
              <line
                x1={18}
                y1={barBaseY - totalBarH}
                x2={RIGHT_W - 18}
                y2={barBaseY - totalBarH}
                stroke="var(--math-axis)"
                strokeDasharray="4 3"
                strokeWidth={1}
              />
              <text
                x={RIGHT_W / 2}
                y={barBaseY - totalBarH - 6}
                textAnchor="middle"
                fill="var(--text-primary)"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                {`u(b)v(b) = ${formatNum(evalRes.outerRect, 3)}`}
              </text>

              {/* Left Bar: Outer Rect = Inner + [uv]_a^b */}
              <g transform="translate(38, 0)">
                <rect
                  x={0}
                  y={barBaseY - innerH}
                  width={68}
                  height={Math.max(0, innerH)}
                  fill="var(--bg-surface)"
                  stroke="var(--math-axis)"
                  strokeDasharray="3 2"
                  strokeWidth={1}
                />
                <rect
                  x={0}
                  y={barBaseY - totalBarH}
                  width={68}
                  height={Math.max(0, deltaH)}
                  fill="var(--bg-accent-soft)"
                  stroke="var(--math-curve)"
                  strokeWidth={1.3}
                />
                {deltaH > 18 && (
                  <text
                    x={34}
                    y={barBaseY - innerH - deltaH / 2 + 4}
                    textAnchor="middle"
                    fill="var(--text-primary)"
                    fontSize="10.5"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                  >
                    {formatNum(evalRes.rectDelta, 2)}
                  </text>
                )}
                <text
                  x={34}
                  y={barBaseY + 15}
                  textAnchor="middle"
                  fill="var(--text-secondary)"
                  fontSize="10.5"
                  fontWeight="600"
                  fontFamily="var(--font-mono)"
                >
                  [uv] + uava
                </text>
              </g>

              {/* Equals sign */}
              <text
                x={RIGHT_W / 2}
                y={barBaseY - totalBarH / 2 + 5}
                textAnchor="middle"
                fill="var(--text-primary)"
                fontSize="15"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                =
              </text>

              {/* Right Bar: Inner + ∫ u dv + ∫ v du */}
              <g transform={`translate(${RIGHT_W - 106}, 0)`}>
                <rect
                  x={0}
                  y={barBaseY - innerH}
                  width={68}
                  height={Math.max(0, innerH)}
                  fill="var(--bg-surface)"
                  stroke="var(--math-axis)"
                  strokeDasharray="3 2"
                  strokeWidth={1}
                />
                <rect
                  x={0}
                  y={barBaseY - innerH - udvH}
                  width={68}
                  height={Math.max(0, udvH)}
                  fill="var(--math-area)"
                  fillOpacity={0.35}
                  stroke="var(--math-area)"
                  strokeWidth={1.3}
                />
                <rect
                  x={0}
                  y={barBaseY - innerH - udvH - vduH}
                  width={68}
                  height={Math.max(0, vduH)}
                  fill="var(--math-secant)"
                  fillOpacity={0.35}
                  stroke="var(--math-secant)"
                  strokeWidth={1.3}
                />
                {udvH > 16 && (
                  <text
                    x={34}
                    y={barBaseY - innerH - udvH / 2 + 4}
                    textAnchor="middle"
                    fill="var(--text-primary)"
                    fontSize="10.5"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                  >
                    {formatNum(evalRes.intUdv, 2)}
                  </text>
                )}
                {vduH > 16 && (
                  <text
                    x={34}
                    y={barBaseY - innerH - udvH - vduH / 2 + 4}
                    textAnchor="middle"
                    fill="var(--text-primary)"
                    fontSize="10.5"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                  >
                    {formatNum(evalRes.intVdu, 2)}
                  </text>
                )}
                <text
                  x={34}
                  y={barBaseY + 15}
                  textAnchor="middle"
                  fill="var(--text-secondary)"
                  fontSize="10.5"
                  fontWeight="600"
                  fontFamily="var(--font-mono)"
                >
                  ∫udv + ∫vdu
                </text>
              </g>
            </g>

            {/* Right Pane Bottom: Integrands vs t */}
            <g transform={`translate(${RIGHT_X}, 264)`}>
              <rect
                x={0}
                y={0}
                width={RIGHT_W}
                height={186}
                rx={8}
                fill="var(--bg-subtle)"
                stroke="var(--border-color)"
                strokeWidth={1}
              />
              <text
                x={12}
                y={20}
                fill="var(--text-muted)"
                fontSize="10.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                {`t-DOMAIN: u·v'(t) vs v·u'(t)`}
              </text>

              <g transform="translate(12, 32)">
                <rect
                  x={0}
                  y={0}
                  width={miniW}
                  height={miniH}
                  fill="var(--math-canvas-bg)"
                  stroke="var(--border-color)"
                  strokeWidth={1}
                />
                <g clipPath="url(#ibp-mini-clip)">
                  {/* Clean sparse axes for mini inset (avoids tick crowding near origin) */}
                  <line
                    x1={0}
                    y1={miniTransform.toScreenY(0)}
                    x2={miniW}
                    y2={miniTransform.toScreenY(0)}
                    stroke="var(--math-axis)"
                    strokeWidth={1.1}
                  />
                  <line
                    x1={miniTransform.toScreenX(meta.tMin)}
                    y1={0}
                    x2={miniTransform.toScreenX(meta.tMin)}
                    y2={miniH}
                    stroke="var(--math-axis)"
                    strokeWidth={1.1}
                  />
                  <text
                    x={miniTransform.toScreenX(meta.tMax) - 4}
                    y={miniTransform.toScreenY(0) - 5}
                    textAnchor="end"
                    fill="var(--math-axis-label)"
                    fontSize="10"
                    fontFamily="var(--font-mono)"
                  >
                    t = {formatNum(meta.tMax, 1)}
                  </text>
                  <text
                    x={miniTransform.toScreenX(meta.tMin) + 5}
                    y={13}
                    fill="var(--math-axis-label)"
                    fontSize="10"
                    fontFamily="var(--font-mono)"
                  >
                    {formatNum(miniTransform.bounds.yMax, 1)}
                  </text>
                  <polygon
                    points={miniUdvArea}
                    fill="var(--math-area)"
                    fillOpacity={0.26}
                  />
                  <polygon
                    points={miniVduArea}
                    fill="var(--math-secant)"
                    fillOpacity={0.24}
                  />
                  <path
                    d={miniUdvPath}
                    fill="none"
                    stroke="var(--math-area)"
                    strokeWidth={2.2}
                  />
                  <path
                    d={miniVduPath}
                    fill="none"
                    stroke="var(--math-secant)"
                    strokeWidth={2.2}
                  />
                </g>
                <text
                  x={6}
                  y={miniH + 22}
                  fill="var(--math-area)"
                  fontSize="10.5"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  — u·v&apos;(t)
                </text>
                <text
                  x={miniW - 6}
                  y={miniH + 22}
                  textAnchor="end"
                  fill="var(--math-secant)"
                  fontSize="10.5"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  — v·u&apos;(t)
                </text>
              </g>
            </g>

            {/* Bottom Parameter t Track */}
            <g>
              <text
                x={LEFT_X}
                y={TRACK_Y - 18}
                fill="var(--text-secondary)"
                fontSize="11.5"
                fontWeight="600"
                fontFamily="var(--font-mono)"
              >
                {`Parameter interval t in [${formatNum(evalRes.a, 2)}, ${formatNum(evalRes.b, 2)}]`}
              </text>

              <line
                x1={LEFT_X}
                y1={TRACK_Y}
                x2={LEFT_X + LEFT_W}
                y2={TRACK_Y}
                stroke="var(--math-grid-major)"
                strokeWidth={5}
                strokeLinecap="round"
              />
              <line
                x1={trackXa}
                y1={TRACK_Y}
                x2={trackXb}
                y2={TRACK_Y}
                stroke="var(--math-curve)"
                strokeWidth={5}
                strokeLinecap="round"
              />

              <text
                x={LEFT_X}
                y={TRACK_Y + 24}
                fill="var(--text-muted)"
                fontSize="10.5"
                fontFamily="var(--font-mono)"
              >
                {`t_min=${formatNum(meta.tMin, 1)}`}
              </text>
              <text
                x={LEFT_X + LEFT_W}
                y={TRACK_Y + 24}
                textAnchor="end"
                fill="var(--text-muted)"
                fontSize="10.5"
                fontFamily="var(--font-mono)"
              >
                {`t_max=${formatNum(meta.tMax, 1)}`}
              </text>

              <g
                onPointerDown={handlePointerDown('ta')}
                style={{ cursor: dragging === 'ta' ? 'grabbing' : 'grab' }}
              >
                <circle cx={trackXa} cy={TRACK_Y} r={16} fill="transparent" />
                <circle
                  cx={trackXa}
                  cy={TRACK_Y}
                  r={7}
                  fill="var(--math-handle-q)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2.2}
                />
              </g>

              <g
                onPointerDown={handlePointerDown('tb')}
                style={{ cursor: dragging === 'tb' ? 'grabbing' : 'grab' }}
              >
                <circle cx={trackXb} cy={TRACK_Y} r={16} fill="transparent" />
                <circle
                  cx={trackXb}
                  cy={TRACK_Y}
                  r={7.5}
                  fill="var(--math-handle-p)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2.2}
                />
              </g>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Curve <MathTex tex="(v(t), u(t))" />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            Below curve <MathTex tex="\int_a^b u\,dv" />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            Left of curve <MathTex tex="\int_a^b v\,du" />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-axis)' }} />
            Outer &amp; inner rectangles
          </span>
        </div>

        <div className="viz-controls-row">
          <div className="control-field">
            <div className="control-label-row">
              <span>Lower bound a</span>
              <span className="mono-val">{formatNum(evalRes.a, 2)}</span>
            </div>
            <input
              type="range"
              className="range-slider"
              min={meta.tMin}
              max={evalRes.b - MIN_T_GAP}
              step={0.02}
              value={evalRes.a}
              onChange={(e) => {
                setA(clamp(Number(e.target.value), meta.tMin, evalRes.b - MIN_T_GAP));
                setActivePromptId('');
              }}
            />
          </div>

          <div className="control-field">
            <div className="control-label-row">
              <span>Upper bound b</span>
              <span className="mono-val">{formatNum(evalRes.b, 2)}</span>
            </div>
            <input
              type="range"
              className="range-slider"
              min={evalRes.a + MIN_T_GAP}
              max={meta.tMax}
              step={0.02}
              value={evalRes.b}
              onChange={(e) => {
                setB(clamp(Number(e.target.value), evalRes.a + MIN_T_GAP, meta.tMax));
                setActivePromptId('');
              }}
            />
          </div>

          <div className="control-field">
            <div className="control-label-row">
              <span>Active Substitution</span>
              <span className="mono-val">uv-split</span>
            </div>
            <div className="mono-val" style={{ paddingTop: '0.2rem' }}>
              <MathTex tex={`${meta.uTex},\\; ${meta.vTex}`} />
            </div>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Complementary Rectangle Tiling</h2>

        <div className="math-readout-box">
          <div className="readout-row">
            <MathTex tex={String.raw`\int_a^b u\,dv = \Big[uv\Big]_a^b - \int_a^b v\,du`} />
          </div>
          <div className="readout-row">
            <MathTex tex={String.raw`u(b)v(b) - u(a)v(a)`} />
            <span className="mono-val">
              {formatNum(evalRes.outerRect, 3)} − {formatNum(evalRes.innerRect, 3)} ={' '}
              {formatNum(evalRes.rectDelta, 3)}
            </span>
          </div>
          <div className="readout-row">
            <MathTex tex={String.raw`\int_a^b u\,dv \text{ (teal)}`} />
            <span className="mono-val">{formatNum(evalRes.intUdv, 4)}</span>
          </div>
          <div className="readout-row">
            <MathTex tex={String.raw`\int_a^b v\,du \text{ (amber)}`} />
            <span className="mono-val">{formatNum(evalRes.intVdu, 4)}</span>
          </div>
          <div className="readout-row">
            <MathTex tex={String.raw`\int_a^b u\,dv + \int_a^b v\,du`} />
            <span className="mono-val">{formatNum(evalRes.intUdv + evalRes.intVdu, 4)}</span>
          </div>
        </div>

        <div className="insight-callout">
          {activePrompt ? (
            activePrompt.description
          ) : (
            <>
              Integration by parts is simply the <strong>Product Rule run backwards on area</strong>:
              the outer rectangle minus the inner corner equals the two complementary slices hugging
              the curve <MathTex tex="(v(t), u(t))" />.
            </>
          )}
        </div>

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

export default IntegrationByPartsViz;
