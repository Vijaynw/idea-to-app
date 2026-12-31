import { Stack } from 'expo-router';
import { usePalette } from '../modules/usePalette';

export default function Layout() {
  const { colors } = usePalette();
  return <Stack screenOptions={{ headerShown: false, headerTintColor: colors.text,
    headerStyle: { backgroundColor: colors.surface }, contentStyle: { backgroundColor: colors.background } }} />;
}
