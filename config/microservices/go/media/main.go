package main

import (
	"context"
	"github.com/fssrepository/myscoutee-base/server/go/common/bootstrap"
	accounts "github.com/fssrepository/myscoutee-base/server/go/domain/accounts/controller"
	devices "github.com/fssrepository/myscoutee-base/server/go/domain/chat/controller"
	chats "github.com/fssrepository/myscoutee-base/server/go/domain/chat/service"
	media "github.com/fssrepository/myscoutee-base/server/go/domain/media/controller"
	storage "github.com/fssrepository/myscoutee-base/server/go/domain/media/service"
	jobs "github.com/fssrepository/myscoutee-base/server/go/domain/notifications/service"
	"net/http"
)

const defaultAPK = "0"

func (a *assembly) register(ctx context.Context, mux *http.ServeMux, db bootstrap.Databases) error {
	auth, err := accounts.NewAuth(ctx, db, nil)
	if err != nil {
		return err
	}
	state := devices.ClientState(auth, db.Redis, chats.Presentation{})
	store := media.Register(mux, auth, state, nil)
	_, err = storage.StartDeletionWorkers(ctx, jobs.ScheduledJobs(db, false), store, false)
	return err
}
