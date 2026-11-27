<?php
declare(strict_types=1);

require_once __DIR__ . '/config_and_auth.php';
require_once __DIR__ . '/payment_gateway.php';

function handle_register(): void {
    $appConfig = get_app_config();
    if (!empty($appConfig['maintenanceMode'])) {
        json_response(['error' => 'Platform is currently in maintenance mode. Try again shortly.'], 503);
    }
    if (isset($appConfig['registrationEnabled']) && $appConfig['registrationEnabled'] === false) {
        json_response(['error' => 'New player registrations are temporarily disabled by Admin.'], 403);
    }

    $body = read_json_body();
    $fullName = trim((string)($body['fullName'] ?? ''));
    $username = trim((string)($body['username'] ?? ''));
    $email = strtolower(trim((string)($body['email'] ?? '')));
    $mobile = trim((string)preg_replace('/^\+\d{1,3}/', '', preg_replace('/\s+/', '', (string)($body['mobile'] ?? ''))));
    $rawUid = trim((string)($body['gameUid'] ?? ''));
    $gameUid = $rawUid !== '' ? $rawUid : (string)random_int(10000000, 99999999);
    $password = (string)($body['password'] ?? '');
    $referralInput = strtoupper(trim((string)($body['referralCode'] ?? '')));

    if (strlen($fullName) < 2 || strlen($fullName) > 60) {
        json_response(['error' => 'Full name must be between 2 and 60 characters.'], 400);
    }
    if (!preg_match('/^[a-zA-Z0-9_]{3,20}$/', $username)) {
        json_response(['error' => 'Username must be 3–20 alphanumeric or underscore characters.'], 400);
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        json_response(['error' => 'Please provide a valid email address.'], 400);
    }
    if (!preg_match('/^\d{8,14}$/', $mobile)) {
        json_response(['error' => 'Mobile number must be 8–14 digits.'], 400);
    }
    if ($rawUid !== '' && !preg_match('/^\d{8,12}$/', $rawUid)) {
        json_response(['error' => 'Free Fire UID must be 8–12 digits.'], 400);
    }
    if (strlen($password) < 6 || strlen($password) > 100) {
        json_response(['error' => 'Password must be at least 6 characters.'], 400);
    }

    $pdo = get_pdo();
    $dup = $pdo->prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?) LIMIT 1');
    $dup->execute([$username, $email]);
    if ($dup->fetch()) {
        json_response(['error' => 'Username or email is already registered.'], 409);
    }

    $refSettings = get_referral_settings();
    $initialBonus = 250;
    $referredByUser = null;
    $refBonus = !empty($refSettings['enabled']) ? (int)($refSettings['refereeBonus'] ?? 50) : 0;
    $referrerBonus = !empty($refSettings['enabled']) ? (int)($refSettings['referrerBonus'] ?? 50) : 0;

    if ($referralInput !== '' && !empty($refSettings['enabled'])) {
        $rStmt = $pdo->prepare('SELECT * FROM users WHERE UPPER(username) = ? OR UPPER(referral_code) = ? LIMIT 1');
        $rStmt->execute([$referralInput, $referralInput]);
        $referredByUser = $rStmt->fetch() ?: null;
        if ($referredByUser) {
            $initialBonus += $refBonus;
        }
    }

    $userId = random_id('usr');
    $now = now_utc_mysql();
    $today = gmdate('Y-m-d');
    $passwordHash = password_hash($password, PASSWORD_DEFAULT);

    $pdo->beginTransaction();
    try {
        $pdo->prepare(
            "INSERT INTO users (id, full_name, username, email, mobile, game_name, game_uid, avatar_id, password_hash, role, account_status, wallet_balance, reward_points, referral_code, referred_by, claimed_achievements_json, importance_notice_enabled, registration_date, last_active_at)
             VALUES (?, ?, ?, ?, ?, 'Free Fire MAX', ?, 'crest-cyan', ?, 'user', 'Verified', ?, 50, ?, ?, '[]', 1, ?, ?)"
        )->execute([
            $userId,
            $fullName,
            $username,
            $email,
            $mobile,
            $gameUid,
            $passwordHash,
            $initialBonus,
            $username, // Username IS the refer code
            $referredByUser ? $referredByUser['referral_code'] : null,
            $today,
            $now,
        ]);

        $pdo->prepare(
            "INSERT INTO wallet_transactions (id, user_id, tx_type, direction, amount, title, reference_id, status, created_at)
             VALUES (?, ?, 'bonus', 'credit', 250, 'Welcome Demo Coins Bonus', 'WELCOME-250', 'Completed', ?)"
        )->execute([random_id('tx'), $userId, $now]);

        $pdo->prepare(
            "INSERT INTO notifications (id, user_id, category, title, message, is_read, created_at)
             VALUES (?, ?, 'System', ?, 'Your verified player profile is active with 250 demo coins.', 0, ?)"
        )->execute([random_id('ntf'), $userId, 'Welcome to ' . ($appConfig['appName'] ?? 'Battles Game'), $now]);

        if ($referredByUser && $referrerBonus > 0) {
            $pdo->prepare('UPDATE users SET reward_points = reward_points + ?, wallet_balance = wallet_balance + ? WHERE id = ?')
                ->execute([$referrerBonus, $referrerBonus, $referredByUser['id']]);
            $pdo->prepare(
                "INSERT INTO referrals (id, referrer_user_id, referred_user_id, referred_username, referrer_username, bonus_awarded, status, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, 'Completed', ?)"
            )->execute([random_id('ref'), $referredByUser['id'], $userId, $username, $referredByUser['username'], $referrerBonus, $now]);
            $pdo->prepare(
                "INSERT INTO wallet_transactions (id, user_id, tx_type, direction, amount, title, reference_id, status, created_at)
                 VALUES (?, ?, 'bonus', 'credit', ?, ?, ?, 'Completed', ?)"
            )->execute([random_id('tx'), $referredByUser['id'], $referrerBonus, "Referral Bonus ({$username})", $username, $now]);

            if ($refBonus > 0) {
                $pdo->prepare(
                    "INSERT INTO wallet_transactions (id, user_id, tx_type, direction, amount, title, reference_id, status, created_at)
                     VALUES (?, ?, 'bonus', 'credit', ?, ?, ?, 'Completed', ?)"
                )->execute([random_id('tx'), $userId, $refBonus, "Referral Sign-Up Bonus ({$referredByUser['referral_code']})", $referredByUser['referral_code'], $now]);
            }
        }

        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        json_response(['error' => 'Registration failed: ' . $e->getMessage()], 500);
    }

    $ip = get_client_ip();
    record_login_attempt('user', $userId, $email, $username, 'user', true, $ip);
    $token = create_session_and_token('user', $userId, $email, $username, 'user', $ip);
    set_session_cookie($token);

    $uStmt = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
    $uStmt->execute([$userId]);
    json_response(['token' => $token, 'user' => format_user_row($uStmt->fetch())], 201);
}

