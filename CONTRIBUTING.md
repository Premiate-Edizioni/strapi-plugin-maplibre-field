# Contributing

Thank you for your interest in contributing to the MapLibre Field plugin! This document provides guidelines and instructions for contributing.

## Table of Contents

- [Getting Started](#getting-started)
- [Development Setup](#development-setup)
- [Project Structure](#project-structure)
- [Development Workflow](#development-workflow)
- [Code Style](#code-style)
- [Testing](#testing)
- [Pull Requests](#pull-requests)
- [Reporting Issues](#reporting-issues)
- [Development Tips](#development-tips)
- [Getting Help](#getting-help)
- [License](#license)

## Getting Started

Before contributing, please:

1. **Check existing issues** to see if your bug/feature is already being discussed
2. **Open a new issue** for bugs or feature requests before starting work
3. **Fork the repository** and create a feature branch
4. **Follow our code style** and testing guidelines

## Development Setup

### Prerequisites

- Node.js 22.0.0 or higher (per Strapi's supported LTS versions)
- npm or yarn
- Git
- A Strapi v5 project for testing

### Clone and Install

```bash
# Fork the repository on GitHub first, then:
git clone https://github.com/YOUR-USERNAME/strapi-plugin-maplibre-field.git
cd strapi-plugin-maplibre-field

# Install dependencies
npm install

# Build the plugin
npm run build
```

### Testing in a Strapi Project

**Option 1: Using yalc** (recommended — auto-rebuild & publish, no manual reinstall; see [Watch Mode](#watch-mode) below)

```bash
# yalc must be installed globally first: npm install -g yalc

# In your Strapi project directory
npx yalc add @premiate/strapi-plugin-maplibre-field

# Add to config/plugins.ts
export default {
  "maplibre-field": {
    enabled: true,
  },
};
```

Avoid `npm link`/`yalc link --link` here: a symlinked package resolves through a different
path than a normal `node_modules` copy, which can make Vite/esbuild's dependency pre-bundling
(used by `strapi develop`) or React's module resolution behave differently than production —
see the *Worker Loading* section of [AGENTS.md](AGENTS.md) for a case where exactly this class of
resolution difference broke the dev server. `yalc add` (no `--link`) copies files instead, which
avoids that class of bug.

**Option 2: Using a packed tarball**

```bash
# In the plugin directory
npm run build && npm pack

# In your Strapi project's package.json
"@premiate/strapi-plugin-maplibre-field": "file:/path/to/strapi-plugin-maplibre-field/premiate-strapi-plugin-maplibre-field-<version>.tgz"

# Then reinstall
rm -rf node_modules/@premiate/strapi-plugin-maplibre-field .cache build .strapi && npm install
```

No auto-publish — repeat build + pack + reinstall after every change. Useful for confirming what
actually ships to npm.

### Watch Mode

With the `yalc add` setup above, run one command in the plugin directory:

```bash
npx strapi-plugin watch:link
```

This rebuilds `dist/` on every source change and pushes the result to yalc automatically —
`npm run watch` (`strapi-plugin watch`, a real build watcher, not `tsc --watch`) runs alongside a
`nodemon` that re-publishes whenever `dist/` changes.

Start (or restart) Strapi as usual in your project (`npm run develop`). A plain restart is enough:
Strapi's Vite dev server re-optimises its dependency cache from the `node_modules` copy at every
cold start, so it always picks up whatever yalc last pushed — no cache-clearing, no editor-side
config. It only needs to be *running*; if it wasn't started yet in this session, start it once.

For a pure type-check without a build run `npm run typecheck`; for live feedback while editing,
`npm run typecheck:watch` runs `tsc --watch`.

## Project Structure

```
strapi-plugin-maplibre-field/
├── admin/                    # Frontend (Strapi admin panel)
│   └── src/
│       ├── components/MapInput/  # Map field components
│       ├── services/         # Geocoding and POI services
│       └── translations/     # i18n files
├── server/                   # Backend (Strapi server)
│   └── src/
│       ├── controllers/      # Config + worker file endpoints
│       └── routes/
├── tests/                    # Test files
├── docs/                     # Documentation
├── package.json
├── tsconfig.json
└── eslint.config.js
```

See [AGENTS.md](AGENTS.md) for an overview of both sides and the project's non-obvious
implementation invariants — it's kept in sync with the code and is the more detailed reference.

### Key Files

**Frontend (`admin/src/`)**:

- `components/MapInput/index.tsx` - Main map field component
- `components/MapInput/SearchBox.tsx` - Geocoding search component
- `services/poi-service.ts`, `services/geocoder-service.ts` - Nominatim and POI logic

**Backend (`server/src/`)**:

- `controllers/worker.ts` - Serves the maplibre-gl worker files (see *Worker Loading* in AGENTS.md)
- `controllers/config.ts`, `routes/admin.ts` - Plugin config endpoint

## Development Workflow

### 1. Create a Feature Branch

```bash
git checkout -b feature/your-feature-name
# or
git checkout -b fix/your-bug-fix
```

### 2. Make Your Changes

- Write clean, readable code
- Follow TypeScript best practices
- Add comments for complex logic
- Update documentation if needed

### 3. Test Your Changes

```bash
# Run linter
npm run lint

# Fix linting issues automatically
npm run lint:fix

# Check formatting
npm run format:check

# Type-check
npm run typecheck

# Build the plugin
npm run build

# Test in a real Strapi project
# (see "Testing in a Strapi Project" above)
```

### 4. Commit Your Changes

Use clear, descriptive commit messages:

```bash
git add .
git commit -m "feat: add support for polygon geometries"
# or
git commit -m "fix: correct coordinate order in GeoJSON"
# or
git commit -m "docs: update POI integration examples"
```

**Commit message format**:
- `feat:` - New feature
- `fix:` - Bug fix
- `docs:` - Documentation changes
- `style:` - Code style changes (formatting, etc.)
- `refactor:` - Code refactoring
- `test:` - Adding or updating tests
- `chore:` - Maintenance tasks

### 5. Push and Create Pull Request

```bash
git push origin feature/your-feature-name
```

Then open a Pull Request on GitHub.

## Code Style

### TypeScript

We use TypeScript strict mode. All code must be properly typed:

```typescript
// ✅ Good
interface Location {
  geometry: {
    coordinates: [number, number];
  };
  properties: {
    name?: string;
  };
}

function displayLocation(location: Location): void {
  // ...
}

// ❌ Bad
function displayLocation(location: any) {
  // ...
}
```

### ESLint and Prettier

The project uses ESLint and Prettier for code formatting:

```bash
# Check for linting errors
npm run lint

# Auto-fix linting issues
npm run lint:fix

# Check formatting without changing files
npm run format:check

# Auto-format files with Prettier
npm run format
```

**Configuration files**:
- `eslint.config.js` - ESLint rules (flat config, ESLint 10+)
- `.prettierrc` - Prettier formatting

### React/JSX

**Naming conventions**:
- Components: PascalCase (`LocationMap`, `SearchBox`)
- Props interfaces: `ComponentNameProps`
- Hooks: camelCase with `use` prefix (`useMapInstance`, `useGeocoding`)
- Functions: camelCase (`handleClick`, `fetchLocations`)
- Constants: UPPER_SNAKE_CASE (`DEFAULT_ZOOM`, `MAX_RESULTS`)

### Strapi Design System

Anything rendered by React outside the map container must use `@strapi/design-system` components
and tokens (e.g. `useTheme()`) rather than literal colors — a hardcoded value that matches a token
is a bug. `SearchBox` builds on the DS `Combobox` for this reason.

The one deliberate exception is the map chrome: the hardcoded colors in `layer-control.tsx` and
`basemap-control.tsx` must **not** be wired to `useTheme()`. The map surface stays light in both
Strapi themes, matching MapLibre's own zoom/compass/geolocate/fullscreen buttons, which are not
React and can't be recolored via the admin theme.

### Comments

Add comments only for non-obvious behavior: a hidden constraint, a workaround, an invariant that
isn't clear from the code itself. Don't comment what the code already says.

## Testing

### Manual Testing Checklist

Before submitting a PR, test these scenarios:

**Basic functionality**:
- [ ] Map loads and displays correctly
- [ ] Search box returns results
- [ ] Clicking search result places marker
- [ ] Double-clicking map places marker
- [ ] Location data is saved correctly

**POI features** (if applicable):
- [ ] POI markers appear at correct zoom level
- [ ] Clicking POI marker selects it
- [ ] Layer control toggles POI layers
- [ ] Search includes POI results
- [ ] POI metadata is preserved

**Edge cases**:
- [ ] Empty/null location data handled gracefully
- [ ] Invalid coordinates rejected
- [ ] Geocoding errors displayed to user
- [ ] Map works with different style providers

**Browser compatibility**:
- [ ] Chrome/Edge (latest)
- [ ] Firefox (latest)
- [ ] Safari (latest)

### Unit Tests

The plugin has test coverage across admin components, services, utils, and the server's worker
controller (see `tests/`):

```bash
# Run tests
npm test

# Run tests in watch mode
npm run test:watch
```

Areas that could use more testing:
- Coordinate validation
- GeoJSON structure validation
- POI filtering and display logic
- Geocoding response handling

## Pull Requests

### Before Submitting

1. **Update documentation** if you've changed functionality
2. **Test thoroughly** in a real Strapi project
3. **Run linter, formatter and type-check** (`npm run lint`, `npm run format:check`, `npm run typecheck`) and fix all issues
4. **Update CHANGELOG.md** with your changes (under "Unreleased")
5. **Rebase on main** to ensure no conflicts

### PR Description Template

```markdown
## Description
Brief description of what this PR does.

## Type of Change
- [ ] Bug fix (non-breaking change which fixes an issue)
- [ ] New feature (non-breaking change which adds functionality)
- [ ] Breaking change (fix or feature that would cause existing functionality to not work as expected)
- [ ] Documentation update

## How Has This Been Tested?
Describe the tests you ran and their results.

## Checklist
- [ ] My code follows the style guidelines of this project
- [ ] I have performed a self-review of my own code
- [ ] I have commented my code, particularly in hard-to-understand areas
- [ ] I have made corresponding changes to the documentation
- [ ] My changes generate no new warnings
- [ ] I have tested this in a Strapi v5 project
```

### Review Process

1. A maintainer will review your PR as soon as possible
2. Address any feedback or requested changes
3. Once approved, your PR will be merged
4. Your contribution will be included in the next release

## Reporting Issues

### Bug Reports

Use the [GitHub Issues](https://github.com/Premiate-Edizioni/strapi-plugin-maplibre-field/issues) page.

**Include**:
- **Strapi version** (e.g., 5.0.0)
- **Plugin version** (e.g., 1.6.0)
- **Browser** (if frontend issue)
- **Steps to reproduce**
- **Expected behavior**
- **Actual behavior**
- **Screenshots** (if applicable)
- **Error messages** (from browser console or server logs)

**Example**:

```markdown
**Strapi Version**: 5.0.0
**Plugin Version**: 1.6.0
**Browser**: Chrome 120

**Steps to Reproduce**:
1. Add map field to content type
2. Open content editor
3. Search for "Milano"
4. Map doesn't load

**Expected**: Map should display with search results
**Actual**: White box shown instead of map

**Error in Console**:
```
Error: worker-src directive missing in CSP
```

**Screenshots**: [attached]
```

### Feature Requests

Open an issue with:
- **Clear description** of the feature
- **Use case** - why is this useful?
- **Proposed solution** (optional)
- **Alternatives considered** (optional)

## Development Tips

### Debugging

- Network tab: check API requests to POI sources and Nominatim
- React DevTools: inspect `MapInput` state
- [MapLibre GL JS Docs](https://maplibre.org/maplibre-gl-js/docs/) for API reference — the field
  drives maplibre-gl directly, with no React wrapper in between

### Working with Nominatim

**API endpoint**:
```
https://nominatim.openstreetmap.org/search?format=geocodejson&addressdetails=1&limit=5&q=milano
```

`format=geocodejson`, not `json` or `jsonv2`: it is the only one of Nominatim's formats that
normalises the address keys across countries (`street`, `housenumber`, `city` rather than the raw
OSM `road`/`house_number` and the `city|town|village` variance). Requests also carry the admin
panel's locale as `accept-language`.

**Rate limiting**:
- Max 1 request per second
- Use self-hosted instance for development

**Response format**:
```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [9.19, 45.4642] },
      "properties": {
        "geocoding": {
          "place_id": 123,
          "osm_type": "node",
          "osm_id": 456,
          "osm_key": "place",
          "osm_value": "city",
          "name": "Milano",
          "city": "Milano",
          "state": "Lombardia",
          "country": "Italia",
          "label": "Milano, Lombardia, Italia"
        }
      }
    }
  ]
}
```

Everything the plugin reads lives under `properties.geocoding`. Note that `label` is **not** used as
the stored address: it concatenates every administrative level Nominatim holds, so `address` is
composed from a whitelist of postal fields instead — see `formatAddress()` in
[poi-service.ts](admin/src/services/poi-service.ts).

## Getting Help

- **GitHub Issues**: Report bugs, request features
- **Documentation**: Check [docs/](docs/) folder

## License

By contributing, you agree that your contributions will be licensed under the MIT License.

---

Thank you for contributing to MapLibre Field! 🗺️
