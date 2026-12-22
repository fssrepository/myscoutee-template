package dto

import store "github.com/fssrepository/myscoutee-base/server/go/common/mongo"

type Card struct {
	ID          store.MongoID `bson:"_id" json:"id"`
	Title       *string       `bson:"title" json:"title"`
	Description *string       `bson:"description" json:"description"`
	ImageURL    *string       `bson:"imageUrl" json:"imageUrl"`
	Palette     *string       `bson:"palette" json:"palette"`
	DateISO     *string       `bson:"dateIso" json:"dateIso"`
	EndDateISO  *string       `bson:"endDateIso" json:"endDateIso"`
}

type Page struct {
	Items []Card `json:"items"`
	Total int64  `json:"total"`
}
