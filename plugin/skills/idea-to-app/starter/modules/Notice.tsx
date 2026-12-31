import { Text } from 'react-native';
import { usePalette } from './usePalette';

export default function Notice({ children }: { children: string }) {
  const { colors } = usePalette();
  return <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>{children}</Text>;
}
