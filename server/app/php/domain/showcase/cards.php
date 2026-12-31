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

function cards(Server $app): void
{
    $app->route("GET", "/showcase/cards", function (Context $ctx) {
        identify($ctx);
        $page = integer($ctx->query["page"] ?? null, 0);
        $size = integer($ctx->query["pageSize"] ?? null, 12);
        $offset = cardPageOffset($page, $size);
        $cards = $ctx->db->sampleCards;
        $items = [];
        foreach ($cards->find([], ["sort" => ["_id" => 1], "skip" => $offset, "limit" => $size]) as $row) {
            $items[] =
                ["id" => (string) $row["_id"]] + strings($row, "title description imageUrl palette dateIso endDateIso");
        }
        $total = count($items) < $size && ($items || !$offset) ? $offset + count($items) : $cards->countDocuments();
        return ["items" => $items, "total" => $total];
    });
}
