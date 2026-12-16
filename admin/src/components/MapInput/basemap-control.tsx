import { useEffect } from 'react';
import * as maplibregl from 'maplibre-gl';
import type { MapStyle } from '../../../../server/src/types/config';
import { useMapControl } from './useMapControl';

interface BasemapControlProps {
  map: maplibregl.Map | null;
  mapStyles: MapStyle[];
  currentStyleUrl: string;
  onStyleChange: (styleUrl: string) => void;
}

class BasemapControl implements maplibregl.IControl {
  constructor(
    private _styles: MapStyle[],
    private _currentStyleUrl: string,
    private _onStyleChange: (styleUrl: string) => void,
    private _map?: maplibregl.Map,
    private _container?: HTMLDivElement
  ) {}

  onAdd(map: maplibregl.Map): HTMLElement {
    this._map = map;
    this._container = document.createElement('div');
    this._container.className = 'maplibregl-ctrl maplibregl-ctrl-group';

    // Style container for horizontal layout
    this._container.style.display = 'flex';
    this._container.style.flexDirection = 'row';

    // Create button for each style
    this._styles.forEach((style, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.title = style.name;
      button.setAttribute('aria-label', style.name);

      // Create span for text content
      const span = document.createElement('span');
      span.textContent = style.name;
      span.style.padding = '0 8px';
      button.appendChild(span);

      // Use MapLibre's native button styling
      button.className = 'maplibregl-ctrl-icon';
      button.style.width = 'auto';
      button.style.height = '29px';
      button.style.display = 'flex';
      button.style.alignItems = 'center';
      button.style.justifyContent = 'center';
      // Otherwise the label inherits the admin's text colour, white in the dark theme.
      button.style.color = '#333';

      // These buttons carry MapLibre's own `maplibregl-ctrl-icon` styling, so the active tint and
      // the separator are expressed as translucent black over it rather than as Strapi colours:
      // they have to sit on MapLibre's white, which does not change with the admin theme. Same
      // decision as the layer panel — see the comment there for why the map chrome stays light.
      if (style.url === this._currentStyleUrl) {
        button.style.backgroundColor = 'rgba(0, 0, 0, 0.05)';
        button.style.fontWeight = 'bold';
      }

      // Add border between buttons (except last one)
      if (index < this._styles.length - 1) {
        button.style.borderRight = '1px solid rgba(0, 0, 0, 0.1)';
      }

      button.onclick = () => {
        // Update visual state of all buttons
        const buttons = this._container?.querySelectorAll('button');
        buttons?.forEach((btn, btnIndex) => {
          if (btnIndex === index) {
            btn.style.backgroundColor = 'rgba(0, 0, 0, 0.05)';
            btn.style.fontWeight = 'bold';
          } else {
            btn.style.backgroundColor = '';
            btn.style.fontWeight = '';
          }
        });

        // Trigger style change
        this._onStyleChange(style.url);
      };

      this._container!.appendChild(button);
    });

    return this._container;
  }

  onRemove(): void {
    this._container?.parentNode?.removeChild(this._container);
    this._map = undefined;
  }

  updateCurrentStyle(styleUrl: string): void {
    this._currentStyleUrl = styleUrl;
    // Update active state on buttons
    const buttons = this._container?.querySelectorAll('button');
    buttons?.forEach((button, index) => {
      const btn = button as HTMLElement;
      if (this._styles[index].url === styleUrl) {
        btn.style.backgroundColor = 'rgba(0, 0, 0, 0.05)';
        btn.style.fontWeight = 'bold';
      } else {
        btn.style.backgroundColor = '';
        btn.style.fontWeight = '';
      }
    });
  }
}

export default function BasemapControlComponent({
  map,
  mapStyles,
  currentStyleUrl,
  onStyleChange,
}: BasemapControlProps) {
  const controlRef = useMapControl(
    map,
    () => new BasemapControl(mapStyles, currentStyleUrl, onStyleChange),
    'bottom-left',
    [mapStyles]
  );

  // Update active button when currentStyleUrl changes externally
  useEffect(() => {
    controlRef.current?.updateCurrentStyle(currentStyleUrl);
  }, [currentStyleUrl, controlRef]);

  return null;
}
