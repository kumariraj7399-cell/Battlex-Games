<?php
declare(strict_types=1);

// Battles Game — Core PDO Database, Session Auth, RBAC, CORS & Security Helpers

const SESSION_COOKIE_NAME = 'bg_session';
const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days persistent login
const OWNER_SUPER_ADMIN_EMAIL = 'kumariraj7399@gmail.com';

const ALL_STAFF_PERMISSIONS = [
    'view_only',
    'add_records',
    'edit_records',
    'approve_records',
    'manage_tournaments',
    'manage_matches',
    'manage_results',
    'manage_tickets',
];

function env_val(string $key, string $default = ''): string {
    static $fileEnv = null;
    if ($fileEnv === null) {
        $envFile = __DIR__ . '/.env.php';
        $loaded = is_file($envFile) ? require $envFile : [];
        $fileEnv = is_array($loaded) ? $loaded : [];
    }
    $val = $_ENV[$key] ?? getenv($key);
    if (is_string($val) && $val !== '') {
        return $val;
    }
    if (isset($fileEnv[$key]) && is_string($fileEnv[$key]) && $fileEnv[$key] !== '') {
        return $fileEnv[$key];
    }
    return $default;
}

function get_pdo(): PDO {
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $host = env_val('DB_HOST', '127.0.0.1');
    $db   = env_val('DB_NAME', 'battles_game');
    $user = env_val('DB_USER', 'root');
    $pass = env_val('DB_PASS', '');

    $dsn = "mysql:host={$host};dbname={$db};charset=utf8mb4";
    $pdo = new PDO($dsn, $user, $pass, [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ]);
    return $pdo;
}

function now_utc_mysql(): string {
    return gmdate('Y-m-d H:i:s');
}

function now_iso(): string {
    return gmdate('Y-m-d\TH:i:s\Z');
}

function random_id(string $prefix): string {
    return $prefix . '-' . bin2hex(random_bytes(4));
}

function json_response(array $data, int $statusCode = 200): void {
    http_response_code($statusCode);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

function read_json_body(): array {
    $raw = file_get_contents('php://input');
    if (!is_string($raw) || trim($raw) === '') {
        return is_array($_POST) && !empty($_POST) ? $_POST : [];
    }
    $decoded = json_decode($raw, true);
    if (is_array($decoded)) {
        return $decoded;
    }
    if (is_array($_POST) && !empty($_POST)) {
        return $_POST;
    }
    parse_str($raw, $parsed);
    return is_array($parsed) ? $parsed : [];
}

function get_raw_request_body(): string {
    static $cached = null;
    if ($cached === null) {
        $raw = file_get_contents('php://input');
        $cached = is_string($raw) ? $raw : '';
    }
    return $cached;
}

function apply_security_and_cors_headers(): void {
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: strict-origin-when-cross-origin');

    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin !== '') {
        $allowedRaw = env_val('ALLOWED_CORS_ORIGINS', 'https://localhost,capacitor://localhost');
        $allowed = array_filter(array_map('trim', explode(',', $allowedRaw)));
        if (in_array($origin, $allowed, true)) {
            header("Access-Control-Allow-Origin: {$origin}");
            header('Vary: Origin');
            header('Access-Control-Allow-Credentials: true');
            header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');
            header('Access-Control-Allow-Methods: GET, POST, PATCH, PUT, DELETE, OPTIONS');
        }
    }

    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}

function is_https_request(): bool {
    if (!empty($_SERVER['HTTPS']) && strtolower((string)$_SERVER['HTTPS']) !== 'off') {
        return true;
    }
    $xfp = $_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '';
    if (stripos($xfp, 'https') === 0) {
        return true;
    }
    return (int)($_SERVER['SERVER_PORT'] ?? 80) === 443;
}

function get_base_url(): string {
    $configured = rtrim(env_val('APP_BASE_URL', ''), '/');
    if ($configured !== '') {
        return $configured;
    }
    $proto = is_https_request() ? 'https' : 'http';
    $host = $_SERVER['HTTP_X_FORWARDED_HOST'] ?? $_SERVER['HTTP_HOST'] ?? 'localhost';
    $host = trim(explode(',', $host)[0]);
    return "{$proto}://{$host}";
}

function get_client_ip(): string {
    $xff = $_SERVER['HTTP_X_FORWARDED_FOR'] ?? '';
    if ($xff !== '') {
        return trim(explode(',', $xff)[0]);
    }
    return (string)($_SERVER['REMOTE_ADDR'] ?? 'unknown');
}

