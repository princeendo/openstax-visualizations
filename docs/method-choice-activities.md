# How would you start? · Calculus activity briefs

These briefs describe the optional activities available under “How would you start?” on every section page. Start with the problem on screen. Let the student select a factor, draw a strip, pick a benchmark, or place a grid. Show the first mathematical consequence of that choice before revealing the solution. Keep the problem and the student's first attempt available when they try another route.

The [paired-series activity](../src/visualizations/divergence-integral-tests/SeriesChoice.tsx) in V2 §5.3 shows how different tests change the same evidence. Each brief below gives a first move, feedback for a plausible alternative, and a fresh problem that checks whether the student can choose independently. Where two routes work, show what each requires. Give a keyboard or tap equivalent for drawing and dragging, and let students compare their reasoning with an explanation without automatically grading free text.

## Find an activity by section

[Volume 1 · 45 sections](method-choice/volume-1.md) · [Volume 2 · 43 sections](method-choice/volume-2.md) · [Volume 3 · 43 sections](method-choice/volume-3.md)

The three indexes cover the full catalog in textbook order. Each section leads to its activity, including a shared brief when two volumes teach the same material. The original method-choice briefs follow below.

## Choosing a substitution

<a id="brief-1-5-5"></a>

### V1 §5.5 / V2 §1.5 · [Substitution](../src/visualizations/u-substitution-stretch/index.tsx)

- **First move.** Give $\int_0^1 x/(1+x^2)\,dx$. Ask “What would you call $u$?” Make $x$, $x^2$, and $1+x^2$ selectable in the expression.
- **Feedback.** Choosing $1+x^2$ lights up $du=2x\,dx$ and carries the endpoints from $0,1$ to $1,2$. Choosing $x^2$ also works, giving $\tfrac12\int_0^1(1+u)^{-1}\,du$. Choosing $x$ changes the letter and leaves all the original algebra. Show the resulting integral beside each attempt. Both simplifying substitutions give $\tfrac12\ln 2$.
- **Fresh problem.** In $\int_0^1 x^2\cos(x^3)\,dx$, let students pick $u$ and identify the factor absorbed by $du$ before displaying the new limits.

<a id="brief-2-3-3"></a>

### V2 §3.3 · [Trigonometric substitution](../src/visualizations/trig-substitution/index.tsx)

- **First move.** For $\sqrt{9-x^2}$, let the student try $x=3\sin\theta$ or $x=3\tan\theta$. Expand the radicand and let them select the identity they can use.
- **Feedback.** The sine choice gives $9(1-\sin^2\theta)=9\cos^2\theta$. On $-\pi/2\le\theta\le\pi/2$, the radical is $3\cos\theta$. Tangent leaves $1-\tan^2\theta$ without the same simplification. Show the interval alongside the triangle so the sign of the square root has a reason.
- **Fresh problem.** Change the minus sign to a plus. Ask the student to find a substitution that makes $9+x^2$ a square and identify the identity $1+\tan^2\theta=\sec^2\theta$.

<a id="brief-2-3-5"></a>

### V2 §3.5 · [Other strategies for integration](../src/visualizations/integration-strategies/index.tsx)

- **First move.** Put $1/(1+x^2)$ beside $x/(1+x^2)$. Ask students to select the feature that would change their first line of work. Conceal the existing strategy names and antiderivatives until a choice is made.
- **Feedback.** On the second expression, selecting $x\,dx$ pairs it with half the differential of the denominator. On the first, the same proposed differential leaves a missing factor of $x$; recognizing the derivative of $\arctan x$ finishes it directly.
- **Fresh problem.** Use the existing pair $xe^{-x^2}$ and $xe^{-x}$. Let a student try substituting the exponent in each and compare what remains. For the latter, differentiating $x$ in integration by parts lowers it to a constant.

## Choosing a slice for a solid of revolution

Use the same region in both exhibits: $0\le x\le2$, $0\le y\le x(2-x)$. Rotate it about the $y$-axis. Preserve the region, axis, and previous strip when switching methods. The two routes should give $8\pi/3$. State which boundary each length measures before revealing a volume.

