<?php
declare(strict_types=1);
namespace MyScoutee;
function cardPageOffset(int $page, int $size): int
{
    if ($page < 0 || $page > 1000 || $size < 1 || $size > 50) {
        reject(400);
    }
    return $page * $size;
}

function cardPage(array $user, string $query, callable $find, callable $count): array
{
    if (text($user, "userId") === "") {
        reject(401);
    }
    $params = \GuzzleHttp\Psr7\Query::parse($query);
    $number = static function ($value, int $default): int {
        $first = is_array($value) ? $value[0] : $value;
        return integer(trim($first ?? ""), $default);
    };
    $page = $number($params["page"] ?? null, 0);
    $size = $number($params["pageSize"] ?? null, 12);
    $offset = cardPageOffset($page, $size);
    $items = [];
    try {
        foreach ($find([], ["sort" => ["_id" => 1], "skip" => $offset, "limit" => $size]) as $row) {
            $item = ["id" => (string) $row["_id"]];
            foreach (["title", "description", "imageUrl", "palette", "dateIso", "endDateIso"] as $field) {
                $value = $row[$field] ?? null;
                if ($value !== null && !is_string($value)) {
                    reject(503);
                }
                $item[$field] = $value;
            }
            $items[] = $item;
        }
        $total = count($items) < $size && ($items || !$offset) ? $offset + count($items) : $count();
    } catch (\MongoDB\Driver\Exception\Exception | \MongoDB\Exception\Exception) {
        reject(503);
    }
    return ["items" => $items, "total" => $total];
}

function cards(Server $app): void
{
    $app->route("GET", "/showcase/cards", function (Context $ctx) {
        $user = identify($ctx);
        $cards = $ctx->db->sampleCards;
        return cardPage($user, $ctx->request->queryString(), $cards->find(...), $cards->countDocuments(...));
    });
}