function is_ip_public(string $ip): bool {
    return filter_var(
        $ip,
        FILTER_VALIDATE_IP,
        FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE
    ) !== false;
}

function is_safe_external_https_url(string $rawUrl): bool {
    $rawUrl = trim($rawUrl);
    if ($rawUrl === '') {
        return false;
    }
    $parts = parse_url($rawUrl);
    if (!is_array($parts) || empty($parts['scheme']) || empty($parts['host'])) {
        return false;
    }
    if (strtolower($parts['scheme']) !== 'https') {
        return false;
    }
    $host = strtolower(trim($parts['host'], '[]'));
    if ($host === 'localhost' || str_ends_with($host, '.local') || str_ends_with($host, '.internal')) {
        return false;
    }
    if (filter_var($host, FILTER_VALIDATE_IP)) {
        return is_ip_public($host);
    }
    $records = @dns_get_record($host, DNS_A + DNS_AAAA);
    if (!is_array($records) || empty($records)) {
        return false;
    }
    foreach ($records as $rec) {
        $resolvedIp = $rec['ip'] ?? $rec['ipv6'] ?? '';
        if ($resolvedIp !== '' && !is_ip_public($resolvedIp)) {
            return false;
        }
    }
    return true;
}

function is_safe_asset_url(string $rawUrl): bool {
    $rawUrl = trim($rawUrl);
    if ($rawUrl === '') {
        return true;
    }
    if (str_starts_with($rawUrl, '/') && !str_starts_with($rawUrl, '//')) {
        return true;
    }
    $parts = parse_url($rawUrl);
    if (!is_array($parts) || empty($parts['scheme'])) {
        return false;
    }
    return in_array(strtolower($parts['scheme']), ['http', 'https'], true);
}

function is_safe_hex_color(string $color): bool {
    return (bool)preg_match('/^#[0-9a-fA-F]{6}$/', trim($color));
}

function mask_game_uid(string $uid): string {
    $clean = trim($uid);
    if (strlen($clean) <= 4) {
        return '****';
    }
    return str_repeat('*', strlen($clean) - 4) . substr($clean, -4);
}

function mask_secret_token(string $token): string {
    $t = trim($token);
    if ($t === '') {
        return '';
    }
    if (strlen($t) <= 6) {
        return str_repeat('•', strlen($t));
    }
    return '••••' . substr($t, -4);
}

// =========================================================================
// APP SETTINGS STORE (appConfig, paymentGateway, referralSettings)
// =========================================================================

