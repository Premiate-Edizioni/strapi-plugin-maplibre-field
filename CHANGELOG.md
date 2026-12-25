# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **Clear the location** - A bin icon beside the copy button empties the field. Until now a location could be moved but not removed. See [USAGE.md](docs/USAGE.md#clearing-a-location).

### Changed

- **An empty field looks empty** - Without a location, the coordinates field showed the centre of the map as if it had been saved. It is now empty, like Name and Address. The pin stays on the map, ready to be dragged to the first point.

### Fixed

- **Every map field was labelled "Map"** - The field looked for its label where Strapi 5 no longer puts it and fell back to "Map", so two map fields in a content type looked the same. It now shows the field's own name, or the label set in "Configure the view". **You will see the label change after updating.**
- **Description, required mark and validation errors were not shown** - The field now shows the description set in "Configure the view", the asterisk of a required field, the validation error, and the localization icon, like Strapi's own fields. A link that points at the field focuses its search box.
- **The map could be edited when the field was read-only** - Strapi tells a field when it is disabled (no permission to update it, the Published tab, a field shared between locales), but the map ignored it: the pin could be dragged and a new place picked. Search, POI clicks, double-click and dragging are now off in a disabled field, and a pick still being looked up when the field becomes disabled is dropped. Panning, zooming, switching basemap or POI layers and copying the coordinates still work.
- **The map did not follow the form** - The field copied its value when it opened and then went its own way: after discarding changes it could still show the discarded point. The pin, name, address and coordinates are now always read from the form value, and a pick still being looked up no longer overwrites a value that changed in the meantime. Nor does it announce a location that was not saved when you move to the Published tab before it is found.
- **A location without `properties` crashed the field** - A value written through the API with only a `geometry` is now shown as a point without name or address. Coordinates that are not numbers, or a latitude beyond ±90, count as no location.

### Removed

- **The plugin's own "Enable localization for this field" checkbox** - It never had an effect: it was saved under `options`, where Strapi does not look. On a localized content type Strapi adds a checkbox of its own, under "Extended settings", and that one works, so the field showed two with the same name. **If you had ticked the plugin's checkbox, the field was never localized:** tick Strapi's one if you want a different location per locale. See [USAGE.md](docs/USAGE.md#localization-i18n). Existing content types behave as before.
- **Edit-view layout hook** - It was meant to give the field the full width, but expected data in another shape than Strapi's and never ran. JSON fields already take the full width, so nothing changes on screen.
- **`react-router-dom` peer dependency** - The plugin does not import it. Strapi's admin requires it on its own, so there is nothing to change in your app.

## [1.10.3] - 2026-12-16

### Fixed

- **The basemap buttons were unreadable in Strapi's dark theme** - The labels of the basemap switcher (bottom left) declared no colour, so they took the admin theme's text colour: white in dark mode, on the map's white control. They now set `#333`, like the layer panel, because the map's controls stay light whatever the admin theme.

### Changed

- **CI pins npm 11 again** - 1.10.2 moved the pin to npm 12 saying it was the npm Node 26 LTS ships. It is not: Node 26, like Node 24, ships npm 11 (26.14.0 comes with npm 11.21.3). The claim came from one local install that answered npm 12, not from Node's release index. So the lockfile was being written with npm 11 and read in CI with npm 12, the mismatch the pin exists to prevent. Every job pins npm 11 again; CI still takes the latest Node of each line. Dev-only change — not part of the published package.

## [1.10.2] - 2026-11-14

### Fixed

- **Strapi refused to start unless every option was set** - The plugin's defaults were written as a schema (`{ type, default }`), but Strapi merges `config.default` into the app's config as plain values. An option the app left out therefore received the schema object instead of its default: `defaultZoom`, `defaultCenter`, `poiMinZoom`, `poiMaxDisplay` and `poiSnapRadius` failed validation and stopped the boot, `mapStyles` did too, so the documented OpenFreeMap fallback never applied, and a missing `nominatimUrl` sent searches to `[object Object]/search`. The defaults are now plain values, every option can be left out, and a test runs the config through the same merge Strapi does.

- **The layers button was invisible in Strapi's dark theme** - The icon was an inline SVG drawn with `currentColor`, and its button declared no colour, so it took the admin theme's button colour: white in dark mode, on the map's white control. It is now drawn the way MapLibre draws its own icons, as a `background-image` with the colour baked in, so nothing is inherited from the admin theme.

### Changed

- **CI pins npm 12** - The lockfile has to be written and read by the same npm, so CI installs one npm in every job instead of taking whatever each Node in the matrix ships. The pin moves from npm 11, which Node 24 ships, to npm 12, which Node 26 LTS ships. npm 12 needs Node `^22.22.2 || ^24.15.0 || >=26`, so CI now always takes the latest Node of each line instead of an older one cached on the runner. Dev-only change — not part of the published package, and nothing changes in which npm or Node your app can use.

