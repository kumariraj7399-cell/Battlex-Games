<?php
declare(strict_types=1);

// Battles Game — PHP 8+ Front Controller Router (/api/* + SPA fallback)

require_once __DIR__ . '/config_and_auth.php';
require_once __DIR__ . '/payment_gateway.php';
require_once __DIR__ . '/api_tournaments_room.php';
require_once __DIR__ . '/api_wallet_and_user.php';
require_once __DIR__ . '/api_admin.php';
require_once __DIR__ . '/api_admin_extras.php';

apply_security_and_cors_headers();

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
$uriPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$path = '/' . trim($uriPath, '/');

// Support deploying inside a subdirectory as well (strip prefix before /api/)
$apiPos = strpos($path, '/api/');
if ($apiPos !== false) {
    $path = substr($path, $apiPos);
}

try {
    // Public Bootstrap
    if ($method === 'GET' && $path === '/api/bootstrap') {
        handle_bootstrap();
    }

    // Player Auth
    if ($method === 'POST' && $path === '/api/auth/register') {
        handle_register();
    }
    if ($method === 'POST' && $path === '/api/auth/login') {
        handle_login();
    }
    if ($method === 'POST' && ($path === '/api/auth/logout' || $path === '/api/admin-auth/logout')) {
        handle_logout();
    }
    if ($method === 'POST' && $path === '/api/admin/claim') {
        $ctx = require_auth();
        $body = read_json_body();
        $passcode = (string)($body['passcode'] ?? '');
        $role = ($body['role'] ?? 'admin') === 'staff' ? 'staff' : 'admin';
        if (strlen($passcode) < 6) {
            json_response(['error' => 'Passcode must be at least 6 characters.'], 400);
        }
        $envPass = env_val('ADMIN_PASSCODE', '');
        $claim = get_setting_json('adminClaim', []);
        if ($envPass !== '') {
            if (!hash_equals($envPass, $passcode)) {
                json_response(['error' => 'Invalid server passcode.'], 403);
            }
        } elseif (empty($claim['hash'])) {
            set_setting_json('adminClaim', ['hash' => password_hash($passcode, PASSWORD_DEFAULT)]);
        } elseif (!password_verify($passcode, (string)$claim['hash'])) {
            json_response(['error' => 'Invalid admin passcode.'], 403);
        }

        $user = $ctx['user'];
        get_pdo()->prepare('UPDATE users SET role = ? WHERE id = ?')->execute([$role, $user['id']]);
        $token = create_session_and_token('user', $user['id'], $user['email'], $user['username'], $role, get_client_ip());
        set_session_cookie($token);
        $uFresh = get_pdo()->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
        $uFresh->execute([$user['id']]);
        json_response(['token' => $token, 'user' => format_user_row($uFresh->fetch())]);
    }

    // Admin & Staff Auth
    if ($method === 'GET' && $path === '/api/admin-auth/status') {
        handle_admin_auth_status();
    }
    if ($method === 'POST' && $path === '/api/admin-auth/setup') {
        handle_admin_auth_setup();
    }
    if ($method === 'POST' && $path === '/api/admin-auth/login') {
        handle_admin_auth_login();
    }

    // User Profile & Summary
    if ($method === 'GET' && $path === '/api/me/summary') {
        handle_me_summary();
    }
    if ($method === 'PATCH' && $path === '/api/me/profile') {
        handle_update_profile();
    }
    if ($method === 'POST' && $path === '/api/me/change-password') {
        handle_change_password();
    }

    // Tournaments & Room Credentials
    if ($method === 'POST' && preg_match('#^/api/tournaments/([^/]+)/join$#', $path, $m)) {
        handle_join_tournament(urldecode($m[1]));
    }
    if ($method === 'POST' && preg_match('#^/api/tournaments/([^/]+)/leave$#', $path, $m)) {
        handle_leave_tournament(urldecode($m[1]));
    }
    if ($method === 'GET' && preg_match('#^/api/tournaments/([^/]+)/room$#', $path, $m)) {
        handle_get_room_details(urldecode($m[1]));
    }

    // Wallet & Payment Gateway
    if ($method === 'POST' && $path === '/api/wallet/deposit') {
        require_auth();
        json_response(['error' => 'Direct unverified deposits are disabled. Initiate payment through the Payment Gateway.'], 400);
    }
    if ($method === 'POST' && $path === '/api/wallet/deposit/initiate') {
        handle_deposit_initiate();
    }
    if ($method === 'GET' && preg_match('#^/api/wallet/deposit/status/([^/]+)$#', $path, $m)) {
        handle_deposit_status(urldecode($m[1]));
    }
    if ($method === 'POST' && $path === '/api/wallet/gateway/webhook') {
        handle_gateway_webhook();
    }
    if (in_array($method, ['GET', 'POST'], true) && $path === '/api/wallet/gateway/return') {
        handle_gateway_return();
    }
    if ($method === 'POST' && $path === '/api/wallet/withdraw') {
        handle_withdraw();
    }

    // Earn, Referrals, Achievements, Notifications & Support
    if ($method === 'POST' && $path === '/api/earn/daily-login') {
        handle_daily_login();
    }
    if ($method === 'POST' && $path === '/api/earn/referral/apply') {
        handle_apply_referral();
    }
    if ($method === 'POST' && preg_match('#^/api/earn/achievement/([^/]+)$#', $path, $m)) {
        handle_claim_achievement(urldecode($m[1]));
    }
    if ($method === 'PATCH' && preg_match('#^/api/notifications/([^/]+)/read$#', $path, $m)) {
        $ctx = require_auth();
        get_pdo()->prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?')->execute([urldecode($m[1]), $ctx['user']['id']]);
        json_response(['notification' => ['id' => urldecode($m[1]), 'read' => true]]);
    }
    if ($method === 'POST' && $path === '/api/notifications/read-all') {
        $ctx = require_auth();
        get_pdo()->prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?')->execute([$ctx['user']['id']]);
        json_response(['ok' => true]);
    }
    if ($method === 'POST' && $path === '/api/support/tickets') {
        handle_create_ticket();
    }

    // Admin & Staff Management API
    if ($method === 'GET' && $path === '/api/manage/overview') {
        handle_manage_overview();
    }
    if ($method === 'PATCH' && $path === '/api/manage/admin-profile') {
        $ctx = require_manage_access();
        $actor = $ctx['manageActor'];
        $body = read_json_body();
        $pdo = get_pdo();
        if ($actor['kind'] === 'admin_account') {
            $username = isset($body['username']) && is_string($body['username']) ? trim($body['username']) : $actor['username'];
            $avatarUrl = isset($body['avatarUrl']) && is_string($body['avatarUrl']) ? trim($body['avatarUrl']) : $actor['avatarUrl'];
            if (!is_safe_asset_url($avatarUrl)) {
                json_response(['error' => 'Invalid avatar URL.'], 400);
            }
            $pdo->prepare('UPDATE admin_accounts SET username = ?, avatar_url = ? WHERE id = ?')->execute([$username, $avatarUrl, $actor['id']]);
            if (!empty($body['newPassword']) && strlen((string)$body['newPassword']) >= 6) {
                $pdo->prepare('UPDATE admin_accounts SET password_hash = ? WHERE id = ?')->execute([password_hash((string)$body['newPassword'], PASSWORD_DEFAULT), $actor['id']]);
            }
        }
        json_response(['ok' => true]);
    }
    if ($method === 'GET' && preg_match('#^/api/manage/users/([^/]+)/history$#', $path, $m)) {
        handle_manage_user_history(urldecode($m[1]));
    }
    if ($method === 'PATCH' && preg_match('#^/api/manage/users/([^/]+)$#', $path, $m)) {
        handle_manage_update_user(urldecode($m[1]));
    }
    if ($method === 'DELETE' && preg_match('#^/api/manage/users/([^/]+)$#', $path, $m)) {
        handle_manage_delete_user(urldecode($m[1]));
    }
    if ($method === 'POST' && $path === '/api/manage/staff') {
        handle_manage_create_staff();
    }
    if ($method === 'PATCH' && preg_match('#^/api/manage/staff/([^/]+)$#', $path, $m)) {
        handle_manage_update_staff(urldecode($m[1]));
    }
    if ($method === 'DELETE' && preg_match('#^/api/manage/staff/([^/]+)$#', $path, $m)) {
        $ctx = require_manage_access(null, true);
        get_pdo()->prepare('DELETE FROM staff_members WHERE id = ?')->execute([urldecode($m[1])]);
        json_response(['ok' => true]);
    }
    if ($method === 'POST' && $path === '/api/manage/tournaments') {
        handle_manage_create_tournament();
    }
    if ($method === 'PATCH' && preg_match('#^/api/manage/tournaments/([^/]+)$#', $path, $m)) {
        handle_manage_update_tournament(urldecode($m[1]));
    }
    if ($method === 'DELETE' && preg_match('#^/api/manage/tournaments/([^/]+)$#', $path, $m)) {
        require_manage_access('manage_tournaments');
        get_pdo()->prepare('DELETE FROM tournaments WHERE id = ?')->execute([urldecode($m[1])]);
        json_response(['ok' => true]);
    }
    if ($method === 'POST' && $path === '/api/manage/matches') {
        handle_manage_create_match();
    }
    if ($method === 'PATCH' && preg_match('#^/api/manage/matches/([^/]+)$#', $path, $m)) {
        require_manage_access('manage_matches');
        $body = read_json_body();
        $id = urldecode($m[1]);
        $stmt = get_pdo()->prepare('SELECT * FROM matches WHERE id = ? LIMIT 1');
        $stmt->execute([$id]);
        $mt = $stmt->fetch();
        if (!$mt) json_response(['error' => 'Match not found.'], 404);
        get_pdo()->prepare('UPDATE matches SET title=?, status=?, room_id=?, room_password=?, room_revealed=?, instructions=? WHERE id=?')
            ->execute([
                $body['title'] ?? $mt['title'],
                $body['status'] ?? $mt['status'],
                $body['roomId'] ?? $mt['room_id'],
                $body['roomPassword'] ?? $mt['room_password'],
                isset($body['roomRevealed']) ? ($body['roomRevealed'] ? 1 : 0) : $mt['room_revealed'],
                $body['instructions'] ?? $mt['instructions'],
                $id,
            ]);
        json_response(['match' => ['id' => $id]]);
    }
    if ($method === 'DELETE' && preg_match('#^/api/manage/matches/([^/]+)$#', $path, $m)) {
        require_manage_access('manage_matches');
        get_pdo()->prepare('DELETE FROM matches WHERE id = ?')->execute([urldecode($m[1])]);
        json_response(['ok' => true]);
    }
    if ($method === 'POST' && $path === '/api/manage/results') {
        handle_manage_create_result();
    }
    if ($method === 'PATCH' && preg_match('#^/api/manage/results/([^/]+)$#', $path, $m)) {
        require_manage_access('manage_results');
        $body = read_json_body();
        $id = urldecode($m[1]);
        get_pdo()->prepare('UPDATE match_results SET status = COALESCE(?, status), dispute_status = COALESCE(?, dispute_status), updated_at = ? WHERE id = ?')
            ->execute([$body['status'] ?? null, $body['disputeStatus'] ?? null, now_utc_mysql(), $id]);
        json_response(['result' => ['id' => $id]]);
    }
    if ($method === 'POST' && $path === '/api/manage/wallet/adjust') {
        handle_manage_wallet_adjust();
    }
    if ($method === 'PATCH' && preg_match('#^/api/manage/withdrawals/([^/]+)$#', $path, $m)) {
        handle_manage_resolve_withdrawal(urldecode($m[1]));
    }
    if ($method === 'POST' && $path === '/api/manage/rewards') {
        require_manage_access(null, true);
        $body = read_json_body();
        $id = random_id('rew');
        $now = now_utc_mysql();
        get_pdo()->prepare("INSERT INTO rewards (id, name, description, points, tournament_id, tournament_name, winner_username, status, created_at) VALUES (?, ?, ?, ?, ?, '', ?, 'Pending', ?)")
            ->execute([$id, trim((string)($body['name'] ?? '')), trim((string)($body['description'] ?? '')), max(0, (int)($body['points'] ?? 0)), trim((string)($body['tournamentId'] ?? '')), trim((string)($body['winnerUsername'] ?? '')), $now]);
        json_response(['reward' => ['id' => $id, 'name' => trim((string)($body['name'] ?? '')), 'status' => 'Pending', 'createdAt' => $now]], 201);
    }
    if ($method === 'PATCH' && preg_match('#^/api/manage/rewards/([^/]+)$#', $path, $m)) {
        require_manage_access(null, true);
        $body = read_json_body();
        get_pdo()->prepare('UPDATE rewards SET status = COALESCE(?, status), verified_at = ? WHERE id = ?')
            ->execute([$body['status'] ?? null, ($body['status'] ?? '') === 'Completed' ? now_utc_mysql() : null, urldecode($m[1])]);
        json_response(['reward' => ['id' => urldecode($m[1])]]);
    }
    if ($method === 'POST' && $path === '/api/manage/leaderboard/update') {
        require_manage_access(null, true);
        $body = read_json_body();
        get_pdo()->prepare('UPDATE users SET reward_points = reward_points + ? WHERE LOWER(username) = LOWER(?)')
            ->execute([(int)($body['points'] ?? 0), trim((string)($body['username'] ?? ''))]);
        json_response(['ok' => true]);
    }
    if ($method === 'PATCH' && $path === '/api/manage/interior') {
        handle_manage_update_interior();
    }
    if ($method === 'PATCH' && $path === '/api/manage/payment-gateway') {
        handle_manage_update_payment_gateway();
    }
    if ($method === 'POST' && preg_match('#^/api/manage/payment-orders/([^/]+)/resolve$#', $path, $m)) {
        handle_manage_resolve_payment_order(urldecode($m[1]));
    }
    if ($method === 'POST' && $path === '/api/manage/announcements') {
        handle_manage_create_announcement();
    }
    if ($method === 'PATCH' && preg_match('#^/api/manage/announcements/([^/]+)$#', $path, $m)) {
        require_manage_access(null, true);
        $body = read_json_body();
        get_pdo()->prepare('UPDATE announcements SET title = COALESCE(?, title), message = COALESCE(?, message), published = COALESCE(?, published) WHERE id = ?')
            ->execute([$body['title'] ?? null, $body['message'] ?? null, isset($body['published']) ? ($body['published'] ? 1 : 0) : null, urldecode($m[1])]);
        json_response(['announcement' => ['id' => urldecode($m[1])]]);
    }
    if ($method === 'DELETE' && preg_match('#^/api/manage/announcements/([^/]+)$#', $path, $m)) {
        require_manage_access(null, true);
        get_pdo()->prepare('DELETE FROM announcements WHERE id = ?')->execute([urldecode($m[1])]);
        json_response(['ok' => true]);
    }
    if ($method === 'POST' && $path === '/api/manage/notifications/send') {
        handle_manage_send_notification();
    }
    if ($method === 'PATCH' && preg_match('#^/api/manage/tickets/([^/]+)$#', $path, $m)) {
        handle_manage_reply_ticket(urldecode($m[1]));
    }
    if ($method === 'PATCH' && $path === '/api/manage/referrals/settings') {
        require_manage_access(null, true);
        $body = read_json_body();
        $curr = get_referral_settings();
        $next = array_merge($curr, array_intersect_key($body, ['enabled' => 1, 'referrerBonus' => 1, 'refereeBonus' => 1, 'rulesText' => 1]));
        set_setting_json('referralSettings', $next);
        json_response(['referralSettings' => $next]);
    }
    if ($method === 'DELETE' && preg_match('#^/api/manage/sessions/([^/]+)$#', $path, $m)) {
        require_manage_access(null, true);
        get_pdo()->prepare('DELETE FROM user_sessions WHERE id = ?')->execute([urldecode($m[1])]);
        json_response(['ok' => true]);
    }
    if ($method === 'GET' && $path === '/api/manage/backup/json') {
        require_manage_access(null, true);
        $pdo = get_pdo();
        $snapshot = [
            'exportedAt' => now_iso(),
            'appConfig' => get_app_config(),
            'paymentGateway' => sanitize_admin_payment_gateway(),
            'tournaments' => $pdo->query('SELECT * FROM tournaments')->fetchAll(),
            'users' => array_map('format_user_row', $pdo->query('SELECT * FROM users')->fetchAll()),
        ];
        header('Content-Disposition: attachment; filename="battles-game-backup.json"');
        json_response($snapshot);
    }

    if (str_starts_with($path, '/api/')) {
        json_response(['error' => 'API endpoint not found.'], 404);
    }

    // Render native PHP Frontend Views (Admin Panel or Player App)
    define('BATTLES_PHP_APP', true);
    header('Content-Type: text/html; charset=utf-8');
    $isAdminView = (isset($_GET['admin']) && $_GET['admin'] === '1') || str_starts_with($path, '/admin');
    if ($isAdminView) {
        require __DIR__ . '/views/admin_panel.php';
    } else {
        require __DIR__ . '/views/player_app.php';
    }
    exit;
} catch (Throwable $e) {
    json_response(['error' => 'Server error: ' . $e->getMessage()], 500);
}
