<?php
declare(strict_types=1);

require_once __DIR__ . '/config_and_auth.php';
require_once __DIR__ . '/payment_gateway.php';

function handle_admin_auth_status(): void {
    $count = (int)get_pdo()->query('SELECT COUNT(*) FROM admin_accounts')->fetchColumn();
    json_response([
        'superAdminSetupComplete' => $count > 0,
        'defaultEmail' => OWNER_SUPER_ADMIN_EMAIL,
        'envPasscodeConfigured' => env_val('ADMIN_PASSCODE', '') !== '',
    ]);
}

function handle_admin_auth_setup(): void {
    $pdo = get_pdo();
    $count = (int)$pdo->query('SELECT COUNT(*) FROM admin_accounts')->fetchColumn();
    if ($count > 0) {
        json_response(['error' => 'Super Admin account is already configured. Please login.'], 409);
    }

    $body = read_json_body();
    $username = trim((string)($body['username'] ?? ''));
    $email = strtolower(trim((string)($body['email'] ?? '')));
    $password = (string)($body['password'] ?? '');
    $twoFactorPin = trim((string)($body['twoFactorPin'] ?? ''));

    if (strlen($username) < 3 || strlen($username) > 32) {
        json_response(['error' => 'Admin username must be 3–32 characters.'], 400);
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        json_response(['error' => 'Please provide a valid Gmail / email address.'], 400);
    }
    if (strlen($password) < 6 || strlen($password) > 100) {
        json_response(['error' => 'Password must be at least 6 characters.'], 400);
    }
    if ($twoFactorPin !== '' && !preg_match('/^\d{4,6}$/', $twoFactorPin)) {
        json_response(['error' => '2FA PIN must be 4–6 digits.'], 400);
    }

    $id = random_id('adm');
    $now = now_utc_mysql();
    $hash = password_hash($password, PASSWORD_DEFAULT);
    $pinHash = $twoFactorPin !== '' ? password_hash($twoFactorPin, PASSWORD_DEFAULT) : null;

    $pdo->prepare(
        "INSERT INTO admin_accounts (id, username, email, role, avatar_url, password_hash, two_factor_enabled, two_factor_pin_hash, last_login_at)
         VALUES (?, ?, ?, 'super_admin', '', ?, ?, ?, ?)"
    )->execute([$id, $username, $email, $hash, $pinHash ? 1 : 0, $pinHash, $now]);

    $ip = get_client_ip();
    record_login_attempt('admin', $id, $email, $username, 'super_admin', true, $ip);
    $token = create_session_and_token('admin_account', $id, $email, $username, 'super_admin', $ip);
    set_session_cookie($token);

    json_response([
        'token' => $token,
        'actor' => [
            'id' => $id,
            'username' => $username,
            'email' => $email,
            'role' => 'super_admin',
            'avatarUrl' => '',
            'twoFactorEnabled' => (bool)$pinHash,
            'createdAt' => $now,
            'lastLoginAt' => $now,
        ],
        'permissions' => ALL_STAFF_PERMISSIONS,
    ], 201);
}

