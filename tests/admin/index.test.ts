import { describe, expect, test, vi } from 'vitest';
import plugin from '../../admin/src';

const register = () => {
  const app = {
    customFields: { register: vi.fn() },
    registerPlugin: vi.fn(),
  };
  plugin.register(app as any);
  return app;
};

describe('admin entry point', () => {
  test('registers the map custom field, stored as JSON', () => {
    const { customFields } = register();
    expect(customFields.register).toHaveBeenCalledTimes(1);
    expect(customFields.register).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'map', pluginId: 'maplibre-field', type: 'json' })
    );
  });

  // Strapi's i18n plugin adds a working "Enable localization" to every json field of a localized
  // content type. One of ours would be saved under `options`, where nothing reads it.
  test('adds no localization option of its own', () => {
    const { customFields } = register();
    expect(customFields.register.mock.calls[0][0]).not.toHaveProperty('options');
  });

  // Strapi calls `bootstrap` only when there is one. The field needs no edit-view hook: json fields
  // already take the full width.
  test('hooks into nothing after registration', () => {
    expect(plugin).not.toHaveProperty('bootstrap');
  });
});
