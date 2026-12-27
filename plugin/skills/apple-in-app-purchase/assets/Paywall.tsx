import { useEffect } from 'react';
import { Modal, Pressable, ScrollView, Text } from 'react-native';
import type { Unlock } from './unlock';

// Match these to the app.
const colors = { paper: '#F7F8F6', ink: '#14181C', soft: '#4A5259', accent: '#0A7551', warning: '#9A4F00' };
const button = { minHeight: 50, borderRadius: 25, paddingHorizontal: 24, justifyContent: 'center' } as const;
const label = { textAlign: 'center', fontSize: 17 } as const;

/** `body` says exactly what the payment opens and what stays free. */
export default function Paywall({ open, onClose, store, title, body }: {
  open: boolean; onClose: () => void; store: Unlock; title: string; body: string;
}) {
  const { unlocked, price, busy, message, load, buy, restore } = store;
  useEffect(() => {
    if (open) load();
  }, [open]);
  useEffect(() => {
    if (open && unlocked) onClose();
  }, [open, unlocked]);
  return (
    <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <ScrollView style={{ backgroundColor: colors.paper }} contentContainerStyle={{ padding: 24, paddingTop: 40, gap: 16 }}>
        <Text accessibilityRole="header" style={{ color: colors.ink, fontSize: 28, fontWeight: '700' }}>{title}</Text>
        <Text style={{ color: colors.ink, fontSize: 17, lineHeight: 25 }}>{body}</Text>
        <Text style={{ color: colors.soft, fontSize: 15 }}>Pay once. No subscription.</Text>
        {!!message && (
          <Text accessibilityRole="alert" style={{ color: colors.warning, fontSize: 15, lineHeight: 22 }}>{message}</Text>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: busy, busy }}
          disabled={busy}
          onPress={price ? buy : load}
          style={({ pressed }) => [button, { backgroundColor: colors.accent, opacity: busy || pressed ? 0.6 : 1 }]}
        >
          <Text style={[label, { color: 'white', fontWeight: '600' }]}>
            {busy ? 'Please wait…' : price ? `Unlock for ${price}` : message ? 'Try again' : 'Loading price…'}
          </Text>
        </Pressable>
        <Pressable accessibilityRole="button" disabled={busy} onPress={restore} style={button}>
          <Text style={[label, { color: colors.ink }]}>Restore purchase</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onClose} style={button}>
          <Text style={[label, { color: colors.ink }]}>Not now</Text>
        </Pressable>
      </ScrollView>
    </Modal>
  );
}
