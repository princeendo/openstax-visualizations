import { useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp } from '../shared/plot';
import { ScreenArrow } from '../shared/ScreenArrow';
import {
  LinkedPlot,
  Slider,
  Picker,
  ink,
  curve,
  first,
  tangent,
  active,
  num,
  series,
  paper,
} from '../shared/LinkedPlot';
import {
  LAGRANGE_PRESETS,
  pointOnConstraint,
  projectWorldToConstraintParam,
  evaluateLagrangeAtParam,
  traceSlope,
  evalObjective,
  type Point2,
} from './math';

export function LagrangeMultipliersViz() {
  const [m, choose] = useState(LAGRANGE_PRESETS[1]),
    [t, set] = useState(m.defaultParam);
  const { id, paramMin: min, paramMax: max } = m;
  const e = evaluateLagrangeAtParam(id, t);
  const slope = traceSlope(id, t);
  const line = id === 'line-distance',
    ellipse = id === 'ellipse-product';
  const scale = line ? 27 : 36;
  const xy = ({ x, y }: Point2) => ({ x: 160 + scale * x, y: 125 - scale * y });
  const p = xy(e);
  const coord = (f: number) => pointOnConstraint(id, min + f * (max - min));
  const tx = (s: number) => 26 + (268 * (s - min)) / (max - min);
  const zScale = line ? 10 : ellipse ? 36 : 11;
  const Z = (z: number) => (line ? 400 : 350) - z * zScale;
  const u = tx(t),
    v = Z(e.fVal);
  const candidates = [...m.extrema].sort((a, b) => a.param - b.param);
  const match = candidates.find((c) => Math.abs(c.param - t) < 1e-9);
  const jump = (value: number) => {
    const hit = candidates.find((c) => Math.abs(c.param - value) < 0.015 * (max - min));
    set(hit?.param ?? value);
  };
  const tip = (g: Point2, k: number) => xy({ x: e.x + k * g.x, y: e.y + k * g.y });
  function contour(z: number) {
    if (line) return <circle cx={160} cy={125} r={scale * Math.sqrt(z)} />;
    if (!ellipse) return <path d={`M0 ${125 - (z * scale + 160) / 2}l320 160`} />;
    if (Math.abs(z) < 1e-10) return <path d="M0 125h320 M160 0v250" />;
    // Sample each hyperbola branch logarithmically to resolve near-axis levels.
    const low = (Math.abs(z) * scale) / 125,
      high = 160 / scale;
    return [-1, 1].map((sign) => (
      <polyline
        key={sign}
        points={series(96, (f) => {
          const x = sign * low * (high / low) ** f;
          return [160 + scale * x, 125 - (scale * z) / x];
        })}
      />
    ));
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <Picker
          models={LAGRANGE_PRESETS}
          current={m}
          choose={(q) => {
            choose(q);
            set(q.defaultParam);
          }}
        />
        <LinkedPlot
          height={447}
          label="Drag the constraint or the objective graph. Matching rings are stationary points."
          drag={(x, y, _, sy) =>
            jump(
              sy < 253
                ? projectWorldToConstraintParam(id, (x - 160) / scale, (125 - y) / scale)
                : min + (max - min) * clamp((x - 26) / 268, 0, 1),
            )
          }
        >
          <svg width={320} height={250} overflow="hidden">
            <path d="M0 125h320 M160 0v250" stroke={ink} opacity=".35" />
            <text x={305} y={119}>
              x
            </text>
            <text x={166} y={14}>
              y
            </text>
            <g stroke={ink} fill="none" opacity=".27">
              {m.contourLevels.map((z) => (
                <g key={z}>{contour(z)}</g>
              ))}
            </g>
            <g stroke={tangent} fill="none" strokeWidth={2}>
              {contour(e.fVal)}
            </g>
            <polyline
              points={series(200, (f) => {
                const q = xy(coord(f));
                return [q.x, q.y];
              })}
              stroke={curve}
              strokeWidth={3.5}
              fill="none"
            />
            {candidates.map((c) => (
              <circle
                key={c.param}
                cx={xy(c).x}
                cy={xy(c).y}
                r={6}
                fill={paper}
                stroke={active}
                strokeWidth={2}
              />
            ))}
            <ScreenArrow from={p} to={tip(e.gradG, m.gradGVisScale)} color={first} width={4} />
            <ScreenArrow from={p} to={tip(e.gradF, m.gradFVisScale)} color={tangent} dashed />
            <circle cx={p.x} cy={p.y} r={5} fill={active} />
          </svg>
          <text x={10} y={268} fill={curve}>
            Constraint
          </text>
          <text x={102} y={268} fill={first}>
            — ∇g
          </text>
          <text x={184} y={268} fill={tangent}>
            ┄ ∇f · level f
          </text>
          <text x={15} y={288}>
            f ≈ {num(e.fVal)}
          </text>
          <text x={160} y={288}>
            Slope ≈ {num(slope)}
          </text>
          <path d={`M26 ${Z(0)}h268 M160 295v110`} stroke={ink} opacity=".55" />
          <text x={9} y={Z(0) + 4}>
            0
          </text>
          <polyline
            points={series(256, (f) => {
              const a = coord(f);
              return [26 + 268 * f, Z(evalObjective(id, a.x, a.y))];
            })}
            fill="none"
            stroke={tangent}
            strokeWidth={2.5}
          />
          {candidates.map((c) => (
            <circle
              key={c.param}
              cx={tx(c.param)}
              cy={Z(c.value)}
              r={5}
              fill={paper}
              stroke={active}
              strokeWidth={2}
            />
          ))}
          <path d={`M${u} 294V405`} stroke={active} strokeDasharray="3 3" />
          <path
            d={`M${u - 17} ${v + (17 * slope * zScale * (max - min)) / 268}l34 ${(-34 * slope * zScale * (max - min)) / 268}`}
            stroke={ink}
            strokeWidth={2}
          />
          <circle cx={u} cy={v} r={4} fill={active} />
          <text x={26} y={421} textAnchor="middle">
            {line ? '−2' : '−π'}
          </text>
          <text x={160} y={421} textAnchor="middle">
            {line ? 'Position t' : 'Angle θ (rad)'}
          </text>
          <text x={294} y={421} textAnchor="middle">
            {line ? '2' : 'π'}
          </text>
          <text x={160} y={440} textAnchor="middle" fontWeight="bold">
            {match
              ? (match.kind === 'min' ? 'Minimum' : 'Maximum') + ' · λ ≈ ' + num(e.lambdaProj)
              : 'Drag to a ring to test tangency'}
          </text>
        </LinkedPlot>
        <div className="preset-pills">
          {candidates.map((c, i) => (
            <button key={c.param} className="btn btn-sm" onClick={() => set(c.param)}>
              Ring {i + 1}
            </button>
          ))}
        </div>
        <Slider label={m.paramLabel} min={min} max={max} value={t} change={set} />
      </div>
      <aside className="surface-card viz-guide-panel">
        <h2 className="panel-heading">Which tangencies are peaks?</h2>
        <p>
          Drag the dot along the constraint. The lower graph records the objective at each position.
          Predict a high point, then drag the graph to a ring. Rings are numbered from left to right
          below.
        </p>
        <MathTex tex={m.objectiveTex} />
        <MathTex tex={m.constraintTex} />
        <p>
          {line
            ? 'Here (x, y) = (1 + t, 1 − t). The line continues past the window, so there is no maximum.'
            : ellipse
              ? 'Here (x, y) = (2 cos θ, √2 sin θ). One lap gives two peaks and two valleys.'
              : 'Here (x, y) = (2 cos θ, 2 sin θ). Both ends of the graph are the same point.'}
        </p>
        <p>
          At a ring the graph levels off. The objective gradient has no component along the
          constraint, so the gradients lie on one line.
        </p>
        <MathTex tex="\nabla f=\lambda\nabla g" />
        <div>
          ∇f ≈ ({num(e.gradF.x)}, {num(e.gradF.y)})
        </div>
        <div>
          ∇g ≈ ({num(e.gradG.x)}, {num(e.gradG.y)})
        </div>
        <p>
          Arrows use separate scales for visibility. Compare their directions. Use the components to
          find λ.
        </p>
      </aside>
    </div>
  );
}
export default LagrangeMultipliersViz;