function handle_login(): void {
    $appConfig = get_app_config();
    if (!empty($appConfig['maintenanceMode'])) {
        json_response(['error' => 'App is currently in maintenance mode.'], 503);
    }
    if (isset($appConfig['loginEnabled']) && $appConfig['loginEnabled'] === false) {
        json_response(['error' => 'Player logins are temporarily disabled by Admin.'], 403);
    }

    $body = read_json_body();
    $identifier = strtolower(trim((string)($body['identifier'] ?? '')));
    $normalizedPhone = preg_replace('/^\+\d{1,3}/', '', preg_replace('/\s+/', '', $identifier));
    $password = (string)($body['password'] ?? '');

    if ($identifier === '' || $password === '') {
        json_response(['error' => 'Email, mobile number, or username and password are required.'], 400);
    }

    $pdo = get_pdo();
    $stmt = $pdo->prepare(
        'SELECT * FROM users WHERE LOWER(email) = ? OR LOWER(username) = ? OR (LENGTH(?) >= 8 AND mobile = ?) LIMIT 1'
    );
    $stmt->execute([$identifier, $identifier, $normalizedPhone, $normalizedPhone]);
    $user = $stmt->fetch();
    $ip = get_client_ip();

    if (!$user || !password_verify($password, $user['password_hash'])) {
        record_login_attempt('user', $user['id'] ?? 'unknown', $identifier, $user['username'] ?? $identifier, 'user', false, $ip, 'Invalid credentials');
        json_response(['error' => 'Invalid credentials.'], 401);
    }

    if (in_array($user['account_status'], ['Restricted', 'Blocked', 'Suspended'], true)) {
        json_response(['error' => 'This account is currently ' . strtolower($user['account_status']) . '.'], 403);
    }

    $pdo->prepare('UPDATE users SET last_active_at = ? WHERE id = ?')->execute([now_utc_mysql(), $user['id']]);
    record_login_attempt('user', $user['id'], $user['email'], $user['username'], $user['role'], true, $ip);
    $token = create_session_and_token('user', $user['id'], $user['email'], $user['username'], $user['role'], $ip);
    set_session_cookie($token);

    json_response(['token' => $token, 'user' => format_user_row($user)]);
}

