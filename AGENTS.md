# AGENTS.md

This file provides guidance to AI coding agents when working with code in this repository. It follows [Strapi guidelines](https://market.strapi.io/market-guidelines) for plugin development.

## Project Overview

**strapi-plugin-maplibre-field** is a Strapi v5 plugin that provides a custom MapLibre-based map field for content types. It is written in TypeScript, built with the Strapi Plugin SDK, and stores locations as GeoJSON Features. It uses MapLibre GL v6 (driven directly, with no React wrapper), PMTiles v4, and the OpenStreetMap Nominatim API.

Check [package.json](package.json) for exact dependency and Node ranges.

## Development Commands

```bash
npm install                 # install dependencies
npm run build               # compile TypeScript to dist/
npm run watch               # build watcher (strapi-plugin watch)
npx strapi-plugin watch:link  # build watcher + push to a yalc-linked host app
npm run typecheck           # tsc --noEmit
npm run typecheck:watch     # tsc --watch, without a build
npm run verify              # verify plugin structure
npm test                    # run tests once (npm run test:watch for watch mode)
npm run lint                # eslint
npm run lint:fix            # eslint --fix
npm run format              # prettier write
npm run format:check        # prettier check
```

`npm run develop` is the **host Strapi app's** script, not a script in this repo.

### Local Testing in a Strapi App

Use yalc (`npx yalc add @premiate/strapi-plugin-maplibre-field` in the host app) and run `npx strapi-plugin watch:link` here. Do **not** use `npm link` or `yalc add --link`: symlinked packages resolve through a different path and can break Vite/esbuild dependency pre-bundling during `strapi develop`. If admin changes do not appear after a restart despite the installed copy being up to date, delete the host app's `node_modules/.strapi/vite` cache (Vite keys its pre-bundle cache on the plugin version, which yalc does not bump). The full yalc, tarball, and clean-install workflows are in [CONTRIBUTING.md](CONTRIBUTING.md).

### Lockfile and npm

CI pins **npm 11** in every job before `npm ci` (Node 22, 24, and 26 are tested). Use npm 11 locally too, and check the `npm` field of the official Node release index rather than a local install when changing the pin.

A lockfile diff with `libc` annotations appearing or disappearing is npm noise, not a dependency change: npm 9/10 drop those fields, npm 11 writes them. Do not revert a lockfile over a large diff without checking `version`/`resolved`/`integrity`. `npm ci --dry-run` is the command that verifies installability; `npm run build` and `npm test` only read an existing `node_modules`.

## Architecture

### Plugin Structure (v5)

**Admin side (`admin/src/`):**

- [index.tsx](admin/src/index.tsx) — plugin registration, custom field (`map`), translations
- [components/MapInput/index.tsx](admin/src/components/MapInput/index.tsx) — main field component: map interaction, POI fetching/snapping/search handling, marker, controls, worker configuration
- [components/MapInput/useMaplibreMap.ts](admin/src/components/MapInput/useMaplibreMap.ts) — creates/removes the map, swaps styles, reports `isStyleLoaded`
- [components/MapInput/useMapControl.ts](admin/src/components/MapInput/useMapControl.ts) — adds/removes one MapLibre `IControl`
- [components/MapInput/location-value.ts](admin/src/components/MapInput/location-value.ts) — `parseLocationValue`: reads the form value (JSON string or object), `null` without a usable point
- [components/MapInput/poi-layers.ts](admin/src/components/MapInput/poi-layers.ts) — pure, idempotent `syncPoiLayers` for GeoJSON and PMTiles POI sources/layers
- [components/MapInput/SearchBox.tsx](admin/src/components/MapInput/SearchBox.tsx) — Combobox-based search combining Nominatim and POI results
- [components/MapInput/basemap-control.tsx](admin/src/components/MapInput/basemap-control.tsx) and [layer-control.tsx](admin/src/components/MapInput/layer-control.tsx) — MapLibre `IControl` panels
- [services/poi-service.ts](admin/src/services/poi-service.ts) — POI queries, snapping, `LocationFeature`/`AddressDetails` types, address extraction
- [services/geocoder-service.ts](admin/src/services/geocoder-service.ts) — Nominatim forward search and POI search merge
- [hooks/usePluginConfig.ts](admin/src/hooks/usePluginConfig.ts) — fetches plugin config; fallback includes OpenFreeMap `mapStyles` and `[0, 0]` `defaultCenter`
- [utils/maplibreWorker.ts](admin/src/utils/maplibreWorker.ts) — calls `setWorkerUrl()` before the first map; uses `globalThis.strapi?.backendURL` with a root-relative fallback
- [utils/prefixPluginTranslations.ts](admin/src/utils/prefixPluginTranslations.ts) — leaves keys starting with `global.` unprefixed (Strapi's Settings > Plugins page reads `global.plugins.maplibre-field.description` in its own namespace)
- [components/PluginIcon.tsx](admin/src/components/PluginIcon.tsx), [components/Initializer.tsx](admin/src/components/Initializer.tsx), [utils/pluginId.ts](admin/src/utils/pluginId.ts), [utils/getTrad.ts](admin/src/utils/getTrad.ts), [translations/*.json](admin/src/translations/) — icon, initializer, IDs/translation keys, i18n (en, de, es, fr, it)

**Server side (`server/src/`):**

- [index.ts](server/src/index.ts), [register.ts](server/src/register.ts) — plugin exports and custom-field registration
- [config/index.ts](server/src/config/index.ts) — configuration export and boot-time `validator`
- [config/schema.ts](server/src/config/schema.ts) — default values, kept as plain values (see Configuration below)
- [types/config.ts](server/src/types/config.ts) — `MapLibreConfig`, `MapStyle`, `POISource`
- [controllers/config.ts](server/src/controllers/config.ts) — returns plugin config to admin
- [controllers/worker.ts](server/src/controllers/worker.ts) — serves maplibre-gl worker files (see Worker Loading)
- [routes/admin.ts](server/src/routes/admin.ts) — `GET /config` (authenticated) and `GET /worker/:file` (public, `auth: false` because a browser Worker request cannot send admin credentials)
- [controllers/index.ts](server/src/controllers/index.ts), [routes/index.ts](server/src/routes/index.ts) — controllers/routes registry
- [bootstrap.ts](server/src/bootstrap.ts), [destroy.ts](server/src/destroy.ts) — empty lifecycle hooks

Entry points are defined by `package.json` `exports`: `./strapi-admin` → `admin/src/index.tsx`, `./strapi-server` → `server/src/index.ts`.

### Data Model

Locations are stored as an RFC 7946 **GeoJSON Feature** in a JSON database column: `geometry` is a `Point` with `[lng, lat]` coordinates, and `properties` holds optional fields such as `name`, `address`, `source`, `sourceId`, `sourceLayer`, `category`, `inputMethod`, `metadata`, and `addressDetails`.

`properties.addressDetails` keeps administrative levels (`city`, `county`, `state`, `postcode`, `country`, `country_code`, OSM `admin` levels, `language`) as separate fields built by `extractAddressDetails`. Keys are GeocodeJSON's on purpose; names are localized labels (not stable keys), and `country_code` is the only stable identifier. A point dropped away from any POI keeps `addressDetails` but has no `address` (and no `postcode`); the postcode is kept only when Nominatim's own place is within `poiSnapRadius`, including for custom POIs. Full property definitions and examples live in [admin/src/services/poi-service.ts](admin/src/services/poi-service.ts) and [docs/DATA-MODEL.md](docs/DATA-MODEL.md).

### Worker Loading (maplibre-gl v6+)

maplibre-gl v6 is ESM-only and no longer inlines its Web Worker, so `setWorkerUrl()` must be called before the first map. **Do not** solve worker errors by widening the host app's CSP, using a CDN, or inlining via `?raw`/`?worker&url` — those approaches fail under Strapi's default CSP or `strapi develop`/esbuild.

The current implementation serves `maplibre-gl-worker.mjs` and `maplibre-gl-shared.mjs` from the maplibre-gl copy installed in the host app via [server/src/controllers/worker.ts](server/src/controllers/worker.ts) (exactly those two names are whitelisted; `Cache-Control: no-cache`; path traversal returns 404; read failures log and return 500). The admin builds the URL in [utils/maplibreWorker.ts](admin/src/utils/maplibreWorker.ts) from `${globalThis.strapi?.backendURL ?? ''}/maplibre-field/worker/maplibre-gl-worker.mjs` and passes it to `setWorkerUrl()`. This keeps the worker same-origin and in sync with the main thread without host-app configuration.

From maplibre-gl **6.13** the worker is self-contained and `maplibre-gl-shared.mjs` ships as an empty file on purpose; that is not a broken package. Keep serving the shared file because the dependency range still allows hosts on 6.12 and earlier. Tests must not assert that the shared file is non-empty (only the worker needs content).

### Map Lifecycle and UI Invariants

- **No React wrapper.** Since 1.8.0 the field drives maplibre-gl directly; `react-map-gl` was removed. Do not reintroduce it. `useMaplibreMap` owns the map in state (not a ref), and the camera is uncontrolled: move it with `flyTo`/`easeTo`, not React props.
- **Style swaps use `map.setStyle(url, { diff: false })`.** A diffed swap drops sources/layers but does not fire `style.load`. `isStyleLoaded` is keyed to the URL whose `style.load` actually fired; after it flips, the POI effect calls `syncPoiLayers`.
- **[poi-layers.ts](admin/src/components/MapInput/poi-layers.ts) is pure and idempotent.** Existing GeoJSON sources use `setData`, missing sources/layers are added, and disabled/unneeded ones are removed. It must survive being re-run after every style switch.
- **`pmtiles://` protocol registration is global and happens once at module load; never unregister it.** A field unregistering on unmount broke PMTiles in other map fields still on screen.
- **The location marker is created once per map** with a draggable `maplibregl.Marker`; a separate effect moves it, and `updateValues` also calls `setLngLat` directly because a drag snapping back to the same point would not change coordinates. Clicking the marker deliberately does nothing. Drag/drop uses `inputMethod: 'marker_drag'`.
- **The display is derived from `value`, never copied into state.** The form changes it on its own (discarding changes, switching locale). A value whose `locationKey` this field did not write drops the pick still being looked up. Strapi's props (`label`, `hint`, `error`, `required`, `labelAction`, `disabled`, ref) are honoured like its own inputs; every way of picking a point must check `disabled`.
- **Read-only (`disabled`) means a still map.** No search box, controls or POIs; [useReadOnlyMap.ts](admin/src/components/MapInput/useReadOnlyMap.ts) switches off every gesture on the live map, and the injected stylesheet fades only the canvas, so the pin and the attribution (required by the licences) stay readable. With no location there is no map at all: `useMaplibreMap`'s `enabled` creates it if one arrives.
- **Race guards:** POI viewport requests carry a request id, and location picks use a selection id, so a slow older response cannot overwrite a newer view or pick; check a pick with `isCurrentPick` after every await. Keep these guards when adding async flows.
- **Search/pick behavior:** picking a search result flies with `flyTo` to zoom 15; other ways of placing a point recentre with `easeTo` and do not change zoom. `cameraMovedBySearchRef` prevents the recentring effect from cancelling the search flight; it is set in `updateValues`, only when the write changes the point, so a dropped search never leaves it set. Coordinates are rounded to 7 decimals in `updateValues`.
- **SearchBox uses Strapi's design-system `Combobox`.** `autocomplete="none"` is required (results come from a server); `open` is controlled; searching runs only on explicit Enter/chevron/arrow-key requests, never while typing (Nominatim policy). Backspace and clicks into the field must not trigger searches; `allowCustomValue` prevents blur from clearing the query/results. Keep the source name in words on a second line; the colored dot is only a redundant cue.
- **Controls:** `MapControls` declares top-right controls in explicit order via `useMapControl` (fullscreen above navigation/compass/geolocate; basemap/layer controls sit below). `useMapControl` builds a fresh control on mount, so StrictMode double-mounts do not duplicate buttons. `useFullscreenPseudo` must be passed to `new maplibregl.FullscreenControl({ pseudo })`; native fullscreen has Firefox/Linux issues.
- **Geolocate control** uses `trackUserLocation: true` (the button toggles location off on second press). Keep the accuracy circle click-through: [MapInput/index.tsx](admin/src/components/MapInput/index.tsx) injects `.maplibregl-user-location-accuracy-circle{pointer-events:none}` because a plain CSS file is extracted by the plugin build and never reaches the browser.
- **Map chrome stays light in both Strapi themes.** Hardcoded colors in `layer-control.tsx` and `basemap-control.tsx` are intentional and must not be wired to `useTheme()` (MapLibre's own controls are white and cannot be restyled without overriding its stylesheet). Do not declare `font-family` there either: panels inherit MapLibre's font on purpose.

### Configuration

Plugin config is set in the host app's `config/plugins.ts` and fetched by the admin via `GET /maplibre-field/config`.

- Defaults in [server/src/config/schema.ts](server/src/config/schema.ts) **must be plain values**, not `{ type, default }` schemas. Strapi merges the default object under the app config with lodash `defaultsDeep`, so a schema would become the option's value.
- Do **not** put default arrays in `schema.ts` (`mapStyles`, `defaultCenter`): `defaultsDeep` merges arrays index by index into the app's. The admin fallback in [usePluginConfig.ts](admin/src/hooks/usePluginConfig.ts) supplies OpenFreeMap and `[0, 0]` when unset.
- Validation lives in [server/src/config/index.ts](server/src/config/index.ts); types live in [server/src/types/config.ts](server/src/types/config.ts); [tests/server/config.test.ts](tests/server/config.test.ts) reproduces Strapi's merge/validate flow.
- Options: `mapStyles` (id/name/url/isDefault; default style starts the map, else first), `defaultZoom`/`defaultCenter`, `geocodingProvider`/`nominatimUrl`, `poiSources` (`geojson` or `pmtiles` with `sourceLayer`), POI behavior (`poiDisplayEnabled`, `poiMinZoom`, `poiMaxDisplay`, `poiSearchEnabled`, `poiSnapRadius`), and `useFullscreenPseudo` (default `true`).
- When adding/changing an option, update [docs/CONFIGURATION.md](docs/CONFIGURATION.md) (and [docs/POI.md](docs/POI.md) for POI options) together with types, defaults, validation, and tests.

### Nominatim

All Nominatim requests go through [services/poi-service.ts](admin/src/services/poi-service.ts) and [services/geocoder-service.ts](admin/src/services/geocoder-service.ts); change providers/parameters there, not in components. Requests use `format=geocodejson`, carry the editor's admin locale as `accept-language`, and **must not send custom headers such as `User-Agent`** — this runs in the browser, where Chromium silently drops `User-Agent` and other browsers turn it into a CORS preflight; the browser's `Referer` already satisfies Nominatim's policy. Respect rate limits; for production traffic, point `nominatimUrl` at a self-hosted instance (see [docs/CONFIGURATION.md](docs/CONFIGURATION.md)).

## Testing

Tests use **Vitest**: jsdom by default for admin tests, with server tests opting into Node via a `@vitest-environment node` docblock. Run `npm test` or `npm run test:watch`.

- [tests/setup.ts](tests/setup.ts) mocks `@strapi/strapi/admin`, polyfills `IntersectionObserver`/`ResizeObserver`/pointer capture, and provides a `window.maplibregl` placeholder.
- Suites live under `tests/admin/{components,services,utils}` and `tests/server` (including config, worker controller, and admin worker URL tests). `maplibre-gl`/`pmtiles`/Strapi/geocoder mocks are declared inline per suite with `vi.mock`; there is no shared mock directory.
- Component tests only exercise the mock MapLibre, so WebGL rendering, tiles, fullscreen, geolocation, Nominatim network behavior, and CORS on a PMTiles host still need verification in a real Strapi app.
- Vitest aliases `@strapi/design-system` and `@strapi/ui-primitives` to their ESM builds because their CJS entrypoints are misdeclared; keep those aliases when updating the design-system dependency.

## Documentation Map

Keep user-facing documentation in sync with behavior changes:

- [docs/CONFIGURATION.md](docs/CONFIGURATION.md) — plugin options, map styles, geocoding/language, POI options, CSP/security middleware and worker endpoint
- [docs/POI.md](docs/POI.md) — custom POI sources, GeoJSON/PMTiles setup, layer control, search, troubleshooting
- [docs/USAGE.md](docs/USAGE.md) — editor workflows: adding a field, search, POI click, double-click, marker drag, readonly fields, i18n, layer control
- [docs/DATA-MODEL.md](docs/DATA-MODEL.md) — stored GeoJSON Feature, every property/address detail, validation, filtering examples
- [README.md](README.md), [CONTRIBUTING.md](CONTRIBUTING.md) — setup and contributor guidance

## Files Not to Modify

- `node_modules/` — dependencies
- `dist/` — build output (gitignored)
- `*.cache`, `build/` — build artifacts (gitignored)
- [`package.json`](package.json) `exports` field — required for Strapi v5 compatibility

## Publishing

The package is published to npm as `@premiate/strapi-plugin-maplibre-field`. **Never run `npm publish` locally.** Pushing a `v*.*.*` tag runs [.github/workflows/publish.yml](.github/workflows/publish.yml), which tests on Node 22, 24, and 26, then publishes with npm Trusted Publishing (OIDC, `--provenance`; no npm token or 2FA).

### Release Steps

Releases are one commit named after the version plus an annotated tag:

```bash
# 1. On an up-to-date, clean main after CI is green
git checkout main && git pull

# 2. In CHANGELOG.md, add "## [X.Y.Z] - YYYY-MM-DD" under "## [Unreleased]",
#    leaving Unreleased empty above it

# 3. Bump without tagging (npm version refuses with CHANGELOG.md modified)
npm version X.Y.Z --no-git-tag-version
git diff package-lock.json   # only the version lines should change
git add CHANGELOG.md package.json package-lock.json
git commit -m "X.Y.Z"
git tag -a vX.Y.Z -m "X.Y.Z"

# 4. Verify before pushing: the tag publishes by itself once pushed
npm run lint && npm run format:check && npm run typecheck && npm ci --dry-run && npm run build && npm run verify && npm test && npm pack --dry-run

# 5. Push (the npm environment may pause the publish job for manual approval)
git push origin main
git push origin vX.Y.Z

# 6. Approve the deployment in the workflow run, if it is waiting. The workflow then publishes
#    to npm and creates the GitHub release: title = tag, notes = the version's CHANGELOG section
gh release view vX.Y.Z
```

The publish job targets the `npm` environment: if required reviewers are configured, approve the deployment in the workflow run before `npm publish` proceeds. The npm Trusted Publisher configured for this repository must allow that environment — leave its environment field blank or set it to `npm`.

Watch the **Publish to npm** workflow after pushing; the job log line `+ @premiate/strapi-plugin-maplibre-field@X.Y.Z` is the proof the publish succeeded (the registry's `latest` may lag for a few minutes). The `github-release` job runs only after a successful publish and marks the version as Latest. If it fails, re-run that job alone: the npm version is already out and must not be published again.

Choose the version by impact on the host app: patch for fixes, minor for non-breaking dependency/peer changes (e.g. dropping react-map-gl and adding a peer), major if an app that works today would stop working.

### What Gets Published

`package.json`'s `files` whitelist controls the tarball; there is no `.npmignore`. It must contain only `dist/` (compiled JS CJS+ESM and type definitions), `README.md`, `LICENSE`, and `package.json`. `npm pack --dry-run` shows the exact list; a package well over ~70 kB means something slipped in.

`CHANGELOG.md` and `logo.png` are not published, matching Strapi's own plugins (`dist/` + README + LICENSE). Both stay in the repository: the README loads the logo from GitHub at `raw.githubusercontent.com/.../main/logo.png` — do not delete `logo.png`. See [CHANGELOG.md](CHANGELOG.md) for migration notes.
