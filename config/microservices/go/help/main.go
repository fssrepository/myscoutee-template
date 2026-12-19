package main

import (
	"context"
	"github.com/fssrepository/myscoutee-base/server/go/common/bootstrap"
	"github.com/fssrepository/myscoutee-base/server/go/domain/help/controller"
	"github.com/fssrepository/myscoutee-base/server/go/domain/help/transport"
	"net/http"
)

const defaultAPK = "0"

func (a *assembly) register(ctx context.Context, mux *http.ServeMux, db bootstrap.Databases) error {
	return transport.Register(ctx, mux, db, controller.Config{Languages: map[string]string{"en": "English", "hu": "Magyar"}})
}