function handle_admin_auth_login(): void {
    $body = read_json_body();
    $identifier = strtolower(trim((string)($body['identifier'] ?? '')));
    $password = (string)($body['password'] ?? '');
    $twoFactorCode = trim((string)($body['twoFactorCode'] ?? ''));
    $ip = get_client_ip();

    if ($identifier === '' || $password === '') {
        json_response(['error' => 'Gmail / Username and password are required.'], 400);
    }

    $pdo = get_pdo();
    $aStmt = $pdo->prepare('SELECT * FROM admin_accounts WHERE LOWER(email) = ? OR LOWER(username) = ? LIMIT 1');
    $aStmt->execute([$identifier, $identifier]);
    $admin = $aStmt->fetch();

    if ($admin) {
        $nowMs = time() * 1000;
        if (!empty($admin['locked_until']) && (int)$admin['locked_until'] > $nowMs) {
            $mins = (int)ceil(((int)$admin['locked_until'] - $nowMs) / 60000);
            json_response(['error' => "Account locked. Try again in {$mins} minute(s)."], 423);
        }

        if (!password_verify($password, $admin['password_hash'])) {
            $attempts = (int)$admin['failed_attempts'] + 1;
            $lockedUntil = $attempts >= 5 ? ($nowMs + 15 * 60 * 1000) : null;
            $pdo->prepare('UPDATE admin_accounts SET failed_attempts = ?, locked_until = ? WHERE id = ?')
                ->execute([$attempts, $lockedUntil, $admin['id']]);
            record_login_attempt('admin', $admin['id'], $admin['email'], $admin['username'], $admin['role'], false, $ip, "Invalid password ({$attempts}/5)");
            json_response(['error' => "Invalid password ({$attempts}/5 failed attempts)."], 401);
        }

        if (!empty($admin['two_factor_enabled']) && !empty($admin['two_factor_pin_hash'])) {
            if ($twoFactorCode === '') {
                json_response(['requires2FA' => true, 'email' => $admin['email']]);
            }
            if (!password_verify($twoFactorCode, $admin['two_factor_pin_hash'])) {
                record_login_attempt('admin', $admin['id'], $admin['email'], $admin['username'], $admin['role'], false, $ip, 'Invalid 2FA PIN');
                json_response(['error' => 'Invalid 2FA verification PIN.'], 401);
            }
        }

        $now = now_utc_mysql();
        $pdo->prepare('UPDATE admin_accounts SET failed_attempts = 0, locked_until = NULL, last_login_at = ? WHERE id = ?')
            ->execute([$now, $admin['id']]);
        record_login_attempt('admin', $admin['id'], $admin['email'], $admin['username'], $admin['role'], true, $ip);
        $token = create_session_and_token('admin_account', $admin['id'], $admin['email'], $admin['username'], $admin['role'], $ip);
        set_session_cookie($token);

        json_response([
            'token' => $token,
            'actor' => [
                'id' => $admin['id'],
                'username' => $admin['username'],
                'email' => $admin['email'],
                'role' => $admin['role'],
                'avatarUrl' => $admin['avatar_url'],
                'twoFactorEnabled' => (bool)$admin['two_factor_enabled'],
                'createdAt' => $admin['created_at'],
                'lastLoginAt' => $now,
            ],
            'permissions' => ALL_STAFF_PERMISSIONS,
        ]);
    }

    // Check Staff account
    $sStmt = $pdo->prepare('SELECT * FROM staff_members WHERE LOWER(email) = ? OR LOWER(username) = ? LIMIT 1');
    $sStmt->execute([$identifier, $identifier]);
    $staff = $sStmt->fetch();

    if (!$staff) {
        record_login_attempt('staff', 'unknown', $identifier, $identifier, 'staff', false, $ip, 'Unknown account');
        json_response(['error' => 'Invalid Admin/Staff Gmail or password.'], 401);
    }
    if ($staff['status'] !== 'Active') {
        json_response(['error' => 'Staff account is ' . strtolower($staff['status']) . '.'], 403);
    }
    if (!password_verify($password, $staff['password_hash'])) {
        record_login_attempt('staff', $staff['id'], $staff['email'], $staff['username'], 'staff', false, $ip, 'Invalid password');
        json_response(['error' => 'Invalid credentials.'], 401);
    }

    $now = now_utc_mysql();
    $pdo->prepare('UPDATE staff_members SET failed_attempts = 0, locked_until = NULL, last_login_at = ? WHERE id = ?')
        ->execute([$now, $staff['id']]);
    $perms = json_decode((string)$staff['permissions_json'], true) ?: ['view_only'];

    record_login_attempt('staff', $staff['id'], $staff['email'], $staff['username'], 'staff', true, $ip);
    $token = create_session_and_token('staff_account', $staff['id'], $staff['email'], $staff['username'], 'staff', $ip);
    set_session_cookie($token);

    json_response([
        'token' => $token,
        'actor' => [
            'id' => $staff['id'],
            'staffCode' => $staff['staff_code'],
            'username' => $staff['username'],
            'email' => $staff['email'],
            'role' => 'staff',
            'roleTitle' => $staff['role_title'],
            'avatarUrl' => $staff['avatar_url'],
            'permissions' => $perms,
            'status' => $staff['status'],
            'twoFactorEnabled' => (bool)$staff['two_factor_enabled'],
            'createdAt' => $staff['created_at'],
            'lastLoginAt' => $now,
        ],
        'permissions' => $perms,
    ]);
}