function default_app_config(): array {
    $tiles = [
        ['category' => 'BR FULL MAP',   'posterTitle' => 'BERMUDA BR',    'bottomLabel' => 'BR FULL MAP',   'imageUrl' => 'https://picsum.photos/seed/brfullmap/400/500',   'gradientClass' => 'from-orange-600 via-amber-500 to-yellow-400',  'status' => 'Active', 'tournamentTypes' => ['Solo', 'Duo', 'Squad'], 'uidRequired' => true],
        ['category' => 'CS 1V1 / 2V2',  'posterTitle' => 'CS CLASH DUO',  'bottomLabel' => 'CS 1V1 / 2V2',  'imageUrl' => 'https://picsum.photos/seed/cs1v1/400/500',       'gradientClass' => 'from-cyan-600 via-sky-500 to-indigo-600',      'status' => 'Active', 'tournamentTypes' => ['Solo', 'Duo'], 'uidRequired' => true],
        ['category' => 'BR SURVIVAL',   'posterTitle' => 'SURVIVAL PRO',  'bottomLabel' => 'BR SURVIVAL',   'imageUrl' => 'https://picsum.photos/seed/brsurvival/400/500',  'gradientClass' => 'from-emerald-600 via-teal-500 to-cyan-500',    'status' => 'Active', 'tournamentTypes' => ['Solo', 'Duo', 'Squad'], 'uidRequired' => true],
        ['category' => 'LW 1V1 / 2V2',  'posterTitle' => 'LONE WOLF',     'bottomLabel' => 'LW 1V1 / 2V2',  'imageUrl' => 'https://picsum.photos/seed/lw1v1/400/500',       'gradientClass' => 'from-rose-600 via-red-500 to-orange-500',      'status' => 'Active', 'tournamentTypes' => ['Solo', 'Duo'], 'uidRequired' => true],
        ['category' => 'BR SURVIVAL 2', 'posterTitle' => 'PURGATORY BR',  'bottomLabel' => 'BR SURVIVAL 2', 'imageUrl' => 'https://picsum.photos/seed/brsurv2/400/500',     'gradientClass' => 'from-violet-600 via-purple-500 to-fuchsia-500','status' => 'Active', 'tournamentTypes' => ['Solo', 'Squad'], 'uidRequired' => true],
        ['category' => 'CS ONETAP',     'posterTitle' => 'DESERT ONETAP', 'bottomLabel' => 'CS ONETAP',     'imageUrl' => 'https://picsum.photos/seed/csonetap/400/500',    'gradientClass' => 'from-amber-600 via-orange-500 to-red-600',     'status' => 'Active', 'tournamentTypes' => ['Solo', 'Duo'], 'uidRequired' => true],
        ['category' => 'LW LOSE',       'posterTitle' => 'LW CHALLENGE',  'bottomLabel' => 'LW LOSE',       'imageUrl' => 'https://picsum.photos/seed/lwlose/400/500',      'gradientClass' => 'from-pink-600 via-rose-500 to-red-500',        'status' => 'Active', 'tournamentTypes' => ['Solo'], 'uidRequired' => true],
        ['category' => 'LW 15 ENTRY',   'posterTitle' => 'LW ₹15 ARENA',  'bottomLabel' => 'LW 15 ENTRY',   'imageUrl' => 'https://picsum.photos/seed/lw15/400/500',        'gradientClass' => 'from-blue-600 via-indigo-500 to-violet-600',   'status' => 'Active', 'tournamentTypes' => ['Solo', 'Duo'], 'uidRequired' => true],
        ['category' => 'ONLY UMP',      'posterTitle' => 'ONLY UMP CS',   'bottomLabel' => 'ONLY UMP',      'imageUrl' => 'https://picsum.photos/seed/onlyump/400/500',     'gradientClass' => 'from-teal-600 via-emerald-500 to-green-500',   'status' => 'Active', 'tournamentTypes' => ['Solo', 'Duo', 'Squad'], 'uidRequired' => true],
        ['category' => 'FREE MATCH',    'posterTitle' => 'FREE ENTRY',    'bottomLabel' => 'FREE MATCH',    'imageUrl' => 'https://picsum.photos/seed/freematch/400/500',   'gradientClass' => 'from-sky-500 via-blue-500 to-indigo-500',      'status' => 'Active', 'tournamentTypes' => ['Solo', 'Duo', 'Squad'], 'uidRequired' => true],
        ['category' => 'CS 4V4',        'posterTitle' => 'CLASH 4V4',     'bottomLabel' => 'CS 4V4',        'imageUrl' => 'https://picsum.photos/seed/cs4v4/400/500',       'gradientClass' => 'from-red-600 via-orange-600 to-amber-500',     'status' => 'Active', 'tournamentTypes' => ['Squad'], 'uidRequired' => true],
        ['category' => 'LW HEADSHOT',   'posterTitle' => 'HEADSHOT ONLY', 'bottomLabel' => 'LW HEADSHOT',   'imageUrl' => 'https://picsum.photos/seed/lwheadshot/400/500',  'gradientClass' => 'from-fuchsia-600 via-purple-600 to-indigo-600','status' => 'Active', 'tournamentTypes' => ['Solo'], 'uidRequired' => true],
    ];

    return [
        'appName' => 'Battles Game',
        'appLogoUrl' => '',
        'appIconUrl' => '',
        'appDescription' => 'Battles Game Esports Tournament Platform',
        'appVersion' => '1.0.0',
        'maintenanceMode' => false,
        'registrationEnabled' => true,
        'loginEnabled' => true,
        'supportContact' => 'support@battlesgame.in',
        'supportTiming' => '10:00 AM - 10:00 PM IST',
        'telegramLink' => '',
        'whatsappLink' => '',
        'instagramLink' => '',
        'youtubeLink' => '',
        'privacyPolicy' => 'Fair play esports rules apply to every tournament.',
        'termsConditions' => 'Minimum deposit ₹10 and minimum winning withdrawal ₹50.',
        'rulesText' => 'No hacks, no emulators unless specified, valid UID mandatory.',
        'aboutUs' => 'Battles Game — Competitive Mobile Esports Arena.',
        'homeBgColor' => '#060D21',
        'loginBgColor' => '#050E24',
        'loginAccentColor' => '#FF3B30',
        'loginHeadingLine1' => 'PLAY &',
        'loginHeadingLine2' => 'WIN REAL PRIZES',
        'loginLogoUrl' => '',
        'banners' => [
            [
                'id' => 'bnr-1',
                'tag' => 'LIVE SEASON',
                'title' => 'BATTLES GAME ARENA',
                'subtitle' => 'Join verified Free Fire MAX contests and win instant rewards',
                'imageUrl' => 'https://picsum.photos/seed/battlesbanner1/900/400',
                'ctaLabel' => 'JOIN NOW',
                'actionType' => 'tournament',
                'order' => 1,
                'active' => true,
            ],
        ],
        'gameTiles' => $tiles,
    ];
}

