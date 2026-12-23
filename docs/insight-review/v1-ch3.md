# Calculus Volume 1, Chapter 3: Derivatives

§3.1 already uses the slope machine from §2.1: a wall one unit to the right of P turns a slope into a height. The rest of the chapter uses that height. §3.2 writes it down for every x, §3.3 asks what a small step adds to an area, §3.4 reads it as a velocity arrow, and §3.5 finds it on the unit circle. §3.6 multiplies two stretches, §3.7 reads one slope from the other axis, §3.8 balances two area changes, and §3.9 finds the curve whose slope equals its height.

## Color grammar

These meanings continue Volume 1 Chapters 1 and 2.

| Quantity | Token |
| --- | --- |
| The curve, the point P on it, the circle, the moving object and its position s | `--math-curve` |
| Inputs and their changes: a run, Δx, dx, cos θ, the width u of a box | `--math-secant` |
| Outputs and their changes: a height, a rise, dy, sin θ, the height v of a box | `--math-area` |
| Any derivative: the tangent line, slope as a height, the graph of f′, velocity | `--math-tangent` |
| Acceleration: the rise of the velocity graph over one second | `--math-area`, always labeled a |
| Below zero, or an area that is removed | the owner's color, hatched, with a minus sign |
| The current input being moved: x₀, t, θ | `--math-parameter` |
| The middle quantity u in the chain rule: an output of g and an input of f | `--math-area` edge on the side of g, `--math-secant` edge on the side of f |
| A wrong guess | `--math-axis`, dashed |

- A finite step keeps the colors of its run and its rise. A slope is what remains after dividing, so it is `--math-tangent`. This separates Δy from f′ in every exhibit.
- In this chapter `--math-tangent` means a slope, positive or negative. Below zero is shown by hatching and a minus sign, and not by a change of color as in Chapters 1 and 2.
- When a slope is equal to a quantity that already has a color, fill the bar with that color and outline it in `--math-tangent`. In §3.5 the slope of sine is filled with the color of cos θ. In §3.9 the slope at b = e is filled with the color of the height.
- A corner Δu·Δv is not a new quantity. Draw it as the overlap of the two strip fills, with a dashed edge.
- Do not use `--math-handle-q`. It equals `--math-secant` in the dark theme, and §3.2, §3.3, §3.4, §3.6 and §3.7 now draw a second point or a landmark in it.
- On a phone, every stage shrinks as a whole and the plot text falls to about 5 CSS px. Each exhibit needs a phone layout with plot text of at least 9 CSS px.

## Directions

### §3.2 `derivative-grapher`: write down the slope, not the height

Before: the tangent and the traced graph work together and should stay, but the ghost of f′ is on the page from the start, and the two graphs have different vertical scales, so the slope is not a length that the eye can carry from one to the other.

- Let the wall from §3.1 travel with P, one unit to its right. The tangent meets it at a rise equal to the slope. Slide this same bar down to the lower graph and stand it on the axis directly below P. Give both graphs the same vertical unit, so the bar never changes length. The tops of the bars draw f′. P can be dragged on f, and x₀ can be dragged on either graph.
- Open with the lower graph empty. The student places a few markers for f′ and then sweeps. Use the cubic on [−2, 2] at x = 0, where the graph is 0.5 above the axis but the slope is −1.2. The usual mistake is to draw a second copy of f: high where f is high, and positive where f is positive.
- Let the student lift the whole graph of f up or down. Every height changes and no slope bar moves. This shows that f′ knows only the steepness. It also prepares antiderivatives, where the missing height becomes +C.
- On the quartic on [−2.2, 2.2], ask for the two places where the lower graph turns around. f′ has a peak of 1.2 at x = −1 and a trough of −1.2 at x = 1. These are the steepest climb and the steepest descent near them, and the curve changes its bend at both. This covers both directions of the open task.
- Use |x| as the last contrast. The bar is −1 on the left and +1 on the right, and the lower graph has two open rings at x = 0. A continuous graph can have a derivative with a gap. The parabola and the "Jump", "Clear" and "Hide" buttons can go.