function handle_logout(): void {
    $extracted = extract_auth_token();
    revoke_session_by_token($extracted['token']);
    clear_session_cookie();
    json_response(['ok' => true]);
}

function handle_me_summary(): void {
    $ctx = require_auth();
    $user = $ctx['user'];
    $pdo = get_pdo();

    $rStmt = $pdo->prepare('SELECT * FROM tournament_registrations WHERE user_id = ? ORDER BY joined_at DESC');
    $rStmt->execute([$user['id']]);
    $regs = array_map(static fn($r) => [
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
    ], $rStmt->fetchAll());

    $tStmt = $pdo->prepare('SELECT * FROM wallet_transactions WHERE user_id = ? ORDER BY created_at DESC');
    $tStmt->execute([$user['id']]);
    $txs = array_map('format_tx_row', $tStmt->fetchAll());

    $nStmt = $pdo->prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC');
    $nStmt->execute([$user['id']]);
    $ntfs = array_map(static fn($n) => [
        'id' => $n['id'],
        'userId' => $n['user_id'],
        'category' => $n['category'],
        'title' => $n['title'],
        'message' => $n['message'],
        'read' => (bool)$n['is_read'],
        'createdAt' => $n['created_at'],
    ], $nStmt->fetchAll());

    $tkStmt = $pdo->prepare('SELECT * FROM support_tickets WHERE user_id = ? ORDER BY created_at DESC');
    $tkStmt->execute([$user['id']]);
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
        'createdAt' => $t['created_at'],
        'updatedAt' => $t['updated_at'],
    ], $tkStmt->fetchAll());

    $refStmt = $pdo->prepare('SELECT * FROM referrals WHERE referrer_user_id = ? ORDER BY created_at DESC');
    $refStmt->execute([$user['id']]);
    $referrals = array_map(static fn($rf) => [
        'id' => $rf['id'],
        'referrerUserId' => $rf['referrer_user_id'],
        'referredUserId' => $rf['referred_user_id'],
        'referredUsername' => $rf['referred_username'],
        'referrerUsername' => $rf['referrer_username'],
        'bonusAwarded' => (int)$rf['bonus_awarded'],
        'status' => $rf['status'],
        'createdAt' => $rf['created_at'],
    ], $refStmt->fetchAll());

    json_response([
        'user' => format_user_row($user),
        'registrations' => $regs,
        'transactions' => $txs,
        'notifications' => $ntfs,
        'tickets' => $tickets,
        'referrals' => $referrals,
    ]);
}

function handle_update_profile(): void {
    $ctx = require_auth();
    $user = $ctx['user'];
    $body = read_json_body();

    $fullName = isset($body['fullName']) && is_string($body['fullName']) ? trim($body['fullName']) : $user['full_name'];
    $mobile = isset($body['mobile']) && is_string($body['mobile']) ? trim($body['mobile']) : $user['mobile'];
    $gameName = isset($body['gameName']) && is_string($body['gameName']) ? trim($body['gameName']) : $user['game_name'];
    $gameUid = isset($body['gameUid']) && is_string($body['gameUid']) ? trim($body['gameUid']) : $user['game_uid'];
    $avatarId = isset($body['avatarId']) && is_string($body['avatarId']) ? trim($body['avatarId']) : $user['avatar_id'];
    $notice = isset($body['importanceNoticeEnabled']) ? (bool)$body['importanceNoticeEnabled'] : (bool)$user['importance_notice_enabled'];

    if (strlen($fullName) < 2 || strlen($fullName) > 60) {
        json_response(['error' => 'Full name must be 2–60 characters.'], 400);
    }
    if (!preg_match('/^\d{8,14}$/', $mobile)) {
        json_response(['error' => 'Mobile number must be 8–14 digits.'], 400);
    }
    if (!preg_match('/^\d{8,12}$/', $gameUid)) {
        json_response(['error' => 'Game UID must be 8–12 digits.'], 400);
    }

    $pdo = get_pdo();
    $pdo->prepare(
        'UPDATE users SET full_name = ?, mobile = ?, game_name = ?, game_uid = ?, avatar_id = ?, importance_notice_enabled = ? WHERE id = ?'
    )->execute([$fullName, $mobile, $gameName ?: 'Free Fire MAX', $gameUid, $avatarId ?: 'crest-cyan', $notice ? 1 : 0, $user['id']]);

    $uStmt = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
    $uStmt->execute([$user['id']]);
    json_response(['user' => format_user_row($uStmt->fetch())]);
}

