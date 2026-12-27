// Writes a local StoreKit test file and selects it in the Xcode Run scheme. Run from the app folder.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

const { values: o } = parseArgs({ options: {
  plan: { type: 'string', multiple: true, default: [] }, product: { type: 'string' }, price: { type: 'string' }, name: { type: 'string' },
  storefront: { type: 'string', default: 'IND' }, locale: { type: 'string', default: 'en_IN' },
} });
const stop = (text) => { console.error(text); process.exit(1); };
const isId = (text) => /^[A-Za-z0-9._]+$/.test(text ?? '');
const isPrice = (text) => /^\d+(\.\d{1,2})?$/.test(text ?? '');
const lengths = { week: 'P1W', month: 'P1M', year: 'P1Y' };
if (!o.product && !o.plan.length) stop('Use --product, --price and --name for a one-time unlock, or --plan for each subscription.');
if (o.product !== undefined) {
  if (!isId(o.product)) stop('--product needs a product ID, such as com.example.app.unlock');
  if (!isPrice(o.price)) stop('--price needs a plain number, such as 499');
  if (!o.name) stop('--name needs the name people see, such as "Full access"');
}
const plans = o.plan.map((text) => {
  const [id, length, price, name, trial, ...extra] = text.split(':');
  if (!isId(id) || !Object.hasOwn(lengths, length) || !isPrice(price) || !name || (trial && !Object.hasOwn(lengths, trial)) || extra.length)
    stop(`Can't read --plan "${text}". Use id:week|month|year:price:name, and :week, :month or :year for a free trial.`);
  return { id, length, price, name, trial };
});
const wanted = [...(o.product ? [o.product] : []), ...plans.map((p) => p.id)];
if (new Set(wanted).size !== wanted.length) stop('Each product ID can be used once.');

const project = fs.existsSync('ios') && fs.readdirSync('ios').find((f) => f.endsWith('.xcodeproj') && f !== 'Pods.xcodeproj');
if (!project) stop('No Xcode project in ./ios. Run npx expo prebuild -p ios first.');
const app = path.basename(project, '.xcodeproj');
const scheme = `ios/${project}/xcshareddata/xcschemes/${app}.xcscheme`;
if (!fs.existsSync(scheme)) stop(`No shared scheme at ${scheme}. In Xcode, tick Shared in Manage Schemes.`);
const xml = fs.readFileSync(scheme, 'utf8');
if (xml.split('</LaunchAction>').length !== 2) stop(`Can't find the Run section in ${scheme}.`);

const file = `${app}.storekit`;
if (fs.existsSync(file)) {
  const old = JSON.parse(fs.readFileSync(file, 'utf8'));
  const ids = [...(old.products ?? []), ...(old.subscriptionGroups ?? []).flatMap((g) => g.subscriptions)].map((p) => p.productID);
  const missing = wanted.filter((id) => !ids.includes(id));
  if (missing.length) stop(`${file} exists without ${missing.join(', ')}. Add the product in Xcode, or move the file away.`);
  console.log(`Kept ${file}. Its prices and names were not changed.`);
} else {
  const id = (text) => createHash('sha256').update(text).digest('hex').slice(0, 8).toUpperCase();
  const group = String(parseInt(id(wanted[0] + ':group'), 16)).padStart(8, '0').slice(0, 8);
  const localizations = (name) => [{ description: name, displayName: name, locale: 'en_US' }];
  fs.writeFileSync(file, JSON.stringify({
    identifier: id(wanted[0] + ':file'),
    nonRenewingSubscriptions: [],
    products: o.product ? [{
      displayPrice: o.price, familyShareable: false, internalID: id(o.product),
      localizations: localizations(o.name),
      productID: o.product, referenceName: 'One-time unlock', type: 'NonConsumable',
    }] : [],
    settings: { _locale: o.locale, _storefront: o.storefront },
    subscriptionGroups: plans.length ? [{
      id: group, localizations: [], name: 'Plans',
      subscriptions: plans.map((p, i) => ({
        adHocOffers: [], codeOffers: [], displayPrice: p.price, familyShareable: false, groupNumber: i + 1, internalID: id(p.id),
        introductoryOffer: p.trial
          ? { internalID: id(p.id + ':trial'), paymentMode: 'free', subscriptionPeriod: lengths[p.trial] } : null,
        localizations: localizations(p.name),
        productID: p.id, recurringSubscriptionPeriod: lengths[p.length], referenceName: p.name,
        subscriptionGroupID: group, type: 'RecurringSubscription',
      })),
    }] : [],
    version: { major: 4, minor: 0 },
  }, null, 2) + '\n');
  console.log(`Wrote ${file}.`);
}

// Xcode reads the path relative to the workspace that is open, not to the scheme.
const workspace = fs.existsSync(`ios/${app}.xcworkspace`) ? `ios/${app}.xcworkspace` : `ios/${project}/project.xcworkspace`;
const reference = `      <StoreKitConfigurationFileReference
         identifier = "${path.relative(workspace, file)}">
      </StoreKitConfigurationFileReference>\n`;
const [run, rest] = xml.split('</LaunchAction>');
const start = run.lastIndexOf('<LaunchAction');
const clean = run.slice(start).replace(/[ \t]*<StoreKitConfigurationFileReference[\s\S]*?<\/StoreKitConfigurationFileReference>\n?/g, '');
const next = run.slice(0, start) + clean.replace(/[ \t]*$/, '') + reference + '   </LaunchAction>' + rest;
if (next !== xml) fs.writeFileSync(scheme, next);
console.log(`Selected it in ${scheme}. Open ${workspace.endsWith('project.xcworkspace') ? `ios/${project}` : workspace} in Xcode.`);
