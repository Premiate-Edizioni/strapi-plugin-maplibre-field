import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react';
import { useIntl } from 'react-intl';
import { useFocusInputField, useNotification } from '@strapi/strapi/admin';
import SearchBox from './SearchBox';
import BasemapControlComponent from './basemap-control';
import LayerControl, { LayerConfig } from './layer-control';
import {
  Box,
  Flex,
  Grid,
  Field,
  IconButton,
  Typography,
  useComposedRefs,
} from '@strapi/design-system';
import { Duplicate, Trash } from '@strapi/icons';
import getTranslation from '../../utils/getTrad';
import { Protocol } from 'pmtiles';
import * as maplibregl from 'maplibre-gl';
import { configureMaplibreWorker } from '../../utils/maplibreWorker';
import { useMaplibreMap } from './useMaplibreMap';
import { useMapControl } from './useMapControl';
import { useReadOnlyMap } from './useReadOnlyMap';
import { parseLocationValue } from './location-value';
import {
  PMTILES_CIRCLE_PREFIX,
  POI_CIRCLE_LAYER_ID,
  buildColorMatchExpression,
  buildPoiFeatureCollection,
  pmtilesCircleLayerId,
  syncPoiLayers,
} from './poi-layers';

import { usePluginConfig } from '../../hooks/usePluginConfig';
import {
  POI,
  LocationFeature,
  createLocationFeature,
  roundCoordinates,
  queryPOIsForViewport,
  queryNominatim,
  sourceAddress,
  searchNearbyCustomPOIs,
  findNearestPOI,
  calculateDistance,
} from '../../services/poi-service';
import 'maplibre-gl/dist/maplibre-gl.css';

// Must run before the first map is created (see utils/maplibreWorker.ts).
configureMaplibreWorker();

// Registered once for the whole page, never per field: the protocol is global to maplibre-gl, so a
// field that removed it on unmount would break every other map field still on screen.
const protocol = new Protocol();
maplibregl.addProtocol('pmtiles', protocol.tile);

/**
 * MapLibre sizes the geolocate accuracy circle to the reported accuracy —
 * `diameter = 2 * accuracy / metresPerPixel` (GeolocateControl._updateCircleRadiusIfNeeded).
 * Desktop browsers locate by Wi-Fi or IP, so accuracy is routinely kilometres and the circle covers
 * the whole viewport. It ships without `pointer-events: none`, so it then swallows the mousedown
 * meant for the location pin underneath and the pin can no longer be dragged. The circle is
 * decorative — nothing listens to it — so it has no business capturing the pointer.
 *
 * A read-only map looks like Strapi's disabled inputs: faded onto the neutral150 its box is filled
 * with, which follows the theme. Only the canvas fades, so the pin and the credits stay readable.
 *
 * Injected rather than kept in a .css file: the plugin build extracts stylesheets to
 * dist/admin/*.css and emits no import for them, so a plain CSS import never reaches the browser.
 */
const OVERRIDES_STYLE_ID = 'maplibre-field-overrides';
if (typeof document !== 'undefined' && !document.getElementById(OVERRIDES_STYLE_ID)) {
  const style = document.createElement('style');
  style.id = OVERRIDES_STYLE_ID;
  style.textContent = [
    '.maplibregl-user-location-accuracy-circle{pointer-events:none}',
    '[data-maplibre-field-read-only] .maplibregl-canvas{filter:grayscale(.75);opacity:.5}',
    '[data-maplibre-field-read-only] .maplibregl-canvas-container{cursor:not-allowed!important}',
  ].join('');
  document.head.appendChild(style);
}

/** What the edit view passes to a custom field, the same as to Strapi's own inputs. */
interface MapFieldProps {
  name: string;
  /** The field's name, or the label set in "Configure the view" */
  label?: string;
  /** The description set in "Configure the view" */
  hint?: React.ReactNode;
  /** The localization icon, on a localized content type */
  labelAction?: React.ReactNode;
  required?: boolean;
  /** Validation error, already translated */
  error?: string;
  onChange: (event: { target: { name: string; value: string | null; type: string } }) => void;
  /** The JSON string this field wrote, or the object the server returned */
  value: string | object | null;
  /** No permission to update, the Published tab, or a field shared between locales */
  disabled?: boolean;
}

/**
 * The read-only fields below the map always show the same slots in the same places: "Name" and
 * "Address" each hold one property and stay empty when the selected location has no value for it,
 * so neither the labels nor the layout change as the user picks different kinds of location.
 */
const placeName = (feature: LocationFeature): string => feature.properties.name || '';
const placeAddress = (feature: LocationFeature): string => feature.properties.address || '';

/**
 * Tells one location from another by content. The form holds the string this field wrote until a
 * save replaces it with the server's object, whose keys may come back in another order.
 */
const locationKey = (location: LocationFeature | null): string =>
  (location &&
    JSON.stringify([
      location.geometry.coordinates[0],
      location.geometry.coordinates[1],
      placeName(location),
      placeAddress(location),
    ])) ||
  '';

/**
 * "You picked this" notifications, one per combination of what we know about the pick. Full
 * sentences rather than a name joined to its layer by an arrow: an arrow is a symbol standing in
 * for a preposition, and prepositions differ per language.
 */
const SELECTION_MESSAGES = {
  'notification.selected': 'Selected {name}',
  'notification.selected-from-layer': 'Selected {name} from {layer}',
  'notification.snapped': 'Selected {name} ({distance}m away)',
  'notification.snapped-from-layer': 'Selected {name} from {layer} ({distance}m away)',
} as const;