## [1.10.1] - 2026-11-02

### Changed

- **The map has the outline of a Strapi input** - The frame around the map had the rounded corners of the design system but no border, so it stood out from the fields under it. It now draws the same 1px `neutral200` outline they do.

### Fixed

- **Every search result from a POI layer had a red dot** - Since 1.9.0. The dot should repeat the colour of the layer a result comes from, but it looked the layer up by the feature's own id instead of the layer's, so it never found it and fell back to red. A PMTiles layer in light blue showed red in the results. It started when search results began saving the same source fields as a click (`source` for the layer, `sourceId` for the feature).

- **The map sometimes failed to load with "Style is not done loading"** - Since 1.8.0. The map opens with the default style while the plugin config is still being fetched, and swaps to the configured style when it arrives. If the first style had already loaded by then, the POI layers were drawn in the same moment as the swap, on a style that was not ready, and `addSource` threw. It depended on which came first, the style or the config, so reloading the page could clear it. The style now counts as loaded only for the URL whose `style.load` has fired, and that is decided while rendering, so no POI layer is drawn on a style that has just been replaced.

- **The map was too tall for a laptop screen** - The map was a fixed 500px, which made the whole field about 850px tall: on a laptop it could not be seen at once. Its height now follows the window, between 280px and 440px (45% of the window height), so search and map stay within the 512px Strapi gives its own tallest inputs. Fullscreen is still there for detailed work.

- **Layers at the end of a long POI list could not be selected** - The POI layers panel opened next to its button, ~185px below the top of the map, and was up to 300px tall, so with ten or more layers it reached the map's bottom edge, where the map cuts it off. On a shorter map, scrolling to the end of the list left the last layers under that edge. The panel now opens at the top of the map, is never taller than the map, and fits again when the map is resized, so every layer can be reached at any map height and in fullscreen.

### Documentation

- **README and screenshots** - Both screenshots retaken in the light theme with the current field: the shorter, outlined map, the POI layers panel at the top, a PMTiles layer and the copy button. Every image now has alt text, and `USAGE.md` links its screenshot through `raw.githubusercontent.com` like the README, so it renders outside the repository too. The README states Node 22 to 26 as the `engines` field does, names the basemap switcher and the copy button, and no longer repeats the POI feature list in a section of its own.

## [1.10.0] - 2026-10-27

### Added

- **Copy coordinates** - A button in the coordinates field copies the point as `latitude, longitude`, ready to paste into openstreetmap.org, Google Maps or the field's own search box. See [USAGE.md](docs/USAGE.md#readonly-fields).

- **Coordinates in the search box are used as they are** - Typing or pasting `45.4601, 9.1901` (latitude first, as Google Maps and openstreetmap.org copy them) now places the point exactly there, like a double-click: it snaps to a POI within `poiSnapRadius`, otherwise the coordinates themselves are saved with `inputMethod: "coordinates"`. They used to go to Nominatim, which saved the nearest OpenStreetMap object instead. Other formats still go to Nominatim.

### Changed

- **One coordinates field, latitude first** - The separate Longitude and Latitude fields below the map are now a single read-only "Latitude, longitude" field, in the order of openstreetmap.org and Google Maps, showing exactly what the copy button copies. Only the display changed: the saved value is still `[longitude, latitude]`, as GeoJSON requires.

### Fixed

- **Points placed on the map were saved with ~15 decimals** - A double-click or marker drop away from any POI saved MapLibre's raw floating-point coordinates (e.g. `41.85624318419025`). Every saved point is now rounded to 7 decimals (about 1 cm), the precision OpenStreetMap and Nominatim use, so the stored value, the coordinates field and the copied text agree. Locations saved earlier keep their coordinates until they are edited.

## [1.9.0] - 2026-10-22

### Added

- **City, region and country as separate fields** - Locations now carry `properties.addressDetails` (`city`, `county`, `state`, `postcode`, `country`, `country_code`, the OSM `admin` levels, and the `language` the names came in), so content can be grouped and filtered by place. A double-click or marker drop away from any POI now keeps them too, without the postcode, from the lookup it already made. Custom POI sources get them from one Nominatim lookup at the point, with the postcode only when Nominatim's place is within `poiSnapRadius`. `address` is unchanged, and locations saved earlier are not filled in. See [DATA-MODEL.md](docs/DATA-MODEL.md#addressdetails-object-optional).

- **Addresses from OpenStreetMap sources** - A custom POI source without an `address` property now gets one from its OSM `addr:*` tags (`addr:street`, `addr:housenumber`, `addr:postcode`, `addr:city`…), composed like a Nominatim address. Sources exported from OpenStreetMap used to be saved with no address at all. A source's own `address` still wins. See [POI.md](docs/POI.md#optional-fields).

### Fixed