function handle_manage_overview(): void {
    $ctx = require_manage_access();
    $actor = $ctx['manageActor'];
    $pdo = get_pdo();

    $usersRaw = $pdo->query('SELECT * FROM users ORDER BY created_at DESC')->fetchAll();
    $users = array_map('format_user_row', $usersRaw);

    $trnsRaw = $pdo->query('SELECT * FROM tournaments ORDER BY created_at DESC')->fetchAll();
    $tournaments = array_map(static fn($t) => format_tournament_row($t, null, true), $trnsRaw);

    $regsRaw = $pdo->query('SELECT * FROM tournament_registrations ORDER BY joined_at DESC')->fetchAll();
    $registrations = array_map(static fn($r) => [
        'id' => $r['id'],
        'tournamentId' => $r['tournament_id'],
        'tournamentName' => $r['tournament_name'],
        'tournamentCode' => $r['tournament_code'],
        'userId' => $r['user_id'],
        'playerUsername' => $r['player_username'],
        'gameUid' => $r['game_uid'],
        'teamName' => $r['team_name'],
        'teamSlot' => $r['team_slot'] !== null ? (int)$r['team_slot'] : null,
        'positionSlot' => $r['position_slot'] !== null ? (int)$r['position_slot'] : null,
        'teamMembers' => json_decode((string)$r['team_members_json'], true) ?: [],
        'entryFee' => (int)$r['entry_fee'],
        'status' => $r['status'],
        'joinedAt' => $r['joined_at'],
    ], $regsRaw);

    $txRaw = $pdo->query('SELECT * FROM wallet_transactions ORDER BY created_at DESC LIMIT 300')->fetchAll();
    $transactions = array_map('format_tx_row', $txRaw);
    $pendingWithdrawals = array_values(array_filter($transactions, static fn($tx) => $tx['type'] === 'withdrawal' && $tx['status'] === 'Pending'));

    $ordersRaw = $pdo->query('SELECT * FROM payment_orders ORDER BY created_at DESC LIMIT 200')->fetchAll();
    $paymentOrders = array_map('format_payment_order_row', $ordersRaw);

    $staffRaw = $pdo->query('SELECT * FROM staff_members ORDER BY created_at DESC')->fetchAll();
    $staffMembers = array_map(static fn($s) => [
        'id' => $s['id'],
        'staffCode' => $s['staff_code'],
        'username' => $s['username'],
        'email' => $s['email'],
        'avatarUrl' => $s['avatar_url'],
        'roleTitle' => $s['role_title'],
        'permissions' => json_decode((string)$s['permissions_json'], true) ?: [],
        'status' => $s['status'],
        'twoFactorEnabled' => (bool)$s['two_factor_enabled'],
        'createdAt' => $s['created_at'],
        'lastLoginAt' => $s['last_login_at'],
    ], $staffRaw);

    $adminRaw = $pdo->query('SELECT * FROM admin_accounts ORDER BY created_at DESC')->fetchAll();
    $adminAccounts = array_map(static fn($a) => [
        'id' => $a['id'],
        'username' => $a['username'],
        'email' => $a['email'],
        'role' => $a['role'],
        'avatarUrl' => $a['avatar_url'],
        'twoFactorEnabled' => (bool)$a['two_factor_enabled'],
        'createdAt' => $a['created_at'],
        'lastLoginAt' => $a['last_login_at'],
    ], $adminRaw);

    $matchesRaw = $pdo->query('SELECT * FROM matches ORDER BY created_at DESC')->fetchAll();
    $matches = array_map(static fn($m) => [
        'id' => $m['id'],
        'code' => $m['code'],
        'tournamentId' => $m['tournament_id'],
        'title' => $m['title'],
        'gameCategory' => $m['game_category'],
        'matchDate' => $m['match_date'],
        'matchTime' => $m['match_time'],
        'matchType' => $m['match_type'],
        'status' => $m['status'],
        'roomId' => $m['room_id'],
        'roomPassword' => $m['room_password'],
        'roomRevealed' => (bool)$m['room_revealed'],
        'instructions' => $m['instructions'] ?? '',
        'createdAt' => $m['created_at'],
    ], $matchesRaw);

    $resultsRaw = $pdo->query('SELECT * FROM match_results ORDER BY created_at DESC')->fetchAll();
    $results = array_map(static fn($r) => [
        'id' => $r['id'],
        'tournamentId' => $r['tournament_id'],
        'matchId' => $r['match_id'],
        'tournamentName' => $r['tournament_name'],
        'playerUserId' => $r['player_user_id'],
        'playerUsername' => $r['player_username'],
        'playerUid' => $r['player_uid'],
        'position' => (int)$r['position'],
        'kills' => (int)$r['kills'],
        'matchPoints' => (int)$r['match_points'],
        'placementPoints' => (int)$r['placement_points'],
        'totalPoints' => (int)$r['total_points'],
        'winnerFlag' => (bool)$r['winner_flag'],
        'screenshotUrl' => $r['screenshot_url'],
        'notes' => $r['notes'] ?? '',
        'status' => $r['status'],
        'disputeStatus' => $r['dispute_status'],
        'disputeNote' => $r['dispute_note'] ?? '',
        'auditTrail' => json_decode((string)$r['audit_trail_json'], true) ?: [],
        'createdAt' => $r['created_at'],
        'updatedAt' => $r['updated_at'],
    ], $resultsRaw);

    $rewardsRaw = $pdo->query('SELECT * FROM rewards ORDER BY created_at DESC')->fetchAll();
    $rewards = array_map(static fn($rw) => [
        'id' => $rw['id'],
        'name' => $rw['name'],
        'description' => $rw['description'] ?? '',
        'points' => (int)$rw['points'],
        'tournamentId' => $rw['tournament_id'],
        'tournamentName' => $rw['tournament_name'],
        'winnerUsername' => $rw['winner_username'],
        'status' => $rw['status'],
        'createdAt' => $rw['created_at'],
        'verifiedAt' => $rw['verified_at'],
    ], $rewardsRaw);

    $annRaw = $pdo->query('SELECT * FROM announcements ORDER BY created_at DESC')->fetchAll();
    $announcements = array_map(static fn($a) => [
        'id' => $a['id'],
        'category' => $a['category'],
        'title' => $a['title'],
        'message' => $a['message'],
        'published' => (bool)$a['published'],
        'createdAt' => $a['created_at'],
    ], $annRaw);

    $tkRaw = $pdo->query('SELECT * FROM support_tickets ORDER BY created_at DESC')->fetchAll();
    $tickets = array_map(static fn($t) => [
        'id' => $t['id'],
        'userId' => $t['user_id'],
        'username' => $t['username'],
        'category' => $t['category'],
        'subject' => $t['subject'],
        'matchCode' => $t['match_code'],
        'message' => $t['message'],
        'status' => $t['status'],
        'reply' => $t['reply'],
        'assignedStaffId' => $t['assigned_staff_id'],
        'assignedStaffName' => $t['assigned_staff_name'],
        'adminNotes' => $t['admin_notes'] ?? '',
        'history' => json_decode((string)$t['history_json'], true) ?: [],
        'createdAt' => $t['created_at'],
        'updatedAt' => $t['updated_at'],
    ], $tkRaw);

    $refRaw = $pdo->query('SELECT * FROM referrals ORDER BY created_at DESC')->fetchAll();
    $referrals = array_map(static fn($rf) => [
        'id' => $rf['id'],
        'referrerUserId' => $rf['referrer_user_id'],
        'referredUserId' => $rf['referred_user_id'],
        'referredUsername' => $rf['referred_username'],
        'referrerUsername' => $rf['referrer_username'],
        'bonusAwarded' => (int)$rf['bonus_awarded'],
        'status' => $rf['status'],
        'createdAt' => $rf['created_at'],
    ], $refRaw);

    $lhRaw = $pdo->query('SELECT * FROM login_history ORDER BY created_at DESC LIMIT 80')->fetchAll();
    $loginHistory = array_map(static fn($l) => [
        'id' => $l['id'],
        'actorType' => $l['actor_type'],
        'actorId' => $l['actor_id'],
        'email' => $l['email'],
        'username' => $l['username'],
        'role' => $l['role'],
        'success' => (bool)$l['success'],
        'reason' => $l['reason'],
        'ip' => $l['ip_address'],
        'createdAt' => $l['created_at'],
    ], $lhRaw);

    $audRaw = $pdo->query('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 80')->fetchAll();
    $auditLogs = array_map(static fn($a) => [
        'id' => $a['id'],
        'actorType' => $a['actor_type'],
        'actorId' => $a['actor_id'],
        'actorEmail' => $a['actor_email'],
        'actorUsername' => $a['actor_username'],
        'action' => $a['action'],
        'module' => $a['module'],
        'target' => $a['target'],
        'details' => $a['details'],
        'createdAt' => $a['created_at'],
    ], $audRaw);

    $sesRaw = $pdo->query('SELECT id, actor_type, actor_id, email, username, role, ip_address, created_at, last_seen_at, expires_at FROM user_sessions ORDER BY last_seen_at DESC LIMIT 50')->fetchAll();
    $activeSessions = array_map(static fn($s) => [
        'id' => $s['id'],
        'actorType' => $s['actor_type'] === 'admin_account' ? 'admin' : ($s['actor_type'] === 'staff_account' ? 'staff' : 'user'),
        'actorId' => $s['actor_id'],
        'email' => $s['email'],
        'username' => $s['username'],
        'role' => $s['role'],
        'ip' => $s['ip_address'],
        'createdAt' => $s['created_at'],
        'lastSeenAt' => $s['last_seen_at'],
        'expiresAt' => (int)$s['expires_at'],
    ], $sesRaw);

    $activeUsers = count(array_filter($users, static fn($u) => $u['accountStatus'] === 'Verified' || $u['accountStatus'] === 'Active'));
    $blockedUsers = count(array_filter($users, static fn($u) => in_array($u['accountStatus'], ['Blocked', 'Restricted', 'Suspended'], true)));
    $ongoingTrn = count(array_filter($tournaments, static fn($t) => $t['matchStatus'] === 'Ongoing'));
    $upcomingTrn = count(array_filter($tournaments, static fn($t) => $t['matchStatus'] === 'Upcoming'));
    $completedTrn = count(array_filter($tournaments, static fn($t) => $t['matchStatus'] === 'Completed'));
    $cancelledTrn = count(array_filter($tournaments, static fn($t) => $t['matchStatus'] === 'Cancelled'));

    json_response([
        'actor' => [
            'kind' => $actor['kind'],
            'id' => $actor['id'],
            'email' => $actor['email'],
            'username' => $actor['username'],
            'role' => $actor['role'],
            'roleTitle' => $actor['roleTitle'] ?? null,
            'permissions' => $actor['permissions'],
            'avatarUrl' => $actor['avatarUrl'],
            'twoFactorEnabled' => $actor['twoFactorEnabled'],
            'lastLoginAt' => $actor['lastLoginAt'],
        ],
        'kpis' => [
            'totalUsers' => count($users),
            'activeUsers' => $activeUsers,
            'blockedUsers' => $blockedUsers,
            'totalStaff' => count($staffMembers),
            'totalTournaments' => count($tournaments),
            'ongoingTournaments' => $ongoingTrn,
            'upcomingTournaments' => $upcomingTrn,
            'completedTournaments' => $completedTrn,
            'cancelledTournaments' => $cancelledTrn,
            'totalRegisteredPlayers' => count(array_filter($registrations, static fn($r) => $r['status'] !== 'Refunded')),
            'totalMatches' => count($matches) + count($tournaments),
            'totalWinners' => count(array_filter($results, static fn($r) => $r['winnerFlag'])),
            'pendingResults' => count(array_filter($tournaments, static fn($t) => $t['resultStatus'] === 'Pending')),
            'openTickets' => count(array_filter($tickets, static fn($t) => $t['status'] !== 'Resolved' && $t['status'] !== 'Closed')),
            'totalTickets' => count($tickets),
        ],
        'analytics' => [
            'daily' => ['labels' => ['D-6','D-5','D-4','D-3','D-2','D-1','Today'], 'users' => [0,0,0,0,0,0,count($users)], 'tournaments' => [0,0,0,0,0,0,count($tournaments)]],
            'weekly' => ['labels' => ['W-3','W-2','W-1','This Wk'], 'users' => [0,0,0,count($users)], 'tournaments' => [0,0,0,count($tournaments)]],
            'monthly' => ['labels' => ['M-3','M-2','M-1','Current'], 'users' => [0,0,0,count($users)], 'tournaments' => [0,0,0,count($tournaments)]],
        ],
        'tournaments' => $tournaments,
        'matches' => $matches,
        'results' => $results,
        'rewards' => $rewards,
        'registrations' => $registrations,
        'transactions' => $transactions,
        'pendingWithdrawals' => $pendingWithdrawals,
        'users' => $users,
        'staffMembers' => $staffMembers,
        'adminAccounts' => $adminAccounts,
        'announcements' => $announcements,
        'notifications' => [],
        'tickets' => $tickets,
        'referrals' => $referrals,
        'referralSettings' => get_referral_settings(),
        'leaderboardHistory' => [],
        'loginHistory' => $loginHistory,
        'auditLogs' => $auditLogs,
        'activeSessions' => $activeSessions,
        'paymentGateway' => sanitize_admin_payment_gateway(),
        'paymentOrders' => $paymentOrders,
    ]);
}

