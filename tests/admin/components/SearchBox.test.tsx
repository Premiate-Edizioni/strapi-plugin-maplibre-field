import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { IntlProvider } from 'react-intl';
import { DesignSystemProvider, Field } from '@strapi/design-system';
import SearchBox from '../../../admin/src/components/MapInput/SearchBox';
import { performSearch } from '../../../admin/src/services/geocoder-service';

vi.mock('../../../admin/src/services/geocoder-service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../admin/src/services/geocoder-service')>()),
  performSearch: vi.fn(),
}));

const poiResult = {
  id: 'poi-skatespots-0',
  place_name: 'Bump dietro Centrale',
  source: 'custom' as const,
  feature: {
    type: 'Feature' as const,
    geometry: { type: 'Point' as const, coordinates: [9.2, 45.48] as [number, number] },
    properties: {
      name: 'Bump dietro Centrale',
      address: 'Via Sammartini, Milano',
      source: 'skatespots',
      sourceId: '1234',
      sourceLayer: 'Skatespots',
    },
  },
};

// A PMTiles layer in a colour that is not the red fallback, so a failed lookup shows
const parkResult = {
  id: 'pmtiles-skateparks-0',
  place_name: 'Skatepark Area Motta',
  source: 'custom' as const,
  feature: {
    type: 'Feature' as const,
    geometry: { type: 'Point' as const, coordinates: [9.22, 45.45] as [number, number] },
    properties: {
      name: 'Skatepark Area Motta',
      source: 'skateparks',
      sourceId: '99',
      sourceLayer: 'Skateparks',
    },
  },
};

const nominatimResult = {
  id: 'nominatim-0',
  place_name: 'Bump, Ladakh, India',
  source: 'nominatim' as const,
  feature: {
    type: 'Feature' as const,
    geometry: { type: 'Point' as const, coordinates: [77.5, 34.1] as [number, number] },
    properties: { name: 'Bump', address: 'Ladakh, India' },
  },
};

const Wrapper = ({ inputRef, ...props }: any) => (
  <DesignSystemProvider locale="en">
    <IntlProvider locale="en" messages={{}}>
      <SearchBox ref={inputRef} {...props} />
    </IntlProvider>
  </DesignSystemProvider>
);

const defaultProps = {
  onSelectResult: vi.fn(),
  onSelectCoordinates: vi.fn(),
  nominatimUrl: 'https://nominatim.test',
  poiSources: [
    {
      id: 'skatespots',
      name: 'Skatespots',
      apiUrl: 'https://poi.test/s.geojson',
      color: '#cc0000',
    },
    {
      id: 'skateparks',
      name: 'Skateparks',
      type: 'pmtiles',
      apiUrl: 'https://poi.test/parks.pmtiles',
      sourceLayer: 'skateparks',
      color: '#1dbff0',
    },
  ],
};

const searchFor = async (text: string) => {
  const input = screen.getByRole('combobox');
  await userEvent.type(input, text);
  fireEvent.keyDown(input, { key: 'Enter' });
  return input;
};

