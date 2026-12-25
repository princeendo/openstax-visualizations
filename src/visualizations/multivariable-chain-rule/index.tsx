import { useEffect, useMemo, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { createPlotTransform, clamp } from '../shared/plot';
import { ScreenArrow } from '../shared/ScreenArrow';
import {
  LinkedPlot,
  Slider,
  Picker,
  ink,
  curve,
  first,
  second,
  tangent,
  active,
  num,
  series,
} from '../shared/LinkedPlot';
import {
  CHAIN_RULE_PRESETS,
  evaluateChainRule,
  findNearestTOnPath,
  buildMarchingSquaresContours,
  T_MAX,
} from './math';
const bounds = { xMin: -4, xMax: 4, yMin: -2.6, yMax: 2.6 };
const map = createPlotTransform(bounds, 320, 208);
const X = map.toScreenX,
  Y = map.toScreenY;
export function MultivariableChainRuleViz() {
  const [m, choose] = useState(CHAIN_RULE_PRESETS[1]);
  const [t, setT] = useState(m.defaultT);
  const [isPlaying, setIsPlaying] = useState(false);
  function seek(time: number) {
    setIsPlaying(false);
    setT(time);
  }
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      setT((prev) => {
        const next = prev + dt * 0.85;
        return next > T_MAX ? next - T_MAX : next;
      });
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  const e = evaluateChainRule(m.id, t);
  const contours = useMemo(
    () => buildMarchingSquaresContours(m.fn, m.contourLevels, bounds, map, 80),
    [m],
  );
  const x = X(e.x),
    y = Y(e.y),
    time = 24 + (272 * t) / T_MAX;
  const z = (h: number) => 274 - 23 * h;
  const rate = (d: number) => 160 + 59 * d;
  const A = rate(e.xTerm),
    B = rate(e.dzdt);
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <Picker
          models={CHAIN_RULE_PRESETS}
          current={m}
          choose={(p) => {
            choose(p);
            seek(p.defaultT);
          }}
        />
        <LinkedPlot
          height={461}
          label="Drag the path or the height graph. Add the two signed rates below."
          drag={(u, v, _, sy) =>
            seek(
              sy < 210
                ? findNearestTOnPath(m.id, map.toWorldX(u), map.toWorldY(v))
                : clamp((u - 24) / 272, 0, 1) * T_MAX,
            )
          }
        >
          {contours.map((c) => (
            <path key={c.level} d={c.path} fill="none" stroke={ink} opacity=".38" />
          ))}
          <path d="M0 104H320 M160 0V208" stroke={ink} opacity=".4" />
          <text x={305} y={99}>
            x
          </text>
          <text x={166} y={13}>
            y
          </text>
          <polyline
            points={series(180, (f) => [X(m.rx(f * T_MAX)), Y(m.ry(f * T_MAX))])}
            stroke={curve}
            strokeWidth={3}
            fill="none"
          />
          <ScreenArrow from={{ x, y }} to={{ x: x + 14 * e.dxdt, y }} color={first} />
          <ScreenArrow
            from={{ x: x + 14 * e.dxdt, y }}
            to={{ x: x + 14 * e.dxdt, y: y - 14 * e.dydt }}
            color={second}
          />
          <ScreenArrow
            from={{ x, y }}
            to={{ x: x + 14 * e.dxdt, y: y - 14 * e.dydt }}
            color={tangent}
            dashed
          />
          <circle cx={x} cy={y} r={5} fill={active} />
          <text x={10} y={226}>
            Height z ≈ {num(e.z)}
          </text>
          <path d="M24 231V310 M24 274H296" stroke={ink} opacity=".65" />
          <text x={7} y={278}>
            0
          </text>
          <text x={303} y={278}>
            t
          </text>
          <polyline
            points={series(180, (f) => [24 + 272 * f, z(m.fn(m.rx(f * T_MAX), m.ry(f * T_MAX)))])}
            stroke={curve}
            strokeWidth={2}
            fill="none"
          />
          <path d={`M${time} 231V310`} stroke={active} strokeDasharray="3 3" />
          <path
            d={`M${time - 20} ${z(e.z) + ((20 * T_MAX) / 272) * 23 * e.dzdt}l40 ${((-40 * T_MAX) / 272) * 23 * e.dzdt}`}
            stroke={tangent}
            strokeWidth={3}
          />
          <circle cx={time} cy={z(e.z)} r={4} fill={active} />
          <text x={12} y={329} fill={first}>
            fₓ x′ ≈ {num(e.xTerm)}
          </text>
          <text x={174} y={329} fill={second}>
            fᵧ y′ ≈ {num(e.yTerm)}
          </text>
          {[-2, -1, 0, 1, 2].map((i) => (
            <g key={i}>
              <path d={`M${rate(i)} 339v69`} stroke={ink} opacity={i === 0 ? 0.9 : 0.25} />
              <text x={rate(i)} textAnchor="middle" y={423}>
                {i}
              </text>
            </g>
          ))}
          <ScreenArrow from={{ x: 160, y: 349 }} to={{ x: A, y: 349 }} color={first} width={5} />
          <path d={`M${A} 349V373 M${B} 373V397`} stroke={ink} strokeDasharray="3 2" />
          <ScreenArrow from={{ x: A, y: 373 }} to={{ x: B, y: 373 }} color={second} width={5} />
          <ScreenArrow from={{ x: 160, y: 397 }} to={{ x: B, y: 397 }} color={tangent} width={4} />
          <circle cx={B} cy={397} r={4} fill={tangent} />
          <text x={160} y={450} fontWeight="bold" textAnchor="middle" fill={tangent}>
            Total slope dz/dt ≈ {num(e.dzdt)}
          </text>
        </LinkedPlot>
        <div className="preset-pills">
          <button className="btn btn-sm" onClick={() => setIsPlaying((p) => !p)}>
            {isPlaying ? 'Pause' : 'Play'}
          </button>
          <button className="btn btn-sm" onClick={() => seek(0)}>
            Rewind
          </button>
        </div>
        <Slider label="Time t" min={0} max={T_MAX} value={t} change={seek} />
      </div>
      <aside className="surface-card viz-guide-panel">
        <h2 className="panel-heading">Can both coordinates change on level ground?</h2>
        <p>
          Drag the dot along the path. Predict the height graph’s slope from the two legs of the
          velocity triangle.
        </p>
        <MathTex tex={m.fTex} />
        <MathTex
          tex={m.id === 'spiral-bowl' ? 'r=2.2-0.18t,\\ (x,y)=r(\\cos t,\\sin t)' : m.rTex}
        />
        <p>Multiply each velocity component by the slope in its direction.</p>
        <div>
          x contribution ≈ {num(e.fx)} × {num(e.dxdt)}
        </div>
        <div>
          y contribution ≈ {num(e.fy)} × {num(e.dydt)}
        </div>
        <p>
          Start at zero. Follow the first arrow, then drop to the next row and continue from that
          value. The final dot gives the slope of the height graph.
        </p>
        <p>
          {m.id === 'level-contour-ride'
            ? 'The two changes cancel around the entire circle. Try the spiral. Which contribution wins?'
            : m.id === 'spiral-bowl'
              ? 'The radius shrinks. Even when one contribution is positive, the sum stays negative.'
              : 'Find a time when both contributions point left. Where does the height graph turn?'}
        </p>
      </aside>
    </div>
  );
}
export default MultivariableChainRuleViz;
