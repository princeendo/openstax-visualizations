import { useMemo, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { SurfacePatch } from '../shared/SurfacePatch';
import {
  LinkedPlot,
  Slider,
  Picker,
  ink,
  first,
  second,
  tangent,
  active,
  num,
  series,
  paper,
} from '../shared/LinkedPlot';
import { DEFAULT_QUADRATIC_PARAMS, EXTREMA_PRESETS, evalSurface, getCriticalPoints } from './math';
const models = [EXTREMA_PRESETS[3], EXTREMA_PRESETS[2], ...EXTREMA_PRESETS.slice(0, 2)];
export function MultivariableExtremaSaddleViz() {
  const [m, choose] = useState(models[0]),
    [index, I] = useState(0),
    [angle, A] = useState(0),
    [r, R] = useState(1);
  const [q, Q] = useState(DEFAULT_QUADRATIC_PARAMS);
  const points = useMemo(() => getCriticalPoints(m.id, q), [m, q]);
  const c = points[index];
  const fn = useMemo(() => (x: number, y: number) => evalSurface(m.id, x, y, q), [m, q]);
  const sample = (s: number) => fn(c.x + s * Math.cos(angle), c.y + s * Math.sin(angle)) - c.z;
  const scale = m.id === 'monkey-saddle' ? 200 : m.id === 'quartic' ? 50 : 25;
  const behavior =
    m.id === 'quartic'
      ? 'Strict minimum'
      : m.id === 'monkey-saddle'
        ? 'Saddle'
        : c.classification === 'inconclusive'
          ? q.a + q.c > 0
            ? 'Non-strict minimum'
            : q.a + q.c < 0
              ? 'Non-strict maximum'
              : 'Constant · both max and min'
          : c.classification === 'saddle'
            ? 'Saddle'
            : c.classification === 'local-min'
              ? 'Local minimum'
              : 'Local maximum';
  const signMap = useMemo(() => {
    // Batch same-sign cells so the map stays cheap to rotate.
    const paths = ['', ''];
    for (let j = 0; j < 64; j++)
      for (let i = 0; i < 64; i++) {
        const h = fn(c.x + (i - 31.5) / 32, c.y + (31.5 - j) / 32) - c.z;
        if (Math.abs(h) > 1e-13) paths[Number(h > 0)] += `M${3 * i} ${3 * j}h3v3h-3Z`;
      }
    return paths;
  }, [fn, c]);
  const dx = 96 * Math.cos(angle),
    dy = -96 * Math.sin(angle);
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <Picker
          models={models}
          current={m}
          choose={(p) => {
            choose(p);
            I(0);
          }}
        />
        {points.length > 1 && (
          <div className="preset-pills">
            {points.map((p, i) => (
              <button
                key={p.id}
                className={'btn btn-sm ' + (i === index ? 'is-selected' : '')}
                onClick={() => I(i)}
              >
                x ≈ {num(p.x)}
              </button>
            ))}
          </div>
        )}
        <LinkedPlot
          height={369}
          label="Rotate a diameter on the sign map to see the height profile through the critical point"
          drag={(x, y, _, sy) => {
            if (sy < 218) A(Math.atan2(110 - y, x - 160));
            else R(Math.max(0.05, Math.min(1, Math.abs(x - 160) / 126)));
          }}
        >
          <g transform="translate(64 14)" opacity=".32">
            {signMap.map((d, i) => (
              <path key={i} d={d} fill={i ? second : first} />
            ))}
          </g>
          {[-0.75, -0.25, 0.25, 0.75].flatMap((u) =>
            [-0.75, -0.25, 0.25, 0.75].map((v) => {
              const h = fn(c.x + u, c.y + v) - c.z;
              return (
                <text key={u + ',' + v} x={160 + 96 * u} y={114 - 96 * v} textAnchor="middle">
                  {Math.abs(h) < 1e-10 ? '0' : h > 0 ? '+' : '−'}
                </text>
              );
            }),
          )}
          <path d="M64 110h192 M160 14v192" stroke={ink} opacity=".55" />
          <text x={7} y={54} fill={second}>
            + higher
          </text>
          <text x={267} y={54} fill={first}>
            − lower
          </text>
          <circle cx={160} cy={110} r={96 * r} stroke={ink} strokeDasharray="3 3" fill="none" />
          <path
            d={`M${160 - dx} ${110 - dy}l${2 * dx} ${2 * dy}`}
            stroke={tangent}
            strokeWidth={2.5}
          />
          <circle cx={160} cy={110} r={4} fill={active} />
          <text x={160} y={229} textAnchor="middle">
            Height relative to the center
          </text>
          <path d="M26 292h268 M160 238v108" stroke={ink} />
          <text x={10} y={296}>
            0
          </text>
          <polyline
            points={series(128, (f) => [34 + 252 * f, 292 - scale * sample(2 * f - 1)])}
            stroke={tangent}
            fill="none"
            strokeWidth={3}
          />
          {[-1, 1].map((i) => (
            <g key={i}>
              {[
                { x: 160 + i * dx * r, y: 110 + i * dy * r },
                { x: 160 + i * r * 126, y: 292 - scale * sample(i * r) },
              ].map(({ x, y }, k) =>
                i > 0 ? (
                  <circle key={k} cx={x} cy={y} r={5} fill={tangent} stroke={paper} />
                ) : (
                  <rect
                    key={k}
                    x={x - 5}
                    y={y - 5}
                    width={10}
                    height={10}
                    fill={paper}
                    stroke={tangent}
                    strokeWidth={2}
                  />
                ),
              )}
              <text x={160 + 85 * i} y={362} textAnchor="middle">
                {i < 0 ? '□' : '●'} Δf ≈ {num(sample(i * r))}
              </text>
            </g>
          ))}
        </LinkedPlot>
        <Slider label="Slice angle (rad)" min={-Math.PI} max={Math.PI} value={angle} change={A} />
        <Slider label="Distance from center" min={0.05} max={1} value={r} change={R} />
        {m.id === 'quadratic' && (
          <>
            {(['a', 'b', 'c'] as const).map((k) => (
              <Slider
                key={k}
                label={k}
                min={-2}
                max={2}
                step={0.1}
                value={q[k]}
                change={(v) => Q({ ...q, [k]: v })}
              />
            ))}
            <div className="preset-pills">
              {[c.dir1, c.dir2].map(([x, y], i) => (
                <button key={i} className="btn btn-sm" onClick={() => A(Math.atan2(y, x))}>
                  Principal axis {i + 1}
                </button>
              ))}
            </div>
          </>
        )}
        <div className="math-readout-box">
          Hessian test · D ≈ {num(c.D)} ·{' '}
          {c.classification === 'inconclusive' ? 'Inconclusive' : behavior}
        </div>
        <div>
          Surface at ({num(c.x)}, {num(c.y)}) · {behavior}
        </div>
        <SurfacePatch x={c.x} y={c.y} fn={fn} lines={[{ angle, color: tangent }]} />
      </div>
      <aside className="surface-card viz-guide-panel">
        <h2 className="panel-heading">Does zero curvature settle it?</h2>
        <p>
          Rotate the line, then drag the profile toward the center. Can you find both higher and
          lower points arbitrarily close? Compare Monkey saddle and Quartic bowl along the x-axis.
        </p>
        <MathTex tex={m.formulaTex} />
        <div>
          Second partials (xx, xy, yy) ≈ ({num(c.fxx)}, {num(c.fxy)}, {num(c.fyy)})
        </div>
        <MathTex tex="D=f_{xx}f_{yy}-f_{xy}^2" />
        <p>
          {m.id === 'monkey-saddle'
            ? 'Along y = 0 the height is x³/4. Reversing x changes the sign at every distance.'
            : m.summary}
        </p>
        <p>
          {m.id === 'quadratic'
            ? 'Try a = b = c = 1. The surface is half the square of x + y. One whole line shares the minimum.'
            : 'The map compares nearby heights with the selected center. The profile rescales vertically between surfaces. Rotate the 3D view to see the cut.'}
        </p>
      </aside>
    </div>
  );
}
export default MultivariableExtremaSaddleViz;
