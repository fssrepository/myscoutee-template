<?php
declare(strict_types=1);

namespace Workerman;

// Capture the registered callbacks before Workerman opens listeners or launches workers.
final class Worker
{
    public static array $instances = [];
    public static int $runs = 0;
    public static string $pidFile, $statusFile, $logFile;
    public string $name;
    public int $count;
    public $onWorkerStart;

    public function __construct(public ?string $address = null)
    {
        self::$instances[] = $this;
    }
    public static function runAll(): void
    {
        self::$runs++;
    }
}

require __DIR__ . "/../../app/php/main.php";
if (Worker::$runs !== 1 || count(Worker::$instances) !== 2) {
    throw new \RuntimeException("Expected one HTTP worker and one job worker");
}
[$jobs, $http] = Worker::$instances;
$handlers = (new \ReflectionFunction($jobs->onWorkerStart))->getClosureUsedVariables()["handlers"];
$expected = ["account-purge", "notification-outbox", "integration-webhooks", "account-deletion-warning", "media-deletion"];
if (array_keys($handlers) !== $expected || !array_all($handlers, "is_callable")) {
    throw new \RuntimeException("Incorrect scheduled jobs");
}
$register = (new \ReflectionFunction($http->onWorkerStart))->getClosureUsedVariables()["register"];
$app = new \MyScoutee\Server();
final class StartupDatabase extends \MongoDB\Database {
    public $userSessionStates, $users, $appSettings, $sampleCards, $notificationRuleConfigs, $chatMessages;
    public array $indexes = [];
    public function createIndex($key, $options) { $this->indexes[] = $options["name"]; }
    public function listIndexes() { return []; }
    public function createIndexes($indexes) { array_push($this->indexes, ...array_column($indexes, "name")); }
    public function __construct()
    {
        $this->chatMessages = $this->notificationRuleConfigs = $this;
        $this->userSessionStates = new class {
            public function findOne($filter, $options) { return null; }
        };
        $this->users = new class {
            public function findOne($filter) { return $filter; }
        };
        $this->appSettings = new class {
            public function findOne($filter) { return []; }
        };
        $this->sampleCards = new class {
            public function find($filter, $options)
            {
                if ($filter !== [] || $options["skip"] !== 2 || $options["limit"] !== 2) {
                    throw new \RuntimeException("Wrong card query");
                }
                return [["_id" => "third"]];
            }
            public function countDocuments() { throw new \RuntimeException("Unexpected count"); }
        };
    }
}
$app->real = $app->demo = new StartupDatabase();
$register($app);
$expectedIndexes = ["notification_rule_group_key", "media_attachments_url", "media_attachments_previewUrl"];
if ($app->real->indexes !== $expectedIndexes) {
    throw new \RuntimeException("Shared startup indexes must run once");
}
$separate = new \MyScoutee\Server();
$separate->real = new StartupDatabase();
$separate->demo = new StartupDatabase();
$register($separate);
if ($separate->real->indexes !== $expectedIndexes || $separate->demo->indexes !== $expectedIndexes) {
    throw new \RuntimeException("Both databases need the same indexes");
}
$connection = new class extends Connection\TcpConnection {
    public $response;
    public function __construct() {}
    public function __destruct() {}
    public function send(mixed $sendBuffer, bool $raw = false): ?bool
    {
        $this->response = $sendBuffer;
        return true;
    }
};
foreach ([
    "GET /showcase/cards" => 401, "GET /navigator/chat-access" => 401,
    "PUT /navigator/chat-access/peer" => 401, "POST /auth/me/realtime/long-poll" => 401,
    "GET /operator/updates" => 401, "GET /navigator/contacts" => 404, "GET /payment-methods" => 404,
] as $route => $status) {
    $connection->response = null;
    $app->handle($connection, new Protocols\Http\Request("$route HTTP/1.1\r\nHost: local\r\n\r\n"));
    if ($connection->response->getStatusCode() !== $status) {
        throw new \RuntimeException("Unexpected status for $route, got " . $connection->response->getStatusCode());
    }
}
echo "PASS Template startup and routes\n";
$app->handle($connection, new Protocols\Http\Request(
    "GET /showcase/cards?sessionKind=demo&page=1&pageSize=2 HTTP/1.1\r\nHost: local\r\nX-Demo-User-Id: member\r\n\r\n"
));
$body = json_decode($connection->response->rawBody(), true);
if ($connection->response->getStatusCode() !== 200 || $body["items"][0]["id"] !== "third" || $body["total"] !== 3) {
    throw new \RuntimeException("Selected demo member could not read the requested card page");
}
echo "PASS selected demo member reads cards\n";