function handle_manage_update_interior(): void {
    $ctx = require_manage_access(null, true);
    $body = read_json_body();
    $cfg = get_app_config();

    $stringFields = [
        'appName', 'appDescription', 'appVersion', 'supportContact', 'supportTiming',
        'telegramLink', 'whatsappLink', 'instagramLink', 'youtubeLink',
        'privacyPolicy', 'termsConditions', 'rulesText', 'aboutUs',
        'loginHeadingLine1', 'loginHeadingLine2',
    ];
    foreach ($stringFields as $f) {
        if (isset($body[$f]) && is_string($body[$f])) {
            $cfg[$f] = trim($body[$f]);
        }
    }
    foreach (['appLogoUrl', 'appIconUrl', 'loginLogoUrl'] as $uf) {
        if (isset($body[$uf]) && is_string($body[$uf])) {
            if (!is_safe_asset_url($body[$uf])) {
                json_response(['error' => "Invalid URL scheme for {$uf}."], 400);
            }
            $cfg[$uf] = trim($body[$uf]);
        }
    }
    foreach (['homeBgColor', 'loginBgColor', 'loginAccentColor'] as $cf) {
        if (isset($body[$cf]) && is_string($body[$cf])) {
            if (!is_safe_hex_color($body[$cf])) {
                json_response(['error' => "Invalid hex color for {$cf}."], 400);
            }
            $cfg[$cf] = trim($body[$cf]);
        }
    }
    foreach (['maintenanceMode', 'registrationEnabled', 'loginEnabled'] as $bf) {
        if (isset($body[$bf]) && is_bool($body[$bf])) {
            $cfg[$bf] = $body[$bf];
        }
    }
    if (isset($body['banners']) && is_array($body['banners'])) {
        $cfg['banners'] = $body['banners'];
    }
    if (isset($body['gameTiles']) && is_array($body['gameTiles'])) {
        $cfg['gameTiles'] = $body['gameTiles'];
    }

    set_setting_json('appConfig', $cfg);
    record_audit($ctx['manageActor'], 'UPDATE_INTERIOR', 'Settings', 'appConfig', 'Updated app interior & theme settings');
    json_response(['appConfig' => $cfg]);
}

