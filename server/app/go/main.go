package main

import (
	"context"
	"log"
	"net/http"

	"go.mongodb.org/mongo-driver/v2/mongo"

	"github.com/fssrepository/myscoutee-base/server/go/common/bootstrap"
	accounts "github.com/fssrepository/myscoutee-base/server/go/domain/accounts/controller"
	accountservice "github.com/fssrepository/myscoutee-base/server/go/domain/accounts/service"
	chat "github.com/fssrepository/myscoutee-base/server/go/domain/chat/config"
	devices "github.com/fssrepository/myscoutee-base/server/go/domain/chat/controller"
	chatrepo "github.com/fssrepository/myscoutee-base/server/go/domain/chat/repository"
	chats "github.com/fssrepository/myscoutee-base/server/go/domain/chat/service"
	email "github.com/fssrepository/myscoutee-base/server/go/domain/email/controller"
	help "github.com/fssrepository/myscoutee-base/server/go/domain/help/controller"
	integrations "github.com/fssrepository/myscoutee-base/server/go/domain/integrations/controller"
	localization "github.com/fssrepository/myscoutee-base/server/go/domain/localization/controller"
	media "github.com/fssrepository/myscoutee-base/server/go/domain/media/controller"
	storage "github.com/fssrepository/myscoutee-base/server/go/domain/media/service"
	indexes "github.com/fssrepository/myscoutee-base/server/go/domain/notifications/config"
	notifications "github.com/fssrepository/myscoutee-base/server/go/domain/notifications/controller"
	jobs "github.com/fssrepository/myscoutee-base/server/go/domain/notifications/service"
	platform "github.com/fssrepository/myscoutee-base/server/go/domain/platform/controller"
	showcase "github.com/fssrepository/myscoutee-template/server/app/go/domain/showcase/controller"
)

func initializeDatabase(ctx context.Context, _ *http.ServeMux, db bootstrap.Databases) error {
	return db.Across(func(database *mongo.Database) error {
		if err := chatrepo.EnsureContactAccessIndexes(ctx, database); err != nil {
			return err
		}
		if err := indexes.EnsureRules(ctx, database); err != nil {
			return err
		}
		return chat.EnsureMediaIndexes(ctx, database)
	})
}

func accountRoutes(ctx context.Context, mux *http.ServeMux, db bootstrap.Databases) error {
	labels, err := localization.RegisterWithCaches(ctx, mux, db)
	if err != nil {
		return err
	}
	auth, err := accounts.NewAuth(ctx, db, labels)
	if err != nil {
		return err
	}
	email.Register(mux, auth, db, labels)
	platform.RegisterConfiguration(mux, auth, nil, nil)
	platform.RegisterTLS(mux, auth, "/var/lib/myscoutee-template/tls")
	devices.RegisterDevices(mux, auth)
	chatState := devices.RegisterChats(ctx, mux, auth, db.Redis, chats.Presentation{})
	chatState.RegisterChatAccess(mux, auth, nil)
	integrationAPI := integrations.Config{DisableWebhooks: nil}
	integrationAPI.Register(mux, auth, chatState)
	registries := jobs.ScheduledJobs(db, false)
	for _, registry := range registries {
		chats.WatchContactAccess(db.Changes[registry.DB], jobs.Outbox{DB: registry.DB, Demo: registry.Demo, Firebase: auth.FirebaseEnabled(), Routing: auth.Notifications})
	}
	for _, worker := range integrationAPI.WebhookWorkers(auth, registries) {
		worker.Watch(db.Changes[worker.Registry.DB])
	}
	notifications.StartDelivery(db, registries, auth, chatState.Connected)
	store := media.Register(mux, auth, chatState, nil)
	if _, err := storage.StartDeletionWorkers(ctx, registries, store, false); err != nil {
		return err
	}
	purge := accountservice.DeletedAccountPurge{Store: store, Chat: chats.PurgeUserChatActivity}
	purge.Start(ctx, registries)
	accountservice.DeletedAccountWarning{Purge: purge, Labels: labels}.Start(ctx, registries)
	help.RegisterConsents(mux, auth)
	if err := platform.RegisterUpdates(ctx, mux, auth, "myscoutee-template"); err != nil {
		return err
	}
	notifications.Register(mux, auth, false)
	mux.HandleFunc("GET /showcase/cards", auth.Require(showcase.Cards))
	mux.HandleFunc("POST /auth/me/realtime/long-poll", auth.Require(accounts.Realtime))
	auth.Register(mux, nil)
	auth.RegisterProfileWrites(mux, nil)
	auth.RegisterLifecycle(mux, nil)
	return nil
}

var runServer = bootstrap.Run
var startupFailure = log.Fatal

func main() {
	documents := help.Config{Languages: map[string]string{"en": "English", "hu": "Magyar"}}
	if err := runServer("0", initializeDatabase, accountRoutes, documents.Register, platform.Config{}.Register, accounts.Config{}.Register); err != nil {
		startupFailure(err)
	}
}