- **A custom POI picked from the search was saved with the wrong source fields** - It got `source: "custom"` instead of the layer's id, the layer's id in `sourceId` instead of the POI's, and, for PMTiles sources, the vector layer name in `sourceLayer` instead of the source's name. It now saves the same three values as a click on the same POI, and no `address` at all when the POI has none, where it used to save `""`. Locations saved earlier keep the old values.

- **A slow answer could overwrite a newer pick** - Two quick double-clicks or marker drops in a row could leave the field on the first point, when its Nominatim answer arrived last. The latest pick now always wins.

### Changed

- **Smaller npm package** - `CHANGELOG.md` and `logo.png` are no longer shipped; neither was read from the package. The changelog is linked from the README.
- **Tested against maplibre-gl 6.15** - From 6.13 its worker no longer needs `maplibre-gl-shared.mjs`, which now ships empty. The plugin still serves it for apps on an older 6.x.

## [1.8.0] - 2026-09-30

### Fixed

- **Closing one map field broke PMTiles layers in the others** - Each field unregistered the `pmtiles://` protocol when it unmounted, and maplibre-gl keeps one protocol table for the whole page. With two map fields on screen — a repeatable component, or two fields on one content type — removing one left the rest unable to load PMTiles POI layers. The protocol is now registered once and never removed.

- **POIs did not appear until the map was moved** - The field loaded the POIs for the opening view on the map's `load` event, subscribing only after the map existed; when the map had already loaded by then, the event never came and the layers stayed empty until the first pan or zoom. They are now loaded as soon as the map is there.

- **Switching basemap loaded the new style twice** - The style was set once by the basemap control and again by the React wrapper reacting to the same change.

- **POIs from a view the map had already left could replace the current ones** - Moving the map while a POI source was still answering started a second request, and whichever answered last won — so a slow answer for the previous view could overwrite the POIs of the current one. Only the answer for the latest view is drawn now.

### Changed

- **`react-map-gl` is no longer a dependency** - The field now drives maplibre-gl directly. The wrapper added little over what the field already did through the map's own API, and it had been the cause of two past bugs: a runtime crash against maplibre-gl v6, and a fullscreen option it silently dropped. Installing the plugin no longer pulls `react-map-gl`, its Mapbox counterpart, or the older copy of MapLibre's style specification they depended on. Nothing changes in how the field is configured or in the data it stores.

- **Panning and zooming no longer re-render the field** - The camera used to be mirrored into React state on every frame of a pan or zoom, re-rendering the whole field each time. MapLibre now keeps the camera on its own.

- **`react-intl` is declared as a peer dependency** - The field uses it for every label, but it was declared nowhere, so the build bundled a private copy of it into the plugin. It now comes from your Strapi app, as `@strapi/sdk-plugin` intends, and the admin bundle is about 20 kB smaller.

- **React 17 is no longer listed as supported** - The peer range said `^17.0.0 || ^18.0.0`, but the field is built on `@strapi/design-system` 2, which requires React 18, so a React 17 app could never have run it. The range is now `^18.0.0`; nothing changes for any app that works today.

## [1.7.0] - 2026-08-26

### Fixed

- **A search result's source dot ignored the dark theme** - The grey marking an OpenStreetMap result was a literal colour value, so it stayed light-theme grey while the text beside it followed the panel. It is now taken from the theme, like the rest of the dropdown. Colours you configure for your own POI layers are untouched — those are your data, not the admin's palette.

- **The map field's label was not a label** - The heading above the map reproduced the design system's label styling by hand and rendered a `<span>`, where every other field in the edit view renders a `<label>`. It now uses the design system's own, so it will also follow any future change to how Strapi styles field labels instead of drifting away from them.

### Changed

- **The field has its own icon** - The Content-Type Builder showed Strapi's generic `PinMap`, the same pin any other plugin could pick, so nothing in the picker said which field was this one. It is now the MapLibre mark.

- **The plugin has a logo of its own** - `logo.png` was a rendering of the Content-Type Builder tile: a light panel with a wide margin, which is right for a field picker and wrong for a Marketplace listing, where the site draws a 1px frame around every logo and a pale, inset image reads as an image lost inside a box. The new one fills its square edge to edge, so that frame sits flush against the artwork instead of standing off it.

  What it shows is the MapLibre mark above the rows of a form: the first row has no label because it is the field the pin fills, the two below are the other fields of the content type. It says "a map field" rather than "a map", which is the one thing that distinguishes this plugin from the other custom fields it sits beside.

- **The field's description says what the field stores** - It now reads "Geographical point on an interactive MapLibre map". The five translations have been updated.

- **The plugin's description on Settings > Plugins is translated** - It now reads "Add a location field to your content types using MapLibre: pick a point on an interactive map or search for an address.", and is translated into the five languages the plugin ships.

- **The POI layer panel uses the map's font** - It asked for `system-ui`, which matched neither the admin panel's font nor MapLibre's. It now inherits the map's, like the attribution and scale bar beside it. The map's controls stay light in both Strapi themes on purpose: they sit over a map canvas that is light whatever the admin theme says, the way openstreetmap.org's own controls do.

