// Add only the indexes used by the new list queries. Keep previous indexes for rollback.
const fs = require('fs');
const directory = process.env.MYSCOUTEE_MIGRATION_SEED_DIRECTORY;
if (!directory) throw new Error('Missing pinned server list indexes.');
const catalog = JSON.parse(fs.readFileSync(directory + '/runtime-indexes.json', 'utf8'));
for (const {collection, key, options} of catalog.indexes) {
    db.getCollection(collection).createIndex(key, options);
}
