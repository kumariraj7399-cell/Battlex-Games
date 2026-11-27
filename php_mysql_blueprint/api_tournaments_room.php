<?php
declare(strict_types=1);

require_once __DIR__ . '/config_and_auth.php';

function build_leaderboard(string $scope): array {
    $pdo = get_pdo();
    $stmt = $pdo->query(
        "SELECT username, game_uid, wallet_balance, reward_points, total_matches, total_wins, total_losses, total_kills, total_earnings
         FROM users
         WHERE account_status <> 'Blocked'
         ORDER BY wallet_balance DESC, total_earnings DESC, total_wins DESC, total_kills DESC, total_matches DESC"
    );
    $rows = $stmt->fetchAll();
    $scale = $scope === 'Weekly' ? 0.5 : ($scope === 'Monthly' ? 0.8 : 1.0);

    $out = [];
    foreach ($rows as $idx => $u) {
        $matches = (int)$u['total_matches'];
        $wins = (int)$u['total_wins'];
        $earnings = (int)$u['total_earnings'];
        $out[] = [
            'rank'          => $idx + 1,
            'username'      => $u['username'],
            'gameUid'       => mask_game_uid((string)$u['game_uid']),
            'walletBalance' => (int)$u['wallet_balance'],
            'points'        => (int)$u['reward_points'] + $wins * 150,
            'totalMatches'  => $matches,
            'totalWins'     => $wins,
            'totalLosses'   => (int)$u['total_losses'],
            'totalKills'    => (int)$u['total_kills'],
            'totalEarnings' => $scope === 'Global' ? $earnings : (int)round($earnings * $scale),
            'winRate'       => $matches > 0 ? (int)round(($wins / $matches) * 100) : 0,
        ];
    }
    return $out;
}

function handle_bootstrap(): void {
    $ctx = resolve_auth_context();
    $user = $ctx['user'];
    $userId = $user ? $user['id'] : null;
    $pdo = get_pdo();

    $appConfig = get_app_config();
    $todayIso = gmdate('Y-m-d');

    $activeBanners = array_values(array_filter($appConfig['banners'] ?? [], static function ($b) use ($todayIso): bool {
        if (isset($b['active']) && $b['active'] === false) return false;
        if (!empty($b['startDate']) && $b['startDate'] > $todayIso) return false;
        if (!empty($b['endDate']) && $b['endDate'] < $todayIso) return false;
        return true;
    }));
    usort($activeBanners, static fn($a, $b) => ((int)($a['order'] ?? 0)) <=> ((int)($b['order'] ?? 0)));

    $activeTiles = array_values(array_filter($appConfig['gameTiles'] ?? [], static function ($g): bool {
        return ($g['status'] ?? 'Active') !== 'Inactive';
    }));

    $appConfig['banners'] = $activeBanners;
    $appConfig['gameTiles'] = $activeTiles;

    $annStmt = $pdo->query('SELECT * FROM announcements WHERE published = 1 ORDER BY created_at DESC');
    $announcements = array_map(static fn($a) => [
        'id' => $a['id'],
        'category' => $a['category'],
        'title' => $a['title'],
        'message' => $a['message'],
        'published' => (bool)$a['published'],
        'createdAt' => $a['created_at'],
    ], $annStmt->fetchAll());

    $trnStmt = $pdo->query('SELECT * FROM tournaments WHERE published = 1 ORDER BY created_at DESC');
    $tournaments = array_map(static fn($t) => format_tournament_row($t, $userId, false), $trnStmt->fetchAll());

    $admCount = (int)$pdo->query('SELECT COUNT(*) FROM admin_accounts')->fetchColumn();
    $claimHash = get_setting_json('adminClaim', []);

    json_response([
        'user' => $user ? format_user_row($user) : null,
        'announcements' => $announcements,
        'banners' => $activeBanners,
        'appConfig' => $appConfig,
        'tournaments' => $tournaments,
        'leaderboard' => [
            'Global' => build_leaderboard('Global'),
            'Weekly' => build_leaderboard('Weekly'),
            'Monthly' => build_leaderboard('Monthly'),
        ],
        'adminStatus' => [
            'envConfigured' => env_val('ADMIN_PASSCODE', '') !== '',
            'claimed' => $admCount > 0 || !empty($claimHash['hash']),
        ],
        'paymentGateway' => sanitize_public_payment_gateway(),
    ]);
}

