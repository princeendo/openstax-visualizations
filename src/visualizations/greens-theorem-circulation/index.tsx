import { useState, useMemo } from 'react';
import { MathTex } from '../../components/MathTex';
import { formatNum } from '../shared/plot';
import { arrowHead2D } from '../shared/projection3d';
import {
  GREENS_REGIONS,
  GREENS_FIELDS,
  getGreensField,
  evaluateGreensTheorem,
  sharedWall,
  type GreensRegionId,
  type GreensFieldId,
  type Vec2,
} from './math';
const ink = 'var(--math-axis-label)',
  area = 'var(--math-area)',
  curve = 'var(--math-curve)',
  probe = 'var(--math-parameter)',
  bg = 'var(--math-canvas-bg)';
const colors = ['var(--math-secant)', 'var(--math-tangent)'];
const btn = (b: boolean) => 'btn btn-sm ' + (b ? 'is-selected' : '');
const fmt = (n: number) => formatNum(Math.abs(n) < 1e-9 ? 0 : n, 3);
const screen = (p: Vec2) => ({ x: 45 + 150 * p.x, y: 323 - 150 * p.y });
const points = (ps: Vec2[]) =>
  ps
    .map((p) => {
      const s = screen(p);
      return s.x + ',' + s.y;
    })
    .join(' ');

