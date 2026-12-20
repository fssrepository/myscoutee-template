<?php
declare(strict_types=1);
namespace MyScoutee;

return [
    "modules" => [
        localization(...),
        inbox(...),
        chats(...),
        messages(...),
        socket(...),
        devices(...),
        mail(...),
    ],
];