<a id="brief-1-6-2"></a>

### V1 §6.2 / V2 §2.2 · [Volumes by slicing](../src/visualizations/volumes-slicing-disks/index.tsx)

- **First move.** Draw a horizontal strip at $0<y<1$. Rotate it and ask the student to mark the distances from the axis to both ends. The end nearer the axis traces the hole.
- **Feedback.** The endpoints are $1-\sqrt{1-y}$ and $1+\sqrt{1-y}$. Selecting only the outer radius fills the hole. Selecting the strip's width as the radius draws a different disk. Overlay each candidate cross-section on the true washer, then reveal $\pi(R^2-r^2)$.
- **Fresh problem.** Keep the region and rotate about the $x$-axis. Ask which orientation gives disks and where the inner radius went. A vertical strip reaches the axis, so its inner radius is zero.

<a id="brief-1-6-3"></a>

### V1 §6.3 / V2 §2.3 · [Cylindrical shells](../src/visualizations/cylindrical-shells/index.tsx)

- **First move.** On the same arch, draw the vertical strip and spin it about the $y$-axis. Let the student select its distance from the axis and its height, then unroll the shell. Those lengths produce $2\pi x\,[x(2-x)]\,dx$.
- **Feedback.** Keep the horizontal washer strip available. Both setups use one integral here. Shells use the given height directly; washers require solving for both branches. Show those two actual setups side by side.
- **Fresh problem.** Move the rotation axis to $x=-1$ and ask which shell dimension changes. The radius becomes $x+1$ while the height stays $x(2-x)$. Accept a consistent washer setup as well.

## Choosing a convergence test

Use $n\ge1$ unless indicated. Give distinct feedback when a theorem's hypotheses fail, when an applicable test is inconclusive, and when it proves a conclusion. Graphs show what to investigate; an inequality, identity, or limit supplies the mathematical reason.

<a id="brief-2-5-2"></a>

### V2 §5.2 · [Infinite series](../src/visualizations/infinite-series-partials/index.tsx)

- **First move.** For $\sum 1/n$, let the student inspect the next term, the running total, or a whole block. Ask which observation can establish continued growth however far out they start.
- **Feedback.** A small next term is compatible with either outcome. Group terms $2^{k-1}+1$ through $2^k$ for $k\ge1$. Each of the $2^{k-1}$ terms is at least $1/2^k$, so every block contributes at least $1/2$.
- **Fresh problem.** Give $\sum 2^{-n}$. Let the student identify the repeated ratio and use the finite geometric sum to explain why these positive additions approach a finite total.

<a id="brief-2-5-3"></a>

### V2 §5.3 · [Divergence and integral tests](../src/visualizations/divergence-integral-tests/index.tsx)

- **First move.** The activity compares $1/n$ with $1/n^2$, preserves which tests the student tried, and offers $1/n^3$ as additional practice.
- **Fresh problem.** Give $a_n=n/(2n+1)$ as a fresh example and offer the same first moves. The term limit $1/2$ settles divergence immediately, the ratio tends to 1, and the increasing positive curve fails the decreasing-function hypothesis of the integral test. Link the selected reason to the existing tail-height picture.
- **Check.** Students can use the term test decisively here after seeing it return “inconclusive” on the original pair. Picking the integral test must explain the failed hypothesis.

<a id="brief-2-5-4"></a>

### V2 §5.4 · [Comparison tests](../src/visualizations/comparison-tests/index.tsx)

- **First move.** For $\sum 1/(n^2+2)$, choose a benchmark and which side of the target it must lie on to prove convergence. Overlay the chosen terms at the same index.
- **Feedback.** The convergent $1/n^2$ sits above the target. The divergent $1/n$ also sits above it, which gives no conclusion. For the existing $1/(n^2-0.5n)$ preset, the target sits above $1/n^2$; their ratio tends to 1, so limit comparison works. Also accept a direct upper bound of $2/n^2$.
- **Fresh problem.** For $1/(2n+1)$, accept limit comparison with $1/n$ (ratio $1/2$) or the lower bound $1/(3n)$. Ask why an upper bound by $1/n$ alone leaves the question open.

