# Read-only Apple metadata checks using the existing Homebrew Fastlane installation.
require 'dotenv'
require 'fastlane_core'
require 'fastlane/version'
require 'spaceship'
require 'precheck'

module Readiness
  def self.authenticate
    path = File.expand_path('~/.appstoreconnect/fastlane.env')
    abort 'UNVERIFIED: App Store Connect configuration unavailable.' unless File.file?(path)
    config = Dotenv.parse(path)
    id, issuer, file = %w[KEY_ID ISSUER_ID KEY_FILEPATH].map do |name|
      config["APP_STORE_CONNECT_API_KEY_#{name}"].to_s.strip
    end
    abort 'UNVERIFIED: incomplete API configuration.' if [id, issuer, file].any?(&:empty?)
    Spaceship::ConnectAPI.token = Spaceship::ConnectAPI::Token.create(
      key_id: id, issuer_id: issuer, filepath: File.expand_path(file)
    )
  end

  def self.check(bundle, version = nil)
    app = Spaceship::ConnectAPI::App.find(bundle)
    abort 'UNVERIFIED: no matching app.' unless app && app.bundle_id == bundle
    draft = app.get_edit_app_store_version(platform: 'IOS', includes: nil)
    abort 'UNVERIFIED: no editable iOS version.' unless draft
    puts "App #{app.id} | #{bundle} | iOS #{draft.version_string} | #{draft.app_version_state}"
    abort 'UNVERIFIED: different draft version.' if version && version != draft.version_string
    # Precheck reads the latest App Info. Guard against reading a different localization set.
    info = app.fetch_edit_app_info
    abort 'UNVERIFIED: latest App Info differs from the draft.' unless info && info.id == app.fetch_latest_app_info&.id
    Precheck.config = FastlaneCore::Configuration.create(Precheck::Options.available_options, {
      app_identifier: bundle, platform: 'ios', include_in_app_purchases: false,
      use_live: false, default_rule_level: :error
    })
    puts "Fastlane #{Fastlane::VERSION} | draft metadata only | purchases excluded"
    runner = Precheck::Runner.new
    result = runner.check_for_rule_violations(app: app, app_version: draft)
    if result.has_errors_or_warnings?
      [result.error_results, result.warning_results].each do |results|
        results.each_value do |issues|
          issues.each { |issue| warn "FAIL: #{issue.item.friendly_name} (#{issue.rule.key})" }
        end
      end
      exit 1
    end
    abort 'UNVERIFIED: some fields or rules were skipped.' if result.items_not_checked? || result.skipped_rules.any?
    puts 'PASS: Fastlane draft metadata precheck.'
  end
end

if $PROGRAM_NAME == __FILE__
  unless (1..2).cover?(ARGV.length) && ARGV[0].match?(/\A[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+\z/)
    abort 'Usage: precheck.rb BUNDLE_ID [EXACT_STORE_VERSION]'
  end
  # Run outside the project so Fastlane never loads a repository Appfile.
  Dir.chdir(__dir__) do
    Readiness.authenticate
    Readiness.check(*ARGV)
  rescue StandardError => e
    abort "UNVERIFIED: #{e.class} during App Store Connect precheck. Check Fastlane, connectivity and API access."
  end
end
