import { useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { MathTex } from '../../components/MathTex';
import { formatNum } from '../shared/plot';
import {
  classifyConic,
  coneAtTilt,
  conicBranches,
  conicPoint,
  convexHull,
  eccentricityFromTilt,
  nextThetaInView,
  pickTheta,
  pickTilt,
  VIEW_X,
  VIEW_Y,
  type ConicKind,
  type Point,
  type Point3,
} from './math';

// One scale and one x-axis for both views, so every point drops straight down.
const SCALE = 80;
const WIDTH = 2 * VIEW_X * SCALE;
const LOOK_DOWN = 0.36; // sine of the angle the side view looks down by
const LEVEL = Math.sqrt(1 - LOOK_DOWN ** 2);
const FLOOR_Y = 192;
const FLOOR_HALF = VIEW_Y * SCALE * LOOK_DOWN;
const FLAT_TOP = 270;
const FLAT_Y = FLAT_TOP + VIEW_Y * SCALE;
const HEIGHT = FLAT_TOP + 2 * VIEW_Y * SCALE;

const sx = (x: number) => (x + VIEW_X) * SCALE;
const inSpace = ({ x, y, z }: Point3): Point => ({
  x: sx(x),
  y: FLOOR_Y - SCALE * (y * LOOK_DOWN + z * LEVEL),
});
const onFloor = ({ x, y }: Point) => inSpace({ x, y, z: 0 });
const onFlat = ({ x, y }: Point): Point => ({ x: sx(x), y: FLAT_Y - SCALE * y });
const pointList = (points: Point[]) =>
  points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

const TURNS = Array.from({ length: 72 }, (_, i) => i * 5);
const HALVES = ['lower', 'upper'] as const;
const FILL = { lower: 0.2, upper: 0.08 };

const PRESETS: Array<{ label: string; tilt: number; theta: number }> = [
  { label: 'Circle', tilt: 0, theta: 50 },
  { label: 'Ellipse', tilt: 25, theta: 60 },
  { label: 'Parabola', tilt: 45, theta: 75 },
  { label: 'Hyperbola', tilt: 70, theta: 60 },
];

const PROMPTS = [
  {
    id: 'closing',
    title: '1. When does the ellipse stop closing?',
    description:
      'Predict the tilt first. Then tilt the cone slowly and follow A′, where its raised side (thick line) meets the plane. Keep going after A′ leaves the picture.',
    tilt: 30,
    theta: 60,
  },
  {
    id: 'egg',
    title: '2. Is this cut egg-shaped?',
    description:
      'The cone is wider on the left, so is the cut fatter there? P′ is P reflected across the dashed center line. If the cut is an egg, P′ will miss it. Drag P to test.',
    tilt: 28,
    theta: 70,
  },
  {
    id: 'fraction',
    title: '3. The gap grows. Does the fraction change?',
    description:
      'The arc copies PF onto PD and leaves a gap before the directrix. The gap grows as P moves left. Predict what the bar under the picture does, then drag P. After that, tilt the cone.',
    tilt: 25,
    theta: 60,
  },
  {
    id: 'ring',
    title: '4. Where does the directrix come from?',
    description:
      'The gray ball rests on the plane at F and touches the cone along a ring. Follow the ring’s flat plane down to the floor. Then tilt the cone down toward 11° and watch the angle at D.',
    tilt: 25,
    theta: 180,
  },
  {
    id: 'circle',
    title: '5. As e goes to 0, which length grows without limit?',
    description:
      'PF/PD = e. Choose PF or PD, then bring the tilt down to 0° and watch where the ring’s plane meets the floor.',
    tilt: 25,
    theta: 60,
  },
];

const EXPLANATION: Record<ConicKind, string> = {
  circle: 'The cone stands straight, so all its sides reach the plane at the same distance.',
  ellipse:
    'Every side of the lower half reaches the plane, so the cut closes. More tilt sends A′ further out.',
  parabola:
    'The raised side is parallel to the plane and never meets it. The cut stays open, and PF = PD at every point.',
  hyperbola:
    'The raised side now climbs away from the plane. Extended back through the tip, it meets the plane on the other side: the upper half cuts a second branch.',
};

function Label({ x, y, anchor = 'middle', color = 'var(--text-primary)', children }: {
  x: number;
  y: number;
  anchor?: 'start' | 'middle' | 'end';
  color?: string;
  children: ReactNode;
}) {
  return (
    <text
      x={x}
      y={y}
      textAnchor={anchor}
      fontSize={18}
      fontWeight={600}
      fill={color}
      stroke="var(--math-canvas-bg)"
      strokeWidth={5}
      strokeLinejoin="round"
      paintOrder="stroke"
    >
      {children}
    </text>
  );
}

type Direction = { x: number; z: number };

/** Arc between two unit directions at a point of the y = 0 section, labeled with its size. */
function AngleMark({ at, from, to, degrees, color }: {
  at: Point3;
  from: Direction;
  to: Direction;
  degrees: number;
  color: string;
}) {
  const half = (degrees * Math.PI) / 360;
  const out = (dx: number, dz: number, r: number) =>
    inSpace({ x: at.x + r * dx, y: 0, z: at.z + r * dz });
  const radius = 0.45;
  const start = out(from.x, from.z, radius);
  const end = out(to.x, to.z, radius);
  const middle = 2 * Math.cos(half);
  // A narrow angle needs its label further out to fit between the two sides.
  const label = out((from.x + to.x) / middle, (from.z + to.z) / middle, Math.max(0.72, 0.17 / Math.sin(half)));
  return (
    <>
      <path
        d={`M ${start.x} ${start.y} A ${radius * SCALE} ${radius * SCALE * LEVEL} 0 0 ${from.x * to.z > from.z * to.x ? 0 : 1} ${end.x} ${end.y}`}
        fill="none"
        stroke={color}
        strokeWidth={3}
      />
      <Label x={label.x} y={label.y + 6} color={color}>{degrees}°</Label>
    </>
  );
}

export function ConicSectionsViz() {
  const [tilt, setTilt] = useState(25);
  const [theta, setTheta] = useState(60);
  const [promptId, setPromptId] = useState('');
  const dragging = useRef<'tilt' | 'point' | null>(null);

  const e = eccentricityFromTilt(tilt);
  const kind = classifyConic(e);
  const cone = useMemo(() => coneAtTilt(tilt), [tilt]);
  const branches = useMemo(() => conicBranches(e), [e]);
  const cones = useMemo(
    () =>
      HALVES.map((half) => {
        const ends = TURNS.map((turn) => inSpace(cone.sideEnd(turn, half)));
        return { half, ends, outline: convexHull([inSpace(cone.apex), ...ends]) };
      }),
    [cone],
  );

  const changeTilt = (next: number) => {
    setTilt(next);
    setTheta(nextThetaInView(eccentricityFromTilt(next), theta, theta > 180 ? 1 : -1));
  };

  const show = (view: { tilt: number; theta: number; id?: string }) => {
    setTilt(view.tilt);
    setTheta(view.theta);
    setPromptId(view.id ?? '');
  };

  const drag = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * WIDTH;
    const py = ((event.clientY - rect.top) / rect.height) * HEIGHT;
    if (event.type === 'pointerdown') {
      event.currentTarget.setPointerCapture(event.pointerId);
      dragging.current = py < FLOOR_Y - FLOOR_HALF ? 'tilt' : 'point';
    }
    const x = px / SCALE - VIEW_X;
    if (dragging.current === 'tilt') {
      changeTilt(pickTilt(x, (FLOOR_Y - py) / (SCALE * LEVEL)));
    } else if (dragging.current === 'point') {
      const flat = py > FLOOR_Y + FLOOR_HALF;
      const y = flat ? (FLAT_Y - py) / SCALE : (FLOOR_Y - py) / (SCALE * LOOK_DOWN);
      setTheta(pickTheta(e, x, y));
    }
  };
  const endDrag = () => {
    dragging.current = null;
  };

  const point = conicPoint(e, theta);
  const pf = Math.abs(point.r);
  const directrix = e > 0 ? 1 / e : Infinity;
  const directrixInView = directrix < VIEW_X;
  const labelsLeft = sx(directrix) > WIDTH - 90;
  const besideDirectrix = {
    x: sx(directrix) + (labelsLeft ? -8 : 8),
    anchor: labelsLeft ? ('end' as const) : ('start' as const),
    color: 'var(--text-secondary)',
  };
  const towardDirectrix = point.x < directrix ? 1 : -1;
  const swungX = sx(point.x + towardDirectrix * pf);

  const apex = inSpace(cone.apex);
  const handle = inSpace({ ...cone.handle, y: 0 });
  const pSpace = onFloor(point);
  const pFlat = onFlat(point);
  // Outward from F, except where that would run off the picture.
  const pLabelLeft = Math.abs(point.x) > 3.6 ? point.x > 0 : point.x < 0;
  const focusFlat = onFlat({ x: 0, y: 0 });

  // The vertices are where the leading and raised sides meet the plane.
  const vertex = { x: 1 / (1 + e), y: 0 };
  const farVertex = { x: e === 1 ? Infinity : -1 / (1 - e), y: 0 };
  const farVertexInView = Math.abs(farVertex.x) < VIEW_X;
  const vertices = [
    { name: 'A', at: vertex, shown: true },
    { name: 'A′', at: farVertex, shown: farVertexInView },
  ];

  // The ring where the ball touches the cone, and the plane it lies in.
  const showRing = promptId === 'ring' || promptId === 'circle';
  const showTangents = promptId === 'ring';
  const { q, foot } = cone.fromPoint(point);
  const qSpace = inSpace(q);
  const footSpace = inSpace(foot);
  const ringEdge = cone.touch(0);
  const planeEnd = { x: e > 0 ? directrix : 2 * VIEW_X, z: e > 0 ? 0 : ringEdge.z };
  // The plane is drawn as far as P's foot when that lies past the ring or past the directrix.
  const [planeFrom, planeTo] = [
    showTangents && foot.x < ringEdge.x ? foot : ringEdge,
    showTangents && foot.x > planeEnd.x ? foot : planeEnd,
  ];

  // With P at A′, both right triangles that share h lie in the y = 0 section and show true angles.
  const showAngles = showTangents && theta === 180 && directrixInView;
  const slope = (tilt * Math.PI) / 180;
  const alongFloor = { x: -towardDirectrix, z: 0 };
  const alongPlane = { x: -towardDirectrix * Math.cos(slope), z: towardDirectrix * Math.sin(slope) };
  const fromQ = { x: (point.x - q.x) / pf, z: -q.z / pf };
  const squareCorner = [[0, 1], [1, 1], [1, 0]].map(([back, up]) =>
    inSpace({
      x: foot.x + 0.14 * (up * towardDirectrix * -Math.sin(slope) - back * alongPlane.x),
      y: 0,
      z: foot.z + 0.14 * (up * towardDirectrix * -Math.cos(slope) - back * alongPlane.z),
    }),
  );

  const equals = e === 0 || e === 1 ? '=' : String.raw`\approx`;
  const explanation = !showRing || (promptId === 'circle' && e > 0)
    ? EXPLANATION[kind]
    : e === 0
      ? 'The ring is level, so its plane never reaches the floor. The directrix is gone: PD is infinite, while PF is 1.'
      : `The ring’s plane meets the floor at the directrix. It leans by the cone’s tilt, so the angle at D is ${tilt}°. The cone’s side crosses it at 45°, the angle at Q. In space PQ = PF, because both are tangents from P to the ball. So P’s distance to the ring’s plane is h = PF·sin 45° = PD·sin ${tilt}°, and PF/PD = sin ${tilt}°/sin 45° = e.`;

  const center = -e / (1 - e * e);
  const showMirror = promptId === 'egg' && kind === 'ellipse';
  const mirrored = onFlat({ x: 2 * center - point.x, y: point.y });

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Conic section presets">
            {PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                className={`btn btn-sm ${kind === preset.label.toLowerCase() ? 'is-selected' : ''}`}
                onClick={() => show(preset)}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            style={{ aspectRatio: `${WIDTH} / ${HEIGHT}` }}
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            onPointerDown={drag}
            onPointerMove={drag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            role="img"
            aria-label={`A cone tilted ${tilt} degrees is cut by a level plane. Directly below, the same cut seen from above is a ${kind} with eccentricity ${formatNum(e, 2)}.`}
          >
            <defs>
              <clipPath id="conic-side"><rect width={WIDTH} height={FLOOR_Y + FLOOR_HALF} /></clipPath>
              <clipPath id="conic-flat"><rect y={FLAT_TOP} width={WIDTH} height={HEIGHT - FLAT_TOP} /></clipPath>
            </defs>

            {/* The same rectangle of plane, seen from the side and from above */}
            {[
              { y: FLOOR_Y, half: FLOOR_HALF },
              { y: FLAT_Y, half: VIEW_Y * SCALE },
            ].map(({ y, half }) => (
              <g key={y} stroke="var(--math-grid-major)">
                <rect y={y - half} width={WIDTH} height={2 * half} fill="var(--bg-subtle)" fillOpacity={0.55} />
                {[-3, -2, -1, 0, 1, 2, 3].map((x) => (
                  <line key={x} x1={sx(x)} x2={sx(x)} y1={y - half} y2={y + half} />
                ))}
                {[-2, -1, 0, 1, 2].map((v) => (
                  <line key={v} x2={WIDTH} y1={y + (v * half) / VIEW_Y} y2={y + (v * half) / VIEW_Y} />
                ))}
              </g>
            ))}

            {directrixInView && (
              <g stroke="var(--text-secondary)" strokeWidth={2} strokeDasharray="7 5">
                <line x1={sx(directrix)} x2={sx(directrix)} y1={FLOOR_Y - FLOOR_HALF} y2={FLOOR_Y + FLOOR_HALF} />
                <line x1={sx(directrix)} x2={sx(directrix)} y1={FLAT_TOP} y2={HEIGHT} />
              </g>
            )}

            {/* Side view */}
            <g clipPath="url(#conic-side)">
              {cones.map(({ half, ends, outline }) => (
                <g key={half}>
                  <polygon points={pointList(outline)} fill="var(--math-curve)" fillOpacity={FILL[half]} />
                  {ends.map((end, i) => (
                    <line
                      key={i}
                      x1={apex.x}
                      y1={apex.y}
                      x2={end.x}
                      y2={end.y}
                      stroke="var(--math-curve)"
                      strokeOpacity={FILL[half]}
                    />
                  ))}
                </g>
              ))}
              <circle
                cx={sx(0)}
                cy={inSpace({ x: 0, y: 0, z: cone.ballRadius }).y}
                r={cone.ballRadius * SCALE}
                fill="var(--text-muted)"
                fillOpacity={0.22}
                stroke="var(--text-muted)"
              />
              {HALVES.map((half) => (
                <polyline
                  key={half}
                  points={pointList(branches[half].map(onFloor))}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth={3}
                />
              ))}
              {[0, 180].map((turn) => {
                const [a, b] = HALVES.map((half) => inSpace(cone.sideEnd(turn, half)));
                return (
                  <line
                    key={turn}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke="var(--text-primary)"
                    strokeWidth={turn === 0 ? 3 : 1.5}
                  />
                );
              })}
              <line x1={apex.x} y1={apex.y} x2={pSpace.x} y2={pSpace.y} stroke="var(--text-secondary)" strokeWidth={2} />
              {showRing && (
                <g fill="none" stroke="var(--text-secondary)" strokeWidth={2}>
                  <polygon
                    points={pointList([
                      inSpace({ ...planeFrom, y: -VIEW_Y }),
                      inSpace({ ...planeFrom, y: VIEW_Y }),
                      inSpace({ ...planeTo, y: VIEW_Y }),
                      inSpace({ ...planeTo, y: -VIEW_Y }),
                    ])}
                    fill="var(--text-secondary)"
                    fillOpacity={0.14}
                    stroke="none"
                  />
                  <polyline
                    points={pointList([inSpace({ ...planeFrom, y: 0 }), inSpace({ ...planeTo, y: 0 })])}
                    strokeDasharray="7 5"
                  />
                  <polygon points={pointList(TURNS.map((turn) => inSpace(cone.touch(turn))))} strokeWidth={3} />
                  {showTangents && (
                    <>
                      {e > 0 && <line x1={pSpace.x} x2={sx(directrix)} y1={pSpace.y} y2={pSpace.y} />}
                      <line x1={pSpace.x} y1={pSpace.y} x2={footSpace.x} y2={footSpace.y} stroke="var(--text-primary)" strokeDasharray="2 4" />
                      <polyline
                        points={pointList([qSpace, pSpace, onFloor({ x: 0, y: 0 })])}
                        stroke="var(--math-secant)"
                        strokeWidth={5}
                      />
                      {showAngles && tilt < 90 && (
                        <polyline points={pointList(squareCorner)} stroke="var(--text-primary)" />
                      )}
                      <circle cx={qSpace.x} cy={qSpace.y} r={5} fill="var(--math-secant)" stroke="var(--math-handle-ring)" />
                    </>
                  )}
                </g>
              )}
            </g>

            {/* From above */}
            <g clipPath="url(#conic-flat)">
              {HALVES.map((half) => (
                <polygon
                  key={half}
                  points={pointList(branches[half].map(onFlat))}
                  fill="var(--math-curve)"
                  fillOpacity={FILL[half]}
                  stroke="var(--math-curve)"
                  strokeWidth={3}
                />
              ))}
              {e > 0 && (
                <g fill="none">
                  <line
                    x1={pFlat.x}
                    x2={sx(Math.min(directrix, VIEW_X))}
                    y1={pFlat.y}
                    y2={pFlat.y}
                    stroke="var(--text-secondary)"
                    strokeWidth={2}
                  />
                  <line x1={pFlat.x} x2={swungX} y1={pFlat.y} y2={pFlat.y} stroke="var(--math-secant)" strokeWidth={6} />
                  <path
                    d={`M ${focusFlat.x} ${focusFlat.y} A ${pf * SCALE} ${pf * SCALE} 0 0 ${point.y * towardDirectrix > 0 ? 0 : 1} ${swungX} ${pFlat.y}`}
                    stroke="var(--math-secant)"
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                  />
                </g>
              )}
              <line x1={focusFlat.x} y1={focusFlat.y} x2={pFlat.x} y2={pFlat.y} stroke="var(--math-secant)" strokeWidth={6} />
              {point.r < 0 && (
                <line
                  x1={focusFlat.x}
                  y1={focusFlat.y}
                  x2={focusFlat.x + (focusFlat.x - pFlat.x) / pf}
                  y2={focusFlat.y + (focusFlat.y - pFlat.y) / pf}
                  stroke="var(--math-tangent)"
                  strokeWidth={3}
                  strokeDasharray="6 4"
                />
              )}
              {showMirror && (
                <g stroke="var(--text-primary)" strokeWidth={1.5}>
                  <line x1={sx(center)} x2={sx(center)} y1={FLAT_TOP} y2={HEIGHT} strokeDasharray="3 5" />
                  <circle cx={mirrored.x} cy={mirrored.y} r={7} fill="var(--math-canvas-bg)" strokeWidth={2.5} />
                </g>
              )}
            </g>

            {/* Plumb lines: the same points in both views */}
            {vertices.filter((v) => v.shown).map(({ name, at }) => (
              <g key={name}>
                <line x1={sx(at.x)} x2={sx(at.x)} y1={FLOOR_Y} y2={FLAT_Y} stroke="var(--text-primary)" strokeWidth={1} strokeDasharray="2 5" />
                <circle cx={sx(at.x)} cy={FLOOR_Y} r={4.5} fill="var(--text-primary)" />
                <circle cx={sx(at.x)} cy={FLAT_Y} r={4.5} fill="var(--text-primary)" />
                <Label x={sx(at.x) + (at.x < 0 ? -8 : 8)} y={FLAT_Y + 21} anchor={at.x < 0 ? 'end' : 'start'}>{name}</Label>
              </g>
            ))}
            <line x1={pSpace.x} x2={pFlat.x} y1={pSpace.y} y2={pFlat.y} stroke="var(--math-parameter)" strokeWidth={2} strokeDasharray="5 4" />
            <circle cx={sx(0)} cy={FLOOR_Y} r={5} fill="var(--math-secant)" stroke="var(--math-handle-ring)" />
            <circle cx={focusFlat.x} cy={focusFlat.y} r={6} fill="var(--math-secant)" stroke="var(--math-handle-ring)" strokeWidth={2} />
            <Label x={focusFlat.x - 10} y={focusFlat.y + 21}>F</Label>

            <Label x={sx(0) - 10} y={FLOOR_Y + 21}>F</Label>
            {point.r < 0 && (
              <Label
                x={focusFlat.x + (1.2 * (focusFlat.x - pFlat.x)) / pf}
                y={focusFlat.y + (1.2 * (focusFlat.y - pFlat.y)) / pf + 6}
                color="var(--math-tangent)"
              >
                θ
              </Label>
            )}

            {directrixInView && (
              <>
                <circle cx={sx(directrix)} cy={pFlat.y} r={4.5} fill="var(--text-secondary)" />
                <Label {...besideDirectrix} y={pFlat.y + (point.y < 0 ? 22 : -8)}>D</Label>
              </>
            )}

            <circle cx={pSpace.x} cy={pSpace.y} r={7} fill="var(--math-parameter)" stroke="var(--math-handle-ring)" strokeWidth={2} style={{ cursor: 'grab' }} />
            <circle cx={pFlat.x} cy={pFlat.y} r={10} fill="var(--math-parameter)" stroke="var(--math-handle-ring)" strokeWidth={2} style={{ cursor: 'grab' }} />
            <Label x={pFlat.x} y={pFlat.y + (point.y < -0.3 ? 28 : -16)}>P</Label>
            <Label x={pSpace.x + (pLabelLeft ? -11 : 11)} y={pSpace.y + (showTangents ? 21 : -8)} anchor={pLabelLeft ? 'end' : 'start'}>P</Label>
            {showTangents && (
              <>
                <Label x={qSpace.x - 4} y={qSpace.y - 10} anchor="end">Q</Label>
                <Label x={(pSpace.x + footSpace.x) / 2 + (point.x < 0 ? -10 : 10)} y={(pSpace.y + footSpace.y) / 2 - 4} anchor={point.x < 0 ? 'end' : 'start'}>h</Label>
                {directrixInView && <Label {...besideDirectrix} y={pSpace.y + 21}>D</Label>}
                {showAngles && (
                  <>
                    <AngleMark at={q} from={fromQ} to={alongPlane} degrees={45} color="var(--text-primary)" />
                    <AngleMark at={{ x: directrix, y: 0, z: 0 }} from={alongFloor} to={alongPlane} degrees={tilt} color="var(--math-handle-p)" />
                  </>
                )}
              </>
            )}
            {showMirror && <Label x={mirrored.x} y={mirrored.y + (point.y < -0.3 ? 28 : -16)}>P′</Label>}

            <line x1={apex.x} y1={apex.y} x2={handle.x} y2={handle.y} stroke="var(--math-handle-p)" strokeWidth={4} />
            <circle cx={handle.x} cy={handle.y} r={12} fill="var(--math-handle-p)" stroke="var(--math-handle-ring)" strokeWidth={2.5} style={{ cursor: 'grab' }} />
            <Label x={handle.x + 18} y={handle.y + 6} anchor="start">tilt {tilt}°</Label>

            <Label x={10} y={22} anchor="start" color="var(--text-secondary)">From the side</Label>
            <Label x={10} y={FLAT_TOP + 22} anchor="start" color="var(--text-secondary)">From above</Label>
            {!farVertexInView && (
              <Label x={kind === 'hyperbola' ? WIDTH - 10 : 10} y={FLOOR_Y + FLOOR_HALF - 8} anchor={kind === 'hyperbola' ? 'end' : 'start'}>
                {e === 1 ? 'no A′: the raised side is level' : farVertex.x < 0 ? `← A′ at x = ${formatNum(farVertex.x, 1)}` : `A′ at x = ${formatNum(farVertex.x, 1)} →`}
              </Label>
            )}
            <Label
              {...(directrixInView ? besideDirectrix : { ...besideDirectrix, x: WIDTH - 10, anchor: 'end' })}
              y={point.y < -1.3 ? FLAT_TOP + 22 : HEIGHT - 10}
            >
              {directrixInView ? 'directrix' : e === 0 ? 'directrix infinitely far →' : `directrix at x = ${formatNum(directrix, 1)} →`}
            </Label>
          </svg>
        </div>

        <div className="control-field" style={{ marginTop: 12 }}>
          <div className="control-label-row">
            <span>PF as a fraction of PD</span>
            <span className="mono-val">
              {e === 0 ? 'PF = 1, PD infinite' : `${formatNum(pf, 2)} / ${formatNum(pf / e, 2)} ${e === 1 ? '=' : '≈'} ${formatNum(e, 2)}`}
            </span>
          </div>
          {/* PD always has the same width, which leaves room for the largest e, √2. */}
          <svg width="100%" height={18} aria-hidden="true">
            <rect y={3} width={`${100 / Math.SQRT2}%`} height={12} fill="var(--bg-subtle)" />
            <rect y={3} width={`${(100 * e) / Math.SQRT2}%`} height={12} fill="var(--math-secant)" />
            <rect x={1} y={1} width={`${100 / Math.SQRT2}%`} height={16} fill="none" stroke="var(--text-secondary)" strokeWidth={2} strokeDasharray={e === 0 ? '7 5' : undefined} />
          </svg>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Cone tilt</span>
              <span className="mono-val">{tilt}°</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={90}
              value={tilt}
              aria-valuetext={`${tilt} degrees, ${kind}`}
              onChange={(event) => changeTilt(Number(event.target.value))}
            />
          </label>
          <label className="control-field">
            <div className="control-label-row">
              <span>Move P: direction θ from F</span>
              <span className="mono-val">{Math.round(theta)}°</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={360}
              value={theta}
              aria-valuetext={`${Math.round(theta)} degrees${point.r < 0 ? ', P is in the opposite direction' : ''}`}
              onChange={(event) => {
                const next = Number(event.target.value);
                setTheta(nextThetaInView(e, next, next < theta ? -1 : 1));
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">One cone, one plane, four curves</h2>
        </div>

        <div className="insight-callout">{explanation}</div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Eccentricity</span>
            <MathTex tex={String.raw`e = \frac{\sin ${tilt}^\circ}{\sin 45^\circ} ${equals} ${formatNum(e, 2)}`} />
          </div>
          <div className="readout-row">
            <span>r at θ = {Math.round(theta)}°</span>
            <MathTex tex={String.raw`r = \frac{1}{1 + e\cos\theta} ${e === 0 ? '=' : String.raw`\approx`} ${formatNum(point.r, 2)}`} />
          </div>
          {point.r < 0 && (
            <span style={{ color: 'var(--math-tangent)' }}>r is negative, so P is opposite the direction θ.</span>
          )}
        </div>

        <div className="prompt-list">
          {PROMPTS.map((prompt) => (
            <button
              key={prompt.id}
              type="button"
              className={`prompt-card ${promptId === prompt.id ? 'is-active' : ''}`}
              onClick={() => show(prompt)}
            >
              <span className="prompt-title">{prompt.title}</span>
              <span className="prompt-desc">{prompt.description}</span>
            </button>
          ))}
        </div>

        <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
          Tilt a flashlight over a floor and its bright patch changes the same way. Textbooks usually
          keep the cone upright and tilt the plane, but only the angle between them matters.
        </p>
      </aside>
    </div>
  );
}

export default ConicSectionsViz;
