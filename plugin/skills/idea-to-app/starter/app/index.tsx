import { ScrollView, StatusBar, Text } from 'react-native';
import { usePalette } from '../modules/usePalette';
import { SafeAreaView } from 'react-native-safe-area-context';
import Counter from '../Counter';
import Features from '../modules/Features';
import brand from '../brand.json';

export default function Home() {
  const { mode, colors } = usePalette();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar barStyle={mode === 'dark' ? 'light-content' : 'dark-content'} />
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 20, gap: 24 }}>
        <Text accessibilityRole="header" style={{ textAlign: 'center', fontSize: 30,
          fontWeight: '700', color: colors.text }}>{brand.name}</Text>
        <Counter />
        <Features />
      </ScrollView>
    </SafeAreaView>
  );
}
