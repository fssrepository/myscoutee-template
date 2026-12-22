# Standalone web build, optionally packaged into the same Android app.
export FRONTEND_FRAMEWORK
.PHONY: web android huawei ios mobile-deps
web:
	@set -eu; web=$${FRONTEND_FRAMEWORK:-angular}; \
	case "$$web" in angular|react) ;; *) echo "Invalid FRONTEND_FRAMEWORK" >&2; exit 1 ;; esac; \
	test -f "$$web/package.json" || { echo "Missing frontend/$$web/package.json" >&2; exit 1; }; \
	npm --prefix "$$web" ci --prefer-offline --no-audit --no-fund; \
	npm --prefix "$$web" run build:prod

mobile-deps: web
	npm --prefix mobile ci --prefer-offline --no-audit --no-fund

ios: mobile-deps
	npm --prefix mobile run ios -- local

android huawei: mobile-deps
	npm --prefix mobile run android -- $(if $(filter huawei,$@),-Pmobile.store=huawei) testLocalDebugUnitTest assembleLocalDebug
	npm --prefix mobile run verify:apk -- $(if $(filter huawei,$@),huawei,android/app)/build/outputs/apk/local/debug/app-local-debug.apk