<a id="brief-2-5-5"></a>

### V2 §5.5 · [Alternating series](../src/visualizations/alternating-series/index.tsx)

- **First move.** Compare $\sum(-1)^{n-1}/n$ with $\sum(-1)^{n-1}/n^2$. Offer “keep the signs” and “take absolute values.” Ask separately whether each original series converges and whether it converges absolutely.
- **Feedback.** Keeping signs shows nested partial-sum brackets because the magnitudes decrease to zero. Removing signs gives the divergent harmonic series in the first case and a convergent $p$-series in the second. Identify conditional and absolute convergence after both choices.
- **Fresh problem.** On $\sum(-1)^n n/(n+1)$, let the student inspect the magnitudes. They tend to 1, so the terms fail to approach zero despite the alternating signs.

<a id="brief-2-5-6"></a>

### V2 §5.6 · [Ratio and root tests](../src/visualizations/ratio-root-tests/index.tsx)

- **First move.** On $\sum 3^n/n!$ and $\sum(n/(2n+1))^n$, let the student form a successive-term ratio or take an $n$th root. Show the cancellation their operation actually produces.
- **Feedback.** The factorial ratio reduces to $3/(n+1)\to0$; the root of the second term reduces to $n/(2n+1)\to1/2$. Both limits establish absolute convergence. An alternate test can also succeed: if its expression takes more work, show that expression and keep the choice open.
- **Fresh problem.** Give $\sum 1/n^2$. Both tests give 1. Let the student choose a second test and justify it using the exponent or an improper integral.

<a id="brief-2-6-1"></a>

### V2 §6.1 · [Power series and endpoints](../src/visualizations/power-series-convergence/index.tsx)

- **First move.** For the existing $\sum(-1)^{n-1}x^n/n$, obtain $|x|<1$ from the ratio test. Make each boundary point selectable and ask for a test on the resulting numerical series.
- **Feedback.** At $x=1$ the alternating harmonic series converges; at $x=-1$ the negative harmonic series diverges. Let the student place the filled or open endpoint after examining each series. The interval is $(-1,1]$.
- **Fresh problem.** Drop the alternating coefficient to get $\sum x^n/n$. The radius is still 1. Ask the student to explain why the included endpoint moves to the other side.

## Choosing coordinates and bounds

<a id="brief-3-2-7"></a>

### V3 §2.7 · [Cylindrical and spherical coordinates](../src/visualizations/cylindrical-spherical-coords/index.tsx)

- **First move.** Drag a point on the curved wall of a cylinder centered on the $z$-axis. Ask which coordinate stays fixed as both height and azimuth vary. Then constrain the point to a sphere centered at the origin.
- **Feedback.** Draw the selected distance as a segment: $r$ reaches the axis, $\rho$ reaches the origin. Vary the height on the cylinder to expose why either distance can appear constant when the point only travels around a horizontal circle.
- **Fresh problem.** Use the upper cone $z=r$. Ask which angle stays fixed. With $\phi$ measured from the positive $z$-axis, its value is $\pi/4$ away from the apex.

<a id="brief-3-5-1"></a>

### V3 §5.1 · [Double integrals over rectangular regions](../src/visualizations/double-integral-rect/index.tsx)

- **First move.** Over $[0,2]\times[0,1]$, use $f(x,y)=x+y$. Ask which family of parallel slices will cover the region in a single sweep. Let the student try both.
- **Feedback.** Both orders give constant bounds, and both integrals equal 3. Keep the same selected cell visible as the inner sum switches from a row to a column. Give credit for explaining why either choice is convenient.
- **Fresh problem.** Replace the rectangle with the triangle $0\le y\le x\le2$. Ask which formerly constant bound now follows the diagonal. Carry that geometry into §5.2.

