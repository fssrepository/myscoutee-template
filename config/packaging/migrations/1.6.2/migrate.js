{
// Only move or retire fields that still match the original guide.
const directory = process.env.MYSCOUTEE_MIGRATION_SEED_DIRECTORY;
const fields = JSON.parse(require('fs').readFileSync(directory + '/guide-fields.json', 'utf8'));
db.helpCenterGuideFields.bulkWrite(fields.map(({previous, next}) => {
    if (!next) return {deleteOne: {filter: previous}};
    if (previous) return {updateOne: {filter: previous, update: {$set: {order: next.order}}}};
    return {updateOne: {filter: {screenKey: next.screenKey, id: next.id}, update: {$setOnInsert: next}, upsert: true}};
}));
}

{
const names = db.getCollectionNames();
if (names.includes('contactChatAccess')) {
    if (names.includes('chatAccess') && db.chatAccess.findOne()) {
        if (db.contactChatAccess.findOne()) throw new Error('Both chat access collections contain data. Check the upgrade before continuing.');
        db.contactChatAccess.drop();
    } else {
        db.contactChatAccess.renameCollection('chatAccess', names.includes('chatAccess'));
    }
}
db.chatAccess.createIndex({leftUserId: 1});
db.chatAccess.createIndex({rightUserId: 1});
// Match the active chat list, including rooms created before archivedAtIso existed.
db.chats.createIndex({ownerUserId: 1, dateIso: -1, id: 1},
    {name: 'chat_active_owner_date_id', partialFilterExpression: {archivedAtIso: null}});
// The full owner/date/id index already covers the shorter owner/date prefix.
if (db.chats.getIndexes().some(index => index.name === 'chat_owner_date')) {
    db.chats.dropIndex('chat_owner_date');
}
}

{
// Split the old host marker from visibility. Keep lifecycle and workspace
// fields intact. Each document is converted atomically, including on retry.
const host = 'host only';
const legacy = {$or: [{status: 'H'}, {profileStatus: host}, {previousProfileStatus: host}]};
db.users.updateMany(legacy, [
    {$set: {
        profileStatus: {$cond: [
            {$in: [{$ifNull: ['$profileStatus', host]}, [host, '']]},
            {$switch: {
                branches: Object.entries({B: 'blocked', D: 'deleted', I: 'inactive', F: 'friends only'})
                    .map(([code, value]) => ({case: {$eq: ['$status', code]}, then: value})),
                default: 'public'
            }},
            '$profileStatus'
        ]},
        previousProfileStatus: {$cond: [{$eq: ['$previousProfileStatus', host]}, 'public', '$previousProfileStatus']}
    }},
    {$set: {status: {$cond: [
        {$eq: ['$status', 'H']},
        {$switch: {
            branches: Object.entries({blocked: 'B', deleted: 'D', inactive: 'I', 'friends only': 'F'})
                .map(([value, code]) => ({case: {$eq: ['$profileStatus', value]}, then: code})),
            default: 'A'
        }},
        '$status'
    ]}}}
]);
if (db.users.findOne(legacy)) throw new Error('Profile visibility migration did not complete.');
}
