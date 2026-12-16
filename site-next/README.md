# Alpha Digital migration infrastructure

Infrastructure only; migration is not complete. Blank semantic page shells avoid inventing designs.
Run npm run dev, npm run typecheck, or npm run build here. Output: dist/.
Local tooling links reuse installed Vite and TypeScript; no packages installed.
Fresh checkouts need the exact dev dependencies listed in package.json.
Shared layout: src/shared. Reusable CSS: src/styles. Page entries: src/pages.
Next: migrate exact homepage shared shell, typography, header, and navigation from the existing reference.
Reuse maintained animation source from ../src/motion and ../src/experiments after parity validation.
Use page-local dynamic imports for effects. Do not import legacy-app.js, React, React Three Fiber, or a router.
Keep legacy deployment until full functional and visual parity is demonstrated.