- **Dead backward compatibility removed** - `engines` no longer claims to accept npm 6, a floor that was never true and told consumers nothing. The worker setup dropped its `maplibre-gl < 6` guard: `dependencies` pins `^6.4.1`, so v5 could not be installed and that branch could never run — the test exercising it went with it. Two option descriptions still named a `v5.18.0+` requirement, meaningless against a 6.4.1 floor, and one of them was shown to users in the configuration reference.

  The supported range is unchanged and is what CI verifies on every push: **Node 22, 24 and 26**.

## [1.6.0] - 2026-08-24

### Added

- **The search results work with the keyboard** - The dropdown was a list of clickable `<div>`s: mouse only, with no `listbox`/`option` roles and nothing announced to a screen reader. It is now the design system's `Combobox` — arrow keys, Enter to pick, Escape to dismiss, and a loading and empty state that are announced. Searching still happens only on Enter or a click on the chevron, never while typing: Nominatim's usage policy rules out autocomplete-style querying.

- **Each result says where it came from** - Two lines per result: the name, then the source in words and the address (`Skatespots · Via Sammartini, Milano`, `OpenStreetMap · Ladakh, India`). The coloured dot now repeats that instead of being the only way to tell your layers from OpenStreetMap.

- **Geocoding follows the admin panel's language** - The same point comes back as `Mailand, Italien` for a German panel and `Milano, Italia` for an Italian one. The stored `address` is therefore in whichever language its editor used — a human-readable label, not a stable key. The coordinates remain the stable value.

### Fixed

- **Saved addresses were unreadable** - `address` was Nominatim's `display_name` verbatim, which is not a postal address: a hotel in Milan was stored as `21 House of Stories - Milano Città Studi, 24, Via Enrico Noë, Buenos Aires - Venezia, Municipio 3, Milano, Rodano, Milano, Lombardia, 20133, Italia`. It is now composed from postal fields only — `Via Enrico Noë 24, 20133 Milano, Lombardia, Italia`. Search results were affected too, where that same string served as both the name *and* the address of every hit. Field order is deliberately the same for every country; rendering per local convention is left to consumers.

- **Fullscreen produced a frozen, uninteractive map on Firefox/Linux** - `useFullscreenPseudo` had never taken effect: react-map-gl's `<FullscreenControl>` accepts `pseudo` in its prop types but never passes it on, so every map used the native Fullscreen API. The control is now built directly on MapLibre and the documented default applies.

- **Placing a point threw away the zoom** - Double-clicking, dragging the marker or picking a POI while zoomed in flew the camera back out to a hardcoded zoom 15, and silently undid the search's own animation. Only a search result moves the zoom now; everything else recentres where you are.

- **The pin could not be dragged once geolocation was on** - MapLibre sizes the geolocate accuracy circle to the reported accuracy, and desktop browsers locate by Wi-Fi or IP, so the circle routinely covered the viewport and swallowed the mousedown meant for the pin. It is decorative, and now click-through.

- **Double-clicking produced no address unless custom POI sources were configured** - The Nominatim lookup that resolves the basemap's own POIs ran *inside* the loop over custom layers, so with no `poiSources` it never ran at all and a double-click landing exactly on a hotel saved bare coordinates. It now runs once per gesture — which also stops an app with three layers from firing three identical reverse-geocoding requests at a service capped at one per second.

- **A search was lost when focus moved to another field** - On blur the combobox reverted its text to the selected option's label and, having none, emptied the box, discarding the query and its results.

- **A search that found nothing gave no feedback** - Both the "no results" message and the loading state were unreachable code, leaving the interface unchanged for the seconds a Nominatim call can take. Also fixes two Spanish strings that fell back to their message ids.

### Changed

- **The fields below the map have a fixed shape** - One slot used to change its label *and* its meaning between "Address" and "POI Name", with a second row appearing and disappearing beneath it, so the layout shifted under the pointer. There are now always four: `Name`, `Longitude`, `Latitude`, then `Address`, each holding one property and empty when there is none.

- **Everything the interface says is translated** - Selection notifications were built by hand in English and joined with a dingbat (`Skatespots ➙ Bump al Monumentale`); arrows used this way stand in for a preposition, and prepositions differ per language. They are now full sentences in all five languages, as are the snap and search messages and the POI layer control's panel and button. Snapping to a POI also raised *two* notifications for one gesture; it now raises one.

- **The geolocate button is a switch** - A second press turns location off and clears the dot and the accuracy circle, the way openstreetmap.org behaves. Before, it only ever re-centred and nothing could dismiss the overlay short of reloading.

- **The map's controls have a declared order** - Fullscreen, which acts on the container, above zoom, compass and geolocate, which act on the view. Previously the order was decided by whichever control happened to mount first.

