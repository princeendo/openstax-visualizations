# Calculus Volume 1, Chapter 1: Functions and Graphs

This is the first chapter, so it grows from algebra: the number line, plotting points, multiplying signs and the right triangle. Each exhibit reuses the one before it. Shadows on two axes explain what a function is, a sliding sheet explains transformations, sign changes explain roots, a rolled-out circle explains waves, turning the sheet over explains inverses, and the same turn explains logarithms.

## Color grammar

These meanings agree with Volume 2 Chapter 7, where x is `--math-secant` and y is `--math-area`.

| Quantity | Token |
| --- | --- |
| The curve, before and after it is moved or turned over | `--math-curve` |
| Inputs of f: x, the domain, a root's position, cos θ as a width | `--math-secant` |
| Outputs of f: y, the range, a height, sin θ | `--math-area` |
| Below zero: negative outputs and negative factors | `--math-tangent`, always with a minus sign |
| Slopes: the tangent line at (0, 1), and tan θ | `--math-tangent` |
| The input that f is receiving now: the probe x in §1.1 and §1.2, u = b(x − h), and θ | `--math-parameter` |
| A parent graph, a removed branch, or the usual wrong guess | the owner's color, faint and dashed; `--math-axis` for a wrong guess |

- Color follows the quantity, not the direction. When §1.4 and §1.5 turn the sheet over, inputs of f stay `--math-secant` although they now run vertically.
- The probe in §1.1 sits on the domain, so it needs `--math-parameter`. In §1.4 and §1.5 the input leg and output leg use `--math-secant` and `--math-area`, and no third color is needed.
- Do not use `--math-handle-q` in this chapter. It equals `--math-secant` in the dark theme. `--math-handle-p` equals `--math-curve` in both themes, so use it only for a handle on the curve.
- Overlap also has a meaning. One layer of shadow means one point landed there, and two layers mean two points did. Offset the layers and label them "×2" so that opacity is not the only cue.

## Directions

### §1.1 `function-domain-range`: a function casts a single shadow on the x-axis

Before: the domain and range are already colored in, so nothing is left to find, the vertical line test is a separate red alert, and unequal scales turn the circle into an oval.

- Give the student one control that flattens the whole curve straight down onto the x-axis, and one that pushes it sideways onto the y-axis. The first shadow is the domain. The second is the range. This grows from reading the coordinates of one point, done for every point at once.
- Show how many layers land. The circle leaves two layers on every x strictly between −2 and 2, so it is not a function. The vertical line is then a close look at one place in that shadow. The probe can be dragged to see which points land there.
- At x = ±2 the circle lands once. Show "Hits at this x: 1" and "Whole curve: doubled, not a function" as two separate statements, and keep a faint interior line that hits twice.
- Prediction: before pushing √(4 − x²) sideways, the student places two markers where the range should end. A common answer is [−2, 2]; the shadow covers only [0, 2].
- Usual mistake: thinking that two inputs with one output break the rule. √(4 − x²) leaves a double shadow on the y-axis and a single one on the x-axis, and it is a function. Leave this as a question that §1.4 answers. Use equal scales. Keep the open point at x = 0.5 and the missing height y = 0 on the reciprocal, and use arrows where a shadow continues past the frame.

### §1.1 `function-transformations`: the graph is printed on a sheet with its own rulers

Before: the arrow from S to S′ shows where a point goes, but the reason that inside changes "act backwards" is only a sentence beside the graph.

- Print the parent graph on a clear sheet that carries its own rulers: u along the bottom and v up the side. The paper underneath keeps the x and y rulers. Moving or stretching the sheet moves the graph and its rulers together, and the graph never changes in relation to its own rulers.
- Draw the u ruler directly under the x ruler, on the same line of sight. At each x, the student reads what f receives: u = b(x − h). The graph sits wherever u = 0 has gone, which is x = h. With b = 2 the u marks are twice as close together, so a height that needed u = π/2 is reached at x = π/4.
- Do the same at the side: y = av + k. The sheet moves by x = u/b + h and y = av + k, which have the same form. Outside changes look forward because y is written in terms of v. Inside changes look backward because u is written in terms of x.
- Work both ways: drag the sheet by its corner or edges and the formula changes, or change the formula and the sheet moves. Keep the faint parent, one marked point S and the path from S to its image S′. A negative b or a turns that ruler around.
- Predictions: which way does (x − 2)² go, and where does the peak of sin(2x) land? Then the usual mistake: (2x − 2)² moves 1 to the right, not 2, because u = 2x − 2 is zero at x = 1.

### §1.2 `function-families`: every root changes one sign

Before: "double root: bounce" is a label on the result and does not show why it happens; the growth race is five unrelated curves meeting near (1, 1).

- Under the cubic, on the same x-axis, draw one thin strip for each factor. Each strip holds the line y = x − r, which is negative before its root and positive after it. Shade the two signs and mark them − and +. The student already knows lines and the sign rule for products.
- Add a last strip for the product, and shade the cubic to match. Three plumb lines join the roots on the graph to the places where the strips change sign. A root can be dragged on the graph or on its strip. A probe x shows the three factor values multiplying, with the scale c, to the height of the curve. If c is negative, every product sign is reversed.
- Slide two roots together. Two strips now change sign at the same place, the two changes cancel, and the curve touches the axis and turns back. A third root makes three changes at one place, so the curve crosses again, but flat.
- Prediction: with roots −1, −1 and 1.8, the student marks the sign of the cubic on each interval before the last strip is shown. The usual mistake is to change sign at every root. For c > 0 the signs are −, −, +.
- Replace the growth race with a zoom on the same cubic. Close to a single root it looks like a line. Close to a double root it looks like a parabola: near −1, p(x) is close to c(−1 − 1.8)(x + 1)². Far away the roots gather near the origin and p(x)/(cx³) approaches 1. Scale the height with the cube of the width when zooming out, and draw y = cx³ as a dashed guide. This shows why power functions matter, and it prepares limits.

