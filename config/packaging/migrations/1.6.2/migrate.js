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
