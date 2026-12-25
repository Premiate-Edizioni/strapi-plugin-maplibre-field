import type { LocationFeature } from '../../services/poi-service';

/**
 * Reads the form value: the JSON string the field writes, or the object the server returns.
 *
 * Anything without a usable point counts as no location. The column is plain JSON and the content
 * API writes it unchecked, so neither the coordinates nor `properties` can be taken for granted.
 */
export const parseLocationValue = (value: unknown): LocationFeature | null => {
  let parsed = value;
  if (typeof value === 'string' && value) {
    try {
      parsed = JSON.parse(value);
    } catch (error) {
      console.error('MapField: Invalid JSON value', error);
      return null;
    }
  }

  const feature = parsed as Partial<LocationFeature> | null | undefined;
  const coordinates: unknown = feature?.geometry?.coordinates;
  if (!Array.isArray(coordinates)) return null;
  if (!Number.isFinite(coordinates[0]) || !Number.isFinite(coordinates[1])) return null;
  // MapLibre throws on a latitude beyond the poles; swapped coordinates are the usual cause
  if (Math.abs(coordinates[1]) > 90) return null;

  return { ...feature, properties: feature?.properties ?? {} } as LocationFeature;
};
