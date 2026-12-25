import { useMemo, useState, useRef } from 'react';
import { MathTex } from '../../components/MathTex';
import { createPlotTransform } from '../shared/plot';
import { ScreenArrow } from '../shared/ScreenArrow';
import { SurfacePatch } from '../shared/SurfacePatch';
import {
  LinkedPlot,
  Slider,
  Picker,
  ink,
  first,
  tangent,
  active,
  num,
  series,
} from '../shared/LinkedPlot';
import {
  DIR_DERIV_PRESETS,
  evaluateDirectionalDerivative,
  normalizeAngle,
  buildLocalContours,
} from './math';
const bounds = { xMin: -3.2, xMax: 3.2, yMin: -2.6, yMax: 2.6 };
const map = createPlotTransform(bounds, 320, 260);
export function DirectionalDerivativeGradientViz() {
  const [m, choose] = useState(DIR_DERIV_PRESETS[0]);
  const [x, X] = useState(m.defaultX0),
    [y, Y] = useState(m.defaultY0);
  const [a, A] = useState(m.defaultTheta),
    [b, B] = useState<number | null>(Math.PI / 2);
  const e = evaluateDirectionalDerivative(m.id, x, y, a);
  const p = { x: map.toScreenX(x), y: map.toScreenY(y) };
  const contours = useMemo(() => buildLocalContours(m.fn, m.contourLevels, bounds, map, 72), [m]);
  const lines = [
    { angle: a, color: tangent, dashed: false },
    ...(b === null ? [] : [{ angle: b, color: first, dashed: true }]),
  ];
  const moving = useRef(false);
  const flat = e.gradNorm < 1e-8;
  const aim = (delta: number) => A(normalizeAngle(e.gradAngle + delta));
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <Picker
          models={DIR_DERIV_PRESETS}
          current={m}
          choose={(q) => {
            choose(q);
            X(q.defaultX0);
            Y(q.defaultY0);
            A(q.defaultTheta);
            B(Math.PI / 2);
          }}
        />
        <LinkedPlot
          height={421}
          label="Drag the center to move or rotate the solid unit arrow. Compare both tangent slopes."
          drag={(u, v, sx, sy, down) => {
            if (sy > 260) return;
            if (down) moving.current = Math.hypot(sx - p.x, sy - p.y) < 15;
            if (moving.current) {
              X(Math.max(-1.4, Math.min(1.4, map.toWorldX(u))));
              Y(Math.max(-1.4, Math.min(1.4, map.toWorldY(v))));
            } else A(normalizeAngle(Math.atan2(p.y - v, u - p.x)));
          }}
        >
          {contours.map((c) => (
            <path key={c.level} d={c.path} stroke={ink} opacity=".43" fill="none" />
          ))}
          <path d="M0 130H320M160 0V260" stroke={ink} opacity=".4" />
          <text x={303} y={124}>
            x
          </text>
          <text x={166} y={13}>
            y
          </text>
          <circle cx={p.x} cy={p.y} r="50" fill="none" stroke={ink} strokeDasharray="2 3" />
          {!flat && (
            <path
              d={`M${p.x} ${p.y}l${63 * Math.cos(e.gradAngle)} ${-63 * Math.sin(e.gradAngle)}`}
              stroke={active}
              strokeWidth={4}
            />
          )}
          <path d="M10 266H310" stroke={ink} opacity=".4" />
          <text x={160} y={283} textAnchor="middle" fill={active}>
            {flat ? '∇f = 0 · all slopes vanish' : 'Long ray · uphill direction ∇f'}
          </text>
          {lines.map(({ angle, color, dashed }, i) => {
            const d = evaluateDirectionalDerivative(m.id, x, y, angle),
              s = d.directionalDeriv;
            const cx = b === null ? 160 : 80 + 160 * i;
            return (
              <g key={i}>
                <ScreenArrow
                  from={p}
                  to={{ x: p.x + 50 * d.ux, y: p.y - 50 * d.uy }}
                  color={color}
                  dashed={dashed}
                  width={3}
                />
                <text x={cx} y={305} textAnchor="middle" fill={color}>
                  {i ? '┄ Pinned unit v' : '— Unit u'}
                </text>
                <text x={cx} y={321} textAnchor="middle" fill={color}>
                  Slope ≈ {num(s)}
                </text>
                <path d={`M${cx - 62} 369h124 M${cx} 329v80`} stroke={ink} opacity=".45" />
                <polyline
                  points={series(80, (f) => {
                    const h = f - 0.5;
                    return [cx + 37 * h, 369 - 37 * (m.fn(x + h * d.ux, y + h * d.uy) - e.z0)];
                  })}
                  fill="none"
                  stroke={ink}
                  strokeWidth={2}
                />
                <path
                  d={`M${cx - 15} ${369 + 15 * s}l30 ${-30 * s}`}
                  stroke={color}
                  strokeWidth={2.5}
                  strokeDasharray={dashed ? '5 3' : undefined}
                />
                <circle cx={cx} cy={369} r={3} fill={active} />
              </g>
            );
          })}
          <circle cx={p.x} cy={p.y} r={5} fill={active} />
        </LinkedPlot>
        <div className="preset-pills">
          <button className="btn btn-sm" onClick={() => B(a)}>
            Pin u as v
          </button>
          {b !== null && (
            <button className="btn btn-sm" onClick={() => B(null)}>
              Unpin
            </button>
          )}
          {['Uphill', 'Level', 'Downhill'].map((l, i) => (
            <button
              key={l}
              className="btn btn-sm"
              disabled={flat}
              onClick={() => aim((i * Math.PI) / 2)}
            >
              {l}
            </button>
          ))}
          <button
            className="btn btn-sm"
            onClick={() => {
              X(0);
              Y(0);
            }}
          >
            Origin
          </button>
        </div>
        <Slider label="Heading (rad)" min={0} max={2 * Math.PI} value={a} change={A} />
        <Slider label="Base x" min={-1.4} max={1.4} value={x} change={X} />
        <Slider label="Base y" min={-1.4} max={1.4} value={y} change={Y} />
        <SurfacePatch fn={m.fn} x={x} y={y} lines={lines} />
      </div>
      <aside className="surface-card viz-guide-panel">
        <h2 className="panel-heading">Which way climbs fastest?</h2>
        <p>
          Drag around the unit circle. Pin your best guess, then try Uphill. Both arrows travel one
          unit from the same point.
        </p>
        <p>
          Read each slice from left to right along its arrow. The tangent gives rise per unit
          distance. Drag the dot to move both slices.
        </p>
        {m.id === 'twin-peaks' ? (
          <>
            <MathTex tex="f=2.1e^{-0.7((x-0.9)^2+y^2)}" />
            <MathTex tex="+1.7e^{-0.7((x+0.9)^2+(y-0.3)^2)}" />
          </>
        ) : (
          <MathTex tex={m.tex} />
        )}
        <div>
          ∇f ≈ ({num(e.fx)}, {num(e.fy)})
        </div>
        <MathTex tex="D_u f=\nabla f\cdot u" />
        <p>
          Maximum slope ≈ {num(e.gradNorm)}. The ray marks direction only. On Gaussian Hill, try the
          origin. Can any heading give a positive slope there?
        </p>
        <p>Rotate the surface below the controls to see both cuts.</p>
      </aside>
    </div>
  );
}
export default DirectionalDerivativeGradientViz;
