<?php
declare(strict_types=1);

/**
 * POST /sync {cards: {id: {b, t, due}}, settings: {level, placed, t}, days: {date: {skill: [done, good]}}}: the phone sends what changed since its
 * last sync and gets everything back. For each card, and for the settings, the newest t (ms) wins.
 * For days, the larger count wins.
 */
function sync(): never
{
    $user = require_user();
    $b = body(1048576);
    $cards = $b['cards'] ?? [];
    if (!is_array($cards) || count($cards) > 5000) {
        throw new ApiError(400, 'invalid_cards');
    }
    $days = $b['days'] ?? [];
    if (!is_array($days) || count($days) > 4000) {
        throw new ApiError(400, 'invalid_days');
    }
    $count = fn ($n) => is_int($n) && $n >= 0 && $n <= 1000000;
    foreach ($days as $day => $skills) {
        if (!preg_match('/^(20\d\d)-(\d\d)-(\d\d)$/', (string) $day, $m) || !checkdate((int) $m[2], (int) $m[3], (int) $m[1]) || !is_array($skills) || count($skills) > 26) {
            throw new ApiError(400, 'invalid_days');
        }
        foreach ($skills as $skill => $n) {
            if (!preg_match('/^[a-z]$/', (string) $skill) || !is_array($n) || !$count($n[0] ?? null) || !$count($n[1] ?? null)) {
                throw new ApiError(400, 'invalid_days');
            }
        }
    }
    $max = (time() + 86400) * 1000; // a phone whose clock is far ahead would win forever
    db()->beginTransaction();
    foreach ($cards as $id => $c) {
        if (!preg_match('/^[a-z0-9-]{3,60}$/', (string) $id) || !is_array($c) || !is_int($c['b'] ?? null) || $c['b'] < 0 || $c['b'] > 5
            || !is_int($c['t'] ?? null) || $c['t'] < 0 || $c['t'] > $max || !is_int($c['due'] ?? null) || $c['due'] < 0) {
            throw new ApiError(400, 'invalid_card');
        }
        // t is assigned last: MySQL evaluates these left to right.
        q('INSERT INTO card_progress (user_id, card_id, box, due_ms, t_ms) VALUES (?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE box = IF(VALUES(t_ms) > t_ms, VALUES(box), box),
            due_ms = IF(VALUES(t_ms) > t_ms, VALUES(due_ms), due_ms), t_ms = GREATEST(t_ms, VALUES(t_ms))',
            [$user['id'], (string) $id, $c['b'], $c['due'], $c['t']]);
    }
    foreach ($days as $day => $skills) {
        foreach ($skills as $skill => $n) {
            q('INSERT INTO activity (user_id, day, skill, done, good) VALUES (?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE done = GREATEST(done, VALUES(done)), good = GREATEST(good, VALUES(good))',
                [$user['id'], $day, $skill, $n[0], $n[1]]);
        }
    }
    $s = $b['settings'] ?? null;
    if (is_array($s) && is_int($s['t'] ?? null) && $s['t'] > 0) {
        if (!is_int($s['level'] ?? null) || $s['level'] < 1 || $s['level'] > 6 || !is_bool($s['placed'] ?? null) || $s['t'] > $max) {
            throw new ApiError(400, 'invalid_settings');
        }
        q('INSERT INTO settings (user_id, level, placed, t_ms) VALUES (?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE level = IF(VALUES(t_ms) > t_ms, VALUES(level), level),
            placed = IF(VALUES(t_ms) > t_ms, VALUES(placed), placed), t_ms = GREATEST(t_ms, VALUES(t_ms))',
            [$user['id'], $s['level'], (int) $s['placed'], $s['t']]);
    }
    db()->commit();
    $all = [];
    foreach (q('SELECT card_id, box, due_ms, t_ms FROM card_progress WHERE user_id = ?', [$user['id']]) as $r) {
        $all[$r['card_id']] = ['b' => (int) $r['box'], 't' => (int) $r['t_ms'], 'due' => (int) $r['due_ms']];
    }
    $log = [];
    foreach (q('SELECT day, skill, done, good FROM activity WHERE user_id = ?', [$user['id']]) as $r) {
        $log[$r['day']][$r['skill']] = [(int) $r['done'], (int) $r['good']];
    }
    $s = q('SELECT level, placed, t_ms FROM settings WHERE user_id = ?', [$user['id']])->fetch();
    json_out(200, ['cards' => (object) $all, 'days' => (object) $log,
        'settings' => $s ? ['level' => (int) $s['level'], 'placed' => (bool) $s['placed'], 't' => (int) $s['t_ms']] : null]);
}
