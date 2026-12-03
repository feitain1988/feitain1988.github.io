# Mayflower 2.0 — Target Architecture (Draft)

Status: proposed architecture for technical review, not yet an implementation specification.

## 1. Design goals

1. Preserve the existing Mars world, procedural models, animations, and interactions where valuable.
2. Separate the real-time 3D world from website navigation and business capabilities.
3. Support desktop and mobile browsers from the start.
4. Deploy reproducibly to fnOS using Docker.
5. Keep NAS/media credentials and privileged operations on the server side.
6. Make scene modules independently testable and disposable.

## 2. Recommended stack

| Layer | Recommendation | Rationale |
|---|---|---|
| Frontend shell | React + TypeScript + Vite | Componentized UI, typed contracts, fast build, static output |
| 3D runtime | Three.js + TypeScript | Lowest-risk path from existing direct Three.js implementation |
| UI state | Zustand or React state initially | Keep application state outside the scene graph |
| Validation/contracts | TypeScript schemas; Zod if runtime validation is needed | Validate API and persisted configuration |
| Backend | Small Node.js API only when needed | Secure media adapters, settings, catalog and integration logic |
| Database | SQLite/PostgreSQL only when justified | Avoid operating a database before persistence requirements exist |
| Deployment | Docker Compose + reverse proxy | Reproducible staging/production deployment |

React Three Fiber is not required for the first migration. Wrap the existing Three.js scene behind a well-defined engine adapter first. Reconsider R3F only if it provides a concrete maintainability benefit after migration.

## 3. Logical architecture

### Presentation layer
React application shell, navigation, overlays, settings, accessibility and responsive layout. UI components must not directly manipulate Three.js objects. UI communicates through typed commands/events and application state.

### 3D engine layer
Owns renderer, scene, cameras, controls, asset loading, lighting, animation and render loop. Suggested contracts: Engine.init(), Engine.resize(), Engine.update(dt), Engine.dispose(). Scene modules should have explicit load, activate, update, deactivate and dispose lifecycle methods. Camera manager owns orbit, first-person, follow and map/overview modes. Input manager normalizes mouse, keyboard, touch and gamepad input. Asset manager handles caching, progressive loading, cancellation and disposal.

### Feature/application layer
Colony status and world information; library catalog and reader integration; cinema metadata and secure playback handoff; ARIA assistant and guided tours; user preferences and saved camera/scene state.

### Infrastructure layer
Static web container; optional API container; optional database container; reverse proxy/TLS termination; NAS media integration through a narrowly scoped server-side adapter.

## 4. Suggested repository structure

src/
  app/ (App.tsx, routes, providers)
  components/ (layout, hud, panels)
  engine/ (Engine, Renderer, CameraManager, InputManager, AssetManager, events, scenes)
  features/ (colony-status, library, cinema, aria, settings)
  services/ (api, persistence)
  styles/
  types/
public/assets/ (models, textures, audio)
docker/ (Dockerfile, compose.yaml)
docs/

The initial migration should not force every current file into this exact layout immediately. Move modules in small, verifiable increments.

## 5. Migration strategy

### Stage A — Stabilize and characterize
Capture desktop/mobile screenshots and recordings of key flows. Record console/network errors and baseline performance. Inventory camera modes, scene builders, hotspots, animations and audio. Add smoke tests for intro, orbit, first-person, mini-map, library, cinema and mobile controls.

### Stage B — Establish the new shell
Add Vite, TypeScript, linting and build scripts on the audit branch. Mount the existing Three.js scene in a React-owned canvas/container. Keep original scene builders intact behind an adapter. Verify parity before refactoring scene internals.

### Stage C — Modularize engine
Extract renderer, camera, input, asset and lifecycle services. Replace implicit global dependencies with explicit interfaces incrementally. Add cleanup for event listeners, animation loops, textures, geometries, materials and render targets.

### Stage D — Upgrade visuals and assets
Define art direction, material standards, scale conventions and lighting. Preserve strong assets; optimize or rebuild only after comparison. Introduce LOD, instancing, compressed textures and staged loading based on profiling.

### Stage E — Add services
Implement library metadata and reader support. Implement cinema integration using server-side authorization and short-lived playback access where supported. Add ARIA after the core application/engine boundary is stable.

### Stage F — NAS staging and release
Build immutable Docker images. Deploy to a staging hostname/path separate from production. Validate HTTPS, CORS, cache headers, mobile browser behavior, backup and rollback. Switch production only after explicit owner acceptance.

## 6. Performance and compatibility targets

Targets must be measured on named reference devices; they are not guarantees based on NAS hardware.

- Desktop: target 60 FPS on a defined mid-range GPU at the agreed quality preset.
- Mobile: target stable 30 FPS minimum, with 45–60 FPS on capable devices.
- Progressive startup: show a usable shell and low-cost scene before distant detail.
- Adapt shadows, DPR, post-processing, actor density and LOD by device capability.
- Recover gracefully from WebGL context loss and tab backgrounding.
- Record frame-time percentiles, not just average FPS.

## 7. Security boundaries

No NAS administrator credentials, long-lived tokens, or private API secrets in browser bundles or localStorage. Browser receives only public configuration and short-lived, least-privilege playback authorization. Restrict CORS to known origins; use HTTPS. Do not expose NAS administration ports to the public internet. Validate user input and media identifiers server-side. Keep logs free of secrets and private media URLs where practical.

## 8. Deployment topology

Initial topology can remain simple:
- mayflower-web: static frontend served by Nginx or equivalent.
- mayflower-api: optional Node API, introduced only for features requiring server-side logic.
- mayflower-db: optional persistence service, not mandatory in the first release.
- Existing FnOS media service remains separate and is accessed through a controlled integration boundary.

Use separate staging and production Compose projects, networks, environment files and persistent volumes. Back up configuration and database volumes. Do not mount the entire NAS filesystem into application containers.

## 9. Open decisions

Require owner confirmation or environment inspection: exact fnOS version and Docker/Compose capabilities; current reverse proxy and TLS arrangement; staging subdomain availability; EPUB/PDF formats and library paths; supported FnOS media playback methods; target phones/tablets/desktop GPUs; model and audio licensing/provenance.

## 10. Architecture decision

Phase 1 recommendation: React + TypeScript + Vite for the application shell and retain Three.js as the rendering engine. Do not migrate the entire scene to React Three Fiber in the first pass. This minimizes rewrite risk while creating a modern, testable foundation.