### §3.3 `product-rule-geometry`: a growing box gains two strips, and the corner melts

Before: the two strips and the corner are right and must stay, but the division by Δx happens only in a panel of bars, so the student is told that the corner disappears and does not see why the strips do not disappear too.

- Open with a square, u = v = x, at x = 1. A step Δx adds two equal strips and a corner, so Δ(x²)/Δx = 2 + Δx. This is the slope 2 + h from §2.1. The extra h that the student watched there was the corner. Then release the sides so that u and v grow at different rates.
- Replace the bar panel with one control, "divide by Δx". It enlarges only the thickness of the border by 1/Δx. The right strip becomes a full rectangle v tall and Δu/Δx wide. The top strip becomes u wide and Δv/Δx tall. The corner becomes Δu/Δx wide and only Δv tall, so it still shrinks with Δx. The student now shrinks Δx and sees two rectangles stay and one sliver go.
- Prediction: is the growth rate u′v′? For x² this guess gives 1 at every x. For a box of constant width it gives 0, although the box is clearly growing. Draw the guess as a dashed area beside the two rectangles. It is the usual mistake.
- Keep the wave for the case where one side shrinks. At x = 1.9 the width falls while the height grows. The right strip is hatched with a minus sign, because it is removed, and the top strip is added. The sign of the total depends on which is larger.
- Add the quotient as the same box with a different unknown. Hold the area at 1, let the height v = x grow, and ask what the width q = 1/x must do. The strip gained on top must equal the strip lost at the side, so x·q′ = −q and q′ = −1/x². For a general area, q′ = (u′ − q·v′)/v. Use one preset for this, not a second exhibit.

### §3.4 `position-velocity-accel`: speeding up means that v moves away from zero

Before: the horizontal track shares no axis with s(t), so nothing joins the velocity arrow to the slope, and the shaded zones and the red "slowing down" badge give the answer before the student thinks.

- Stand the track up on the left of s(t), on the same vertical axis. A level beam joins the object to the graph, as in Volume 2 §7.1. Draw the velocity arrow in the units of the track, so its tip shows where the object would be one second later at this velocity. The tangent line reaches the same level at t + 1. This is the wall from §3.1, and the arrow is the slope standing up.
- Carry the arrow down to the v graph as a signed bar with the same vertical unit. The length of the bar is the speed. The object speeds up while the bar grows away from the axis, above it or below it. Add the acceleration arrow at the tip of the velocity arrow. If both point the same way, the bar gets longer.
- Replace the third graph and the shaded zones with three sign strips under the v graph: v, a and their product. The student knows these strips from §1.2. A plus in the last strip means speeding up. Hide this strip until the student has marked it. Show the signs of v and a beside the object as well.
- Predictions on the ball: compare t = 2 and t = 3. The speed is 0.5 at both times and a is −1 at both, but one is slowing down and the other is speeding up. This exposes the usual mistake that negative acceleration means slowing down. Then ask for a at the top, t = 2.5. The usual answer is 0, but it is still −1. End the motion when the ball lands at about t = 5.19; now it goes below the ground.
- Keep the double turnaround as the full test: slowing down until 1.26, speeding up until 2.53, slowing down until 3.81, then speeding up. A plus in the last strip starts and stops where v or a crosses zero. The oscillator can go. The dots left at equal time steps should stay, because wide gaps mean fast.

### §3.5 `trig-derivative-compass`: the slope of a wave is the same wave, a quarter turn ahead

Before: the velocity arrow at P is the right idea, but the arrow appears complete with its formula, the circle and the graphs share no axis, and the leading spoke that students stood up in §1.3 is missing.