function handle_manage_update_payment_gateway(): void {
    $ctx = require_manage_access(null, true);
    $body = read_json_body();
    $cfg = get_payment_gateway_config();

    if (isset($body['enabled']) && is_bool($body['enabled'])) {
        $cfg['enabled'] = $body['enabled'];
    }
    if (isset($body['provider']) && in_array($body['provider'], ['upi_gateway', 'cashfree', 'razorpay', 'custom_webhook'], true)) {
        $cfg['provider'] = $body['provider'];
    }
    if (isset($body['displayName']) && is_string($body['displayName'])) {
        $cfg['displayName'] = substr(trim($body['displayName']), 0, 60) ?: 'UPI Payment Gateway';
    }
    if (!empty($body['clearApiToken'])) {
        $cfg['apiToken'] = '';
    } elseif (isset($body['apiToken']) && is_string($body['apiToken']) && trim($body['apiToken']) !== '') {
        $cfg['apiToken'] = trim($body['apiToken']);
    }
    if (!empty($body['clearApiSecret'])) {
        $cfg['apiSecret'] = '';
    } elseif (isset($body['apiSecret']) && is_string($body['apiSecret']) && trim($body['apiSecret']) !== '') {
        $cfg['apiSecret'] = trim($body['apiSecret']);
    }

    if (isset($body['createOrderUrl']) && is_string($body['createOrderUrl'])) {
        $url = trim($body['createOrderUrl']);
        if ($url !== '' && !is_safe_external_https_url($url)) {
            json_response(['error' => 'Create-Order URL must be a valid public https:// URL.'], 400);
        }
        $cfg['createOrderUrl'] = $url;
    }
    if (isset($body['checkStatusUrl']) && is_string($body['checkStatusUrl'])) {
        $url = trim($body['checkStatusUrl']);
        if ($url !== '' && !is_safe_external_https_url($url)) {
            json_response(['error' => 'Check-Status URL must be a valid public https:// URL.'], 400);
        }
        $cfg['checkStatusUrl'] = $url;
    }
    if (isset($body['minDeposit']) && is_numeric($body['minDeposit'])) {
        $cfg['minDeposit'] = max(10, (int)$body['minDeposit']);
    }
    if (isset($body['maxDeposit']) && is_numeric($body['maxDeposit'])) {
        $cfg['maxDeposit'] = max((int)$cfg['minDeposit'], min(500000, (int)$body['maxDeposit']));
    }
    $cfg['updatedAt'] = now_iso();

    set_setting_json('paymentGateway', $cfg);
    record_audit($ctx['manageActor'], 'UPDATE_PAYMENT_GATEWAY', 'Finance', 'paymentGateway', 'Updated payment gateway API token & settings');
    json_response(['paymentGateway' => sanitize_admin_payment_gateway()]);
}

