<?php
declare(strict_types=1);

require_once __DIR__ . '/config_and_auth.php';

function handle_manage_user_history(string $userId): void {
    require_manage_access('view_only');
    $pdo = get_pdo();
    $uStmt = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
    $uStmt->execute([$userId]);
    $u = $uStmt->fetch();
    if (!$u) {
        json_response(['error' => 'User not found.'], 404);
    }

    $rStmt = $pdo->prepare('SELECT * FROM tournament_registrations WHERE user_id = ? ORDER BY joined_at DESC');
    $rStmt->execute([$userId]);
    $txStmt = $pdo->prepare('SELECT * FROM wallet_transactions WHERE user_id = ? ORDER BY created_at DESC');
    $txStmt->execute([$userId]);
    $tkStmt = $pdo->prepare('SELECT * FROM support_tickets WHERE user_id = ? ORDER BY created_at DESC');
    $tkStmt->execute([$userId]);
    $refStmt = $pdo->prepare('SELECT * FROM referrals WHERE referrer_user_id = ? ORDER BY created_at DESC');
    $refStmt->execute([$userId]);
    $resStmt = $pdo->prepare('SELECT * FROM match_results WHERE player_user_id = ? ORDER BY created_at DESC');
    $resStmt->execute([$userId]);
    $lhStmt = $pdo->prepare('SELECT * FROM login_history WHERE actor_id = ? ORDER BY created_at DESC LIMIT 30');
    $lhStmt->execute([$userId]);

    json_response([
        'user' => format_user_row($u),
        'registrations' => $rStmt->fetchAll(),
        'transactions' => array_map('format_tx_row', $txStmt->fetchAll()),
        'tickets' => $tkStmt->fetchAll(),
        'referrals' => $refStmt->fetchAll(),
        'results' => $resStmt->fetchAll(),
        'loginHistory' => $lhStmt->fetchAll(),
    ]);
}

function handle_manage_update_user(string $userId): void {
    $ctx = require_manage_access('edit_records');
    $body = read_json_body();
    $pdo = get_pdo();
    $uStmt = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
    $uStmt->execute([$userId]);
    $u = $uStmt->fetch();
    if (!$u) {
        json_response(['error' => 'User not found.'], 404);
    }

    $pdo->prepare(
        'UPDATE users SET full_name=?, mobile=?, game_name=?, game_uid=?, account_status=?, suspended_until=?, admin_notes=?, role=? WHERE id=?'
    )->execute([
        $body['fullName'] ?? $u['full_name'],
        $body['mobile'] ?? $u['mobile'],
        $body['gameName'] ?? $u['game_name'],
        $body['gameUid'] ?? $u['game_uid'],
        $body['accountStatus'] ?? $u['account_status'],
        $body['suspendedUntil'] ?? $u['suspended_until'],
        $body['adminNotes'] ?? $u['admin_notes'],
        $body['role'] ?? $u['role'],
        $userId,
    ]);

    record_audit($ctx['manageActor'], 'UPDATE_USER', 'Users', $u['username'], 'Updated player account');
    $fresh = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
    $fresh->execute([$userId]);
    json_response(['user' => format_user_row($fresh->fetch())]);
}

function handle_manage_delete_user(string $userId): void {
    $ctx = require_manage_access(null, true);
    get_pdo()->prepare('DELETE FROM users WHERE id = ?')->execute([$userId]);
    record_audit($ctx['manageActor'], 'DELETE_USER', 'Users', $userId, 'Removed player account');
    json_response(['ok' => true]);
}

