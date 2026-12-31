import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GlassPanel, HapticPressable } from './modules/NativeUX';
import { usePalette } from './modules/usePalette';

export default function Counter() {
  const [count, setCount] = useState(0);
  const { colors } = usePalette();

  return (
    <GlassPanel style={styles.panel}>
      <Text style={[styles.label, { color: colors.muted }]}>SESSION</Text>
      <Text accessibilityLiveRegion="polite" adjustsFontSizeToFit numberOfLines={1}
        style={[styles.count, { color: colors.text }]}>{String(count).padStart(2, '0')}</Text>
      <HapticPressable accessibilityRole="button" accessibilityLabel="Add one" onPress={() => setCount(n => n + 1)}
        style={({ pressed }) => [styles.add, { backgroundColor: colors.accent }, pressed && { transform: [{ scale: 0.96 }] }]}>
        <Text style={[styles.plus, { color: colors.onAccent }]}>+1</Text>
      </HapticPressable>
      <View style={styles.actions}>
        {['Undo', 'Reset'].map(label => (
          <HapticPressable key={label} accessibilityRole="button" disabled={!count}
            onPress={() => setCount(n => label === 'Undo' ? Math.max(0, n - 1) : 0)}
            style={({ pressed }) => ({ padding: 14, backgroundColor: pressed ? colors.background : 'transparent' })}>
            <Text style={{ fontSize: 16, color: count ? colors.text : colors.muted }}>{label}</Text>
          </HapticPressable>
        ))}
      </View>
    </GlassPanel>
  );
}

const styles = StyleSheet.create({
  panel: { width: '100%', maxWidth: 330, alignSelf: 'center', borderRadius: 38, padding: 24, gap: 16 },
  label: { fontSize: 12, fontWeight: '700', letterSpacing: 3, textAlign: 'center' },
  count: { fontSize: 100, fontWeight: '600', textAlign: 'center', fontVariant: ['tabular-nums'] },
  add: { borderRadius: 50, padding: 18 },
  plus: { fontSize: 34, fontWeight: '600', textAlign: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'space-around' },
});
