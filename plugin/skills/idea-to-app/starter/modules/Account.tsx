import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as storage from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { AppState, Button, Platform, TextInput, View } from 'react-native';
import Notice from './Notice';
import { usePalette } from './usePalette';

const flags = Constants.expoConfig?.extra?.features ?? {};
const nativeBuild = Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;
const apple = flags.apple && Platform.OS === 'ios' && nativeBuild
  ? require('./Apple') as typeof import('./Apple') : null;
const google = flags.google && nativeBuild ? require('./Google') as typeof import('./Google') : null;

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const supabase = url?.startsWith('https://') && key ? createClient(url, key, {
  auth: {
    detectSessionInUrl: false,
    storage: {
      getItem: storage.getItemAsync,
      setItem: storage.setItemAsync,
      removeItem: storage.deleteItemAsync,
    },
  },
}) : null;

export default function Account() {
  return supabase ? <SignInOptions client={supabase} /> : <Notice>Configure Supabase to enable sign-in.</Notice>;
}

function SignInOptions({ client }: { client: SupabaseClient }) {
  const { colors } = usePalette();
  const [user, setUser] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState('');
  const { auth } = client;

  useEffect(() => {
    const { data } = auth.onAuthStateChange((event, session) => {
      setUser(session ? session.user.email || 'Signed in' : '');
      if (event === 'INITIAL_SESSION') setBusy(false);
    });
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') auth.startAutoRefresh();
      else auth.stopAutoRefresh();
    });
    return () => {
      listener.remove();
      data.subscription.unsubscribe();
      auth.stopAutoRefresh();
    };
  }, [auth]);

  async function social(provider: NonNullable<typeof apple | typeof google>) {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      const credentials = await provider.credentials();
      if (!credentials) return;
      const { error } = await auth.signInWithIdToken(credentials);
      if (error) throw error;
      setEmail('');
      setCode('');
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ERR_REQUEST_CANCELED') return;
      setMessage('Sign-in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    setBusy(true);
    setMessage('');
    try {
      const { error } = user ? await auth.signOut({ scope: 'local' })
        : sent ? await auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' })
        : await auth.signInWithOtp({ email: email.trim() });
      if (error) throw error;
      setSent(!user && !sent);
      setCode('');
      if (sent || user) setEmail('');
    } catch {
      setMessage('Could not complete the request. Check your details and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: 8 }}>
      <Notice>{user || (sent ? 'Enter the code sent to your email' : 'Sign in or create an account')}</Notice>
      {!user && !sent && !busy && <>
        {apple && <apple.SignIn onPress={() => social(apple)} />}
        {google && <google.SignIn onPress={() => social(google)} />}
        {!nativeBuild && (flags.google || (flags.apple && Platform.OS === 'ios')) &&
          <Notice>Use a native development build for social sign-in.</Notice>}
      </>}
      {!user && flags.auth && <TextInput accessibilityLabel={sent ? 'Email code' : 'Email'} editable={!busy}
        autoCapitalize="none" autoCorrect={false} keyboardType={sent ? 'number-pad' : 'email-address'}
        style={{ backgroundColor: colors.background, color: colors.text, borderColor: colors.muted, borderWidth: 1, padding: 12, borderRadius: 8 }}
        value={sent ? code : email} onChangeText={sent ? setCode : setEmail} />}
      {(user || flags.auth) && <Button title={user ? 'Sign out' : sent ? 'Verify code' : 'Send code'}
        disabled={busy || (!user && !(sent ? code : email).trim())} onPress={submit} />}
      {sent && <Button title="Change email or resend" disabled={busy}
        onPress={() => { setSent(false); setCode(''); setMessage(''); }} />}
      {!!message && <Notice>{message}</Notice>}
    </View>
  );
}
