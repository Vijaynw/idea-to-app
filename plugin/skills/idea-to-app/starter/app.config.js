const brand = require('./brand.json');
const features = require('./features.cjs').readFeatures();

const iosId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
const googleIosClientId = features.google && /^[a-z0-9-]+\.apps\.googleusercontent\.com$/.test(iosId)
  ? iosId : undefined;

module.exports = {
  name: brand.name,
  slug: brand.slug,
  scheme: brand.slug,
  version: '1.0.0',
  userInterfaceStyle: 'automatic',
  ios: { bundleIdentifier: brand.identifier, usesAppleSignIn: features.apple },
  android: { package: brand.identifier },
  extra: {
    features, googleIosClientId,
    ...(brand.easProjectId && { eas: { projectId: brand.easProjectId } }),
  },
  plugins: [
    'expo-router',
    ...(features.purchases ? ['expo-iap'] : []),
    ...(features.apple ? ['expo-apple-authentication'] : []),
    ...(googleIosClientId ? [['@react-native-google-signin/google-signin', {
      iosUrlScheme: googleIosClientId.split('.').reverse().join('.'),
    }]] : []),
  ],
  web: { output: 'static' }
};
