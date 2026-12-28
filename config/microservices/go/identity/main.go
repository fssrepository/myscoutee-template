package main

import (
	"context"
	"github.com/fssrepository/myscoutee-base/server/go/common/bootstrap"
	accountconfig "github.com/fssrepository/myscoutee-base/server/go/domain/accounts/config"
	accounts "github.com/fssrepository/myscoutee-base/server/go/domain/accounts/controller"
	accountservice "github.com/fssrepository/myscoutee-base/server/go/domain/accounts/service"
	contracts "github.com/fssrepository/myscoutee-base/server/go/domain/accounts/transport"
	devices "github.com/fssrepository/myscoutee-base/server/go/domain/chat/controller"
	chats "github.com/fssrepository/myscoutee-base/server/go/domain/chat/service"
	integrations "github.com/fssrepository/myscoutee-base/server/go/domain/integrations/controller"
	localization "github.com/fssrepository/myscoutee-base/server/go/domain/localization/transport"
	storage "github.com/fssrepository/myscoutee-base/server/go/domain/media/service"
	jobs "github.com/fssrepository/myscoutee-base/server/go/domain/notifications/service"
	platform "github.com/fssrepository/myscoutee-base/server/go/domain/platform/controller"
	showcase "github.com/fssrepository/myscoutee-template/server/app/go/domain/showcase/controller"
	"net/http"
)

const defaultAPK = "0"

func (a *assembly) register(ctx context.Context, mux *http.ServeMux, db bootstrap.Databases) error {
	labels, err := localization.Caches(db)
	if err != nil {
		return err
	}
	auth, err := accounts.NewAuth(ctx, db, labels)
	if err != nil {
		return err
	}
	a.identity = auth
	if err := contracts.RegisterDeviceOwner(mux, db); err != nil {
		return err
	}
	if err := contracts.RegisterNotifications(mux, db); err != nil {
		return err
	}
	if err := contracts.RegisterConsents(mux, db); err != nil {
		return err
	}
	platform.RegisterConfiguration(mux, auth, nil, nil)
	platform.RegisterTLS(mux, auth, "/var/lib/myscoutee-template/tls")
	if err := platform.RegisterUpdates(ctx, mux, auth, "myscoutee-template"); err != nil {
		return err
	}
	integrationAPI := integrations.Config{}
	integrationAPI.Register(mux, auth, devices.ClientState(auth, db.Redis, chats.Presentation{}))
	registries := jobs.ScheduledJobs(db, false)
	for _, registry := range registries {
		chats.WatchContactAccess(db.Changes[registry.DB], jobs.Outbox{DB: registry.DB, Demo: registry.Demo, Firebase: auth.FirebaseEnabled(), Routing: auth.Notifications})
	}
	for _, worker := range integrationAPI.WebhookWorkers(auth, registries) {
		worker.Watch(db.Changes[worker.Registry.DB])
	}
	privacy, err := accountconfig.AccountPrivacy()
	if err != nil {
		return err
	}
	purge := accountservice.DeletedAccountPurge{Remote: privacy}
	if store := storage.NewObjectStore(); store != nil {
		purge.Store = store
	}
	purge.Start(ctx, registries)
	accountservice.DeletedAccountWarning{Purge: purge, Labels: labels}.Start(ctx, registries)
	mux.HandleFunc("GET /showcase/cards", auth.Require(showcase.Cards))
	mux.HandleFunc("POST /auth/me/realtime/long-poll", auth.Require(accounts.Realtime))
	auth.Register(mux, nil)
	auth.RegisterProfileWrites(mux, nil)
	auth.RegisterLifecycle(mux, nil)
	if err := (platform.Config{}).Register(ctx, mux, db); err != nil {
		return err
	}
	return (accounts.Config{}).Register(ctx, mux, db)
}