function handle_change_password(): void {
    $ctx = require_auth();
    $user = $ctx['user'];
    $body = read_json_body();
    $current = (string)($body['currentPassword'] ?? '');
    $next = (string)($body['newPassword'] ?? '');

    if (!password_verify($current, $user['password_hash'])) {
        json_response(['error' => 'Current password is incorrect.'], 403);
    }
    if (strlen($next) < 6 || strlen($next) > 100) {
        json_response(['error' => 'New password must be at least 6 characters.'], 400);
    }

    $newHash = password_hash($next, PASSWORD_DEFAULT);
    get_pdo()->prepare('UPDATE users SET password_hash = ? WHERE id = ?')->execute([$newHash, $user['id']]);
    json_response(['message' => 'Password updated successfully.']);
}

function handle_deposit_initiate(): void {
    $ctx = require_auth();
    $body = read_json_body();
    $amount = isset($body['amount']) && is_numeric($body['amount']) ? (int)$body['amount'] : 0;

    try {
        $result = initiate_gateway_order($ctx['user'], $amount);
        json_response($result, 201);
    } catch (Throwable $e) {
        json_response(['error' => $e->getMessage()], 400);
    }
}

function handle_deposit_status(string $orderId): void {
    $ctx = require_auth();
    $pdo = get_pdo();
    $stmt = $pdo->prepare('SELECT * FROM payment_orders WHERE id = ? AND user_id = ? LIMIT 1');
    $stmt->execute([$orderId, $ctx['user']['id']]);
    $order = $stmt->fetch();
    if (!$order) {
        json_response(['error' => 'Payment order not found.'], 404);
    }
    json_response(poll_gateway_order_status($order, $ctx['user']));
}

function handle_gateway_webhook(): void {
    $body = read_json_body();
    $orderId = pg_pick_string(pg_flatten_payload($body), ['order_id', 'client_txn_id', 'orderId']);
    if ($orderId === '' && !empty($_GET['order_id'])) {
        $orderId = trim((string)$_GET['order_id']);
    }
    if ($orderId === '') {
        json_response(['ok' => false, 'error' => 'Missing order_id in payment gateway callback.'], 400);
    }

    $rawBody = get_raw_request_body();
    $outcome = process_gateway_callback($orderId, $body, $rawBody !== '' ? $rawBody : (string)json_encode($body));
    json_response([
        'ok' => $outcome['ok'],
        'message' => $outcome['message'],
        'orderStatus' => $outcome['order']['status'] ?? null,
        'alreadyProcessed' => $outcome['alreadyProcessed'],
    ], $outcome['statusCode']);
}

function handle_gateway_return(): void {
    $combined = array_merge($_GET, read_json_body());
    $orderId = pg_pick_string(pg_flatten_payload($combined), ['order_id', 'client_txn_id', 'orderId']);
    if ($orderId !== '') {
        try {
            process_gateway_callback($orderId, $combined, get_raw_request_body());
        } catch (Throwable $e) {
            // Keep redirect safe even if pending
        }
    }
    $target = $orderId !== '' ? '/?view=wallet&payment_order=' . urlencode($orderId) : '/?view=wallet';
    header('Location: ' . $target, true, 302);
    exit;
}