### §1.3 `unit-circle-trig`: roll out the rim, and stand cosine up

Before: this is the maintainer's own model and the sine beam already works, so keep it; but cosine is a width on the circle and a height on the graph with nothing joining them, and the θ-axis is not to the circle's scale.

- Make the θ-axis the rim rolled flat. Paint the travelled rim and the same length of the axis in `--math-parameter`, with one radian equal to one radius in both. This is why radians are used. A full turn takes about 6.28 radii. Show one turn and let the window follow θ, so that a second lap repeats the wave and a clockwise turn gives negative θ.
- Join cosine to the circle with a second spoke, a quarter turn ahead of P. Its height is sin(θ + π/2) = cos θ. Let the width leg swing up through the quarter turn until it stands as that height, and then send a level beam to the cosine graph. Both waves now come from heights, and cosine is sine seen a quarter turn early. In §3.5 this same leading spoke gives the direction of motion.
- Keep both directions of control: drag P and the graphs respond; drag θ on either graph and the circle turns. Put the same short labels, sin θ and cos θ, on the legs and on both graph points. At π/2 the leading spoke is level, so cosine is zero.
- Predictions: hide the waves and ask which one starts at 1. Then ask where after π/4 the two heights are next equal (5π/4). The usual mistake is to read the wave as the path of the point; the point stays on the circle, and the wave is a record of its height.
- Keep tan θ as an option that is off at first. It is the height where the line through the spoke meets the wall x = 1, so its level beam can draw the tangent graph on the same vertical axis. Near π/2 the beam leaves the frame. Color sine `--math-area`, cosine `--math-secant` and the circle `--math-curve`. On a phone, show less than a full turn and keep the scale.

### §1.4 `inverse-reflection`: read the same graph backwards

Before: P and Q move together as mirror images, but the exhibit does not say what an inverse does, and the horizontal line test arrives as a new rule.

- Draw the route on one graph: from the input a on the x-axis, up to the curve, and across to the output b on the y-axis. The inverse is the same route walked from b back to a. No second curve is needed yet. This is point reading from §1.1 with the arrows reversed.
- Then turn the sheet over about the line y = x with one continuous control. The curve, both axes and the route turn together. The output axis becomes the horizontal one, and the graph of the inverse is the back of the same sheet. Keep the original as a faint ghost. Halfway, the sheet is edge-on and everything lies on y = x.
- Connect the horizontal line test to §1.1. On the parabola, two inputs share one output, which was the double shadow on the y-axis. Turning the sheet over turns that horizontal line into a vertical one, and the vertical line test fails. It is one test, not two.
- Let the student keep either half of x² − 1. The right half gives √(x + 1) and the left half gives −√(x + 1). Show the round trip a → f(a) → back. It returns to a only if a is on the kept piece: with the right half kept, −1.5 goes to 1.25 and comes back as 1.5.
- Replace the square root example with sin x, using the wave from §1.3. Keeping [−π/2, π/2] gives arcsin. Prediction: start at 5π/6, take the sine, then the arcsine. The usual answer is 5π/6; the route returns to π/6. Keep the cubic as the example that always returns. Keep equal scales and separate the P and Q labels, which now overlap near the mirror line.

### §1.5 `exp-log-duality`: adding on one axis is multiplying on the other

Before: the mirror repeats §1.4 with a new formula, and nothing shows what makes an exponential different from other curves or what a logarithm is for.

- Put a staircase under bˣ. Equal steps along x stand under bars whose heights are each the same number of times the one before. With b = 2, steps of 1 from x = −2 give ¼, ½, 1, 2, 4. The student drags the step size and the base and sees equal gaps on one axis and equal ratios on the other. This joins repeated multiplication to the graph.
- Let the student lay two exponent lengths p and q end to end on the x-axis. The heights there are u = bᵖ and v = b^q, and the height at p + q is uv. Read backwards, the lengths say log(uv) = log u + log v. Open with b = 2, p = ½ and q = 1, where uv is about 2.83 and u + v is about 3.41. The usual mistake is to expect u + v, so ask for a prediction and leave that guess as a dashed mark. Do not open with b = 2 and p = q = 1, where both answers are 4.
- Turn the sheet over with the same control as §1.4. The staircase turns too, so the logarithm rises by equal steps when its input is multiplied. Bars that keep halving never reach zero, so the logarithm has no input at zero or below it.
- Give b = 1 its own stop. Every step multiplies by 1, so the graph is the level line y = 1. Turned over, it is the vertical line x = 1: one input with every output, which is not a function. There is no logarithm to base 1. For 0 < b < 1 the same staircase goes down.
- Keep the tangent at (0, 1) as a second, optional layer, and draw it as a slope triangle with run 1 and rise ln b. The student changes b until the rise equals the run, and finds e. The tangent is then parallel to the mirror line. Do not use the word "derivative" here; §3.9 will explain it. Remove the asymptote labels and the readouts that repeat the points.
