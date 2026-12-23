# Calculus Volume 1, Chapter 4: Applications of Derivatives

Chapter 3 turned a slope into a length. This chapter puts the tangent to work: it carries one speed to another (§4.1), stands in for the curve (§4.2), shows where a graph can stop rising (§4.3 to §4.5), describes a graph far away (§4.6), and finds best shapes, hidden ratios and roots (§4.7 to §4.9). §4.10 runs the slope machine of §3.2 backward. One control returns three times: "take away the line" subtracts the tangent in §4.2, the chord in §4.4 and the slanted asymptote in §4.6, and what is left explains each section.

## Color grammar

These meanings continue Volume 1 Chapters 1 to 3.

| Quantity | Token |
| --- | --- |
| The curve and the point on it, the circle, the ladder, the path in §4.8, an antiderivative F | `--math-curve` |
| Inputs and their changes: a run, dx, an interval [a, b], a horizontal speed, a cut x, the footprint of a tangent, the denominator g in §4.8 | `--math-secant` |
| Outputs and their changes: a height, Δy, a vertical speed, a depth of water, L, ε, a ceiling or floor, the numerator f in §4.8 | `--math-area` |
| Area and volume | `--math-area`, translucent |
| Any slope: the tangent line (solid), the chord (dashed), f′ as a height, the ticks of a slope field, a ratio read as a slope | `--math-tangent` |
| The second derivative: the rise of the slope graph over one unit | `--math-area`, always labeled f″, as acceleration was in §3.4 |
| The gap: what is left when a line is taken away from the curve | `--math-area`, pale, with a dashed edge, as the corner was in §3.3 |
| Below zero, lost or removed | the owner's color, hatched, with a minus sign |
| The current input being moved: x₀, t, a guess xₖ | `--math-parameter` |
| A wrong guess | `--math-axis`, dashed |
| A place with no value, or a height that is approached and not reached | an open ring in the color of its graph |

- In §4.2, dy and Δy are both changes in height. Draw dy solid with a `--math-tangent` outline, because the tangent makes it. Draw the gap pale and dashed next to it. The student sees Δy = dy + gap, or dy − gap when the tangent is too high.
- In §4.1 and §4.8 a direction has two legs. The legs use `--math-secant` and `--math-area`, and the direction itself uses `--math-tangent`. This prepares Volume 2 Chapter 7.
- Maximum and minimum are not two quantities, so they do not get two colors. Label them, and draw a ceiling above and a floor below.
- Do not use `--math-handle-q`. It equals `--math-secant` in the dark theme. §4.2, §4.3, §4.4, §4.6, §4.8 and §4.9 now draw a second point, an endpoint or a probe in it.
- Do not say that a theorem is "broken". A theorem makes no promise when its condition is not met. §2.4 already uses this wording.
- On a phone, the stages shrink as a whole and the plot text is now about 4 CSS px. Each exhibit needs a phone layout with plot text of at least 9 CSS px.

## Directions

### §4.1 `related-rates`: the ladder's two speeds are the legs of one motion on a circle

Before: the two arrows are right and should stay, but the rate comes from a formula and a separate graph, so the student does not see how the ladder turns one speed into the other; the tank also draws a line for dV/dt on a scale for dh/dt, although the units are different.

- Complete the rectangle whose corners are the wall's foot, the two ends of the ladder and a fourth point C = (x, y). Both diagonals are 5 m long, so C moves on the circle x² + y² = 25 while the ladder slides. This is the circle of §3.8. The velocity of C is along the tangent. Its horizontal leg is the speed of the foot, and its vertical leg is the speed of the top. A plumb line and a level beam carry the legs to the two ends of the ladder.
- The pose fixes the direction, and the pull fixes the length. At (3, 4) the tangent slope is −3/4, so a foot at 1 m/s gives a top at −0.75 m/s. Hold the pose and double the pull: both legs double, and the direction does not change. Then hold the pull and drag the pose: the direction changes. The student can drag C, the foot or the top.
- Mark the ladder every half second at a steady 1 m/s. The marks on the floor are equal. The marks on the wall are not: from x = 3, the top falls 0.43, 0.57, 0.82 and then 2.18 m. Prediction: the foot moves steadily, so does the top? The usual mistake is yes. Stop before x = 5, where the model asks for an unlimited speed and a real top would leave the wall.
- A second usual mistake is to put in x = 3 before asking how things change. Offer it as a wrong guess: "pin x at 3". The foot is then fixed and nothing moves. First let x and y move, and then read the pose.
- Keep the tank as the second scene, and show layers in place of graphs. Each second adds a layer with the same volume. A thin layer is the surface area times a thickness, as a strip was in §3.3. The layers are thick near the tip and thin near the top. At 2 m³/s from empty, the water reaches 2.29 m in the first second and rises only 0.59 m in the next. A level beam from the surface draws depth against time on the same vertical axis. Prediction: mark the depth when the tank is half full. It is about 3.97 m of 5, not 2.5.

