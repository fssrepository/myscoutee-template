package controller

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/fssrepository/myscoutee-base/server/go/common/bootstrap"
	accounts "github.com/fssrepository/myscoutee-base/server/go/domain/accounts/service"
	"github.com/fssrepository/myscoutee-template/server/app/go/domain/showcase/service"
)

func Cards(w http.ResponseWriter, r *http.Request, a accounts.Accounts, p *accounts.Principal) {
	id, _ := p.User["userId"].(string)
	if strings.TrimSpace(id) == "" {
		w.WriteHeader(401)
		return
	}
	q := r.URL.Query()
	read := func(name string, fallback int64) int64 {
		value := strings.TrimSpace(q.Get(name))
		if value == "" {
			return fallback
		}
		parsed, err := strconv.ParseInt(value, 10, 32)
		if err != nil {
			return -1
		}
		return parsed
	}
	page, size := read("page", 0), read("pageSize", 12)
	result, status := service.Query(r.Context(), a.DB, page, size)
	if status != 200 {
		w.WriteHeader(status)
		return
	}
	bootstrap.JSON(w, 200, result)
}
