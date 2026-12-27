package service

import (
	"context"
	"testing"

	"go.mongodb.org/mongo-driver/v2/bson"
	"go.mongodb.org/mongo-driver/v2/event"
	"go.mongodb.org/mongo-driver/v2/mongo"
	"go.mongodb.org/mongo-driver/v2/mongo/options"
	"go.mongodb.org/mongo-driver/v2/x/mongo/driver/drivertest"
)

func TestCardQueryBounds(t *testing.T) {
	for _, p := range [][2]int64{{-1, 1}, {1001, 1}, {0, 0}, {0, 51}} {
		if got, code := Query(t.Context(), nil, p[0], p[1]); code != 400 || got != nil {
			t.Fatalf("query %v = %+v, %d", p, got, code)
		}
	}
}

func TestCardQueryReadsOnlyTheRequestedPage(t *testing.T) {
	cursor := func(rows ...any) bson.D {
		return bson.D{{Key: "ok", Value: 1}, {Key: "cursor", Value: bson.M{"id": int64(0), "ns": "test.sampleCards", "firstBatch": append(bson.A{}, rows...)}}}
	}
	failed := bson.D{{Key: "ok", Value: 0}, {Key: "code", Value: 2}, {Key: "errmsg", Value: "query failed"}}
	card := bson.M{"_id": "a", "title": "First"}
	for _, tc := range []struct {
		name          string
		page, size    int64
		responses     []bson.D
		status, count int
		total         int64
	}{
		{"empty first", 0, 12, []bson.D{cursor()}, 200, 0, 0},
		{"short last", 2, 3, []bson.D{cursor(card)}, 200, 1, 7},
		{"full page", 1, 1, []bson.D{cursor(card), cursor(bson.M{"n": int64(10)})}, 200, 1, 10},
		{"past end", 1000, 50, []bson.D{cursor(), cursor(bson.M{"n": int64(7)})}, 200, 0, 7},
		{"query failure", 1, 2, []bson.D{failed}, 503, 0, 0},
		{"count failure", 1, 1, []bson.D{cursor(card), failed}, 503, 0, 0},
		{"invalid document", 0, 2, []bson.D{cursor(bson.M{"title": bson.M{}})}, 503, 0, 0},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var commands int
			opts := options.Client().SetRetryReads(false).SetRetryWrites(false).SetMonitor(&event.CommandMonitor{Started: func(_ context.Context, e *event.CommandStartedEvent) {
				if e.CommandName == "endSessions" {
					return
				}
				commands++
				if e.CommandName == "find" {
					var q struct {
						Find string
						Sort struct {
							ID int `bson:"_id"`
						}
						Skip, Limit int64
					}
					if err := bson.Unmarshal(e.Command, &q); err != nil || q.Find != "sampleCards" || q.Sort.ID != 1 || q.Skip != tc.page*tc.size || q.Limit != tc.size {
						t.Errorf("unexpected query %v, %v", q, err)
					}
				} else if e.CommandName != "aggregate" {
					t.Errorf("unexpected command %s", e.CommandName)
				}
			}})
			opts.Deployment = drivertest.NewMockDeployment(tc.responses...)
			c, err := mongo.Connect(opts)
			if err != nil {
				t.Fatal(err)
			}
			defer c.Disconnect(context.Background())
			got, code := Query(t.Context(), c.Database("test"), tc.page, tc.size)
			if code != tc.status || commands != len(tc.responses) {
				t.Fatalf("query status %d, commands %d", code, commands)
			}
			if code != 200 {
				if got != nil {
					t.Fatal("partial result after query failure")
				}
				return
			}
			if got.Total != tc.total || got.Items == nil || len(got.Items) != tc.count {
				t.Fatalf("unexpected page %+v", got)
			}
			if tc.count > 0 && (got.Items[0].Title == nil || *got.Items[0].Title != "First") {
				t.Fatal("missing card data")
			}
		})
	}
}
