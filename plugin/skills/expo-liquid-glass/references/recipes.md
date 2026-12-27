# Glass recipes

Checked against Expo SDK 58 (`expo-router` 58.1, `@expo/ui` 58.2, `expo-glass-effect` 58.0). On another SDK, compare with the installed `.d.ts` files first.

1. [Tab bar](#1-tab-bar)
2. [Header, toolbar and search](#2-header-toolbar-and-search)
3. [Sheets](#3-sheets)
4. [Merging glass buttons](#4-merging-glass-buttons)
5. [Fading glass in and out](#5-fading-glass-in-and-out)
6. [Floating button, search field, chips and toast](#6-floating-button-search-field-chips-and-toast)
7. [Pickers, menus and sliders on every platform](#7-pickers-menus-and-sliders-on-every-platform)
8. [SwiftUI controls](#8-swiftui-controls)
9. [SwiftUI morphing glass](#9-swiftui-morphing-glass)

## 1. Tab bar

`NativeTabs` uses the system tab bar, so iOS 26 draws its glass. There, `backgroundColor`, `blurEffect`, `shadowColor` and `disableTransparentOnScrollEdge` do nothing; they still apply on older iOS. Icons need `sf` for iOS and `src` or `drawable` for Android.

Keep a custom bar when the app depends on its own gestures or layout, and say what a native bar would lose.

```tsx file=tabs.tsx
import { NativeTabs } from 'expo-router/native-tabs';
import { Text } from 'react-native';

export default function TabsLayout() {
  return (
    <NativeTabs minimizeBehavior="onScrollDown" tintColor="#0a7">
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} drawable="ic_home" />
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      {/* iOS 26.1+: the system places the search tab apart from the others. */}
      <NativeTabs.Trigger name="search" role="search" />
      {/* iOS 26+: a glass strip above the tab bar, such as a mini player. */}
      <NativeTabs.BottomAccessory>
        <Text>Now playing</Text>
      </NativeTabs.BottomAccessory>
    </NativeTabs>
  );
}
```

On iOS 27, `prominent` on one trigger gives that tab its own surface.

## 2. Header, toolbar and search

On iOS 26 the native `Stack` header is transparent by default and its buttons are glass. Setting a header background turns that off, so remove custom `headerStyle` backgrounds. Content now scrolls under the header, so give scroll views `contentInsetAdjustmentBehavior="automatic"`.

Bottom toolbars work only inside page components, not layouts. In them, icons must be SF Symbol names. `Stack.Toolbar.SearchBarSlot` needs iOS 26, so keep another way to search on other versions.

```tsx file=header.tsx
import { Stack } from 'expo-router';
import { ScrollView, Text } from 'react-native';

export default function Page() {
  return (
    <>
      <Stack.Screen options={{ title: 'Notes', scrollEdgeEffects: { top: 'soft', bottom: 'soft' } }} />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button icon="square.and.arrow.up" accessibilityLabel="Share" onPress={() => {}} />
        <Stack.Toolbar.Button icon="checkmark" variant="prominent" separateBackground accessibilityLabel="Done" onPress={() => {}} />
      </Stack.Toolbar>
      <Stack.Toolbar>
        <Stack.Toolbar.Menu icon="line.3.horizontal.decrease" accessibilityLabel="Filter">
          <Stack.Toolbar.MenuAction onPress={() => {}}>Pinned</Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
        <Stack.Toolbar.Spacer />
        <Stack.Toolbar.Button icon="square.and.pencil" accessibilityLabel="New note" onPress={() => {}} />
      </Stack.Toolbar>
      <ScrollView contentInsetAdjustmentBehavior="automatic">
        <Text>Content</Text>
      </ScrollView>
    </>
  );
}
```

- Neighbouring buttons share one glass background. `separateBackground` splits one off and `hidesSharedBackground` removes it.
- Don't combine `headerBlurEffect` with `scrollEdgeEffects`; the effects can overlap.

## 3. Sheets

A `formSheet` route is a native sheet, and iOS 26 draws partial-height sheets as glass. An opaque background on the screen's content hides it, so make that transparent on iOS 26 only.

```tsx file=sheet-layout.tsx
import { Stack } from 'expo-router';

import { useGlass } from './Glass';

export default function Layout() {
  const on = useGlass();
  return (
    <Stack>
      <Stack.Screen name="index" />
      <Stack.Screen
        name="new"
        options={{
          presentation: 'formSheet',
          sheetAllowedDetents: [0.5, 1],
          sheetGrabberVisible: true,
          contentStyle: on ? { backgroundColor: 'transparent' } : undefined,
        }}
      />
    </Stack>
  );
}
```

For a sheet without a route on iOS, use SwiftUI's `BottomSheet`. `RNHostView` puts React Native content inside it.

```tsx file=sheet.ios.tsx
import { BottomSheet, Group, Host, RNHostView } from '@expo/ui/swift-ui';
import { presentationDetents, presentationDragIndicator } from '@expo/ui/swift-ui/modifiers';
import type { ReactElement } from 'react';

export function Sheet({ open, onChange, children }: { open: boolean; onChange: (open: boolean) => void; children: ReactElement }) {
  return (
    <Host matchContents>
      <BottomSheet isPresented={open} onIsPresentedChange={onChange}>
        <Group modifiers={[presentationDetents(['medium', 'large']), presentationDragIndicator('visible')]}>
          <RNHostView>{children}</RNHostView>
        </Group>
      </BottomSheet>
    </Host>
  );
}
```

Sheets follow the phone's theme. If the app has its own theme setting, add `preferredColorScheme(dark ? 'dark' : 'light')` to the sheet's modifiers. Use `plain` buttons inside a glass sheet, and keep any state its content needs until it has finished closing.

`presentationBackground` with a material turns into a flat color on iOS 26, so leave it out to keep the glass.

## 4. Merging glass buttons

Inside a `GlassContainer`, glass shapes closer than `spacing` blend together. Use it for a small cluster of separate buttons, not a whole screen. The `GlassView`s must be drawn inside the container, which `GlassButton` does.

```tsx file=cluster.tsx
import { GlassContainer } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useGlass } from './Glass';

export function GlassCluster({ children }: { children: ReactNode }) {
  const row = { flexDirection: 'row', gap: 8 } as const;
  return useGlass() ? (
    <GlassContainer spacing={16} style={row}>{children}</GlassContainer>
  ) : (
    <View style={row}>{children}</View>
  );
}
```

## 5. Fading glass in and out

Animate `glassEffectStyle` rather than `opacity`. Keep the view mounted, and block touches while it is hidden.

```tsx file=fade.tsx
import { GlassView } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useGlass } from './Glass';

export function FadingGlass({ visible, fallback, children }: { visible: boolean; fallback: string; children: ReactNode }) {
  const on = useGlass();
  const shape = { borderRadius: 24, padding: 16 };
  const hidden = {
    pointerEvents: visible ? ('auto' as const) : ('none' as const),
    accessibilityElementsHidden: !visible,
    importantForAccessibility: visible ? ('auto' as const) : ('no-hide-descendants' as const),
  };
  const content = <View style={{ opacity: visible ? 1 : 0 }}>{children}</View>;
  return on ? (
    <GlassView {...hidden} glassEffectStyle={{ style: visible ? 'regular' : 'none', animate: true, animationDuration: 0.3 }} style={shape}>
      {content}
    </GlassView>
  ) : (
    <View {...hidden} style={[shape, { backgroundColor: fallback, opacity: visible ? 1 : 0 }]}>{content}</View>
  );
}
```

`'clear'` is a more see-through style than `'regular'`. Use it only over photos or video, with a dimmed layer behind any text.

## 6. Floating button, search field, chips and toast

All of these are `GlassButton` or `GlassSurface` with the right shape.

```tsx file=pieces.tsx
import { ScrollView, Text, TextInput } from 'react-native';

import { GlassButton, GlassSurface } from './Glass';

export function FloatingButton({ dark, bottom, onPress }: { dark: boolean; bottom: number; onPress: () => void }) {
  return (
    <GlassButton
      dark={dark}
      tint="#075"
      accessibilityLabel="New note"
      onPress={onPress}
      style={{ position: 'absolute', right: 20, bottom, width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text style={{ color: 'white', fontSize: 28 }}>+</Text>
    </GlassButton>
  );
}

export function SearchField({ dark, value, onChange }: { dark: boolean; value: string; onChange: (text: string) => void }) {
  return (
    <GlassSurface dark={dark} fallback={dark ? '#222' : '#eee'} style={{ borderRadius: 24, paddingHorizontal: 16 }}>
      <TextInput
        accessibilityLabel="Search"
        placeholder="Search"
        placeholderTextColor={dark ? '#bbb' : '#555'}
        value={value}
        onChangeText={onChange}
        style={{ height: 48, fontSize: 17, color: dark ? 'white' : 'black' }}
      />
    </GlassSurface>
  );
}

export function Chips({ dark, options, selected, choose }: { dark: boolean; options: string[]; selected: number; choose: (index: number) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ overflow: 'visible' }} contentContainerStyle={{ gap: 8 }}>
      {options.map((name, i) => (
        <GlassButton
          key={name}
          dark={dark}
          tint={i === selected ? '#075' : undefined}
          accessibilityState={{ selected: i === selected }}
          onPress={() => choose(i)}
          style={{ height: 44, borderRadius: 22, paddingHorizontal: 16, justifyContent: 'center' }}
        >
          <Text style={{ color: i === selected || dark ? 'white' : 'black' }}>{name}</Text>
        </GlassButton>
      ))}
    </ScrollView>
  );
}

export function Toast({ dark, bottom, message }: { dark: boolean; bottom: number; message: string }) {
  return (
    <GlassSurface
      dark={dark}
      fallback={dark ? '#222' : '#eee'}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={{ position: 'absolute', alignSelf: 'center', bottom, borderRadius: 22, paddingHorizontal: 20, paddingVertical: 12 }}
    >
      <Text style={{ color: dark ? 'white' : 'black' }}>{message}</Text>
    </GlassSurface>
  );
}
```

## 7. Pickers, menus and sliders on every platform

`@expo/ui/community/*` has iOS, Android and web versions, so it needs no platform files. Prefer it to section 8 for `segmented-control`, `slider`, `menu`, `picker`, `datetime-picker` and `bottom-sheet`. On iOS these are system controls, which pick up the iOS 26 look themselves. Don't wrap them in glass.

```tsx file=segments.tsx
import { SegmentedControl } from '@expo/ui/community/segmented-control';

export function Filter({ dark, selected, choose }: { dark: boolean; selected: number; choose: (index: number) => void }) {
  return (
    <SegmentedControl
      values={['All', 'Pinned']}
      selectedIndex={selected}
      appearance={dark ? 'dark' : 'light'}
      onChange={(event) => choose(event.nativeEvent.selectedSegmentIndex)}
    />
  );
}
```

## 8. SwiftUI controls

Use these for a glass menu button, or to group several controls in one `Host`. iOS only: use a `.ios.tsx` file.

```tsx file=controls.ios.tsx
import { Button, Host, Menu, Picker, Slider, Text, Toggle, VStack } from '@expo/ui/swift-ui';
import { buttonStyle, controlSize, pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';
import { useState } from 'react';

export function Controls({ dark }: { dark: boolean }) {
  const [size, setSize] = useState('regular');
  const [on, setOn] = useState(true);
  const [volume, setVolume] = useState(0.5);
  return (
    <Host matchContents={{ vertical: true }} colorScheme={dark ? 'dark' : 'light'}>
      <VStack spacing={16}>
        <Picker label="Text size" selection={size} onSelectionChange={setSize} modifiers={[pickerStyle('segmented')]}>
          <Text modifiers={[tag('small')]}>Small</Text>
          <Text modifiers={[tag('regular')]}>Regular</Text>
        </Picker>
        <Toggle label="Reminders" isOn={on} onIsOnChange={setOn} />
        <Slider value={volume} onValueChange={setVolume} />
        <Menu label="More" systemImage="ellipsis" modifiers={[buttonStyle('glass'), controlSize('large')]}>
          <Button label="Share" systemImage="square.and.arrow.up" onPress={() => {}} />
          <Button label="Delete" systemImage="trash" role="destructive" onPress={() => {}} />
        </Menu>
      </VStack>
    </Host>
  );
}
```

## 9. SwiftUI morphing glass

Shapes with a `glassEffectId` in one `GlassEffectContainer` can morph into each other as they appear and disappear. Use this for a button that opens into more actions. Below iOS 26 `glassEffect` draws nothing, so render a plain version there. Animate React state with the `animation` modifier; `withAnimation` works only with `useNativeState` values changed in a worklet.

```tsx file=morph.ios.tsx
import { Button, GlassEffectContainer, Host, HStack, Image, Namespace } from '@expo/ui/swift-ui';
import { accessibilityLabel, Animation, animation, buttonStyle, frame, glassEffect, glassEffectId } from '@expo/ui/swift-ui/modifiers';
import { useId, useState } from 'react';

const glass = glassEffect({ glass: { variant: 'regular', interactive: true }, shape: 'circle' });

export function ExpandingActions({ onShare }: { onShare: () => void }) {
  const namespace = useId();
  const [open, setOpen] = useState(false);
  return (
    <Host matchContents>
      <Namespace id={namespace}>
        <GlassEffectContainer spacing={20}>
          <HStack spacing={12} modifiers={[animation(Animation.bouncy(), open)]}>
            {open && (
              <Button onPress={onShare} modifiers={[buttonStyle('plain'), glass, glassEffectId('share', namespace), accessibilityLabel('Share')]}>
                <Image systemName="square.and.arrow.up" modifiers={[frame({ width: 48, height: 48 })]} />
              </Button>
            )}
            <Button
              onPress={() => setOpen(!open)}
              modifiers={[buttonStyle('plain'), glass, glassEffectId('toggle', namespace), accessibilityLabel(open ? 'Close' : 'More')]}
            >
              <Image systemName={open ? 'xmark' : 'ellipsis'} modifiers={[frame({ width: 48, height: 48 })]} />
            </Button>
          </HStack>
        </GlassEffectContainer>
      </Namespace>
    </Host>
  );
}
```
