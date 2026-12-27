package controller

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	accounts "github.com/fssrepository/myscoutee-base/server/go/domain/accounts/service"
	"github.com/fssrepository/myscoutee-template/server/app/go/domain/showcase/dto"
	"go.mongodb.org/mongo-driver/v2/bson"
)

// Keep the Java SampleCardTest boundary at the HTTP entry, including parse errors.
// A nil database ensures rejected requests cannot read any cards.
func TestCardsRejectsInvalidRequestsBeforeReading(t *testing.T) {
	for _, tc := range []struct {
		name, user, query string
		status            int
	}{
		{"no selected profile", " ", "page=0", 401},
		{"negative page", "member", "page=-1", 400},
		{"too deep", "member", "page=1001", 400},
		{"zero page size", "member", "pageSize=0", 400},
		{"oversized page", "member", "pageSize=51", 400},
		{"malformed page", "member", "page=1.5", 400},
		{"overflowing size", "member", "pageSize=4294967297", 400},
	} {
		t.Run(tc.name, func(t *testing.T) {
			w := httptest.NewRecorder()
			r := httptest.NewRequest(http.MethodGet, "/showcase/cards?"+tc.query, nil)
			Cards(w, r, accounts.Accounts{}, &accounts.Principal{User: bson.M{"userId": tc.user}})
			if w.Code != tc.status || w.Body.Len() != 0 {
				t.Fatalf("got %d (%d response bytes), want %d with no data", w.Code, w.Body.Len(), tc.status)
			}
		})
	}
}

func TestSelectedMemberReadsRequestedCardPage(t *testing.T) {
	w := httptest.NewRecorder()
	r := httptest.NewRequest(http.MethodGet, "/showcase/cards?page=1&pageSize=2", nil)
	p := &accounts.Principal{User: bson.M{"userId": "member"}}
	calls := 0
	serveCards(w, r, p, func(page, size int64) (*dto.Page, int) {
		calls++
		if page != 1 || size != 2 {
			t.Fatalf("query(%d, %d), want query(1, 2)", page, size)
		}
		return &dto.Page{Items: []dto.Card{{Title: new("Third")}}, Total: 3}, 200
	})
	var result dto.Page
	if err := json.Unmarshal(w.Body.Bytes(), &result); err != nil {
		t.Fatal(err)
	}
	if calls != 1 || w.Code != http.StatusOK || result.Total != 3 || len(result.Items) != 1 || result.Items[0].Title == nil || *result.Items[0].Title != "Third" {
		t.Fatalf("got %d queries, HTTP %d, page %+v", calls, w.Code, result)
	}
}

func TestCardDefaultsAndServiceFailure(t *testing.T) {
	p := &accounts.Principal{User: bson.M{"userId": "member"}}
	for _, tc := range []struct {
		query      string
		page, size int64
	}{{"", 0, 12}, {"?page=%20&pageSize=%20", 0, 12}, {"?page=1000&pageSize=50", 1000, 50}} {
		w := httptest.NewRecorder()
		serveCards(w, httptest.NewRequest(http.MethodGet, "/showcase/cards"+tc.query, nil), p, func(page, size int64) (*dto.Page, int) {
			if page != tc.page || size != tc.size {
				t.Fatalf("page %d size %d", page, size)
			}
			return &dto.Page{Total: 10}, http.StatusServiceUnavailable
		})
		if w.Code != http.StatusServiceUnavailable || w.Body.Len() != 0 {
			t.Fatalf("unexpected response %d %q", w.Code, w.Body.String())
		}
	}
}
