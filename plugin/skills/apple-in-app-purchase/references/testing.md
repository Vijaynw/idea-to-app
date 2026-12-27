# Testing the purchase

No real money is charged in any of these.

## With the test store

1. If the project is in Desktop, Documents or Downloads, see "Xcode can't open the project" first.
2. Open `ios/<App>.xcworkspace` in Xcode.
3. Check **Product > Scheme > Edit Scheme > Run > Options**: StoreKit Configuration names the `.storekit` file.
4. Start the JavaScript server from the same copy of the project: `npx expo start --dev-client`. Note the port.
5. Choose a Simulator, or an iPhone, and press **⌘R**. An iPhone also needs a team selected for **every** target, widgets included, plus Developer Mode. It replaces the installed app with the same ID.
6. If the app keeps searching for a server, choose **Enter URL manually** and type `http://<Mac's Wi-Fi address>:<port>`. `ipconfig getifaddr en0` gives the address. The phone must be on the same Wi-Fi.

Then check, in this order:

| Check | How | Expect |
|---|---|---|
| Price | Open something locked | The test price is on the button |
| Cancel | Close Apple's sheet | Still locked, no error |
| Buy | Buy it | Content opens, sheet closes |
| Restart | Stop, then ⌘R | Still open |
| Restore | Delete the app, ⌘R, then Restore purchase | Open again. It may open without tapping Restore |
| Refund | Debug > StoreKit > Manage Transactions, refund, leave the app and return | Locked again |

Deleting the app erases its saved data; warn the user before the Restore check on their own phone. **Do the refund last**, or the phone keeps the test unlock.

## With Apple's real store

Needs the product in App Store Connect and the Paid Apps Agreement. Use TestFlight, or a development build with a Sandbox Apple Account. Do this before launch: the test store can't show a wrong product ID or a missing agreement.

## Problems

| What you see | Cause | Fix |
|---|---|---|
| "Couldn't reach the App Store", or no price | The app wasn't started by Xcode, or it's an older install | Stop it and press ⌘R |
| "The unlock isn't available right now" | The store answered but has no such product | Check the scheme's StoreKit file, or the product ID in App Store Connect |
| StoreKit Configuration says None | `.xcodeproj` was opened, or prebuild erased it | Open the `.xcworkspace`; run the setup script again |
| "Signing for … requires a development team" | A target has no team | The user picks the team on every target |
| Port 8081 is in use | Another project's server is running | Use the port Expo offers; don't stop the other one |
| Wrong app appears | Connected to another project's server | Enter this server's address |

## Xcode can't open the project

"project.pbxproj file cannot be read", while `xcodebuild -list` works: macOS is probably blocking the Xcode app from Desktop, Documents or Downloads. The user can allow it in **System Settings > Privacy & Security > Files & Folders > Xcode**, then quit Xcode fully. Don't change that setting for them.

If that fails, offer a test copy in `~/Developer/<app>-test`:

1. Clone the app folder with `cp -cR` (fast, almost no disk space). Leave out `ios/Pods`, `ios/build`, `.expo`, `dist` and secret `.env` files the app doesn't need to run.
2. Run `LANG=en_US.UTF-8 pod install` in its `ios` folder. Pods contains absolute links, so don't copy it.
3. Open the copy's `.xcworkspace`, and start the server from the copy.

Code changes belong in the original. Remind the user to delete the copy.