function handle_join_tournament(string $tournamentId): void {
    $ctx = require_auth();
    $user = $ctx['user'];
    $input = read_json_body();

    $playerUsername = trim((string)($input['playerUsername'] ?? ''));
    if (strlen($playerUsername) < 2) {
        $playerUsername = $user['username'];
    }
    $rawUid = trim((string)($input['gameUid'] ?? ''));
    $gameUid = preg_match('/^\d{8,12}$/', $rawUid) ? $rawUid : $user['game_uid'];
    $teamSlot = isset($input['teamSlot']) && is_int($input['teamSlot']) && $input['teamSlot'] >= 1 ? $input['teamSlot'] : null;
    $positionSlot = isset($input['positionSlot']) && is_int($input['positionSlot']) && $input['positionSlot'] >= 1 ? $input['positionSlot'] : null;

    $rawMembers = isset($input['teamMembers']) && is_array($input['teamMembers']) ? $input['teamMembers'] : [];
    $teamMembers = array_slice(array_values(array_filter(array_map('trim', array_filter($rawMembers, 'is_string')))), 0, 4);

    $pdo = get_pdo();
    $pdo->beginTransaction();
    try {
        $tStmt = $pdo->prepare('SELECT * FROM tournaments WHERE id = ? FOR UPDATE');
        $tStmt->execute([$tournamentId]);
        $trn = $tStmt->fetch();

        if (!$trn) {
            throw new RuntimeException('Tournament not found.', 404);
        }
        if (in_array($trn['match_status'], ['Completed', 'Cancelled'], true)) {
            throw new RuntimeException('This tournament is no longer accepting entries.', 400);
        }
        if ($trn['registration_status'] !== 'Open' || (int)$trn['joined_count'] >= (int)$trn['total_slots']) {
            throw new RuntimeException('Tournament slots are full or closed.', 400);
        }

        $dupStmt = $pdo->prepare("SELECT id FROM tournament_registrations WHERE tournament_id = ? AND user_id = ? AND status = 'Confirmed' LIMIT 1");
        $dupStmt->execute([$tournamentId, $user['id']]);
        if ($dupStmt->fetch()) {
            throw new RuntimeException('You are already registered for this tournament.', 409);
        }

        if ($teamSlot !== null && $positionSlot !== null) {
            $slotStmt = $pdo->prepare("SELECT id FROM tournament_registrations WHERE tournament_id = ? AND team_slot = ? AND position_slot = ? AND status = 'Confirmed' LIMIT 1");
            $slotStmt->execute([$tournamentId, $teamSlot, $positionSlot]);
            if ($slotStmt->fetch()) {
                throw new RuntimeException("Team {$teamSlot} Position {$positionSlot} is already occupied.", 409);
            }
        }

        $teamName = trim((string)($input['teamName'] ?? ''));
        if ($teamName === '') {
            $teamName = $teamSlot ? "Team {$teamSlot}" : ($trn['match_type'] === 'Solo' ? 'Solo' : "{$playerUsername} Squad");
        }

        $uStmt = $pdo->prepare('SELECT * FROM users WHERE id = ? FOR UPDATE');
        $uStmt->execute([$user['id']]);
        $lockedUser = $uStmt->fetch();
        $entryFee = (int)$trn['entry_fee'];

        if (!$lockedUser || (int)$lockedUser['wallet_balance'] < $entryFee) {
            throw new RuntimeException("Insufficient balance. Need ₹{$entryFee}.", 400);
        }

        $now = now_utc_mysql();
        $newJoined = (int)$trn['joined_count'] + 1;
        $newRegStatus = $newJoined >= (int)$trn['total_slots'] ? 'Full' : $trn['registration_status'];

        $pdo->prepare('UPDATE users SET wallet_balance = wallet_balance - ?, total_matches = total_matches + 1 WHERE id = ?')
            ->execute([$entryFee, $user['id']]);

        $pdo->prepare('UPDATE tournaments SET joined_count = ?, registration_status = ? WHERE id = ?')
            ->execute([$newJoined, $newRegStatus, $tournamentId]);

        $regId = random_id('reg');
        $pdo->prepare(
            "INSERT INTO tournament_registrations (id, tournament_id, tournament_name, tournament_code, user_id, player_username, game_uid, team_name, team_slot, position_slot, team_members_json, entry_fee, status, joined_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Confirmed', ?)"
        )->execute([
            $regId,
            $tournamentId,
            $trn['name'],
            $trn['code'],
            $user['id'],
            $playerUsername,
            $gameUid,
            $teamName,
            $teamSlot,
            $positionSlot,
            json_encode($teamMembers),
            $entryFee,
            $now,
        ]);

        if ($entryFee > 0) {
            $pdo->prepare(
                "INSERT INTO wallet_transactions (id, user_id, tx_type, direction, amount, title, reference_id, status, created_at)
                 VALUES (?, ?, 'entry', 'debit', ?, ?, ?, 'Completed', ?)"
            )->execute([
                random_id('tx'),
                $user['id'],
                $entryFee,
                'Entry Fee · ' . $trn['name'],
                $trn['code'],
                $now,
            ]);
        }

        $pdo->prepare(
            "INSERT INTO notifications (id, user_id, category, title, message, is_read, created_at)
             VALUES (?, ?, 'Tournament', ?, ?, 0, ?)"
        )->execute([
            random_id('ntf'),
            $user['id'],
            'Joined ' . $trn['code'],
            "Your slot in {$trn['name']} ({$trn['match_date']} · {$trn['match_time']}) is confirmed.",
            $now,
        ]);

        $pdo->commit();

        $uFresh = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
        $uFresh->execute([$user['id']]);
        $tFresh = $pdo->prepare('SELECT * FROM tournaments WHERE id = ? LIMIT 1');
        $tFresh->execute([$tournamentId]);

        json_response([
            'registration' => [
                'id' => $regId,
                'tournamentId' => $tournamentId,
                'tournamentName' => $trn['name'],
                'tournamentCode' => $trn['code'],
                'userId' => $user['id'],
                'playerUsername' => $playerUsername,
                'gameUid' => $gameUid,
                'teamName' => $teamName,
                'teamSlot' => $teamSlot,
                'positionSlot' => $positionSlot,
                'teamMembers' => $teamMembers,
                'entryFee' => $entryFee,
                'status' => 'Confirmed',
                'joinedAt' => $now,
            ],
            'tournament' => format_tournament_row($tFresh->fetch(), $user['id'], false),
            'user' => format_user_row($uFresh->fetch()),
        ], 201);
    } catch (Throwable $e) {
        $pdo->rollBack();
        $code = $e->getCode();
        $http = ($code >= 400 && $code < 500) ? $code : 400;
        json_response(['error' => $e->getMessage()], $http);
    }
}

