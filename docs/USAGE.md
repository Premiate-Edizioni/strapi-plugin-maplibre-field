# Usage Guide

How to use the MapLibre Field in your Strapi content types.

## Table of Contents

- [Adding a Map Field](#adding-a-map-field)
- [Selecting Locations](#selecting-locations)
- [Editing Locations](#editing-locations)
- [Localization (i18n)](#localization-i18n)
- [Layer Control](#layer-control)
- [Best Practices](#best-practices)

## Adding a Map Field

### Via Content-Type Builder UI

1. Open the **Content-Type Builder** in your Strapi admin panel
2. Select the content type you want to add a map field to (or create a new one)
3. Click **Add another field**
4. Select the **Custom** tab
5. Click on the **Map** field
6. Enter a **Name** for your field (e.g., `location`, `address`, `coordinates`)
7. Click **Finish**
8. **Save** the content type

![Strapi's Content-Type Builder, Custom tab, showing the Map field](https://raw.githubusercontent.com/Premiate-Edizioni/strapi-plugin-maplibre-field/main/add-maplibre-custom-field.png)

### Via Schema Definition

You can also add the field programmatically by editing your content type's schema:

```json
{
  "kind": "collectionType",
  "collectionName": "articles",
  "info": {
    "singularName": "article",
    "pluralName": "articles",
    "displayName": "Article"
  },
  "attributes": {
    "title": {
      "type": "string"
    },
    "location": {
      "type": "customField",
      "customField": "plugin::maplibre-field.map"
    }
  }
}
```

**Note**: After manually editing schema files, restart Strapi for changes to take effect.

## Selecting Locations

There are four ways to select a location on the map:

### 1. Using the Search Box

The easiest way to find and select a location:

1. Type an address or place name in the **search box** at the top of the map
2. Press **Enter** (or click the chevron on the right) to run the search
3. Pick a result — with the mouse, or with the arrow keys and Enter
4. The map flies to the location and places a marker
5. The location data (name, address, coordinates) is automatically saved

**The search does not run while you type.** Nominatim's
[usage policy](https://operations.osmfoundation.org/policies/nominatim/) rules out
autocomplete-style querying, so results are fetched only when you ask for them. Each result names
its source on a second line — `OpenStreetMap`, or the name of one of your own POI layers.

**What's saved**:
- Place name
- Full formatted address
- Coordinates (latitude, longitude)
- POI category (if applicable)
- Source: "nominatim"

**Example searches**:
- "Piazza del Duomo, Milano"
- "Eiffel Tower"
- "123 Main Street, New York"
- "Central Park"
- "45.4601, 9.1901" — coordinates, latitude first

**Coordinates skip the search.** Two numbers with a decimal point (any number of decimals),
latitude first, separated by a comma or a space, are placed exactly like a double-click there:
the point snaps to a POI within `poiSnapRadius`, otherwise the coordinates themselves are saved
(`inputMethod: "coordinates"`).
Any other format — degrees and minutes, the decimal comma — is sent to Nominatim like a place name,
which answers with the nearest OpenStreetMap object rather than the exact point.

### 2. Clicking on a POI Marker

If custom POI layers are configured (see [POI Integration](POI.md)), you can click directly on POI markers:

1. Zoom into an area with POI markers (they appear at zoom level 10+)
2. Click on any **POI marker** (colored pins on the map)
3. Complete POI data is saved automatically

**What's saved**:
- POI name
- POI category/type
- Full address (via reverse geocoding)
- Coordinates
- Custom metadata from your API
- Source: your custom API identifier

**Visual feedback**:
- The selected POI's circle grows slightly and becomes semi-transparent; it keeps its layer's colour
- A success notification names the POI and the layer it came from — *Selected Bump al Monumentale from Skatespots*
- The readonly fields below the map fill in with the name, address and coordinates

### 3. Double-Clicking on the Map

For precise coordinate selection or when no POI exists:

1. **Zoom in** to the desired location (higher zoom = more precision)
2. **Double-click** anywhere on the map

**Two behaviors based on proximity**:

**A) On a POI (within snap radius - default 5 meters)**:
- Automatically selects the nearest POI
- Saves complete POI data (same as clicking the POI marker)
- Notification names the POI and how far it was from where you pointed
- Example: *Selected Skatepark Milano from Skatespots (3m away)*

Both kinds of POI count here:
- **Basemap POIs** — the shops, hotels and stations drawn by the map style itself. These are looked
  up in OpenStreetMap via Nominatim, and need no configuration.
- **Custom POIs** — anything you supplied through `poiSources`.

**B) Away from any POI**:
- Places marker at exact click coordinates
- Saves **only coordinates** (no name or address)
- Useful for marking locations without existing POI data
- Notification shows: *Coordinates set*

**Why an address is not always produced**

The snap radius is a deliberate threshold: it decides whether you clicked *on* a POI or merely
*near* one. Double-clicking empty ground does not fill in an address, and that is intentional —
OpenStreetMap always answers a reverse-geocoding query with its closest match at any distance, so
accepting it unconditionally would attach a street hundreds of metres away, or a town hundreds of
kilometres away in unmapped terrain. Only a match within `poiSnapRadius` is treated as the place you
meant.

To place a point that has no POI and still record an address, use the search box instead.

**What's saved** (coordinates-only mode):
```json
{
  "type": "Feature",
  "geometry": {
    "type": "Point",
    "coordinates": [9.190252, 45.459891]
  },
  "properties": {
    "inputMethod": "map_click"
  }
}
```

**Tip**: The snap radius is configurable in plugin settings (`poiSnapRadius` option, default: 5 meters).

### 4. Dragging the Marker

To reposition an already-placed marker without re-searching:

1. **Click and hold** the marker (blue pin)
2. **Drag** it to the new position
3. **Release** to drop it

Dragging uses the same snap behavior as double-clicking the map: if you drop the marker within the
snap radius of a POI, that POI's full data is saved (`inputMethod: "poi_click"`); otherwise only the
new coordinates are saved (`inputMethod: "marker_drag"`).

## Editing Locations

### Changing a Location

Simply select a new location using any of the four methods above. The new location data will replace the existing data.

### Clearing a Location

Click the **bin icon** at the end of the coordinates field. Name, coordinates and address become empty, and the map goes back to its default view with the pin in the middle, ready to be placed again.

The location is removed when you save the entry; until then, discarding your changes brings it back. The icon is only shown when there is something to remove and you may edit the field. It is also shown, without the copy button, when the stored value cannot be read as a location, for example one written through the API with latitude and longitude swapped. In a required field, an entry without a location cannot be published.

### Readonly Fields

Below the map, you'll see readonly fields displaying:

- **Name**: The place name (empty for a point that has none, e.g. a plain map double-click)
- **Latitude, longitude**: The point, latitude first (e.g. `45.4601, 9.1901`)
- **Address**: Full formatted address (if available)

All three are always shown, in the same place, so the layout never shifts as you pick different kinds of location; a field is simply empty when the selected location has no value for it. With no location at all, all three are empty; in an editable field the pin on the map is then only a starting point, not a saved position.

These fields are for reference only and cannot be edited directly. To change values, select a new location on the map.

Latitude comes first, as on openstreetmap.org and Google Maps; the saved value keeps GeoJSON's `[longitude, latitude]` order. The copy button at the end of the field copies its text as shown, ready to paste into openstreetmap.org, Google Maps, or the field's own search box.

### When the Whole Field Is Disabled

Strapi disables the field when you may not edit it: your role cannot update it, you are on the **Published** tab, or the field is shared between locales and locked in the current one. The search box is then disabled and the pin cannot be moved. You can still pan and zoom the map (double-click zooms in), switch basemap and POI layers, and copy the coordinates. Without a location, the field says "No location" instead of showing a map with a pin on the default centre.

## Localization (i18n)

By default, **localization is disabled** for map fields because geographic coordinates are universal and don't vary by language.

### When to Enable Localization

Enable localization only if you need **different physical locations** per language. For example:

- Multiple office addresses in different countries
- Regional event locations
- Language-specific store locations

### How to Enable Localization

Localization is a Strapi feature, and the checkbox on the field only appears once the content type itself is localized:

1. In the Content-Type Builder, select your content type and click **Edit**
2. In the **Advanced Settings** tab, check **"Internationalization"**
3. Click on the map field to edit it
4. In its **Advanced Settings** tab, under **Extended settings**, check **"Enable localization for this field"**
5. Save the content type

Now each language version of your content can have a different location.

### Important Notes

- **Addresses follow the admin panel language**: Nominatim requests carry the locale you are working in, so the same point is stored as `Mailand, Italien` from a German panel and `Milano, Italia` from an Italian one. The stored `address` is therefore a human-readable label in whichever language its editor used — not a stable key. The coordinates are the stable value. See [Geocoding language](CONFIGURATION.md#geocoding-language)
- **Coordinates don't change**: If the same physical location applies to all languages, keep localization disabled
- **Don't use for translations**: Localization is for different physical locations, not for translating the same location's name/address

## Layer Control

When multiple POI sources are configured, a **layer control panel** appears on the map.

### Using Layer Control

The layer control lets you toggle POI layers on and off:

1. Look for the **layer icon** (usually in the top-right of the map)
2. Click to open the layer control panel
3. Each POI source has a **coloured dot** next to its name — filled when the layer is shown, an empty outline when it is hidden
4. Click a row to show or hide that layer's POI markers

Each layer toggles independently and updates the map immediately; a hidden layer stops fetching.
The toggle is local to the open field — it resets to the `enabled` default from `poiSources` the
next time the field is reopened, it isn't saved anywhere. See
[POI Integration: Layer Control](POI.md#layer-control) for configuration details.

## Best Practices

### For Content Editors

- **Search** is fastest for known addresses and landmarks, and includes POI category when available
- **POI click** keeps entries consistent when the location already exists in a custom POI source
- **Double-click** is for precise coordinates with no matching POI (temporary or unofficial spots)
- Zoom in before selecting — at low zoom you can miss small POI targets, and double-click snapping
  needs the POI to already be rendered
- Always check the readonly address field after selecting; re-search with more specific terms if
  geocoding returns something unexpected

### For Administrators

- Match `defaultZoom` to your typical use case (city: 10-12, neighborhood: 13-15, street: 16-18)
- Tune `poiMinZoom` and `poiMaxDisplay` for your data density — see
  [POI Integration: Performance Optimization](POI.md#performance-optimization) for the numbers
- For production traffic, point `nominatimUrl` at a self-hosted instance rather than the public
  server — see [Configuration: Geocoding](CONFIGURATION.md#geocoding-configuration)
- Add field descriptions in the Content-Type Builder and document your POI sources/categories for
  content editors

### Common Issues and Solutions

**Problem**: Map doesn't display / shows white box

**Solution**: Check that you've updated the security middleware with `worker-src: ["'self'", "blob:"]`. A `worker-src` listing only `blob:` blocks the map, since the maplibre-gl worker is served by your own Strapi instance. See [Configuration Guide](CONFIGURATION.md#security-middleware).

---

**Problem**: Search returns no results

**Solutions**:
- Be more specific in your search (add city/country)
- Check Nominatim service is accessible
- Try different search terms (address vs place name)

---

**Problem**: Wrong address displayed

**Solutions**:
- Nominatim uses OpenStreetMap data, which may be incomplete for the area
- Try clicking a different nearby location
- Manually verify the coordinates are correct

---

**POI-related issues** (markers not appearing, double-click not snapping, PMTiles layers not
loading): see [POI Integration: Troubleshooting](POI.md#troubleshooting).
