<?php
declare(strict_types=1);
namespace MyScoutee;

require __DIR__ . "/../../vendor/autoload.php";
require __DIR__ . "/../../base/common/bootstrap.php";
require __DIR__ . "/../../app/php/domain/showcase/cards.php";

function testCardQueryBounds(): void
{
    foreach ([[-1, 12], [1001, 12], [0, 0], [0, 51]] as [$page, $size]) {
        try {
            cardPageOffset($page, $size);
            throw new \RuntimeException("Expected HTTP 400 for page $page and size $size");
        } catch (Rejected $error) {
            if ($error->getCode() !== 400) {
                throw $error;
            }
        }
    }
    if (cardPageOffset(0, 1) !== 0 || cardPageOffset(1000, 50) !== 50000) {
        throw new \RuntimeException("Incorrect offset at a valid page boundary");
    }
}

testCardQueryBounds();
echo "PASS testCardQueryBounds\n";

function expectCardRejection(int $status, callable $read): void
{
    try {
        $read();
    } catch (Rejected $error) {
        if ($error->getCode() === $status) {
            return;
        }
        throw $error;
    }
    throw new \RuntimeException("Expected HTTP $status");
}

$member = ["userId" => "member"];
$unexpected = static fn() => throw new \RuntimeException("Unexpected database read");
expectCardRejection(401, fn() => cardPage(["userId" => " "], "page=bad", $unexpected, $unexpected));
foreach (["page=-1", "page=1.5", "pageSize=4294967297", "pageSize=0"] as $query) {
    expectCardRejection(400, fn() => cardPage($member, $query, $unexpected, $unexpected));
}
echo "PASS invalid card requests do not read data\n";

$row = ["_id" => "a", "title" => " Third ", "private" => true, "description" => null];
$expected = ["id" => "a", "title" => " Third ", "description" => null, "imageUrl" => null,
    "palette" => null, "dateIso" => null, "endDateIso" => null];
foreach ([
    ["", 0, 12, [], 0, false],
    ["page&page=3&pageSize", 0, 12, [], 0, false],
    ["page=%20&pageSize=%20", 0, 12, [], 0, false],
    ["page=1&page=4&pageSize=2", 2, 2, [$row], 3, false],
    ["page=1&pageSize=1", 1, 1, [$row], 10, true],
    ["page=1000&pageSize=50", 50000, 50, [], 7, true],
] as [$query, $skip, $limit, $rows, $total, $count]) {
    $reads = [];
    $find = static function ($filter, $options) use (&$reads, $rows) {
        $reads[] = [$filter, $options];
        return $rows;
    };
    $counter = static function () use (&$reads, $total) {
        $reads[] = "count";
        return $total;
    };
    $result = cardPage($member, $query, $find, $counter);
    $commands = [[[], ["sort" => ["_id" => 1], "skip" => $skip, "limit" => $limit]]];
    if ($count) {
        $commands[] = "count";
    }
    if ($reads !== $commands || $result !== ["items" => $rows ? [$expected] : [], "total" => $total]) {
        throw new \RuntimeException("Unexpected card page or database commands for $query");
    }
}
echo "PASS requested page and selective counts\n";

$failure = static fn() => throw new \MongoDB\Driver\Exception\RuntimeException("read");
expectCardRejection(503, fn() => cardPage($member, "", $failure, $unexpected));
expectCardRejection(503, fn() => cardPage($member, "pageSize=1", fn() => [$row], $failure));
expectCardRejection(503, fn() => cardPage($member, "", fn() => [["_id" => "a", "title" => []]], $unexpected));
$brokenCursor = static function () use ($row) {
    yield $row;
    throw new \MongoDB\Exception\RuntimeException("cursor failed");
};
expectCardRejection(503, fn() => cardPage($member, "", $brokenCursor, $unexpected));
$libraryFailure = static fn() => throw new \MongoDB\Exception\InvalidArgumentException("count");
expectCardRejection(503, fn() => cardPage($member, "page=1", fn() => [], $libraryFailure));
$unexpectedFailure = new \RuntimeException("not a database error");
try {
    cardPage($member, "", static fn() => throw $unexpectedFailure, $unexpected);
    throw new \RuntimeException("Unexpected failure was ignored");
} catch (\RuntimeException $error) {
    if ($error !== $unexpectedFailure) {
        throw $error;
    }
}
echo "PASS no partial data on read failure\n";
