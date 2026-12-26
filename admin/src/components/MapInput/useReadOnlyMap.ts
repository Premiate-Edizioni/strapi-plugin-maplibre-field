import { useEffect } from 'react';
import type { Map as MapLibreMap } from 'maplibre-gl';

/** Every way MapLibre lets the user move the camera without a control. */
const GESTURES = [
  'scrollZoom',
  'boxZoom',
  'dragRotate',
  'dragPan',
  'keyboard',
  'doubleClickZoom',
  'touchZoomRotate',
  'touchPitch',
] as const;

/**
 * Freezes the map while `readOnly`, and frees it again after. Switched on the live map rather than
 * with the `interactive` option, which MapLibre only reads when the map is created.
 *
 * With the gestures off MapLibre lets the wheel and the touches through, so the page scrolls.
 */
export const useReadOnlyMap = (map: MapLibreMap | null, readOnly: boolean): void => {
  useEffect(() => {
    if (!map) return;
    for (const gesture of GESTURES) {
      if (readOnly) map[gesture].disable();
      else map[gesture].enable();
    }
    // The canvas takes the keyboard focus only to move the map
    map.getCanvas().tabIndex = readOnly ? -1 : 0;
  }, [map, readOnly]);
};
