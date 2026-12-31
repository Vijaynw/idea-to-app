import { useSyncExternalStore } from 'react';
import { Appearance } from 'react-native';
import brand from '../brand.json';

function subscribe(onChange: () => void) {
  const subscription = Appearance.addChangeListener(onChange);
  return () => subscription.remove();
}

export function usePalette() {
  // Hydrate the static website with its server colours before reading the browser preference.
  const scheme = useSyncExternalStore(subscribe, Appearance.getColorScheme, () => 'light');
  const mode = scheme === 'dark' ? 'dark' : 'light';
  return { mode, colors: brand.palette[mode] } as const;
}
