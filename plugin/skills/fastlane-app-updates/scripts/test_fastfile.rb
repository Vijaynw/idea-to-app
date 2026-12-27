# Runs an app's real Fastfile with stand-ins for Apple, Expo and the shell. Nothing is built, signed or sent.
# Usage: bash scripts/test.sh <app folder>
require "dotenv"
require "tmpdir"
require "fastlane"
include Fastlane
Fastlane.load_actions

folder = File.expand_path(ARGV.fetch(0))
KEYS = %w[KEY_ID ISSUER_ID KEY_FILEPATH].map { |name| "APP_STORE_CONNECT_API_KEY_#{name}" }
Live = Struct.new(:version_string)
$failed = false

Dotenv.define_singleton_method(:load) { |*| {} } # Ignore the real key.
Spaceship::ConnectAPI::App.define_singleton_method(:find) do |id, **|
  $asked = id
  next if $no_record
  Object.new.tap do |app|
    app.define_singleton_method(:id) { "42" }
    app.define_singleton_method(:get_live_app_store_version) { |**| $live }
  end
end
# Apple's list of IDs. $grouped are the ones with App Groups switched on.
Spaceship::ConnectAPI::BundleId.define_singleton_method(:all) do |**|
  %w[com.example.app com.example.app.ExpoWidgetsTarget].map do |id|
    Struct.new(:identifier, :bundle_id_capabilities).new(id, $grouped.include?(id) ? [Struct.new(:capability_type).new("APP_GROUPS")] : nil)
  end
end
Actions::AppStoreConnectApiKeyAction.define_singleton_method(:run) { |*| {} }
Actions::LatestTestflightBuildNumberAction.define_singleton_method(:run) do |*|
  Actions.lane_context[Actions::SharedValues::LATEST_TESTFLIGHT_VERSION] = $build&.first
  $build ? $build.last : 1
end
Actions::UploadToAppStoreAction.define_singleton_method(:run) { |options| $sent = options }
FastlaneCore::Shell.define_method(:confirm) { |_| $answer }
FastFile.define_method(:sh) do |*command, **|
  next JSON.generate($config) if command.include?("node")
  next($declares_push ? '{"aps-environment":"development"}' : "{}") if command.include?("introspect") && command.include?("..") # lanes run in fastlane/
  $steps << command.last
  next "Made 4 pictures.\n" if command.first == "swift"
  raise "checks failed" if command.last == "verify" && $verify_fails
end
FastFile.define_method(:system) do |env, *command, **options|
  $steps << command[command.index("eas") + 1]
  eas = JSON.parse(File.read("../eas.json"))
  $expo = { env: env, command: command, options: options, settings: eas["submit"]["production"]["ios"], push: eas.dig("cli", "promptToConfigurePushNotifications") }
  raise "interrupted" if $expo_fails == :interrupted
  !$expo_fails
end

# A copy of the app with its own brand.json and eas.json, so a lane can write to it.
EAS = %({ "submit": { "production": { "ios": {} } } }\n)
def copy_app(folder, brand)
  Dir.mktmpdir.tap do |copy|
    FileUtils.mkdir_p(["#{copy}/fastlane/metadata/en-US", "#{copy}/fastlane/screenshots/en-US"])
    FileUtils.cp("#{folder}/fastlane/Fastfile", "#{copy}/fastlane/Fastfile")
    File.write("#{copy}/brand.json", JSON.generate({ identifier: "com.example.app" }.merge(brand)))
    File.write("#{copy}/eas.json", EAS)
  end
end

