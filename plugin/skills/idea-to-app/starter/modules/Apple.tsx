import * as Apple from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { useEffect, useState } from 'react';
import { usePalette } from './usePalette';

export async function credentials() {
  const nonce = Crypto.randomUUID();
  const result = await Apple.signInAsync({
    requestedScopes: [Apple.AppleAuthenticationScope.EMAIL],
    nonce: await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce),
  });
  if (!result.identityToken) throw Error('Missing Apple identity token');
  return { provider: 'apple' as const, token: result.identityToken, nonce };
}

export function SignIn({ onPress }: { onPress: () => void }) {
  const { mode } = usePalette();
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    Apple.isAvailableAsync().then(setAvailable).catch(() => setAvailable(false));
  }, []);
  if (!available) return null;
  return <Apple.AppleAuthenticationButton
    buttonType={Apple.AppleAuthenticationButtonType.SIGN_IN}
    buttonStyle={mode === 'dark' ? Apple.AppleAuthenticationButtonStyle.WHITE : Apple.AppleAuthenticationButtonStyle.BLACK}
    cornerRadius={8} style={{ height: 48, width: '100%' }} onPress={onPress} />;
}