// Offset each traversal into its own cell. Even the two sides of a curved
// wall use the same centerline with opposite normal offsets.
function Edge({
  ps,
  offset,
  color,
  active = false,
}: {
  ps: Vec2[];
  offset: number;
  color: string;
  active?: boolean;
}) {
  const k = Math.floor((ps.length - 1) / 2),
    p = screen(ps[k]),
    q = screen(ps[k + 1]);
  const length = Math.hypot(q.x - p.x, q.y - p.y);
  if (length < 0.01) return null;
  const dx = (q.x - p.x) / length,
    dy = (q.y - p.y) / length;
  const mid = ps.length === 2 ? { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 } : q;
  const size = Math.min(active ? 16 : 11, length * (ps.length - 1) * 0.48);
  const tip = { x: mid.x + (dx * size) / 2, y: mid.y + (dy * size) / 2 };
  const arrow = arrowHead2D(p, tip, size);
  return (
    <g transform={'translate(' + dy * offset + ' ' + -dx * offset + ')'}>
      <polyline points={points(ps)} fill="none" stroke={color} strokeWidth={active ? 3.8 : 2} />
      <polygon points={arrow} fill={color} />
    </g>
  );
}
export function GreensTheoremCirculationViz() {
  const [region, setRegion] = useState<GreensRegionId>('square'),
    [id, setId] = useState<GreensFieldId>('rotation');
  const [n, setN] = useState(2),
    [pair, setPair] = useState([0, 2]),
    [gone, setGone] = useState<string[]>([]);
  const [reveal, setReveal] = useState(false),
    [opacity, setOpacity] = useState(0),
    [scale, setScale] = useState(0.8),
    [arrows, setArrows] = useState(false);
  const g = useMemo(() => evaluateGreensTheorem(region, id, n), [region, id, n]),
    field = getGreensField(id);
  const done = reveal || n === 1;
  const [a, b] = pair.map((i) => g.cells[i]),
    wall = b ? sharedWall(a, b) : null;
  const canCancel = wall && !gone.includes(wall.key);
  const cell = b ?? a;
  const detail =
    region === 'quarter-disk' && n >= 4 && canCancel && Math.min(a.i, b.i) <= 1
      ? g.interiorPairs.find((w) => w.id === wall.key)
      : null;
  function reset(m = n) {
    setN(m);
    setGone([]);
    setPair(m === 1 ? [0] : [0, m]);
    setReveal(false);
    setOpacity(0);
  }
  function choose(i: number) {
    if (done || pair.length !== 1 || pair[0] === i) setPair([i]);
    else setPair([pair[0], i]);
  }
  function next() {
    for (const [i, c] of g.cells.entries())
      for (const [j, d] of g.cells.entries()) {
        const w = sharedWall(c, d);
        if (w && w.key !== wall?.key && !gone.includes(w.key)) {
          setPair([i, j]);
          return;
        }
      }
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {GREENS_REGIONS.map((q) => (
            <button
              key={q.id}
              className={btn(q.id === region)}
              aria-pressed={q.id === region}
              onClick={() => {
                setRegion(q.id);
                reset();
              }}
            >
              {q.label}
            </button>
          ))}
        </div>
        <p>
          {done
            ? 'What changes if you refine the grid?'
            : gone.length >= 2
              ? 'Which arrows will survive when every shared wall cancels?'
              : gone.length
                ? 'Pick another pair of neighbors. Will their wall cancel too?'
                : 'Each cell runs counterclockwise. Do the two trips along their shared wall add or cancel?'}
        </p>
        <MathTex tex={field.formulaTex} />
        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            viewBox="0 0 390 362"
            style={{ aspectRatio: '390 / 362' }}
            fontSize={14}
            textAnchor="middle"
            fill={ink}
          >
            <text x={26} y={28}>
              2
            </text>
            <text x={25} y={340}>
              0
            </text>
            <text x={345} y={346}>
              2
            </text>
            {g.cells.map((c, i) => (
              <polygon
                key={i}
                points={points(c.polygon)}
                fill={area}
                fillOpacity={(0.38 * c.curlAtCenter) / Math.max(g.maxAbsCurl, 1e-9)}
              />
            ))}
            {arrows &&
              Array.from({ length: 100 }, (_, i) => {
                const x = ((i % 10) + 0.5) / 5,
                  y = (Math.floor(i / 10) + 0.5) / 5;
                if (region === 'quarter-disk' && Math.hypot(x, y) > 2) return null;
                const p = screen({ x, y }),
                  v = field.evaluate(x, y),
                  k = scale * 8,
                  q = { x: p.x + k * v.x, y: p.y - k * v.y };
                return (
                  <g key={i} opacity={0.45}>
                    <line x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={ink} />
                    <polygon points={arrowHead2D(p, q, 5)} />
                  </g>
                );
              })}
            <g pointerEvents="none">
              {g.cells.map((c, i) => (
                <g key={i}>
                  {c.edges.map((e) => {
                    if (
                      !e.isBoundary &&
                      ((!done && gone.includes(e.key)) || (done && opacity === 0))
                    )
                      return null;
                    const active = !done && wall?.key === e.key;
                    return (
                      <g key={e.key} opacity={e.isBoundary || active ? 1 : done ? opacity : 0.64}>
                        <Edge
                          ps={e.points}
                          offset={e.isBoundary ? 0 : active ? 7 : n > 4 ? 2.5 : 4}
                          color={
                            active ? colors[pair.indexOf(i)] : done && e.isBoundary ? curve : ink
                          }
                          active={active || (done && e.isBoundary)}
                        />
                      </g>
                    );
                  })}
                </g>
              ))}
            </g>
            {g.cells.map((c, i) => {
              const p = screen(c.center),
                selected = pair.indexOf(i);
              const tiny = region === 'quarter-disk' && n >= 4 && c.i < 2;
              return (
                <g
                  key={i}
                  style={{ cursor: 'pointer' }}
                  role="button"
                  tabIndex={0}
                  aria-label={'Cell ' + (c.i + 1) + ', ' + (c.j + 1)}
                  aria-pressed={selected !== -1}
                  onClick={() => choose(i)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      choose(i);
                    }
                  }}
                >
                  <polygon
                    fill={
                      tiny && selected !== -1 ? (done ? probe : colors[selected]) : 'transparent'
                    }
                    fillOpacity={0.5}
                    points={points(c.polygon)}
                  />
                  {!tiny && selected !== -1 && (!done || pair.length === 1) && (
                    <g>
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={12}
                        fill={bg}
                        stroke={done ? probe : colors[selected]}
                        strokeWidth={2}
                      />
                      <text x={p.x} y={p.y + 5}>
                        {done ? '•' : selected + 1}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
            {detail && (
              <g pointerEvents="none">
                <text x={317} y={20}>
                  Shared edge
                </text>
                {[a, b].map((c, i) => {
                  const s = c.edges.find((e) => e.key === detail.id)!.points;
                  const length = Math.hypot(s[0].x - s[s.length - 1].x, s[0].y - s[s.length - 1].y);
                  const zoom = s.map((p) => ({
                    x: (318 - 45) / 150 + ((p.x - detail.mid.x) * 0.31) / length,
                    y: (323 - 60) / 150 + ((p.y - detail.mid.y) * 0.31) / length,
                  }));
                  return (
                    <g key={i}>
                      <text x={i ? 365 : 271} y={65} fill={colors[i]}>
                        {i + 1}
                      </text>
                      <Edge ps={zoom} offset={9} active color={colors[i]} />
                    </g>
                  );
                })}
              </g>
            )}
          </svg>
        </div>
        {!done && (
          <>
            <div className="math-readout-box">
              {canCancel ? (
                <span style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                  Shared edge<span style={{ color: colors[0] }}>1 · {fmt(wall.first)}</span>
                  <span style={{ color: colors[1] }}>2 · {fmt(wall.second)}</span>
                </span>
              ) : wall ? (
                'Already canceled. Pick another pair.'
              ) : b ? (
                'These cells have no common edge. Pick two neighbors.'
              ) : a ? (
                'Select a neighbor of cell 1.'
              ) : (
                (gone.length === 1 ? '1 wall' : gone.length + ' walls') +
                ' canceled. Pick two neighboring cells.'
              )}
            </div>
            <div className="preset-pills">
              <button
                className="btn btn-sm"
                disabled={!canCancel}
                onClick={() => {
                  if (canCancel) {
                    setGone([...gone, wall.key]);
                    setPair([]);
                  }
                }}
              >
                Cancel shared edge
              </button>
              {gone.length >= 2 ? (
                <button
                  className="btn btn-sm"
                  onClick={() => {
                    setReveal(true);
                    setPair([]);
                  }}
                >
                  Reveal boundary
                </button>
              ) : (
                <button className="btn btn-sm" onClick={next}>
                  Find neighbors
                </button>
              )}
            </div>
            <p>
              Pick two cells on the grid or use Tab and Enter. The arrows show travel around the
              cells.
            </p>
          </>
        )}
        {done && (
          <>
            <div className="math-readout-box">
              <span>Sum of loops ≈ {fmt(g.sumMicroCirculation)}</span>
              <span>Outer boundary ≈ {fmt(g.boundaryCirculation)}</span>
              <span>Integrated curl ≈ {fmt(g.doubleIntegralCurl)}</span>
            </div>
            {n > 1 && (
              <label>
                Show canceled pairs · {Math.round(opacity * 100)}%
                <input
                  type="range"
                  className="range-slider"
                  min={0}
                  max={1}
                  step={0.05}
                  value={opacity}
                  onChange={(e) => setOpacity(+e.target.value)}
                />
              </label>
            )}
          </>
        )}
        <label>
          Grid {n} × {n}
          <input
            type="range"
            className="range-slider"
            min={done ? 1 : 2}
            max={6}
            value={n}
            onChange={(e) => {
              const m = +e.target.value;
              if (done) {
                setN(m);
                setPair([]);
                setReveal(true);
              } else reset(m);
            }}
          />
        </label>
        <button className="btn btn-sm" onClick={() => reset(Math.max(n, 2))}>
          Restart cancellation
        </button>
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">{done ? 'What remains?' : 'One edge, two trips'}</h2>
        <div className="preset-pills">
          {GREENS_FIELDS.map((q, i) => (
            <button
              key={i}
              aria-pressed={id === q.id}
              className={btn(id === q.id)}
              onClick={() => setId(q.id)}
            >
              {['Rotation', 'Shear', 'Conservative'][i]}
            </button>
          ))}
        </div>
        <MathTex tex={field.curlTex} />
        <p>Darker cells have greater curl at the center. Try shear. Which side contributes more?</p>
        {cell && (
          <div className="math-readout-box">
            <strong>
              Cell ({cell.i + 1}, {cell.j + 1})
            </strong>
            <span>
              Area {fmt(cell.area)} · center curl {fmt(cell.curlAtCenter)}
            </span>
            <span>Circulation ≈ {fmt(cell.circulation)}</span>
            <span>Integrated curl ≈ {fmt(cell.doubleIntegral)}</span>
          </div>
        )}
        {done ? (
          <div className="insight-callout">
            <MathTex tex="\oint_{\partial D}\mathbf F\cdot d\mathbf r=\iint_D(Q_x-P_y)\,dA" />
            <p>
              The {g.interiorPairs.length} interior pairs contribute{' '}
              {fmt(g.interiorCancellationSum)} in total. Each exterior edge is traveled just once.
            </p>
          </div>
        ) : (
          <div className="insight-callout">
            The two arrows are drawn slightly apart so you can see both directions along one edge.
            Trace each trip with your finger.
          </div>
        )}
        <button className={btn(arrows)} aria-pressed={arrows} onClick={() => setArrows(!arrows)}>
          Field arrows
        </button>
        {arrows && (
          <label>
            Field scale ×{scale}
            <input
              type="range"
              className="range-slider"
              min={0.4}
              max={1.4}
              step={0.1}
              value={scale}
              onChange={(e) => setScale(+e.target.value)}
            />
          </label>
        )}
      </aside>
    </div>
  );
}
export default GreensTheoremCirculationViz;