function handle_manage_create_staff(): void {
    $ctx = require_manage_access(null, true);
    $body = read_json_body();
    $username = trim((string)($body['username'] ?? ''));
    $email = strtolower(trim((string)($body['email'] ?? '')));
    $password = (string)($body['password'] ?? '');
    $roleTitle = trim((string)($body['roleTitle'] ?? 'Tournament Manager'));
    $perms = isset($body['permissions']) && is_array($body['permissions']) ? $body['permissions'] : ['view_only'];
    $avatarUrl = trim((string)($body['avatarUrl'] ?? ''));

    if (strlen($username) < 3 || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($password) < 6) {
        json_response(['error' => 'Valid staff username, email, and 6+ char password are required.'], 400);
    }
    if (!is_safe_asset_url($avatarUrl)) {
        json_response(['error' => 'Invalid avatar URL.'], 400);
    }

    $pdo = get_pdo();
    $dup = $pdo->prepare('SELECT id FROM staff_members WHERE LOWER(email) = ? LIMIT 1');
    $dup->execute([$email]);
    if ($dup->fetch()) {
        json_response(['error' => 'Staff email already exists.'], 409);
    }

    $id = random_id('stf');
    $code = 'STF-' . random_int(100, 999);
    $hash = password_hash($password, PASSWORD_DEFAULT);
    $status = ($body['status'] ?? 'Active') === 'Inactive' ? 'Inactive' : 'Active';

    $pdo->prepare(
        'INSERT INTO staff_members (id, staff_code, username, email, avatar_url, password_hash, role_title, permissions_json, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )->execute([$id, $code, $username, $email, $avatarUrl, $hash, $roleTitle, json_encode($perms), $status]);

    record_audit($ctx['manageActor'], 'CREATE_STAFF', 'Staff', $email, "Added staff {$username} ({$roleTitle})");
    json_response(['staff' => [
        'id' => $id,
        'staffCode' => $code,
        'username' => $username,
        'email' => $email,
        'avatarUrl' => $avatarUrl,
        'roleTitle' => $roleTitle,
        'permissions' => $perms,
        'status' => $status,
        'twoFactorEnabled' => false,
        'createdAt' => now_iso(),
        'lastLoginAt' => null,
    ]], 201);
}

function handle_manage_update_staff(string $id): void {
    $ctx = require_manage_access(null, true);
    $body = read_json_body();
    $pdo = get_pdo();
    $stmt = $pdo->prepare('SELECT * FROM staff_members WHERE id = ? LIMIT 1');
    $stmt->execute([$id]);
    $stf = $stmt->fetch();
    if (!$stf) {
        json_response(['error' => 'Staff member not found.'], 404);
    }

    $hash = !empty($body['password']) && strlen((string)$body['password']) >= 6
        ? password_hash((string)$body['password'], PASSWORD_DEFAULT)
        : $stf['password_hash'];
    $perms = isset($body['permissions']) && is_array($body['permissions'])
        ? json_encode($body['permissions'])
        : $stf['permissions_json'];

    $pdo->prepare('UPDATE staff_members SET username=?, avatar_url=?, role_title=?, permissions_json=?, status=?, password_hash=? WHERE id=?')
        ->execute([
            $body['username'] ?? $stf['username'],
            $body['avatarUrl'] ?? $stf['avatar_url'],
            $body['roleTitle'] ?? $stf['role_title'],
            $perms,
            $body['status'] ?? $stf['status'],
            $hash,
            $id,
        ]);

    record_audit($ctx['manageActor'], 'UPDATE_STAFF', 'Staff', $stf['email'], 'Updated staff member');
    $fresh = $pdo->prepare('SELECT * FROM staff_members WHERE id = ? LIMIT 1');
    $fresh->execute([$id]);
    $s = $fresh->fetch();
    json_response(['staff' => [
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
    ]]);
}

function handle_manage_create_match(): void {
    $ctx = require_manage_access('manage_matches');
    $body = read_json_body();
    $id = random_id('mtc');
    $code = 'MTC-' . random_int(1000, 9999);
    $pdo = get_pdo();
    $pdo->prepare(
        "INSERT INTO matches (id, code, tournament_id, title, game_category, match_date, match_time, match_type, status, room_id, room_password, room_revealed, instructions)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Upcoming', ?, ?, ?, ?)"
    )->execute([
        $id,
        $code,
        $body['tournamentId'] ?? null,
        trim((string)($body['title'] ?? 'Custom Match')),
        trim((string)($body['gameCategory'] ?? 'BR FULL MAP')),
        trim((string)($body['matchDate'] ?? gmdate('Y-m-d'))),
        trim((string)($body['matchTime'] ?? '08:00 PM')),
        in_array($body['matchType'] ?? 'Solo', ['Solo', 'Duo', 'Squad'], true) ? $body['matchType'] : 'Solo',
        trim((string)($body['roomId'] ?? '')),
        trim((string)($body['roomPassword'] ?? '')),
        !empty($body['roomRevealed']) ? 1 : 0,
        trim((string)($body['instructions'] ?? '')),
    ]);
    record_audit($ctx['manageActor'], 'CREATE_MATCH', 'Matches', $code, 'Created match');
    json_response(['match' => ['id' => $id, 'code' => $code, 'title' => trim((string)($body['title'] ?? 'Custom Match')), 'status' => 'Upcoming']], 201);
}

function handle_manage_create_announcement(): void {
    $ctx = require_manage_access(null, true);
    $body = read_json_body();
    $id = random_id('ann');
    $now = now_utc_mysql();
    $cat = trim((string)($body['category'] ?? 'Notice'));
    $title = trim((string)($body['title'] ?? ''));
    $msg = trim((string)($body['message'] ?? ''));
    $pub = isset($body['published']) && $body['published'] === false ? 0 : 1;
    get_pdo()->prepare('INSERT INTO announcements (id, category, title, message, published, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        ->execute([$id, $cat, $title, $msg, $pub, $now]);
    record_audit($ctx['manageActor'], 'CREATE_ANNOUNCEMENT', 'Announcements', $id, $title);
    json_response(['announcement' => ['id' => $id, 'category' => $cat, 'title' => $title, 'message' => $msg, 'published' => (bool)$pub, 'createdAt' => $now]], 201);
}

function handle_manage_send_notification(): void {
    $ctx = require_manage_access('add_records');
    $body = read_json_body();
    $pdo = get_pdo();
    $cat = trim((string)($body['category'] ?? 'Admin'));
    $title = trim((string)($body['title'] ?? ''));
    $msg = trim((string)($body['message'] ?? ''));
    $scope = ($body['targetScope'] ?? 'all') === 'selected' ? 'selected' : 'all';
    $targetIds = isset($body['targetUserIds']) && is_array($body['targetUserIds']) ? $body['targetUserIds'] : [];

    if ($scope === 'all') {
        $targetIds = $pdo->query('SELECT id FROM users')->fetchAll(PDO::FETCH_COLUMN);
    }

    $now = now_utc_mysql();
    $ins = $pdo->prepare('INSERT INTO notifications (id, user_id, category, title, message, is_read, target_scope, created_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?)');
    foreach ($targetIds as $uid) {
        $ins->execute([random_id('ntf'), (string)$uid, $cat, $title, $msg, $scope, $now]);
    }
    record_audit($ctx['manageActor'], 'SEND_NOTIFICATION', 'Notifications', $scope, "Sent '{$title}' to " . count($targetIds) . ' users');
    json_response(['sentCount' => count($targetIds)]);
}

function handle_manage_reply_ticket(string $ticketId): void {
    $ctx = require_manage_access('manage_tickets');
    $body = read_json_body();
    $pdo = get_pdo();
    $stmt = $pdo->prepare('SELECT * FROM support_tickets WHERE id = ? LIMIT 1');
    $stmt->execute([$ticketId]);
    $t = $stmt->fetch();
    if (!$t) {
        json_response(['error' => 'Ticket not found.'], 404);
    }

    $status = trim((string)($body['status'] ?? $t['status']));
    $reply = trim((string)($body['reply'] ?? ''));
    $now = now_utc_mysql();
    $hist = json_decode((string)$t['history_json'], true) ?: [];
    $hist[] = ['at' => now_iso(), 'actor' => $ctx['manageActor']['email'], 'action' => "Status: {$status}"];

    $pdo->prepare('UPDATE support_tickets SET status=?, reply=?, admin_notes=?, history_json=?, updated_at=? WHERE id=?')
        ->execute([$status, $reply, $body['adminNotes'] ?? $t['admin_notes'], json_encode($hist), $now, $ticketId]);

    $fresh = $pdo->prepare('SELECT * FROM support_tickets WHERE id = ? LIMIT 1');
    $fresh->execute([$ticketId]);
    $tk = $fresh->fetch();
    json_response(['ticket' => [
        'id' => $tk['id'],
        'userId' => $tk['user_id'],
        'username' => $tk['username'],
        'category' => $tk['category'],
        'subject' => $tk['subject'],
        'matchCode' => $tk['match_code'],
        'message' => $tk['message'],
        'status' => $tk['status'],
        'reply' => $tk['reply'],
        'createdAt' => $tk['created_at'],
        'updatedAt' => $tk['updated_at'],
    ]]);
}
