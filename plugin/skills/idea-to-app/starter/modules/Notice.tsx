import { Text } from 'react-native';

export default function Notice({ children }: { children: string }) {
  return <Text accessibilityLiveRegion="polite" style={{ color: 'white' }}>{children}</Text>;
}
