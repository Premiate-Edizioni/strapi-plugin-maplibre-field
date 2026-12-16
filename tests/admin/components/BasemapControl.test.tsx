import React from 'react';
import { render } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import BasemapControl from '../../../admin/src/components/MapInput/basemap-control';

const styles = [
  { id: 'streets', name: 'Streets v4', url: 'https://example.com/streets.json' },
  { id: 'satellite', name: 'Satellite', url: 'https://example.com/satellite.json' },
];

const renderControl = () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const map = {
    addControl: vi.fn((control: { onAdd: (m: unknown) => HTMLElement }) => {
      host.appendChild(control.onAdd(map));
    }),
    removeControl: vi.fn(),
    hasControl: vi.fn(() => true),
  };

  render(
    <BasemapControl
      map={map as never}
      mapStyles={styles}
      currentStyleUrl={styles[0].url}
      onStyleChange={vi.fn()}
    />
  );

  return host;
};

describe('BasemapControl', () => {
  test('sets its own text colour, so a dark admin theme does not turn the labels white', () => {
    const host = renderControl();
    const buttons = host.querySelectorAll('button');

    expect(buttons).toHaveLength(2);
    buttons.forEach((button) => expect(button.style.color).toBe('rgb(51, 51, 51)'));
  });
});