### §4.2 `linear-approximation`: the tangent counts the strips and leaves out the corner

Before: the curve, the tangent and the bars are correct, but at the opening the gap is too small to see, and "the error drops by 4×" is told and measured by numbers, with no reason.

- Open on y = x² with the growing square of §3.3 beside it. Let the step be dx at a = 1. The square gains two strips and a corner. The strips are dy = 2a·dx, and the corner is the gap dx² between the curve and its tangent. One drag of dx changes both pictures, and equal parts have equal shades. This grows from an area that the student has already built.
- Prediction: the step is halved, so what happens to the gap? The usual answer is half. The corner is halved in both directions, so the gap is a quarter: 0.25 at dx = 0.5 and 0.0625 at dx = 0.25. Keep the previous corner as an outline, so that the four pieces can be counted.
- Read the same square the other way to estimate √4.2. A square with area 4 has side 2. Share the extra 0.2 between two strips of length 2, and each is 0.05 thick. The estimate is 2.05. It is a little high because the corner was not paid for: 2.05² = 4.2025. This also explains why the tangent lies above √x. Prediction: which anchor is better for √4.2, a = 1 or a = 4? A tangent from a = 1 gives 2.6.
- Add the control "take away the tangent". The tangent becomes the level axis, and the curve becomes the gap alone, on the same x-axis under the main graph. For x² the gap is exactly (x − a)². For a general curve it is close to a parabola near a, and it is flat at a. §4.5 will use its sign. Then use the lens from §3.1, which enlarges by 1/dx: inside the lens the gap still shrinks, so the curve straightens.
- Keep two other curves. On √x at a = 4 the gap falls from about 0.0139 to 0.0037 when dx goes from 1 to 0.5, which is close to four but not exact. On sin x at a = 0 the tangent also crosses the curve, and the gap falls by almost eight. Remove the ratio readout, the exponential and the cubic.

### §4.3 `maxima-minima`: lower a ceiling until it touches

Before: the maximum and minimum are labeled from the start, so the student has nothing to find, and critical points look like a list of cases. "EVT Broken" is also wrong, and its box hides the open ring that it describes.

- Give the student a level ceiling above the piece of graph on [a, b]. Drag it down until it first touches. Raise a floor from below in the same way. The place where the ceiling rests can only be one of three things: a level spot, a sharp corner, or an end of the interval. This is the whole candidate list, and the student finds it by touch.
- Join it to the shadow of §1.1 and §2.4. The piece casts a bar on the y-axis, and the ceiling and floor rest on the ends of this bar. On a closed interval, a continuous graph has a bar that includes both ends. On the open interval (−1.9, 2.6), the bar ends in an open ring at about 2.65. Let the student try to put a point there. Every point has a higher one beside it, so the ceiling rests on a height that is never reached.
- Show why a top must be level or sharp. At a point P inside the interval, the slope bar from §3.1 shows which way is up. If the bar is not zero, one small step to the left or right is higher, so P is not a top. At an end only one direction is allowed, so an end can be the top even when the graph is still climbing toward it.
- Prediction: drag b from 1.8 to 2.6. Where does the maximum go? Its height changes without a jump, but its place jumps from x ≈ −1.10 to b when b passes about 2.19. The usual mistake is to solve f′ = 0 and stop, without checking the ends.
- Add the flat cubic 0.25x³ + 0.6. At x = 0 the slope is zero, but one step to the right is higher, so neither ceiling nor floor rests there. A level spot is a candidate and not a winner. Keep the quartic, where the floor lands on two places at once, and one corner. Remove the cusp, which repeats the corner.