function get_setting_json(string $key, array $fallback): array {
    $pdo = get_pdo();
    $stmt = $pdo->prepare('SELECT setting_value FROM app_settings WHERE setting_key = ? LIMIT 1');
    $stmt->execute([$key]);
    $row = $stmt->fetch();
    if (!$row || empty($row['setting_value'])) {
        return $fallback;
    }
    $decoded = json_decode((string)$row['setting_value'], true);
    return is_array($decoded) ? array_replace_recursive($fallback, $decoded) : $fallback;
}

function set_setting_json(string $key, array $value): void {
    $pdo = get_pdo();
    $json = json_encode($value, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    $stmt = $pdo->prepare(
        'INSERT INTO app_settings (setting_key, setting_value) VALUES (?, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)'
    );
    $stmt->execute([$key, $json]);
}

function get_app_config(): array {
    return get_setting_json('appConfig', default_app_config());
}

function get_referral_settings(): array {
    return get_setting_json('referralSettings', [
        'enabled' => true,
        'referrerBonus' => 50,
        'refereeBonus' => 50,
        'rulesText' => 'Share your username as your refer code to earn bonus rewards.',
    ]);
}

function get_payment_gateway_config(): array {
    return get_setting_json('paymentGateway', [
        'enabled' => false,
        'provider' => 'upi_gateway',
        'displayName' => 'UPI Payment Gateway',
        'apiToken' => '',
        'apiSecret' => '',
        'createOrderUrl' => '',
        'checkStatusUrl' => '',
        'minDeposit' => 10,
        'maxDeposit' => 50000,
        'updatedAt' => null,
    ]);
}

function get_effective_gateway_secrets(): array {
    $config = get_payment_gateway_config();
    $envToken = trim(env_val('PAYMENT_GATEWAY_API_TOKEN', ''));
    $envSecret = trim(env_val('PAYMENT_GATEWAY_SECRET', ''));

    return [
        'config' => $config,
        'effectiveToken' => $envToken !== '' ? $envToken : trim((string)($config['apiToken'] ?? '')),
        'effectiveSecret' => $envSecret !== '' ? $envSecret : trim((string)($config['apiSecret'] ?? '')),
        'envTokenActive' => $envToken !== '',
    ];
}

function sanitize_public_payment_gateway(): array {
    $secrets = get_effective_gateway_secrets();
    $cfg = $secrets['config'];
    $configured = $secrets['effectiveToken'] !== '';
    return [
        'enabled' => (bool)$cfg['enabled'] && $configured,
        'configured' => $configured,
        'provider' => (string)($cfg['provider'] ?? 'upi_gateway'),
        'displayName' => (string)($cfg['displayName'] ?? 'UPI Payment Gateway'),
        'minDeposit' => max(10, (int)($cfg['minDeposit'] ?? 10)),
        'maxDeposit' => max(10, (int)($cfg['maxDeposit'] ?? 50000)),
    ];
}

function sanitize_admin_payment_gateway(): array {
    $secrets = get_effective_gateway_secrets();
    $cfg = $secrets['config'];
    return [
        'enabled' => (bool)($cfg['enabled'] ?? false),
        'provider' => (string)($cfg['provider'] ?? 'upi_gateway'),
        'displayName' => (string)($cfg['displayName'] ?? 'UPI Payment Gateway'),
        'hasApiToken' => $secrets['effectiveToken'] !== '',
        'apiTokenMasked' => mask_secret_token($secrets['effectiveToken']),
        'hasApiSecret' => $secrets['effectiveSecret'] !== '',
        'apiSecretMasked' => mask_secret_token($secrets['effectiveSecret']),
        'envTokenActive' => $secrets['envTokenActive'],
        'createOrderUrl' => (string)($cfg['createOrderUrl'] ?? ''),
        'checkStatusUrl' => (string)($cfg['checkStatusUrl'] ?? ''),
        'minDeposit' => max(10, (int)($cfg['minDeposit'] ?? 10)),
        'maxDeposit' => max(10, (int)($cfg['maxDeposit'] ?? 50000)),
        'updatedAt' => $cfg['updatedAt'] ?? null,
    ];
}

// =========================================================================
// AUTHENTICATION, SESSIONS, COOKIES & CSRF
// =========================================================================

function set_session_cookie(string $rawToken): void {
    $https = is_https_request();
    $expires = gmdate('D, d M Y H:i:s \G\M\T', time() + SESSION_TTL_SECONDS);
    $encoded = rawurlencode($rawToken);
    $parts = [
        SESSION_COOKIE_NAME . '=' . $encoded,
        'Path=/',
        'Expires=' . $expires,
        'Max-Age=' . SESSION_TTL_SECONDS,
        'HttpOnly',
    ];
    if ($https) {
        $parts[] = 'SameSite=None';
        $parts[] = 'Secure';
        $parts[] = 'Partitioned';
    } else {
        $parts[] = 'SameSite=Lax';
    }
    header('Set-Cookie: ' . implode('; ', $parts), false);
}

function clear_session_cookie(): void {
    $https = is_https_request();
    $parts = [
        SESSION_COOKIE_NAME . '=',
        'Path=/',
        'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
        'Max-Age=0',
        'HttpOnly',
    ];
    if ($https) {
        $parts[] = 'SameSite=None';
        $parts[] = 'Secure';
        $parts[] = 'Partitioned';
    } else {
        $parts[] = 'SameSite=Lax';
    }
    header('Set-Cookie: ' . implode('; ', $parts), false);
}

function create_session_and_token(
    string $actorType,
    string $actorId,
    string $email,
    string $username,
    string $role,
    string $ip
): string {
    $pdo = get_pdo();
    $rawToken = bin2hex(random_bytes(32));
    $tokenHash = hash('sha256', $rawToken);
    $sessionId = random_id('ses');
    $expiresAt = (time() + SESSION_TTL_SECONDS) * 1000;
    $now = now_utc_mysql();

    $stmt = $pdo->prepare(
        'INSERT INTO user_sessions (id, token_hash, actor_type, actor_id, email, username, role, ip_address, expires_at, last_seen_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute([$sessionId, $tokenHash, $actorType, $actorId, $email, $username, $role, $ip, $expiresAt, $now]);
    return $rawToken;
}

function revoke_session_by_token(?string $rawToken): void {
    if (!$rawToken) {
        return;
    }
    $hash = hash('sha256', $rawToken);
    get_pdo()->prepare('DELETE FROM user_sessions WHERE token_hash = ?')->execute([$hash]);
}

function extract_auth_token(): array {
    $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (is_string($authHeader) && stripos($authHeader, 'Bearer ') === 0) {
        $bearer = trim(substr($authHeader, 7));
        if ($bearer !== '') {
            return ['token' => $bearer, 'fromCookie' => false];
        }
    }
    $cookieToken = $_COOKIE[SESSION_COOKIE_NAME] ?? '';
    if (is_string($cookieToken) && $cookieToken !== '') {
        return ['token' => $cookieToken, 'fromCookie' => true];
    }
    return ['token' => null, 'fromCookie' => false];
}

function verify_cookie_mutation_csrf(): void {
    $method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
    if (in_array($method, ['GET', 'HEAD', 'OPTIONS'], true)) {
        return;
    }
    $xrw = $_SERVER['HTTP_X_REQUESTED_WITH'] ?? '';
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $host = $_SERVER['HTTP_X_FORWARDED_HOST'] ?? $_SERVER['HTTP_HOST'] ?? '';
    $host = strtolower(trim(explode(',', $host)[0]));

    if ($origin !== '') {
        $originHost = strtolower((string)(parse_url($origin, PHP_URL_HOST) ?? ''));
        $originPort = parse_url($origin, PHP_URL_PORT);
        $originHostPort = $originPort ? "{$originHost}:{$originPort}" : $originHost;
        $allowedRaw = env_val('ALLOWED_CORS_ORIGINS', '');
        $allowedList = array_filter(array_map('trim', explode(',', $allowedRaw)));
        if ($originHostPort !== $host && $originHost !== $host && !in_array($origin, $allowedList, true)) {
            json_response(['error' => 'Cross-origin request blocked.'], 403);
        }
    } elseif ($xrw === '') {
        json_response(['error' => 'Missing required request verification header.'], 403);
    }
}

function resolve_auth_context(): array {
    $extracted = extract_auth_token();
    $rawToken = $extracted['token'];
    if (!$rawToken) {
        return ['session' => null, 'user' => null, 'actor' => null, 'fromCookie' => false];
    }

    $pdo = get_pdo();
    $hash = hash('sha256', $rawToken);
    $stmt = $pdo->prepare('SELECT * FROM user_sessions WHERE token_hash = ? LIMIT 1');
    $stmt->execute([$hash]);
    $session = $stmt->fetch();

    if (!$session) {
        return ['session' => null, 'user' => null, 'actor' => null, 'fromCookie' => $extracted['fromCookie']];
    }

    if ((int)$session['expires_at'] < (time() * 1000)) {
        $pdo->prepare('DELETE FROM user_sessions WHERE id = ?')->execute([$session['id']]);
        return ['session' => null, 'user' => null, 'actor' => null, 'fromCookie' => $extracted['fromCookie']];
    }

    $pdo->prepare('UPDATE user_sessions SET last_seen_at = ? WHERE id = ?')
        ->execute([now_utc_mysql(), $session['id']]);

    if ($session['actor_type'] === 'user') {
        $uStmt = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
        $uStmt->execute([$session['actor_id']]);
        $user = $uStmt->fetch() ?: null;
        if ($user && in_array($user['account_status'], ['Restricted', 'Blocked', 'Suspended'], true)) {
            return ['session' => null, 'user' => null, 'actor' => null, 'fromCookie' => $extracted['fromCookie']];
        }
        return ['session' => $session, 'user' => $user, 'actor' => null, 'fromCookie' => $extracted['fromCookie']];
    }

    if ($session['actor_type'] === 'admin_account') {
        $aStmt = $pdo->prepare('SELECT * FROM admin_accounts WHERE id = ? LIMIT 1');
        $aStmt->execute([$session['actor_id']]);
        $admin = $aStmt->fetch() ?: null;
        if (!$admin) {
            return ['session' => null, 'user' => null, 'actor' => null, 'fromCookie' => $extracted['fromCookie']];
        }
        return [
            'session' => $session,
            'user' => null,
            'actor' => [
                'kind' => 'admin_account',
                'id' => $admin['id'],
                'email' => $admin['email'],
                'username' => $admin['username'],
                'role' => $admin['role'],
                'permissions' => ALL_STAFF_PERMISSIONS,
                'avatarUrl' => $admin['avatar_url'],
                'twoFactorEnabled' => (bool)$admin['two_factor_enabled'],
                'lastLoginAt' => $admin['last_login_at'],
                'raw' => $admin,
            ],
            'fromCookie' => $extracted['fromCookie'],
        ];
    }

    if ($session['actor_type'] === 'staff_account') {
        $sStmt = $pdo->prepare('SELECT * FROM staff_members WHERE id = ? LIMIT 1');
        $sStmt->execute([$session['actor_id']]);
        $staff = $sStmt->fetch() ?: null;
        if (!$staff || $staff['status'] !== 'Active') {
            return ['session' => null, 'user' => null, 'actor' => null, 'fromCookie' => $extracted['fromCookie']];
        }
        $perms = json_decode((string)$staff['permissions_json'], true);
        return [
            'session' => $session,
            'user' => null,
            'actor' => [
                'kind' => 'staff_account',
                'id' => $staff['id'],
                'email' => $staff['email'],
                'username' => $staff['username'],
                'role' => 'staff',
                'roleTitle' => $staff['role_title'],
                'permissions' => is_array($perms) ? $perms : ['view_only'],
                'avatarUrl' => $staff['avatar_url'],
                'twoFactorEnabled' => (bool)$staff['two_factor_enabled'],
                'lastLoginAt' => $staff['last_login_at'],
                'raw' => $staff,
            ],
            'fromCookie' => $extracted['fromCookie'],
        ];
    }

    return ['session' => null, 'user' => null, 'actor' => null, 'fromCookie' => $extracted['fromCookie']];
}

function require_auth(bool $allowAdminActor = false): array {
    $ctx = resolve_auth_context();
    if (!$ctx['session'] || (!$ctx['user'] && !($allowAdminActor && $ctx['actor']))) {
        json_response(['error' => 'Authentication required. Please log in.'], 401);
    }
    if ($ctx['fromCookie']) {
        verify_cookie_mutation_csrf();
    }
    return $ctx;
}

function require_manage_access(?string $requiredPermission = null, bool $adminOnly = false): array {
    $ctx = require_auth(true);

    $actor = $ctx['actor'];
    if (!$actor && $ctx['user']) {
        $u = $ctx['user'];
        if (in_array($u['role'], ['super_admin', 'admin', 'staff'], true)) {
            $actor = [
                'kind' => 'user',
                'id' => $u['id'],
                'email' => $u['email'],
                'username' => $u['username'],
                'role' => $u['role'],
                'permissions' => $u['role'] === 'staff' ? ['view_only', 'manage_matches', 'manage_results'] : ALL_STAFF_PERMISSIONS,
                'avatarUrl' => '',
                'twoFactorEnabled' => false,
                'lastLoginAt' => $u['last_active_at'],
            ];
        }
    }

    if (!$actor) {
        json_response(['error' => 'Admin or Staff authorization required.'], 403);
    }

    $isAdmin = in_array($actor['role'], ['super_admin', 'admin'], true);
    if ($adminOnly && !$isAdmin) {
        json_response(['error' => 'This action requires Admin privileges.'], 403);
    }
    if ($requiredPermission && !$isAdmin && !in_array($requiredPermission, $actor['permissions'], true)) {
        json_response(['error' => "Missing staff permission: {$requiredPermission}"], 403);
    }

    $ctx['manageActor'] = $actor;
    return $ctx;
}

function record_login_attempt(
    string $actorType,
    string $actorId,
    string $email,
    string $username,
    string $role,
    bool $success,
    string $ip,
    ?string $reason = null
): void {
    $stmt = get_pdo()->prepare(
        'INSERT INTO login_history (id, actor_type, actor_id, email, username, role, success, reason, ip_address, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute([
        random_id('lh'),
        $actorType,
        $actorId,
        $email,
        $username,
        $role,
        $success ? 1 : 0,
        $reason,
        $ip,
        now_utc_mysql(),
    ]);
}

function record_audit(array $actor, string $action, string $module, string $target, string $details): void {
    $aType = in_array($actor['role'], ['super_admin', 'admin', 'staff'], true) ? $actor['role'] : 'staff';
    $stmt = get_pdo()->prepare(
        'INSERT INTO audit_logs (id, actor_type, actor_id, actor_email, actor_username, action, module, target, details, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute([
        random_id('aud'),
        $aType,
        $actor['id'],
        $actor['email'],
        $actor['username'],
        $action,
        $module,
        $target,
        $details,
        now_utc_mysql(),
    ]);
}

