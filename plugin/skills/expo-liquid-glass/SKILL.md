---
name: expo-liquid-glass
description: Add iOS Liquid Glass to Expo and React Native apps with expo-glass-effect and @expo/ui, including solid fallbacks for older iOS, Android, web and Reduce Transparency. Use whenever the user wants glass, Liquid Glass, frosted or translucent buttons, tab bars, headers, toolbars, sheets, menus, pickers, search fields, chips, toasts or panels, glass that merges, morphs or fades, or an "iOS 26 look" in an Expo or React Native app, or when GlassView is invisible, flashes, or ignores taps. Not for CSS glassmorphism on websites or for native Swift-only apps.
---

# Expo Liquid Glass

## 1. Look before adding

- Check `package.json` for `expo-glass-effect` and `@expo/ui`, and search for `GlassView`. Extend an existing glass wrapper rather than adding a second one.
- List every pressable, floating bar and modal, then decide which get glass (section 3).
- If the folder isn't under git, copy the files you will edit to a temporary folder outside the project.
- If a package is missing, use `npx expo install expo-glass-effect` so the version matches the SDK. A development or store build must be rebuilt after adding it. The install can also remove packages missing from `package.json`, so rerun the type check.

## 2. Pick the approach

| Need | Use |
|---|---|
| Glass behind existing React Native views | `expo-glass-effect` through [assets/Glass.tsx](assets/Glass.tsx) (default) |
| Tab bar, header, toolbar, search or route sheet | Expo Router's native ones, where iOS 26 draws the glass |
| Picker, slider, menu, date picker or sheet on all platforms | `@expo/ui/community/*` |
| Glass SwiftUI buttons, menus and morphing shapes | `@expo/ui/swift-ui` inside `Host` (iOS only) |

Prefer system controls when they fit, since they get glass, motion and accessibility without custom code. **Read [references/recipes.md](references/recipes.md) for working code** for any of these, and for merging, fading, a floating button, search field, chips and toast. Its contents list lets you open only the part you need.

**If the app has a wrapper,** add only what it lacks, usually `GlassButton` and the shared availability value. Keep its feature flags, conditional `require`s, haptics and existing exports, and search for other users of anything you change.

**If it has none,** copy `assets/Glass.tsx` into a folder such as `components/`. Keep it out of Expo Router's `app/`, where files become routes. It exports:

- `GlassButton`: `tint` marks the main action, `plain` turns glass off. `plain` with `tint` is a solid fill, so tint only the selected segment. `disabled` dims the label and stops the glass reacting.
- `GlassSurface`: floating bars and panels, with a required solid `fallback` color.
- `useGlass()`: whether glass can draw now.

```tsx
<GlassButton dark={dark} tint="#722e24" onPress={save} style={styles.pill}>
  <Text style={{ color: 'white' }}>Save</Text>
</GlassButton>
```

Set `borderRadius` in `style`; the template copies only that value, so pass per-corner radii to `GlassView` yourself if needed. Base `dark` on the surface behind the control: a card that is always dark needs `dark` even in light mode. If the app already has its own pressed or disabled styles, keep those values for the fallback. Children sit in one wrapper `View`, so put an icon and label inside a row `View`. If the app has a haptic pressable, use it in place of `Pressable`.

SwiftUI version:

```tsx
import { Button, Host } from '@expo/ui/swift-ui';
import { buttonStyle } from '@expo/ui/swift-ui/modifiers';

<Host matchContents>
  <Button label="Save" onPress={save} modifiers={[buttonStyle('glassProminent')]} />
</Host>
```

These components are iOS-only: put them in a `.ios.tsx` file with a sibling `.tsx` for other platforms. `glass` and `glassProminent` become the automatic style below iOS 26, and `glassEffect(...)` draws nothing there, so give that content its own background. Check the installed `.d.ts` files for exact props, since `@expo/ui` changes between SDKs.

## 3. Where glass belongs

- **Use it for** controls that float over content: nav bars, toolbars, icon buttons, main actions, modal actions, and the selected segment when its track is solid.
- **Keep solid** reading text, list rows, accordion headers and large cards. Glass there hurts legibility and adds many effects to a scrolling screen.
- **Don't stack** glass on glass. On a glass bar, use `plain` buttons and give the selected one `plain` plus `tint`. If glass buttons must sit in a panel that is already glass, make the panel solid and tell the user, especially when project docs ask for a glass panel.
- **Tint one main action** per group. Tinted glass is translucent, so recheck label contrast in light and dark: white on a mid tone and dark text on a light tint are the risky pairs.

If the user asks for glass everywhere, go through this list and cover each one the app has: tab bar, header and toolbar, search, main and icon buttons, floating button, pickers and chips, menus, sheets and dialogs, toasts, media controls. Say which content you left solid. Ask before replacing a custom bar or sheet with a native one if that would lose behavior.

## 4. Pitfalls

- **Availability:** glass needs iOS 26 and a build made with Xcode 26 or later. Check both `isGlassEffectAPIAvailable()` (some iOS 26 betas crash without it) and `isLiquidGlassAvailable()`.
- **Reduce Transparency:** those checks stay true when it is on, so read `AccessibilityInfo` too and listen for changes.
- **Opacity:** an `opacity` below 1 on a `GlassView` or its parent is discouraged by Apple, and near zero the glass doesn't draw. Fade the label, not the button.
- **Flash on mount:** checking availability in each component's `useEffect` shows the fallback first. Share one module-level value. The first screen can still show its fallback briefly at launch, while Reduce Transparency is being read.
- **Remounts:** switching the parent between `View` and `GlassView` remounts its children. Keep the parent and toggle an absolutely filled `GlassView` behind them.
- **Taps:** in a button, keep the `Pressable` outside and give the label `pointerEvents="none"`, so touches reach the interactive glass.
- **Theme:** when the app has its own theme setting, pass `colorScheme`; otherwise glass follows the system.
- **Compatibility flag:** `UIDesignRequiresCompatibility` in Info.plist turns Liquid Glass off, except in apps built with the iOS 27 SDK and running on iOS 27, where the system ignores it.

## 5. Verify

1. Run the type check, the tests, and `npx expo export --platform ios --platform android` with `--output-dir` set to a temporary folder. Add `--platform web` if shared components also render on web. Run the project's own verify script too, but check what it writes first.
2. Look at it on iOS 26 or later, in a simulator or in Expo Go on an iPhone when the app supports it. A passing build does not show that glass draws or that taps work.
3. Check that each button responds, labels are readable in light and dark, and Reduce Transparency switches to the fallback.

If no device is available or you were told not to use one, say plainly that the glass hasn't been seen running. Also list any shape, spacing or color changes made beyond the glass.