function handle_leave_tournament(string $tournamentId): void {
    $ctx = require_auth();
    $user = $ctx['user'];
    $pdo = get_pdo();

    $pdo->beginTransaction();
    try {
        $tStmt = $pdo->prepare('SELECT * FROM tournaments WHERE id = ? FOR UPDATE');
        $tStmt->execute([$tournamentId]);
        $trn = $tStmt->fetch();
        if (!$trn) {
            throw new RuntimeException('Tournament not found.', 404);
        }
        if ((int)$trn['room_revealed'] === 1 || $trn['match_status'] !== 'Upcoming') {
            throw new RuntimeException('Entries are locked once room credentials are released or match starts.', 400);
        }

        $rStmt = $pdo->prepare("SELECT * FROM tournament_registrations WHERE tournament_id = ? AND user_id = ? AND status = 'Confirmed' FOR UPDATE");
        $rStmt->execute([$tournamentId, $user['id']]);
        $reg = $rStmt->fetch();
        if (!$reg) {
            throw new RuntimeException('Active registration not found.', 404);
        }

        $now = now_utc_mysql();
        $fee = (int)$reg['entry_fee'];
        $newJoined = max(0, (int)$trn['joined_count'] - 1);
        $newRegStatus = $trn['registration_status'] === 'Full' ? 'Open' : $trn['registration_status'];

        $pdo->prepare("UPDATE tournament_registrations SET status = 'Refunded' WHERE id = ?")->execute([$reg['id']]);
        $pdo->prepare('UPDATE tournaments SET joined_count = ?, registration_status = ? WHERE id = ?')
            ->execute([$newJoined, $newRegStatus, $tournamentId]);
        $pdo->prepare('UPDATE users SET wallet_balance = wallet_balance + ?, total_matches = GREATEST(0, total_matches - 1) WHERE id = ?')
            ->execute([$fee, $user['id']]);

        if ($fee > 0) {
            $pdo->prepare(
                "INSERT INTO wallet_transactions (id, user_id, tx_type, direction, amount, title, reference_id, status, created_at)
                 VALUES (?, ?, 'refund', 'credit', ?, ?, ?, 'Completed', ?)"
            )->execute([random_id('tx'), $user['id'], $fee, 'Entry Refund · ' . $trn['name'], $trn['code'], $now]);
        }

        $pdo->commit();

        $uFresh = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
        $uFresh->execute([$user['id']]);
        $tFresh = $pdo->prepare('SELECT * FROM tournaments WHERE id = ? LIMIT 1');
        $tFresh->execute([$tournamentId]);

        json_response([
            'tournament' => format_tournament_row($tFresh->fetch(), $user['id'], false),
            'user' => format_user_row($uFresh->fetch()),
        ]);
    } catch (Throwable $e) {
        $pdo->rollBack();
        $code = $e->getCode();
        json_response(['error' => $e->getMessage()], ($code >= 400 && $code < 500) ? $code : 400);
    }
}