# expect: part of the error that must stop the lane, or nil when the build must be sent.
def try(name, folder, expect, lane: :release, live: Live.new("1.0.0"), build: ["1.1.0", "7"], answer: true, key: "fake", notes: "Faster")
  $live, $build, $answer, $sent = live, build, answer, nil
  KEYS.each { |k| ENV[k] = key }
  error = begin
    FastFile.new(File.join(folder, "fastlane/Fastfile")).runner.execute(lane, nil, { notes: notes })
    nil
  rescue StandardError => e
    e.message
  end
  ok = expect ? error.to_s.include?(expect) && $sent.nil? : error.nil? && $sent.nil? == (lane != :release)
  $failed ||= !ok
  puts "RESULT #{ok ? 'PASS' : 'FAIL'} #{name}#{" (#{error.inspect})" unless ok}"
end

try("check shows a build and sends nothing", folder, nil, lane: :check)
try("check says when there is no build", folder, "no build", lane: :check, build: nil)
try("a missing key stops it", folder, "Fill in", key: "")
try("missing notes stop it", folder, "Say what changed", notes: "")
try("a first release is refused", folder, "first release", live: nil)
try("no build in TestFlight stops it", folder, "no build", build: nil)
try("a version already in the store is refused", folder, "already in the App Store", build: ["1.0.0", "7"])
try("answering no sends nothing", folder, "Nothing was sent", answer: false)
try("an update is sent", folder, nil, notes: "It’s faster".dup.force_encoding("US-ASCII"))

# The beta lane hands the build to Expo. stops: part of the error, or nil when the build must be sent.
def try_beta(name, folder, stops, steps, team: "TEAM", project: "abc", live: nil, no_record: false, verify_fails: false, expo_fails: false, group: nil, grouped: [], declares_push: false)
  $declares_push = declares_push
  $grouped = grouped
  KEYS.each { |k| ENV[k] = k.end_with?("FILEPATH") ? "/keys/fake.p8" : "fake" }
  $config, $live, $no_record, $verify_fails, $expo_fails, $steps = ["1.0.0", team, group], live, no_record, verify_fails, expo_fails, []
  copy = copy_app(folder, easProjectId: project)
  error = begin
    Dir.chdir(copy) { FastFile.new("#{copy}/fastlane/Fastfile").runner.execute(:beta) }
    nil
  rescue StandardError => e
    e.message
  end
  $no_record = false
  restored = File.read("#{copy}/eas.json") == EAS
  ok = $steps == steps && restored && (stops ? error.to_s.include?(stops) : error.nil?)
  $failed ||= !ok
  puts "RESULT #{ok ? 'PASS' : 'FAIL'} #{name}#{" (#{error.inspect}, did: #{$steps.join(', ')}, eas.json restored: #{restored})" unless ok}"
end

asked = $asked
try_beta("beta stops without an Apple team", folder, "appleTeamId", [], team: nil)
which = FastlaneCore::CommandExecutor.method(:which)
FastlaneCore::CommandExecutor.define_singleton_method(:which) { |_| nil }
try_beta("beta stops without Expo's tool", folder, "npm install -g eas-cli", [])
FastlaneCore::CommandExecutor.define_singleton_method(:which) { |name| name == "eas" ? "/bin/eas" : which.call(name) }
try_beta("beta stops without an App Store Connect record", folder, "Create the app", [], no_record: true)
try_beta("beta stops when the version is already released", folder, "already in the App Store", [], live: Live.new("1.0.0"))
try_beta("beta creates the Expo project, then stops for its ID", folder, "easProjectId", ["init"], project: "")
try_beta("beta stops when the project's checks fail", folder, "checks failed", ["verify"], verify_fails: true)
try_beta("beta says when Expo stops", folder, "Expo stopped", %w[verify build], expo_fails: true)
try_beta("beta tidies eas.json when interrupted", folder, "interrupted", %w[verify build], expo_fails: :interrupted)
try_beta("beta stops when the app declares push it doesn't use", folder, "enableRemoteNotifications", ["verify"], declares_push: true)
ids = %w[com.example.app com.example.app.ExpoWidgetsTarget]
try_beta("beta stops when the widget has no App Group", folder, "register com.example.app.ExpoWidgetsTarget,", [], group: "group.com.example.app", grouped: ids.first(1))
try_beta("beta builds a widget whose App Group is on", folder, nil, %w[verify build], group: "group.com.example.app", grouped: ids)
try_beta("beta checks, then sends the build to Expo", folder, nil, %w[verify build])
program, flag, rules = $expo[:command]
blocked = [program, flag] == ["/usr/bin/sandbox-exec", "-p"] && ["/usr/bin/security", "/usr/bin/codesign", "#{Dir.home}/Library/Keychains", "com.apple.SecurityServer", "com.apple.securityd.xpc"].all? { |part| rules.include?(part) }
local = File.read(File.join(folder, "fastlane/Fastfile")).match?(/--local|xcodebuild|build_app|\bgym\b|\bmatch\(|get_certificates|allowProvisioning/)
$failed ||= !blocked || local
puts "RESULT #{blocked && !local ? 'PASS' : 'FAIL'} beta blocks the Keychain and signs nothing here"
right = $expo[:env].values.none? { |value| value.to_s.empty? } && $expo[:options][:chdir] == ".." && $expo[:command].last(7) == %w[build --platform ios --profile production --auto-submit --no-wait] &&
  $expo[:settings] == { "ascAppId" => "42", "ascApiKeyPath" => "/keys/fake.p8", "ascApiKeyId" => "fake", "ascApiKeyIssuerId" => "fake" }
$failed ||= !right
right &&= $expo[:push] == false # Or Expo asks for an Apple ID.
$failed ||= !right
puts "RESULT #{right ? 'PASS' : 'FAIL'} beta gives Expo the key and the app's record"

$steps = []
Dir.chdir(copy_app(folder, {})) { |copy| FastFile.new("#{copy}/fastlane/Fastfile").runner.execute(:shots) }
$failed ||= $steps != ["shots.swift"]
puts "RESULT #{$steps == ["shots.swift"] ? 'PASS' : 'FAIL'} shots makes the pictures"

# The page lane uploads the store text. It runs in a copy of the app with its own text, so an app without any can be tested.
Net::HTTP.define_singleton_method(:get_response) { |uri| $dead == uri.path ? Net::HTTPNotFound.new("1.1", "404", "") : Net::HTTPOK.new("1.1", "200", "") }
def try_page(name, folder, stops, text: { "description" => "Good" }, site: "https://example.com", dead: nil, live: nil, answer: true, picture: false)
  $config, $live, $answer, $dead, $page = ["1.0.0"], live, answer, dead, nil
  sent, $sent = $sent, nil
  copy = copy_app(folder, siteUrl: site)
  text.each { |file, words| File.write("#{copy}/fastlane/metadata/en-US/#{file}.txt", words) }
  FileUtils.touch("#{copy}/fastlane/screenshots/en-US/1.png") if picture
  KEYS.each { |k| ENV[k] = "fake" }
  error = begin
    Dir.chdir(copy) { FastFile.new("#{copy}/fastlane/Fastfile").runner.execute(:page) }
    nil
  rescue StandardError => e
    e.message
  end
  $page, $sent = $sent, sent
  ok = stops ? error.to_s.include?(stops) && $page.nil? : error.nil? && !$page.nil? && yield($page)
  $failed ||= !ok
  puts "RESULT #{ok ? 'PASS' : 'FAIL'} #{name}#{" (#{error.inspect})" unless ok}"
end

try_page("page stops without any text", folder, "Put the store text", text: {})
try_page("page stops when a text is too long", folder, "Apple allows 30", text: { "subtitle" => "é" * 31 })
try_page("page stops at a blank to fill in", folder, "[App name]", text: { "description" => "Get [App name] now" })
try_page("page stops when the support page is missing", folder, "/support doesn't open", dead: "/support")
try_page("page stops when the version is already released", folder, "already in the App Store", live: Live.new("1.0.0"))
try_page("page sends nothing when you answer no", folder, "Nothing was sent", answer: false)
try_page("page sends the text and links, and submits nothing", folder, nil, text: { "subtitle" => "é" * 30 }) do |o|
  o[:submit_for_review] == false && o[:skip_binary_upload] && o[:skip_screenshots] && !o[:overwrite_screenshots] && o[:app_version] == "1.0.0" &&
    o[:support_url] == { "default" => "https://example.com/support" } && o[:privacy_url] == { "default" => "https://example.com/privacy" }
end
try_page("page replaces the pictures when there are some", folder, nil, picture: true) { |o| !o[:skip_screenshots] && o[:overwrite_screenshots] }
try_page("page leaves the links alone without a website", folder, nil, site: "") { |o| o[:support_url].nil? && o[:privacy_url].nil? }
$asked = asked

want = { app_version: "1.1.0", build_number: "7", release_notes: { "default" => "It’s faster" }, submit_for_review: true, automatic_release: false, precheck_include_in_app_purchases: false }
wrong = want.reject { |key, value| $sent && $sent[key] == value }
wrong[:metadata_path] = "must be empty" unless $sent && Dir.exist?($sent[:metadata_path].to_s) && Dir.empty?($sent[:metadata_path]) # Or the store text would change too.
$failed ||= wrong.any?
puts "RESULT #{wrong.empty? ? 'PASS' : 'FAIL'} the right options are sent #{wrong.keys.join(', ')}"
puts "RESULT app: #{$asked}"
exit($failed ? 1 : 0)