- **Clicking the location marker no longer raises a notification** - It reported the coordinates, which are shown permanently in the fields below the map.

- **Documentation and screenshots** - Both screenshots retaken against the zero-config default, at a third of their former weight. Every guide corrected against the code: the search runs on Enter and nothing said so; a selected POI marker never turned orange; `mapStyles`' documented default was never the one the plugin ships; and three notification strings, the stored-value examples and CONTRIBUTING's Nominatim contract were all out of date. README links are now absolute — relative ones 404 on the Strapi marketplace, which renders them verbatim against its own domain.

### Internal

Implementation details behind the entries above, with no behaviour of their own to notice.

- **Nominatim requests moved to `format=geocodejson`** from `jsonv2`/`json`. Of the four formats offered it is the only one that normalises address keys across countries (`street`, `housenumber`, `city`) instead of returning raw OSM tags. Photon and Addok emit the same names, so a different backend can be swapped in without changing how responses are read. Self-hosted instances need no change.
- **`searchNearbyPOIsForSnap()` split into `searchNearbyCustomPOIs()`** - it used to query Nominatim *and* one custom source, which is what tied the two together in the double-click bug above.
- **Dead code removed** - a `namedetails` branch that required a parameter the plugin never sent, and five translation keys (`search`, `search.button`, `geocoding.*`) read by nothing.
- **Lint and format now cover `tests/`** - the rules for that folder existed but the scripts never looked there, which is how a Prettier violation sat on `main` until it was noticed by hand. Dev-only — not part of the published package.

## [1.5.0] - 2026-08-21

### Added

- **Draggable main marker** - The location marker can now be dragged to a new position directly on the map, instead of only being repositioned via search, POI click, or double-click. Dropping the marker snaps to a nearby POI within the configured `poiSnapRadius`, same as double-clicking the map; otherwise only the new coordinates are saved (`inputMethod: "marker_drag"`).

### Fixed

