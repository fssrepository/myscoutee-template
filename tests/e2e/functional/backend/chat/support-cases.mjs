import assert from 'node:assert/strict';

export async function checkSupportCases(fixture, http) {
  const admin = fixture.adminId;
  const [member] = fixture.ids;
  const url = '/api/activities/chats/page';
  const headers = { 'X-App-Session-Kind': 'demo', 'X-Demo-User-Id': admin };
  const page = async filters => (await http.get(url, {
    headers, params: { userId: admin, contextFilter: 'service', adminServiceOnly: true, ...filters }
  })).data;
  try {
    await fixture.query(`(() => {
      const admin = ${JSON.stringify(admin)}, member = ${JSON.stringify(member)};
      db.users.updateOne({userId: admin}, {$set: {workspaceGroupId: admin}});
      const copy = (key, owner, status, day, group = admin) => ({
        _id: admin + key + owner, qaFixture: admin, id: admin + key, ownerUserId: owner,
        memberIds: [member], channelType: 'supportCase', supportBaseGroupId: group,
        supportCase: {status}, title: key, dateIso: '2026-03-0' + day + 'T12:00:00Z'
      });
      db.chats.insertMany([
        copy('one', admin, 'solved', 1), copy('one', member, 'pending', 5),
        copy('two', member, 'pending', 2), copy('three', member, 'pending', 3),
        copy('other', member, 'pending', 4, member)
      ]);
      return true;
    })()`);
    const first = await page({ supportCaseFilter: 'pending', limit: 1 });
    assert.equal(first.total, 2);
    assert.deepEqual(first.items.map(item => item.id), [admin + 'three']);
    assert.equal(first.nextCursor, '1');
    const last = await page({ supportCaseFilter: 'pending', cursor: first.nextCursor, limit: 2 });
    assert.deepEqual(last.items.map(item => item.id), [admin + 'two']);
    assert.equal(last.nextCursor, null);
    const solved = await page({ supportCaseFilter: 'solved' });
    assert.deepEqual(solved.items.map(item => item.id), [admin + 'one']);
    const range = await page({ rangeStartIso: '2026-03-02T13:00:00+01:00', sortDirection: 'asc' });
    assert.deepEqual(range.items.map(item => item.id), [admin + 'two', admin + 'three']);
    const personal = await page({ adminServiceOnly: false });
    assert.deepEqual(personal.items.map(item => item.id), [admin + 'one']);
  } finally {
    await fixture.query(`db.chats.deleteMany({qaFixture: ${JSON.stringify(admin)}})`);
  }
}