- Continue the §1.3 picture with its colors: the circle on the left, the sine graph on the same vertical axis, a level beam from P, and θ marked along the rim. Take a small step Δθ along the rim. Its rise is the change in sin θ, and its length along the rim is exactly Δθ, because one radian is one radius.
- Enlarge the step by 1/Δθ, with the lens from §3.1. As Δθ shrinks, the piece of rim becomes a straight arrow of length 1 at a right angle to the spoke. Let the student move this arrow to the center. It lands on the leading spoke from §1.3. The height of that spoke is cos θ, so the rise per radian is cos θ. State the assumption beside the arrow: "one radian per unit of time".
- Show the same bar in two places: as the vertical leg of the arrow at P, and as the rise of the sine graph's tangent over a run of one radian. A level beam from the leading spoke then draws the slope graph on the same axes. Drag P, or drag θ on a graph.
- Prediction: where does P climb fastest? The usual answer is near the top, where sin θ is largest. It climbs fastest at θ = 0 and not at all at π/2.
- Replace the second mode with one button, "take the slope again", which turns the leading spoke by another quarter turn. The waves go sin θ, cos θ, −sin θ, −cos θ, and back to sin θ after four turns. The usual mistake is to lose the minus sign in the slope of cos θ. Here the turned spoke points down whenever sin θ is positive, so the minus sign is visible before any formula appears.

### §3.6 `chain-rule-gears`: follow the threads, and multiply the two stretches

Before: three number lines are a good base, but each has its own scale, so the picture is false: at the opening, f′(u) = 0.62 is a shrink, yet the Δy arrow is drawn longer than the Δu arrow.

- Give the three lines the same unit. From equally spaced points around x, run threads down to u = g(x), and from there down to y = f(u). The local spacing of the threads is the derivative. Wide means stretch, close means shrink, and crossed threads mean a negative derivative. This grows from the two shadows of §1.1.
- Open with sin(2x) at x = 0. The first set of threads doubles every gap, as the sheet did in §1.1. The second set keeps the gap, because the slope of sine is 1 at 0. The step comes out twice as long. Prediction: is the slope 1 or 2? The usual mistake is to answer cos(2x) and drop the inner stretch. Draw it as a dashed bar.
- Enlarge all three lines by 1/Δx around the current point, with the lens from §3.1. The three bars then approach the lengths 1, |g′(x)| and |f′(u)·g′(x)|. Reveal them in order from the top. Join the last bar to the small graph of the whole function, where it is the rise of the tangent over a run of 1. This replaces the breakdown panel.
- Use sin(x²) for change and sign. At x = 0 the outer stretch is 1, its largest value, but the inner stretch is 0, so nothing gets through. At x = −1.65 the threads cross twice: −3.30 and −0.91 give +3.01. Carry one step to the right through both reversals before the product appears.
- The outer slope is read at u, where the threads land, and not at x. At x = −1.65, f′(u) is −0.91, but f′(x) would be −0.08. Mark both places on one ruler. Keep (2x − 1)³/4 as the third choice for the power form, and remove e^(cos x).

### §3.7 `inverse-derivative-reciprocal`: one tangent line, read from both axes

Before: the two triangles are mirror images and the scales are equal, but both are drawn at once near the mirror line, so their labels lie on top of each other, and the student sees two results instead of one line read in two ways.

- Start with only f, P and its tangent. Draw two walls from P: a vertical wall one unit to the right, and a level ceiling one unit up. The tangent meets the vertical wall at the height f′(a). It meets the ceiling at the distance 1/f′(a). Both slopes are already in one picture, before any inverse is drawn. On a decreasing curve that distance is to the left, and both slopes are negative.
- Then turn the sheet over with the same control as §1.4. The curve, the tangent and both walls turn together. Inputs of f stay `--math-secant` and outputs of f stay `--math-area`. The ceiling becomes the wall one unit to the right, and the distance on it becomes the height of the new slope. Leave the first side as a faint ghost.
- Prediction: f(x) = x² with x ≥ 0 has slope 3 at a = 1.5. What is the slope of √x at 2.25? It is 1/3. The usual mistake is to put 1/3 at 1.5, where the slope of √x is about 0.41. The point moves to (b, a) when the sheet turns, and the route from §1.4 shows where it goes.
- Replace e^(0.7x) with the half wave of sine from §1.4, because §3.9 covers logarithms. The slope of sine at a is cos a, so the slope of arcsin at b = sin a is 1/cos a. The right triangle from §1.3 has hypotenuse 1 and height b, so cos a = √(1 − b²). This gives the main formula of the section from a picture that the student already owns.
- When the tangent of f is level, the ceiling is never reached, and the turned tangent is vertical. For √x at 0, say "vertical one-sided tangent, no slope" everywhere, in place of "∞" in one place and "undefined" in another. The right-hand slopes √h/h = 1/√h grow without limit. The ends of arcsin do the same. Keep the cubic for a = 0, where P and its image are one point but the slopes are 0.5 and 2.

