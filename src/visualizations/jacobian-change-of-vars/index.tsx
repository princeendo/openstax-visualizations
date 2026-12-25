import { useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import {
  LinkedPlot,
  Picker,
  Slider,
  active,
  curve,
  ink,
  first,
  second,
  tangent,
  num,
  paper,
} from '../shared/LinkedPlot';
import { evaluateProbeCell, getDomainConfig, sampleMappedGridLines, type Vec2 } from './math';
const models = [
  { id: 'linear', label: 'Linear' },
  { id: 'polar', label: 'Polar' },
  { id: 'parabolic', label: 'Parabolic' },
] as const;
const fmt = (x: number) => (Math.abs(x) < 1e-12 ? 0 : Number(x.toPrecision(4)));
function frame(points: Vec2[], cx: number, cy: number, width: number) {
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y);
  const l = Math.min(...xs),
    r = Math.max(...xs),
    b = Math.min(...ys),
    t = Math.max(...ys);
  const scale = width / Math.max(r - l, t - b, 1e-9);
  return { scale, x: (l + r) / 2, y: (b + t) / 2, cx, cy };
}
function trace(points: Vec2[], f: ReturnType<typeof frame>) {
  return points
    .map((p) => [f.cx + (p.x - f.x) * f.scale, f.cy - (p.y - f.y) * f.scale].join(','))
    .join(' ');
}
export function JacobianChangeOfVarsViz() {
  const [m, M] = useState<(typeof models)[number]>(models[0]),
    [a, A] = useState(0.2),
    [b, B] = useState(0.2),
    [size, S] = useState(0.56);
  const [pos, P] = useState({ x: 0.35, y: 0.35 });
  const offset = useRef({ x: 0, y: 0 });
  const preset = m.id,
    params = { preset, a, b };
  const cfg = getDomainConfig(preset),
    [l, r] = cfg.uRange,
    [bottom, top] = cfg.vRange;
  const e = evaluateProbeCell(pos.x, pos.y, size, size, params);
  const j = e.jacobian,
    det = fmt(j.det);
  const g = sampleMappedGridLines(params);
  const image = [...g.uConstCurves, ...g.vConstCurves];
  const source = [
    ...cfg.uLines.map((x) => [
      { x, y: bottom },
      { x, y: top },
    ]),
    ...cfg.vLines.map((y) => [
      { x: l, y },
      { x: r, y },
    ]),
  ];
  const left = frame(source.flat(), 80, 95, 130),
    right = frame(image.flat(), 240, 95, 130);
  const views = [
    frame(e.sourceCorners, 80, 265, 94),
    frame([...e.warpedBoundary, ...e.parallelogramCorners], 240, 265, 94),
  ];
  const common = Math.min(...views.map((f) => f.scale));
  const linear = preset === 'linear';
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <Picker
          models={models}
          current={m}
          choose={(p) => {
            M(p);
            P({ x: p.id === 'polar' ? 1 : 0.35, y: 0.35 });
          }}
        />
        <p>
          {linear
            ? 'Follow 1 → 2 → 3. Can the turn reverse without changing area?'
            : 'Drag the source square. Where does its image stretch most?'}
        </p>
        <LinkedPlot
          height={412}
          label="Drag the upper left square. Enlarged cells below share one scale and matching corner numbers."
          drag={(x, y, sx, sy, down) => {
            if (sx > 160 || sy > 177) return;
            const u = left.x + (x - left.cx) / left.scale,
              v = left.y - (y - left.cy) / left.scale;
            if (down)
              offset.current =
                u >= e.u0 && u <= e.u0 + size && v >= e.v0 && v <= e.v0 + size
                  ? { x: u - e.u0, y: v - e.v0 }
                  : { x: size / 2, y: size / 2 };
            P({
              x: Math.max(l, Math.min(r - size, u - offset.current.x)),
              y: Math.max(bottom, Math.min(top - size, v - offset.current.y)),
            });
          }}
        >
          <path d="M160 6V335 M6 171H314" stroke={ink} opacity=".35" />
          {[left, right].map((f, i) => (
            <g key={i}>
              <text x={f.cx} y={18} textAnchor="middle">
                {i ? 'Image (x, y)' : 'Source (u, v)'}
              </text>
              {(i ? image : source).map((line, k) => (
                <polyline
                  key={k}
                  points={trace(line, f)}
                  fill="none"
                  stroke={curve}
                  opacity=".65"
                />
              ))}
              <polygon
                points={trace(i ? e.warpedBoundary : e.sourceCorners, f)}
                fill={active}
                fillOpacity=".4"
                stroke={active}
                strokeWidth={2}
              />
            </g>
          ))}
          {views.map((v, i) => {
            const f = { ...v, scale: common };
            const vertices = i ? e.imageCorners : e.sourceCorners;
            const pts = vertices.map((p) => ({
              x: f.cx + (p.x - f.x) * common,
              y: f.cy - (p.y - f.y) * common,
            }));
            const dx = pts[2].x - pts[0].x,
              dy = pts[2].y - pts[0].y,
              length = Math.hypot(dx, dy);
            const sign = i && det < 0 ? -1 : 1;
            const shifts = [
              [-dx, -dy],
              [-dy * sign, dx * sign],
              [dx, dy],
            ];
            return (
              <g key={i}>
                <text x={v.cx} y={190} textAnchor="middle">
                  {!i || det > 0
                    ? 'Counterclockwise'
                    : det < 0
                      ? 'Clockwise'
                      : linear
                        ? 'Collinear'
                        : 'Flat derivative'}
                </text>
                <polygon
                  points={trace(i ? e.warpedBoundary : e.sourceCorners, f)}
                  fill={second}
                  fillOpacity=".26"
                  stroke={curve}
                  strokeWidth={2}
                />
                {i === 1 && !linear && (
                  <polygon
                    points={trace(e.parallelogramCorners, f)}
                    stroke={ink}
                    strokeDasharray="4 3"
                    fill="none"
                  />
                )}
                {pts.slice(0, 3).map((p, k) => {
                  const color = [first, tangent, active][k];
                  const x = p.x + (shifts[k][0] * 16) / length,
                    y = p.y + (shifts[k][1] * 16) / length;
                  return (
                    <g key={k}>
                      <line x1={p.x} y1={p.y} x2={x} y2={y} stroke={color} />
                      <circle cx={p.x} cy={p.y} r={3} fill={color} />
                      <circle cx={x} cy={y} r={8} fill={paper} stroke={color} />
                      <text x={x} y={y + 4} textAnchor="middle" fill={color}>
                        {k + 1}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })}
          <text x={160} y={351} textAnchor="middle">
            Same scale · areas {fmt(e.domainArea)} → {fmt(e.warpedArea)}
          </text>
          <text x={160} y={376} textAnchor="middle" fontWeight="bold">
            det J ≈ {det} · |det J| ≈ {fmt(j.absDet)}
          </text>
          <text x={160} y={400} textAnchor="middle">
            {linear ? 'Area multiplier' : 'Local area estimate'} ≈{' '}
            {fmt(linear ? j.absDet : e.parallelogramArea)}
          </text>
        </LinkedPlot>
        {linear ? (
          <div className="preset-pills">
            {[
              [0.8, 0.4],
              [0.6, 0.3],
              [0.2, 0.2],
            ].map(([u, v], i) => (
              <button
                key={i}
                className="btn btn-sm"
                onClick={() => {
                  A(u);
                  B(v);
                }}
              >
                {['Preserve', 'Collapse', 'Reverse'][i]}
              </button>
            ))}
          </div>
        ) : (
          preset === 'parabolic' && (
            <button
              style={{ display: 'block', marginBottom: 8 }}
              className="btn btn-sm"
              onClick={() => P({ x: 0, y: 0 })}
            >
              Corner at origin
            </button>
          )
        )}
        <Slider label="Side Δu = Δv" min={0.14} max={0.62} step={0.02} value={size} change={S} />
        {linear && (
          <>
            <Slider label="Coefficient a" min={0.2} max={1.8} step={0.05} value={a} change={A} />
            <Slider label="Coefficient b" min={0.2} max={1.8} step={0.05} value={b} change={B} />
          </>
        )}
        <Slider
          label="Corner u"
          min={l}
          max={r - size}
          value={e.u0}
          change={(x) => P({ x, y: e.v0 })}
        />
        <Slider
          label="Corner v"
          min={bottom}
          max={top - size}
          value={e.v0}
          change={(y) => P({ x: e.u0, y })}
        />
      </div>
      <aside className="surface-card viz-guide-panel">
        <h2 className="panel-heading">Which way do the corners turn?</h2>
        <p>
          Drag the square on the upper left. Each grid fits its own window. Use the enlarged pair
          below to compare areas at the same scale.
        </p>
        <MathTex
          tex={
            linear
              ? 'x=au+0.6v,\\ y=0.3u+bv'
              : preset === 'polar'
                ? 'x=u\\cos v,\\ y=u\\sin v'
                : 'x=0.35(u^2-v^2),\\ y=0.7uv'
          }
        />
        <div>
          At corner 1 the columns of J are ({num(j.xu)}, {num(j.yu)}) and ({num(j.xv)}, {num(j.yv)}
          ).
        </div>
        <p>
          {linear
            ? 'Compare Preserve and Reverse. The determinant changes sign, yet both areas are multiplied by 0.14. At Collapse the three points lie on one line.'
            : 'The dashed parallelogram uses the derivative at corner 1. Shrink the square to test this local prediction against the full curved image.'}
        </p>
        {!linear && (
          <p>
            {preset === 'polar'
              ? 'The local factor is radius u. The finite cell spans larger radii too.'
              : 'We use the first quadrant to avoid covering the same image twice. At the origin the derivative vanishes even though the rest of the square maps to a region of positive area.'}
          </p>
        )}
        <MathTex tex="dA=|\det J|\,du\,dv" />
      </aside>
    </div>
  );
}
export default JacobianChangeOfVarsViz;
