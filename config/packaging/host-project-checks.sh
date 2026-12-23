#!/usr/bin/env bash
# Only the selected template data is required beyond the common host checks.
project_smoke_dependencies() { :; }
project_smoke_seeds() {
  require_count "demo showcase cards" "$2" "sampleCards"
  require_count "demo personal chats" "$2" "chats"
}
project_smoke_http() {
  check_http_or_internal "public deployment configuration" "/api/deployment/configuration" '"firebaseMessagingConfigured"'
  local active_firebase
  active_firebase="$(mongo_count_root "${real_database}" deploymentConfigurations '{"_id":"deployment-configuration","firebase.active":true}')"
  case "$active_firebase" in
    0) ;;
    1) check_http_or_internal "active Firebase client" "/api/deployment/configuration/firebase-config" '"authDomain"' ;;
    *) fail "Cannot determine Firebase activation state" ;;
  esac
  check_http_or_internal "active explanation content" "/api/explanation/active?lang=en&contextKey=home" '"documentKind":"explanation"'
}
project_qualification_report() { :; }
