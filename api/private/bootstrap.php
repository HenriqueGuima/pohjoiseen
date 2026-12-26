<?php
declare(strict_types=1);

// Errors go to the server log, never to the client.
ini_set('display_errors', '0');
error_reporting(E_ALL);

/** An expected failure with a status code and a short machine-readable error code. */
final class ApiError extends RuntimeException
{
    public function __construct(public readonly int $status, public readonly string $code_)
    {
        parent::__construct($code_);
    }
}

function json_out(int $status, array $body): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    exit;
}

function config(): array
{
    static $cfg = null;
    return $cfg ??= is_file(__DIR__ . '/config.php') ? require __DIR__ . '/config.php' : throw new RuntimeException('config.php missing');
}

function db(): PDO
{
    static $pdo = null;
    return $pdo ??= new PDO(config()['db_dsn'], config()['db_user'], config()['db_pass'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false, // real prepared statements
        PDO::MYSQL_ATTR_INIT_COMMAND => "SET time_zone = '+00:00'",
    ]);
}

/** Runs a prepared statement and returns it. */
function q(string $sql, array $params = []): PDOStatement
{
    $st = db()->prepare($sql);
    $st->execute($params);
    return $st;
}

/** Decoded JSON request body. */
function body(int $max = 65536): array
{
    $raw = (string) file_get_contents('php://input', false, null, 0, $max + 1);
    if (strlen($raw) > $max) {
        throw new ApiError(413, 'body_too_large');
    }
    $data = $raw === '' ? [] : json_decode($raw, true);
    return is_array($data) ? $data : throw new ApiError(400, 'invalid_json');
}

function str_field(array $b, string $key, int $min, int $max): string
{
    $v = $b[$key] ?? null;
    if (!is_string($v) || mb_strlen($v = trim($v)) < $min || mb_strlen($v) > $max || preg_match('/[\x00-\x1F\x7F]/u', $v)) {
        throw new ApiError(400, "invalid_$key");
    }
    return $v;
}

/** ~/pohjoiseen-data/<sub>, outside the web root, created when missing. */
function data_dir(string $sub): string
{
    $dir = dirname(__DIR__) . "/pohjoiseen-data/$sub";
    if (!is_dir($dir) && !mkdir($dir, 0700, true) && !is_dir($dir)) {
        throw new RuntimeException("cannot create $dir");
    }
    return $dir;
}

set_exception_handler(function (Throwable $e): void {
    if ($e instanceof ApiError) {
        json_out($e->status, ['error' => $e->code_]);
    }
    error_log('[pohjoiseen] ' . $e);
    json_out(500, ['error' => 'server_error']);
});
