# Learnings

Mistakes this codebase has made, and how to avoid them.

## Physics

- **Spin axes depend on the direction of flight.** `F.y = S * spinZ * vx` is only right for a ball flying along X. Copied into a scene that flies along Z, topspin did nothing. Always use `spinVector()`.
- **Reading Verlet velocity after moving the ball loses energy.** At a bounce, read the velocity first, then write the reflected one back into the previous position.
- **Semi-implicit Euler and position Verlet follow the same path** when both start correctly. A comparison of integrators needs *explicit* Euler to show a difference.
- **A net or wall needs edges.** `if (x > goalLine + depth)` without limits in Y and Z is an infinite wall. Shots over the bar were stopped by it and counted as goals.
- **Noise per step averages out.** Random forces must vary slowly to have a visible effect.
- **Check signs with a picture in mind:** `w.sign > 0 ? w.pos : -w.pos` looked plausible and teleported balls to the opposite wall.
- **Anything per frame is a bug on somebody's screen.** Test at 30, 60 and 144 Hz.

## Web

- `import` from a local file is blocked on `file://`. Use classic scripts for shared code.
- An error in a `<script type="module">` import fires on the script element and does not bubble. Listen in the capture phase.
- A canvas sized to `clientWidth` overflows a parent with padding, and `max-width: 100%` then squashes it.
- Turning the camera with OrbitControls ends with a `click` event.
- A held key never sends `keyup` if the window loses focus. Release all keys on `blur`.
- On light backgrounds the brand green, amber and blue are too pale for text. Use the darker variants.

## Testing

- **Run the claim, not just the code.** Only one page logged an error, while more than twenty demos contradicted their own text. Test what the lesson says should happen.
- **Look at the screen as well.** A plane drawn vertically, balls hanging under a slope and a goal hidden in fog all passed numerical checks.
- Playwright's glob `https://**` matches nothing. Use a regular expression, and check that blocking really blocks.
- Some lessons busy-wait on `performance.now()`, so a fake clock has to move when it is read.