### §4.4 `mean-value-theorem`: slide the chord until it leaves the curve

Before: the student turns a probe until two lines look parallel, which shows that c exists but not why it must; the chord and the marks on the x-axis have one color, and one failed example suggests that a corner always prevents a match.

- Let the student drag the whole chord up or down and keep its tilt. It crosses the curve, and then it is about to leave. At the last touch it is a tangent, and the point below is c. This is the ceiling of §4.3 on a slope. On the cubic on [−2.2, 2], the upward slide leaves at x ≈ −1.22 and the downward slide leaves at x ≈ 1.22.
- Show the reason with the same control as in §4.2, "take away the chord". Both ends drop to height zero, and the chord becomes level. The curve that is left starts at zero and returns to zero, so somewhere between it has a top or a bottom. By §4.3 that place is level, if there is no corner. This is Rolle's theorem. Plumb lines join each top and bottom to its c on the first graph.
- Give it a meaning from §3.4. If the height is a position, the chord is the average velocity and the tangent is the velocity now. At some moment the car's speedometer must show its average speed. Drag a and b, and the answer moves.
- Predictions: where will the chord leave? The usual guess is the midpoint. That is true for every parabola but not for the cubic. Then on 1.6 − |x| over [−1.8, 1.8], the level chord leaves at the corner, where the slope jumps from 1 to −1 and is never 0.
- Ask two separate questions: is the condition met, and is there a match? Use |x² − 1| over [−1.5, 1.5]. It has corners at −1 and 1, so there is no promise, but the slope at 0 matches the level chord. No promise does not mean no c, as in §2.4. Close with one more case: if every tangent is level, no chord can be tilted, so f is constant. §4.10 needs this.

### §4.5 `graph-shape-concavity`: every graph is built from four quarters of a circle

Before: the shaded gap between the curve and the tangent is a good idea and should stay, but the two color modes show f′ and f″ one at a time, so the student never sees them work together to make a shape.

- Put a circle beside the graph. The student knows it from §1.3. Its four quarters are the four possible shapes: rising and bending down, falling and bending down, falling and bending up, rising and bending up. As P moves along the graph, a point R moves on the circle to the place with the same tangent slope and the same bend. The two tangents stay parallel, so use equal scales in both pictures. Work both ways: drag P, or drag R and P goes to a matching place if there is one.
- While the graph bends down, R moves over the top arc from left to right. While it bends up, R moves along the bottom arc from left to right. A maximum is R at the top of the circle, and a minimum is R at the bottom. At an inflection the slope does not change but the bend does, so R jumps straight across the center. The opening cubic uses each quarter once, with a top at x ≈ −1.10, a jump at 0 and a bottom at x ≈ 1.10.
- Under the graph, on the same x-axis, draw two sign strips, f′ and f″, as in §1.2 and §3.4. Together they name the quarter. Keep the gap fill at P: the curve is above its tangent on the bottom arc and below it on the top arc. This is the gap from §4.2, near P.
- Prediction: cover the graph of the quartic and show only the strips. The student puts quarter pieces in order from left to right and stretches them. Then uncover the graph. The usual mistake is to think that bending down means going down. The left quarter of the top arc rises while it bends down.
- Add x⁴ and compare it with a cubic such as 0.25x³. Both have f″ = 0 at x = 0. On the cubic, R reaches the top of the circle and jumps to the bottom. On x⁴, R passes through the bottom and does not jump, so there is no inflection. The place f″ = 0 is only a candidate, like a level spot in §4.3. Keep the bell curve as the last test, and remove the sine.

### §4.6 `limits-infinity-asymptotes`: bring infinity to a point you can see

Before: zooming out is useful and the crossing at x = 4/3 is there, but the zoom only makes the curve look flat; the student does not see that this is the limit of Chapter 2 again.

