import { GoogleSignin, GoogleSigninButton, isSuccessResponse } from '@react-native-google-signin/google-signin';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import Notice from './Notice';

const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
const iosClientId = Constants.expoConfig?.extra?.googleIosClientId;
const configured = webClientId && (Platform.OS !== 'ios' || iosClientId);
if (configured) GoogleSignin.configure({ webClientId, iosClientId });

export async function credentials() {
  if (Platform.OS === 'android') await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const response = await GoogleSignin.signIn();
  if (!isSuccessResponse(response)) return null;
  const token = response.data.idToken;
  if (!token) throw Error('Missing Google identity token');
  return { provider: 'google' as const, token };
}

export function SignIn({ onPress }: { onPress: () => void }) {
  if (!configured) return <Notice>Configure Google OAuth client IDs to enable Google sign-in.</Notice>;
  return <GoogleSigninButton onPress={onPress} size={GoogleSigninButton.Size.Wide}
    style={{ height: 48, width: '100%' }} />;
}
