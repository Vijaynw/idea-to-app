import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GlassPanel, HapticPressable } from './modules/NativeUX';
import { accent } from './brand.json';

export default function Counter() {
  const [count, setCount] = useState(0);

  return (
    <GlassPanel style={styles.panel}>
      <Text style={styles.label}>SESSION</Text>
      <Text accessibilityLiveRegion="polite" adjustsFontSizeToFit numberOfLines={1}
        style={styles.count}>{String(count).padStart(2, '0')}</Text>
      <HapticPressable accessibilityRole="button" accessibilityLabel="Add one" onPress={() => setCount(n => n + 1)} style={({ pressed }) => [styles.add, pressed && { opacity: 0.75 }]}>
        <Text style={styles.plus}>+1</Text>
      </HapticPressable>
      <View style={styles.actions}>
        {['Undo', 'Reset'].map(label => (
          <HapticPressable key={label} accessibilityRole="button" disabled={!count}
            onPress={() => setCount(n => label === 'Undo' ? Math.max(0, n - 1) : 0)}
            style={({ pressed }) => ({ padding: 14, opacity: !count || pressed ? 0.55 : 1 })}>
            <Text style={styles.action}>{label}</Text>
          </HapticPressable>
        ))}
      </View>
    </GlassPanel>
  );
}

const styles = StyleSheet.create({
  panel: { width: '100%', maxWidth: 330, alignSelf: 'center', borderRadius: 38, padding: 24, gap: 16 },
  label: { color: '#bdc8c4', fontSize: 12, fontWeight: '700', letterSpacing: 3, textAlign: 'center' },
  count: { color: '#fff', fontSize: 100, fontWeight: '600', textAlign: 'center', fontVariant: ['tabular-nums'] },
  add: { backgroundColor: accent, borderRadius: 50, padding: 18 },
  plus: { color: '#131713', fontSize: 34, fontWeight: '600', textAlign: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'space-around' },
  action: { fontSize: 16, color: '#fff' }
});