function handle_withdraw(): void {
    $ctx = require_auth();
    $user = $ctx['user'];
    $body = read_json_body();
    $amount = isset($body['amount']) && is_numeric($body['amount']) ? (int)$body['amount'] : 0;
    $destination = trim((string)($body['destination'] ?? ''));

    if ($amount < 50 || $amount > 50000) {
        json_response(['error' => 'Minimum winning withdrawal amount is ₹50.'], 400);
    }
    if (strlen($destination) < 4 || strlen($destination) > 60) {
        json_response(['error' => 'Provide a valid payout handle or verification ID.'], 400);
    }

    $pdo = get_pdo();
    $pdo->beginTransaction();
    try {
        $uStmt = $pdo->prepare('SELECT * FROM users WHERE id = ? FOR UPDATE');
        $uStmt->execute([$user['id']]);
        $locked = $uStmt->fetch();
        if (!$locked || (int)$locked['wallet_balance'] < $amount) {
            throw new RuntimeException('Insufficient available balance.', 400);
        }

        $now = now_utc_mysql();
        $txId = random_id('tx');
        $ref = 'WDR-' . random_int(10000, 99999);

        $pdo->prepare('UPDATE users SET wallet_balance = wallet_balance - ? WHERE id = ?')->execute([$amount, $user['id']]);
        $pdo->prepare(
            "INSERT INTO wallet_transactions (id, user_id, tx_type, direction, amount, title, reference_id, status, created_at)
             VALUES (?, ?, 'withdrawal', 'debit', ?, ?, ?, 'Pending', ?)"
        )->execute([$txId, $user['id'], $amount, "Withdrawal Review ({$destination})", $ref, $now]);

        $pdo->prepare(
            "INSERT INTO notifications (id, user_id, category, title, message, is_read, created_at)
             VALUES (?, ?, 'System', 'Withdrawal Request Queued', ?, 0, ?)"
        )->execute([random_id('ntf'), $user['id'], "Your ₹{$amount} withdrawal request ({$destination}) is pending verification.", $now]);

        $pdo->commit();

        $txStmt = $pdo->prepare('SELECT * FROM wallet_transactions WHERE id = ? LIMIT 1');
        $txStmt->execute([$txId]);
        $uFresh = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
        $uFresh->execute([$user['id']]);

        json_response(['transaction' => format_tx_row($txStmt->fetch()), 'user' => format_user_row($uFresh->fetch())], 201);
    } catch (Throwable $e) {
        $pdo->rollBack();
        json_response(['error' => $e->getMessage()], 400);
    }
}

function handle_daily_login(): void {
    $ctx = require_auth();
    $user = $ctx['user'];
    $today = gmdate('Y-m-d');
    if ($user['daily_reward_last_claimed'] === $today) {
        json_response(['error' => 'Daily login bonus already claimed today. Come back tomorrow!'], 400);
    }
    $pdo = get_pdo();
    $now = now_utc_mysql();
    $reward = 25;

    $pdo->prepare('UPDATE users SET daily_reward_last_claimed = ?, reward_points = reward_points + ?, wallet_balance = wallet_balance + ? WHERE id = ?')
        ->execute([$today, $reward, $reward, $user['id']]);
    $pdo->prepare(
        "INSERT INTO wallet_transactions (id, user_id, tx_type, direction, amount, title, reference_id, status, created_at)
         VALUES (?, ?, 'bonus', 'credit', ?, 'Daily Login Check-In Reward', ?, 'Completed', ?)"
    )->execute([random_id('tx'), $user['id'], $reward, "DAILY-{$today}", $now]);

    $uFresh = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
    $uFresh->execute([$user['id']]);
    json_response(['reward' => $reward, 'user' => format_user_row($uFresh->fetch())]);
}

function handle_apply_referral(): void {
    $ctx = require_auth();
    $user = $ctx['user'];
    $body = read_json_body();
    $code = strtoupper(trim((string)($body['code'] ?? '')));

    if ($code === '') {
        json_response(['error' => 'Referral code is required.'], 400);
    }
    if (!empty($user['referred_by'])) {
        json_response(['error' => 'You have already redeemed a referral code.'], 400);
    }
    if ($code === strtoupper($user['username']) || $code === strtoupper($user['referral_code'])) {
        json_response(['error' => 'You cannot use your own referral code.'], 400);
    }

    $pdo = get_pdo();
    $rStmt = $pdo->prepare('SELECT * FROM users WHERE UPPER(username) = ? OR UPPER(referral_code) = ? LIMIT 1');
    $rStmt->execute([$code, $code]);
    $referrer = $rStmt->fetch();
    if (!$referrer) {
        json_response(['error' => 'Referral code not found.'], 404);
    }

    $now = now_utc_mysql();
    $pdo->beginTransaction();
    try {
        $pdo->prepare('UPDATE users SET referred_by = ?, reward_points = reward_points + 50, wallet_balance = wallet_balance + 50 WHERE id = ?')
            ->execute([$referrer['username'], $user['id']]);
        $pdo->prepare('UPDATE users SET reward_points = reward_points + 50, wallet_balance = wallet_balance + 50 WHERE id = ?')
            ->execute([$referrer['id']]);
        $pdo->prepare(
            "INSERT INTO referrals (id, referrer_user_id, referred_user_id, referred_username, referrer_username, bonus_awarded, status, created_at)
             VALUES (?, ?, ?, ?, ?, 50, 'Completed', ?)"
        )->execute([random_id('ref'), $referrer['id'], $user['id'], $user['username'], $referrer['username'], $now]);
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        json_response(['error' => 'Could not apply referral code.'], 400);
    }

    $uFresh = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
    $uFresh->execute([$user['id']]);
    json_response(['user' => format_user_row($uFresh->fetch())]);
}

