import { useSyncExternalStore, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type ColorValue,
  type PressableProps,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from 'react-native';

const glass =
  Platform.OS === 'ios' ? (require('expo-glass-effect') as typeof import('expo-glass-effect')) : null;

// One shared answer to "can we draw glass?", so views mounted after launch don't flash their fallback.
let available = false;
const watchers = new Set<() => void>();
function setAvailable(next: boolean) {
  available = next;
  watchers.forEach((watch) => watch());
}
if (glass?.isGlassEffectAPIAvailable() && glass.isLiquidGlassAvailable()) {
  AccessibilityInfo.addEventListener('reduceTransparencyChanged', (reduced) => setAvailable(!reduced));
  AccessibilityInfo.isReduceTransparencyEnabled()
    .then((reduced) => setAvailable(!reduced))
    .catch(() => {});
}
export const useGlass = () =>
  useSyncExternalStore(
    (watch) => {
      watchers.add(watch);
      return () => watchers.delete(watch);
    },
    () => available,
    () => false,
  );

/** A floating bar or panel. `fallback` is its solid color where glass can't draw. */
export function GlassSurface({
  dark,
  fallback,
  style,
  children,
  ...props
}: ViewProps & { dark: boolean; fallback: ColorValue }) {
  const on = useGlass();
  const { borderRadius } = StyleSheet.flatten(style) ?? {};
  return (
    <View {...props} style={[style, { backgroundColor: on ? 'transparent' : fallback }]}>
      {on && glass && (
        <glass.GlassView
          pointerEvents="none"
          colorScheme={dark ? 'dark' : 'light'}
          style={[StyleSheet.absoluteFill, { borderRadius }]}
        />
      )}
      {children}
    </View>
  );
}

/**
 * `tint` marks a main action: tinted glass, or a solid fill without glass.
 * `plain` turns glass off without remounting; with `tint` it is a solid fill, without it has no background.
 * Base `dark` on the surface behind the button, which may differ from the system theme.
 */
export function GlassButton({
  dark,
  tint,
  plain,
  disabled,
  style,
  children,
  ...props
}: Omit<PressableProps, 'style' | 'children'> & {
  dark: boolean;
  tint?: ColorValue;
  plain?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const on = useGlass() && !plain;
  const { borderRadius } = StyleSheet.flatten(style) ?? {};
  return (
    <Pressable
      accessibilityRole="button"
      {...props}
      disabled={disabled}
      style={[style, !on && !!tint && { backgroundColor: tint }]}
    >
      {({ pressed }) => (
        <>
          {on && glass && (
            <glass.GlassView
              isInteractive={!disabled}
              colorScheme={dark ? 'dark' : 'light'}
              tintColor={tint}
              style={[StyleSheet.absoluteFill, { borderRadius }]}
            />
          )}
          {/* Touches fall through to the glass. Only the label fades: fading glass can stop it drawing. */}
          <View pointerEvents="none" style={{ opacity: disabled ? 0.4 : pressed ? 0.6 : 1 }}>
            {children}
          </View>
        </>
      )}
    </Pressable>
  );
}
