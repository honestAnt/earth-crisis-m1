# Architecture

## Runtime layers
1. Presentation: React HUD, menus, inventory and settings. React must not own per-frame game state.
2. Game client: Three.js renderer, scene graph, camera, input, audio, interaction and streaming.
3. Game core: deterministic rules and domain state (health, weapons, loot, raid, extraction). Keep framework-agnostic.
4. Content: GLB models, textures, audio, JSON definitions. Public copies may use proxy models when production assets are withheld.
5. Persistence (later): local save for solo prototype; API + PostgreSQL for accounts/progression if required.

## Target directory (growth path)
```text
src/
  app/                 # React shell, routes, menus
  ui/                  # HUD, inventory, map, raid results
  game/
    engine/            # renderer, scene, camera, loop
    input/             # keyboard, mouse, bindings
    physics/           # Rapier world, character controller
    actors/             # player, NPC, boss
    combat/             # weapons, projectiles, hit resolution
    interaction/       # loot containers, doors, terminals
    inventory/          # item model, grid, equipment
    raid/               # raid state machine, extraction, results
    world/              # map loading, zones, spawn points
    audio/              # spatial audio, ambience
    effects/            # particles, weather, postprocessing
    core/               # events, clock, config, types
  content/
    maps/northern-07/
    items/
    weapons/
    enemies/
  services/             # persistence, telemetry
  tests/
  styles/
public/
  assets/
    models/
    textures/
    audio/
```

## Rules
- React state is for low-frequency UI state only; do not set React state every render frame.
- Game simulation runs in a fixed or bounded timestep; render loop is separate.
- Game rules are pure TypeScript where possible.
- Content is data-driven: weapons, loot and NPC tuning live in JSON/TS definitions.
- Every model asset has scale, origin, naming and export conventions.
- Keep collision meshes simpler than render meshes.
- Prefer GLB, KTX2 textures and compressed geometry for production assets.
- Indoor/outdoor map is split into streaming cells; use frustum/occlusion culling and LOD.