<a id="brief-3-5-2"></a>

### V3 §5.2 · [Double integrals over general regions](../src/visualizations/double-integral-general/index.tsx)

- **First move.** Give $0\le y\le x\le2$ and integrand $e^{x^2}$. Draw either a horizontal or a vertical strip. Display the limits read from its endpoints and the inner integral they produce.
- **Feedback.** Horizontal strips lead to $\int_y^2 e^{x^2}\,dx$, which lacks an elementary antiderivative. Vertical strips integrate in $y$ first, producing $xe^{x^2}$ for the outer integral. Both orders cover the same triangle.
- **Fresh problem.** Keep the triangle and switch to $e^{(2-y)^2}$. Ask which strip now allows an elementary evaluation. A horizontal strip has width $2-y$, so its integral becomes $\int_0^2 (2-y)e^{(2-y)^2}\,dy$, ready for substitution.

<a id="brief-3-5-3"></a>

### V3 §5.3 · [Double integrals in polar coordinates](../src/visualizations/double-integral-polar/index.tsx)

- **First move.** Give the unit disk with density $x^2+y^2$. Switch between a Cartesian grid and a polar grid without moving the disk. Ask the student to mark its outer edge and select one cell.
- **Feedback.** Cartesian vertical strips have endpoints $\pm\sqrt{1-x^2}$. Polar cells end at $r=1$, the density becomes $r^2$, and the longer outer arc contributes the area factor $r$. The radial integrand is $r^3$.
- **Fresh problem.** Give the axis-aligned rectangle $[1,2]\times[0,1]$ with density 1. Cartesian limits are constant; a ray from the origin exits through different edges as its angle changes. Let the student reveal the changing exit point.

<a id="brief-3-5-4"></a>

### V3 §5.4 · [Triple integrals](../src/visualizations/triple-integral-box/index.tsx)

- **First move.** Give the box $[0,2]\times[0,1]\times[0,3]$. Let the student lay a rectangular or cylindrical grid over it and pick the bounds for a vertical column. Compare how each grid describes the footprint.
- **Feedback.** In rectangular coordinates all six faces give constant bounds. In cylindrical coordinates the height stays simple, but rays meet $x=2$ or $y=1$ first depending on their angle. Highlight the first intersection.
- **Fresh problem.** Tilt the roof to $z=3-x$ on the same footprint. Have the student edit only the bound that changed and preview a column at each end.

<a id="brief-3-5-5"></a>

### V3 §5.5 · [Triple integrals in cylindrical and spherical coordinates](../src/visualizations/triple-integral-cyl-sph/index.tsx)

- **First move.** Overlay rectangular, cylindrical, and spherical grids on the same upper half-ball of radius 2 centered at the origin. Ask the student to tap the curved roof and then the flat base. Keep the solid, integrand 1, and camera fixed across choices.
- **Feedback.** In spherical coordinates the roof is $\rho=2$, the base is $\phi=\pi/2$, and the bounds are $0\le\rho\le2$, $0\le\phi\le\pi/2$, $0\le\theta\le2\pi$. Cylindrical columns have $0\le r\le2$ and $0\le z\le\sqrt{4-r^2}$ with the same azimuth. Cartesian columns have $0\le z\le\sqrt{4-x^2-y^2}$ over a disk. Link each selected cell to its volume factor ($1$, $r$, or $\rho^2\sin\phi$). All three setups give $16\pi/3$.
- **Fresh problems.** Keep the radius and replace the roof with the flat top of a solid cylinder, then give an axis-aligned box. Ask which bounds simplify in each grid. Accept any correct setup and compare its limits and volume element with a second choice.

## Reviewing an implementation

Start with one brief and follow the normal section route. Try a decisive choice, an inconclusive or less convenient one, and the fresh problem before revealing its explanation. Check that changing a method preserves the mathematical problem, that the worked setup matches the selected picture, and that shared V1/V2 routes reach the same activity. The existing [visualization review tasks](visualization-review-tasks.md) track separate exhibit corrections.
