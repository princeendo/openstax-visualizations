# Calculus Volume 1 · Section activity briefs

Use the section number to find the activity and its owning exhibit. Shared sections link to the same brief. The [main handoff](../method-choice-activities.md) describes the interaction and how to review it.

## Chapter 1 · Functions and Graphs

<a id="section-1-1"></a>

### §1.1 · Review of Functions

- **First move.** Place a vertical or horizontal probe on the circle x²+y²=4. Which probe checks whether each input x has one output?
- **Feedback.** At x=0 the vertical probe reaches both −2 and 2. A horizontal probe asks a different question, whether a given y determines x. Let students remove the lower semicircle and repeat.
- **Fresh problem.** Translate the retained graph two units right in the transformations exhibit. Ask for the new input interval $[0,4]$ and whether the vertical-line test still passes.

[Domain, Range & Vertical Line Test](../../src/visualizations/function-domain-range/index.tsx) · [Graph Transformations Lab](../../src/visualizations/function-transformations/index.tsx)

<a id="section-1-2"></a>

### §1.2 · Basic Classes of Functions

- **First move.** A quantity reads 2, 6, 18 at three equally spaced times. Ask the student to display successive differences or successive ratios and choose a simple model to try.
- **Feedback.** The differences 4 and 12 change, while both ratios are 3. An exponential model predicts 54 next. Reveal a fourth measurement as a check; three samples alone do not determine the generating rule.
- **Fresh problem.** Give 2, 6, 10, 14 instead. Ask which operation now exposes a constant and what the linear model predicts next (18).

[Polynomial Roots & Function Families](../../src/visualizations/function-families/index.tsx)

<a id="section-1-3"></a>

### §1.3 · Trigonometric Functions

- **First move.** A point goes counterclockwise around the unit circle starting at (1,0). To record its height, let the student project onto either axis and unroll the trace.
- **Feedback.** The vertical coordinate starts at zero and rises to 1 after a quarter turn. Choosing the horizontal coordinate gives the equally meaningful cosine trace, starting at 1.
- **Fresh problem.** Start at the top of the circle instead. Ask for the initial height and its value a quarter turn later (1, then 0) before unrolling.

[Unit Circle → Sine & Cosine Unroller](../../src/visualizations/unit-circle-trig/index.tsx)

<a id="section-1-4"></a>

### §1.4 · Inverse Functions

- **First move.** Reflect the parabola y=x² across y=x. Let the learner keep the left half, the right half, or both before asking for the inverse value at 4.
- **Feedback.** Keeping the right half gives 2 and the left gives −2. Keeping both lets one inverse input point to two outputs. Pin the selected original point and its reflection.
- **Fresh problem.** Give y=(x−1)² restricted to x≤1. Ask for the preimage of 9 and for the branch choice that gives −2.

[Inverse Mirror Across y = x & Domain Restriction](../../src/visualizations/inverse-reflection/index.tsx)

<a id="section-1-5"></a>

### §1.5 · Exponential and Logarithmic Functions

- **First move.** A quantity follows y=2ˣ. Given output 8, let students move a horizontal or vertical ruler to find the unknown.
- **Feedback.** Moving horizontally from y=8 finds x=3. Reflecting (3,8) gives (8,3) on the log graph. A vertical probe at x=8 answers a different question and yields 256.
- **Fresh problem.** Switch to base 1/2. Ask where an output of 4 lands (x=−2) and why moving left increases the output.

[Exponential & Logarithm Mirror](../../src/visualizations/exp-log-duality/index.tsx)

## Chapter 2 · Limits

<a id="section-2-1"></a>

### §2.1 · A Preview of Calculus

- **First move.** Give a speed graph v(t)=2t. Offer two jobs: estimate acceleration at t=2 or distance traveled from 0 to 2. Let students place a secant or a strip.
- **Feedback.** The secant reads change in speed per second (2); strips accumulate speed times seconds (4 distance units). Move the same time marker between the two exhibits and keep units visible.
- **Fresh problem.** Use constant speed 3 for two seconds. Ask which tool gives zero and which gives 6, with a reason for each.