function handle_claim_achievement(string $key): void {
    $ctx = require_auth();
    $user = $ctx['user'];
    $claimed = json_decode((string)$user['claimed_achievements_json'], true) ?: [];

    $defs = [
        'first_match' => ['title' => 'First Arena Entry', 'reward' => 30, 'ok' => (int)$user['total_matches'] >= 1],
        'three_matches' => ['title' => 'Active Contender (3 Matches)', 'reward' => 60, 'ok' => (int)$user['total_matches'] >= 3],
        'first_win' => ['title' => 'First Victory', 'reward' => 100, 'ok' => (int)$user['total_wins'] >= 1],
    ];
    if (!isset($defs[$key])) {
        json_response(['error' => 'Achievement not found.'], 404);
    }
    if (in_array($key, $claimed, true)) {
        json_response(['error' => 'Achievement already claimed.'], 400);
    }
    if (!$defs[$key]['ok']) {
        json_response(['error' => 'Milestone requirement not yet reached.'], 400);
    }

    $claimed[] = $key;
    $reward = $defs[$key]['reward'];
    $now = now_utc_mysql();
    $pdo = get_pdo();
    $pdo->prepare('UPDATE users SET claimed_achievements_json = ?, reward_points = reward_points + ?, wallet_balance = wallet_balance + ? WHERE id = ?')
        ->execute([json_encode($claimed), $reward, $reward, $user['id']]);
    $pdo->prepare(
        "INSERT INTO wallet_transactions (id, user_id, tx_type, direction, amount, title, reference_id, status, created_at)
         VALUES (?, ?, 'bonus', 'credit', ?, ?, ?, 'Completed', ?)"
    )->execute([random_id('tx'), $user['id'], $reward, 'Achievement · ' . $defs[$key]['title'], 'ACH-' . strtoupper($key), $now]);

    $uFresh = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
    $uFresh->execute([$user['id']]);
    json_response(['user' => format_user_row($uFresh->fetch())]);
}

function handle_create_ticket(): void {
    $ctx = require_auth();
    $user = $ctx['user'];
    $body = read_json_body();
    $category = trim((string)($body['category'] ?? 'General'));
    $subject = trim((string)($body['subject'] ?? ''));
    $matchCode = trim((string)($body['matchCode'] ?? ''));
    $message = trim((string)($body['message'] ?? ''));

    if (strlen($subject) < 3 || strlen($subject) > 100) {
        json_response(['error' => 'Subject must be 3–100 characters.'], 400);
    }
    if (strlen($message) < 10 || strlen($message) > 1200) {
        json_response(['error' => 'Please describe your issue in 10–1,200 characters.'], 400);
    }

    $id = 'TKT-' . random_int(1000, 9999);
    $now = now_utc_mysql();
    $pdo = get_pdo();
    $pdo->prepare(
        "INSERT INTO support_tickets (id, user_id, username, category, subject, match_code, message, status, history_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Open', '[]', ?, ?)"
    )->execute([$id, $user['id'], $user['username'], $category, $subject, $matchCode, $message, $now, $now]);

    json_response(['ticket' => [
        'id' => $id,
        'userId' => $user['id'],
        'username' => $user['username'],
        'category' => $category,
        'subject' => $subject,
        'matchCode' => $matchCode,
        'message' => $message,
        'status' => 'Open',
        'reply' => null,
        'createdAt' => $now,
        'updatedAt' => $now,
    ]], 201);
}