/**
 * The map's top-right controls, in the order users expect them: the one that acts on the container
 * (fullscreen) above the ones that act on the view (zoom, compass, geolocate). Basemap and layer
 * controls add themselves later and land below, which is where controls that change *what* is shown
 * belong.
 *
 * They live in one component on purpose. MapLibre has no ordering API — `addControl` appends in call
 * order — so as long as each control is its own React component the stack order is decided by which
 * one happens to mount first. Declaring the three controls together makes the order explicit in the
 * source instead of a side effect of mount timing.
 *
 * Fullscreen passes `pseudo` straight to MapLibre: the native Fullscreen API on Firefox/Linux
 * returns a full-screen but frozen, uninteractive map.
 */
const MapControls: React.FC<{ map: maplibregl.Map | null; pseudo: boolean }> = ({
  map,
  pseudo,
}) => {
  useMapControl(map, () => new maplibregl.FullscreenControl({ pseudo }), 'top-right');
  useMapControl(map, () => new maplibregl.NavigationControl({}), 'top-right');
  // `trackUserLocation` makes the button a switch rather than a one-shot action, the way
  // openstreetmap.org's locate control behaves: pressing it again turns location off and takes
  // the dot and the accuracy circle off the map. Without it MapLibre only ever re-centres, and
  // the user has no way to dismiss the overlay short of reloading the page. It costs a
  // `watchPosition` while active — but only while the user has chosen to keep it on.
  useMapControl(
    map,
    () => new maplibregl.GeolocateControl({ trackUserLocation: true }),
    'top-right'
  );
  return null;
};

const selectionMessageId = (
  hasLayer: boolean,
  hasDistance: boolean
): keyof typeof SELECTION_MESSAGES => {
  if (hasDistance) return hasLayer ? 'notification.snapped-from-layer' : 'notification.snapped';
  return hasLayer ? 'notification.selected-from-layer' : 'notification.selected';
};

