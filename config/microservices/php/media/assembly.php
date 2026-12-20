<?php
declare(strict_types=1);
namespace MyScoutee;

return [
    "modules" => [
        assets(...),
    ],
    "jobs" => ["media-deletion" => deleteBatch(...)],
];
