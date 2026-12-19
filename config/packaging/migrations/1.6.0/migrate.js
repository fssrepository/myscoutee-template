{
// Read the exact release inputs before making any change. Both steps can be retried.
const fs = require('fs');
const directory = process.env.MYSCOUTEE_MIGRATION_SEED_DIRECTORY;
if (!directory) throw new Error('Missing 1.6.0 migration inputs.');
const {indexes} = JSON.parse(fs.readFileSync(directory + '/runtime-indexes.json', 'utf8'));
const messages = JSON.parse(fs.readFileSync(directory + '/server-i18n.json', 'utf8'));
for (const {collection, key, options} of indexes) {
    db.getCollection(collection).createIndex(key, options);
}
// Preserve operator text and insert new documents in the same BSON field order as mongoimport.
db.i18n_messages.bulkWrite(messages.map(row => ({
    updateOne: {
        filter: {key: row.key, lang: row.lang},
        update: [{$replaceWith: {$cond: [
            {$eq: [{$type: '$_id'}, 'missing']}, {$literal: row}, '$$ROOT'
        ]}}],
        upsert: true
    }
})));
}
