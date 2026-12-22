-- One sorted set per room. A crashed process leaves only expiring socket IDs.
local key, command = KEYS[1], ARGV[1]
local now = tonumber(redis.call('TIME')[1])
redis.call('ZREMRANGEBYSCORE', key, '-inf', now)
if command == 'join' then
    redis.call('ZADD', key, now + 90, ARGV[2] .. ':' .. ARGV[3])
    return redis.call('EXPIRE', key, 100)
elseif command == 'leave' then
    return redis.call('ZREM', key, ARGV[2] .. ':' .. ARGV[3])
end
local seen = {}
for _, item in ipairs(redis.call('ZRANGE', key, 0, -1)) do
    seen[string.sub(item,1,-38)] = true
end
local offline = {}
for i=2,#ARGV do
    if not seen[ARGV[i]] then table.insert(offline, ARGV[i]) end
end
return offline
