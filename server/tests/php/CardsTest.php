<?php
declare(strict_types=1);
namespace MyScoutee;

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
