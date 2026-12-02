# Calculus Volume 3 · Section activity briefs

Use the section number to find the activity and its owning exhibit. Shared sections link to the same brief. The [main handoff](../method-choice-activities.md) describes the interaction and how to review it.

## Chapter 1 · Parametric Equations and Polar Coordinates

<a id="section-1-1"></a>

### §1.1 · Parametric Equations

Use the [shared activity for V2 §7.1](volume-2.md#section-7-1).

<a id="section-1-2"></a>

### §1.2 · Calculus of Parametric Curves

Use the [shared activity for V2 §7.2](volume-2.md#section-7-2).

<a id="section-1-3"></a>

### §1.3 · Polar Coordinates

Use the [shared activity for V2 §7.3](volume-2.md#section-7-3).

<a id="section-1-4"></a>

### §1.4 · Area and Arc Length in Polar Coordinates

Use the [shared activity for V2 §7.4](volume-2.md#section-7-4).

<a id="section-1-5"></a>

### §1.5 · Conic Sections

Use the [shared activity for V2 §7.5](volume-2.md#section-7-5).

## Chapter 2 · Vectors in Space

<a id="section-2-1"></a>

### §2.1 · Vectors in the Plane

- **First move.** A walker goes 3 units east and 4 north. To represent displacement, let the student arrange the arrows tip-to-tail or align their tails and complete a parallelogram.
- **Feedback.** Both constructions give (3,4), with length 5. The path walked has length 7. An arrow drawn between the tips of tail-aligned vectors gives a difference; show which journey that arrow represents.
- **Fresh problem.** Reverse the northward leg. Ask which changes: the resultant becomes (3,−4), while its length stays 5.

[2D Vectors: Tip-to-Tail, Parallelogram & Unit Scaling](../../src/visualizations/vectors-2d/index.tsx)

<a id="section-2-2"></a>

### §2.2 · Vectors in Three Dimensions

- **First move.** For a sphere of radius 3 centered at (1,2,3), ask whether to measure from the origin, the center, or the nearest coordinate plane to test a point.
- **Feedback.** For (1,2,6), the displacement from the center is (0,0,3). Its norm is 3, so the point is on the sphere. Draw each candidate segment from its actual starting location.
- **Fresh problem.** Use (4,6,3). The displacement has length 5, so the point is outside even though its z-coordinate matches the center's.

[3D Vectors, Coordinate Box & Sphere of Radius r](../../src/visualizations/vectors-3d/index.tsx)

<a id="section-2-3"></a>

### §2.3 · The Dot Product

- **First move.** A force (3,4) acts during a displacement (2,0). Ask students to select the force's length, its component along the displacement, or its perpendicular component to compute work.
- **Feedback.** The signed parallel component is 3, so work is 6. The vertical component contributes zero. Tilting the displacement shows the projection shrink, vanish, and change sign.
- **Fresh problem.** Reverse the displacement. Ask what happens to the force's magnitude, its projected scalar component, and the work (5, −3, −6).

[Dot Product & Orthogonal Shadow Projection](../../src/visualizations/dot-product-projection/index.tsx)

<a id="section-2-4"></a>

### §2.4 · The Cross Product

- **First move.** Give vectors (2,0,0) and (1,3,0). To measure parallelogram area, let students choose side length or perpendicular height, then select an oriented normal.
- **Feedback.** The base is 2 and the perpendicular height is 3, giving area 6. Their cross product is (0,0,6) in the displayed order. Swapping the inputs flips the arrow while preserving area.
- **Fresh problem.** Slide the second endpoint to (4,3,0). Ask why the area stays 6; the parallel component changes and perpendicular height stays 3.

[Cross Product: Oriented Area & Right-Hand Normal](../../src/visualizations/cross-product-area/index.tsx)

<a id="section-2-5"></a>

### §2.5 · Equations of Lines and Planes in Space

- **First move.** Against the plane z=1, place a line with direction (1,1,0). Ask whether checking the direction alone decides intersection, or whether a point on the line must also be tested.
- **Feedback.** Its direction is perpendicular to the normal in both cases. An anchor at (0,0,1) puts the entire line in the plane; an anchor at (0,0,2) leaves it disjoint.
- **Fresh problem.** Keep the higher anchor and change the direction to (1,1,−1). Ask for the parameter of the unique intersection (t=1) and verify (1,1,1).

[Lines, Planes & Normal Vectors in Space](../../src/visualizations/lines-planes-3d/index.tsx)

<a id="section-2-6"></a>

### §2.6 · Quadric Surfaces

- **First move.** Compare z=x²+y² and z=x²−y². Choose a cutting plane that would distinguish the surfaces before rotating the full models.
- **Feedback.** The slice y=0 is the same parabola on both. The slice x=0 bends in opposite directions; at z=1 one horizontal trace is a circle and the other a hyperbola.
- **Fresh problem.** Give x²+y²−z²=1. Ask for two horizontal cuts and a vertical cut that support the one-sheet hyperboloid classification.

[Quadric Surfaces & Trace Cross-Sections](../../src/visualizations/quadric-surfaces/index.tsx)

<a id="section-2-7"></a>

### §2.7 · Cylindrical and Spherical Coordinates

Read the [worked activity brief](../method-choice-activities.md#brief-3-2-7).

## Chapter 3 · Vector-Valued Functions

<a id="section-3-1"></a>

### §3.1 · Vector-Valued Functions and Space Curves

- **First move.** For the helix (cos t,sin t,t), choose a projection that shows its footprint and one that tells successive turns apart.
- **Feedback.** The xy projection is a circle and loses the height. The xz projection retains increasing z and distinguishes t=0 from t=2π even though their footprints coincide.
- **Fresh problem.** Use (cos t,sin t,2t). Ask which view detects the doubled pitch and how much height is gained in one turn (4π).

[Space Curves & Coordinate-Plane Shadows](../../src/visualizations/space-curves-3d/index.tsx)

<a id="section-3-2"></a>

### §3.2 · Calculus of Vector-Valued Functions

- **First move.** On r(t)=(t,t²,t³), let students place two time markers around t=1 and choose the chord, chord per unit time, or unit chord direction as the velocity estimate.
- **Feedback.** As the markers coalesce the chord shrinks, while chord divided by elapsed time approaches (1,2,3). Normalizing discards speed and retains direction.
- **Fresh problem.** Run the same path as r(2s). At s=1/2 the velocity doubles to (2,4,6) but the unit tangent at the shared point is identical.

[Calculus of Vector-Valued Functions: Secant Chord → Tangent](../../src/visualizations/vector-func-calculus/index.tsx)

<a id="section-3-3"></a>

### §3.3 · Arc Length and Curvature

- **First move.** At a point on a circle of radius 2, offer change in tangent angle per unit time or per unit arc length to measure curvature. Run the same trace at two speeds.
- **Feedback.** Doubling speed doubles the turning rate per second. Per unit length the rate stays 1/2 and the osculating circle stays fixed. Show the traversed arc used in each quotient.
- **Fresh problem.** Double the radius while keeping speed fixed. Ask which circle bends more per unit length; the new curvature is 1/4.

[Arc Length & Curvature: The Osculating Circle](../../src/visualizations/curvature-osculating/index.tsx)

<a id="section-3-4"></a>

### §3.4 · Motion in Space

- **First move.** For uniform circular motion, let students resolve acceleration along the tangent and the inward normal. Ask which component can be present while speed stays fixed.
- **Feedback.** The tangential projection is zero and the inward projection has magnitude v²/R. Pin two successive velocity arrows to show a direction change at equal lengths.
- **Fresh problem.** On the same circle let speed increase at 1 unit per second squared. Ask which component acquires magnitude 1 and which still depends on instantaneous speed and radius.

[Motion in Space: Tangential vs. Normal Acceleration](../../src/visualizations/motion-tnb-frame/index.tsx)

## Chapter 4 · Differentiation of Functions of Several Variables

<a id="section-4-1"></a>

### §4.1 · Functions of Several Variables

- **First move.** On z=x²+4y², ask students to select a horizontal slice or a vertical slice to find every ground point where the height equals 4.
- **Feedback.** A horizontal slice projects to x²+4y²=4, an ellipse. A vertical slice instead shows a height profile along a line; trace both objects on the same surface.
- **Fresh problem.** On z=x²−y² ask for the zero-height contour. The two lines y=±x meet at the origin, so a level set need not be a single closed loop.

[Surfaces z = f(x, y) & Topographic Level Curves](../../src/visualizations/multivariable-surfaces-contours/index.tsx)

<a id="section-4-2"></a>

### §4.2 · Limits and Continuity

- **First move.** For f(x,y)=xy/(x²+y²) near the origin, let students pick approach paths and decide when they have enough evidence about the limit.
- **Feedback.** Both axes give zero. The diagonal y=x gives 1/2, so two different path limits disprove a common limit. Keep matching axis results visible to show why they were insufficient.
- **Fresh problem.** For x²y/(x²+y²), offer more path sampling or a uniform bound. The magnitude is at most |y| away from the origin, which proves the limit is zero along every approach.

[2D Limits: Why Path-Dependence Breaks a Limit](../../src/visualizations/multivariable-limits-paths/index.tsx)

<a id="section-4-3"></a>

### §4.3 · Partial Derivatives

- **First move.** On f(x,y)=xy+y² at (2,1), choose the slice used to compute the rate with respect to x. Let students lock x, lock y, or move both.
- **Feedback.** Locking y=1 gives slope 1 in the x direction. Locking x=2 gives slope 4 in the y direction. Moving both mixes contributions.
- **Fresh problem.** On the same surface, find fᵧ(1,2). Ask which coordinate stays pinned and verify the slope 1+2·2=5.

[Partial Derivatives as Freeze-Frame Slope Slices](../../src/visualizations/partial-derivatives-slices/index.tsx)

<a id="section-4-4"></a>

### §4.4 · Tangent Planes and Linear Approximations

- **First move.** For z=x²+y² at (1,1), ask which local data determine a tangent plane: the point alone, one slope, or both coordinate slopes and the point.
- **Feedback.** Shift a plane through (1,1,2) while preserving just one slope; it can still tilt. Matching both slopes gives z=2+2(x−1)+2(y−1).
- **Fresh problem.** Step by (0.1,−0.1). The plane predicts zero change; the true height rises by 0.02. Ask which second-order terms the linear prediction omits.

[Tangent Planes & Linear Approximation dz vs. Δz](../../src/visualizations/tangent-plane-approx/index.tsx)

<a id="section-4-5"></a>

### §4.5 · The Chain Rule

- **First move.** On f(x,y)=xy follow (x,y)=(t,t²) at t=1. Ask which routes from t to f contribute to the total rate.
- **Feedback.** The x route gives y·x′=1 and the y route gives x·y′=2. Adding yields 3, matching the derivative of t³. Freeze either input to display the lost contribution.
- **Fresh problem.** Take (t,1/t) for t>0. Ask why both coordinates change while f stays constant; the contributions cancel at every point.

[Multivariable Chain Rule Along a Moving Path](../../src/visualizations/multivariable-chain-rule/index.tsx)

<a id="section-4-6"></a>

### §4.6 · Directional Derivatives and the Gradient

- **First move.** At (1,2) on f=x²+y², point an arrow east, along the gradient, or tangent to the contour. Choose whether its length should affect slope per unit distance.
- **Feedback.** Normalize the chosen direction. East gives 2; along (2,4) the maximal slope is √20; a perpendicular direction gives zero. Doubling the raw arrow length preserves directional slope.
- **Fresh problem.** Now ask for change per second while walking east at speed 3. The time rate becomes 6, making speed relevant to this different question.

[Directional Derivatives & Steepest Ascent (Gradient)](../../src/visualizations/directional-derivative-gradient/index.tsx)

<a id="section-4-7"></a>

### §4.7 · Maxima/Minima Problems

- **First move.** At the stationary origin compare f=x⁴+y⁴ and g=x⁴−y⁴. Ask whether the Hessian determinant or selected nearby function values settle each classification.
- **Feedback.** Both Hessians vanish there. For f every nonzero displacement has positive value, proving a strict minimum. For g the axes give opposite signs, proving a saddle.
- **Fresh problem.** Use −x⁴−y⁴. Ask what observation now establishes a strict maximum despite the same inconclusive determinant.

[Local Extrema, Saddle Points & Second Derivative Test D](../../src/visualizations/multivariable-extrema-saddle/index.tsx)

<a id="section-4-8"></a>

### §4.8 · Lagrange Multipliers

- **First move.** Maximize f=x+y on x²+y²=1. Let students move along the circle and choose between seeking zero gradient and seeking a level line tangent to the constraint.
- **Feedback.** The objective gradient (1,1) never vanishes. At ±(1/√2,1/√2) the gradients are parallel; comparing values gives maximum √2 and minimum −√2.
- **Fresh problem.** Keep the circle and maximize f=x. Ask for both candidates (±1,0) and use the objective values to distinguish them.

[Lagrange Multipliers: Tangent Contours & Collinear Gradients](../../src/visualizations/lagrange-multipliers/index.tsx)

## Chapter 5 · Multiple Integration

<a id="section-5-1"></a>

### §5.1 · Double Integrals over Rectangular Regions

Read the [worked activity brief](../method-choice-activities.md#brief-3-5-1).

<a id="section-5-2"></a>

### §5.2 · Double Integrals over General Regions

Read the [worked activity brief](../method-choice-activities.md#brief-3-5-2).

<a id="section-5-3"></a>

### §5.3 · Double Integrals in Polar Coordinates

Read the [worked activity brief](../method-choice-activities.md#brief-3-5-3).

<a id="section-5-4"></a>

### §5.4 · Triple Integrals

Read the [worked activity brief](../method-choice-activities.md#brief-3-5-4).

<a id="section-5-5"></a>

### §5.5 · Triple Integrals in Cylindrical and Spherical Coordinates

Read the [worked activity brief](../method-choice-activities.md#brief-3-5-5).

<a id="section-5-6"></a>

### §5.6 · Calculating Centers of Mass and Moments of Inertia

- **First move.** On the cube [0,1]³ compare uniform density with density ρ=2z. Ask whether equal volume slices carry equal mass and where to place the balance plane.
- **Feedback.** Both solids have mass 1. For ρ=2z, ∫₀¹ z·2z dz=2/3 puts the center at z=2/3, above the uniform center z=1/2. Draw a slice's mass and lever arm separately.
- **Fresh problem.** Use ρ=2x instead. The center moves to (2/3,1/2,1/2). Ask which coordinates can be fixed by symmetry before integrating.

[Lamina Centers of Mass & Moments of Inertia](../../src/visualizations/center-of-mass-3d/index.tsx)

<a id="section-5-7"></a>

### §5.7 · Change of Variables in Multiple Integrals

- **First move.** For the parallelogram bounded by x+y=0, x+y=2, x−y=0, x−y=2, choose transformed coordinates by selecting two boundary families.
- **Feedback.** Taking u=x+y and v=x−y gives a square [0,2]². The inverse map has signed determinant −1/2, so a unit cell maps to area 1/2 and the original region has area 2. Track three ordered corners to see the orientation flip.
- **Fresh problem.** Swap u and v. Ask which feature changes (orientation sign) and which stays the same (area scale 1/2 and total area 2).

[Change of Variables & The Jacobian Area Stretch](../../src/visualizations/jacobian-change-of-vars/index.tsx)

## Chapter 6 · Vector Calculus

<a id="section-6-1"></a>

### §6.1 · Vector Fields

- **First move.** In the field F=(−y,x), choose between advancing a particle by the arrow at its current position or following the initial arrow forever from (1,0).
- **Feedback.** The initial arrow points up. Resampling gives a trajectory tangent to the field at every point; the exact path is the unit circle since d(x²+y²)/dt=0. A straight tangent step departs from it.
- **Fresh problem.** Replace F by 2F. Ask which streamline changes shape and which particle completes a turn first; paths coincide and travel time halves.

[2D Vector Fields & Interactive Flowline Tracers](../../src/visualizations/vector-fields-flow/index.tsx)

<a id="section-6-2"></a>

### §6.2 · Line Integrals

- **First move.** Along r(t)=(t,0), 0≤t≤2, give a wire density of 3 and a constant force (1,4). Ask which integral measures mass and which measures work.
- **Feedback.** Mass uses scalar density times arc length and equals 6. Work uses the force component along the displacement and equals 2. Reverse the path to keep mass at 6 and flip work to −2.
- **Fresh problem.** Rotate the wire to run from (0,0) to (0,2), keeping force and density fixed. Ask why mass remains 6 while work becomes 8.

[Line Integrals ∫ F · dr as Cumulative Tailwind vs. Headwind](../../src/visualizations/line-integrals-work/index.tsx)

<a id="section-6-3"></a>

### §6.3 · Conservative Vector Fields

- **First move.** For F=(2x,2y), choose a route from (0,0) to (1,2) or look for a potential that would settle the work for every route.
- **Feedback.** Integrating on two routes gives supporting examples. The identity F=∇(x²+y²) proves path independence on the whole plane, giving work 5.
- **Fresh problem.** On the punctured plane try F=(−y,x)/(x²+y²). Its scalar curl vanishes there. The counterclockwise unit circle has circulation 2π, exposing why the missing origin matters to a global potential.

[Conservative Fields: Path Independence & Potential φ(B) − φ(A)](../../src/visualizations/conservative-fields-potential/index.tsx)

<a id="section-6-4"></a>

### §6.4 · Green’s Theorem

- **First move.** For F=(−y,x) around the counterclockwise unit square, choose between adding edge integrals and integrating scalar curl over the interior.
- **Feedback.** Both give circulation 2. Split the square into two and orient both boundaries positively; shared-edge contributions cancel. Reversing just one small loop makes them add instead.
- **Fresh problem.** Reverse the orientation of the outer loop. Ask for the signed result (−2) and what sign must accompany the area integral.

[Green's Theorem: Canceling Interior Loops → Boundary Circulation](../../src/visualizations/greens-theorem-circulation/index.tsx)

<a id="section-6-5"></a>

### §6.5 · Divergence and Curl

- **First move.** Place a tiny paddle wheel and a closed flux probe in F=(x,y), then in F=(−y,x). Which device detects expansion and which detects local rotation?
- **Feedback.** The first field has divergence 2 and scalar curl 0; the second has divergence 0 and scalar curl 2. Show the normal and tangential components around the probe.
- **Fresh problem.** Use F=(x,−y). Let students predict both readings (zero) even though the field stretches one direction and contracts the other.

[Divergence & Curl Interactive Probe Lab](../../src/visualizations/divergence-curl-probe/index.tsx)

<a id="section-6-6"></a>

### §6.6 · Surface Integrals

- **First move.** On a horizontal unit square with upward orientation, let students choose field magnitude or normal component to compute flux in F=(3,0,2).
- **Feedback.** The tangential part slides along the face. The signed normal component is 2, giving flux 2. Flipping the normal gives −2 with the same surface area.
- **Fresh problem.** Switch to scalar surface density 2 and turn the face over. Its mass remains 2; ask which integral uses orientation and which uses area alone.

[Surface Integrals & Oriented Flux Across 3D Surfaces](../../src/visualizations/surface-integrals-flux/index.tsx)

<a id="section-6-7"></a>

### §6.7 · Stokes’ Theorem

- **First move.** For F=(−y/2,x/2,0), put a unit circle around a flat disk and an upper hemisphere. Ask which spanning surface makes Stokes' calculation easier for the counterclockwise boundary viewed from above.
- **Feedback.** Curl is (0,0,1). The upward disk gives flux π. The outward hemisphere induces the same boundary orientation and the same flux; pin the boundary arrows while changing surfaces.
- **Fresh problem.** Reverse the line integral's direction. Ask how to orient the disk and what value to expect (−π).

[Stokes' Theorem: Morph the Dome, Keep the Boundary Fixed](../../src/visualizations/stokes-theorem-curl-loop/index.tsx)

<a id="section-6-8"></a>

### §6.8 · The Divergence Theorem

- **First move.** For F=(x,y,z) on the outward-oriented boundary of [0,1]³, choose between summing face fluxes and integrating divergence. Then remove the top face.
- **Feedback.** The closed cube gives 3 either way. Integrating divergence still gives 3 after the lid disappears, but that includes the lid's flux of 1. The five remaining faces contribute 2.
- **Fresh problem.** Remove the bottom face instead. Ask why the remaining flux happens to equal 3 (zero flux through z=0) and how closing the surface justifies that result.

[Divergence Theorem: Boundary Shell Flux = Interior Source Sum](../../src/visualizations/divergence-theorem-flux/index.tsx)

## Chapter 7 · Second-Order Differential Equations

<a id="section-7-1"></a>

### §7.1 · Second-Order Linear Equations

- **First move.** For y″−2y′+y=0, choose two candidate building blocks after the characteristic equation gives the repeated root 1.
- **Feedback.** Two copies of eᵗ supply only one independent coefficient. The pair eᵗ and t eᵗ solves the equation and can satisfy y(0)=0, y′(0)=1 with y=t eᵗ.
- **Fresh problem.** Use y″+4y=0. Ask which real pair can vary initial displacement and velocity independently (cos 2t and sin 2t).

[Second-Order Homogeneous ODEs & Characteristic Root Plane](../../src/visualizations/second-order-homogeneous/index.tsx)

<a id="section-7-2"></a>

### §7.2 · Nonhomogeneous Linear Equations

- **First move.** For y″+y=cos t, try a sine/cosine trial and then the same trial multiplied by t. Let students apply the differential operator before fitting coefficients.
- **Feedback.** The plain trial is annihilated because it is already homogeneous. Applying the operator to t sin t gives 2 cos t, so a particular solution is (t/2)sin t.
- **Fresh problem.** Change the forcing to cos 2t. Ask whether a t multiplier is needed. The plain trial −cos(2t)/3 works.

[Forced Oscillations, Beats & Resonance Blow-Up](../../src/visualizations/nonhomogeneous-resonance/index.tsx)

<a id="section-7-3"></a>

### §7.3 · Applications

- **First move.** Give a free oscillator with m=1 and k=4. Compare c=3,4,5 by letting students inspect the discriminant or count early zero crossings in a short trace.
- **Feedback.** As c increases, the sign of c²−4mk changes from negative to zero to positive. The corresponding motions are underdamped, critically damped, and overdamped. A short trace can hide a later crossing; the roots determine the regime.
- **Fresh problem.** Keep c=4 and double m. Ask which classification changes. The discriminant becomes −16, so the new oscillator is underdamped.

[Spring-Mass-Damper Lab & Phase Portrait (x, v)](../../src/visualizations/harmonic-oscillator-apps/index.tsx)

<a id="section-7-4"></a>

### §7.4 · Series Solutions of Differential Equations

- **First move.** For y″+y=0 with y(0)=1, y′(0)=0, let students align equal powers of x before matching coefficients. Offer matching equal subscripts as an alternate first move.
- **Feedback.** Differentiating twice shifts aₙ₊₂ onto xⁿ with factor (n+2)(n+1). The recurrence gives a₂=−1/2 and a₄=1/24; the odd coefficients vanish. Matching subscripts without the shift misses that chain.
- **Fresh problem.** Exchange the initial values for y(0)=0, y′(0)=1. Predict which chain survives and check the first terms x−x³/6+x⁵/120.

[Power Series Solutions of ODEs: Recurrence Lock-On](../../src/visualizations/series-solutions-ode/index.tsx)
