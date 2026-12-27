package service

import (
	"context"

	"go.mongodb.org/mongo-driver/v2/bson"
	"go.mongodb.org/mongo-driver/v2/mongo"
	"go.mongodb.org/mongo-driver/v2/mongo/options"

	store "github.com/fssrepository/myscoutee-base/server/go/common/mongo"
	"github.com/fssrepository/myscoutee-template/server/app/go/domain/showcase/dto"
)

func Query(ctx context.Context, db *mongo.Database, page, size int64) (*dto.Page, int) {
	if page < 0 || page > 1000 || size < 1 || size > 50 {
		return nil, 400
	}
	cards := db.Collection("sampleCards")
	items, err := store.Find[dto.Card](ctx, cards, bson.M{}, options.Find().SetSort(bson.D{{Key: "_id", Value: 1}}).SetSkip(page*size).SetLimit(size))
	if err != nil {
		return nil, 503
	}
	total, err := store.PageTotal(ctx, cards, bson.M{}, page*size, size, len(items))
	if err != nil {
		return nil, 503
	}
	// store.Find initializes an empty slice, including pages past the end.
	return &dto.Page{Items: items, Total: total}, 200
}