function handle_manage_resolve_payment_order(string $orderId): void {
    $ctx = require_manage_access(null, true);
    $body = read_json_body();
    $decision = ($body['decision'] ?? '') === 'reject' ? 'reject' : 'approve';

    $pdo = get_pdo();
    $stmt = $pdo->prepare('SELECT * FROM payment_orders WHERE id = ? LIMIT 1');
    $stmt->execute([$orderId]);
    $order = $stmt->fetch();
    if (!$order) {
        json_response(['error' => 'Payment order not found.'], 404);
    }
    if ($order['status'] !== 'Pending') {
        json_response(['error' => 'Only pending orders can be resolved.'], 400);
    }

    if ($decision === 'approve') {
        $done = finalize_order_success($order['id'], $order['gateway_txn_id'], 'Verified manually by Admin (' . $ctx['manageActor']['email'] . ')');
        record_audit($ctx['manageActor'], 'APPROVE_PAYMENT_ORDER', 'Finance', $order['id'], "Approved ₹{$order['amount']} for {$order['username']}");
        json_response(['order' => $done['order']]);
    } else {
        $failed = finalize_order_failed($order['id'], 'Rejected by Admin (' . $ctx['manageActor']['email'] . ')');
        record_audit($ctx['manageActor'], 'REJECT_PAYMENT_ORDER', 'Finance', $order['id'], "Rejected ₹{$order['amount']} for {$order['username']}");
        json_response(['order' => $failed]);
    }
}

function handle_manage_create_tournament(): void {
    $ctx = require_manage_access('manage_tournaments');
    $body = read_json_body();
    $name = trim((string)($body['name'] ?? ''));
    if (strlen($name) < 3) {
        json_response(['error' => 'Tournament name is required (min 3 chars).'], 400);
    }
    $bannerUrl = trim((string)($body['bannerUrl'] ?? ''));
    if ($bannerUrl !== '' && !is_safe_asset_url($bannerUrl)) {
        json_response(['error' => 'Invalid banner URL.'], 400);
    }

    $id = random_id('trn');
    $code = 'BG-' . random_int(1000, 9999);
    $rulesArr = array_values(array_filter(array_map('trim', explode("\n", (string)($body['rulesText'] ?? "No hacks\nValid UID required")))));
    $prizePool = max(0, (int)($body['prizePool'] ?? 0));

    $pdo = get_pdo();
    $pdo->prepare(
        "INSERT INTO tournaments (id, code, name, description, game_category, game_mode, map_name, match_type, entry_fee, prize_pool, per_kill_reward, total_slots, match_date, match_time, reg_start_time, reg_end_time, entry_requirements, registration_status, match_status, published, banner_url, rules_json, prize_distribution_json, room_id, room_password)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Open', 'Upcoming', ?, ?, ?, ?, ?, ?)"
    )->execute([
        $id,
        $code,
        $name,
        trim((string)($body['description'] ?? '')),
        trim((string)($body['gameCategory'] ?? 'BR FULL MAP')),
        trim((string)($body['gameMode'] ?? 'Battle Royale')),
        trim((string)($body['mapName'] ?? 'Bermuda')),
        in_array($body['matchType'] ?? 'Solo', ['Solo', 'Duo', 'Squad'], true) ? $body['matchType'] : 'Solo',
        max(0, (int)($body['entryFee'] ?? 0)),
        $prizePool,
        max(0, (int)($body['perKillReward'] ?? 0)),
        max(2, (int)($body['totalSlots'] ?? 48)),
        trim((string)($body['matchDate'] ?? gmdate('Y-m-d'))),
        trim((string)($body['matchTime'] ?? '08:00 PM')),
        trim((string)($body['regStartTime'] ?? '')),
        trim((string)($body['regEndTime'] ?? '')),
        trim((string)($body['entryRequirements'] ?? '')),
        isset($body['published']) && $body['published'] === false ? 0 : 1,
        $bannerUrl ?: 'https://picsum.photos/seed/bgarena/800/450',
        json_encode($rulesArr),
        json_encode([['rank' => '#1 Winner', 'reward' => '₹' . $prizePool]]),
        trim((string)($body['roomId'] ?? '')),
        trim((string)($body['roomPassword'] ?? '')),
    ]);

    record_audit($ctx['manageActor'], 'CREATE_TOURNAMENT', 'Tournaments', $code, "Created tournament {$name}");
    $stmt = $pdo->prepare('SELECT * FROM tournaments WHERE id = ? LIMIT 1');
    $stmt->execute([$id]);
    json_response(['tournament' => format_tournament_row($stmt->fetch(), null, true)], 201);
}

