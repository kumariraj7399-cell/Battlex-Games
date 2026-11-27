<?php
declare(strict_types=1);

require_once __DIR__ . '/config_and_auth.php';
header('Content-Type: application/json');

$action = $_GET['action'] ?? '';
$tournamentId = (int)($_GET['tournament_id'] ?? 0);

if ($action === 'get_room' && $_SERVER['REQUEST_METHOD'] === 'GET') {
    $user = require_authenticated_user();
    $pdo = get_pdo();

    $stmt = $pdo->prepare('SELECT id, name, match_date, match_time, room_id, room_password, room_revealed, match_status, match_instructions, result_status, winner_info FROM tournaments WHERE id = ? LIMIT 1');
    $stmt->execute([$tournamentId]);
    $trn = $stmt->fetch();

    if (!$trn) {
        http_response_code(404);
        echo json_encode(['error' => 'Tournament not found']);
        exit;
    }

    $isStaff = in_array($user['role'], ['admin', 'staff'], true);
    $regStmt = $pdo->prepare("SELECT id FROM tournament_registrations WHERE tournament_id = ? AND user_id = ? AND status = 'Confirmed' LIMIT 1");
    $regStmt->execute([$tournamentId, $user['id']]);
    $isRegistered = (bool)$regStmt->fetch();

    if (!$isStaff && !$isRegistered) {
        http_response_code(403);
        echo json_encode(['error' => 'Only confirmed tournament participants may access room credentials.']);
        exit;
    }

    if (!$isStaff && (int)$trn['room_revealed'] !== 1 && $trn['match_status'] === 'Upcoming') {
        http_response_code(403);
        echo json_encode(['error' => 'Room ID and Password unlock 15 minutes before match start.']);
        exit;
    }

    echo json_encode([
        'tournament_id'      => $trn['id'],
        'match_name'         => $trn['name'],
        'room_id'            => $trn['room_id'],
        'room_password'      => $trn['room_password'],
        'match_instructions' => $trn['match_instructions'],
        'match_status'       => $trn['match_status'],
    ]);
    exit;
}

if ($action === 'join' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf_token();
    $user = require_authenticated_user();
    $input = json_decode(file_get_contents('php://input') ?: '{}', true);
    $gameUid = preg_replace('/\D/', '', (string)($input['game_uid'] ?? ''));

    if (strlen($gameUid) < 8 || strlen($gameUid) > 12) {
        http_response_code(400);
        echo json_encode(['error' => 'Invalid Free Fire UID']);
        exit;
    }

    $pdo = get_pdo();
    $pdo->beginTransaction();
    try {
        $trnStmt = $pdo->prepare('SELECT * FROM tournaments WHERE id = ? FOR UPDATE');
        $trnStmt->execute([$tournamentId]);
        $trn = $trnStmt->fetch();

        if (!$trn || $trn['registration_status'] !== 'Open' || (int)$trn['joined_count'] >= (int)$trn['total_slots']) {
            throw new RuntimeException('Tournament is closed or full');
        }

        $usrStmt = $pdo->prepare('SELECT wallet_balance FROM users WHERE id = ? FOR UPDATE');
        $usrStmt->execute([$user['id']]);
        $lockedUser = $usrStmt->fetch();

        if (!$lockedUser || (int)$lockedUser['wallet_balance'] < (int)$trn['entry_fee']) {
            throw new RuntimeException('Insufficient wallet points');
        }

        $pdo->prepare('UPDATE users SET wallet_balance = wallet_balance - ?, total_matches = total_matches + 1 WHERE id = ?')
            ->execute([$trn['entry_fee'], $user['id']]);

        $pdo->prepare('UPDATE tournaments SET joined_count = joined_count + 1 WHERE id = ?')
            ->execute([$tournamentId]);

        $pdo->prepare('INSERT INTO tournament_registrations (tournament_id, user_id, player_username, game_uid, entry_fee) VALUES (?, ?, ?, ?, ?)')
            ->execute([$tournamentId, $user['id'], $user['username'], $gameUid, $trn['entry_fee']]);

        $pdo->prepare("INSERT INTO wallet_transactions (user_id, tx_type, direction, amount, title, reference_id) VALUES (?, 'entry', 'debit', ?, ?, ?)")
            ->execute([$user['id'], $trn['entry_fee'], 'Entry Fee: ' . $trn['name'], $trn['code']]);

        $pdo->commit();
        echo json_encode(['ok' => true]);
    } catch (Throwable $e) {
        $pdo->rollBack();
        http_response_code(400);
        echo json_encode(['error' => $e->getMessage()]);
    }
}
