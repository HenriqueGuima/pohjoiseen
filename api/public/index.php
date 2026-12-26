<?php
declare(strict_types=1);

// Deployed to ~/public_html/pohjoiseen-api/; private code lives in ~/pohjoiseen-private/ (not web-reachable).
$private = getenv('POHJOISEEN_PRIVATE') ?: dirname(__DIR__, 2) . '/pohjoiseen-private';
foreach (['bootstrap', 'auth', 'account', 'admin', 'app_release', 'sync', 'reports'] as $f) {
    require "$private/$f.php";
}

$method = $_SERVER['REQUEST_METHOD'];
$base = PHP_SAPI === 'cli-server' ? '' : rtrim(dirname($_SERVER['SCRIPT_NAME']), '/'); // cli-server: tests
$path = '/' . trim(substr(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?: '', strlen($base)), '/');

if ($method === 'GET' && $path === '/health') {
    // app: the version phones are offered. Publishes a waiting release first, so the build workflow can check it.
    $app = null;
    try {
        $ok = db()->query('SELECT 1')->fetchColumn() == 1;
        auto_migrate();
        app_release_pending();
        $app = q('SELECT version FROM app_release WHERE id = 1')->fetchColumn() ?: null;
    } catch (Throwable $e) {
        error_log('[pohjoiseen] health: ' . $e->getMessage());
        $ok ??= false;
    }
    json_out($ok ? 200 : 503, ['ok' => $ok, 'app' => $app]);
}

try {
    auto_migrate();
    app_release_pending();
} catch (Throwable $e) {
    error_log('[pohjoiseen] after-deploy check: ' . $e->getMessage());
}

// Handlers authenticate themselves (login and signup are public, admin needs the admin token).
$routes = [
    'POST /admin/migrate' => 'admin_migrate',
    'POST /admin/set-user' => 'admin_set_user',
    'POST /auth/login' => 'auth_login',
    'POST /auth/signup' => 'auth_signup',
    'POST /auth/logout' => 'auth_logout',
    'GET /me' => 'me',
    'POST /me/name' => 'me_name',
    'POST /me/password' => 'me_password',
    'POST /me/signout-others' => 'me_signout_others',
    'POST /me/delete' => 'me_delete',
    'POST /sync' => 'sync',
    'POST /reports' => 'report_create',
    'GET /reports' => 'report_list',
    'POST /reports/clear' => 'report_clear',
    'GET /app/latest' => 'app_latest',
    'GET /app/apk-link' => 'app_apk_link',
    'GET /app/apk' => 'app_apk',
];
$handler = $routes["$method $path"] ?? throw new ApiError(404, 'not_found');
$handler();
