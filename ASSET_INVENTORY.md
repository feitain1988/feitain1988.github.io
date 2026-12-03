# Mayflower 2.0 — Initial Asset Inventory

- Repository: feitain1988/feitain1988.github.io
- Audited ref: main
- Baseline commit: 4c30d7bffb16817ac8abd4e72b31301d1d54e299
- Method: repository-tree inventory. Binary model internals and rendered appearance have not yet been inspected.

## Imported 3D models

| Path | Repository size | Initial disposition | Required follow-up |
|---|---:|---|---|
| assets/models/astronaut.glb | 762,988 bytes | Retain pending inspection | Check mesh/triangle count, skeleton, clips, materials, textures, scale, license |
| assets/models/ingenuity.glb | 2,019,408 bytes | Retain pending inspection | Check geometry, rotor animation, materials, texture sizes, license |
| assets/models/michelle.glb | 3,276,888 bytes | Retain pending inspection | Check topology, rig/animation, material quality, texture sizes, license |

These are preservation candidates, not quality-certified assets.

## Raster and environment assets

| Path | Repository size | Initial disposition | Follow-up |
|---|---:|---|---|
| assets/img/commander.webp | 313,610 bytes | Retain | Check dimensions, compression, usage |
| assets/img/env.jpg | 272,133 bytes | Retain | Verify panorama dimensions, color space, projection and source |
| assets/img/env_night.jpg | 51,659 bytes | Retain | Verify panorama dimensions, projection and source |
| assets/img/ground.jpg | 240,860 bytes | Retain | Check tiling, resolution, color space |
| assets/img/marsball.jpg | 182,772 bytes | Retain | Check use, resolution and provenance |
| assets/img/rock.jpg | 64,510 bytes | Retain | Check tiling, resolution and provenance |

## Audio assets

The repository includes audio effects under assets/audio/, including airlock open/close, clamp, commander welcome, drone patrol, footsteps, greenhouse mist, hydraulics, Mars wind, re-entry, restaurant ambience, rocket engine, and seating sounds.

Initial disposition: retain pending a playback/usage map, format/bitrate review, loudness normalization, and license/source verification.

## Procedural 3D assets

A significant part of the current world appears to be generated in JavaScript rather than imported as standalone model files. Relevant modules include base.js, dome.js, facilities.js, greenhouse.js, living.js, rover.js, starship.js, water.js, and creatures.js.

These modules must be treated as asset sources. Before replacing any procedural object, record its dimensions, position, materials, dependencies, interaction hotspots, animation, and mini-map representation.

## Asset classification policy

- KEEP: high-quality, correctly licensed, performant, and compatible assets.
- OPTIMIZE: good underlying asset requiring texture/mesh/format/performance optimization.
- REBUILD: asset has strategic value but quality, topology, animation, or art direction is insufficient.
- RETIRE: duplicate, unused, broken, unlicensed, or incompatible asset.

No asset should be deleted during the audit. Preserve originals and record provenance before optimization or replacement.

## Required next inspection

For each GLB, collect file hash and exact size; glTF version and extensions; mesh, primitive, vertex and triangle counts; material count; image/texture dimensions and decoded memory estimate; node hierarchy, skeleton and animation clips; bounding box, scale, origin and coordinate conventions; external dependencies and license/source evidence.

For procedural modules, collect exported builder functions and dependencies; object counts and geometry/material reuse; animation/update functions; event handlers and interaction targets; disposal behavior and scene ownership.

## Current conclusion

The imported model inventory is small and manageable. The larger migration effort is likely to be the procedural world and its behavioral code, not simply moving the three GLB files. Preserve current assets until replacements pass visual and functional comparison.