function handle_manage_update_tournament(string $id): void {
    $ctx = require_manage_access('manage_tournaments');
    $body = read_json_body();
    $pdo = get_pdo();
    $stmt = $pdo->prepare('SELECT * FROM tournaments WHERE id = ? LIMIT 1');
    $stmt->execute([$id]);
    $trn = $stmt->fetch();
    if (!$trn) {
        json_response(['error' => 'Tournament not found.'], 404);
    }

    $fields = [
        'name' => $body['name'] ?? $trn['name'],
        'game_category' => $body['gameCategory'] ?? $trn['game_category'],
        'map_name' => $body['mapName'] ?? $trn['map_name'],
        'match_date' => $body['matchDate'] ?? $trn['match_date'],
        'match_time' => $body['matchTime'] ?? $trn['match_time'],
        'registration_status' => $body['registrationStatus'] ?? $trn['registration_status'],
        'match_status' => $body['matchStatus'] ?? $trn['match_status'],
        'room_id' => $body['roomId'] ?? $trn['room_id'],
        'room_password' => $body['roomPassword'] ?? $trn['room_password'],
        'room_revealed' => isset($body['roomRevealed']) ? ($body['roomRevealed'] ? 1 : 0) : $trn['room_revealed'],
        'match_instructions' => $body['matchInstructions'] ?? $trn['match_instructions'],
        'result_status' => $body['resultStatus'] ?? $trn['result_status'],
        'winner_info' => $body['winnerInfo'] ?? $trn['winner_info'],
        'published' => isset($body['published']) ? ($body['published'] ? 1 : 0) : $trn['published'],
    ];

    $pdo->prepare(
        'UPDATE tournaments SET name=?, game_category=?, map_name=?, match_date=?, match_time=?, registration_status=?, match_status=?, room_id=?, room_password=?, room_revealed=?, match_instructions=?, result_status=?, winner_info=?, published=? WHERE id=?'
    )->execute([...array_values($fields), $id]);

    $fresh = $pdo->prepare('SELECT * FROM tournaments WHERE id = ? LIMIT 1');
    $fresh->execute([$id]);
    json_response(['tournament' => format_tournament_row($fresh->fetch(), null, true)]);
}

function handle_manage_create_result(): void {
    $ctx = require_manage_access('manage_results');
    $body = read_json_body();
    $tournamentId = trim((string)($body['tournamentId'] ?? ''));
    $username = trim((string)($body['playerUsername'] ?? ''));
    $kills = max(0, (int)($body['kills'] ?? 0));
    $matchPoints = (int)($body['matchPoints'] ?? 0);
    $placementPoints = (int)($body['placementPoints'] ?? 0);
    $totalPoints = $matchPoints + $placementPoints;
    $winnerFlag = !empty($body['winnerFlag']);
    $status = ($body['status'] ?? 'Published') === 'Draft' ? 'Draft' : 'Published';

    $pdo = get_pdo();
    $tStmt = $pdo->prepare('SELECT * FROM tournaments WHERE id = ? LIMIT 1');
    $tStmt->execute([$tournamentId]);
    $trn = $tStmt->fetch();
    if (!$trn) {
        json_response(['error' => 'Tournament not found.'], 404);
    }

    $uStmt = $pdo->prepare('SELECT * FROM users WHERE LOWER(username) = LOWER(?) LIMIT 1');
    $uStmt->execute([$username]);
    $user = $uStmt->fetch();

    $id = random_id('res');
    $now = now_utc_mysql();

    $pdo->beginTransaction();
    try {
        $pdo->prepare(
            "INSERT INTO match_results (id, tournament_id, match_id, tournament_name, player_user_id, player_username, player_uid, position, kills, match_points, placement_points, total_points, winner_flag, screenshot_url, notes, status, dispute_status, audit_trail_json, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'None', ?, ?, ?)"
        )->execute([
            $id,
            $tournamentId,
            $body['matchId'] ?? null,
            $trn['name'],
            $user ? $user['id'] : null,
            $username,
            trim((string)($body['playerUid'] ?? '')),
            max(1, (int)($body['position'] ?? 1)),
            $kills,
            $matchPoints,
            $placementPoints,
            $totalPoints,
            $winnerFlag ? 1 : 0,
            trim((string)($body['screenshotUrl'] ?? '')),
            trim((string)($body['notes'] ?? '')),
            $status,
            json_encode([['at' => now_iso(), 'actor' => $ctx['manageActor']['email'], 'note' => "Created ({$status})"]]),
            $now,
            $now,
        ]);

        if ($status === 'Published' && $user) {
            $killReward = $kills * (int)$trn['per_kill_reward'];
            $totalCredit = $killReward + $totalPoints;
            $pdo->prepare(
                'UPDATE users SET total_kills = total_kills + ?, total_wins = total_wins + ?, total_earnings = total_earnings + ?, wallet_balance = wallet_balance + ? WHERE id = ?'
            )->execute([$kills, $winnerFlag ? 1 : 0, $totalCredit, $totalCredit, $user['id']]);

            if ($totalCredit > 0) {
                $pdo->prepare(
                    "INSERT INTO wallet_transactions (id, user_id, tx_type, direction, amount, title, reference_id, status, created_at)
                     VALUES (?, ?, 'prize', 'credit', ?, ?, ?, 'Completed', ?)"
                )->execute([random_id('tx'), $user['id'], $totalCredit, 'Match Prize · ' . $trn['name'], $trn['code'], $now]);
            }
        }
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        json_response(['error' => $e->getMessage()], 500);
    }

    json_response(['result' => ['id' => $id, 'tournamentId' => $tournamentId, 'playerUsername' => $username, 'totalPoints' => $totalPoints, 'status' => $status]], 201);
}

