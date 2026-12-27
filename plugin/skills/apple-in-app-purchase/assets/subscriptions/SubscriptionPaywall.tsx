import { useEffect, useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import type { Subscription } from './subscription';

// Match these to the app.
const colors = { paper: '#F7F8F6', card: '#FFFFFF', ink: '#14181C', soft: '#4A5259', line: '#C9CECA', accent: '#0A7551', warning: '#9A4F00' };
const button = { minHeight: 50, borderRadius: 25, paddingHorizontal: 24, justifyContent: 'center' } as const;
const label = { textAlign: 'center', fontSize: 17 } as const;
const appleTerms = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';

/** `body` says exactly what subscribing opens and what stays free. Apple requires both links here. */
export default function SubscriptionPaywall({ open, onClose, store, title, body, privacyUrl, termsUrl = appleTerms }: {
  open: boolean; onClose: () => void; store: Subscription; title: string; body: string; privacyUrl: string; termsUrl?: string;
}) {
  const { subscribed, plans, busy, message, load, buy, restore } = store;
  const [chosen, setChosen] = useState('');
  const plan = plans.find((p) => p.id === chosen) ?? plans[0];
  useEffect(() => {
    if (open) load();
  }, [open]);
  useEffect(() => {
    if (open && subscribed) onClose();
  }, [open, subscribed]);
  return (
    <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <ScrollView style={{ backgroundColor: colors.paper }} contentContainerStyle={{ padding: 24, paddingTop: 40, gap: 16 }}>
        <Text accessibilityRole="header" style={{ color: colors.ink, fontSize: 28, fontWeight: '700' }}>{title}</Text>
        <Text style={{ color: colors.ink, fontSize: 17, lineHeight: 25 }}>{body}</Text>
        <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
          {plans.map((p) => (
            <Pressable
              key={p.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: p === plan, disabled: busy }}
              disabled={busy}
              onPress={() => setChosen(p.id)}
              style={{
                padding: 16, gap: 4, borderRadius: 16, borderWidth: 2, backgroundColor: colors.card,
                borderColor: p === plan ? colors.accent : colors.line,
              }}
            >
              <Text style={{ color: colors.ink, fontSize: 17, fontWeight: '600' }}>{p.name}</Text>
              <Text style={{ color: colors.ink, fontSize: 17 }}>{p.price} per {p.period}</Text>
              {!!p.intro && <Text style={{ color: colors.accent, fontSize: 15 }}>{p.intro}</Text>}
            </Pressable>
          ))}
        </View>
        {!!message && (
          <Text accessibilityRole="alert" style={{ color: colors.warning, fontSize: 15, lineHeight: 22 }}>{message}</Text>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: busy, busy }}
          disabled={busy}
          onPress={() => (plan ? buy(plan.id) : load())}
          style={({ pressed }) => [button, { backgroundColor: colors.accent, opacity: busy || pressed ? 0.6 : 1 }]}
        >
          <Text style={[label, { color: 'white', fontWeight: '600' }]}>
            {busy ? 'Please wait…' : plan ? 'Subscribe' : message ? 'Try again' : 'Loading prices…'}
          </Text>
        </Pressable>
        {plan && (
          <Text style={{ color: colors.soft, fontSize: 15, lineHeight: 22 }}>
            {plan.intro ? `${plan.intro}, then ` : ''}{plan.price} per {plan.period}. Renews automatically until you cancel. Cancel at
            least a day before it renews, in your Apple Account settings.
          </Text>
        )}
        <Pressable accessibilityRole="button" disabled={busy} onPress={restore} style={button}>
          <Text style={[label, { color: colors.ink }]}>Restore purchases</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onClose} style={button}>
          <Text style={[label, { color: colors.ink }]}>Not now</Text>
        </Pressable>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' }}>
          {[['Terms of use', termsUrl], ['Privacy policy', privacyUrl]].map(([text, url]) => (
            <Pressable key={text} accessibilityRole="link" onPress={() => Linking.openURL(url).catch(() => {})} style={button}>
              <Text style={{ color: colors.soft, fontSize: 15, textDecorationLine: 'underline' }}>{text}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </Modal>
  );
}
