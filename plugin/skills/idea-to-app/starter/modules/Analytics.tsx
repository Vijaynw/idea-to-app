import { useEffect, useState } from 'react';
import { Switch, View } from 'react-native';
import * as storage from 'expo-secure-store';
import Notice from './Notice';

const token = process.env.EXPO_PUBLIC_POSTHOG_TOKEN;
const region = process.env.EXPO_PUBLIC_POSTHOG_REGION === 'eu' ? 'eu' : 'us';
const preference = 'usage-consent-v1';
let session = '';

export function track(event: string) {
  if (!session || !token) return;
  void fetch(`https://${region}.i.posthog.com/i/v0/e/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: token, distinct_id: session, event,
      properties: { $process_person_profile: false, $geoip_disable: true },
    }),
  }).catch(() => {}); // Best effort. Never block the UI or queue events after opt-out.
}

export default function Analytics() {
  const [enabled, setEnabled] = useState(false);
  const [saving, setSaving] = useState(true);
  const [error, setError] = useState(false);

  function apply(value: boolean) {
    setEnabled(value);
    session = value ? globalThis.expo.uuidv4() : '';
    if (value) track('app_opened');
  }

  useEffect(() => {
    let active = true;
    if (token) storage.getItemAsync(preference)
      .then(value => { if (active) apply(value === 'yes'); })
      .catch(() => setError(true))
      .finally(() => setSaving(false));
    return () => { active = false; session = ''; };
  }, []);

  async function toggle(value: boolean) {
    setSaving(true);
    setError(false);
    if (!value) apply(false);
    try {
      await storage.setItemAsync(preference, value ? 'yes' : 'no');
      if (value) apply(true);
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }

  if (!token) return <Notice>Configure a PostHog project token to enable analytics.</Notice>;
  return (
    <View>
      <Notice>Share usage events with PostHog</Notice>
      <Switch accessibilityLabel="Share usage events" disabled={saving} value={enabled} onValueChange={toggle} />
      {error && <Notice>Could not save or load your preference. Please retry.</Notice>}
    </View>
  );
}