function handle_manage_wallet_adjust(): void {
    $ctx = require_manage_access(null, true);
    $body = read_json_body();
    $userId = trim((string)($body['userId'] ?? ''));
    $direction = ($body['direction'] ?? 'credit') === 'debit' ? 'debit' : 'credit';
    $amount = max(1, (int)($body['amount'] ?? 0));
    $reason = trim((string)($body['reason'] ?? 'Admin Adjustment'));

    $pdo = get_pdo();
    $pdo->beginTransaction();
    try {
        $uStmt = $pdo->prepare('SELECT * FROM users WHERE id = ? FOR UPDATE');
        $uStmt->execute([$userId]);
        $user = $uStmt->fetch();
        if (!$user) {
            throw new RuntimeException('User not found.', 404);
        }
        if ($direction === 'debit' && (int)$user['wallet_balance'] < $amount) {
            throw new RuntimeException('Insufficient user balance for debit.', 400);
        }

        $delta = $direction === 'credit' ? $amount : -$amount;
        $pdo->prepare('UPDATE users SET wallet_balance = wallet_balance + ? WHERE id = ?')->execute([$delta, $userId]);

        $txId = random_id('tx');
        $now = now_utc_mysql();
        $pdo->prepare(
            "INSERT INTO wallet_transactions (id, user_id, tx_type, direction, amount, title, reference_id, status, created_at)
             VALUES (?, ?, 'adjustment', ?, ?, ?, ?, 'Completed', ?)"
        )->execute([$txId, $userId, $direction, $amount, $reason, 'ADM-' . random_int(1000, 9999), $now]);

        $pdo->commit();
        $txStmt = $pdo->prepare('SELECT * FROM wallet_transactions WHERE id = ? LIMIT 1');
        $txStmt->execute([$txId]);
        $uFresh = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
        $uFresh->execute([$userId]);
        json_response(['transaction' => format_tx_row($txStmt->fetch()), 'user' => format_user_row($uFresh->fetch())]);
    } catch (Throwable $e) {
        $pdo->rollBack();
        json_response(['error' => $e->getMessage()], 400);
    }
}

function handle_manage_resolve_withdrawal(string $txId): void {
    $ctx = require_manage_access(null, true);
    $body = read_json_body();
    $decision = ($body['decision'] ?? '') === 'reject' ? 'reject' : 'approve';
    $pdo = get_pdo();

    $pdo->beginTransaction();
    try {
        $tStmt = $pdo->prepare("SELECT * FROM wallet_transactions WHERE id = ? AND tx_type = 'withdrawal' FOR UPDATE");
        $tStmt->execute([$txId]);
        $tx = $tStmt->fetch();
        if (!$tx || $tx['status'] !== 'Pending') {
            throw new RuntimeException('Pending withdrawal not found.', 404);
        }

        if ($decision === 'approve') {
            $pdo->prepare("UPDATE wallet_transactions SET status = 'Completed' WHERE id = ?")->execute([$txId]);
        } else {
            $pdo->prepare("UPDATE wallet_transactions SET status = 'Rejected' WHERE id = ?")->execute([$txId]);
            $pdo->prepare('UPDATE users SET wallet_balance = wallet_balance + ? WHERE id = ?')->execute([(int)$tx['amount'], $tx['user_id']]);
        }
        $pdo->commit();
        $fresh = $pdo->prepare('SELECT * FROM wallet_transactions WHERE id = ? LIMIT 1');
        $fresh->execute([$txId]);
        json_response(['transaction' => format_tx_row($fresh->fetch())]);
    } catch (Throwable $e) {
        $pdo->rollBack();
        json_response(['error' => $e->getMessage()], 400);
    }
}
