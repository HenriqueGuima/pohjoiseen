<?php
declare(strict_types=1);

// Creating and managing an account. Anyone with the app can sign up; the daily limit keeps bots from filling the database.
// The invites table is from when sign-up needed a code, and is no longer used.

const SIGNUPS_PER_DAY = 20;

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

/** POST /auth/signup {username, display_name, password}: creates the account and signs in. */
function auth_signup(): never
{
    $b = body();
    throttle_check('*signup');
    $username = mb_strtolower(str_field($b, 'username', 2, 40));
    if (!preg_match('/^[a-z0-9_.-]+$/', $username)) {
        throw new ApiError(400, 'invalid_username');
    }
    $display = str_field($b, 'display_name', 1, 60);
    $password = new_password($b, 'password');
    if ((int) q('SELECT COUNT(*) FROM users WHERE created_at > NOW() - INTERVAL 1 DAY')->fetchColumn() >= SIGNUPS_PER_DAY) {
        throw new ApiError(429, 'too_many_signups');
    }
    $hash = password_hash($password, PASSWORD_ARGON2ID);
    try {
        q('INSERT INTO users (username, display_name, password_hash) VALUES (?, ?, ?)', [$username, $display, $hash]);
    } catch (PDOException $e) {
        if (($e->errorInfo[1] ?? 0) !== 1062) {
            throw $e;
        }
        throttle_fail('*signup'); // so nobody can try out long lists of names
        throw new ApiError(409, 'username_taken');
    }
    $id = (int) db()->lastInsertId();
    json_out(200, ['token' => session_create($id), 'user' => ['username' => $username, 'display_name' => $display]]);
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
    q('DELETE FROM users WHERE id = ?', [$user['id']]); // sessions, progress and settings go with it
    json_out(200, ['ok' => true]);
}

function sessions_end_others(int $userId): int
{
    return q('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?', [$userId, hash('sha256', bearer_token(), true)])->rowCount();
}
