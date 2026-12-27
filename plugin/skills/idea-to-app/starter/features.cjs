const { isDeepStrictEqual } = require('node:util');
const fs = require('node:fs');
const yaml = require('js-yaml');
const file = __dirname + '/features.yml';
const pkg = require('./package.json');
const names = ['auth', 'apple', 'google', 'purchases', 'analytics'];

const defaults = { liquidGlass: true, haptics: true };

function configure(selected, { liquidGlass, haptics } = defaults) {
  if (!selected.every(name => names.includes(name))) throw Error('Choose auth, apple, google, purchases, analytics or none');
  const flags = { liquidGlass, haptics, ...Object.fromEntries(names.map(name => [name, selected.includes(name)])) };
  const enabled = {
    'expo-glass-effect': liquidGlass,
    'expo-haptics': haptics,
    'expo-iap': flags.purchases,
    'expo-secure-store': flags.auth || flags.apple || flags.google || flags.analytics,
    'expo-apple-authentication': flags.apple,
    'expo-crypto': flags.apple,
    '@react-native-google-signin/google-signin': flags.google,
  };
  const exclude = (pkg.expo?.autolinking?.exclude ?? []).filter(mod => !Object.hasOwn(enabled, mod));
  for (const [mod, include] of Object.entries(enabled)) {
    if (!include) exclude.push(mod);
  }
  return { flags, exclude };
}

function parseFeatures(text) {
  const flags = { ...defaults, ...yaml.load(text, { schema: yaml.JSON_SCHEMA }) };
  const keys = Object.keys(defaults).concat(names);
  if (keys.some(name => typeof flags[name] !== 'boolean')) {
    throw Error('features.yml must set true or false for ' + keys.join(', '));
  }
  const unknown = Object.keys(flags).find(name => !keys.includes(name));
  if (unknown !== undefined) throw Error('Unknown feature in features.yml: ' + unknown);
  return configure(names.filter(name => flags[name]), flags);
}

function readFeatures() {
  const { flags, exclude } = parseFeatures(fs.readFileSync(file, 'utf8'));
  if (!isDeepStrictEqual(pkg.expo?.autolinking?.exclude, exclude)) {
    throw Error('Run npm run features to sync native modules with features.yml.');
  }
  return flags;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const current = parseFeatures(fs.readFileSync(file, 'utf8'));
  const { flags, exclude } = args.length
    ? configure(args.length === 1 && args[0] === 'none' ? [] : args, current.flags)
    : current;
  if (args.length) fs.writeFileSync(file, yaml.dump(flags));
  pkg.expo ??= {};
  pkg.expo.autolinking ??= {};
  if (!isDeepStrictEqual(pkg.expo.autolinking.exclude, exclude)) {
    pkg.expo.autolinking.exclude = exclude;
    fs.writeFileSync(__dirname + '/package.json', JSON.stringify(pkg, null, 2) + '\n');
  }
  console.table(flags);
}

module.exports = { configure, parseFeatures, readFeatures };
