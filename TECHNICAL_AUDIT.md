# Mayflower 2.0 — Initial Technical Audit

- Repository: feitain1988/feitain1988.github.io
- Audited ref: main
- Audit branch: mayflower-2.0/audit
- Baseline commit: 4c30d7bffb16817ac8abd4e72b31301d1d54e299
- Scope: static source and repository-tree inspection; not a browser/device runtime certification.

## Executive summary

The current site is a static HTML/CSS/JavaScript application using Three.js directly. It has a substantial procedural 3D scene and a feature-rich simulation loop. The implementation is valuable and should be migrated selectively rather than discarded.

The audited root has no visible package.json, TypeScript configuration, or modern bundler configuration. The HTML loads a local Three.js build and a long sequence of classic scripts. Code is split across multiple files but shares a global window.MARS namespace.

## Confirmed observations

1. Application shell: index.html is the entry point; CSS is under assets/css/style.css.
2. 3D engine: local assets/vendor/three.min.js, GLTFLoader.js, and DRACOLoader.js are loaded as classic scripts. Loader comments identify the Three.js family as r159; verify the exact runtime revision in a browser before upgrading.
3. Module organization: scene and feature code is divided among main.js, mars.js, dome.js, living.js, library.js, cinema.js, greenhouse.js, dining.js, gym.js, creatures.js, rover.js, starship.js, base.js, water.js, facilities.js, landing.js, ui.js, minimap.js, and sound.js.
4. Global coupling: modules attach to and consume window.MARS; main.js constructs many scene subsystems and calls their update methods from one animation loop.
5. Rendering: antialiasing, soft shadow maps, ACES filmic tone mapping, sRGB output, and a device-pixel-ratio cap of 1.5 are configured. The loop includes adaptive DPR steps and throttled culling/mini-map updates.
6. Simulation: source includes Mars-time/day-night lighting, environment-map switching, dust-storm fog/light changes, landing/intro state, first-person movement, orbit camera behavior, actors, vehicles, and mini-map logic.
7. Configuration: assets/js/config.js stores book catalog/layout/configuration and reads the FnOS video URL from browser localStorage.
8. Imported 3D assets: repository tree includes astronaut.glb, ingenuity.glb, and michelle.glb. Environment/surface images and audio effects are also present.
9. Deployment metadata: CNAME points to mayflower.cn100.top; repository is structured as a static GitHub Pages site.

## Initial risks and technical debt

### P1 — Build and module system
Classic script ordering and a shared global namespace make dependencies implicit. Move incrementally to ES modules and TypeScript with explicit imports, typed interfaces, and a reproducible build. Avoid a one-shot rewrite.

### P1 — Scene/application coupling
The main loop owns scene updates and reaches into many subsystems. Introduce a scene registry, lifecycle contracts (init/update/resize/dispose), event boundaries, and camera/input services. Keep business UI independent from the 3D scene.

### P1 — Asset and rendering budgets
The current renderer uses shadows and environment lighting, but this source audit does not verify device performance. Establish per-device budgets for draw calls, triangles, texture memory, shader variants, and frame time. Add staged loading, LOD, instancing, texture compression where justified, and explicit resource disposal.

### P1 — Runtime and security verification
The browser-stored FnOS URL is a user preference, not secure authorization. Inspect all media integration paths before connecting to a NAS. Never place NAS administrator credentials, long-lived API tokens, or private service credentials in frontend code or localStorage.

### P2 — Content and data model
Book records are embedded in JavaScript configuration; most catalog entries currently use placeholder links. Move catalog metadata to a data layer or API only when editing, search, progress, or multi-device synchronization requires it.

### P2 — Mobile experience
Touch support exists in source, but mobile usability and performance are not certified. Test iOS Safari and Android Chrome, including memory pressure, context loss, touch gestures, orientation changes, and thermal throttling.

## Audit limitations

This is a source-level first pass based on the public repository tree and selected source files. It does not establish actual FPS, GPU memory, first-load time, mobile stability, visual quality of every model, complete runtime behavior, NAS security, or third-party asset licensing. These require browser testing, complete file review, asset inspection, and deployment configuration supplied by the owner.

## Recommended next actions

1. Run the site in desktop and mobile browsers and capture console/network errors.
2. Inspect every JS module for dependencies, resource loading, event listeners, and disposal behavior.
3. Inspect GLB metadata, geometry, materials, animations, texture dimensions, and provenance.
4. Review media/NAS integration and external URLs for credential exposure, mixed-content, and CORS issues.
5. Create a Vite + TypeScript shell on this branch, initially mounting the existing Three.js scene with minimal behavior changes.
6. Establish automated build checks and a staging deployment before production cutover.

## Change control

Audit documents are committed to mayflower-2.0/audit. The main branch and existing GitHub Pages production path are not intentionally modified by this audit work.
