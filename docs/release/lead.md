# Lead goal

Scaffold the Vite React TypeScript project, dependencies, scripts, shared types and app entry. Specify exact module exports for the other roles. Own build and browser integration checks.

Follow [shared instructions](README.md). Target gpt-6.2-sol with low reasoning.

## Checkpoint

Foundation complete. See src/contracts.ts for all signatures and coordinate rules. Geometry exports evaluate, anchors and canAttach from src/core/index.ts. Persistence exports openStorage from src/storage/index.ts. Editor exports default App from src/editor/App.tsx. Entry point src/main.tsx loads Tailwind via src/base.css.

Installed dependencies and lockfile, Vite configuration, strict tsconfig and npm scripts. npm ls --depth=0 and strict standalone typecheck of src/contracts.ts passed. Coordinator owns npm test, npm run build and Playwright verification once role modules exist.

## Editor milestone

Read the [shared roadmap](roadmap.md) for all features and active scope.
