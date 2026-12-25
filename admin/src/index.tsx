import type { ComponentType } from 'react';
import type { StrapiApp } from '@strapi/strapi/admin';
import pluginPkg from '../../package.json';
import pluginId from './utils/pluginId';
import getTrad from './utils/getTrad';
import Initializer from './components/Initializer';
import PluginIcon from './components/PluginIcon';
import { prefixPluginTranslations } from './utils/prefixPluginTranslations';

const name = pluginPkg.strapi.name;

export default {
  register(app: StrapiApp) {
    // Configuration is fetched dynamically in usePluginConfig hook via API
    app.customFields.register({
      name: 'map',
      pluginId: pluginId,
      type: 'json',
      intlLabel: {
        id: getTrad('label'),
        defaultMessage: 'Map',
      },
      intlDescription: {
        id: getTrad('description'),
        defaultMessage: 'Geographical point on an interactive MapLibre map',
      },
      icon: PluginIcon,
      components: {
        // Strapi types the component as taking no props, though it passes it the field's
        Input: () =>
          import('./components/MapInput') as unknown as Promise<{ default: ComponentType }>,
      },
    });

    app.registerPlugin({
      id: pluginId,
      initializer: Initializer,
      isReady: false,
      name,
    });
  },

  async registerTrads({ locales }: { locales: string[] }) {
    const importedTrads = await Promise.all(
      locales.map((locale) => {
        return import(`./translations/${locale}.json`)
          .then(({ default: data }) => {
            return {
              data: prefixPluginTranslations(data, pluginId),
              locale,
            };
          })
          .catch(() => {
            return {
              data: {},
              locale,
            };
          });
      })
    );

    return Promise.resolve(importedTrads);
  },
};
