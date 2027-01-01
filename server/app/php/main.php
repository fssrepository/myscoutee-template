<?php
declare(strict_types=1);
namespace MyScoutee;
require __DIR__ . "/../../vendor/autoload.php";
require __DIR__ . "/../../base/common/modules.php";
require __DIR__ . "/domain/showcase/cards.php";

scheduleJobs([
    "account-purge" => purgeAccounts(...),
    "notification-outbox" => deliverNotifications(...),
    "integration-webhooks" => Events::deliver(...),
    "account-deletion-warning" => accountWarnings(...),
    "media-deletion" => deleteBatch(...),
]);
serve(function (Server $app) {
    foreach ($app->real === $app->demo ? [$app->real] : [$app->real, $app->demo] as $db) {
        ensureRuleIndex($db);
        ensureChatMediaIndexes($db);
    }
    configuration($app);
    tls($app);
    updates($app);
    emailSecrets($app);
    location($app);
    sessions($app);
    editor($app);
    lifecycle($app);
    realtime($app);
    clients($app);
    cards($app);
    localization($app);
    inbox($app);
    chats($app);
    messages($app);
    socket($app);
    devices($app);
    mail($app);
    documents($app);
    consents($app);
    assets($app);
});
