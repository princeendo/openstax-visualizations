import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import { arrowHead2D } from '../shared/projection3d';
import {
  CONSERVATIVE_PRESETS,
  analyzeCompetingPaths,
  buildPotentialContours,
  clampConservativePoint,
  evalConservativeField,
  getConservativePreset,
  puncturedLoop,
  angularField,
  type ConservativePresetId,
  type Vec2,
} from './math';

const ink = 'var(--math-axis-label)',
  curve = 'var(--math-curve)',
  area = 'var(--math-area)',
  probe = 'var(--math-parameter)',
  hole = 'var(--math-tangent)',
  bg = 'var(--math-canvas-bg)';
const colors = [curve, 'var(--math-secant)'];
const btn = (b: boolean) => 'btn btn-sm ' + (b ? 'is-selected' : '');
const fmt = (n: number | null) =>
  n === null ? 'undefined' : formatNum(Math.abs(n) < 1e-9 ? 0 : n, 3);
const initial = [
  { x: -2, y: -0.9 },
  { x: 2, y: 1.1 },
  { x: -0.3, y: 2.3 },
  { x: 0.7, y: -2.2 },
];
const X = (x: number) => 195 + 47 * x,
  Y = (y: number) => 168 - 47 * y;
const screen = ({ x, y }: Vec2) => ({ x: X(x), y: Y(y) });
const pair = (p: Vec2) => X(p.x) + ',' + Y(p.y);
const path = (ps: Vec2[]) => 'M' + ps.map(pair).join('L');

