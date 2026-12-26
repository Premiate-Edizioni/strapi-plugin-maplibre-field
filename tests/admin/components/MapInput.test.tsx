import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import MapInput from '../../../admin/src/components/MapInput';
import {
  findNearestPOI,
  queryNominatim,
  queryPOIsForViewport,
} from '../../../admin/src/services/poi-service';
import { IntlProvider } from 'react-intl';
import { DesignSystemProvider } from '@strapi/design-system';
import * as maplibregl from 'maplibre-gl';
import { POI_CIRCLE_LAYER_ID } from '../../../admin/src/components/MapInput/poi-layers';

// vi.mock factories run before the module body, so anything they close over has to be hoisted too.
const {
  mockPluginConfig,
  mockMapInstance,
  mockMarkers,
  mockSearchBoxProps,
  mockToggleNotification,
  mockFocusRef,
  mockCanvas,
  mockGestures,
} = vi.hoisted(() => ({
  mockCanvas: { style: {} as Record<string, string>, tabIndex: 0 },
  // Every way MapLibre lets the user move the camera, each with its own switch
  mockGestures: Object.fromEntries(
    [
      'scrollZoom',
      'boxZoom',
      'dragRotate',
      'dragPan',
      'keyboard',
      'doubleClickZoom',
      'touchZoomRotate',
      'touchPitch',
    ].map((name) => [name, { enable: vi.fn(), disable: vi.fn() }])
  ),
  // The callback ref returned by Strapi's useFocusInputField, called with (field name, element)
  mockFocusRef: vi.fn(),
  mockSearchBoxProps: vi.fn(),
  mockToggleNotification: vi.fn(),
  // Every Marker the component creates, newest last
  mockMarkers: [] as {
    options: { draggable?: boolean; color?: string };
    lngLat: { lng: number; lat: number };
    handlers: Record<string, () => void>;
  }[],
  // Stable config object: a new reference on every render would retrigger the map effects.
  mockPluginConfig: {
    mapStyles: [
      {
        id: 'test',
        name: 'Test Style',
        url: 'https://test-map-style.com/style.json',
        isDefault: true,
      },
    ],
    defaultZoom: 5,
    defaultCenter: [10, 45] as [number, number],
    geocodingProvider: 'nominatim',
    nominatimUrl: 'https://nominatim.test.com',
    poiDisplayEnabled: undefined as boolean | undefined,
    poiSearchEnabled: undefined as boolean | undefined,
    poiSources: undefined as
      { id: string; name: string; apiUrl: string; enabled?: boolean }[] | undefined,
  },
  // Map instance with all the methods MapInput calls
  mockMapInstance: {
    on: vi.fn(),
    off: vi.fn(),
    once: vi.fn((event: string, callback: () => void) => {
      // Fire 'load' event immediately for tests
      if (event === 'load') {
        setTimeout(callback, 0);
      }
    }),
    getZoom: vi.fn(() => 5),
    loaded: vi.fn(() => true),
    querySourceFeatures: vi.fn(() => []),
    getBounds: vi.fn(() => ({
      getNorth: () => 46,
      getSouth: () => 44,
      getEast: () => 11,
      getWest: () => 9,
    })),
    getCenter: vi.fn(() => ({ lng: 10, lat: 45 })),
    getLayer: vi.fn(() => null), // POI layer doesn't exist in tests
    queryRenderedFeatures: vi.fn(() => []),
    getCanvas: vi.fn(() => mockCanvas),
    project: vi.fn(() => ({ x: 0, y: 0 })),
    setStyle: vi.fn(),
    jumpTo: vi.fn(),
    flyTo: vi.fn(),
    easeTo: vi.fn(),
    addControl: vi.fn(),
    removeControl: vi.fn(),
    hasControl: vi.fn(() => true),
    getSource: vi.fn(() => undefined),
    addSource: vi.fn(),
    addLayer: vi.fn(),
    removeLayer: vi.fn(),
    removeSource: vi.fn(),
    setPaintProperty: vi.fn(),
    remove: vi.fn(),
  },
}));

// Mock useStrapiApp and useNotification hooks
vi.mock('@strapi/strapi/admin', () => ({
  useStrapiApp: () => ({
    plugins: {
      'maplibre-field': {
        config: mockPluginConfig,
      },
    },
  }),
  useNotification: () => ({
    toggleNotification: mockToggleNotification,
  }),
  // The real one reads the URL and needs a router
  useFocusInputField: (name: string) => (element: unknown) => mockFocusRef(name, element),
}));

// Mock usePluginConfig hook with stable reference
vi.mock('../../../admin/src/hooks/usePluginConfig', () => ({
  usePluginConfig: () => mockPluginConfig,
}));

// Mock SearchBox component, capturing the props it receives (e.g. poiSources)
vi.mock('../../../admin/src/components/MapInput/SearchBox', async () => {
  const { forwardRef } = await import('react');
  return {
    __esModule: true,
    default: forwardRef<HTMLDivElement, any>((props, ref) => {
      mockSearchBoxProps(props);
      return (
        <div ref={ref} tabIndex={-1}>
          SearchBox
        </div>
      );
    }),
  };
});

// Mock other MapInput components
vi.mock('../../../admin/src/components/MapInput/basemap-control', () => ({
  __esModule: true,
  default: () => <div>BasemapControl</div>,
}));

// Mock LayerControl with a button per layer so tests can simulate the on-map toggle
vi.mock('../../../admin/src/components/MapInput/layer-control', () => ({
  __esModule: true,
  default: ({ layers, onLayerToggle }: any) => (
    <div>
      LayerControl
      {layers.map((layer: any) => (
        <button key={layer.id} onClick={() => onLayerToggle(layer.id, !layer.enabled)}>
          toggle-{layer.id}
        </button>
      ))}
    </div>
  ),
}));

// Mock POI service
vi.mock('../../../admin/src/services/poi-service', async (importOriginal) => ({
  __esModule: true,
  // Pure, so the real one: it is what turns a source's properties into the saved address
  sourceAddress: (await importOriginal<typeof import('../../../admin/src/services/poi-service')>())
    .sourceAddress,
  // Pure, so the real one: it decides the precision a point is saved with
  roundCoordinates: (
    await importOriginal<typeof import('../../../admin/src/services/poi-service')>()
  ).roundCoordinates,
  createLocationFeature: vi.fn(
    (coords: [number, number], properties: Record<string, any> = {}) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: coords },
      properties: Object.fromEntries(
        Object.entries(properties).filter(([, v]) => v != null && v !== '')
      ),
    })
  ),
  queryPOIsForViewport: vi.fn(() => Promise.resolve([])),
  searchNearbyCustomPOIs: vi.fn(() => []),
  queryNominatim: vi.fn(() => Promise.resolve({ pois: [] })),
  findNearestPOI: vi.fn(() => null),
  calculateDistance: vi.fn(() => 0),
}));

// Mock pmtiles
// MapInput calls `new Protocol()`, so the mock has to be constructible.
vi.mock('pmtiles', () => ({
  Protocol: class {
    tile = vi.fn();
  },
}));

// Mock maplibre-gl. Everything MapInput constructs has to be constructible — no arrow functions.
vi.mock('maplibre-gl', () => {
  function Marker(this: any, options: { draggable?: boolean; color?: string }) {
    const record = { options, lngLat: { lng: 0, lat: 0 }, handlers: {} as Record<string, any> };
    mockMarkers.push(record);
    this.setLngLat = (lngLat: [number, number]) => {
      record.lngLat = { lng: lngLat[0], lat: lngLat[1] };
      return this;
    };
    this.getLngLat = () => record.lngLat;
    this.addTo = () => this;
    this.setDraggable = (draggable: boolean) => {
      record.options.draggable = draggable;
      return this;
    };
    this.on = (event: string, handler: () => void) => {
      record.handlers[event] = handler;
      return this;
    };
    this.remove = vi.fn();
  }
  const control = () =>
    vi.fn(function (this: any, options: unknown) {
      this.options = options;
    });

  return {
    addProtocol: vi.fn(),
    removeProtocol: vi.fn(),
    setWorkerUrl: vi.fn(),
    Map: vi.fn(function () {
      return mockMapInstance;
    }),
    Marker,
    FullscreenControl: control(),
    NavigationControl: control(),
    GeolocateControl: control(),
  };
});