// =========================================================================
// JSON SERIALIZERS (camelCase matching src/types.ts)
// =========================================================================

function format_user_row(array $u): array {
    $claimed = json_decode((string)($u['claimed_achievements_json'] ?? '[]'), true);
    return [
        'id' => $u['id'],
        'fullName' => $u['full_name'],
        'username' => $u['username'],
        'email' => $u['email'],
        'mobile' => $u['mobile'],
        'gameName' => $u['game_name'],
        'gameUid' => $u['game_uid'],
        'avatarId' => $u['avatar_id'],
        'registrationDate' => $u['registration_date'],
        'totalMatches' => (int)$u['total_matches'],
        'totalKills' => (int)$u['total_kills'],
        'totalEarnings' => (int)$u['total_earnings'],
        'totalWins' => (int)$u['total_wins'],
        'totalLosses' => (int)$u['total_losses'],
        'accountStatus' => $u['account_status'],
        'role' => $u['role'],
        'walletBalance' => (int)$u['wallet_balance'],
        'rewardPoints' => (int)$u['reward_points'],
        'referralCode' => $u['referral_code'],
        'referredBy' => $u['referred_by'],
        'dailyRewardLastClaimed' => $u['daily_reward_last_claimed'],
        'claimedAchievements' => is_array($claimed) ? $claimed : [],
        'importanceNoticeEnabled' => (bool)$u['importance_notice_enabled'],
        'adminNotes' => $u['admin_notes'] ?? '',
        'suspendedUntil' => $u['suspended_until'],
        'lastActiveAt' => $u['last_active_at'],
    ];
}