describe('SearchBox', () => {
  beforeEach(() => {
    vi.mocked(performSearch).mockReset();
    defaultProps.onSelectResult.mockClear();
    defaultProps.onSelectCoordinates.mockClear();
  });

  test('pasted coordinates are used as they are, without asking Nominatim', async () => {
    render(<Wrapper {...defaultProps} />);
    const input = await searchFor('45.4601, 9.1901');

    expect(defaultProps.onSelectCoordinates).toHaveBeenCalledWith([9.1901, 45.4601]);
    expect(performSearch).not.toHaveBeenCalled();
    expect(input).toHaveValue('');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  test('does not search while typing — Nominatim forbids autocomplete querying', async () => {
    vi.mocked(performSearch).mockResolvedValue([]);

    render(<Wrapper {...defaultProps} />);
    await userEvent.type(screen.getByRole('combobox'), 'bump');

    expect(performSearch).not.toHaveBeenCalled();
  });

  test('searches on Enter and lists the results as options', async () => {
    vi.mocked(performSearch).mockResolvedValue([poiResult, nominatimResult] as any);

    render(<Wrapper {...defaultProps} />);
    await searchFor('bump');

    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(2));
    expect(performSearch).toHaveBeenCalledTimes(1);
  });

  test('names the source of each result instead of only colouring it', async () => {
    vi.mocked(performSearch).mockResolvedValue([poiResult, nominatimResult] as any);

    render(<Wrapper {...defaultProps} />);
    await searchFor('bump');

    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(2));
    expect(screen.getByText('Skatespots · Via Sammartini, Milano')).toBeInTheDocument();
    expect(screen.getByText('OpenStreetMap · Ladakh, India')).toBeInTheDocument();
  });

  test('the Nominatim dot takes its grey from the theme, the POI dot from its configuration', async () => {
    vi.mocked(performSearch).mockResolvedValue([poiResult, nominatimResult] as any);

    render(<Wrapper {...defaultProps} />);
    await searchFor('bump');

    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(2));
    const [poiOption, nominatimOption] = screen.getAllByRole('option');
    const dotOf = (option: HTMLElement) =>
      getComputedStyle(option.querySelector('[aria-hidden="true"]')!).backgroundColor;

    // neutral500 in the light theme; a literal grey here would not follow the dark theme.
    expect(dotOf(nominatimOption)).toBe('rgb(142, 142, 169)');
    expect(dotOf(poiOption)).toBe('rgb(204, 0, 0)');
  });

  test('the dot of a result takes the colour of the layer it came from, not the red fallback', async () => {
    vi.mocked(performSearch).mockResolvedValue([parkResult] as any);

    render(<Wrapper {...defaultProps} />);
    await searchFor('motta');

    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1));
    const dot = screen.getByRole('option').querySelector('[aria-hidden="true"]')!;
    expect(getComputedStyle(dot).backgroundColor).toBe('rgb(29, 191, 240)');
  });

  test('tells the user when a search found nothing', async () => {
    vi.mocked(performSearch).mockResolvedValue([]);

    render(<Wrapper {...defaultProps} />);
    await searchFor('nowhere at all');

    await waitFor(() => expect(screen.getByText(/No results found for/)).toBeInTheDocument());
  });

  test('the chevron runs the search when there is text but no results yet', async () => {
    vi.mocked(performSearch).mockResolvedValue([poiResult] as any);

    render(<Wrapper {...defaultProps} />);
    await userEvent.type(screen.getByRole('combobox'), 'bump');
    // The chevron is aria-hidden by design; it is a redundant affordance for the mouse.
    fireEvent.pointerDown(document.querySelector('button[aria-expanded]')!, { button: 0 });

    await waitFor(() => expect(performSearch).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1));
  });

  test('clicking into an empty box does not open an empty popup', async () => {
    render(<Wrapper {...defaultProps} />);
    const input = screen.getByRole('combobox');

    await userEvent.click(input);

    expect(screen.queryByText('No results available')).not.toBeInTheDocument();
    expect(input).toHaveAttribute('aria-expanded', 'false');
  });

  test('clicking into the box reopens results that are already there', async () => {
    vi.mocked(performSearch).mockResolvedValue([poiResult] as any);

    render(<Wrapper {...defaultProps} />);
    const input = await searchFor('bump');
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1));

    fireEvent.keyDown(input, { key: 'Escape' });
    await waitFor(() => expect(input).toHaveAttribute('aria-expanded', 'false'));

    await userEvent.click(input);
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1));
  });

  test('a search survives focus moving to another field', async () => {
    vi.mocked(performSearch).mockResolvedValue([poiResult] as any);

    render(
      <>
        <Wrapper {...defaultProps} />
        <button type="button">elsewhere in the edit view</button>
      </>
    );
    const input = await searchFor('bump');
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1));

    // The open listbox aria-hides the rest of the page, so close it the way a click outside would
    // before moving focus away.
    fireEvent.keyDown(input, { key: 'Escape' });
    await waitFor(() => expect(input).toHaveAttribute('aria-expanded', 'false'));
    await userEvent.click(screen.getByRole('button', { name: /elsewhere/ }));

    expect(input).toHaveValue('bump');
    await userEvent.click(input);
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1));
    // Coming back must not have cost a second call to the geocoder.
    expect(performSearch).toHaveBeenCalledTimes(1);
  });

  test('the chevron opens an empty-state message when nothing has been typed', async () => {
    render(<Wrapper {...defaultProps} />);
    fireEvent.pointerDown(document.querySelector('button[aria-expanded]')!, { button: 0 });

    await waitFor(() => expect(screen.getByText('No results available')).toBeInTheDocument());
    expect(performSearch).not.toHaveBeenCalled();
  });

  test('a result can be chosen with the keyboard alone', async () => {
    vi.mocked(performSearch).mockResolvedValue([poiResult, nominatimResult] as any);

    render(<Wrapper {...defaultProps} />);
    const input = await searchFor('bump');

    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(2));
    input.focus();
    await userEvent.keyboard('{ArrowDown}');
    await userEvent.keyboard('{Enter}');

    await waitFor(() => expect(defaultProps.onSelectResult).toHaveBeenCalledTimes(1));
    expect(defaultProps.onSelectResult).toHaveBeenCalledWith(poiResult.feature);
  });

  test('is disabled when the field is read-only', () => {
    render(<Wrapper {...defaultProps} disabled />);
    expect(screen.getByRole('combobox')).toBeDisabled();
  });

  test('gives its input to the ref, which is what Strapi focuses', () => {
    const inputRef = React.createRef<HTMLInputElement>();
    render(<Wrapper {...defaultProps} inputRef={inputRef} />);
    expect(inputRef.current).toBe(screen.getByRole('combobox'));
  });

  test('takes its label and error from the field it is in', () => {
    render(
      <DesignSystemProvider locale="en">
        <IntlProvider locale="en" messages={{}}>
          <Field.Root name="venue" error="This value is required.">
            <Field.Label>Venue</Field.Label>
            <SearchBox {...(defaultProps as any)} />
            <Field.Error />
          </Field.Root>
        </IntlProvider>
      </DesignSystemProvider>
    );
    const input = screen.getByLabelText('Venue');
    expect(input).toBe(screen.getByRole('combobox'));
    expect(input).toBeInvalid();
    expect(input).toHaveAccessibleDescription('This value is required.');
  });
});