### §3.8 `implicit-curves`: two areas must cancel

Before: a tangent line moves around four curves while the panel states dy/dx = −Fx/Fy, which is a formula from Volume 3, and nothing shows why the slope can be found without solving for y.

- Open on the circle x² + y² = 4 with P = (1.2, 1.6). Beside it draw two real squares with sides |x| and |y|. Pythagoras says that their areas always add to 4. Drag P: one square grows and the other must shrink by the same area. Side lengths on the circle and on the squares use one scale.
- Take a small step dx. The first square gains two strips of area 2x dx, and the second loses two strips, as in §3.3. The corners melt in the same way. The strips must cancel: 2x dx + 2y dy = 0. The strip on the larger square is thinner, so dy/dx = −x/y = −0.75. The term 2y dy is there because the second square changes too. The usual mistake is to forget it and treat y as fixed.
- Predictions: at (1.2, 1.6), which side changes faster? Then move P to (1.2, −1.6): is the slope the same? It is +0.75. The same balance works on both halves, where solving for y needs two different square roots.
- At (2, 0) the second square has no side, so 2y dy cannot repay any dx. The only possible step is straight up or down. This explains a vertical tangent without dividing by zero. At (0, 2) the first square asks for nothing, and dy is 0.
- Keep two more curves and show the balance as two signed bars in place of squares: the part with dx and the part with dy. On x² − xy + y² = 3 the bars are (2x − y) dx and (2y − x) dy. One vanishes at (1, 2), where the tangent is level, and the other at (2, 1), where it is vertical. On the folium both vanish at the origin, so the balance allows more than one direction, and the curve crosses itself there. Remove the plain ellipse and all mention of Fx and Fy.

### §3.9 `exp-self-derivative`: every tangent has the same footprint

Before: the two curves merge at b = e, which is a good moment to keep, but it is a coincidence on the screen: nothing shows why slope and height stay in the same ratio at every x.

- Draw the right triangle under the tangent. Its height is the curve's height bˣ, and its base runs along the x-axis from the foot of the tangent to the point below P. Drag P: the triangle grows and shrinks, but its base never changes. It is 1/ln b, which is about 1.44 for b = 2. Slope is height divided by base, so the slope is always the same fraction of the height.
- Show why. In §1.5, a move along x multiplies every height by one factor. Slide the curve by p, or stretch it by bᵖ: the results are the same. A vertical stretch does not move a foot on the x-axis, so the triangle at 0 becomes the triangle at p with the same base. Let the student do both moves and see them land on one curve.
- Change b by dragging the foot. The base shrinks as b grows. When the base is 1, slope equals height at every x, and b is e. This is the base that §1.5 found at (0, 1) only. Beside P, stand the slope bar next to the height bar. They keep one ratio as x moves and match only at b = e. Let the slope bars trace the derivative curve, so that the merging has a visible cause.
- Prediction: what is the slope of 2ˣ at x = 0? The usual mistake is the power rule, x·2ˣ⁻¹, which gives 0. The curve is clearly climbing, with slope about 0.69. For b = ½ the foot lies ahead of P and the slope is negative. At b = 1 the tangent is level and has no foot.
- For ln x, set b = e and turn the sheet over, as in §1.4 and §3.7. The slope of eˣ at height y is y, so the slope of ln at the input y is 1/y. So ln x is steep near 0, where eˣ was low and nearly level, and gentle far out, where eˣ was high and steep. The turn replaces the separate "Natural Log" mode.
