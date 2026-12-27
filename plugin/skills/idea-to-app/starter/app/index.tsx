import { ScrollView, StatusBar, Text, useColorScheme } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Counter from '../Counter';
import Features from '../modules/Features';
import brand from '../brand.json';

export default function Home() {
  const dark = useColorScheme() === 'dark';
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: dark ? '#101413' : '#eef4ec' }}>
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 20, gap: 24 }}>
        <Text accessibilityRole="header" style={{ textAlign: 'center', fontSize: 30,
          fontWeight: '700', color: dark ? 'white' : '#141817' }}>{brand.name}</Text>
        <Counter />
        <Features />
      </ScrollView>
    </SafeAreaView>
  );
}
