<p align="center">
  <img src="https://raw.githubusercontent.com/Premiate-Edizioni/strapi-plugin-maplibre-field/main/logo.png" alt="MapLibre Field logo" width="120">
</p>

<h1 align="center">MapLibre Field</h1>

<p align="center">
  Add a location field to your <a href="https://strapi.io/">Strapi</a> v5 content types. Editors pick a point on a <a href="https://www.maplibre.org/">MapLibre</a> map or search for an address; you get a standard GeoJSON Feature. Works out of the box with free OpenStreetMap maps, no API key or account.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@premiate/strapi-plugin-maplibre-field"><img src="https://img.shields.io/npm/v/@premiate/strapi-plugin-maplibre-field" alt="npm version"></a>
  <a href="https://github.com/Premiate-Edizioni/strapi-plugin-maplibre-field/blob/main/LICENSE"><img src="https://img.shields.io/badge/License-MIT-yellow.svg" alt="License: MIT"></a>
  <a href="https://strapi.io"><img src="https://img.shields.io/badge/Strapi-v5-blue" alt="Strapi v5"></a>
</p>

![The Map field in a Strapi edit view: search box, map with the POI layers panel open, name, coordinates and address](https://raw.githubusercontent.com/Premiate-Edizioni/strapi-plugin-maplibre-field/main/add-or-pin-on-map.png)

## ✨ Key Features

- **No map provider setup required** - works out of the box with OpenFreeMap tiles; swap in MapTiler, Stadia, PMTiles or a custom style anytime
- **GeoJSON Feature** storage (RFC 7946 compliant), ready to use in any frontend map library
- **Four ways to place a point** - search, POI click, double-click, or drag the marker
- **OpenStreetMap geocoding** via Nominatim, in the language of the admin panel
- **Custom POI layers** (GeoJSON or PMTiles) - click to pick one, find them from the search box, and toggle each source from a layer panel
- **Keyboard-accessible search**
- **Five UI languages** - English, German, Spanish, French, Italian
- **Interactive MapLibre GL map** with fullscreen, zoom, compass, geolocate and basemap switcher controls

## 📦 Installation

### Requirements

- Strapi v5.0.0 or higher
- Node.js 22 to 26

### Install

```bash
# Using npm
npm install @premiate/strapi-plugin-maplibre-field

# Using Yarn
yarn add @premiate/strapi-plugin-maplibre-field
```

## ⚙️ Quick Strapi Setup

### 1. Enable the plugin

Create or update `config/plugins.ts`:

```typescript
export default {
  "maplibre-field": {
    enabled: true,
    config: {
      mapStyles: [
        {
          id: "ofm",
          name: "OpenFreeMap",
          url: "https://tiles.openfreemap.org/styles/liberty",
          isDefault: true,
        },
      ],
      defaultCenter: [9.19, 45.46], // [longitude, latitude]
      defaultZoom: 13,
    },
  },
};
```

### 2. Update security middleware

Open `config/middlewares.ts` and add `'worker-src': ["'self'", 'blob:']`:

```typescript
export default [
  "strapi::errors",
  {
    name: "strapi::security",
    config: {
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          // MapLibre parses tiles in a Web Worker. `'self'` is the part that matters: the
          // plugin serves that worker from your own Strapi instance.
          "worker-src": ["'self'", "blob:"],
          upgradeInsecureRequests: null,
        },
      },
    },
  },
  // ... other middlewares
];
```

Strapi's default CSP already allows tile and geocoder requests (`connect-src`) and images
(`img-src`), so `worker-src` is the only directive the plugin needs. If you narrow `connect-src`
yourself, include the hosts of your map style, tiles, geocoding service and POI sources — see
the [Configuration Guide](https://github.com/Premiate-Edizioni/strapi-plugin-maplibre-field/blob/main/docs/CONFIGURATION.md#security-middleware).

### 3. Add map field to content type

In the Strapi Content-Type Builder pick up your Collection Type, Single Type or Component and:

1. Click **Add another field**
2. Select the **Custom** tab
3. Select the **Map** field
4. Type a name for the field
5. Click **Finish**

![Strapi's Content-Type Builder, Custom tab, showing the Map field](https://raw.githubusercontent.com/Premiate-Edizioni/strapi-plugin-maplibre-field/main/add-maplibre-custom-field.png)

## 🎯 How to Select a Location

There are four ways to select a location:

- **Search box** - Type an address, a place name or coordinates (`45.4601, 9.1901`), then press **Enter**
- **Click POI marker** - Select pre-defined points of interest
- **Double-click map** - Place marker at exact coordinates
- **Drag the marker** - Reposition an existing point directly on the map

The button at the end of the coordinates field copies them as `latitude, longitude`, ready to paste into openstreetmap.org or Google Maps.

## 📚 Documentation

- **[Configuration Guide](https://github.com/Premiate-Edizioni/strapi-plugin-maplibre-field/blob/main/docs/CONFIGURATION.md)** - Map styles, geocoding, POI setup, all options
- **[Usage Guide](https://github.com/Premiate-Edizioni/strapi-plugin-maplibre-field/blob/main/docs/USAGE.md)** - Adding fields, selecting locations, localization
- **[POI Integration](https://github.com/Premiate-Edizioni/strapi-plugin-maplibre-field/blob/main/docs/POI.md)** - Custom POI sources, layer control, GeoJSON API
- **[Data Model](https://github.com/Premiate-Edizioni/strapi-plugin-maplibre-field/blob/main/docs/DATA-MODEL.md)** - GeoJSON structure, properties reference
- **[Changelog](https://github.com/Premiate-Edizioni/strapi-plugin-maplibre-field/blob/main/CHANGELOG.md)** - Release notes and migration steps

## 🗺️ Map Providers

The plugin supports any [MapLibre Style Specification](https://maplibre.org/maplibre-style-spec/) compatible provider — no lock-in to a single tile service:

- **OpenFreeMap** - the default, free and unlimited, no API key or account
- **Commercial providers** (e.g. [MapTiler](https://www.maptiler.com/), [Stadia Maps](https://stadiamaps.com/)) - more style choice, require an API key
- **PMTiles** - self-host your own tile archive on any static storage (S3, R2, ...), no tile server needed
- **Custom styles** - build your own with [Maputnik](https://maputnik.github.io/)

See the [Configuration Guide](https://github.com/Premiate-Edizioni/strapi-plugin-maplibre-field/blob/main/docs/CONFIGURATION.md) for detailed setup instructions.

## 🔧 Data Structure

Locations are stored as GeoJSON Features:

```json
{
  "type": "Feature",
  "geometry": {
    "type": "Point",
    "coordinates": [9.1877, 45.4596]
  },
  "properties": {
    "name": "Torre Velasca",
    "address": "Piazza Velasca 5, 20122 Milano, Lombardia, Italia",
    "source": "nominatim",
    "inputMethod": "search"
  }
}
```

See the [Data Model Guide](https://github.com/Premiate-Edizioni/strapi-plugin-maplibre-field/blob/main/docs/DATA-MODEL.md) for complete property reference.

## 🤝 Contributing

Bug reports and pull requests are welcome on [GitHub](https://github.com/Premiate-Edizioni/strapi-plugin-maplibre-field).

See [CONTRIBUTING.md](https://github.com/Premiate-Edizioni/strapi-plugin-maplibre-field/blob/main/CONTRIBUTING.md) for development setup and guidelines.

## 📝 Credits

This plugin was forked from [strapi-plugin-map-field](https://github.com/play14team/strapi-plugin-map-field) by Cédric Pontet and migrated from Mapbox to MapLibre with foundations on OpenStreetMap, Nominatim geocoding, and Protomaps.

Thanks to [Enzo Brunii](https://github.com/enzobrunii) for initial contributions.

## 📄 License

[MIT](https://github.com/Premiate-Edizioni/strapi-plugin-maplibre-field/blob/main/LICENSE) © Claudio Bernardini / Dipartimento di Cartografia Esistenzialista in Fotta, Premiate Edizioni