- Put a second graph to the right on the same vertical axis. Its input is u = 1/x, for u between −1 and 1. A level beam joins the two points, because the height is the same. When x moves right to 10, 100 and beyond, u moves to 0. The far end of the x-axis is now one place, u = 0, with an open ring. Drag x or drag u. Say that the part between x = −1 and x = 1 is not on the second graph. On a phone, keep the second graph beside the first and make it narrow, so that the beam survives.
- Use the window of §2.2. The student drags M, and all x beyond M cast a shadow on the y-axis. On the second graph this is the small window from 0 to 1/M. Both shadows are the same bar, and it closes on L as M grows. Then someone names ε, as in §2.5, and the student finds an M that wins. For the opening curve on the right side, ε = 0.25 needs M ≥ 10.4, and ε = 0.1 needs M ≥ 28.6.
- This explains the algebra. Divide the top and bottom of (2x² + 3x − 2)/(x² + 1) by x² and write u for 1/x. The result is (2 + 3u − 2u²)/(1 + u²), and at u = 0 it is 2. The terms with u are the ones that fade.
- Predictions: can a curve cross its horizontal asymptote? The usual answer is no. This one crosses y = 2 at x = 4/3, and 1.2 + 2.5·sin(x)/x crosses y = 1.2 without end. On the second graph that last curve is 1.2 + 2.5u·sin(1/u), the funnel of §2.3. Then arctan: the two sides of u = 0 close on π/2 and −π/2, as at the jump in §2.2, so the two ends have different limits.
- For the slanted case, the height has no limit, so use "take away the line" from §4.2 and §4.4. The curve (x² + x − 2)/(x − 1.5) minus x + 2.5 leaves 1.75/(x − 1.5), and that gap closes on 0. Keep the vertical asymptote at x = 1.5 here as the contrast: a finite input where the height has no limit.

### §4.7 `applied-optimization`: at the best shape, the gain pays exactly for the loss

Before: the shape and its graph move together and should stay, but the peak is marked with its value before the student tries, and the "tug of war" is a sentence and not a picture.

- Open on the river pasture, with 120 m of fence and no fence on the river side. Let the depth x grow by dx. The pasture gains a strip at the bottom, w long, and loses a strip at each end, x long. All three strips are dx thick, so only their lengths matter: the gain is w and the loss is 2x. The corners melt, as in §3.3. Draw the two lengths as bars side by side. Their difference is the slope of the area graph: at x = 14, 92 − 28 = 64.
- The best shape is where the bars are equal, w = 2x, so x = 30 and w = 60. Before it, gain is larger and the area graph rises. After it, loss is larger and the graph falls. This is the balance of §3.8 with a new job. Drag the shape, or drag the point on the graph.
- Prediction: hide the graph, and let the student drag the fence to the best shape and set a flag. The usual choice is a square, with x = w = 40 and an area of 1600. The bars there are 40 and 80, so the pasture is already too deep. The best area is 1800. Reveal the graph after the flag is set. Move to both ends and show the pasture vanish at x = 0 and x = 60.
- Then the open box from a 10 by 8 sheet. A deeper cut adds a layer as large as the floor and shaves a layer from all four walls. The gain is the floor area, and the loss is the total area of the walls. At the best cut, x ≈ 1.47, both are about 35.7 square inches. Shade the floor solid and the walls hatched, on the flat sheet and on the folded box.
- Replace the inscribed rectangle with a limit on the river problem: the depth may not be more than 20 m. At x = 20 the gain is 80 and the loss is 40, so the student wants to go further and cannot. The best allowed shape is at the end, where the slope is not zero. This is the endpoint of §4.3, and it exposes the habit of solving f′ = 0 and nothing else.

### §4.8 `lhopitals-rule`: 0/0 is a path that arrives at the origin

Before: the two bars that shrink together while their ratio settles are a good picture and should stay, but the ratio is only a number, and nothing shows why slopes may replace heights or when they may not.