const MapField = React.forwardRef<HTMLInputElement, MapFieldProps>(function MapField(
  { name, label, hint, labelAction, required, error, onChange, value, disabled = false },
  forwardedRef
) {
  const { formatMessage, locale } = useIntl();
  const { toggleNotification } = useNotification();
  const config = usePluginConfig();

  // Strapi links to a field with `?field=<name>`; the search box is the input to focus
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchRef = useComposedRefs(
    forwardedRef,
    useFocusInputField<HTMLInputElement>(name),
    searchInputRef
  );

  // What the field shows is read from the form value on every render, never copied into state: the
  // form can change it on its own (discarding changes, for one) and the map has to follow.
  const location = useMemo(() => parseLocationValue(value), [value]);
  const isDefaultViewState = location === null;
  // Without a location the map and the pin sit on the configured centre, but the fields stay empty
  const [longitude, latitude] = location?.geometry.coordinates ?? config.defaultCenter ?? [0, 0];
  // [0, 0] is Null Island: name the point rather than inventing an address it does not have
  const isNullIsland = location !== null && longitude === 0 && latitude === 0;
  const locationName = (location && placeName(location)) || (isNullIsland ? 'Null Island' : '');
  const address = location ? placeAddress(location) : '';

  // Set when the search has already flown the camera to the new point, so the recentring effect
  // below leaves that animation alone.
  const cameraMovedBySearchRef = useRef(false);

  // Initialize current style from config (prefer isDefault, fallback to first)
  const [currentStyleUrl, setCurrentStyleUrl] = useState(() => {
    if (config.mapStyles && config.mapStyles.length > 0) {
      // Use style marked as default, or fallback to first style
      const defaultStyle = config.mapStyles.find((s) => s.isDefault);
      return defaultStyle?.url || config.mapStyles[0].url;
    }
    // No fallback - if config is missing, MapLibre will fail with a clear error
    return '';
  });

  // The location pin, once the map exists
  const markerRef = useRef<maplibregl.Marker | null>(null);

  // Read-only and empty, there is nothing to show: a pin on the default centre would look saved
  const showMap = !disabled || location !== null;

  const { containerRef, map, isStyleLoaded } = useMaplibreMap({
    enabled: showMap,
    styleUrl: currentStyleUrl,
    center: [longitude, latitude],
    zoom: isDefaultViewState ? config.defaultZoom || 4.5 : 15, // Use zoom 15 when coordinates are saved
  });

  useReadOnlyMap(map, disabled);

  // POIs are there to be picked, so a read-only map neither loads nor draws them
  const poiDisplayEnabled = Boolean(config.poiDisplayEnabled) && !disabled;

  // POI state
  const [displayedPOIs, setDisplayedPOIs] = useState<POI[]>([]);
  const [selectedPOI, setSelectedPOI] = useState<POI | null>(null);
  // Bumped by every POI update, so a fetch that returns after a newer one started is discarded
  const poiRequestIdRef = useRef(0);
  // Bumped by every pick of a location, so a lookup that returns after a newer pick is discarded
  const selectionIdRef = useRef(0);
  // Read by lookups that outlive the render that started them, so it is always the latest value
  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;
  /** Whether a pick may still be saved once its lookup has returned. */
  const isCurrentPick = (selectionId: number): boolean =>
    selectionId === selectionIdRef.current && !disabledRef.current;
  /** Drops a pick still being looked up, with the highlight and the dropped pin it left behind. */
  const dropPendingPick = () => {
    selectionIdRef.current++;
    setSelectedPOI(null);
    markerRef.current?.setLngLat([longitude, latitude]);
  };
  // A pick must not outlive the field: moving to Strapi's Published tab unmounts it, and the lookup
  // would then announce a location that was never saved
  useEffect(
    () => () => {
      selectionIdRef.current++;
    },
    []
  );
  const updatePOITimerRef = useRef<NodeJS.Timeout | null>(null);
  const poiLayersRef = useRef<LayerConfig[]>([]);

  // Layer control state - initialize from config
  const [poiLayers, setPoiLayers] = useState<LayerConfig[]>(() => {
    if (!config.poiDisplayEnabled) return [];

    // New format: use poiSources array
    if (config.poiSources && config.poiSources.length > 0) {
      return config.poiSources.map((source) => ({
        id: source.id,
        name: source.name,
        enabled: source.enabled !== false, // Default to enabled if not specified
        color: source.color, // Pass the color from config
        sourceType: source.type,
      }));
    }

    return [];
  });

  // Keep ref in sync with state
  useEffect(() => {
    poiLayersRef.current = poiLayers;
  }, [poiLayers]);

  // The map opens before the plugin config has arrived; move it to the configured view once it has
  // (only when no value is saved — a saved point decides the view on its own).
  useEffect(() => {
    if (!map || !isDefaultViewState) return;
    map.jumpTo({ center: config.defaultCenter, zoom: config.defaultZoom });
  }, [map, config.defaultCenter, config.defaultZoom, isDefaultViewState]);

  // Update map style when config is loaded
  useEffect(() => {
    if (config.mapStyles && config.mapStyles.length > 0) {
      // Use style marked as default, or fallback to first style
      const defaultStyle = config.mapStyles.find((s) => s.isDefault);
      const newStyleUrl = defaultStyle?.url || config.mapStyles[0].url;
      // Setting the URL already in use is a no-op, so there is nothing to compare against
      if (newStyleUrl) {
        setCurrentStyleUrl(newStyleUrl);
      }
    }
  }, [config.mapStyles]);

  // Update layers when config changes
  useEffect(() => {
    if (!config.poiDisplayEnabled) {
      setPoiLayers([]);
      return;
    }

    // Use poiSources array
    if (config.poiSources && config.poiSources.length > 0) {
      setPoiLayers(
        config.poiSources.map((source) => ({
          id: source.id,
          name: source.name,
          enabled: source.enabled !== false,
          color: source.color, // Pass the color from config
          sourceType: source.type,
        }))
      );
      return;
    }

    setPoiLayers([]);
  }, [config.poiDisplayEnabled, config.poiSources]);

  // Handle layer toggle from layer control
  const handleLayerToggle = useCallback((layerId: string, enabled: boolean) => {
    setPoiLayers((prevLayers) =>
      prevLayers.map((layer) => (layer.id === layerId ? { ...layer, enabled } : layer))
    );
    // Note: updatePOIMarkers() will be triggered by the useEffect that watches poiLayers
  }, []);

  // Circle layer ids of the PMTiles sources currently switched on
  const pmtilesLayerIds = useMemo(
    () =>
      (config.poiSources || [])
        .filter((s) => s.type === 'pmtiles' && poiLayers.find((l) => l.id === s.id)?.enabled)
        .map((s) => pmtilesCircleLayerId(s.id)),
    [config.poiSources, poiLayers]
  );

  // POI sources for SearchBox, with `enabled` reflecting the live layer-control toggle
  // rather than each source's static default from plugin config
  const searchablePoiSources = useMemo(
    () =>
      (config.poiSources || []).map((source) => ({
        ...source,
        enabled: poiLayers.find((layer) => layer.id === source.id)?.enabled ?? source.enabled,
      })),
    [config.poiSources, poiLayers]
  );

  // Callback passed to SearchBox so it can query features loaded in the map (for PMTiles sources)
  const queryMapFeatures = (sourceId: string, sourceLayer: string) => {
    if (!map) return [];
    try {
      return map.querySourceFeatures(sourceId, { sourceLayer }) as {
        geometry: { type: string; coordinates: number[] };
        properties: Record<string, unknown> | null;
        id?: string | number;
      }[];
    } catch {
      return [];
    }
  };

  // Update POI markers based on map viewport (with debouncing)
  const updatePOIMarkers = async () => {
    // Clear any pending update
    if (updatePOITimerRef.current) {
      clearTimeout(updatePOITimerRef.current);
    }

    // Debounce updates to avoid overwhelming MapLibre
    updatePOITimerRef.current = setTimeout(async () => {
      const requestId = ++poiRequestIdRef.current;

      // Use ref to get the most current layer state (not closure state)
      const currentPoiLayers = poiLayersRef.current;

      // Check if any layer is enabled (calculate inside the async function to get latest state)
      const hasEnabledLayers = currentPoiLayers.some((layer) => layer.enabled);

      if (!map || !poiDisplayEnabled) {
        return;
      }

      // If no layers are enabled, clear POIs
      if (!hasEnabledLayers) {
        setDisplayedPOIs([]);
        return;
      }

      const zoom = map.getZoom();

      // Hide POIs when zoomed out
      if (zoom < (config.poiMinZoom || 10)) {
        setDisplayedPOIs([]);
        return;
      }

      const bounds = map.getBounds();
      const center = map.getCenter();

      try {
        // Get enabled layers from current state
        const enabledLayers = currentPoiLayers.filter((layer) => layer.enabled);

        // Collect POIs from all enabled sources
        const allPOIs: POI[] = [];

        for (const layer of enabledLayers) {
          // Find API URL for this layer
          let apiUrl: string | null = null;
          let mapName: string = layer.name;

          // New format: find in poiSources
          if (config.poiSources) {
            const source = config.poiSources.find((s) => s.id === layer.id);
            if (source) {
              apiUrl = source.apiUrl;
              mapName = source.name;
              // PMTiles sources are rendered natively as vector tile layers — skip HTTP fetch
              if (source.type === 'pmtiles') continue;
            }
          }

          if (apiUrl) {
            const pois = await queryPOIsForViewport(
              {
                north: bounds.getNorth(),
                south: bounds.getSouth(),
                east: bounds.getEast(),
                west: bounds.getWest(),
              },
              [center.lng, center.lat],
              config.poiMaxDisplay || 100,
              {
                nominatimUrl: config.nominatimUrl || 'https://nominatim.openstreetmap.org',
                customApiUrl: apiUrl,
                mapName: mapName,
                layerId: layer.id,
                radius: 100,
                categories: [],
              }
            );

            allPOIs.push(...pois);
          }
        }

        // The viewport moved on while this was loading: the newer update owns the result
        if (requestId !== poiRequestIdRef.current) return;

        // Use requestAnimationFrame to update during next render cycle
        requestAnimationFrame(() => {
          setDisplayedPOIs(allPOIs);
        });
      } catch (error) {
        console.error('Failed to load POIs:', error);
      }
    }, 300); // 300ms debounce delay
  };

  // Handle main marker drag - reposition the point directly on the map.
  // Snaps to a nearby POI just like double-clicking the map does.
  const handleMainMarkerDragEnd = async (lngLat: maplibregl.LngLat) => {
    if (disabled) {
      // The field was disabled during the drag: put the pin back on the saved point
      markerRef.current?.setLngLat([longitude, latitude]);
      return;
    }
    await setLocationWithPOISnap([lngLat.lng, lngLat.lat], 'marker_drag');
  };

  // How close, in meters, a double-click or marker drop has to land to a POI to pick it (default 5)
  const snapRadius = typeof config.poiSnapRadius === 'number' ? config.poiSnapRadius : 5;

  /**
   * City, region and country at a point, from Nominatim. Custom POI sources carry at most an
   * address string of their own, so their places are looked up here.
   */
  const lookupAddressDetails = async ([lng, lat]: [number, number]) => {
    // The snap radius, as for a double-click: Nominatim's place within it is the POI itself (a
    // source exported from OSM shares its coordinates), and keeps its postcode
    const { addressDetails } = await queryNominatim(
      lat,
      lng,
      snapRadius,
      config.nominatimUrl || 'https://nominatim.openstreetmap.org',
      locale
    );
    return addressDetails;
  };

  /**
   * `distance` is set when the POI was snapped to rather than clicked directly, so the notification
   * can say how far the picked point ended up from where the user actually pointed.
   */
  const handlePOIClick = async (poi: POI, distance?: number, cameraMoved = false) => {
    setSelectedPOI(poi);

    // The address stays the POI's own; only the administrative levels are looked up when missing
    const address = poi.address || '';
    const selectionId = ++selectionIdRef.current;
    const addressDetails = poi.addressDetails ?? (await lookupAddressDetails(poi.coordinates));
    // Something else was picked, or the field was disabled, while this was loading
    if (!isCurrentPick(selectionId)) return;

    // Update field values with POI data as GeoJSON Feature
    updateValues(
      createLocationFeature(poi.coordinates, {
        name: poi.name,
        address: address,
        source: poi.source === 'custom' ? poi.layerId : 'nominatim',
        sourceId: poi.id,
        sourceLayer: poi.mapName,
        category: poi.type,
        inputMethod: 'poi_click',
        addressDetails,
        metadata: poi.metadata,
      }),
      cameraMoved
    );

    const messageId = selectionMessageId(Boolean(poi.mapName), distance !== undefined);
    toggleNotification({
      type: 'success',
      message: formatMessage(
        { id: getTranslation(messageId), defaultMessage: SELECTION_MESSAGES[messageId] },
        {
          name: poi.name,
          layer: poi.mapName,
          distance: distance === undefined ? undefined : Math.round(distance),
        }
      ),
    });
  };

  // Handle map click - check for POI marker clicks (GeoJSON and PMTiles layers)
  const handleMapClick = (evt: maplibregl.MapMouseEvent) => {
    if (!map || disabled) return;

    // Collect all queryable layers (GeoJSON + PMTiles)
    const drawnPmtilesLayerIds = pmtilesLayerIds.filter((id) => map.getLayer(id));
    const allQueryLayers = [
      ...(map.getLayer(POI_CIRCLE_LAYER_ID) ? [POI_CIRCLE_LAYER_ID] : []),
      ...drawnPmtilesLayerIds,
    ];

    if (allQueryLayers.length === 0) return;

    const features = map.queryRenderedFeatures(evt.point, { layers: allQueryLayers });
    if (!features || features.length === 0) return;

    const feature = features[0];

    // Handle click on a PMTiles vector tile feature
    if (feature.layer?.id?.startsWith(PMTILES_CIRCLE_PREFIX)) {
      const sourceId = feature.layer.id.replace(PMTILES_CIRCLE_PREFIX, '');
      const sourceConfig = config.poiSources?.find((s) => s.id === sourceId);
      const coords = (feature.geometry as unknown as { coordinates: [number, number] }).coordinates;
      const poi: POI = {
        id: String(feature.id ?? `pmtiles-${Date.now()}`),
        name: String(feature.properties?.name ?? 'Unknown'),
        type: String(feature.properties?.type ?? 'poi'),
        coordinates: coords,
        address: sourceAddress(feature.properties),
        source: 'custom',
        mapName: sourceConfig?.name,
        layerId: sourceId,
        metadata: feature.properties as Record<string, unknown>,
      };
      handlePOIClick(poi);
      return;
    }

    // Handle click on a GeoJSON POI marker
    const featureName = feature.properties?.name;
    let clickedPOI = displayedPOIs.find((p) => p.name === featureName);

    // Fallback: try to match by ID if name didn't work
    if (!clickedPOI) {
      clickedPOI = displayedPOIs.find((p) => p.id === feature.id);
    }

    // Fallback: try string comparison if numeric ID didn't match
    if (!clickedPOI && feature.id !== undefined) {
      clickedPOI = displayedPOIs.find((p) => p.id === String(feature.id));
    }

    if (clickedPOI) {
      handlePOIClick(clickedPOI);
    }
  };

  // Double-click handler - searches for nearby POI or saves coordinates only
  const handleMapDoubleClick = async (evt: maplibregl.MapMouseEvent) => {
    if (disabled) return;
    evt.preventDefault();
    await setLocationWithPOISnap([evt.lngLat.lng, evt.lngLat.lat], 'map_click');
  };

  /**
   * Place the location at the given coordinates, snapping to the nearest POI
   * within the configured radius. Falls back to plain coordinates when no POI
   * is close enough. Shared by the double-click and marker-drag handlers and by
   * coordinates typed in the search box, so all three behave identically.
   */
  const setLocationWithPOISnap = async (
    clickCoords: [number, number],
    inputMethod: 'map_click' | 'marker_drag' | 'coordinates'
  ) => {
    const selectionId = ++selectionIdRef.current;
    // Coordinates come from the search box, which has already flown there
    const cameraMoved = inputMethod === 'coordinates';

    // Try to find nearby POI within snap radius from all enabled sources
    try {
      const enabledLayers = poiLayers.filter((layer) => layer.enabled);
      const allNearbyPOIs: POI[] = [];

      // Nominatim covers the basemap's own POIs, so it is queried once per gesture — independently
      // of how many custom sources are configured, and also when none is.
      const { pois: basemapPOIs, addressDetails } = await queryNominatim(
        clickCoords[1], // lat
        clickCoords[0], // lng
        snapRadius,
        config.nominatimUrl || 'https://nominatim.openstreetmap.org',
        locale
      );

      allNearbyPOIs.push(...basemapPOIs);

      // Search in all enabled sources
      for (const layer of enabledLayers) {
        let apiUrl: string | null = null;
        let mapName: string = layer.name;

        // Find in poiSources
        if (config.poiSources) {
          const source = config.poiSources.find((s) => s.id === layer.id);
          if (source) {
            apiUrl = source.apiUrl;
            mapName = source.name;
            // PMTiles sources: snap handled below via queryRenderedFeatures
            if (source.type === 'pmtiles') continue;
          }
        }

        if (apiUrl) {
          const pois = await searchNearbyCustomPOIs(
            clickCoords[1], // lat
            clickCoords[0], // lng
            {
              nominatimUrl: config.nominatimUrl || 'https://nominatim.openstreetmap.org',
              language: locale,
              customApiUrl: apiUrl,
              mapName: mapName,
              layerId: layer.id,
              radius: snapRadius,
              categories: [],
            }
          );

          allNearbyPOIs.push(...pois);
        }
      }

      // Snap on PMTiles sources via queryRenderedFeatures
      if (map) {
        const drawnPmtilesLayerIds = pmtilesLayerIds.filter((id) => map.getLayer(id));
        if (drawnPmtilesLayerIds.length > 0) {
          const pixelPoint = map.project({ lng: clickCoords[0], lat: clickCoords[1] });
          const pixelRadius = 20;
          const bbox: [[number, number], [number, number]] = [
            [pixelPoint.x - pixelRadius, pixelPoint.y - pixelRadius],
            [pixelPoint.x + pixelRadius, pixelPoint.y + pixelRadius],
          ];
          const rendered = map.queryRenderedFeatures(bbox, { layers: drawnPmtilesLayerIds });
          for (const f of rendered) {
            const coords = (f.geometry as unknown as { coordinates: [number, number] }).coordinates;
            const dist = calculateDistance(clickCoords, coords);
            if (dist <= snapRadius) {
              const sourceId = f.layer.id.replace(PMTILES_CIRCLE_PREFIX, '');
              const sourceConfig = config.poiSources?.find((s) => s.id === sourceId);
              allNearbyPOIs.push({
                id: String(f.id ?? `pmtiles-snap-${Date.now()}`),
                name: String(f.properties?.name ?? 'Unknown'),
                type: String(f.properties?.type ?? 'poi'),
                coordinates: coords,
                address: sourceAddress(f.properties),
                source: 'custom',
                mapName: sourceConfig?.name,
                layerId: sourceId,
                metadata: f.properties as Record<string, unknown>,
                distance: dist,
              });
            }
          }
        }
      }

      // Something else was picked, or the field was disabled, while this was loading
      if (!isCurrentPick(selectionId)) return;

      // Find the nearest POI
      const nearestPOI = findNearestPOI(clickCoords, allNearbyPOIs);

      if (nearestPOI && nearestPOI.distance !== undefined && nearestPOI.distance <= snapRadius) {
        // Found a POI within snap radius - handlePOIClick does the processing and the notification.
        // A custom POI takes the administrative levels of the reverse lookup just made.
        await handlePOIClick(
          { ...nearestPOI, addressDetails: nearestPOI.addressDetails ?? addressDetails },
          nearestPOI.distance,
          cameraMoved
        );
      } else {
        // No POI found nearby - save the coordinates and the administrative levels only. The
        // nearest place is too far for its street to be this point's, but not its city.
        updateValues(
          createLocationFeature(clickCoords, {
            inputMethod,
            addressDetails,
          }),
          cameraMoved
        );

        toggleNotification({
          type: 'info',
          message: formatMessage({
            id: getTranslation('coordinates-saved'),
            defaultMessage: 'Coordinates set',
          }),
        });
      }
    } catch (error) {
      console.error('Failed to search nearby POIs:', error);
      if (!isCurrentPick(selectionId)) return;

      // Fallback: save coordinates only as minimal GeoJSON Feature
      updateValues(
        createLocationFeature(clickCoords, {
          inputMethod,
        }),
        cameraMoved
      );

      toggleNotification({
        type: 'info',
        message: formatMessage({
          id: getTranslation('coordinates-saved'),
          defaultMessage: 'Coordinates set',
        }),
      });
    }
  };

  /** `cameraMoved` when the search has already flown to the point, so it must not be recentred. */
  const updateValues = (picked: LocationFeature, cameraMoved = false) => {
    if (!picked) return;
    // Every way of placing a point ends here, so this is where the saved precision is decided.
    const feature: LocationFeature = {
      ...picked,
      geometry: { ...picked.geometry, coordinates: roundCoordinates(picked.geometry.coordinates) },
    };
    const [lng, lat] = feature.geometry.coordinates;
    // Placed directly: a drag that snaps back onto the point already saved leaves the coordinates
    // unchanged, so the effect that follows them would leave the pin where it was dropped.
    markerRef.current?.setLngLat([lng, lat]);
    // Only for a change the recentring effect will see, or it would skip the next one instead.
    cameraMovedBySearchRef.current =
      cameraMoved && (isDefaultViewState || lng !== longitude || lat !== latitude);
    ownKeyRef.current = locationKey(feature);
    onChange({ target: { name, value: JSON.stringify(feature), type: 'json' } });
  };

  const handleClear = () => {
    dropPendingPick();
    ownKeyRef.current = locationKey(null);
    onChange({ target: { name, value: null, type: 'json' } });
    // The button goes away with the location, and would take the keyboard focus with it
    searchInputRef.current?.focus();
  };

  // Handle search result selection from SearchBox
  const handleSearchResult = async (feature: LocationFeature) => {
    if (disabled) return;
    // Update map position
    if (feature.geometry?.coordinates) {
      const [lng, lat] = feature.geometry.coordinates;
      map?.flyTo({
        // Zoom 15, not 16: flyTo derives both the duration and the height of its arc from the
        // length of the flight path, and the extra level made the camera climb higher and take
        // noticeably longer. 15 is also what the map opens at for a saved value.
        center: [lng, lat],
        zoom: 15,
        essential: true,
      });
    }

    const selectionId = ++selectionIdRef.current;
    // Nominatim results carry their administrative levels already; custom POIs need a lookup
    const addressDetails =
      feature.properties.addressDetails ??
      (feature.properties.source === 'nominatim'
        ? undefined
        : await lookupAddressDetails(feature.geometry.coordinates));
    if (!isCurrentPick(selectionId)) return;

    // Update form values - this will call onChange ONCE
    updateValues(
      addressDetails
        ? { ...feature, properties: { ...feature.properties, addressDetails } }
        : feature,
      // The flyTo above is the camera move for this change: an easeTo would cut the flight short
      true
    );

    // Show notification
    toggleNotification({
      type: 'success',
      message: formatMessage(
        {
          id: getTranslation('notification.selected'),
          defaultMessage: SELECTION_MESSAGES['notification.selected'],
        },
        { name: placeName(feature) || placeAddress(feature) }
      ),
    });
  };

  // Coordinates from the search box are placed like a double-click, after the same flight as a result
  const handleSearchCoordinates = async (coordinates: [number, number]) => {
    if (disabled) return;
    map?.flyTo({ center: coordinates, zoom: 15, essential: true });
    await setLocationWithPOISnap(coordinates, 'coordinates');
  };

  // Keep the picked point centred when it moves — but never touch the zoom. This used to fly to a
  // hardcoded zoom 15, which threw the user back out whenever they placed a point while zoomed in,
  // and silently undid the search's own flyTo to 16. The zoom is the user's working context;
  // choosing a point is not a request to change it.
  useEffect(() => {
    if (cameraMovedBySearchRef.current) {
      cameraMovedBySearchRef.current = false;
      return;
    }
    if (!isDefaultViewState && map) {
      map.easeTo({ center: [longitude, latitude] });
    }
  }, [map, longitude, latitude, isDefaultViewState]);

  // Listeners registered below outlive the render that registered them; going through this ref
  // they always run the latest updatePOIMarkers, with the latest config and state.
  const updatePOIMarkersRef = useRef(updatePOIMarkers);
  updatePOIMarkersRef.current = updatePOIMarkers;

  // Load POIs when map moves or zooms
  useEffect(() => {
    if (!map || !poiDisplayEnabled) return;

    const handleMapUpdate = () => {
      updatePOIMarkersRef.current();
    };

    // Load POIs for the view the map opened on. Only the camera is needed for that, not the style,
    // so there is no reason to wait for 'load' — which would never fire had it already happened.
    handleMapUpdate();

    // Reload POIs when map moves or zooms
    map.on('moveend', handleMapUpdate);
    map.on('zoomend', handleMapUpdate);

    return () => {
      map.off('moveend', handleMapUpdate);
      map.off('zoomend', handleMapUpdate);
      // Clear pending timer on cleanup
      if (updatePOITimerRef.current) {
        clearTimeout(updatePOITimerRef.current);
      }
    };
  }, [map, poiDisplayEnabled, config.poiMinZoom, config.poiMaxDisplay, config.poiSources]);

  // Reload POIs when layers are toggled. Keyed on the on/off states alone, so a new array with the
  // same toggles does not refetch.
  const poiLayerToggles = poiLayers.map((l) => `${l.id}:${l.enabled}`).join(',');
  useEffect(() => {
    if (!map || !poiDisplayEnabled) return;
    updatePOIMarkersRef.current();
  }, [map, poiDisplayEnabled, poiLayerToggles]);

  // Add cursor pointer on POI hover (GeoJSON and PMTiles layers), when a click would pick the POI
  useEffect(() => {
    if (!map || !poiDisplayEnabled) return;

    const handleMouseEnter = () => {
      map.getCanvas().style.cursor = 'pointer';
    };

    const handleMouseLeave = () => {
      map.getCanvas().style.cursor = '';
    };

    // Listeners bound to a layer id need no loaded style and tolerate a layer that does not exist
    // yet, so they can go on straight away. The ids are fixed here so cleanup removes exactly the
    // listeners that were added, whatever the layer toggles say by then.
    const layerIds = [POI_CIRCLE_LAYER_ID, ...pmtilesLayerIds];
    for (const layerId of layerIds) {
      map.on('mouseenter', layerId, handleMouseEnter);
      map.on('mouseleave', layerId, handleMouseLeave);
    }

    return () => {
      for (const layerId of layerIds) {
        map.off('mouseenter', layerId, handleMouseEnter);
        map.off('mouseleave', layerId, handleMouseLeave);
      }
      // Without its listener, nothing else would reset it if the pointer is over a POI right now
      handleMouseLeave();
    };
  }, [map, poiDisplayEnabled, pmtilesLayerIds]);

  // Map and marker listeners are attached once, and call whatever the latest render defined, so they
  // never act on the state of the render that happened to attach them.
  const mapHandlersRef = useRef({
    click: handleMapClick,
    dblclick: handleMapDoubleClick,
    markerDragEnd: handleMainMarkerDragEnd,
  });
  mapHandlersRef.current = {
    click: handleMapClick,
    dblclick: handleMapDoubleClick,
    markerDragEnd: handleMainMarkerDragEnd,
  };

  useEffect(() => {
    if (!map) return;
    const onClick = (evt: maplibregl.MapMouseEvent) => mapHandlersRef.current.click(evt);
    const onDblClick = (evt: maplibregl.MapMouseEvent) => mapHandlersRef.current.dblclick(evt);
    map.on('click', onClick);
    map.on('dblclick', onDblClick);
    return () => {
      map.off('click', onClick);
      map.off('dblclick', onDblClick);
    };
  }, [map]);

  // The location pin. Created once per map; the effect below moves it.
  useEffect(() => {
    if (!map) return;
    const marker = new maplibregl.Marker({
      color: '#4945ff' /* primary600 */,
      draggable: !disabled,
    })
      .setLngLat([longitude, latitude])
      .addTo(map);
    marker.on('dragend', () => mapHandlersRef.current.markerDragEnd(marker.getLngLat()));
    markerRef.current = marker;
    return () => {
      marker.remove();
      markerRef.current = null;
    };
    // Position and draggability are only the starting point; the effects below follow them from
    // then on, and recreating the marker on every move would drop a drag in progress.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);

  useEffect(() => {
    markerRef.current?.setLngLat([longitude, latitude]);
  }, [longitude, latitude]);

  useEffect(() => {
    markerRef.current?.setDraggable(!disabled);
    if (!disabled) return;
    // For good: the pick must not come back if the field is enabled again.
    dropPendingPick();
    // The view opens on the pin and cannot be moved from now on, so it must not stay panned away
    if (location) map?.jumpTo({ center: [longitude, latitude], zoom: 15 });
    // Only on the switch itself; the effect above follows the coordinates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled]);

  // A value this field did not write came from outside (discarded changes, another locale): a pick
  // still being looked up was made on the old one and must not overwrite it. A layout effect, so
  // that no lookup can return between the new value and the drop.
  const currentKey = locationKey(location);
  const ownKeyRef = useRef(currentKey);
  useLayoutEffect(() => {
    if (currentKey === ownKeyRef.current) return;
    ownKeyRef.current = currentKey;
    dropPendingPick();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentKey]);

  // A stored value that cannot be read shows as no location, but can still be removed
  const canClear = !disabled && value !== null && value !== undefined && value !== '';

  // "lat, lon" is what Google Maps, openstreetmap.org's search and our own search box accept pasted.
  const coordinatesText = location ? `${latitude}, ${longitude}` : '';

  // The clipboard API is missing outside a secure context (an admin served over plain http), so a
  // failure is reported rather than leaving the user to paste whatever was there before.
  const handleCopyCoordinates = async () => {
    try {
      await navigator.clipboard.writeText(coordinatesText);
      toggleNotification({
        type: 'info',
        message: formatMessage({
          id: getTranslation('notification.coordinates-copied'),
          defaultMessage: 'Coordinates copied',
        }),
      });
    } catch (error) {
      console.error('MapField: could not copy the coordinates', error);
      toggleNotification({
        type: 'danger',
        message: formatMessage({
          id: getTranslation('notification.copy-failed'),
          defaultMessage: 'Could not copy the coordinates',
        }),
      });
    }
  };

  // Draw the POI layers, and draw them again whenever a style swap has wiped them.
  useEffect(() => {
    if (!map || !isStyleLoaded) return;
    syncPoiLayers(map, {
      geojson:
        poiDisplayEnabled && displayedPOIs.length > 0
          ? buildPoiFeatureCollection(displayedPOIs, selectedPOI)
          : null,
      colorExpression: buildColorMatchExpression(poiLayers),
      pmtiles: (config.poiSources || [])
        .filter((source) => source.type === 'pmtiles')
        .map((source) => ({
          source,
          enabled: poiDisplayEnabled && Boolean(poiLayers.find((l) => l.id === source.id)?.enabled),
        })),
      pmtilesMinZoom: config.poiMinZoom ?? 10,
    });
  }, [
    map,
    isStyleLoaded,
    displayedPOIs,
    selectedPOI,
    poiLayers,
    poiDisplayEnabled,
    config.poiSources,
    config.poiMinZoom,
  ]);

  return (
    // Field.Root/Field.Label rather than a Typography reproducing `variant="pi"`,
    // `textColor="neutral800"`, `fontWeight="bold"` by hand — that trio is exactly what Field.Label
    // renders internally, and copying it means the label silently stops matching every other field
    // in the edit view the day the design system changes it.
    <Field.Root name={name} hint={hint} error={error} required={required} gap={4}>
      <Field.Label action={labelAction}>{label || name}</Field.Label>

      {!disabled && (
        <SearchBox
          ref={searchRef}
          onSelectResult={handleSearchResult}
          onSelectCoordinates={handleSearchCoordinates}
          nominatimUrl={config.nominatimUrl || 'https://nominatim.openstreetmap.org'}
          poiSearchEnabled={config.poiSearchEnabled}
          poiSources={searchablePoiSources}
          queryMapFeatures={queryMapFeatures}
        />
      )}

      {/* hasRadius, not borderRadius: '4px' — the literal was the theme's borderRadius token
          spelled out, so the map corners would have drifted from every other boxed surface.
          The height follows the window: a fixed 500px made the whole field ~850px tall, more than
          a laptop shows at once. 440px keeps search and map within the 512px Strapi gives its own
          tallest inputs (Wysiwyg, Blocks); 280px is the least that still shows a neighbourhood.
          The 1px neutral200 outline is the one every Strapi input draws, so the map reads as a
          field like the ones below it rather than a picture stuck in the form. */}
      {showMap ? (
        <Box
          height="clamp(280px, 45vh, 440px)"
          width="100%"
          hasRadius
          overflow="hidden"
          borderColor="neutral200"
          borderStyle="solid"
          borderWidth="1px"
          background={disabled ? 'neutral150' : undefined}
          data-maplibre-field-read-only={disabled || undefined}
        >
          <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
        </Box>
      ) : (
        <Flex
          justifyContent="center"
          padding={6}
          hasRadius
          background="neutral150"
          borderColor="neutral200"
          borderStyle="solid"
          borderWidth="1px"
        >
          <Typography textColor="neutral600">
            {formatMessage({
              id: getTranslation('fields.no-location'),
              defaultMessage: 'No location',
            })}
          </Typography>
        </Flex>
      )}

      {/* The controls render nothing themselves: each one adds itself to the map above. */}
      {/* keyed so a late-arriving config value rebuilds the controls with the right mode */}
      {!disabled && (
        <MapControls
          key={String(config.useFullscreenPseudo ?? true)}
          map={map}
          pseudo={config.useFullscreenPseudo ?? true}
        />
      )}
      {!disabled && config.mapStyles && config.mapStyles.length > 1 && (
        <BasemapControlComponent
          map={map}
          mapStyles={config.mapStyles}
          currentStyleUrl={currentStyleUrl}
          onStyleChange={setCurrentStyleUrl}
        />
      )}
      {!disabled && poiLayers.length > 0 && (
        <LayerControl map={map} layers={poiLayers} onLayerToggle={handleLayerToggle} />
      )}

      <Grid.Root gap={2} marginTop={1}>
        {/* Row 1: Name (half) + Coordinates (half), each on its own row on narrow screens as in the
            edit view. Not a third: a read-only field must not cut what it shows, and "lat, lon" with
            7 decimals, a minus and a 3-digit longitude does not fit one. One field, latitude first,
            because it shows exactly what its copy button copies: the "lat, lon" that
            openstreetmap.org, Google Maps and our search box accept pasted. The stored value stays
            [lng, lat] (GeoJSON). */}
        <Grid.Item col={6} s={12} xs={12} direction="column" alignItems="stretch">
          <Field.Root>
            <Field.Label>
              {formatMessage({ id: getTranslation('fields.name'), defaultMessage: 'Name' })}
            </Field.Label>
            <Field.Input name="place_name" value={locationName} placeholder="—" disabled />
          </Field.Root>
        </Grid.Item>
        <Grid.Item col={6} s={12} xs={12} direction="column" alignItems="stretch">
          <Field.Root>
            <Field.Label>
              {formatMessage({
                id: getTranslation('fields.coordinates'),
                defaultMessage: 'Latitude, longitude',
              })}
            </Field.Label>
            <Field.Input
              name="coordinates"
              value={coordinatesText}
              placeholder="—"
              disabled
              endAction={
                (location || canClear) && (
                  <Flex gap={1}>
                    {location && (
                      <IconButton
                        label={formatMessage({
                          id: getTranslation('fields.copy-coordinates'),
                          defaultMessage: 'Copy coordinates',
                        })}
                        variant="ghost"
                        onClick={handleCopyCoordinates}
                      >
                        <Duplicate />
                      </IconButton>
                    )}
                    {canClear && (
                      <IconButton
                        label={formatMessage({
                          id: getTranslation('fields.clear-location'),
                          defaultMessage: 'Clear location',
                        })}
                        variant="ghost"
                        onClick={handleClear}
                      >
                        <Trash />
                      </IconButton>
                    )}
                  </Flex>
                )
              }
            />
          </Field.Root>
        </Grid.Item>

        {/* Row 2: Address, full width */}
        <Grid.Item col={12} direction="column" alignItems="stretch">
          <Field.Root>
            <Field.Label>
              {formatMessage({ id: getTranslation('fields.address'), defaultMessage: 'Address' })}
            </Field.Label>
            <Field.Input name="address" value={address} placeholder="—" disabled />
          </Field.Root>
        </Grid.Item>
      </Grid.Root>

      <Field.Hint />
      <Field.Error />
    </Field.Root>
  );
});

export default MapField;
