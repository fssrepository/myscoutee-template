package main

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/fssrepository/myscoutee-base/server/go/common/bootstrap"
	mongoconfig "github.com/fssrepository/myscoutee-base/server/go/common/config/mongo"
	"github.com/fssrepository/myscoutee-base/server/go/common/redis"
	"go.mongodb.org/mongo-driver/v2/bson"
	"go.mongodb.org/mongo-driver/v2/event"
	"go.mongodb.org/mongo-driver/v2/mongo"
	"go.mongodb.org/mongo-driver/v2/mongo/options"
	"go.mongodb.org/mongo-driver/v2/x/mongo/driver/drivertest"
)

func emptyBatch(name string) bson.D {
	return bson.D{{Key: "ok", Value: 1}, {Key: "cursor", Value: bson.M{"id": int64(0), "ns": "test." + name, "firstBatch": bson.A{}}}}
}

func testDatabase(t *testing.T, monitor *event.CommandMonitor, replies ...bson.D) bootstrap.Databases {
	t.Helper()
	opts := options.Client().SetRetryReads(false).SetRetryWrites(false).SetMonitor(monitor)
	opts.Deployment = drivertest.NewMockDeployment(replies...)
	client, err := mongo.Connect(opts)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { client.Disconnect(context.Background()) })
	db := client.Database("test")
	// Route construction starts a chat reader. Keep its pool closed throughout.
	streams := redis.New("127.0.0.1:0")
	if err := streams.Close(); err != nil {
		t.Fatal(err)
	}
	return bootstrap.Databases{Redis: streams, Real: db, Demo: db, Changes: map[*mongo.Database]*mongoconfig.Changes{db: {}}}
}

func TestInitializeDatabaseRequiresChatAccessRuleAndMediaIndexes(t *testing.T) {
	ok := bson.D{{Key: "ok", Value: 1}}
	replies := []bson.D{ok, ok, emptyBatch("notificationRuleConfigs"), ok}
	for i := 0; i <= len(replies); i++ {
		db := testDatabase(t, nil, replies[:i]...)
		if err := initializeDatabase(t.Context(), http.NewServeMux(), db); (err == nil) != (i == len(replies)) {
			t.Fatalf("after %d replies: %v", i, err)
		}
	}
}

func TestTemplateRoutes(t *testing.T) {
	t.Setenv("FIREBASE_ENABLED", "false")
	t.Setenv("MEMBER_USER", "")
	t.Setenv("MYSCOUTEE_VERSION", "test")
	t.Setenv("OPERATOR_UPDATE_ENABLED", "false")
	t.Setenv("OPERATOR_UPDATE_MONITOR_ENABLED", "false")
	for _, tc := range []struct {
		name, limit, timeout      string
		bundles, indexes, success bool
	}{
		{"translations unavailable", "-1", "", false, false, false},
		{"invalid session limit", "0", "", true, false, false},
		{"missing media index", "-1", "", true, false, false},
		{"invalid update timeout", "-1", "0s", true, true, false},
		{"registered", "-1", "", true, true, true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Setenv("AUTH_MAX_ACTIVE_SESSIONS", tc.limit)
			t.Setenv("OPERATOR_UPDATE_DOWNLOAD_TIMEOUT", tc.timeout)
			ctx, cancel := context.WithCancel(t.Context())
			defer cancel()
			var replies []bson.D
			if tc.bundles {
				replies = []bson.D{emptyBatch("i18n_bundles"), emptyBatch("i18n_messages"), emptyBatch("deploymentConfigurations"), emptyBatch("appSettings")}
			}
			if tc.indexes {
				replies = append(replies, bson.D{{Key: "ok", Value: 1}})
			}
			// Stop workers when their final startup index is acknowledged.
			monitor := &event.CommandMonitor{Succeeded: func(_ context.Context, e *event.CommandSucceededEvent) {
				if e.CommandName == "createIndexes" {
					cancel()
				}
			}}
			replies = append(replies, bson.D{{Key: "ok", Value: 0}, {Key: "code", Value: 2}, {Key: "errmsg", Value: "unavailable"}})
			db := testDatabase(t, monitor, replies...)
			mux := http.NewServeMux()
			err := accountRoutes(ctx, mux, db)
			if tc.timeout != "" && (err == nil || !strings.Contains(err.Error(), "OPERATOR_UPDATE_DOWNLOAD_TIMEOUT")) {
				t.Fatal("unexpected startup failure", err)
			}
			if (err == nil) != tc.success {
				t.Fatalf("registration error: %v", err)
			}
			for _, route := range []struct{ method, path string }{
				{"GET", "/showcase/cards"}, {"POST", "/auth/me/realtime/long-poll"}, {"GET", "/operator/updates"},
			} {
				_, pattern := mux.Handler(httptest.NewRequest(route.method, route.path, nil))
				if (pattern != "") != tc.success {
					t.Errorf("%s matched %q", route.path, pattern)
				}
			}
			if tc.success {
				for _, route := range []struct{ method, path string }{
					{"GET", "/navigator/contacts/chat-access"},
					{"PUT", "/navigator/contacts/peer/chat-access"},
				} {
					w := httptest.NewRecorder()
					mux.ServeHTTP(w, httptest.NewRequest(route.method, route.path, nil))
					if w.Code != http.StatusUnauthorized {
						t.Errorf("anonymous %s %s returned %d", route.method, route.path, w.Code)
					}
				}
				if _, pattern := mux.Handler(httptest.NewRequest("GET", "/navigator/contacts", nil)); pattern != "" {
					t.Fatal("product address book registered in Template")
				}
				w := httptest.NewRecorder()
				mux.ServeHTTP(w, httptest.NewRequest("GET", "/showcase/cards", nil))
				if w.Code != 401 {
					t.Fatalf("anonymous showcase access returned %d", w.Code)
				}
				if _, pattern := mux.Handler(httptest.NewRequest("GET", "/payment-methods", nil)); pattern != "" {
					t.Fatal("product payments registered in Template")
				}
			}
		})
	}
}

func TestTemplateStartup(t *testing.T) {
	previousRun, previousFailure := runServer, startupFailure
	t.Cleanup(func() { runServer, startupFailure = previousRun, previousFailure })
	failure := errors.New("database unavailable")
	for _, result := range []error{nil, failure} {
		calls := 0
		runServer = func(apk string, steps ...bootstrap.Register) error {
			calls++
			if apk != "0" || len(steps) != 5 {
				t.Fatalf("unexpected template startup %s with %d steps", apk, len(steps))
			}
			for _, step := range steps {
				if step == nil {
					t.Fatal("missing startup step")
				}
			}
			return result
		}
		failed := false
		startupFailure = func(args ...any) {
			if len(args) != 1 || args[0] != failure {
				t.Fatal("startup error not forwarded")
			}
			failed = true
		}
		main()
		if calls != 1 || failed != (result != nil) {
			t.Fatalf("startup calls=%d failed=%t", calls, failed)
		}
	}
}
