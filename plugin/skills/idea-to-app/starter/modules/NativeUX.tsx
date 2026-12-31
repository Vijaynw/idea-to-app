import Constants from 'expo-constants';
import { useEffect, useState } from 'react';
import {
  AccessibilityInfo, Platform, Pressable, StyleSheet, View,
  type PressableProps, type ViewProps,
} from 'react-native';
import { usePalette } from './usePalette';

const flags = Constants.expoConfig?.extra?.features;
const glass = Platform.OS === 'ios' && flags?.liquidGlass !== false
  ? require('expo-glass-effect') as typeof import('expo-glass-effect') : null;
const haptics = Platform.OS !== 'web' && flags?.haptics !== false
  ? require('expo-haptics') as typeof import('expo-haptics') : null;

export function GlassPanel({ style, children, ...props }: ViewProps) {
  const { mode, colors } = usePalette();
  const [transparent, setTransparent] = useState(false);
  useEffect(() => {
    if (!glass?.isGlassEffectAPIAvailable() || !glass.isLiquidGlassAvailable()) return;
    const subscription = AccessibilityInfo.addEventListener('reduceTransparencyChanged',
      reduced => setTransparent(!reduced));
    AccessibilityInfo.isReduceTransparencyEnabled()
      .then(reduced => setTransparent(!reduced))
      .catch(() => setTransparent(false));
    return () => subscription.remove();
  }, []);

  return (
    <View {...props} style={[{ overflow: 'hidden', backgroundColor: colors.surface }, style]}>
      {transparent && glass && (
        <glass.GlassView pointerEvents="none" colorScheme={mode} style={StyleSheet.absoluteFill} />
      )}
      {children}
    </View>
  );
}

export function HapticPressable({ onPress, ...props }: PressableProps) {
  return (
    <Pressable {...props} onPress={event => {
      if (haptics && onPress) {
        const feedback = Platform.OS === 'android'
          ? haptics.performAndroidHapticsAsync(haptics.AndroidHaptics.Virtual_Key)
          : haptics.selectionAsync();
        void feedback.catch(() => {});
      }
      onPress?.(event);
    }} />
  );
}
