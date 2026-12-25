import { useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { ScreenArrow } from '../shared/ScreenArrow';
import {
  CURVATURE_PRESETS,
  evaluateCurvature,
  measureTurn,
  findNearestCurvatureT,
  sampleCurvatureCurve,
  getCurvaturePreset,
} from './math';

const curve = 'var(--math-curve)',
  start = 'var(--math-tangent)',
  finish = 'var(--math-secant)',
  highlight = 'var(--math-parameter)',
  ink = 'var(--math-axis-label)';
const scale = 29;
type Point = { x: number; y: number };
const project = ({ x, y }: Point) => ({ x: 160 + x * scale, y: 125 - y * scale });
const points = (ps: Point[]) =>
  ps
    .map(project)
    .map((p) => p.x + ',' + p.y)
    .join(' ');
const origin = { x: 61, y: 310 };
const tip = (p: Point, a: number, r: number) => ({
  x: p.x + r * Math.cos(a),
  y: p.y - r * Math.sin(a),
});
const fmt = (x: number) =>
  x !== 0 && Math.abs(x) < 0.0005 ? x.toExponential(1) : Number(x.toFixed(3));
const significant = (x: number) =>
  Math.abs(x) < 1e-12 ? '0' : Math.abs(x) < 0.0001 ? x.toExponential(3) : Number(x.toPrecision(4));
export function CurvatureOsculatingViz() {
  const [meta, setMeta] = useState(getCurvaturePreset('ellipse'));
  const [t, setT] = useState(0);
  const [length, setLength] = useState(0.8);
  const [circle, setCircle] = useState(true);
  const { id, tMin, tMax, isClosed } = meta;
  // Reserve room for the longest forward arc on open curves.
  const max = isClosed ? tMax : id === 'sine' ? 3.2 : 2.6;
  const e = evaluateCurvature(id, t);
  const m = measureTurn(id, t, length);
  const p = project(e),
    q = project(m.end);
  const a = Math.atan2(e.dy, e.dx),
    b = a + m.angle;
  const u = tip(origin, a, 30),
    v = tip(origin, b, 30);
  function move(ev: PointerEvent<SVGSVGElement>) {
    const svg = ev.currentTarget;
    const pt = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
    if (ev.type === 'pointerdown') {
      if (pt.y > 250) return;
      svg.setPointerCapture(ev.pointerId);
    }
    if (svg.hasPointerCapture(ev.pointerId))
      setT(Math.min(max, findNearestCurvatureT(id, (pt.x - 160) / scale, (125 - pt.y) / scale, t)));
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {CURVATURE_PRESETS.map((model) => (
            <button
              key={model.id}
              className={'btn btn-sm ' + (model.id === id ? 'is-selected' : '')}
              aria-pressed={model.id === id}
              onClick={() => {
                setMeta(model);
                setT(model.isClosed ? 0 : model.defaultT);
              }}
            >
              {model.label}
            </button>
          ))}
        </div>
        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            viewBox="0 0 320 372"
            style={{
              aspectRatio: '320 / 372',
              maxWidth: 490,
              margin: 'auto',
              touchAction: 'none',
              cursor: 'grab',
            }}
            role="img"
            aria-label="Drag the solid point along the curve. The lower arrows compare the start and end tangents at a common origin."
            onPointerDown={move}
            onPointerMove={move}
          >
            <svg width="320" height="250" overflow="hidden">
              {circle && e.center && (
                <g stroke={ink} strokeDasharray="4 4" fill="none">
                  <circle cx={project(e.center).x} cy={project(e.center).y} r={scale * e.radius} />
                  <line x1={p.x} y1={p.y} x2={project(e.center).x} y2={project(e.center).y} />
                  <circle cx={project(e.center).x} cy={project(e.center).y} r={3} fill={ink} />
                </g>
              )}
              <polyline
                points={points(sampleCurvatureCurve(id, tMin, tMax))}
                fill="none"
                stroke={curve}
                strokeWidth={2.4}
              />
              <polyline
                points={points(sampleCurvatureCurve(id, t, m.endT, 32))}
                fill="none"
                stroke={highlight}
                strokeWidth={7}
              />
              <ScreenArrow from={p} to={tip(p, a, scale)} color={start} />
              <ScreenArrow from={q} to={tip(q, b, scale)} color={finish} dashed />
              <circle cx={p.x} cy={p.y} r={5} fill={start} />
              <circle cx={q.x} cy={q.y} r={4} stroke={finish} strokeWidth={2} fill="none" />
            </svg>
            <g transform="translate(99 230)">
              <rect x="-5" y="-12" width="132" height="24" rx="5" fill="var(--math-canvas-bg)" />
              <line x2={scale * length} stroke={highlight} strokeWidth="6" />
              <path d={`M0 -6v12 M${scale * length} -6v12`} stroke={ink} />
              <text x="38" y="5" fill={ink} fontSize="13">
                Δs = {length}
              </text>
            </g>
            <path d="M5 250H315" stroke={ink} opacity={0.4} />
            <path
              d={
                'M61 310 L' +
                u.x +
                ' ' +
                u.y +
                ' A30 30 0 0 ' +
                (m.angle < 0 ? 1 : 0) +
                ' ' +
                v.x +
                ' ' +
                v.y +
                ' Z'
              }
              fill={highlight}
              fillOpacity={0.3}
              stroke={highlight}
            />
            <ScreenArrow from={origin} to={tip(origin, a, 51)} color={start} />
            <ScreenArrow from={origin} to={tip(origin, b, 51)} color={finish} dashed />
            <g fill={ink} fontSize={13}>
              <text x={126} y={275} fill={start}>
                ● Start
              </text>
              <text x={209} y={275} fill={finish}>
                ○ End
              </text>
              <text x={126} y={302}>
                Δθ ≈ {significant(m.angle)} rad
              </text>
              <text x={126} y={328}>
                |Δθ| / Δs ≈ {significant(m.rate)}
              </text>
              <text x={126} y={354} fontWeight="bold">
                κ at start ≈ {significant(e.kappa)}
              </text>
            </g>
          </svg>
        </div>
        <div className="preset-pills">
          <button className="btn btn-sm" onClick={() => setT(0)}>
            {isClosed ? 'Right end' : id === 'sine' ? 'Inflection' : 'Vertex'}
          </button>
          <button className="btn btn-sm" onClick={() => setT(id === 'parabola' ? 2 : Math.PI / 2)}>
            {isClosed ? 'Top' : id === 'sine' ? 'Peak' : 'Right branch'}
          </button>
        </div>
        <label>
          Start t = {fmt(t)} · Distance from beginning = {fmt(e.arcLength)}
          <input
            type="range"
            className="range-slider"
            min={tMin}
            max={max}
            step="any"
            value={t}
            onChange={(ev) => setT(+ev.target.value)}
          />
        </label>
        <label>
          Arc length Δs = {length}
          <input
            type="range"
            className="range-slider"
            min={0.02}
            max={1}
            step={0.02}
            value={length}
            onChange={(ev) => setLength(+ev.target.value)}
          />
        </label>
        <label>
          <input type="checkbox" checked={circle} onChange={() => setCircle(!circle)} /> Osculating
          circle ·{' '}
          {e.isInflection
            ? 'No finite radius'
            : 'R = ' + fmt(e.radius) + (e.center ? '' : ' (too large to draw)')}
        </label>
      </div>
      <aside className="surface-card viz-guide-panel">
        <h3>Where does the tangent turn faster?</h3>
        <p>
          Drag the solid dot. The ring stays the same distance ahead along the curve. Compare the
          two headings below the curve.
        </p>
        <p>
          {id === 'ellipse'
            ? 'Predict which gives a wider angle for the same walk. Try Right end, then Top.'
            : id === 'circle'
              ? 'Move around the circle. Why does the angle stay fixed even as both arrows rotate?'
              : id === 'sine'
                ? 'Cross an inflection. Opposite turns cancel in the net angle Δθ. Watch the circle switch sides.'
                : 'Compare the vertex with the right branch. Where would a driver need to steer harder?'}
        </p>
        <p>
          Shrink Δs. The magnitude of the net turn Δθ per unit distance approaches the curvature κ
          at the solid dot.
        </p>
        <p>
          The dashed circle matches the bend there. Its radius is 1/κ. At zero curvature the tangent
          line takes its place.
        </p>
        <MathTex tex={meta.formulaTex} />
        <p>
          Distance along the curve accumulates at speed{' '}
          <MathTex tex={String.raw`\|\vec r\,'(t)\|`} />. Here it is {fmt(e.speed)} units per unit
          of t.
        </p>
      </aside>
    </div>
  );
}
export default CurvatureOsculatingViz;
