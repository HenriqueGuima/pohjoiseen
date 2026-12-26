<?php
declare(strict_types=1);

// Creating and managing an account. New accounts need a code from someone who already has one, so strangers
// who find the address can't sign up.

const INVITE_DAYS = 7;

/** A new password from the request: 12 characters or more. */
function new_password(array $b, string $key): string
{
    $pw = $b[$key] ?? null;
    if (!is_string($pw) || mb_strlen($pw) < 12 || strlen($pw) > 1024) {
        throw new ApiError(400, 'password_min_12_chars');
    }
    return $pw;
}

/** Checks the current password of the signed-in user, with the same limit on tries as signing in. */
function confirm_password(array $user, array $b): void
{
    throttle_check($user['username']);
    $pw = $b['password'] ?? null;
    $hash = q('SELECT password_hash FROM users WHERE id = ?', [$user['id']])->fetchColumn();
    if (!is_string($pw) || strlen($pw) > 1024 || !password_verify($pw, $hash)) {
        throttle_fail($user['username']);
        throw new ApiError(403, 'wrong_password');
    }
}

/** POST /auth/signup {code, username, display_name, password}: uses up the code and signs in. */
function auth_signup(): never
{
    $b = body();
    throttle_check('*signup');
    $code = strtoupper((string) preg_replace('/[^A-Za-z0-9]/', '', is_string($b['code'] ?? null) ? $b['code'] : ''));
    $username = mb_strtolower(str_field($b, 'username', 2, 40));
    if (!preg_match('/^[a-z0-9_.-]+$/', $username)) {
        throw new ApiError(400, 'invalid_username');
    }
    $display = str_field($b, 'display_name', 1, 60);
    $hash = password_hash(new_password($b, 'password'), PASSWORD_ARGON2ID);
    db()->beginTransaction();
    // Locked until commit, so one code can't make two accounts.
    if (!q('SELECT 1 FROM invites WHERE code_hash = ? AND expires_at > NOW() FOR UPDATE', [hash('sha256', $code, true)])->fetchColumn()) {
        db()->rollBack();
        throttle_fail('*signup');
        throw new ApiError(403, 'invalid_code');
    }
    try {
        q('INSERT INTO users (username, display_name, password_hash) VALUES (?, ?, ?)', [$username, $display, $hash]);
    } catch (PDOException $e) {
        db()->rollBack();
        throw ($e->errorInfo[1] ?? 0) === 1062 ? new ApiError(409, 'username_taken') : $e;
    }
    $id = (int) db()->lastInsertId();
    q('DELETE FROM invites WHERE code_hash = ?', [hash('sha256', $code, true)]);
    db()->commit();
    json_out(200, ['token' => session_create($id), 'user' => ['username' => $username, 'display_name' => $display]]);
}

/** POST /me/invites: a code for one new account, shown once. */
function invite_create(): never
{
    $user = require_user();
    q('DELETE FROM invites WHERE expires_at < NOW()');
    if ((int) q('SELECT COUNT(*) FROM invites WHERE created_by = ?', [$user['id']])->fetchColumn() >= 5) {
        throw new ApiError(429, 'too_many_invites');
    }
    $code = '';
    for ($i = 0; $i < 12; $i++) {
        $code .= 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[random_int(0, 31)]; // no 0/O or 1/I
    }
    q('INSERT INTO invites (code_hash, created_by, expires_at) VALUES (?, ?, NOW() + INTERVAL ' . INVITE_DAYS . ' DAY)', [hash('sha256', $code, true), $user['id']]);
    json_out(200, ['code' => implode('-', str_split($code, 4)), 'days' => INVITE_DAYS]);
}

/** POST /me/name {display_name} */
function me_name(): never
{
    $user = require_user();
    $name = str_field(body(), 'display_name', 1, 60);
    q('UPDATE users SET display_name = ? WHERE id = ?', [$name, $user['id']]);
    json_out(200, ['display_name' => $name]);
}

/** POST /me/password {password, new_password}: signs out every other device. */
function me_password(): never
{
    $user = require_user();
    $b = body();
    $new = new_password($b, 'new_password');
    confirm_password($user, $b);
    q('UPDATE users SET password_hash = ? WHERE id = ?', [password_hash($new, PASSWORD_ARGON2ID), $user['id']]);
    sessions_end_others($user['id']);
    json_out(200, ['ok' => true]);
}

/** POST /me/signout-others */
function me_signout_others(): never
{
    $user = require_user();
    json_out(200, ['ended' => sessions_end_others($user['id'])]);
}

/** POST /me/delete {password}: the account and everything saved under it. */
function me_delete(): never
{
    $user = require_user();
    confirm_password($user, body());
    q('DELETE FROM users WHERE id = ?', [$user['id']]); // sessions, progress, settings and invites go with it
    json_out(200, ['ok' => true]);
}

function sessions_end_others(int $userId): int
{
    return q('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?', [$userId, hash('sha256', bearer_token(), true)])->rowCount();
}
