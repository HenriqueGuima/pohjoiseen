<?php
declare(strict_types=1);

// Admin actions for a host without shell access, locked by admin_token in config.php.

function require_admin(): void
{
    $expected = (string) (config()['admin_token'] ?? '');
    if (strlen($expected) < 32 || !hash_equals($expected, (string) ($_SERVER['HTTP_X_ADMIN_TOKEN'] ?? ''))) {
        sleep(2);
        throw new ApiError(403, 'forbidden');
    }
}

function admin_migrate(): never
{
    require_admin();
    json_out(200, ['applied' => migrate_apply()]);
}

/**
 * Applies new migrations on the first request after a deploy. The deploy uploads migrations/.deployed
 * (the newest version) last, so a half-uploaded migration never runs. A failure is retried after 10 minutes.
 */
function auto_migrate(): void
{
    $latest = trim((string) @file_get_contents(__DIR__ . '/migrations/.deployed'));
    if (!preg_match('/^\d{3}_[a-z0-9_]+$/', $latest)) {
        return;
    }
    $marker = __DIR__ . '/.schema_version';
    $seen = (string) @file_get_contents($marker);
    if ($seen === $latest || (preg_match('/^failed (\S+) (\d+)$/', $seen, $m) && $m[1] === $latest && time() - (int) $m[2] < 600)) {
        return;
    }
    try {
        migrate_apply($latest);
        file_put_contents($marker, $latest, LOCK_EX);
    } catch (Throwable $e) {
        error_log('[pohjoiseen] auto-migrate failed: ' . $e->getMessage());
        @file_put_contents($marker, "failed $latest " . time(), LOCK_EX);
    }
}

/** @return list<string> the versions applied now (only up to $upTo when given) */
function migrate_apply(?string $upTo = null): array
{
    if ((int) db()->query("SELECT GET_LOCK('pohjoiseen_migrate', 10)")->fetchColumn() !== 1) {
        throw new RuntimeException('another migration is running');
    }
    try {
        db()->exec('CREATE TABLE IF NOT EXISTS schema_migrations (
            version VARCHAR(100) NOT NULL PRIMARY KEY,
            applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
        $done = array_flip(db()->query('SELECT version FROM schema_migrations')->fetchAll(PDO::FETCH_COLUMN));
        $applied = [];
        foreach (glob(__DIR__ . '/migrations/*.sql') ?: [] as $file) { // glob sorts by name
            $version = basename($file, '.sql');
            if (isset($done[$version]) || ($upTo !== null && strcmp($version, $upTo) > 0)) {
                continue;
            }
            // Splits on ";" at the end of a line, so keep such lines out of strings.
            foreach (preg_split('/;\s*$/m', (string) file_get_contents($file)) as $sql) {
                $sql = trim((string) preg_replace('/^\s*--.*$/m', '', $sql));
                if ($sql !== '') {
                    db()->exec($sql);
                }
            }
            q('INSERT INTO schema_migrations (version) VALUES (?)', [$version]);
            $applied[] = $version;
        }
        return $applied;
    } finally {
        db()->query("SELECT RELEASE_LOCK('pohjoiseen_migrate')");
    }
}

/** Creates a user or resets their password (and signs them out everywhere). */
function admin_set_user(): never
{
    require_admin();
    $b = body();
    $username = mb_strtolower(str_field($b, 'username', 2, 40));
    if (!preg_match('/^[a-z0-9_.-]+$/', $username)) {
        throw new ApiError(400, 'invalid_username');
    }
    $display = str_field($b, 'display_name', 1, 60);
    $pw = $b['password'] ?? null;
    if (!is_string($pw) || mb_strlen($pw) < 12 || strlen($pw) > 1024) {
        throw new ApiError(400, 'password_min_12_chars');
    }
    q('INSERT INTO users (username, display_name, password_hash) VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE display_name = VALUES(display_name), password_hash = VALUES(password_hash)',
        [$username, $display, password_hash($pw, PASSWORD_ARGON2ID)]);
    q('DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE username = ?)', [$username]);
    json_out(200, ['saved' => $username]);
}