function format_tx_row(array $t): array {
    return [
        'id' => $t['id'],
        'userId' => $t['user_id'],
        'type' => $t['tx_type'],
        'amount' => (int)$t['amount'],
        'direction' => $t['direction'],
        'title' => $t['title'],
        'referenceId' => $t['reference_id'],
        'status' => $t['status'],
        'note' => $t['note'] ?? '',
        'createdAt' => $t['created_at'],
    ];
}

function format_payment_order_row(array $o): array {
    return [
        'id' => $o['id'],
        'userId' => $o['user_id'],
        'username' => $o['username'],
        'transactionId' => $o['transaction_id'],
        'amount' => (int)$o['amount'],
        'provider' => $o['provider'],
        'status' => $o['status'],
        'gatewayOrderId' => $o['gateway_order_id'],
        'gatewayPaymentUrl' => $o['gateway_payment_url'],
        'gatewayTxnId' => $o['gateway_txn_id'],
        'callbackPayloadNote' => $o['callback_payload_note'] ?? '',
        'createdAt' => $o['created_at'],
        'verifiedAt' => $o['verified_at'],
    ];
}

function format_tournament_row(array $t, ?string $currentUserId = null, bool $includeSecrets = false): array {
    $pdo = get_pdo();
    $pStmt = $pdo->prepare(
        "SELECT user_id, player_username, team_name, team_slot, position_slot, game_uid, joined_at
         FROM tournament_registrations
         WHERE tournament_id = ? AND status = 'Confirmed'
         ORDER BY joined_at ASC"
    );
    $pStmt->execute([$t['id']]);
    $regs = $pStmt->fetchAll();

    $participants = [];
    $isJoined = false;
    foreach ($regs as $r) {
        if ($currentUserId && $r['user_id'] === $currentUserId) {
            $isJoined = true;
        }
        $participants[] = [
            'username' => $r['player_username'],
            'teamName' => $r['team_name'],
            'teamSlot' => $r['team_slot'] !== null ? (int)$r['team_slot'] : null,
            'positionSlot' => $r['position_slot'] !== null ? (int)$r['position_slot'] : null,
            'gameUidMasked' => mask_game_uid((string)$r['game_uid']),
            'joinedAt' => $r['joined_at'],
        ];
    }

    $rules = json_decode((string)($t['rules_json'] ?? '[]'), true);
    $prizes = json_decode((string)($t['prize_distribution_json'] ?? '[]'), true);

    $out = [
        'id' => $t['id'],
        'code' => $t['code'],
        'name' => $t['name'],
        'description' => $t['description'] ?? '',
        'gameCategory' => $t['game_category'],
        'gameMode' => $t['game_mode'],
        'mapName' => $t['map_name'],
        'matchType' => $t['match_type'],
        'entryFee' => (int)$t['entry_fee'],
        'prizePool' => (int)$t['prize_pool'],
        'perKillReward' => (int)$t['per_kill_reward'],
        'totalSlots' => (int)$t['total_slots'],
        'joinedCount' => (int)$t['joined_count'],
        'matchDate' => $t['match_date'],
        'matchTime' => $t['match_time'],
        'regStartTime' => $t['reg_start_time'] ?? '',
        'regEndTime' => $t['reg_end_time'] ?? '',
        'entryRequirements' => $t['entry_requirements'] ?? '',
        'registrationStatus' => $t['registration_status'],
        'matchStatus' => $t['match_status'],
        'published' => (bool)$t['published'],
        'bannerUrl' => $t['banner_url'],
        'rules' => is_array($rules) ? $rules : [],
        'prizeDistribution' => is_array($prizes) ? $prizes : [],
        'roomRevealed' => (bool)$t['room_revealed'],
        'matchInstructions' => $t['match_instructions'] ?? '',
        'resultStatus' => $t['result_status'],
        'winnerInfo' => $t['winner_info'],
        'participants' => $participants,
        'isUserJoined' => $isJoined,
        'createdAt' => $t['created_at'],
    ];

    if ($includeSecrets) {
        $out['roomId'] = $t['room_id'] ?? '';
        $out['roomPassword'] = $t['room_password'] ?? '';
    }
    return $out;
}
