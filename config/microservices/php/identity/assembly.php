<?php
declare(strict_types=1);
namespace MyScoutee;
require __DIR__ . "/../showcase/cards.php";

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