- **Redundant `User-Agent` header on Nominatim requests** - Both geocoding services set a `User-Agent` on their `fetch()` calls, with two values that had drifted apart (one still pinned at a hardcoded `1.0.0`). The header was doing no good and some harm: this code runs in the browser, where Chromium silently drops a `User-Agent` set on `fetch()` ([crbug 571722](https://crbug.com/571722)), and where it _is_ honoured it is not CORS-safelisted — turning every geocoding call into a preflight `OPTIONS` plus the `GET`, against a service whose usage policy caps clients at 1 request per second. That policy asks for "a valid HTTP Referer **or** User-Agent identifying the application", and the browser already sends the CMS origin as `Referer`, so dropping the header keeps the plugin compliant while halving the request count on Firefox and Safari. The reasoning is recorded next to the code, and pinned by tests, so it is not reintroduced.

### Changed

- **maplibre-gl** - Updated from `^6.0.0` to `^6.4.1`. Non-breaking minor/patch releases; no code changes required. The floor was raised in three steps, each for a fix that affects a path this plugin depends on:
  - `6.3.0` - `map.queryRenderedFeatures()` could throw an _"Out of bounds"_ error due to a race condition while tile data was still loading — the plugin calls it on every map click, marker drag, and when snapping to PMTiles POI sources, i.e. exactly while the user is panning and tiles are in flight. 6.3.0 also types the map event emitter (`map.on`/`once`/`listens`), which the plugin's `moveend`/`zoomend`/`mouseenter`/`mouseleave` handlers already satisfy.
  - `6.4.0` - Default draggable markers became keyboard-focusable and movable with the arrow keys, which the main location marker's `draggable` prop now relies on for accessibility.
  - `6.4.1` - Fixed `DOM.sanitize` leaving a second dangerous attribute (e.g. `ontoggle`) behind when removing consecutive attributes from an element.

  Remaining changes in this range (GPU texture leak on `ImageSource`/`VideoSource`/`CanvasSource`, terrain gesture and globe zoom/pan fixes, `fill-extrusion-rounded-corner-distance`, symbol-matching performance) do not touch features used here — the plugin never enables globe projection.
- **pmtiles** - Updated from `^4.4.0` to `^4.5.0`. No API change; 4.5.0 aborts pending directory requests once all dependent tile requests are cancelled, which trims orphaned network traffic when panning quickly over PMTiles POI sources.
- **Service test coverage** - Added 41 tests for `poi-service.ts` and `geocoder-service.ts`, the two modules that were previously untested (suite now 67 tests). They cover the Haversine distance maths, GeoJSON↔POI conversion, the Nominatim radius filter, viewport bounds filtering and distance sorting, the absence of custom request headers described above, and the graceful-degradation paths where a failing POI source must not take the search down with it. Both suites run under `@vitest-environment node` and stub `fetch` with `vi.stubGlobal` — no network access, no DOM, no extra dependency. This was the coverage the Jest→Vitest migration unblocked: neither module could be exercised while `maplibre-gl` was replaced by a hand-written CJS stub. Dev-only change — not part of the published package.
- **Test runner** - Migrated from Jest to Vitest. `maplibre-gl` v6 and `pmtiles` v4 are ESM-only, and ts-jest's CJS transform forced a hand-written `maplibre-gl` stub in `tests/__mocks__/` that stood in for the real module in every suite; Vitest loads ESM natively, so that stub is gone. It also shares Vite's resolver with `strapi-plugin build`, removing the second, differently-behaving module-resolution path — the same class of mismatch behind the worker-loading issues documented in CLAUDE.md. `jest`, `jest-environment-jsdom`, `ts-jest`, `@types/jest`, `identity-obj-proxy` and the now-unused `ts-node` were replaced by `vitest` + `jsdom`. `npm test` runs the same 23 tests; `npm run test:watch` replaces `npm test -- --watch`. `tsconfig.json` gained `module: esnext` / `moduleResolution: bundler` / `esModuleInterop` to match how the code is actually bundled, which also made `tsc --noEmit` pass for the first time. Dev-only change — not part of the published package.
- **ESLint** - Updated from `^8.57.0` to `^10.8.0`. Migrated `.eslintrc.js` to flat config (`eslint.config.js`), required by ESLint 10 (legacy config format was removed with no opt-out). `@typescript-eslint/parser` and `@typescript-eslint/eslint-plugin` replaced by the unified `typescript-eslint` package. Dev-only change — not part of the published package.
- **jsdom** - Updated from `^29.1.1` to `^30.0.1`. Requires Node `^22.22.2 || ^24.15.0 || >=26.0.0`, already satisfied by the CI matrix (22, 24, 26) and this plugin's `engines.node`. No test changes required. Dev-only change — not part of the published package.
- **react-router-dom (lockfile resolution)** - Bumped the resolved version from `6.30.4` to `6.30.6` within the existing `^6.0.0` peer range, fixing a GitHub-reported open redirect leading to XSS (vulnerable range `>=6.30.2,<=6.30.4`). The declared peer range is unchanged, so apps depending on an older Strapi-bundled `react-router-dom` are unaffected.

## [1.4.1] - 2026-07-30

### Fixed

- **README screenshots not rendering on Strapi Marketplace** - Image links used GitHub `/blob/` URLs, which resolve to an HTML page rather than the raw image outside GitHub's own UI. Switched to `raw.githubusercontent.com`.

## [1.4.0] - 2026-07-30

### Changed

- **Minimum Node.js version raised to 22** - `engines.node` is now `>=22.0.0 <=24.x.x` (was `>=20.0.0`). Node 20 (LTS "Iron") reached end-of-life in April 2026. **Installing on Node 20 will fail** — upgrade Node before upgrading the plugin.
- **maplibre-gl** - Updated from `^5.21.0` to `^6.0.0` (ESM-only); imports switched to namespace form (`import * as maplibregl`). v6 no longer inlines its web worker, so the plugin now points `setWorkerUrl()` at its own same-origin endpoint (see _Added_). **No action required in your app**: neither the `contentSecurityPolicy` settings in `config/middlewares.ts` nor any Vite configuration need to change. The call is version-guarded and is skipped on maplibre-gl v5, which bootstraps its own worker internally.
- **react-map-gl** - Updated from `^8.1.0` to `^8.1.2`. Versions `8.1.0`/`8.1.1` crashed at runtime against maplibre-gl v6 due to an [upstream bug](https://github.com/visgl/react-map-gl/issues/2597) (`map.transform` removed in v6); fixed in `8.1.2`.
- **pmtiles** - Updated from `^4.4.0` to `^4.4.1` (patch release, no API change).
- **Source type label in the layer panel** - The `GEOJSON`/`PMTILES` label now uses a 9px font (was 10px) with wider letter spacing, so it reads as a tag rather than competing with the layer name.
- **Development toolchain** - Updated `@strapi/sdk-plugin`, `typescript`, `@typescript-eslint/*`, `@testing-library/react` (`^14.0.0` → `^16.3.2`) and `@testing-library/jest-dom` (`^6.0.0` → `^7.0.0`, requires Node ≥22). Development dependencies only — no effect on the published bundle.

### Added

- **Same-origin worker endpoint** - The plugin server exposes `GET /maplibre-field/worker/:file`, serving maplibre-gl's `maplibre-gl-worker.mjs` and `maplibre-gl-shared.mjs` from the copy your app has installed. Note for security reviews and reverse-proxy allowlists: the route is **unauthenticated**, because the browser's `Worker` loader cannot send admin credentials. It serves only those two public maplibre-gl files, and no other path.

### Documentation

- **README POI section** - Clarified that POI sources support both GeoJSON URLs (static file or API endpoint) and PMTiles vector tile archives

## [1.3.0] - 2026-04-12

### Added

- **PMTiles POI sources** - `poiSources` now supports `type: 'pmtiles'` in addition to `'geojson'`. PMTiles sources are rendered natively by MapLibre via HTTP range requests — no tile server required. Requires `sourceLayer` to identify the vector layer inside the archive.
- **Source type label in layer legend** - The layer control panel now shows `GEOJSON` or `PMTILES` next to each layer name so editors know what kind of data they are toggling.
- **Improved field layout below map** - Fields below the map use a native CSS flex layout: Address/POI Name (50%) + Longitude (25%) + Latitude (25%) on the first row; Full Address (100%) on a second row when a POI with address is selected.

### Fixed

- **Layer control panel closes on toggle** - Clicking a layer item to show/hide it no longer closes the panel. Root cause was a combination of `document.addEventListener('click')` accumulating across re-renders, an unstable `handleLayerToggle` reference causing the control to be recreated on every toggle, and `stopPropagation()` interfering with MapLibre's event system. Fixed by: registering the outside-click listener once in `onAdd()` using `mousedown` instead of `click`; wrapping `handleLayerToggle` in `useCallback`; removing all `stopPropagation()` calls.

### Changed

- **Field layout uses native flex** - Replaced Strapi `Grid.Root`/`Grid.Item` with a plain `div` flex container to avoid `gridCols` sizing inconsistencies inside the edit view.

## [1.2.2] - 2026-03-20

### Fixed

- **__publicField is not defined** - Unpinned `maplibre-gl` from `5.16.0` now that class field declarations are fixed upstream ([#7283 @maplibre/maplibre-gl-js](https://github.com/maplibre/maplibre-gl-js/pull/7283)) and compatibility for ES2020 is guaranteed.

## [1.2.1] - 2026-02-22

### Added

- **Full-width map field** - Map field now spans all 12 columns in the edit view layout for better usability
- **Rebalanced info grid** - Place name (6 cols), longitude (3 cols), latitude (3 cols) instead of 8-2-2

### Fixed

- **Admin route security** - Protected `/config` endpoint with `policies: ['admin::isAuthenticatedAdmin']` to allow access to every Strapi authenticated role and prevent unauthorized access
- **Vite/esbuild class field transpilation** - Removed ES2022 class field declarations from `BasemapControl` and `LayerControlImpl` to prevent `__publicField is not defined` runtime error when Strapi's Vite pre-bundles the plugin with esbuild targeting below ES2022
- **MapLibre GL pinned to v5.16.0** - Pinned exact version to avoid `__publicField` runtime error with newer releases that use ES2022 class fields
- **Prettier formatting** - Fixed line length violation in config schema

### Changed

- **Node.js support** - Extended compatibility to Node.js 24.x (>=20.0.0 <=24.x.x)
- **TypeScript** - Updated from ^5.0.0 to ^5.5.0
- **ESLint** - Updated from ^8.0.0 to ^8.57.0
- **PMTiles** - Updated from v4.3.2 to v4.4.0

### Known issue: `__publicField is not defined` in Strapi dev mode

`maplibre-gl` v5 uses ES2022 class field declarations internally (e.g., in the MLT codec). Strapi's Vite dev server does not set `optimizeDeps.esbuildOptions.target` to match its modern `build.target`, so esbuild may transpile these fields into `__publicField()` helper calls that fail at runtime. For this reason `maplibre-gl` is pinned to `5.16.0`.

This is an upstream issue at the intersection of Strapi, Vite 5, and maplibre-gl v5. It may be resolved by a future release of any of these projects.

**Workaround:** create `src/admin/vite.config.ts` in the Strapi host app:

```typescript
import { mergeConfig, type UserConfig } from 'vite';

export default (config: UserConfig) => {
  return mergeConfig(config, {
    optimizeDeps: {
      esbuildOptions: {
        target: 'es2022',
      },
    },
  });
};
```

## [1.2.0] - 2026-01-29

### Added

- **Localized SearchBox component** - New standalone search component with full internationalization support (en, de, fr, it) [[df821d2](https://github.com/Premiate-Edizioni/strapi-plugin-maplibre-field/commit/df821d2)]
- **Geocoder service module** - Centralized geocoding logic in dedicated `geocoder-service.ts` [[7025954](https://github.com/Premiate-Edizioni/strapi-plugin-maplibre-field/commit/7025954)]

### Changed

- **Geocoder architecture** - Moved search box outside map component to fix form submission conflicts and improve UX [[7025954](https://github.com/Premiate-Edizioni/strapi-plugin-maplibre-field/commit/7025954)]
- **Map attributions system** - Replaced custom credits control with MapLibre's native `AttributionControl` that automatically reads attributions from map style JSON [[ba7a18d](https://github.com/Premiate-Edizioni/strapi-plugin-maplibre-field/commit/ba7a18d)]
- **Default map provider** - Switched from MapLibre demo tiles to OpenFreeMap for more reliable public tile service [[f718470](https://github.com/Premiate-Edizioni/strapi-plugin-maplibre-field/commit/f718470)]
- **SearchBox styling** - Fully adapted to Strapi Design System for consistent UI/UX [[5059b4e](https://github.com/Premiate-Edizioni/strapi-plugin-maplibre-field/commit/5059b4e), [f2bf749](https://github.com/Premiate-Edizioni/strapi-plugin-maplibre-field/commit/f2bf749)]
- **Marker color** - Aligned marker color to match Strapi's primary color palette [[06f47cf](https://github.com/Premiate-Edizioni/strapi-plugin-maplibre-field/commit/06f47cf)]
- **Screenshot** - Updated to reflect new UI with external SearchBox [[ced9092](https://github.com/Premiate-Edizioni/strapi-plugin-maplibre-field/commit/ced9092)]

### Fixed

- **Form submission bug** - Resolved critical issue where search input inside map interfered with Strapi form submission [[7025954](https://github.com/Premiate-Edizioni/strapi-plugin-maplibre-field/commit/7025954)]
- **Translation conventions** - Aligned translations with Strapi v5 plugin standards [[ca4cdeb](https://github.com/Premiate-Edizioni/strapi-plugin-maplibre-field/commit/ca4cdeb)]

### Removed

- **Deprecated geocoder-control.tsx** - Replaced by standalone SearchBox component (257 lines removed) [[7025954](https://github.com/Premiate-Edizioni/strapi-plugin-maplibre-field/commit/7025954)]
- **Custom credits-control.tsx** - Replaced by MapLibre native control (129 lines removed) [[ba7a18d](https://github.com/Premiate-Edizioni/strapi-plugin-maplibre-field/commit/ba7a18d)]
- **Unused dependency** - Removed `@maplibre/maplibre-gl-geocoder` package [[3a352fd](https://github.com/Premiate-Edizioni/strapi-plugin-maplibre-field/commit/3a352fd)]

### Technical Improvements

- Reduced package-lock.json size significantly (cleanup of transitive dependencies)
- Improved test coverage with updated mocks for geocoder refactoring [[6e4aeef](https://github.com/Premiate-Edizioni/strapi-plugin-maplibre-field/commit/6e4aeef)]
- Cleaner component architecture with separation of concerns
- Better TypeScript typing across geocoding services

## [1.1.2] - 2026-01-18

### Documentation

- **Refactored Documentation** in /docs folder to keep README file slim

## [1.1.0] - 2026-01-15

### Added

- **Strapi v5 custom field** for MapLibre-based map selection
- **GeoJSON Feature storage** (RFC 7946 compliant) for location data
- **TypeScript** support with strict typing and comprehensive type definitions
- **Plugin configuration system** with customizable map settings:
  - `mapStyles`: Array of map style configurations with id, name, url, and isDefault flag
  - `defaultZoom`: Initial zoom level (default: 4.5)
  - `defaultCenter`: Initial map center coordinates (default: [0, 0])
  - `geocodingProvider`: Geocoding service (default: 'nominatim')
  - `nominatimUrl`: Custom Nominatim endpoint
  - `poiSources`: Optional custom POI data sources
- **Environment variable support** for API keys with `{VARIABLE_NAME}` syntax
- **Geocoding integration** with Nominatim (OpenStreetMap)
- **Multi-language support** with translations in 5 languages (en, de, es, fr, it)
- **POI layer support** with configurable custom data sources
- **Basemap switcher** for multiple map styles
- **`inputMethod` tracking** to identify how location was created: `"search"`, `"poi_click"`, or `"map_click"`
- `usePluginConfig()` hook for accessing plugin configuration in components
- `LocationFeature` interface and `createLocationFeature()` helper function

### Data Model

Location data is stored as standard GeoJSON Feature:

```json
{
  "type": "Feature",
  "geometry": { "type": "Point", "coordinates": [9.19, 45.46] },
  "properties": {
    "name": "Location Name",
    "address": "Full address string",
    "source": "nominatim",
    "inputMethod": "search"
  }
}
```

### Configuration Example

```typescript
// config/plugins.ts
export default {
  'maplibre-field': {
    enabled: true,
    config: {
      mapStyles: [
        {
          id: 'streets',
          name: 'Streets',
          url: 'https://api.maptiler.com/maps/streets-v2/style.json?key={MAPTILER_API_KEY}',
          isDefault: true,
        },
      ],
      defaultZoom: 4.5,
      defaultCenter: [9.19, 45.46],
      nominatimUrl: 'https://nominatim.openstreetmap.org',
    },
  },
};
```

### Technical Details

- **Strapi**: v5.0.0+
- **Node.js**: 20.0.0 - 24.x
- **Build**: CJS + ESM for both admin and server
- **Dependencies**: MapLibre GL v5.16.0, React Map GL v8.1.0, PMTiles v4.3.2