function handle_get_room_details(string $tournamentId): void {
    $ctx = require_auth(true);
    $pdo = get_pdo();

    $tStmt = $pdo->prepare('SELECT * FROM tournaments WHERE id = ? LIMIT 1');
    $tStmt->execute([$tournamentId]);
    $trn = $tStmt->fetch();
    if (!$trn) {
        json_response(['error' => 'Tournament not found.'], 404);
    }

    $user = $ctx['user'];
    $isPrivileged = (bool)$ctx['actor'] || ($user && in_array($user['role'], ['super_admin', 'admin', 'staff'], true));

    $isRegistered = false;
    if ($user) {
        $rStmt = $pdo->prepare("SELECT id FROM tournament_registrations WHERE tournament_id = ? AND user_id = ? AND status = 'Confirmed' LIMIT 1");
        $rStmt->execute([$tournamentId, $user['id']]);
        $isRegistered = (bool)$rStmt->fetch();
    }

    if (!$isPrivileged && !$isRegistered) {
        json_response(['error' => 'Access denied. Only registered participants for this tournament can view room credentials.'], 403);
    }
    if (!$isPrivileged && (int)$trn['room_revealed'] !== 1 && $trn['match_status'] === 'Upcoming') {
        json_response(['error' => 'Room ID and Password are locked until 15 minutes before match start.'], 403);
    }

    $formatted = format_tournament_row($trn, $user ? $user['id'] : null, true);
    json_response([
        'tournamentId' => $formatted['id'],
        'matchName' => $formatted['name'],
        'matchDate' => $formatted['matchDate'],
        'matchTime' => $formatted['matchTime'],
        'roomId' => $formatted['roomId'],
        'roomPassword' => $formatted['roomPassword'],
        'matchInstructions' => $formatted['matchInstructions'],
        'matchStatus' => $formatted['matchStatus'],
        'resultStatus' => $formatted['resultStatus'],
        'winnerInfo' => $formatted['winnerInfo'],
        'registeredPlayers' => $formatted['participants'],
    ]);
}