/** What MapLibre does at the end of a pin drag: move the marker, then fire `dragend`. */
const dragMarkerTo = (lng: number, lat: number) => {
  const marker = mockMarkers[mockMarkers.length - 1];
  act(() => {
    marker.lngLat = { lng, lat };
    marker.handlers.dragend();
  });
};

const MockMapInput = ({ inputRef, ...props }: any) => (
  <DesignSystemProvider locale="en">
    <IntlProvider locale="en" messages={{}}>
      <MapInput ref={inputRef} {...props} />
    </IntlProvider>
  </DesignSystemProvider>
);

/** Feeds what the field saves back into it, as Strapi's form does. */
const ControlledMapInput = ({ value: initialValue, onChange, ...props }: any) => {
  const [value, setValue] = React.useState(initialValue);
  return (
    <MockMapInput
      {...props}
      value={value}
      onChange={(event: any) => {
        setValue(event.target.value);
        onChange(event);
      }}
    />
  );
};

Object.assign(mockMapInstance, mockGestures);

describe('MapInput Component', () => {
  const mockOnChange = vi.fn();
  const defaultProps = {
    label: 'Map',
    name: 'testMap',
    onChange: mockOnChange,
    value: null,
  };

  beforeEach(() => {
    mockOnChange.mockClear();
    mockToggleNotification.mockClear();
  });

  test('renders without crashing', () => {
    render(<MockMapInput {...defaultProps} />);
    expect(screen.getByText('Map')).toBeInTheDocument();
  });

  test('the field label comes from Field.Label, not a hand-styled Typography', () => {
    render(<MockMapInput {...defaultProps} />);
    // Field.Label renders a <label>; a Typography copying its variant/colour/weight renders a <span>.
    expect(screen.getByText('Map').tagName).toBe('LABEL');
  });

  describe('what Strapi says about the field', () => {
    test('is labelled with its own name, so two map fields can be told apart', () => {
      render(<MockMapInput {...defaultProps} label="Venue" />);
      expect(screen.getByText('Venue').tagName).toBe('LABEL');
      expect(screen.queryByText('Map')).not.toBeInTheDocument();
    });

    test.each([undefined, ''])('falls back to the attribute name when the label is %j', (label) => {
      render(<MockMapInput {...defaultProps} label={label} />);
      expect(screen.getByText('testMap').tagName).toBe('LABEL');
    });

    test('shows the description set in "Configure the view"', () => {
      render(<MockMapInput {...defaultProps} hint="Where the event takes place" />);
      expect(screen.getByText('Where the event takes place')).toBeInTheDocument();
    });

    test('shows the validation error', () => {
      render(<MockMapInput {...defaultProps} error="This value is required." />);
      expect(screen.getByText('This value is required.')).toBeInTheDocument();
    });

    test('marks a required field', () => {
      const { rerender } = render(<MockMapInput {...defaultProps} />);
      expect(screen.getByText('Map')).not.toHaveTextContent('*');
      rerender(<MockMapInput {...defaultProps} required />);
      expect(screen.getByText('Map')).toHaveTextContent('Map*');
    });

    test('shows the localization icon Strapi puts beside the label', () => {
      render(<MockMapInput {...defaultProps} labelAction={<span>localized</span>} />);
      expect(screen.getByText('localized')).toBeInTheDocument();
    });

    test('gives the search box to the ref and to the focus from the URL', () => {
      const inputRef = React.createRef<HTMLElement>();
      mockFocusRef.mockClear();
      render(<MockMapInput {...defaultProps} inputRef={inputRef} />);
      const searchBox = screen.getByText('SearchBox');
      expect(inputRef.current).toBe(searchBox);
      expect(mockFocusRef).toHaveBeenCalledWith('testMap', searchBox);
    });
  });

  test('creates a MapLibre map in its own container, on the configured view', () => {
    vi.mocked(maplibregl.Map).mockClear();
    render(<MockMapInput {...defaultProps} />);

    expect(maplibregl.Map).toHaveBeenCalledTimes(1);
    const [options] = vi.mocked(maplibregl.Map).mock.calls[0] as any[];
    expect(options.container).toBeInstanceOf(HTMLDivElement);
    expect(options.style).toBe('https://test-map-style.com/style.json');
    expect(options.center).toEqual([10, 45]);
    expect(options.zoom).toBe(5);
  });

  test('the map has the same outline as the inputs below it: 1px, neutral200', () => {
    vi.mocked(maplibregl.Map).mockClear();
    render(<MockMapInput {...defaultProps} />);

    const [options] = vi.mocked(maplibregl.Map).mock.calls[0] as any[];
    const frame = getComputedStyle((options.container as HTMLElement).parentElement!);
    expect(frame.borderTopWidth).toBe('1px');
    expect(frame.borderTopStyle).toBe('solid');
    // neutral200 in the light theme, the border colour of every Strapi input
    expect(frame.borderTopColor).toBe('rgb(220, 220, 228)');
  });

  test('shows no location when there is none, not the centre of the map', () => {
    render(<MockMapInput {...defaultProps} />);
    for (const field of ['Name', 'Latitude, longitude', 'Address']) {
      expect(screen.getByLabelText(field)).toHaveValue('');
      expect(screen.getByLabelText(field)).toHaveAttribute('placeholder', '—');
    }
    expect(screen.queryByRole('button', { name: 'Copy coordinates' })).not.toBeInTheDocument();
    // The pin is still there to be dragged onto the first point
    expect(mockMarkers[mockMarkers.length - 1].lngLat).toEqual({ lng: 10, lat: 45 });
  });

  test('does not call an empty field "Null Island" when the map opens on [0, 0]', () => {
    const { defaultCenter } = mockPluginConfig;
    mockPluginConfig.defaultCenter = [0, 0];
    try {
      render(<MockMapInput {...defaultProps} />);
      expect(screen.getByLabelText('Name')).toHaveValue('');
    } finally {
      mockPluginConfig.defaultCenter = defaultCenter;
    }
  });

  test('displays coordinates from value prop', () => {
    // Use proper GeoJSON Feature format with properties.name or properties.address
    const value = JSON.stringify({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [9.195, 45.464] },
      properties: { name: 'Milano, Italia' },
    });

    render(<MockMapInput {...defaultProps} value={value} />);
    expect(screen.getByDisplayValue('45.464, 9.195')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Milano, Italia')).toBeInTheDocument();
  });

  test('shows the coordinates latitude first, in the one field the copy button copies', () => {
    const value = { type: 'Feature', geometry: { type: 'Point', coordinates: [10, 45] } };
    render(<MockMapInput {...defaultProps} value={value} />);
    expect(screen.getByLabelText('Latitude, longitude')).toHaveValue('45, 10');
  });

  describe('copy coordinates', () => {
    const value = JSON.stringify({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [14.4802381, 42.2456351] },
      properties: { name: 'Fossacesia' },
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    test('copies "lat, lon", the order a map site accepts pasted', async () => {
      const writeText = vi.fn(() => Promise.resolve());
      vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
      render(<MockMapInput {...defaultProps} value={value} />);

      fireEvent.click(screen.getByRole('button', { name: 'Copy coordinates' }));

      await waitFor(() =>
        expect(mockToggleNotification).toHaveBeenCalledWith(
          expect.objectContaining({ type: 'info', message: 'Coordinates copied' })
        )
      );
      expect(writeText).toHaveBeenCalledWith('42.2456351, 14.4802381');
    });

    test('says so when the clipboard is unavailable, as on an admin served over http', async () => {
      vi.stubGlobal('navigator', { ...navigator, clipboard: undefined });
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      render(<MockMapInput {...defaultProps} value={value} />);

      fireEvent.click(screen.getByRole('button', { name: 'Copy coordinates' }));

      await waitFor(() =>
        expect(mockToggleNotification).toHaveBeenCalledWith(
          expect.objectContaining({ type: 'danger', message: 'Could not copy the coordinates' })
        )
      );
      consoleError.mockRestore();
    });
  });

  test('shows the same Name and Address fields whether or not the value is a POI', () => {
    const plain = JSON.stringify({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [9.195, 45.464] },
      properties: { address: 'Via Roma, Milano' },
    });
    const poi = JSON.stringify({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [9.195, 45.464] },
      properties: {
        name: 'Skatespot Centro',
        sourceId: 'SM-skatespots:123',
        address: 'Via Roma 1, Milano',
      },
    });

    const { rerender } = render(<MockMapInput {...defaultProps} value={plain} />);
    expect(screen.getByText('Name')).toBeInTheDocument();
    expect(screen.getByText('Address')).toBeInTheDocument();

    rerender(<MockMapInput {...defaultProps} value={poi} />);
    expect(screen.getByText('Name')).toBeInTheDocument();
    expect(screen.getByText('Address')).toBeInTheDocument();
  });

  test('the Address field holds the address and the Name field the short name', () => {
    const value = JSON.stringify({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [7.5176764, 45.0697151] },
      properties: { name: 'Rivoli', address: '10098 Rivoli, Piemonte, Italia' },
    });

    render(<MockMapInput {...defaultProps} value={value} />);
    expect(screen.getByDisplayValue('Rivoli')).toBeInTheDocument();
    expect(screen.getByDisplayValue('10098 Rivoli, Piemonte, Italia')).toBeInTheDocument();
  });

  test('names [0, 0] "Null Island" instead of giving it an address', () => {
    const value = JSON.stringify({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [0, 0] },
      properties: {},
    });

    render(<MockMapInput {...defaultProps} value={value} />);
    // The joke belongs in Name — it is a place name, not a postal address.
    expect(screen.getByDisplayValue('Null Island')).toBeInTheDocument();
    expect(screen.getByLabelText('Address')).toHaveValue('');
  });

  test('keeps the Address field when the value has no address', () => {
    const value = JSON.stringify({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [9.195, 45.464] },
      properties: {
        name: 'Skatespot Centro',
        sourceId: 'SM-skatespots:123',
      },
    });

    render(<MockMapInput {...defaultProps} value={value} />);
    expect(screen.getByText('Address')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Skatespot Centro')).toBeInTheDocument();
  });

  test('map controls are added in a fixed order, with the configured fullscreen mode', () => {
    // MapLibre appends controls in addControl order, so this order is the on-screen stack order:
    // fullscreen (acts on the container) above zoom/compass/geolocate (act on the view).
    mockMapInstance.addControl.mockClear();

    render(<MockMapInput {...defaultProps} />);

    const added = mockMapInstance.addControl.mock.calls.map(([control]) => control);
    const lastInstance = (ctor: unknown) => {
      const { instances } = vi.mocked(ctor as () => unknown).mock;
      return instances[instances.length - 1];
    };
    expect(added.slice(0, 3)).toEqual([
      lastInstance(maplibregl.FullscreenControl),
      lastInstance(maplibregl.NavigationControl),
      lastInstance(maplibregl.GeolocateControl),
    ]);
    expect(maplibregl.FullscreenControl).toHaveBeenLastCalledWith({ pseudo: true });
    // Without tracking, the geolocate button only re-centres and the user can never switch the
    // location overlay back off.
    expect(maplibregl.GeolocateControl).toHaveBeenLastCalledWith({ trackUserLocation: true });
  });

  test('placing a point recentres the map without changing the zoom', async () => {
    // The recentre only applies to a field that already holds a value (isDefaultViewState).
    const value = JSON.stringify({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [9.195, 45.464] },
      properties: { address: 'Via Roma, Milano' },
    });
    mockMapInstance.easeTo.mockClear();

    render(<ControlledMapInput {...defaultProps} value={value} />);
    // The opening view centres on the saved point too: only what the drop does counts here
    mockMapInstance.easeTo.mockClear();
    dragMarkerTo(9.19, 45.4642);

    await waitFor(() => expect(mockMapInstance.easeTo).toHaveBeenCalled());
    // The zoom is the user's working context — choosing a point must not throw them back out.
    for (const [options] of mockMapInstance.easeTo.mock.calls) {
      expect(options).not.toHaveProperty('zoom');
    }
  });

  test('a search result flies the camera, and nothing cancels the flight', async () => {
    mockMapInstance.flyTo.mockClear();
    mockMapInstance.easeTo.mockClear();

    render(<ControlledMapInput {...defaultProps} />);
    const { onSelectResult } =
      mockSearchBoxProps.mock.calls[mockSearchBoxProps.mock.calls.length - 1][0];

    onSelectResult({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [9.19, 45.46] },
      properties: { name: 'Duomo', address: 'Piazza del Duomo, Milano' },
    });

    await waitFor(() => expect(mockMapInstance.flyTo).toHaveBeenCalledTimes(1));
    // An easeTo here would cut the flight short a frame after it starts.
    expect(mockMapInstance.easeTo).not.toHaveBeenCalled();
  });

  test('pasted coordinates fly there and are saved like a double-click', async () => {
    mockMapInstance.flyTo.mockClear();
    mockMapInstance.easeTo.mockClear();

    render(<ControlledMapInput {...defaultProps} />);
    const { onSelectCoordinates } =
      mockSearchBoxProps.mock.calls[mockSearchBoxProps.mock.calls.length - 1][0];

    onSelectCoordinates([9.1901, 45.4601]);

    await waitFor(() => expect(mockOnChange).toHaveBeenCalledTimes(1));
    const feature = JSON.parse(mockOnChange.mock.calls[0][0].target.value);
    expect(feature.geometry.coordinates).toEqual([9.1901, 45.4601]);
    expect(feature.properties.inputMethod).toBe('coordinates');
    expect(mockMapInstance.flyTo).toHaveBeenCalledTimes(1);
    expect(mockMapInstance.easeTo).not.toHaveBeenCalled();
  });

  test('the geolocate accuracy circle is made click-through', () => {
    // Without this the circle — often kilometres wide on desktop — covers the location pin and
    // swallows the mousedown that starts a drag.
    const injected = document.getElementById('maplibre-field-overrides');
    expect(injected?.textContent).toContain(
      '.maplibregl-user-location-accuracy-circle{pointer-events:none}'
    );
  });

  test('main marker is draggable', () => {
    render(<MockMapInput {...defaultProps} />);
    expect(mockMarkers[mockMarkers.length - 1].options.draggable).toBe(true);
  });

  test('a point placed on the map is saved and shown with 7 decimals, not floating-point noise', async () => {
    render(<ControlledMapInput {...defaultProps} />);

    dragMarkerTo(12.4685157063123, 41.85624318419025);

    await waitFor(() => expect(mockOnChange).toHaveBeenCalledTimes(1));
    const saved = JSON.parse(mockOnChange.mock.calls[0][0].target.value);
    expect(saved.geometry.coordinates).toEqual([12.4685157, 41.8562432]);
    expect(screen.getByLabelText('Latitude, longitude')).toHaveValue('41.8562432, 12.4685157');
  });

  test('dragging the main marker updates coordinates when no POI is nearby', async () => {
    // findNearestPOI is mocked to return null, i.e. nothing within snap radius
    render(<ControlledMapInput {...defaultProps} />);

    dragMarkerTo(9.19, 45.4642);

    await waitFor(() => expect(mockOnChange).toHaveBeenCalledTimes(1));

    const { name, value, type } = mockOnChange.mock.calls[0][0].target;
    expect(name).toBe('testMap');
    expect(type).toBe('json');

    const feature = JSON.parse(value);
    expect(feature.geometry.coordinates).toEqual([9.19, 45.4642]);
    expect(feature.properties.inputMethod).toBe('marker_drag');

    // Coordinate fields reflect the dragged position
    expect(screen.getByDisplayValue('45.4642, 9.19')).toBeInTheDocument();
  });

  test('a drop away from any POI keeps the city of the point, but no address', async () => {
    const addressDetails = { city: 'Perugia', country: 'Italia', country_code: 'it' };
    vi.mocked(queryNominatim).mockResolvedValueOnce({ pois: [], addressDetails });

    render(<MockMapInput {...defaultProps} />);

    dragMarkerTo(12.39, 43.11);

    await waitFor(() => expect(mockOnChange).toHaveBeenCalledTimes(1));

    const { properties } = JSON.parse(mockOnChange.mock.calls[0][0].target.value);
    expect(properties).toEqual({ inputMethod: 'marker_drag', addressDetails });
  });

  test('a custom POI snapped to takes the city from the reverse lookup', async () => {
    const addressDetails = { city: 'Milano', country_code: 'it' };
    vi.mocked(queryNominatim).mockClear();
    vi.mocked(queryNominatim).mockResolvedValueOnce({ pois: [], addressDetails });
    vi.mocked(findNearestPOI).mockReturnValueOnce({
      id: 'poi-1',
      name: 'Skatespot Centro',
      type: 'skating_spot',
      coordinates: [9.2, 45.47],
      source: 'custom',
      distance: 3,
    } as any);

    render(<MockMapInput {...defaultProps} />);

    dragMarkerTo(9.19, 45.4642);

    await waitFor(() => expect(mockOnChange).toHaveBeenCalledTimes(1));

    const { properties } = JSON.parse(mockOnChange.mock.calls[0][0].target.value);
    expect(properties.addressDetails).toEqual(addressDetails);
    // One reverse lookup per gesture: the snap's own answer is reused
    expect(queryNominatim).toHaveBeenCalledTimes(1);
  });

  test('a late lookup for an earlier drop does not overwrite a later one', async () => {
    let answerFirst!: (value: { pois: [] }) => void;
    vi.mocked(queryNominatim)
      .mockReturnValueOnce(new Promise((resolve) => (answerFirst = resolve)) as any)
      .mockResolvedValueOnce({ pois: [] });

    render(<MockMapInput {...defaultProps} />);

    dragMarkerTo(9.19, 45.4642);
    dragMarkerTo(9.25, 45.5);
    await waitFor(() => expect(mockOnChange).toHaveBeenCalledTimes(1));

    await act(async () => answerFirst({ pois: [] }));

    expect(mockOnChange).toHaveBeenCalledTimes(1);
    const feature = JSON.parse(mockOnChange.mock.calls[0][0].target.value);
    expect(feature.geometry.coordinates).toEqual([9.25, 45.5]);
  });

  test('dragging the main marker snaps to a nearby POI', async () => {
    // A POI sits within the snap radius of the drop point
    vi.mocked(findNearestPOI).mockReturnValueOnce({
      id: 'poi-1',
      name: 'Skatespot Centro',
      type: 'skating_spot',
      coordinates: [9.2, 45.47],
      address: 'Via Roma 1, Milano',
      distance: 3,
    } as any);

    render(<MockMapInput {...defaultProps} />);

    dragMarkerTo(9.19, 45.4642);

    await waitFor(() => expect(mockOnChange).toHaveBeenCalledTimes(1));

    const feature = JSON.parse(mockOnChange.mock.calls[0][0].target.value);
    // Snapped to the POI's coordinates, not the raw drop point
    expect(feature.geometry.coordinates).toEqual([9.2, 45.47]);
    expect(feature.properties.name).toBe('Skatespot Centro');
    expect(feature.properties.inputMethod).toBe('poi_click');
  });

  test('a drag that snaps back onto the saved point puts the pin back on it', async () => {
    const value = JSON.stringify({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [9.2, 45.47] },
      properties: { name: 'Skatespot Centro' },
    });
    // The snap lands exactly where the field already is, so no coordinate changes
    vi.mocked(findNearestPOI).mockReturnValueOnce({
      id: 'poi-1',
      name: 'Skatespot Centro',
      type: 'skating_spot',
      coordinates: [9.2, 45.47],
      distance: 3,
    } as any);

    render(<ControlledMapInput {...defaultProps} value={value} />);
    const marker = mockMarkers[mockMarkers.length - 1];
    dragMarkerTo(9.20003, 45.47002);

    await waitFor(() => expect(mockOnChange).toHaveBeenCalledTimes(1));
    expect(marker.lngLat).toEqual({ lng: 9.2, lat: 45.47 });
  });

  test('a snapped POI raises one localized notification, not two', async () => {
    vi.mocked(findNearestPOI).mockReturnValueOnce({
      id: 'poi-1',
      name: 'Skatespot Centro',
      type: 'skating_spot',
      coordinates: [9.2, 45.47],
      mapName: 'Skatespots',
      distance: 3,
    } as any);

    render(<MockMapInput {...defaultProps} />);

    dragMarkerTo(9.19, 45.4642);

    await waitFor(() => expect(mockToggleNotification).toHaveBeenCalledTimes(1));
    expect(mockToggleNotification).toHaveBeenCalledWith({
      type: 'success',
      message: 'Selected Skatespot Centro from Skatespots (3m away)',
    });
  });

  test('loads the POIs for the opening view without waiting for a load event', async () => {
    const original = {
      poiDisplayEnabled: mockPluginConfig.poiDisplayEnabled,
      poiSources: mockPluginConfig.poiSources,
    };
    mockPluginConfig.poiDisplayEnabled = true;
    mockPluginConfig.poiSources = [
      { id: 'spots', name: 'Skatespots', apiUrl: 'https://poi.test/spots.geojson' },
    ];
    // 'load' may already be over by the time the field subscribes, and then never fires again.
    mockMapInstance.once.mockImplementation(() => {});
    mockMapInstance.getZoom.mockReturnValue(12);
    vi.mocked(queryPOIsForViewport).mockClear();

    try {
      render(<MockMapInput {...defaultProps} />);
      await waitFor(() => expect(queryPOIsForViewport).toHaveBeenCalled());
    } finally {
      Object.assign(mockPluginConfig, original);
      mockMapInstance.getZoom.mockReturnValue(5);
    }
  });

  test('a pan during a POI fetch loads the new view, and the stale answer is dropped', async () => {
    const original = {
      poiDisplayEnabled: mockPluginConfig.poiDisplayEnabled,
      poiSources: mockPluginConfig.poiSources,
    };
    mockPluginConfig.poiDisplayEnabled = true;
    mockPluginConfig.poiSources = [
      { id: 'spots', name: 'Skatespots', apiUrl: 'https://poi.test/spots.geojson' },
    ];
    mockMapInstance.getZoom.mockReturnValue(12);
    mockMapInstance.on.mockClear();
    mockMapInstance.addSource.mockClear();

    const poiNamed = (name: string) => ({
      id: name,
      name,
      type: 'poi',
      coordinates: [9, 45],
      address: '',
      source: 'custom',
      layerId: 'spots',
    });
    let answerFirst: (pois: unknown[]) => void = () => {};
    vi.mocked(queryPOIsForViewport)
      .mockClear()
      .mockImplementationOnce(() => new Promise((resolve) => (answerFirst = resolve as never)))
      .mockImplementationOnce(() => Promise.resolve([poiNamed('New view')] as never));

    const handler = (event: string) =>
      mockMapInstance.on.mock.calls.find(([name]) => name === event)![1] as () => void;
    const drawnNames = () =>
      mockMapInstance.addSource.mock.calls
        .filter(([id]) => id === 'poi-markers')
        .map(([, spec]) => (spec as any).data.features.map((f: any) => f.properties.name));

    try {
      render(<MockMapInput {...defaultProps} />);
      act(() => handler('style.load')());
      await waitFor(() => expect(queryPOIsForViewport).toHaveBeenCalledTimes(1));

      // The user pans while the first request is still out
      act(() => handler('moveend')());
      await waitFor(() => expect(queryPOIsForViewport).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(drawnNames().slice(-1)).toEqual([['New view']]));

      // The first request answers last, for a view the map has already left
      await act(async () => answerFirst([poiNamed('Old view')]));
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(drawnNames().flat()).not.toContain('Old view');
    } finally {
      Object.assign(mockPluginConfig, original);
      mockMapInstance.getZoom.mockReturnValue(5);
    }
  });

  test('clicking a PMTiles POI selects it', async () => {
    const original = {
      poiDisplayEnabled: mockPluginConfig.poiDisplayEnabled,
      poiSources: mockPluginConfig.poiSources,
    };
    mockPluginConfig.poiDisplayEnabled = true;
    mockPluginConfig.poiSources = [
      {
        id: 'parks',
        name: 'Parks',
        apiUrl: 'https://tiles.test/parks.pmtiles',
        type: 'pmtiles',
        sourceLayer: 'parks',
      } as any,
    ];
    mockMapInstance.getLayer.mockImplementation(((id: string) =>
      id === 'pmtiles-circle-parks' ? {} : null) as any);
    mockMapInstance.queryRenderedFeatures.mockReturnValueOnce([
      {
        id: 7,
        layer: { id: 'pmtiles-circle-parks' },
        geometry: { coordinates: [9.18, 45.47] },
        properties: { name: 'Parco Sempione', address: 'Milano' },
      },
    ] as any);
    mockMapInstance.on.mockClear();
    // A custom POI carries no administrative levels, so the click looks them up at its point
    const addressDetails = { city: 'Milano', country_code: 'it' };
    vi.mocked(queryNominatim).mockResolvedValueOnce({ pois: [], addressDetails });

    try {
      render(<MockMapInput {...defaultProps} />);
      const [, onClick] = mockMapInstance.on.mock.calls.find(([event]) => event === 'click')!;
      act(() => (onClick as (evt: unknown) => void)({ point: { x: 0, y: 0 } }));

      await waitFor(() => expect(mockOnChange).toHaveBeenCalledTimes(1));
      const feature = JSON.parse(mockOnChange.mock.calls[0][0].target.value);
      expect(feature.geometry.coordinates).toEqual([9.18, 45.47]);
      expect(feature.properties).toMatchObject({
        name: 'Parco Sempione',
        address: 'Milano',
        source: 'parks',
        addressDetails,
      });
      // Within the snap radius, Nominatim's place is the POI itself, and its postcode is the POI's
      const [lat, lng, radius] = vi.mocked(queryNominatim).mock.lastCall!;
      expect([lat, lng, radius]).toEqual([45.47, 9.18, 5]);
    } finally {
      Object.assign(mockPluginConfig, original);
      mockMapInstance.getLayer.mockImplementation(() => null);
    }
  });

  test('a late lookup for an earlier click does not overwrite a later one', async () => {
    const original = {
      poiDisplayEnabled: mockPluginConfig.poiDisplayEnabled,
      poiSources: mockPluginConfig.poiSources,
    };
    mockPluginConfig.poiDisplayEnabled = true;
    mockPluginConfig.poiSources = [
      {
        id: 'parks',
        name: 'Parks',
        apiUrl: 'https://tiles.test/parks.pmtiles',
        type: 'pmtiles',
        sourceLayer: 'parks',
      } as any,
    ];
    mockMapInstance.getLayer.mockImplementation(((id: string) =>
      id === 'pmtiles-circle-parks' ? {} : null) as any);
    const park = (id: number, name: string, coordinates: [number, number]) => [
      {
        id,
        layer: { id: 'pmtiles-circle-parks' },
        geometry: { coordinates },
        properties: { name },
      },
    ];
    mockMapInstance.queryRenderedFeatures
      .mockReturnValueOnce(park(1, 'Parco Sempione', [9.18, 45.47]) as any)
      .mockReturnValueOnce(park(2, 'Parco Lambro', [9.25, 45.5]) as any);
    mockMapInstance.on.mockClear();
    // The first click's lookup answers last
    let answerFirst!: (value: { pois: []; addressDetails: { city: string } }) => void;
    vi.mocked(queryNominatim)
      .mockReturnValueOnce(new Promise((resolve) => (answerFirst = resolve)) as any)
      .mockResolvedValueOnce({ pois: [], addressDetails: { city: 'Milano' } });

    try {
      render(<MockMapInput {...defaultProps} />);
      const [, onClick] = mockMapInstance.on.mock.calls.find(([event]) => event === 'click')!;
      act(() => (onClick as (evt: unknown) => void)({ point: { x: 0, y: 0 } }));
      act(() => (onClick as (evt: unknown) => void)({ point: { x: 1, y: 1 } }));
      await waitFor(() => expect(mockOnChange).toHaveBeenCalledTimes(1));

      await act(async () => answerFirst({ pois: [], addressDetails: { city: 'Milano' } }));

      const last = mockOnChange.mock.calls[mockOnChange.mock.calls.length - 1][0].target.value;
      expect(JSON.parse(last).properties.name).toBe('Parco Lambro');
    } finally {
      Object.assign(mockPluginConfig, original);
      mockMapInstance.getLayer.mockImplementation(() => null);
    }
  });

  describe('disabled: no update permission, Published tab, or a field shared between locales', () => {
    const original = {
      poiDisplayEnabled: mockPluginConfig.poiDisplayEnabled,
      poiSources: mockPluginConfig.poiSources,
    };
    const saved = JSON.stringify({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [9.195, 45.464] },
      properties: { name: 'Duomo' },
    });
    const searchResult = {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [9.25, 45.5] },
      properties: { name: 'Parco Lambro', source: 'parks' },
    };
    const mapHandler = (event: string) =>
      mockMapInstance.on.mock.calls.find(([name]) => name === event)![1] as (evt: unknown) => void;
    const searchBoxProps = () => mockSearchBoxProps.mock.lastCall![0];
    const lastMarker = () => mockMarkers[mockMarkers.length - 1];
    /** Lets every already resolved promise run its continuations. */
    const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 0))));

    beforeEach(() => {
      mockMapInstance.on.mockClear();
      mockMapInstance.flyTo.mockClear();
      mockSearchBoxProps.mockClear();
      vi.mocked(queryNominatim).mockClear();
    });

    afterEach(() => {
      Object.assign(mockPluginConfig, original);
      mockMapInstance.getLayer.mockImplementation(() => null);
      mockMapInstance.queryRenderedFeatures.mockImplementation(() => []);
      mockMapInstance.getZoom.mockReturnValue(5);
    });

    const expectNothingPicked = async () => {
      await settle();
      expect(queryNominatim).not.toHaveBeenCalled();
      expect(mockOnChange).not.toHaveBeenCalled();
      expect(mockToggleNotification).not.toHaveBeenCalled();
      expect(mockMapInstance.flyTo).not.toHaveBeenCalled();
    };

    test('the pin cannot be dragged, and follows the prop without being recreated', () => {
      const { rerender } = render(<MockMapInput {...defaultProps} value={saved} disabled />);
      const created = mockMarkers.length;
      expect(lastMarker().options.draggable).toBe(false);

      rerender(<MockMapInput {...defaultProps} value={saved} disabled={false} />);
      expect(lastMarker().options.draggable).toBe(true);

      rerender(<MockMapInput {...defaultProps} value={saved} disabled />);
      expect(lastMarker().options.draggable).toBe(false);
      expect(mockMarkers).toHaveLength(created);
    });

    test('a drop that still arrives is ignored, and the pin goes back', async () => {
      render(<MockMapInput {...defaultProps} value={saved} disabled />);
      dragMarkerTo(9.3, 45.6);
      await expectNothingPicked();
      expect(lastMarker().lngLat).toEqual({ lng: 9.195, lat: 45.464 });
    });

    test('a double-click places nothing', async () => {
      render(<MockMapInput {...defaultProps} value={saved} disabled />);
      const preventDefault = vi.fn();
      act(() => void mapHandler('dblclick')({ lngLat: { lng: 9.3, lat: 45.6 }, preventDefault }));
      await expectNothingPicked();
      expect(preventDefault).not.toHaveBeenCalled();
    });

    test('clicking a PMTiles POI selects nothing', async () => {
      mockPluginConfig.poiDisplayEnabled = true;
      mockPluginConfig.poiSources = [
        {
          id: 'parks',
          name: 'Parks',
          apiUrl: 'https://tiles.test/parks.pmtiles',
          type: 'pmtiles',
          sourceLayer: 'parks',
        } as any,
      ];
      mockMapInstance.getLayer.mockImplementation(((id: string) =>
        id === 'pmtiles-circle-parks' ? {} : null) as any);
      mockMapInstance.queryRenderedFeatures.mockReturnValue([
        {
          id: 7,
          layer: { id: 'pmtiles-circle-parks' },
          geometry: { coordinates: [9.18, 45.47] },
          properties: { name: 'Parco Sempione' },
        },
      ] as any);

      render(<MockMapInput {...defaultProps} value={saved} disabled />);
      act(() => void mapHandler('click')({ point: { x: 0, y: 0 } }));
      await expectNothingPicked();
    });

    test('the map does not move: gestures, keyboard focus and controls are all off', () => {
      mockMapInstance.addControl.mockClear();
      Object.values(mockGestures).forEach((gesture) => gesture.disable.mockClear());
      const { container } = render(<MockMapInput {...defaultProps} value={saved} disabled />);
      for (const [name, gesture] of Object.entries(mockGestures)) {
        expect(gesture.disable, name).toHaveBeenCalled();
      }
      expect(mockCanvas.tabIndex).toBe(-1);
      expect(mockMapInstance.addControl).not.toHaveBeenCalled();
      expect(container.querySelector('[data-maplibre-field-read-only]')).toBeInTheDocument();
    });

    test('everything comes back when the field can be edited again', () => {
      const { container, rerender } = render(
        <MockMapInput {...defaultProps} value={saved} disabled />
      );
      mockMapInstance.addControl.mockClear();
      Object.values(mockGestures).forEach((gesture) => gesture.enable.mockClear());

      rerender(<MockMapInput {...defaultProps} value={saved} />);
      for (const [name, gesture] of Object.entries(mockGestures)) {
        expect(gesture.enable, name).toHaveBeenCalled();
      }
      expect(mockCanvas.tabIndex).toBe(0);
      expect(mockMapInstance.addControl).toHaveBeenCalledTimes(3);
      expect(screen.getByText('SearchBox')).toBeInTheDocument();
      expect(container.querySelector('[data-maplibre-field-read-only]')).not.toBeInTheDocument();
    });

    test('goes back to the pin when it freezes, as nobody can pan there any more', () => {
      const { rerender } = render(<MockMapInput {...defaultProps} value={saved} />);
      mockMapInstance.jumpTo.mockClear();
      rerender(<MockMapInput {...defaultProps} value={saved} disabled />);
      expect(mockMapInstance.jumpTo).toHaveBeenCalledWith({ center: [9.195, 45.464], zoom: 15 });
    });

    test('there is no search box, basemap switch or layer panel', () => {
      const { mapStyles } = mockPluginConfig;
      try {
        mockPluginConfig.mapStyles = [...mapStyles, { ...mapStyles[0], id: 'b', isDefault: false }];
        mockPluginConfig.poiDisplayEnabled = true;
        mockPluginConfig.poiSources = [
          { id: 'spots', name: 'Skatespots', apiUrl: 'https://poi.test/spots.geojson' },
        ];
        const { rerender } = render(<MockMapInput {...defaultProps} value={saved} />);
        for (const text of ['SearchBox', 'BasemapControl', 'LayerControl']) {
          expect(screen.getByText(text)).toBeInTheDocument();
        }
        rerender(<MockMapInput {...defaultProps} value={saved} disabled />);
        for (const text of ['SearchBox', 'BasemapControl', 'LayerControl']) {
          expect(screen.queryByText(text)).not.toBeInTheDocument();
        }
      } finally {
        mockPluginConfig.mapStyles = mapStyles;
      }
    });

    test('POIs are neither loaded nor drawn: there is nothing to pick', async () => {
      mockPluginConfig.poiDisplayEnabled = true;
      mockPluginConfig.poiSources = [
        { id: 'spots', name: 'Skatespots', apiUrl: 'https://poi.test/spots.geojson' },
      ];
      mockMapInstance.getZoom.mockReturnValue(12);
      mockMapInstance.addSource.mockClear();
      vi.mocked(queryPOIsForViewport).mockClear();

      render(<MockMapInput {...defaultProps} value={saved} disabled />);
      act(() => void mapHandler('style.load')(undefined));
      // Longer than the 300ms the viewport update is debounced by
      await act(async () => void (await new Promise((done) => setTimeout(done, 400))));
      expect(queryPOIsForViewport).not.toHaveBeenCalled();
      expect(mockMapInstance.addSource).not.toHaveBeenCalled();
    });

    test('without a location it says so, instead of showing a pin nobody placed', () => {
      vi.mocked(maplibregl.Map).mockClear();
      const { rerender } = render(<MockMapInput {...defaultProps} value={null} disabled />);
      expect(screen.getByText('No location')).toBeInTheDocument();
      expect(maplibregl.Map).not.toHaveBeenCalled();

      // The form can still bring one in, for example by switching locale
      rerender(<MockMapInput {...defaultProps} value={saved} disabled />);
      expect(screen.queryByText('No location')).not.toBeInTheDocument();
      expect(maplibregl.Map).toHaveBeenCalledTimes(1);
      expect(vi.mocked(maplibregl.Map).mock.lastCall![0]).toMatchObject({
        center: [9.195, 45.464],
        zoom: 15,
      });
    });

    test('the coordinates can still be copied', () => {
      render(<MockMapInput {...defaultProps} value={saved} disabled />);
      expect(screen.getByRole('button', { name: 'Copy coordinates' })).toBeEnabled();
    });

    test.each([
      ['a drop', () => dragMarkerTo(9.3, 45.6)],
      ['a search result', () => act(() => void searchBoxProps().onSelectResult(searchResult))],
      [
        'pasted coordinates',
        () => act(() => void searchBoxProps().onSelectCoordinates([9.3, 45.6])),
      ],
    ])('%s still being looked up when the field is disabled is dropped', async (_, pick) => {
      let answer!: (value: { pois: [] }) => void;
      vi.mocked(queryNominatim).mockReturnValueOnce(
        new Promise((resolve) => (answer = resolve)) as any
      );
      const { rerender } = render(<MockMapInput {...defaultProps} value={saved} />);
      pick();
      expect(queryNominatim).toHaveBeenCalledTimes(1);

      rerender(<MockMapInput {...defaultProps} value={saved} disabled />);
      // Editable again before the answer: the pick stays dropped
      rerender(<MockMapInput {...defaultProps} value={saved} />);
      await act(async () => answer({ pois: [] }));
      await settle();

      expect(mockOnChange).not.toHaveBeenCalled();
      expect(mockToggleNotification).not.toHaveBeenCalled();
      expect(lastMarker().lngLat).toEqual({ lng: 9.195, lat: 45.464 });
    });
  });

  describe('follows the form value', () => {
    const feature = (coordinates: [number, number], properties: Record<string, unknown> = {}) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates },
      properties,
    });
    const duomo = JSON.stringify(
      feature([9.1919, 45.4641], { name: 'Duomo', address: 'Piazza del Duomo, Milano' })
    );
    const lambro = JSON.stringify(
      feature([9.25, 45.5], { name: 'Parco Lambro', address: 'Via Feltre, Milano' })
    );
    const lastMarker = () => mockMarkers[mockMarkers.length - 1];
    const searchBoxProps = () => mockSearchBoxProps.mock.lastCall![0];
    const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 0))));
    /** Holds back the next reverse lookup until it is told to answer. */
    const holdLookup = () => {
      let answer!: (value: { pois: [] }) => void;
      vi.mocked(queryNominatim).mockReturnValueOnce(
        new Promise((resolve) => (answer = resolve)) as any
      );
      return async () => {
        await act(async () => answer({ pois: [] }));
        await settle();
      };
    };

    beforeEach(() => {
      mockMapInstance.easeTo.mockClear();
      vi.mocked(queryNominatim).mockClear();
    });

    // Moving to Strapi's Published tab unmounts the field while the lookup is still running
    test.each([
      ['a drop', () => dragMarkerTo(9.3, 45.6)],
      [
        'a search result',
        () =>
          act(
            () =>
              void searchBoxProps().onSelectResult(
                feature([9.3, 45.6], { name: 'Bar', source: 'custom' })
              )
          ),
      ],
    ])('%s still being looked up when the field goes away is dropped', async (_, pick) => {
      const answer = holdLookup();
      const { unmount } = render(<MockMapInput {...defaultProps} value={duomo} />);
      pick();
      expect(queryNominatim).toHaveBeenCalledTimes(1);
      unmount();
      await answer();

      expect(mockOnChange).not.toHaveBeenCalled();
      expect(mockToggleNotification).not.toHaveBeenCalled();
    });

    test('shows a value changed from outside, as "discard changes" does', () => {
      const { rerender } = render(<MockMapInput {...defaultProps} value={duomo} />);
      rerender(<MockMapInput {...defaultProps} value={lambro} />);

      expect(screen.getByLabelText('Latitude, longitude')).toHaveValue('45.5, 9.25');
      expect(screen.getByLabelText('Name')).toHaveValue('Parco Lambro');
      expect(screen.getByLabelText('Address')).toHaveValue('Via Feltre, Milano');
      expect(lastMarker().lngLat).toEqual({ lng: 9.25, lat: 45.5 });
      expect(mockMapInstance.easeTo).toHaveBeenLastCalledWith({ center: [9.25, 45.5] });
    });

    test('goes back to the configured view when the value is emptied', () => {
      const { rerender } = render(<MockMapInput {...defaultProps} value={duomo} />);
      mockMapInstance.jumpTo.mockClear();
      rerender(<MockMapInput {...defaultProps} value={null} />);

      expect(screen.getByLabelText('Latitude, longitude')).toHaveValue('');
      expect(screen.getByLabelText('Name')).toHaveValue('');
      expect(screen.getByLabelText('Address')).toHaveValue('');
      expect(lastMarker().lngLat).toEqual({ lng: 10, lat: 45 });
      expect(mockMapInstance.jumpTo).toHaveBeenLastCalledWith({ center: [10, 45], zoom: 5 });
    });

    test('shows only what the form holds, not a pick the form did not take', async () => {
      render(<MockMapInput {...defaultProps} value={duomo} />);
      dragMarkerTo(9.3, 45.6);
      await waitFor(() => expect(mockOnChange).toHaveBeenCalledTimes(1));
      expect(screen.getByLabelText('Latitude, longitude')).toHaveValue('45.4641, 9.1919');
    });

    test('renders a value written through the API without properties', () => {
      const value = { type: 'Feature', geometry: { type: 'Point', coordinates: [9.25, 45.5] } };
      render(<MockMapInput {...defaultProps} value={value} />);
      expect(screen.getByLabelText('Latitude, longitude')).toHaveValue('45.5, 9.25');
      expect(screen.getByLabelText('Name')).toHaveValue('');
    });

    test('a lookup still running when the value changes does not overwrite it', async () => {
      const answer = holdLookup();
      const { rerender } = render(<MockMapInput {...defaultProps} value={duomo} />);
      dragMarkerTo(9.3, 45.6);
      rerender(<MockMapInput {...defaultProps} value={lambro} />);
      await answer();

      expect(mockOnChange).not.toHaveBeenCalled();
      expect(mockToggleNotification).not.toHaveBeenCalled();
      expect(lastMarker().lngLat).toEqual({ lng: 9.25, lat: 45.5 });
    });

    test('a save returning the same value as an object does not drop a running lookup', async () => {
      const answer = holdLookup();
      const { rerender } = render(<MockMapInput {...defaultProps} value={duomo} />);
      dragMarkerTo(9.3, 45.6);
      // Postgres stores jsonb, which does not keep the order of the keys
      const { type, geometry, properties } = JSON.parse(duomo);
      const reordered = {
        properties: { address: properties.address, name: properties.name },
        geometry: { coordinates: geometry.coordinates, type: geometry.type },
        type,
      };
      rerender(<MockMapInput {...defaultProps} value={reordered} />);
      await answer();

      expect(mockOnChange).toHaveBeenCalledTimes(1);
    });

    test('a search dropped by a change from outside does not stop the map recentring', async () => {
      const answer = holdLookup();
      const { rerender } = render(<MockMapInput {...defaultProps} value={duomo} />);
      // Not from Nominatim, so its administrative levels are looked up
      act(() => void searchBoxProps().onSelectResult(feature([9.3, 45.6], { source: 'parks' })));
      mockMapInstance.easeTo.mockClear();
      rerender(<MockMapInput {...defaultProps} value={lambro} />);
      expect(mockMapInstance.easeTo).toHaveBeenCalledWith({ center: [9.25, 45.5] });
      await answer();
      expect(mockOnChange).not.toHaveBeenCalled();
    });

    test('searching the place already saved does not stop the next drop recentring', async () => {
      render(<ControlledMapInput {...defaultProps} value={duomo} />);
      await act(async () =>
        searchBoxProps().onSelectResult(
          feature([9.1919, 45.4641], { name: 'Duomo', source: 'nominatim' })
        )
      );
      mockMapInstance.easeTo.mockClear();
      dragMarkerTo(9.3, 45.6);
      await waitFor(() =>
        expect(mockMapInstance.easeTo).toHaveBeenCalledWith({ center: [9.3, 45.6] })
      );
    });

    describe('the highlighted POI', () => {
      const original = {
        poiDisplayEnabled: mockPluginConfig.poiDisplayEnabled,
        poiSources: mockPluginConfig.poiSources,
      };
      const setData = vi.fn();

      afterEach(() => {
        Object.assign(mockPluginConfig, original);
        mockMapInstance.getZoom.mockReturnValue(5);
        mockMapInstance.getSource.mockImplementation(() => undefined);
        mockMapInstance.getLayer.mockImplementation(() => null);
        mockMapInstance.queryRenderedFeatures.mockImplementation(() => []);
      });

      const highlighted = () =>
        setData.mock.lastCall![0].features.some((f: any) => f.properties.isSelected);

      test.each([
        ['the field is disabled', { value: duomo, disabled: true }],
        ['the value changes from outside', { value: lambro }],
      ])('is dropped with its pick when %s', async (_, change) => {
        mockPluginConfig.poiDisplayEnabled = true;
        mockPluginConfig.poiSources = [
          { id: 'spots', name: 'Skatespots', apiUrl: 'https://poi.test/spots.geojson' },
        ];
        mockMapInstance.getZoom.mockReturnValue(12);
        mockMapInstance.on.mockClear();
        const spot = { id: 'spot', name: 'Spot', type: 'poi', coordinates: [9, 45] };
        vi.mocked(queryPOIsForViewport).mockResolvedValue([
          { ...spot, source: 'custom', layerId: 'spots' },
        ] as any);
        mockMapInstance.getSource.mockImplementation((() => ({ setData })) as any);
        mockMapInstance.getLayer.mockImplementation((() => ({})) as any);
        mockMapInstance.queryRenderedFeatures.mockReturnValue([
          { id: 'spot', layer: { id: POI_CIRCLE_LAYER_ID }, properties: { name: 'Spot' } },
        ] as any);
        const handler = (event: string) =>
          mockMapInstance.on.mock.calls.find(([name]) => name === event)![1] as (e: any) => void;
        setData.mockClear();

        const { rerender } = render(<MockMapInput {...defaultProps} value={duomo} />);
        act(() => void handler('style.load')(undefined));
        await waitFor(() => expect(setData).toHaveBeenCalled());
        const answer = holdLookup();
        act(() => void handler('click')({ point: { x: 0, y: 0 } }));
        expect(highlighted()).toBe(true);

        rerender(<MockMapInput {...defaultProps} {...change} />);
        await answer();
        expect(mockOnChange).not.toHaveBeenCalled();
        // A read-only map draws no POIs: the highlight must not be there when they come back
        rerender(<MockMapInput {...defaultProps} {...change} disabled={false} />);
        expect(highlighted()).toBe(false);
        vi.mocked(queryPOIsForViewport).mockResolvedValue([]);
      });
    });
  });

  describe('clearing the location', () => {
    const duomo = JSON.stringify({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [9.1919, 45.4641] },
      properties: { name: 'Duomo', address: 'Piazza del Duomo, Milano' },
    });
    const clearButton = () => screen.queryByRole('button', { name: 'Clear location' });

    test('empties the field and goes back to the configured view', () => {
      render(<ControlledMapInput {...defaultProps} value={duomo} />);
      mockMapInstance.jumpTo.mockClear();
      fireEvent.click(clearButton()!);

      expect(mockOnChange).toHaveBeenCalledTimes(1);
      expect(mockOnChange).toHaveBeenCalledWith({
        target: { name: 'testMap', value: null, type: 'json' },
      });
      for (const field of ['Name', 'Latitude, longitude', 'Address']) {
        expect(screen.getByLabelText(field)).toHaveValue('');
      }
      expect(mockMarkers[mockMarkers.length - 1].lngLat).toEqual({ lng: 10, lat: 45 });
      expect(mockMapInstance.jumpTo).toHaveBeenLastCalledWith({ center: [10, 45], zoom: 5 });
    });

    test('moves the focus to the search box, as the button is gone', () => {
      render(<ControlledMapInput {...defaultProps} value={duomo} />);
      fireEvent.click(clearButton()!);
      expect(clearButton()).not.toBeInTheDocument();
      expect(screen.getByText('SearchBox')).toHaveFocus();
    });

    test('is not offered without a location, or when the field is disabled', () => {
      const { rerender } = render(<MockMapInput {...defaultProps} value={null} />);
      expect(clearButton()).not.toBeInTheDocument();
      rerender(<MockMapInput {...defaultProps} value={duomo} disabled />);
      expect(clearButton()).not.toBeInTheDocument();
      rerender(<MockMapInput {...defaultProps} value={duomo} />);
      expect(clearButton()).toBeInTheDocument();
    });

    test('is offered for a stored value that cannot be read, so it can be removed', () => {
      const swapped = { type: 'Feature', geometry: { type: 'Point', coordinates: [45.4, -120] } };
      render(<ControlledMapInput {...defaultProps} value={swapped} />);
      expect(screen.queryByRole('button', { name: 'Copy coordinates' })).not.toBeInTheDocument();
      fireEvent.click(clearButton()!);
      expect(mockOnChange).toHaveBeenCalledWith({
        target: { name: 'testMap', value: null, type: 'json' },
      });
      expect(clearButton()).not.toBeInTheDocument();
    });

    test('stays empty when a lookup started before it answers', async () => {
      let answer!: (value: { pois: [] }) => void;
      vi.mocked(queryNominatim).mockReturnValueOnce(
        new Promise((resolve) => (answer = resolve)) as any
      );
      render(<ControlledMapInput {...defaultProps} value={duomo} />);
      dragMarkerTo(9.3, 45.6);
      fireEvent.click(clearButton()!);
      await act(async () => answer({ pois: [] }));

      expect(mockOnChange).toHaveBeenCalledTimes(1);
      expect(screen.getByLabelText('Latitude, longitude')).toHaveValue('');
    });

    test('a point can be picked again afterwards', async () => {
      render(<ControlledMapInput {...defaultProps} value={duomo} />);
      fireEvent.click(clearButton()!);
      dragMarkerTo(9.3, 45.6);
      await waitFor(() =>
        expect(screen.getByLabelText('Latitude, longitude')).toHaveValue('45.6, 9.3')
      );
    });
  });

  describe('search sees the live layer-control toggle, not just the config default', () => {
    const originalPoiSources = mockPluginConfig.poiSources;
    const originalPoiDisplayEnabled = mockPluginConfig.poiDisplayEnabled;
    const originalPoiSearchEnabled = mockPluginConfig.poiSearchEnabled;

    beforeEach(() => {
      mockSearchBoxProps.mockClear();
      mockPluginConfig.poiDisplayEnabled = true;
      mockPluginConfig.poiSearchEnabled = true;
      // Disabled by default in config...
      mockPluginConfig.poiSources = [
        {
          id: 'skatespots',
          name: 'Skatespots',
          apiUrl: 'https://poi.test/skatespots.geojson',
          enabled: false,
        },
      ];
    });

    afterEach(() => {
      mockPluginConfig.poiSources = originalPoiSources;
      mockPluginConfig.poiDisplayEnabled = originalPoiDisplayEnabled;
      mockPluginConfig.poiSearchEnabled = originalPoiSearchEnabled;
    });

    test('a source turned on in the layer panel becomes searchable, even if disabled by default', () => {
      render(<MockMapInput {...defaultProps} />);

      const lastSearchBoxCall = () =>
        mockSearchBoxProps.mock.calls[mockSearchBoxProps.mock.calls.length - 1][0];

      // Config default: SearchBox should not see it as enabled yet
      const initialSources = lastSearchBoxCall().poiSources;
      expect(initialSources.find((s: any) => s.id === 'skatespots').enabled).toBe(false);

      // User turns the layer on via the on-map layer-control panel
      fireEvent.click(screen.getByText('toggle-skatespots'));

      const updatedSources = lastSearchBoxCall().poiSources;
      expect(updatedSources.find((s: any) => s.id === 'skatespots').enabled).toBe(true);
    });
  });
});
