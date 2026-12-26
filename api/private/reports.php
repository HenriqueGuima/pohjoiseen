<?php
declare(strict_types=1);

// Mistakes in the course, reported from an exercise. The first account is the owner, who sees everyone's reports.

const REPORTS_PER_DAY = 100;

function is_owner(array $user): bool
{
    return (int) $user['id'] === (int) q('SELECT MIN(id) FROM users')->fetchColumn();
}

/** POST /reports {item, kind, what, note, text, version} */
function report_create(): never
{
    $user = require_user();
    $b = body();
    if (!preg_match('/^[a-z0-9-]{2,60}$/', is_string($b['item'] ?? null) ? $b['item'] : '')
        || !preg_match('/^[a-z]{2,12}$/', is_string($b['kind'] ?? null) ? $b['kind'] : '')
        || !in_array($b['what'] ?? null, ['en', 'pt', 'fi', 'audio', 'answer', 'other'], true)) {
        throw new ApiError(400, 'invalid_report');
    }
    if ((int) q('SELECT COUNT(*) FROM reports WHERE user_id = ? AND created_at > NOW() - INTERVAL 1 DAY', [$user['id']])->fetchColumn() >= REPORTS_PER_DAY) {
        throw new ApiError(429, 'too_many_reports');
    }
    $cut = fn (string $k, int $max) => is_string($b[$k] ?? null) ? mb_substr(trim(mb_scrub($b[$k])), 0, $max) : '';
    q('INSERT INTO reports (user_id, item, kind, what, note, text, version) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [$user['id'], $b['item'], $b['kind'], $b['what'], $cut('note', 500), $cut('text', 1000), $cut('version', 20)]);
    json_out(201, ['ok' => true]);
}

/** GET /reports: the newest 200; the owner's list has everyone's. */
function report_list(): never
{
    $user = require_user();
    [$where, $p] = is_owner($user) ? ['1', []] : ['r.user_id = ?', [$user['id']]];
    json_out(200, ['items' => q("SELECT r.id, u.display_name AS who, r.item, r.kind, r.what, r.note, r.text, r.version, r.created_at
        FROM reports r JOIN users u ON u.id = r.user_id WHERE $where ORDER BY r.id DESC LIMIT 200", $p)->fetchAll()]);
}

/** POST /reports/clear {upto}: removes the listed reports up to that id. */
function report_clear(): never
{
    $user = require_user();
    $upto = body()['upto'] ?? null;
    if (!is_int($upto)) {
        throw new ApiError(400, 'invalid_upto');
    }
    [$where, $p] = is_owner($user) ? ['', []] : [' AND user_id = ?', [$user['id']]];
    json_out(200, ['cleared' => q("DELETE FROM reports WHERE id <= ?$where", [$upto, ...$p])->rowCount()]);
}
