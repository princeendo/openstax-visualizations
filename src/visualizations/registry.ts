import { lazy } from 'react';
import type { VisualizationMeta } from './types';

export const VISUALIZATION_REGISTRY: Record<string, VisualizationMeta> = {
  'function-domain-range': {
    id: 'function-domain-range',
    title: 'Domain, Range & Vertical Line Test',
    subtitle:
      'Drag x along the domain to project its output shadow onto the y-axis, and sweep the vertical line test across curves vs. a circle.',
    component: lazy(() => import('./function-domain-range')),
  },
  'function-transformations': {
    id: 'function-transformations',
    title: 'Graph Transformations Lab',
    subtitle:
      'Drag the anchor vertex (h, k) directly on the plane and tune stretches a, b to feel why horizontal shifts go opposite the sign.',
    component: lazy(() => import('./function-transformations')),
  },
  'function-families': {
    id: 'function-families',
    title: 'Polynomial Roots & Function Families',
    subtitle:
      'Drag roots r₁, r₂, r₃ along the x-axis to sculpt a cubic polynomial, or race linear, quadratic, and radical growth.',
    component: lazy(() => import('./function-families')),
  },
  'unit-circle-trig': {
    id: 'unit-circle-trig',
    title: 'Unit Circle → Sine & Cosine Unroller',
    subtitle:
      'Drag around the unit circle to watch height sin(θ) and width cos(θ) unroll into waves simultaneously.',
    component: lazy(() => import('./unit-circle-trig')),
  },
  'inverse-reflection': {
    id: 'inverse-reflection',
    title: 'Inverse Mirror Across y = x & Domain Restriction',
    subtitle:
      'Drag P = (a, b) along f and watch its mirror Q = (b, a) trace f⁻¹ across y = x—and see why x² needs x ≥ 0.',
    component: lazy(() => import('./inverse-reflection')),
  },
  'exp-log-duality': {
    id: 'exp-log-duality',
    title: 'Exponential & Logarithm Mirror',
    subtitle:
      'Pivot the base b to watch bˣ and log_b(x) hinge across y = x—and discover what happens at b = e.',
    component: lazy(() => import('./exp-log-duality')),
  },
  'secant-to-tangent': {
    id: 'secant-to-tangent',
    title: 'Secant → Tangent & Local Linearity',
    subtitle:
      'Drag Q toward P to turn an average rate of change into an instantaneous slope, then zoom in to see smooth curves flatten into lines.',
    component: lazy(() => import('./secantToTangent/SecantToTangentViz')),
  },
  'limit-explorer': {
    id: 'limit-explorer',
    title: 'Two-Sided Approach & Discontinuity Lab',
    subtitle:
      'Approach x = a from left and right simultaneously—and move the dot f(a) to see why the limit does not care where the dot sits.',
    component: lazy(() => import('./limit-explorer')),
  },
  'squeeze-theorem': {
    id: 'squeeze-theorem',
    title: 'Squeeze Theorem Envelope',
    subtitle:
      'Zoom in as x → 0 on x² sin(1/x) pinched between −x² and +x², and compare with an unsqueezed wave.',
    component: lazy(() => import('./squeeze-theorem')),
  },
  'continuity-ivt': {
    id: 'continuity-ivt',
    title: 'Continuity & Intermediate Value Theorem',
    subtitle:
      'Drag target height L between f(a) and f(b) to hunt for c—then break continuity to watch c vanish.',
    component: lazy(() => import('./continuity-ivt')),
  },
  'epsilon-delta-game': {
    id: 'epsilon-delta-game',
    title: 'The ε–δ Corridor Challenge',
    subtitle:
      'Shrink the horizontal ε target band around L and tighten δ around a until every point in the δ-window stays inside the ε-corridor.',
    component: lazy(() => import('./epsilon-delta-game')),
  },
  'derivative-grapher': {
    id: 'derivative-grapher',
    title: "Watch f'(x) Draw Itself",
    subtitle:
      "Slide along f(x) on top and watch its tangent slope plot f'(x) live underneath—linking peaks and valleys to zeros.",
    component: lazy(() => import('./derivative-grapher')),
  },
  'product-rule-geometry': {
    id: 'product-rule-geometry',
    title: 'Geometric Product Rule Box',
    subtitle:
      "See (uv)' visually as two growing edge strips u·Δv + v·Δu while the corner Δu·Δv vanishes as Δx → 0.",
    component: lazy(() => import('./product-rule-geometry')),
  },
  'position-velocity-accel': {
    id: 'position-velocity-accel',
    title: 'Motion Lab: Position, Velocity & Acceleration',
    subtitle:
      'Watch a particle move along a 1D track while s(t), v(t), and a(t) explain when it speeds up vs. slows down.',
    component: lazy(() => import('./position-velocity-accel')),
  },
  'trig-derivative-compass': {
    id: 'trig-derivative-compass',
    title: 'Unit-Circle Velocity & Trig Derivatives',
    subtitle:
      "Spin around the unit circle and see why the tangent velocity vector (−sin θ, cos θ) makes (sin θ)' = cos θ.",
    component: lazy(() => import('./trig-derivative-compass')),
  },
  'chain-rule-gears': {
    id: 'chain-rule-gears',
    title: 'Chain Rule Stretch Multiplier',
    subtitle:
      "Watch a small Δx step stretch by g'(x) into Δu on the middle line, then stretch again by f'(u) into Δy.",
    component: lazy(() => import('./chain-rule-gears')),
  },
  'inverse-derivative-reciprocal': {
    id: 'inverse-derivative-reciprocal',
    title: "Mirrored Slopes: (f⁻¹)'(b) = 1 / f'(a)",
    subtitle:
      "Drag P = (a, b) along f and watch the tangent's rise/run triangle flip across y = x into run/rise at Q = (b, a).",
    component: lazy(() => import('./inverse-derivative-reciprocal')),
  },
  'implicit-curves': {
    id: 'implicit-curves',
    title: 'Implicit Curve Tangent Explorer',
    subtitle:
      'Slide around closed loops like x² + y² = 4 and the Folium of Descartes without solving for y = f(x).',
    component: lazy(() => import('./implicit-curves')),
  },
  'exp-self-derivative': {
    id: 'exp-self-derivative',
    title: 'Why eˣ Is Its Own Derivative',
    subtitle:
      'Slide the base b of bˣ and watch the derivative curve (ln b)·bˣ snap onto bˣ at b = e—plus inspect d/dx[ln x] = 1/x.',
    component: lazy(() => import('./exp-self-derivative')),
  },
  'riemann-sums': {
    id: 'riemann-sums',
    title: 'Riemann Sums & Signed Area',
    subtitle:
      'Drag integration bounds a and b, switch Left/Right/Midpoint/Trapezoid rules, and watch chunky bars converge to the true integral.',
    component: lazy(() => import('./riemann-sums')),
  },
  'related-rates': {
    id: 'related-rates',
    title: 'Related Rates: Sliding Ladder & Conical Tank',
    subtitle:
      'Drag the base of a leaning ladder or the water height in a cone and watch coupled rates diverge nonlinearly.',
    component: lazy(() => import('./related-rates')),
  },
  'linear-approximation': {
    id: 'linear-approximation',
    title: 'Linear Approximation & Differentials',
    subtitle:
      "Compare exact curve rise Δy against tangent-line differential dy = f'(a)·dx, and watch error shrink quadratically.",
    component: lazy(() => import('./linear-approximation')),
  },
  'maxima-minima': {
    id: 'maxima-minima',
    title: 'Critical Points & Extreme Value Theorem',
    subtitle:
      'Drag closed endpoints [a, b] to watch absolute extrema jump between critical points and endpoints—or open the interval to break EVT.',
    component: lazy(() => import('./maxima-minima')),
  },
  'mean-value-theorem': {
    id: 'mean-value-theorem',
    title: 'Mean Value Theorem: Parallel Tangent Hunter',
    subtitle:
      'Drag endpoints a and b to tilt the average-rate chord, then slide a tangent probe until it turns parallel—or break it with a corner.',
    component: lazy(() => import('./mean-value-theorem')),
  },
  'graph-shape-concavity': {
    id: 'graph-shape-concavity',
    title: 'First & Second Derivative Shape Lab',
    subtitle:
      'Color-code a curve by slope sign and concavity, and watch the tangent line sit below concave-up bowls and above concave-down arches.',
    component: lazy(() => import('./graph-shape-concavity')),
  },
  'limits-infinity-asymptotes': {
    id: 'limits-infinity-asymptotes',
    title: 'Limits at Infinity & Asymptotes',
    subtitle:
      'Zoom out horizontally from x = ±6 to ±60 to watch noisy low-degree terms fade away and the end-behavior lock onto its asymptote.',
    component: lazy(() => import('./limits-infinity-asymptotes')),
  },
  'applied-optimization': {
    id: 'applied-optimization',
    title: 'Applied Optimization Workshop',
    subtitle:
      "Reshape a physical box, river fence, or inscribed rectangle on the left while riding the objective curve to its flat peak f'(x) = 0 on the right.",
    component: lazy(() => import('./applied-optimization')),
  },
  'lhopitals-rule': {
    id: 'lhopitals-rule',
    title: 'L’Hôpital’s Rule: Local Ratio Zoom',
    subtitle:
      "Zoom 1× to 30× into a 0/0 point to watch numerator f(x) and denominator g(x) straighten into tangent lines with ratio f'(a)/g'(a).",
    component: lazy(() => import('./lhopitals-rule')),
  },
  'newtons-method': {
    id: 'newtons-method',
    title: 'Newton’s Method Tangent Cobweb',
    subtitle:
      'Drag starting guess x₀ along the x-axis and step down tangent slides toward a root—or land near a flat peak to watch it fly away.',
    component: lazy(() => import('./newtons-method')),
  },
  'antiderivatives-family': {
    id: 'antiderivatives-family',
    title: 'Antiderivative Family (+C) & Slope Field',
    subtitle:
      'Drag initial point (x₀, y₀) through the slope field of f(x) to select one unique antiderivative curve F(x) + C out of the parallel family.',
    component: lazy(() => import('./antiderivatives-family')),
  },
  'definite-integral-signed': {
    id: 'definite-integral-signed',
    title: 'Signed Area & Definite Integral Properties',
    subtitle:
      'Drag bounds a, b (even swapping b < a!) and split point c across positive and negative lobes to feel signed cancellation and additivity.',
    component: lazy(() => import('./definite-integral-signed')),
  },
  'ftc-accumulation': {
    id: 'ftc-accumulation',
    title: "Fundamental Theorem of Calculus: A'(x) = f(x)",
    subtitle:
      'Drag the upper limit x on f(t) above while watching the thin area sliver dA = f(x)·dx drive the slope of A(x) = ∫ₐˣ f(t) dt below.',
    component: lazy(() => import('./ftc-accumulation')),
  },
  'net-change-theorem': {
    id: 'net-change-theorem',
    title: 'Net Displacement vs. Total Distance',
    subtitle:
      'Watch positive and negative velocity areas cancel into net displacement while |v(t)| folds negative lobes upward for total distance.',
    component: lazy(() => import('./net-change-theorem')),
  },
  'u-substitution-stretch': {
    id: 'u-substitution-stretch',
    title: 'u-Substitution Area Warp',
    subtitle:
      "See how u = g(x) stretches and flips the domain horizontally while 1/g'(x) rescales the height so the shaded area stays identical.",
    component: lazy(() => import('./u-substitution-stretch')),
  },
  'exp-log-integrals': {
    id: 'exp-log-integrals',
    title: 'Area Under 1/t & Exponential Accumulation',
    subtitle:
      'Sweep x from 1 rightward (or backward toward 0!) on 1/t to watch signed area trace ln(x)—and compare with e^{kx} area.',
    component: lazy(() => import('./exp-log-integrals')),
  },
  'inverse-trig-integrals': {
    id: 'inverse-trig-integrals',
    title: 'Geometry of Arcsine & Arctangent Integrals',
    subtitle:
      'Drag x along 1/√(1−t²) or 1/(1+t²) and watch the shaded area match an exact geometric angle θ in radians.',
    component: lazy(() => import('./inverse-trig-integrals')),
  },
  'areas-between-curves': {
    id: 'areas-between-curves',
    title: 'Areas Between Intersecting Curves',
    subtitle:
      'Drag bounds a and b across crossing curves and slide a representative vertical slice (y_top − y_bot)·dx to see why crossings split the integral.',
    component: lazy(() => import('./areas-between-curves')),
  },
  'volumes-slicing-disks': {
    id: 'volumes-slicing-disks',
    title: 'Volumes by Slicing: Disks, Washers & Cross-Sections',
    subtitle:
      'Scrub the slice position x along a solid of revolution to pull out a single 2.5D disk, washer, or square cross-section.',
    component: lazy(() => import('./volumes-slicing-disks')),
  },
  'cylindrical-shells': {
    id: 'cylindrical-shells',
    title: 'Cylindrical Shells: Unroll a Shell!',
    subtitle:
      'Slide radius x and peel open a cylindrical shell 0% → 100% into a flat rectangular slab of volume 2πx · f(x) · dx.',
    component: lazy(() => import('./cylindrical-shells')),
  },
  'arc-length-polygonal': {
    id: 'arc-length-polygonal',
    title: 'Arc Length Polygonal Unbender',
    subtitle:
      'Increase segment count n from 2 to 40 to watch straight chords hug the curve—and unbend total length onto a straight comparison ruler.',
    component: lazy(() => import('./arc-length-polygonal')),
  },
  'surface-area-frustums': {
    id: 'surface-area-frustums',
    title: 'Surface Area of Revolution: Frustum Bands',
    subtitle:
      "Compare tapered conical frustums (slant factor √(1 + f'²)) against flat cylinder rings to see why slant width matters even as n → ∞.",
    component: lazy(() => import('./surface-area-frustums')),
  },
  'physical-work-force': {
    id: 'physical-work-force',
    title: 'Work & Variable Force: Springs and Pumping',
    subtitle:
      "Stretch a Hooke's Law spring or slice a water tank / hanging chain to feel why work is the integral of variable force or slice lift.",
    component: lazy(() => import('./physical-work-force')),
  },
  'moments-center-of-mass': {
    id: 'moments-center-of-mass',
    title: 'Center of Mass & Balance Fulcrum',
    subtitle:
      'Slide the triangular fulcrum beneath a 2D lamina until left and right torques cancel and the balance beam snaps level.',
    component: lazy(() => import('./moments-center-of-mass')),
  },
  'log-integral-definition': {
    id: 'log-integral-definition',
    title: 'Area Proof of ln(ab) = ln a + ln b',
    subtitle:
      'Drag a and b on 1/t and watch the shaded region on [a, ab] stretch horizontally by a while squishing vertically by 1/a—preserving exact area ln b.',
    component: lazy(() => import('./log-integral-definition')),
  },
  'exponential-growth-decay': {
    id: 'exponential-growth-decay',
    title: 'Exponential Growth, Half-Life & Newton Cooling',
    subtitle:
      'Adjust rate k and ambient temperature Tₐ to see equal time steps multiply by equal factors—giving constant doubling time or half-life.',
    component: lazy(() => import('./exponential-growth-decay')),
  },
  'hyperbolic-functions': {
    id: 'hyperbolic-functions',
    title: 'Hyperbolic Functions & The Unit Hyperbola',
    subtitle:
      'Slide parameter t along x² − y² = 1 to sweep a hyperbolic sector of area t/2—and peel cosh(t) into its hanging catenary components.',
    component: lazy(() => import('./hyperbolic-functions')),
  },
};

export function getVisualization(id: string | undefined): VisualizationMeta | undefined {
  if (!id) return undefined;
  return VISUALIZATION_REGISTRY[id];
}

export function getVisualizations(ids: string[] | undefined): VisualizationMeta[] {
  if (!ids || ids.length === 0) return [];
  return ids
    .map((id) => VISUALIZATION_REGISTRY[id])
    .filter((item): item is VisualizationMeta => Boolean(item));
}
