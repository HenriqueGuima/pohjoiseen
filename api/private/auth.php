<?php
declare(strict_types=1);

const SESSION_DAYS = 90;
const MAX_FAILS_PER_USER = 5; // per 15 minutes
const MAX_FAILS_PER_IP = 20;

function bearer_token(): ?string
{
    // cPanel/FastCGI often moves the header; .htaccess copies it into HTTP_AUTHORIZATION.
    $h = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    return preg_match('/^Bearer ([a-f0-9]{64})$/', $h, $m) ? $m[1] : null;
}

/** The signed-in user {id, username, display_name}, or 401. Extends the session at most once a day. */
function require_user(): array
{
    $token = bearer_token() ?? throw new ApiError(401, 'unauthorized');
    $hash = hash('sha256', $token, true);
    $user = q('SELECT u.id, u.username, u.display_name FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ? AND s.expires_at > NOW()', [$hash])->fetch() ?: throw new ApiError(401, 'unauthorized');
    q('UPDATE sessions SET expires_at = NOW() + INTERVAL ' . SESSION_DAYS . ' DAY
        WHERE token_hash = ? AND expires_at < NOW() + INTERVAL ' . (SESSION_DAYS - 1) . ' DAY', [$hash]);
    $user['id'] = (int) $user['id'];
    return $user;
}

function auth_login(): never
{
    $b = body();
    $username = mb_strtolower(str_field($b, 'username', 1, 40));
    $password = $b['password'] ?? null;
    if (!is_string($password) || $password === '' || strlen($password) > 1024) {
        throw new ApiError(400, 'invalid_password');
    }
    $ip = substr($_SERVER['REMOTE_ADDR'] ?? '', 0, 45);
    $fails = q('SELECT COALESCE(SUM(username = ?), 0) AS by_user, COALESCE(SUM(ip = ?), 0) AS by_ip FROM login_failures
        WHERE failed_at > NOW() - INTERVAL 15 MINUTE', [$username, $ip])->fetch();
    if ($fails['by_user'] >= MAX_FAILS_PER_USER || $fails['by_ip'] >= MAX_FAILS_PER_IP) {
        throw new ApiError(429, 'too_many_attempts');
    }
    $user = q('SELECT id, username, display_name, password_hash FROM users WHERE username = ?', [$username])->fetch();
    // Verify against a dummy hash when the user doesn't exist, so timing doesn't reveal usernames.
    $hash = $user['password_hash'] ?? '$argon2id$v=19$m=65536,t=4,p=1$ZXFVcFBZLjhWQlo4c2pIQw$z3XvnuXcLk9L1cVu2TEnl0l9s3iZdUK7buO3OLwTPRA';
    if (!password_verify($password, $hash) || !$user) {
        q('INSERT INTO login_failures (username, ip) VALUES (?, ?)', [$username, $ip]);
        q('DELETE FROM login_failures WHERE failed_at < NOW() - INTERVAL 1 DAY');
        throw new ApiError(401, 'invalid_credentials');
    }
    q('DELETE FROM login_failures WHERE username = ?', [$username]);
    q('DELETE FROM sessions WHERE expires_at < NOW()');
    $token = bin2hex(random_bytes(32));
    q('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, NOW() + INTERVAL ' . SESSION_DAYS . ' DAY)',
        [hash('sha256', $token, true), $user['id']]);
    json_out(200, ['token' => $token, 'user' => ['username' => $user['username'], 'display_name' => $user['display_name']]]);
}

function auth_logout(): never
{
    require_user();
    q('DELETE FROM sessions WHERE token_hash = ?', [hash('sha256', bearer_token(), true)]);
    json_out(200, ['ok' => true]);
}

function me(): never
{
    json_out(200, ['user' => require_user()]);
}
