package main

import (
	"context"
	"github.com/fssrepository/myscoutee-base/server/go/common/bootstrap"
	"github.com/fssrepository/myscoutee-base/server/go/domain/accounts/api"
	accounts "github.com/fssrepository/myscoutee-base/server/go/domain/accounts/controller"
	accountservice "github.com/fssrepository/myscoutee-base/server/go/domain/accounts/service"
	contracts "github.com/fssrepository/myscoutee-base/server/go/domain/accounts/transport"
	chat "github.com/fssrepository/myscoutee-base/server/go/domain/chat/config"
	devices "github.com/fssrepository/myscoutee-base/server/go/domain/chat/controller"
	chats "github.com/fssrepository/myscoutee-base/server/go/domain/chat/service"
	chatapi "github.com/fssrepository/myscoutee-base/server/go/domain/chat/transport"
	email "github.com/fssrepository/myscoutee-base/server/go/domain/email/controller"
	localization "github.com/fssrepository/myscoutee-base/server/go/domain/localization/controller"
	translations "github.com/fssrepository/myscoutee-base/server/go/domain/localization/transport"
	indexes "github.com/fssrepository/myscoutee-base/server/go/domain/notifications/config"
	notifications "github.com/fssrepository/myscoutee-base/server/go/domain/notifications/controller"
	jobs "github.com/fssrepository/myscoutee-base/server/go/domain/notifications/service"
	notificationapi "github.com/fssrepository/myscoutee-base/server/go/domain/notifications/transport"
	"go.mongodb.org/mongo-driver/v2/mongo"
	"net/http"
)

const defaultAPK = "0"

func (a *assembly) register(ctx context.Context, mux *http.ServeMux, db bootstrap.Databases) error {
	if err := db.Across(func(database *mongo.Database) error {
		if err := indexes.EnsureRules(ctx, database); err != nil {
			return err
		}
		return chat.EnsureMediaIndexes(ctx, database)
	}); err != nil {
		return err
	}
	labels, err := localization.RegisterWithCaches(ctx, mux, db)
	if err != nil {
		return err
	}
	if err := translations.Register(mux, db, labels); err != nil {
		return err
	}
	auth, err := accounts.NewAuth(ctx, db, labels)
	if err != nil {
		return err
	}
	email.Register(mux, auth, db, labels)
	if err := chatapi.RegisterPrivacy(mux, db); err != nil {
		return err
	}
	if err := notificationapi.RegisterPrivacy(mux, db); err != nil {
		return err
	}
	deviceClient, err := contracts.AccountDevices.Client()
	if err != nil {
		return err
	}
	devices.RegisterDevicesWithOwner(mux, auth, func(a accountservice.Accounts) api.AccountDevices {
		return contracts.RemoteDevices{Remote: deviceClient.For(a.Demo)}
	})
	client, err := contracts.AccountNotifications.Client()
	if err != nil {
		return err
	}
	auth.Notifications.InboxAccounts = func(demo bool) api.DeliveryAccounts { return contracts.RemoteNotifications{Remote: client.For(demo)} }
	state := devices.RegisterChats(ctx, mux, auth, db.Redis, chats.Presentation{})
	notifications.StartDelivery(db, jobs.ScheduledJobs(db, false), auth, state.Connected)
	notifications.RegisterWithAccounts(mux, auth, false, auth.Notifications.InboxAccounts)
	return nil
}