- Keep the graphs of f and g with their two bars at x. Beside them, draw the point (g(x), f(x)) in a plane of its own. A level beam carries the f bar across at the same height. The g bar turns through a quarter turn, as cosine did in §1.3, and becomes the horizontal leg. The ratio f/g is now the slope of the line from the origin to this point. The wall one unit to the right, from §2.1, turns it into a height.
- Move x to 0 on sin(2x)/x. The point slides into the origin, so both legs vanish, but the line swings to a clear direction. That direction is the tangent of the path at the origin, and its slope is f′(0)/g′(0) = 2. The line through the origin is a chord of the path, so this is the secant and tangent of §2.1 again. At x = 0 the wall shows an open ring at height 2.
- Prediction: evaluate (1 + x)/(2 + x) at x = 0 first. The path goes through (2, 1) and not through the origin. The line from the origin has slope 1/2, but the tangent has slope 1. The line is not a chord of the path, so slopes may not replace heights. The usual mistake is to use the rule without checking for 0/0. A second one is to say that 0/0 is 1.
- On (1 − cos x)/x², both speeds are zero when the path arrives, so 0/0 appears again. The path still arrives with a clear direction, 1/2, and the slope of its tangent on the way in, sin x/(2x), has the same limit. Use the rule a second time on that new pair and draw its path. The point traces the same path for x and −x.
- Another usual mistake is the quotient rule. Show it as a wrong guess in words: the rule compares two separate slopes and does not take the slope of the ratio. Remove the exponential and logarithm examples, which repeat the first. Keep the zoom.

### §4.9 `newtons-method`: solve the tangent line, and the miss is the gap of §4.2

Before: the tangent steps work and should stay, but four steps are drawn at the opening, the later ones are too small to see, and "digits double" has no reason.

- Open with one guess and no tangent. The student marks where the next guess will land, and then steps. The tangent's footprint on the axis is the move, f divided by f′, as in §3.9. A steep tangent moves a little, and a gentle one moves far. Show one step at a time, with an undo button, and keep earlier steps faint.
- Show why it is so fast. At the root, the curve has height 0 but the tangent does not. That small difference is the gap from §4.2, and the next miss is the gap divided by the slope. For x² − 2 the gap is the corner, which is the miss squared. From 2.6 the misses are about 1.19, 0.27, 0.022 and 0.00016. After each step, let the lens enlarge the picture around the root so that the next step is as easy to see as the first.
- Under the axis on x³ − 2x + 2, draw a `--math-secant` strip that shows where each start ends: solid if it reaches the root near −1.77, and hatched if it falls into the cycle 0 ↔ 1. Compute the strip by running the steps. Every start left of −0.82 reaches the root. To the right of that, solid and hatched pieces are mixed, and hatched pieces surround 0 and 1.
- Prediction: which start wins, −2.5 or −0.5? The usual answer is the nearer one, −0.5. It ends in the cycle, but −2.5 is within 0.001 of the root after three steps. Reveal the strip after the choice.
- Add a start on the flat place, x = √(2/3) ≈ 0.816, where the height is about 0.91. The tangent is level, has no footprint, and gives no next guess. This is a different failure from the cycle. When a guess leaves the frame, show an arrow with its value. Remove cos x − 0.5x.

### §4.10 `antiderivatives-family`: the slopes draw the curve, and only the height is missing

Before: the slope field and the movable pin are right and should stay, but the graph of f is not on the page, so the student cannot see where the ticks come from.

- Put the graph of f under the slope field on the same x-axis. This is §3.2 turned around: there the slope bars of F drew the lower graph, and here the bars of the lower graph set the slopes. The bar f(x₀) stands on the lower graph, goes up to P, and becomes the rise of the tangent over a run of one unit. Use the same vertical unit in both graphs. Every tick in the column above it has this tilt, because f does not ask for the height.
- Open with the pin and the ticks and no curve. The student draws F by following the ticks from the pin, one step at a time, and then releases the true curve. Make the pin the main control. Exactly one curve is bright, the one through the pin, and the others stay faint.
- Prediction, from the lower graph alone: for f = cos x, where is F highest? The usual mistake is to copy the shape of f and say x = 0. F is highest where f crosses zero from plus to minus, near π/2. This is the first derivative test of §4.5.
- Lift the pin and let the curve follow. No bar on the lower graph changes. This is the lift from §3.2, and the missing height is C. Draw the vertical distance between two curves of the family at several places: it is always the same. §4.4 says why. Their difference has slope zero everywhere, so it is constant. Moving a curve sideways does not work, because the ticks no longer fit.
- Keep 0.7e^(0.5x) with the pin at (0, 1). The usual mistake is C = 1. The base curve already has height 1.4 at 0, so C = −0.4. Keep the other three functions. When the student takes a step Δx, the rise is about f(x)·Δx, which is also the area of a thin rectangle under the lower graph. Shade that rectangle and leave the question open. Chapter 5 begins there.
