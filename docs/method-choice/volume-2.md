# Calculus Volume 2 · Section activity briefs

Use the section number to find the activity and its owning exhibit. Shared sections link to the same brief. The [main handoff](../method-choice-activities.md) describes the interaction and how to review it.

## Chapter 1 · Integration

<a id="section-1-1"></a>

### §1.1 · Approximating Areas

Use the [shared activity for V1 §5.1](volume-1.md#section-5-1).

<a id="section-1-2"></a>

### §1.2 · The Definite Integral

Use the [shared activity for V1 §5.2](volume-1.md#section-5-2).

<a id="section-1-3"></a>

### §1.3 · The Fundamental Theorem of Calculus

Use the [shared activity for V1 §5.3](volume-1.md#section-5-3).

<a id="section-1-4"></a>

### §1.4 · Integration Formulas and the Net Change Theorem

Use the [shared activity for V1 §5.4](volume-1.md#section-5-4).

<a id="section-1-5"></a>

### §1.5 · Substitution

Read the [worked activity brief](../method-choice-activities.md#brief-1-5-5).

<a id="section-1-6"></a>

### §1.6 · Integrals Involving Exponential and Logarithmic Functions

Use the [shared activity for V1 §5.6](volume-1.md#section-5-6).

<a id="section-1-7"></a>

### §1.7 · Integrals Resulting in Inverse Trigonometric Functions

Use the [shared activity for V1 §5.7](volume-1.md#section-5-7).

## Chapter 2 · Applications of Integration

<a id="section-2-1"></a>

### §2.1 · Areas between Curves

Use the [shared activity for V1 §6.1](volume-1.md#section-6-1).

<a id="section-2-2"></a>

### §2.2 · Determining Volumes by Slicing

Read the [worked activity brief](../method-choice-activities.md#brief-1-6-2).

<a id="section-2-3"></a>

### §2.3 · Volumes of Revolution: Cylindrical Shells

Read the [worked activity brief](../method-choice-activities.md#brief-1-6-3).

<a id="section-2-4"></a>

### §2.4 · Arc Length of a Curve and Surface Area

Use the [shared activity for V1 §6.4](volume-1.md#section-6-4).

<a id="section-2-5"></a>

### §2.5 · Physical Applications

Use the [shared activity for V1 §6.5](volume-1.md#section-6-5).

<a id="section-2-6"></a>

### §2.6 · Moments and Centers of Mass

Use the [shared activity for V1 §6.6](volume-1.md#section-6-6).

<a id="section-2-7"></a>

### §2.7 · Integrals, Exponential Functions, and Logarithms

Use the [shared activity for V1 §6.7](volume-1.md#section-6-7).

<a id="section-2-8"></a>

### §2.8 · Exponential Growth and Decay

Use the [shared activity for V1 §6.8](volume-1.md#section-6-8).

<a id="section-2-9"></a>

### §2.9 · Calculus of the Hyperbolic Functions

Use the [shared activity for V1 §6.9](volume-1.md#section-6-9).

## Chapter 3 · Techniques of Integration

<a id="section-3-1"></a>

### §3.1 · Integration by Parts

- **First move.** For ∫x eˣ dx, let students tag one factor to differentiate and the other to integrate. Fold the complementary area tile to display the resulting integral.
- **Feedback.** Differentiating x leaves ∫eˣ dx. Differentiating eˣ and integrating x leaves ∫(x²/2)eˣ dx, which raises the polynomial degree. Both identities are valid; show the remaining work for each.
- **Fresh problem.** Give ∫ln x dx for x>0. Reveal a selectable factor of 1. Choosing u=ln x and dv=dx leaves ∫1 dx and gives x ln x−x+C.

[Integration by Parts: Complementary Areas](../../src/visualizations/integration-by-parts/index.tsx)

<a id="section-3-2"></a>

### §3.2 · Trigonometric Integrals

- **First move.** For ∫sin³x cos²x dx, let the student peel off one sine, one cosine, or neither, then pick a substitution.
- **Feedback.** Saving sin x dx supplies −du for u=cos x. The rest is (1−u²)u². Saving one cosine leaves an extra cosine after u=sin x and loses the simple polynomial form.
- **Fresh problem.** Use ∫sin²x cos²x dx. Ask what changed when both powers became even. The double-angle identities turn the integrand into (1−cos 4x)/8.

[Trigonometric Integrals: Power Reduction vs. Peeling](../../src/visualizations/trigonometric-integrals/index.tsx)

<a id="section-3-3"></a>

### §3.3 · Trigonometric Substitution

Read the [worked activity brief](../method-choice-activities.md#brief-2-3-3).

<a id="section-3-4"></a>

### §3.4 · Partial Fractions

- **First move.** For 1/[x(x+1)] ask the student to choose denominators and adjust residues until recombination reproduces the numerator.
- **Feedback.** The distinct linear factors give 1/x−1/(x+1). Plot the recombined numerator as well as the curves; equality must hold throughout the domain x≠0,−1.
- **Fresh problem.** Change the target to 1/[x²(x+1)]. Trying only A/x+B/(x+1) misses the double pole. Adding C/x² permits the coefficients −1, 1, and 1 for A, B, and C.

[Partial Fractions: Pole Decomposition Lab](../../src/visualizations/partial-fractions/index.tsx)

<a id="section-3-5"></a>

### §3.5 · Other Strategies for Integration

Read the [worked activity brief](../method-choice-activities.md#brief-2-3-5).

<a id="section-3-6"></a>

### §3.6 · Numerical Integration

- **First move.** Use f(x)=x² on [0,2] with two equal subintervals. Choose rectangles, chords, or a parabola to approximate the integral.
- **Feedback.** Midpoints give 5/2 and trapezoids give 3. Simpson's interpolating parabola coincides with the curve and gives 8/3. Highlight the gaps under each fit.
- **Fresh problem.** Use f(x)=x³ on the same interval. Let students mark where the Simpson fit lies above and below the cubic; the signed errors cancel and both integrals equal 4.

[Numerical Integration: Midpoint, Trapezoid & Simpson](../../src/visualizations/numerical-integration/index.tsx)

<a id="section-3-7"></a>

### §3.7 · Improper Integrals

- **First move.** For $\int_{-1}^{1}\frac{1}{x}\,dx$, let students remove a symmetric gap about zero or move the two gap edges independently. Ask which operation defines an ordinary improper integral.
- **Feedback.** Symmetric cutoffs cancel to zero. The separate integrals tend to −∞ and +∞; each side must have a finite limit. Keep both running areas visible when one cutoff is held fixed.
- **Fresh problem.** Give $\int_0^1 x^{-1/2}\,dx$. Only the lower endpoint needs a cutoff, and $\int_\varepsilon^1 x^{-1/2}\,dx=2-2\sqrt{\varepsilon}$ approaches 2.

[Improper Integrals: The p = 1 Knife-Edge](../../src/visualizations/improper-integrals/index.tsx)

## Chapter 4 · Introduction to Differential Equations

<a id="section-4-1"></a>

### §4.1 · Basics of Differential Equations

- **First move.** Given y′=−x/y and (0,2), let students select the whole circle x²+y²=4, its upper branch, or its lower branch as a solution graph through the point.
- **Feedback.** The upper branch is a function satisfying the equation for −2<x<2. The lower branch misses the point, and the full circle gives two y values for interior x. Mark where the equation is undefined.
- **Fresh problem.** Change the starting point to (0,−2). Ask the student to select the new branch and its maximal open interval, still (−2,2).

[Differential Equations: Slope Verification & Solution Families](../../src/visualizations/diff-eq-basics/index.tsx)

<a id="section-4-2"></a>

### §4.2 · Direction Fields and Numerical Methods

- **First move.** For y′=x+y from (0,1), give step h=1/2. Let students choose the starting direction tick, the ending tick, or a horizontal move for one forward Euler step.
- **Feedback.** The known slope at the start is 1, so the update lands at (0.5,1.5). Sampling at the proposed endpoint uses information outside the forward Euler prescription. Keep the first tick pinned.
- **Fresh problem.** Reach x=0.5 in two steps of 1/4. Ask where the second slope is sampled; it is 1.5 at (0.25,1.25), giving final y=1.625.

[Direction Fields & Euler's Method](../../src/visualizations/direction-fields-euler/index.tsx)

<a id="section-4-3"></a>

### §4.3 · Separable Equations

- **First move.** For y′=y(1−y), let students drag the y factors across the equation to separate variables. Ask which solutions deserve checking before dividing.
- **Feedback.** The divided equation applies away from y=0 and y=1. Show those constant solution curves disappearing during division and restore them after substitution verifies both.
- **Fresh problem.** Give y′=(y−2)². Ask which solution would be lost in separation (y=2) and check it directly in the original equation.

[Separable ODEs: Equilibria & Finite-Time Blow-Up](../../src/visualizations/separable-equations/index.tsx)

<a id="section-4-4"></a>

### §4.4 · The Logistic Equation

- **First move.** For P′=kP(1−P/K), k,K>0, place population markers at K/2 and 3K/2. Ask whether the height P or the sign of P′ determines the next direction.
- **Feedback.** Both populations are positive. The derivative points up below K and down above K; both approach the same carrying capacity. Pin the arrows before showing trajectories.
- **Fresh problem.** Give starting values 0 and K. Ask students to find both equilibria and use nearby positive starting values to distinguish their stability.

[The Logistic Equation & Phase Line](../../src/visualizations/logistic-equation/index.tsx)

<a id="section-4-5"></a>

### §4.5 · First-Order Linear Equations

- **First move.** For y′+2y=1, let students try multiplying by $e^{2t}$ or $e^{-2t}$, then build the product derivative on the left.
- **Feedback.** The product rule gives $(e^{2t}y)'=e^{2t}y'+2e^{2t}y$. With the negative exponent the product derivative has the opposite sign on its y term. The solution is $1/2+Ce^{-2t}$.
- **Fresh problem.** Change the equation to y′−2y=1. Ask which factor now works and why the homogeneous contribution grows instead of decaying.

[First-Order Linear ODEs: Transient + Steady State](../../src/visualizations/first-order-linear/index.tsx)

## Chapter 5 · Sequences and Series

<a id="section-5-1"></a>

### §5.1 · Sequences

- **First move.** For aₙ=(−1)ⁿ/n and the open band |aₙ|<0.1, select a single term or mark where the entire tail first lies inside.
- **Feedback.** The magnitude is 1/n, so n=10 lies on the boundary and every n≥11 lies inside. Highlight all later terms and explain the guarantee with the bound.
- **Fresh problem.** Use aₙ=(1+(−1)ⁿ)/n. A zero at n=1 enters the band immediately, but later even terms escape. Ask for the first index whose entire tail stays inside (21).

[Sequences & The ε-Tail Corridor](../../src/visualizations/sequences-convergence/index.tsx)

<a id="section-5-2"></a>

### §5.2 · Infinite Series

Read the [worked activity brief](../method-choice-activities.md#brief-2-5-2).

<a id="section-5-3"></a>

### §5.3 · The Divergence and Integral Tests

Read the [worked activity brief](../method-choice-activities.md#brief-2-5-3).

<a id="section-5-4"></a>

### §5.4 · Comparison Tests

Read the [worked activity brief](../method-choice-activities.md#brief-2-5-4).

<a id="section-5-5"></a>

### §5.5 · Alternating Series

Read the [worked activity brief](../method-choice-activities.md#brief-2-5-5).

<a id="section-5-6"></a>

### §5.6 · Ratio and Root Tests

Read the [worked activity brief](../method-choice-activities.md#brief-2-5-6).

## Chapter 6 · Power Series

<a id="section-6-1"></a>

### §6.1 · Power Series and Functions

Read the [worked activity brief](../method-choice-activities.md#brief-2-6-1).

<a id="section-6-2"></a>

### §6.2 · Properties of Power Series

- **First move.** Start with the geometric series for 1/(1−x). To build a series for −ln(1−x), choose differentiation, integration, or replacing x by −x.
- **Feedback.** Integrating term by term from 0 to x gives $\sum_{n=1}^\infty x^n/n$. Differentiating gives (1−x)⁻²; substituting −x gives (1+x)⁻¹. Show what each legal operation actually builds inside |x|<1.
- **Fresh problem.** Build 1/(1+x²) next. Substituting −x² into the geometric series gives $\sum_{n=0}^\infty(-1)^n x^{2n}$ for |x|<1. Ask whether either endpoint series has terms tending to zero (neither does).

[Term-by-Term Power Series Operations](../../src/visualizations/power-series-operations/index.tsx)

<a id="section-6-3"></a>

### §6.3 · Taylor and Maclaurin Series

- **First move.** Approximate eˣ near x=1 with a quadratic. Choose a center, then select which local measurements determine its coefficients.
- **Feedback.** At center 1, matching value, slope, and second derivative yields e[1+(x−1)+(x−1)²/2]. Omitting 2! doubles the polynomial's curvature at the point. Overlay the local derivatives.
- **Fresh problem.** Give cos x centered at zero. Ask which terms through degree three survive; value and even curvature produce 1−x²/2.

[Taylor & Maclaurin Polynomial Approximations](../../src/visualizations/taylor-polynomials/index.tsx)

<a id="section-6-4"></a>

### §6.4 · Working with Taylor Series

- **First move.** On [0,0.5], approximate eˣ by 1+x+x²/2. Offer sampled errors and a Taylor remainder bound as ways to certify error below 0.04 on the whole interval.
- **Feedback.** The third derivative is at most e^0.5 there, so |R₂|≤e^0.5(0.5)³/6<0.035. A large sampled error can disprove a claim; small errors at selected points alone do not certify it.
- **Fresh problem.** Tighten the tolerance to 0.005. Let the student raise the degree; the cubic's bound e^0.5(0.5)⁴/24<0.0043 suffices.

[Taylor Remainder & Non-Elementary Integrals](../../src/visualizations/working-with-taylor-series/index.tsx)

## Chapter 7 · Parametric Equations and Polar Coordinates

<a id="section-7-1"></a>

### §7.1 · Parametric Equations

- **First move.** For x=t², y=t on −2≤t≤2, ask the student to find when the particle visits x=1 and to place arrows showing how it traces the curve.
- **Feedback.** Both t=−1 and t=1 give x=1 but different heights. Eliminating t gives x=y²; the time markers supply direction and the restriction −2≤y≤2.
- **Fresh problem.** Replace y=t by y=−t on the same interval. Ask what changes: the same set of points is traced in reverse order.

[Parametric Curves: Motion & Lissajous Painter](../../src/visualizations/parametric-curves/index.tsx) · Also used in [V3 §1.1](volume-3.md#section-1-1)

<a id="section-7-2"></a>

### §7.2 · Calculus of Parametric Curves

- **First move.** For x=t²,y=t³ at t=1, let students select dy/dt, speed, or (dy/dt)/(dx/dt) to draw the tangent.
- **Feedback.** The velocity is (2,3), so the graph slope is 3/2 and speed is √13. Reparameterize with t=2s to scale the velocity while preserving the tangent at the same point.
- **Fresh problem.** Move to t=0. The raw ratio is 0/0. Use nearby slopes 3t/2 or secants from the origin to locate the horizontal tangent.

[Calculus of Parametric Curves: Velocity & Tangents](../../src/visualizations/parametric-calculus/index.tsx) · Also used in [V3 §1.2](volume-3.md#section-1-2)

<a id="section-7-3"></a>

### §7.3 · Polar Coordinates

- **First move.** Place the point with polar coordinates (−2,π/3). Let students choose to reverse the spoke, reverse the angle, or move outward along the original spoke.
- **Feedback.** A negative radius puts the point two units opposite the direction π/3. Overlay (2,4π/3) on it. Reversing just the angle reflects the point across an axis instead.
- **Fresh problem.** Place (2,−π/2). Ask for another pair with positive radius and one with negative radius, such as (2,3π/2) and (−2,π/2).

[Polar Coordinates: Cartesian Wave to Polar Spoke](../../src/visualizations/polar-coordinates/index.tsx) · Also used in [V3 §1.3](volume-3.md#section-1-3)

<a id="section-7-4"></a>

### §7.4 · Area and Arc Length in Polar Coordinates

- **First move.** For r=2 cos θ, ask for an interval that sweeps the circle once. Then give one thin angular step and ask which measurements enter its area and its arc length.
- **Feedback.** On [−π/2,π/2] the circle is traced once; [0,2π] traces it twice. Area uses r² dθ/2. Arc length combines radial and angular motion as √[(dr/dθ)²+r²] dθ. The single sweep gives area π and length 2π.
- **Fresh problem.** Use r=2 for a quarter turn. Ask students to distinguish the curved edge length π from the sector area π by their units and how each scales when the radius doubles.

[Polar Area: Sweeping Pie Wedges ½ r² dθ](../../src/visualizations/polar-area-wedges/index.tsx) · [Polar Arc Length: Radial + Angular Decomposition](../../src/visualizations/polar-arc-length/index.tsx) · Also used in [V3 §1.4](volume-3.md#section-1-4)

<a id="section-7-5"></a>

### §7.5 · Conic Sections

- **First move.** Keep a focus and a directrix fixed. Let students drag a candidate point and choose which two distances to compare to test whether it lies on the parabola.
- **Feedback.** Measure point-to-focus distance and perpendicular point-to-line distance. Their ratio is 1 on the parabola. Measuring to an arbitrary marked point on the directrix produces a different locus.
- **Fresh problem.** Change the required ratio to 1/2 and then 2. Ask students to trace enough points to identify the bounded ellipse and the two branches of the hyperbola.

[Conic Sections: Eccentricity & Focus-Directrix Lab](../../src/visualizations/conic-sections/index.tsx) · Also used in [V3 §1.5](volume-3.md#section-1-5)
