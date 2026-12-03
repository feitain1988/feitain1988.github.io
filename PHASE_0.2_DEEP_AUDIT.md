# Mayflower 2.0 — Phase 0.2 Deep Audit Findings

- Source branch inspected: main
- Audit branch: mayflower-2.0/audit
- Scope: targeted review of index.html and core UI, configuration, audio, model, and render-loop modules.
- This remains a static source review; no live browser session or NAS access was performed.

## 1. Application bootstrap and coupling

- index.html contains the complete DOM shell and page content, including HUD, view controls, minimap, pages/cards and inline event behavior.
- Scripts are loaded as ordered classic scripts. The global window.MARS object is the module registry and shared dependency container.
- The main runtime constructs the world and feature systems in one bootstrap path. This is a practical monolith for a static page, but it needs explicit lifecycle boundaries before React owns the mount/unmount cycle.
- Inline HTML handlers and global script assumptions will complicate a strict Content Security Policy and module migration.

**Recommendation:** first create a Vite entry that mounts the existing DOM/Three.js runtime unchanged. Then extract explicit services and convert one module at a time. Replace inline handlers with registered listeners as part of the UI migration.

## 2. Cinema / FnOS integration

Confirmed:
- The saved FnOS video URL is stored in browser localStorage under fnosVideoUrl.
- The UI reads the URL, normalizes a missing scheme to HTTPS, and opens the target in an iframe or a separate browser tab.
- The iframe receives autoplay/fullscreen/picture-in-picture/encrypted-media permissions and referrerPolicy=no-referrer.
- The current implementation does not contain a server-side FnOS API adapter, credential broker, media catalog API, or authorization boundary in the inspected path.

Risks:
- A URL entered into the browser is not authentication and is not synchronized across devices.
- An arbitrary URL can be entered as the iframe/open target. The current path does not enforce a hostname allowlist or a strict HTTPS-only policy.
- The iframe is not configured with a sandbox attribute. Whether sandboxing is compatible depends on the media application and its authentication/player behavior; test before enabling.
- Embedding may be blocked by the upstream service's frame policy, cookies, or browser third-party-cookie restrictions.

**Recommendation:** for Phase 1, retain an explicit external-open workflow for the user's media web app. For a deeper integration, use a server-side, least-privilege adapter and documented FnOS media APIs. Do not expose NAS administrator credentials or proxy the FnOS admin interface through the public site.

## 3. Dynamic HTML and input handling

Observed:
- ui.js creates several interface fragments with innerHTML; the cinema toolbar content is static markup.
- models.js builds a visible model-load warning with innerHTML and includes error text from a loader failure.
- Book records are rendered mainly through createElement/textContent; outbound book links use target=_blank and rel=noopener.
- User-supplied media URL is assigned to iframe.src and passed to window.open with noopener.

No eval() usage was found in the sampled core modules. This is not a complete security certification.

**Recommendation:** build dynamic UI with DOM APIs and textContent; validate external URLs with URL parsing, require https:, and allow only explicitly configured media hostnames. Add tests for malformed URLs, credentials in URLs, non-HTTPS schemes, redirects, and frame restrictions.

## 4. Audio and asset loading

- sound.js uses fetch() to load local audio assets and decode them through Web Audio; it has a procedural synthesis fallback.
- models.js loads local GLB files through GLTFLoader and a local Draco decoder path.
- The current asset strategy avoids runtime dependence on third-party model CDNs, which is beneficial for resilience.
- The source-level review did not establish cancellation, deduplication, full disposal, decoded texture memory, or actual loading performance.

**Recommendation:** centralize asset loading with cache keys, AbortController support, progress reporting, failure fallback, and deterministic disposal. Preload only critical assets; stream noncritical detail after first scene readiness.

## 5. Render-loop lifecycle and diagnostics

Observed in main.js:
- Numerous pointer, keyboard, wheel, touch, resize and other listeners are registered.
- The runtime owns a requestAnimationFrame loop and has a debug probe that writes periodic diagnostics when enabled.
- The inspected main path does not show a unified dispose method that cancels the animation loop and removes every registered listener.
- No explicit webglcontextlost / webglcontextrestored handler was found in the inspected entry path.

This is acceptable for a one-page runtime that lives for the lifetime of the document, but it becomes a migration blocker if the engine is mounted/unmounted as a React component or the user navigates between scenes.

**Recommendation:** implement Engine.start()/stop()/dispose(), retain listener references, cancelAnimationFrame, clear timers, dispose geometries/materials/textures/render targets, and handle WebGL context loss before React integration.

## 6. Content completeness

- Most book entries currently use '#' placeholders; a smaller subset points to Project Gutenberg.
- The cinema scene builds a presentation space; playback itself is delegated to the URL workflow in ui.js.
- The current site is a rich 3D portfolio/world shell, not yet a full content-management or media-library product.

**Recommendation:** prioritize the world and interaction experience first. Treat library metadata, reader support, and cinema catalog integration as separately scoped feature projects.

## 7. Risk register

| Priority | Finding | Mitigation |
|---|---|---|
| P1 | No explicit engine teardown lifecycle | Add lifecycle manager before React mount/unmount |
| P1 | User-configured arbitrary media URL | HTTPS validation and host allowlist |
| P1 | No server-side media authorization boundary | External-open first; server adapter only when needed |
| P1 | No verified WebGL context recovery | Add context-loss handling and device testing |
| P2 | Ordered classic scripts/global namespace | Incremental ES module migration |
| P2 | Inline event handlers | Replace with explicit event registration |
| P2 | Placeholder book URLs | Content metadata and link validation |
| P2 | Dynamic innerHTML usage | Prefer DOM APIs/textContent and audit all insertion points |

## 8. Next verification gates

1. Browser smoke test: Chrome/Edge desktop, iOS Safari, Android Chrome.
2. Measure cold-start time, first interactive time, FPS/frame-time percentiles, memory, draw calls, texture memory, and context-loss recovery.
3. Inspect all remaining modules for event cleanup, object disposal, and shared geometry/material ownership.
4. Inspect GLB internals and source/license evidence.
5. Verify DNS, inbound reachability, router port forwarding, and fnOS port conflicts before choosing public ACME validation.