[Secant → Tangent & Local Linearity](../../src/visualizations/secantToTangent/SecantToTangentViz.tsx) · [Riemann Sums & Signed Area](../../src/visualizations/riemann-sums/index.tsx)

<a id="section-2-2"></a>

### §2.2 · The Limit of a Function

- **First move.** On y=x+1 with a hole at x=2 and a filled point at (2,7), choose samples at the point, just left, or just right to investigate the limit.
- **Feedback.** The two approaches tend to 3; the single sample returns 7. Move only the filled point and retain both trails so the student can test which evidence changes.
- **Fresh problem.** Replace the right branch by y=x+2. Ask whether any placement of the filled point can reconcile the one-sided limits (3 and 4).

[Two-Sided Approach & Discontinuity Lab](../../src/visualizations/limit-explorer/index.tsx)

<a id="section-2-3"></a>

### §2.3 · The Limit Laws

- **First move.** At x→1 give (x²−1)/(x−1). Offer substitution, factoring, and bounding as first moves. Show the next line from the selected operation.
- **Feedback.** Substitution gives 0/0 and the quotient law needs a nonzero denominator limit. Canceling x−1 on the punctured neighborhood gives x+1 and limit 2.
- **Fresh problem.** At x→0 use x² sin(1/x). Ask the student to select two bounds; −x² and x² both approach zero even though the sine factor has no limit.

[Squeeze Theorem Envelope](../../src/visualizations/squeeze-theorem/index.tsx)

<a id="section-2-4"></a>

### §2.4 · Continuity

- **First move.** Bracket zero on [−1,1] with a graph whose endpoint values have opposite signs. Let the student choose which extra evidence would guarantee a root.
- **Feedback.** A continuous segment joining (−1,−1) to (1,1) crosses zero. Toggle a jump from −1 to 1 at the origin with no zero value; the endpoint evidence survives while the guarantee disappears.
- **Fresh problem.** Give f(x)=x² on [−1,1]. Ask whether equal positive endpoint values rule out a root. The vertex supplies one even though the sign-change argument gives no guarantee.

[Continuity & Intermediate Value Theorem](../../src/visualizations/continuity-ivt/index.tsx)

<a id="section-2-5"></a>

### §2.5 · The Precise Definition of a Limit

- **First move.** For f(x)=2x near x=1, give an output tolerance ε=0.2. Let students choose δ and drag a probe anywhere inside their input window.
- **Feedback.** The output deviation is 2|x−1|. A half-width of 0.1 works throughout the open window; 0.2 admits x=1.15, which misses the target band. Allow every smaller positive δ.
- **Fresh problem.** Change the slope to −4 with the same ε. Ask for a working window (δ≤0.05, δ>0) and why the sign of the slope does not change its width.

[The ε–δ Corridor Challenge](../../src/visualizations/epsilon-delta-game/index.tsx)

## Chapter 3 · Derivatives

<a id="section-3-1"></a>

### §3.1 · Defining the Derivative

- **First move.** At x=2 on y=x², let students move a second point from either side or put it directly on the first point. Ask which move estimates an instantaneous slope.
- **Feedback.** For nonzero step h the secant slope is 4+h. The two trails approach 4, while stepping directly to h=0 asks for division by zero.
- **Fresh problem.** Try y=|x| at 0. Let the student select both approach directions and explain why slopes −1 and 1 prevent a single derivative.

[Secant → Tangent & Local Linearity](../../src/visualizations/secantToTangent/SecantToTangentViz.tsx)

<a id="section-3-2"></a>

### §3.2 · The Derivative as a Function

- **First move.** Pin a tangent to y=x² at x=−1. Ask which number to place on the derivative graph above the same x: original height, tangent slope, or slope magnitude.
- **Feedback.** The height is 1 and the slope is −2. Repeating on both sides of zero traces y=2x; taking magnitudes would erase the descending side.
- **Fresh problem.** Trace y=x³ across zero. Have the student mark f′(0)=0 and explain why that horizontal tangent does not imply a local extremum.

