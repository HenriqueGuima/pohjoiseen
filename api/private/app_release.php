<?php
declare(strict_types=1);

// App updates, as in gm-tracker. The build workflow uploads the signed APK over FTPS to pohjoiseen-data/app/upload.apk,
// then pending.json ({version, sha256, notes}); the next request to the API publishes it, so a release never depends
// on CI getting past the host's bot protection.

const APK_LINK_TTL = 1800; // 30 minutes

function app_release_pending(): void
{
    $dir = dirname(__DIR__) . '/pohjoiseen-data/app';
    if (!is_file("$dir/pending.json")) {
        return;
    }
    $claim = "$dir/pending.json." . getmypid();
    if (!@rename("$dir/pending.json", $claim)) {
        return; // another request took it
    }
    try {
        $b = json_decode((string) file_get_contents($claim), true);
        $version = (string) ($b['version'] ?? '');
        $sha = strtolower((string) ($b['sha256'] ?? ''));
        if (!preg_match('/^\d+\.\d+\.\d+$/', $version) || !is_file("$dir/upload.apk") || !hash_equals(hash_file('sha256', "$dir/upload.apk"), $sha)) {
            throw new RuntimeException('bad pending.json, or the upload was cut short');
        }
        $notes = array_values(array_filter(array_slice((array) ($b['notes'] ?? []), 0, 10), 'is_string'));
        $size = filesize("$dir/upload.apk");
        rename("$dir/upload.apk", "$dir/pohjoiseen.apk");
        q('INSERT INTO app_release (id, version, size, sha256, notes) VALUES (1, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE
            version = VALUES(version), size = VALUES(size), sha256 = VALUES(sha256), notes = VALUES(notes), published_at = NOW()',
            [$version, $size, $sha, json_encode($notes, JSON_UNESCAPED_UNICODE)]);
    } catch (Throwable $e) {
        error_log('[pohjoiseen] app release: ' . $e->getMessage());
    } finally {
        @unlink($claim);
    }
}

/** GET /app/latest: {latest: {version, size, notes} | null}. */
function app_latest(): never
{
    require_user();
    $r = q('SELECT version, size, notes FROM app_release WHERE id = 1')->fetch();
    json_out(200, ['latest' => $r ? ['version' => $r['version'], 'size' => (int) $r['size'], 'notes' => json_decode($r['notes'], true)] : null]);
}

function apk_link_sig(string $version, int $exp): string
{
    return hash_hmac('sha256', "apk|$version|$exp", hash_hkdf('sha256', (string) config()['admin_token'], 32, 'pohjoiseen-apk-link'));
}

/** GET /app/apk-link: a link that works without the login for 30 minutes, for Android's download service. */
function app_apk_link(): never
{
    require_user();
    if (strlen((string) config()['admin_token']) < 32) {
        throw new RuntimeException('admin_token missing: links cannot be signed');
    }
    $version = q('SELECT version FROM app_release WHERE id = 1')->fetchColumn() ?: throw new ApiError(404, 'file_missing');
    $exp = time() + APK_LINK_TTL;
    json_out(200, ['path' => '/app/apk?v=' . rawurlencode($version) . "&exp=$exp&sig=" . apk_link_sig($version, $exp), 'version' => $version]);
}

/** GET /app/apk: the latest APK, only with a link from /app/apk-link. */
function app_apk(): never
{
    $version = (string) q('SELECT version FROM app_release WHERE id = 1')->fetchColumn();
    $exp = (int) ($_GET['exp'] ?? 0);
    if ($version === '' || ($_GET['v'] ?? '') !== $version || $exp < time() || !hash_equals(apk_link_sig($version, $exp), (string) ($_GET['sig'] ?? ''))) {
        throw new ApiError(403, 'link_expired');
    }
    $file = data_dir('app') . '/pohjoiseen.apk';
    if (!is_file($file)) {
        throw new ApiError(404, 'file_missing');
    }
    while (ob_get_level() > 0) {
        ob_end_clean();
    }
    @set_time_limit(0);
    header('Content-Type: application/vnd.android.package-archive');
    header('Content-Length: ' . filesize($file));
    header('Content-Disposition: attachment; filename="pohjoiseen-v' . $version . '.apk"');
    header('Cache-Control: private, no-store');
    readfile($file);
    exit;
}
