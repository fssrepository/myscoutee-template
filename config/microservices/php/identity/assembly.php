<?php
declare(strict_types=1);
namespace MyScoutee;
require __DIR__ . "/../showcase/cards.php";
require __DIR__ . "/../accounts/realtime.php";

return [
    "modules" => [
        configuration(...),
        tls(...),
        updates(...),
        emailSecrets(...),
        location(...),
        sessions(...),
        editor(...),
        lifecycle(...),
        realtime(...),
        clients(...),
        cards(...),
    ],
    "jobs" => [
        "account-purge" => purgeAccounts(...),
        "notification-outbox" => deliverNotifications(...),
        "integration-webhooks" => Events::deliver(...),
        "account-deletion-warning" => accountWarnings(...),
    ],
];