[Watch f'(x) Draw Itself](../../src/visualizations/derivative-grapher/index.tsx)

<a id="section-3-3"></a>

### §3.3 · Differentiation Rules

- **First move.** Give a square whose two sides both grow from x to x+h. Let the learner select the new strips and corner needed for the area change.
- **Feedback.** Each strip contributes xh and the corner contributes h². After division by h the two strip contributions survive and the corner vanishes. Multiplying the two side derivatives alone gives 1 and misses both strips.
- **Fresh problem.** For f/g, start instead from f=(f/g)g and let the student choose which factor changes. With f=x² and g=x+1, recover (x²+2x)/(x+1)² for x≠−1.

[Geometric Product Rule Box](../../src/visualizations/product-rule-geometry/index.tsx)

<a id="section-3-4"></a>

### §3.4 · Derivatives as Rates of Change

- **First move.** Show position s(t)=(t−2)² for 0≤t≤4. At t=1 ask whether the object is moving forward, backward, or stopped, and let students measure height or slope.
- **Feedback.** Position is 1 while velocity is −2. Show the particle heading toward smaller positions; at t=2 the tangent levels and the particle reverses.
- **Fresh problem.** Use s(t)=(t−2)³. At t=2 the velocity is zero again. Compare the directions on either side to establish that this time the particle keeps moving forward.

[Motion Lab: Position, Velocity & Acceleration](../../src/visualizations/position-velocity-accel/index.tsx)

<a id="section-3-5"></a>

### §3.5 · Derivatives of Trigonometric Functions

- **First move.** Move a point counterclockwise around the unit circle at one radian per second. At angle zero let students choose which component of its velocity gives the rate of change of sine.
- **Feedback.** The upward tangent is (0,1). Its vertical component gives the rate of change of height; the horizontal component gives the rate of change of cosine. Repeat at π/2.
- **Fresh problem.** Double the angular speed and return to angle zero. Ask why the height derivative with respect to time is now 2 even though the point occupies the same position.

[Unit-Circle Velocity & Trig Derivatives](../../src/visualizations/trig-derivative-compass/index.tsx)

<a id="section-3-6"></a>

### §3.6 · The Chain Rule

- **First move.** For y=sin(x²) at x=1, let the student route a small input change through a squaring step and a sine step, or add the two local slopes.
- **Feedback.** Squaring sends Δx to about 2Δx; sine multiplies that change by cos(1). Show the units cancel across the intermediate variable and the slope becomes 2 cos(1).
- **Fresh problem.** Reverse the nesting to y=(sin x)². Ask which value enters the squaring step and check the resulting derivative 2 sin(x) cos(x).

[Chain Rule Stretch Multiplier](../../src/visualizations/chain-rule-gears/index.tsx)

<a id="section-3-7"></a>

### §3.7 · Derivatives of Inverse Functions

- **First move.** On y=x³ pick the point (2,8). To find the inverse slope at input 8, let the student sample the original graph at 8 or at the matching preimage.
- **Feedback.** At x=2 the original slope is 12; reflecting its rise and run gives 1/12 at (8,2). Sampling x=8 uses the wrong point.
- **Fresh problem.** Move the pair to the origin. The original slope is zero; the inverse cube-root graph has a vertical tangent and no finite derivative there.

[Mirrored Slopes: (f⁻¹)'(b) = 1 / f'(a)](../../src/visualizations/inverse-derivative-reciprocal/index.tsx)

<a id="section-3-8"></a>

### §3.8 · Implicit Differentiation

- **First move.** On x²+y²=25 at (3,4), let students choose whether y stays fixed or changes along the circle when x moves. Trace a nearby point for each choice.
- **Feedback.** Following the circle gives 2x+2y y′=0 and slope −3/4. Holding y fixed follows a horizontal line that immediately leaves the circle.
- **Fresh problem.** Move to (5,0). Ask for the tangent direction when the slope formula divides by zero. The tangent is vertical there.

[Implicit Curve Tangent Explorer](../../src/visualizations/implicit-curves/index.tsx)

<a id="section-3-9"></a>

### §3.9 · Derivatives of Exponential and Logarithmic Functions

- **First move.** At x=0, compare y=2ˣ and y=eˣ. Let students match each tangent slope to its height or to height times a base-dependent factor.
- **Feedback.** Both heights are 1. Their slopes are ln 2 and 1. Move away from zero and show the slope-to-height ratio staying constant on each curve.
- **Fresh problem.** Use the reflected graph y=log₂ x at x=1. Ask which original slope to invert and verify 1/ln 2.

[Why eˣ Is Its Own Derivative](../../src/visualizations/exp-self-derivative/index.tsx)

## Chapter 4 · Applications of Derivatives

<a id="section-4-1"></a>

### §4.1 · Related Rates

- **First move.** A 5-unit ladder has its foot at x=3 moving outward at one unit per second. Let students choose between differentiating x²+y²=25 first and plugging in both positions first.
- **Feedback.** Differentiating while x and y still vary gives 2x x′+2y y′=0. At (3,4), the top moves at −3/4 unit per second. Substituting both positions first leaves only 25=25 and loses the rates.
- **Fresh problem.** Move the foot to x=4 at the same speed. Have the student predict a faster descent and verify y′=−4/3.

[Related Rates: Sliding Ladder & Conical Tank](../../src/visualizations/related-rates/index.tsx)

<a id="section-4-2"></a>

### §4.2 · Linear Approximations and Differentials

- **First move.** Estimate √4.1 by choosing a tangent anchor at x=4 or x=9. Draw each tangent from its anchor to the same target.
- **Feedback.** Both anchors have known values. At 4 the slope is 1/4 and the estimate is 2.025. At 9 the tangent gives 3−4.9/6, farther from the curve. Concavity makes both tangent estimates high.
- **Fresh problem.** Use √8.9. Ask which anchor now gives the better estimate and whether the tangent still lies above the graph.

[Linear Approximation & Differentials](../../src/visualizations/linear-approximation/index.tsx)

<a id="section-4-3"></a>

### §4.3 · Maxima and Minima

- **First move.** For f(x)=x² on [−1,2], let students pin candidates for absolute extrema before revealing values.
- **Feedback.** Pinning only derivative zero finds the minimum at 0. Comparing both endpoints supplies the maximum 4 at x=2. Show each candidate's height.
- **Fresh problem.** Open the right endpoint. Ask what happens to 4: it remains the supremum but is never attained. The minimum at 0 remains.

[Critical Points & Extreme Value Theorem](../../src/visualizations/maxima-minima/index.tsx)

<a id="section-4-4"></a>

### §4.4 · The Mean Value Theorem

- **First move.** For y=x² on [0,2], ask the learner to place the secant first, then hunt for an interior tangent parallel to it.
- **Feedback.** The secant slope is 2; the tangent at x=1 has the same slope. Picking an endpoint because it lies on the secant fails the interior-point requirement.
- **Fresh problem.** Switch to y=|x| on [−1,1]. The secant is horizontal but neither smooth branch has zero slope. Ask which theorem hypothesis fails at the corner.

[Mean Value Theorem: Parallel Tangent Hunter](../../src/visualizations/mean-value-theorem/index.tsx)

<a id="section-4-5"></a>

### §4.5 · Derivatives and the Shape of a Graph

- **First move.** On f(x)=x³−3x, let students select f′ or f″ to mark where the graph switches from rising to falling, and where it changes concavity.
- **Feedback.** The sign of 3x²−3 changes at −1 and 1, locating the turning points. The sign of 6x changes at 0, locating an inflection on a descending segment.
- **Fresh problem.** Give x⁴. Ask whether f″(0)=0 alone earns an inflection marker. Concavity stays upward on both sides.

[First & Second Derivative Shape Lab](../../src/visualizations/graph-shape-concavity/index.tsx)

<a id="section-4-6"></a>

### §4.6 · Limits at Infinity and Asymptotes

- **First move.** For (2x²+1)/(x²−1), choose what to inspect for end behavior and what to inspect near finite breaks.
- **Feedback.** Dividing through by x² gives a horizontal asymptote at y=2; the uncanceled denominator zeros x=±1 give vertical asymptotes. Let students zoom each region independently.
- **Fresh problem.** Try (x²−1)/(x−1). Cancel the common factor for x≠1. Mark the hole at (1,2) and the line y=x+1 followed everywhere else.

[Limits at Infinity & Asymptotes](../../src/visualizations/limits-infinity-asymptotes/index.tsx)

<a id="section-4-7"></a>

### §4.7 · Applied Optimization Problems

- **First move.** A rectangle has 20 units of fencing. Ask students to tag one expression as fixed and one to maximize, then drag a side length.
- **Feedback.** The perimeter constraint gives w=10−l. Area l(10−l) peaks at 25 for a 5-by-5 square. Maximizing perimeter here only returns the same 20 at every setting.
- **Fresh problem.** Put one side against a wall and fence three sides. Ask students to rebuild the constraint; two widths of 5 and a fenced length of 10 enclose area 50.

[Applied Optimization Workshop](../../src/visualizations/applied-optimization/index.tsx)

<a id="section-4-8"></a>

### §4.8 · L’Hôpital’s Rule

- **First move.** At x→0 present sin x / x and (1+sin x)/(1+x). Offer direct substitution and differentiating numerator and denominator separately.
- **Feedback.** The first gives 0/0 and the derivative quotient tends to 1. The second already tends to 1 by continuity. Change its constant numerator term to 2; a blind derivative quotient would still give 1 although the limit becomes 2.
- **Fresh problem.** Use (1−cos x)/x². Have the student recheck the form after each differentiation; two valid applications give 1/2.

[L’Hôpital’s Rule: Local Ratio Zoom](../../src/visualizations/lhopitals-rule/index.tsx)

<a id="section-4-9"></a>

### §4.9 · Newton’s Method

- **First move.** On f(x)=x²−2 at x₀=2, ask students to select the tangent's x-intercept or its y-intercept as the next estimate.
- **Feedback.** The root lies on the x-axis. The tangent meets it at 1.5. Plot the next point (1.5,f(1.5)) and show the residual shrinking.
- **Fresh problem.** Start at x₀=0. A horizontal tangent gives no next intercept; ask for another start and justify the change geometrically.

[Newton’s Method Tangent Cobweb](../../src/visualizations/newtons-method/index.tsx)

<a id="section-4-10"></a>

### §4.10 · Antiderivatives

- **First move.** Given f′(x)=2x and f(1)=4, let students alter the slope, vertical offset, or horizontal position of a candidate parabola.
- **Feedback.** Vertical shifts preserve all the prescribed slopes; the initial point selects x²+3. A horizontal shift changes the derivative at the same input.
- **Fresh problem.** Keep f′ and replace the condition with f(−1)=0. Ask which member survives (x²−1) before showing its graph.

[Antiderivative Family (+C) & Slope Field](../../src/visualizations/antiderivatives-family/index.tsx)

## Chapter 5 · Integration

<a id="section-5-1"></a>

### §5.1 · Approximating Areas

- **First move.** On f(x)=x² over [0,1], ask which endpoint of each strip gives a guaranteed underestimate. Let students choose the sample on four equal strips.
- **Feedback.** Left endpoints sit below this increasing curve and right endpoints above it. Refining the partition narrows the gap; pin a single original strip to see why.
- **Fresh problem.** Use f(x)=1−x² on the same interval. Ask the learner to choose the lower sum again and explain why the endpoint switches.

[Riemann Sums & Signed Area](../../src/visualizations/riemann-sums/index.tsx) · Also used in [V2 §1.1](volume-2.md#section-1-1)

<a id="section-5-2"></a>

### §5.2 · The Definite Integral

- **First move.** For f(x)=x−1 over [0,2], let students orient each strip as a signed contribution or add its geometric area.
- **Feedback.** The lobes have area 1/2 each. Signed addition gives zero; adding magnitudes gives 1. Link the chosen convention to the question being asked.
- **Fresh problem.** Reverse the bounds to integrate from 2 to 1. The graph stays above the axis there, but traversing left gives −1/2.

[Signed Area & Definite Integral Properties](../../src/visualizations/definite-integral-signed/index.tsx) · Also used in [V2 §1.2](volume-2.md#section-1-2)

<a id="section-5-3"></a>

### §5.3 · The Fundamental Theorem of Calculus

- **First move.** For $A(x)=\int_0^x(t-1)\,dt$, hide A's tangent readout. Ask whether the height of A, the height of the integrand, or the accumulated unsigned area predicts A′ at x=2.
- **Feedback.** Extend the endpoint by a small step and isolate the added strip. Its area per unit width approaches 1, the integrand's height; A(2) itself is zero.
- **Fresh problem.** Change the upper limit to 2x. At x=1 the strip grows twice as wide per input step, giving derivative 2. Let the student identify both factors.

[Fundamental Theorem of Calculus: A'(x) = f(x)](../../src/visualizations/ftc-accumulation/index.tsx) · Also used in [V2 §1.3](volume-2.md#section-1-3)

<a id="section-5-4"></a>

### §5.4 · Integration Formulas and the Net Change Theorem

- **First move.** Give v(t)=t−1 for 0≤t≤3. Ask students to mark where to split the motion and to choose signed or unsigned contributions for displacement and distance.
- **Feedback.** Split at t=1. The contributions are −1/2 and 2, so displacement is 3/2 and distance is 5/2. Put both totals beside the particle's trail.
- **Fresh problem.** Start the particle at position 10. Ask which total gives its final position (11.5) and why distance traveled stays 2.5.

[Net Displacement vs. Total Distance](../../src/visualizations/net-change-theorem/index.tsx) · Also used in [V2 §1.4](volume-2.md#section-1-4)

<a id="section-5-5"></a>

### §5.5 · Substitution

Read the [worked activity brief](../method-choice-activities.md#brief-1-5-5).

<a id="section-5-6"></a>

### §5.6 · Integrals Involving Exponential and Logarithmic Functions

- **First move.** Place e^(2x) beside 1/(2x+1) on [0,1]. Ask which expression is the exponent or denominator and which differential factor it contributes.
- **Feedback.** Both substitutions introduce a factor of 1/2. The first antiderivative is e^(2x)/2 and the second is ln(2x+1)/2 here. Differentiating each candidate reveals a missing constant.
- **Fresh problem.** Use 3/(3x−2) on [1,2]. Ask the student to match the numerator to the denominator's derivative and predict the integral ln 4.

[Area Under 1/t & Exponential Accumulation](../../src/visualizations/exp-log-integrals/index.tsx) · Also used in [V2 §1.6](volume-2.md#section-1-6)

<a id="section-5-7"></a>

### §5.7 · Integrals Resulting in Inverse Trigonometric Functions

- **First move.** Compare 1/√(4−x²) and 1/(4+x²). Ask which matches an arcsine derivative after scaling and which matches an arctangent derivative.
- **Feedback.** Set u=x/2. The first becomes du/√(1−u²); the second becomes (1/2)du/(1+u²). Retain the scaling factor on the screen.
- **Fresh problem.** Give 1/(9+x²). Ask for both the inner scale and the outside coefficient; differentiating (1/3)arctan(x/3) checks them.

[Geometry of Arcsine & Arctangent Integrals](../../src/visualizations/inverse-trig-integrals/index.tsx) · Also used in [V2 §1.7](volume-2.md#section-1-7)

## Chapter 6 · Applications of Integration

<a id="section-6-1"></a>

### §6.1 · Areas between Curves

- **First move.** Between y=x and y=x² on [0,1], let students place a vertical or horizontal strip and mark its endpoints.
- **Feedback.** A vertical strip has height x−x². A horizontal strip spans y to √y. Both cover the region once and give area 1/6; reversing endpoints produces signed negative width.
- **Fresh problem.** Compare x and x³ on [−1,1]. Ask where a vertical top-minus-bottom setup must switch order (at zero) to measure both lobes.

[Areas Between Intersecting Curves](../../src/visualizations/areas-between-curves/index.tsx) · Also used in [V2 §2.1](volume-2.md#section-2-1)

<a id="section-6-2"></a>

### §6.2 · Determining Volumes by Slicing

Read the [worked activity brief](../method-choice-activities.md#brief-1-6-2).

<a id="section-6-3"></a>

### §6.3 · Volumes of Revolution: Cylindrical Shells

Read the [worked activity brief](../method-choice-activities.md#brief-1-6-3).

<a id="section-6-4"></a>

### §6.4 · Arc Length of a Curve and Surface Area

- **First move.** For y=x on [0,1], offer the horizontal step, vertical step, and slanted chord. Which length contributes to the curve, and which length becomes the slant of a band rotated about the x-axis?
- **Feedback.** The chord length is √2 times the horizontal step. The line has length √2; rotating it gives a cone with lateral area π√2. Using dx alone misses the slant in both exhibits.
- **Fresh problem.** Try a horizontal segment y=2 on [0,3]. Ask why the horizontal step now works. Its length is 3 and its lateral area is 12π.

[Arc Length Polygonal Unbender](../../src/visualizations/arc-length-polygonal/index.tsx) · [Surface Area of Revolution: Frustum Bands](../../src/visualizations/surface-area-frustums/index.tsx) · Also used in [V2 §2.4](volume-2.md#section-2-4)

<a id="section-6-5"></a>

### §6.5 · Physical Applications

- **First move.** Water fills a vertical cylindrical tank of height 3. To pump it to the rim, pick a horizontal layer at height y and mark its lifting distance.
- **Feedback.** The layer travels 3−y. Using y would assign the greatest work to water already at the outlet. Weight density times layer volume times the selected distance gives differential work.
- **Fresh problem.** Raise the outlet by 1. Ask which factor changes: each layer travels one extra unit, so the extra work equals total water weight times that distance.

[Work & Variable Force: Springs and Pumping](../../src/visualizations/physical-work-force/index.tsx) · Also used in [V2 §2.5](volume-2.md#section-2-5)

<a id="section-6-6"></a>

### §6.6 · Moments and Centers of Mass

- **First move.** Place a mass of 1 at x=0 and a mass of 3 at x=4. Ask whether balancing calls for a midpoint or a point of equal opposing torque.
- **Feedback.** At x=2 the torques differ. At x=3 the lever arms are 3 and 1 and the torques balance. Mark the mass-weighted average on the beam.
- **Fresh problem.** Double both masses. Ask which changes (total mass and torques) and which stays fixed (the balance point).

[Center of Mass & Balance Fulcrum](../../src/visualizations/moments-center-of-mass/index.tsx) · Also used in [V2 §2.6](volume-2.md#section-2-6)

<a id="section-6-7"></a>

### §6.7 · Integrals, Exponential Functions, and Logarithms

- **First move.** Define ln b as the signed area under 1/t from 1 to b. For a,b>1, ask where to split the area from 1 to ab to expose ln a+ln b.
- **Feedback.** Split at a. Map each strip on [1,b] to one on [a,ab]; its width scales by a and its height by 1/a. The matched strips explain the identity.
- **Fresh problem.** Take a=2 and b=1/2. Ask how to orient the second interval to get ln 2+ln(1/2)=0.

[Area Proof of ln(ab) = ln a + ln b](../../src/visualizations/log-integral-definition/index.tsx) · Also used in [V2 §2.7](volume-2.md#section-2-7)

<a id="section-6-8"></a>

### §6.8 · Exponential Growth and Decay

- **First move.** A drink cools from 80° in a room at 20°. After one interval it is 50°. Let students choose the quantity that should halve again under Newton cooling.
- **Feedback.** The excess above room temperature drops from 60° to 30°. Another equal interval halves the excess to 15° and predicts 35°; halving the temperature reading predicts 25°.
- **Fresh problem.** Warm a 10° drink in a 30° room, with the same excess-halving interval. Ask for its next temperature (20°) and the sign of its initial rate.

[Exponential Growth, Half-Life & Newton Cooling](../../src/visualizations/exponential-growth-decay/index.tsx) · Also used in [V2 §2.8](volume-2.md#section-2-8)

<a id="section-6-9"></a>

### §6.9 · Calculus of the Hyperbolic Functions

- **First move.** At (cosh t,sinh t) let students select a quantity that stays fixed as the point moves: x²+y² or x²−y².
- **Feedback.** The difference stays 1. Pin the point for t and −t to see the same x and opposite y, which explains the even and odd symmetries.
- **Fresh problem.** At t=0 choose the initial tangent direction. Differentiating the parametrization gives (0,1); compare that upward step with the hyperbola in the exhibit.

[Hyperbolic Functions & The Unit Hyperbola](../../src/visualizations/hyperbolic-functions/index.tsx) · Also used in [V2 §2.9](volume-2.md#section-2-9)