export function ConservativeFieldsPotentialViz() {
  const [id, setId] = useState<ConservativePresetId>('saddle-grad'),
    [puncture, setPuncture] = useState(false);
  const [handles, setHandles] = useState(initial),
    [height, setHeight] = useState(1.7);
  const [show, setShow] = useState(true),
    [scale, setScale] = useState(1),
    [back, setBack] = useState(false);
  const drag = useRef(-1);
  const [a, b, m, n] = handles,
    meta = getConservativePreset(id);
  const smooth = analyzeCompetingPaths(id, a, m, n, b);
  const loop = puncture ? puncturedLoop(height) : smooth;
  const paths = [loop.c1Points, loop.c2Points];
  const contours = useMemo(() => buildPotentialContours(id), [id]);
  const levels =
    smooth.phiA === null ? [] : buildPotentialContours(id, [smooth.phiA, smooth.phiB!]);
  const controlPoints = puncture ? [paths[0][0], paths[0][64]] : handles;
  const value2 = loop.workC2 === null ? null : back ? -loop.workC2 : loop.workC2;
  function update(i: number, q: Vec2) {
    setHandles((h) => h.map((v, k) => (i === k ? clampConservativePoint(q) : v)));
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      e.currentTarget.getScreenCTM()!.inverse(),
    );
    if (puncture) {
      if (e.type === 'pointerdown') drag.current = height + p.y / 47;
      setHeight(clamp(Math.round((drag.current - p.y / 47) * 10) / 10, 0, 2));
      return;
    }
    if (e.type === 'pointerdown')
      drag.current = handles.findIndex((q) => Math.hypot(X(q.x) - p.x, Y(q.y) - p.y) < 18);
    if (drag.current >= 0) update(drag.current, { x: (p.x - 195) / 47, y: (168 - p.y) / 47 });
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {CONSERVATIVE_PRESETS.map((q, i) => (
            <button
              key={q.id}
              className={btn(!puncture && id === q.id)}
              aria-pressed={!puncture && id === q.id}
              onClick={() => {
                setId(q.id);
                setPuncture(false);
              }}
            >
              {['Saddle', 'Radial', 'Vortex'][i]}
            </button>
          ))}
          <button
            className={btn(puncture)}
            aria-pressed={puncture}
            onClick={() => {
              setPuncture(true);
              setHeight(1.7);
              setBack(true);
            }}
          >
            Punctured plane
          </button>
        </div>
        <p>
          {puncture
            ? 'Curl is zero wherever F exists. Will the loop work stay zero as you lower the circle?'
            : meta.isConservative
              ? 'Pull 1 away from 2. Can a longer detour change the work between A and B?'
              : 'What happens to the work difference when you widen the loop?'}
        </p>
        <MathTex
          tex={
            puncture ? '\\mathbf F=\\frac{(-y,x)}{x^2+y^2},\\quad (x,y)\\ne(0,0)' : meta.fieldTex
          }
        />
        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            viewBox="0 0 390 336"
            style={{
              aspectRatio: '390 / 336',
              touchAction: 'none',
              cursor: puncture ? 'ns-resize' : 'default',
            }}
            fontSize={14}
            fill={ink}
            textAnchor="middle"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              move(e);
            }}
            onPointerMove={move}
          >
            <path d="M0 168H390M195 0V336" stroke={ink} opacity={0.25} />
            {!puncture &&
              show &&
              [contours, levels].map((ps, i) => (
                <path
                  key={i}
                  d={ps.map((s) => 'M' + pair(s.a) + 'L' + pair(s.b)).join('')}
                  stroke={i ? probe : ink}
                  strokeWidth={i ? 1.8 : 1}
                  opacity={i ? 0.7 : 0.2}
                />
              ))}
            {Array.from({ length: 99 }, (_, i) => {
              const x = ((i % 11) - 5) * 0.72,
                y = (Math.floor(i / 11) - 4) * 0.76;
              const v = puncture ? angularField(x, y) : evalConservativeField(id, x, y);
              if (!v) return null;
              const len = Math.hypot(v.x, v.y);
              if (len < 0.0001) return null;
              const p = screen({ x, y }),
                k = (scale * (9 + 10 * Math.tanh(len))) / len,
                q = { x: p.x + v.x * k, y: p.y - v.y * k },
                head = arrowHead2D(p, q, 4.5);
              return (
                <g key={i} opacity={0.46}>
                  <line x1={p.x} x2={q.x} y1={p.y} y2={q.y} stroke={ink} />
                  {head && <polygon points={head} />}
                </g>
              );
            })}
            {back && (
              <path
                d={path([...paths[0], ...paths[1].slice().reverse()]) + 'Z'}
                fill={area}
                opacity={0.14}
              />
            )}
            {paths.map((ps, i) => {
              const k = Math.round(ps.length * 0.33),
                reverse = i === 1 && back;
              const head = arrowHead2D(screen(ps[k + (reverse ? 2 : -2)]), screen(ps[k]), 15);
              return (
                <g key={i}>
                  <path
                    d={path(ps)}
                    stroke={colors[i]}
                    strokeWidth={4}
                    fill="none"
                    strokeDasharray={i ? '8 3' : undefined}
                  />
                  {head && <polygon points={head} fill={colors[i]} />}
                </g>
              );
            })}
            {controlPoints.map((p, i) => (
              <g
                key={i}
                style={{ cursor: puncture ? 'ns-resize' : 'grab' }}
                role={puncture ? undefined : 'button'}
                tabIndex={puncture ? undefined : 0}
                aria-label={'Move ' + 'AB12'[i] + ' using arrow keys'}
                onKeyDown={(e) => {
                  if (!puncture && e.key.startsWith('Arrow')) {
                    e.preventDefault();
                    update(i, {
                      x: p.x + (e.key === 'ArrowLeft' ? -0.1 : e.key === 'ArrowRight' ? 0.1 : 0),
                      y: p.y + (e.key === 'ArrowDown' ? -0.1 : e.key === 'ArrowUp' ? 0.1 : 0),
                    });
                  }
                }}
              >
                <circle
                  cx={X(p.x)}
                  cy={Y(p.y)}
                  r={12}
                  fill={bg}
                  stroke={i < 2 ? probe : colors[i - 2]}
                  strokeWidth={2}
                />
                <text x={X(p.x)} y={Y(p.y) + 5}>
                  {'AB12'[i]}
                </text>
              </g>
            ))}
            {puncture && (
              <g>
                <circle cx={195} cy={168} r={4} fill={bg} stroke={hole} strokeWidth={2} />
                <path d="M200 171L262 212" stroke={hole} strokeDasharray="4 3" />
                <text x={302} y={227} fill={hole} stroke={bg} strokeWidth={5} paintOrder="stroke">
                  Missing origin
                </text>
              </g>
            )}
          </svg>
        </div>
        {puncture ? (
          <label>
            Loop center y = {height}
            <input
              className="range-slider"
              type="range"
              min={0}
              max={2}
              step={0.1}
              value={height}
              onChange={(e) => setHeight(+e.target.value)}
            />
          </label>
        ) : (
          <p>Drag 1 and 2 to bend the routes, or move A and B. Arrow keys also work.</p>
        )}
        <div className="preset-pills">
          <button className={btn(!back)} aria-pressed={!back} onClick={() => setBack(false)}>
            Both A → B
          </button>
          <button className={btn(back)} aria-pressed={back} onClick={() => setBack(true)}>
            Return on 2
          </button>
        </div>
        <div className="math-readout-box">
          <span style={{ color: colors[0] }}>1 · A → B　{fmt(loop.workC1)}</span>
          <span style={{ color: colors[1] }}>
            2 · {back ? 'B → A' : 'A → B'}　{fmt(value2)}
          </span>
          <strong>
            {back ? 'Loop sum' : 'Work difference'}　{fmt(loop.loopCirculation)}
            {puncture && height < 1 ? ' ≈ −2π' : ''}
          </strong>
        </div>
        <div className="preset-pills">
          {puncture ? (
            ['Outside', 'On path', 'Inside'].map((s, i) => (
              <button key={i} className="btn btn-sm" onClick={() => setHeight([1.7, 1, 0][i])}>
                {s}
              </button>
            ))
          ) : (
            <>
              <button
                className="btn btn-sm"
                onClick={() => update(3, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })}
              >
                Straighten 2
              </button>
              <button className="btn btn-sm" onClick={() => setHandles(initial)}>
                Reset paths
              </button>
              {meta.isConservative && (
                <button className={btn(show)} aria-pressed={show} onClick={() => setShow(!show)}>
                  Contours
                </button>
              )}
            </>
          )}
        </div>
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">
          {puncture ? 'Can the loop shrink to a point?' : 'Two ways from A to B'}
        </h2>
        {puncture ? (
          <>
            <p>
              Drag the circle vertically. The solid upper arc is route 1. The dashed lower arc is
              route 2.
            </p>
            <div className="insight-callout">
              {height === 1
                ? 'Route 2 touches the missing origin. The field and the ordinary line integral there are undefined.'
                : height < 1
                  ? 'The field measures change of angle about the origin. One clockwise loop contributes −2π, so no single potential works on this domain.'
                  : 'This loop can shrink to a point without meeting the hole. Try moving the hole inside the loop by lowering the circle.'}
            </div>
            <p>
              A continuously differentiable field with zero curl has a potential on a simply
              connected open region. Removing the origin leaves a loop that cannot shrink around it.
            </p>
          </>
        ) : meta.isConservative ? (
          <>
            <MathTex tex={meta.potentialTex!} />
            <div className="math-readout-box">
              φ(B) − φ(A) ≈ {fmt(smooth.potentialDiff)}
              <span>
                φ(A) ≈ {fmt(smooth.phiA)} · φ(B) ≈ {fmt(smooth.phiB)}
              </span>
            </div>
            <p>
              The highlighted contours track the endpoint potentials. A detour changes the
              intermediate levels. Which levels set the total?
            </p>
            <div className="insight-callout">
              Both gradient fields have zero curl everywhere. Try the punctured plane. Does zero
              curl still settle the question?
            </div>
          </>
        ) : (
          <>
            <p>
              Curl = 2. Take route 1 out and route 2 back. A clockwise loop counts its area
              negatively.
            </p>
            <div className="math-readout-box">
              2 × signed area ≈ {fmt(2 * smooth.signedLoopArea)}
            </div>
          </>
        )}
        <label>
          Arrow scale ×{scale}
          <input
            className="range-slider"
            type="range"
            min={0.5}
            max={1.5}
            step={0.1}
            value={scale}
            onChange={(e) => setScale(+e.target.value)}
          />
        </label>
      </aside>
    </div>
  );
}
export default ConservativeFieldsPotentialViz;
