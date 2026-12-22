-- One transition per room, including delivery order across HTTP workers.
-- All identity arguments come from the authenticated socket, never the frame.
local key, stream = KEYS[1], KEYS[2]
local demo, chat, session, user = ARGV[1], ARGV[2], ARGV[3], ARGV[4]
local moderator = ARGV[5] == 'true'
local request = cjson.decode(ARGV[6])
local action = request.action
local stored = redis.call('GET',key)
local room = stored and cjson.decode(stored)
local function validId(id)
    return type(id)=='string' and #id==36 and id:match('^[0-9a-f]+%-[0-9a-f]+%-[0-9a-f]+%-[0-9a-f]+%-[0-9a-f]+$')
           and id:sub(9,9)=='-' and id:sub(14,14)=='-' and id:sub(19,19)=='-' and id:sub(24,24)=='-'
end
local function index(id)
    if room then
        for i,p in ipairs(room.participants) do if p.sessionId==id then return i end end
    end
end
local function save()
    redis.call('SET',key,cjson.encode(room),'EX',7200)
end
local function publish(packet)
    local now=redis.call('TIME')
    redis.call('XADD',stream,'MINID','~',tostring((now[1]-30)*1000)..'-0','*','payload',cjson.encode(packet),'demo',demo)
    redis.call('EXPIRE',stream,45)
end
local function send(kind,to,except,sender,data)
    local targets = {}
    if to=='members' then
        for _,p in ipairs(room.participants) do targets[p.sessionId]=true end
    elseif to then
        targets[to]=true
    end
    local frame = {type='call',chatId=chat,kind=kind,callId=room.id,video=room.video,nodeId=room.node,
        epoch=room.epoch,senderSessionId=sender or cjson.null,data=data or cjson.null}
    if kind=='roster' then frame.participants=room.participants end
    local packet = {chatId=chat,frame=frame,except=except,targets=to and targets or nil}
    publish(packet)
end
local function roster()
    for _,p in ipairs(room.participants) do p.mutedByAdmin=room.muted[p.userId] or false end
    save()
    send('roster','members')
end
if action=='configuration' then
    -- Serialize configuration and any existing invitation with concurrent joins.
    publish({chatId=chat,targets={[session]=true},frame={type='call',chatId=chat,
        kind='configuration',nodes=request.nodes,available=request.available}})
    if room then send('invite',session) end
    return 1
end
if action~='disconnect' and (not validId(request.callId) or room and room.id~=request.callId) then return 0 end
local me=index(session)
if action=='join' then
    if not validId(request.clientId) or type(request.bundle)~='string' or #request.bundle>8192 or not request.bundle:match('^[A-Za-z0-9+/]+=*%s*$') or request.bundle:find('===') or request.bundle:find('%s') then return 0 end
    local created=not room
    if created then
        room={id=request.callId,node=request.nodeId,video=request.video==true,epoch=0,participants={},muted={}}
    end
    if room.node~=request.nodeId or not me and #room.participants>=16 then return 0 end
    for _,p in ipairs(room.participants) do
        if p.clientId==request.clientId and p.sessionId~=session then return 0 end
    end
    if me then
        local p=room.participants[me]
        if p.clientId~=request.clientId or p.bundle~=request.bundle or p.video~=(request.video==true) or p.moderator~=moderator then return 0 end
    else
        table.insert(room.participants,{sessionId=session,userId=user,bundle=request.bundle,clientId=request.clientId,video=request.video==true,moderator=moderator})
    end
    roster()
    if created then send('invite',nil,session,session) end
    return 1
end
if not room then return 0 end
if action=='decline' then send('declined','members',nil,session) return 1 end
if not me then return 0 end
local target=index(request.targetSessionId)
if action=='leave' or action=='disconnect' then
    table.remove(room.participants,me)
    if #room.participants==0 then
        redis.call('DEL',key)
        send('ended')
    else roster() end
elseif action=='mute' then
    if not moderator or not target or type(request.muted)~='boolean' or room.participants[target].userId==user then return 0 end
    room.muted[room.participants[target].userId]=request.muted
    roster()
elseif action=='signal' or action=='commit' then
    if type(request.data)~='string' or #request.data>49152 then return 0 end
    if action=='commit' then
        if me~=1 or request.epoch~=room.epoch then return 0 end
        room.epoch=room.epoch+1
        save()
        send('mls','members',session,session,request.data)
        send('committed',session)
    else
        if not target or target==me then return 0 end
        redis.call('EXPIRE',key,7200)
        send('signal','members',session,session,request.data)
    end
else return 0 end
return 1
