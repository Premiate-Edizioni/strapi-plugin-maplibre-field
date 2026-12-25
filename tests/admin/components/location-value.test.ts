import { describe, expect, test, vi } from 'vitest';
import { parseLocationValue } from '../../../admin/src/components/MapInput/location-value';

const duomo = {
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [9.1919, 45.4641] },
  properties: { name: 'Duomo' },
};

describe('parseLocationValue', () => {
  test('reads the JSON string the field writes', () => {
    expect(parseLocationValue(JSON.stringify(duomo))).toEqual(duomo);
  });

  test('reads the object the server returns', () => {
    expect(parseLocationValue(duomo)).toEqual(duomo);
  });

  test.each([null, undefined, '', 'null', '[]', 42, {}, { geometry: null }])(
    'takes %j as no location',
    (value) => {
      expect(parseLocationValue(value)).toBeNull();
    }
  );

  test('takes text that is not JSON as no location, and logs it', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(parseLocationValue('{"type":')).toBeNull();
    expect(consoleError).toHaveBeenCalledTimes(1);
    consoleError.mockRestore();
  });

  test.each([
    [[]],
    [[9.19]],
    [['9.19', '45.46']],
    [[null, 45.46]],
    [[9.19, 90.5]],
    [[45.46, -120]],
    ['9.19,45.46'],
  ])('takes the coordinates %j as no location', (coordinates) => {
    expect(parseLocationValue({ ...duomo, geometry: { type: 'Point', coordinates } })).toBeNull();
  });

  test.each([undefined, null])('gives an empty properties object when it is %j', (properties) => {
    expect(parseLocationValue({ ...duomo, properties })).toEqual({ ...duomo, properties: {} });
  });
});
