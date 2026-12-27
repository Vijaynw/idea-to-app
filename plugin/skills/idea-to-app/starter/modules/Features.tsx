import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';
import { GlassPanel } from './NativeUX';
import Notice from './Notice';

const { auth, apple, google, purchases, analytics } = Constants.expoConfig?.extra?.features ?? {};
const expoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

// Never load a disabled module. Its native library may be absent from this binary.
const account = auth || google || (apple && Platform.OS === 'ios')
  ? require('./Account') as typeof import('./Account') : null;
const Account = account?.default;
const Store = purchases && !expoGo ? (require('./Store') as typeof import('./Store')).default : null;
const events = analytics ? require('./Analytics') as typeof import('./Analytics') : null;
const Analytics = events?.default;

export const supabase = account?.supabase ?? null;
export const track = (event: string) => events?.track(event);

export default function Features({ onVerified }: { onVerified?: (sku: string) => void }) {
  if (!Account && !purchases && !Analytics) return null;
  return (
    <GlassPanel style={{ borderRadius: 20, padding: 16, gap: 18 }}>
      {Account && <Account />}
      {purchases && expoGo && <Notice>Use a native development build for purchases.</Notice>}
      {Store && <Store onVerified={onVerified} />}
      {Analytics && <Analytics />}
    </GlassPanel>
  );
}
