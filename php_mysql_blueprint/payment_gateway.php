<?php
declare(strict_types=1);

require_once __DIR__ . '/config_and_auth.php';

function pg_pick_string(array $arr, array $keys): string {
    foreach ($keys as $k) {
        if (isset($arr[$k]) && (is_string($arr[$k]) || is_int($arr[$k]) || is_float($arr[$k]))) {
            $val = trim((string)$arr[$k]);
            if ($val !== '') {
                return $val;
            }
        }
    }
    return '';
}

function pg_flatten_payload(array $body): array {
    $out = $body;
    foreach (['data', 'result', 'order', 'payment', 'payload'] as $nestedKey) {
        if (isset($body[$nestedKey]) && is_array($body[$nestedKey])) {
            foreach ($body[$nestedKey] as $k => $v) {
                if (!isset($out[$k])) {
                    $out[$k] = $v;
                }
                if (is_array($v)) {
                    foreach ($v as $subK => $subV) {
                        if (!isset($out[$subK])) {
                            $out[$subK] = $subV;
                        }
                    }
                }
            }
        }
    }
    return $out;
}

function pg_normalize_status_kind(string $rawStatus): string {
    $s = strtoupper(trim($rawStatus));
    $paid = ['SUCCESS', 'COMPLETED', 'PAID', 'TXN_SUCCESS', 'CAPTURED', 'SETTLED', 'PAYMENT.CAPTURED', 'ORDER_PAID', 'TRUE', '1'];
    if (in_array($s, $paid, true)) {
        return 'paid';
    }
    $failed = ['FAILED', 'FAILURE', 'CANCELLED', 'CANCELED', 'EXPIRED', 'REJECTED', 'DECLINED', 'PAYMENT.FAILED', 'TXN_FAILURE'];
    if (in_array($s, $failed, true)) {
        return 'failed';
    }
    return 'pending';
}

function pg_http_post_json(string $url, array $headers, array $payload): array {
    if (!is_safe_external_https_url($url)) {
        throw new RuntimeException('Payment Gateway URL must be a valid public HTTPS endpoint.');
    }
    if (!function_exists('curl_init')) {
        throw new RuntimeException('PHP cURL extension is required for external gateway calls.');
    }

    $ch = curl_init($url);
    $headerLines = [];
    foreach ($headers as $k => $v) {
        $headerLines[] = "{$k}: {$v}";
    }

    curl_setopt_array($ch, [
        CURLOPT_POST           => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_TIMEOUT        => 10,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_SSL_VERIFYHOST => 2,
        CURLOPT_HTTPHEADER     => $headerLines,
        CURLOPT_POSTFIELDS     => json_encode($payload, JSON_UNESCAPED_SLASHES),
    ]);

    $raw = curl_exec($ch);
    $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err = curl_error($ch);
    curl_close($ch);

    if ($raw === false) {
        throw new RuntimeException('Gateway request failed: ' . ($err ?: 'Network error'));
    }

    return ['status' => $status, 'raw' => (string)$raw];
}

function initiate_gateway_order(array $user, int $amount): array {
    $secrets = get_effective_gateway_secrets();
    $cfg = $secrets['config'];
    $token = $secrets['effectiveToken'];
    $secret = $secrets['effectiveSecret'];

    if (empty($cfg['enabled']) || $token === '') {
        throw new RuntimeException('Payment Gateway is not enabled or API Token is not configured in Admin Panel.');
    }

    $minAmt = max(10, (int)($cfg['minDeposit'] ?? 10));
    $maxAmt = max($minAmt, (int)($cfg['maxDeposit'] ?? 50000));
    if ($amount < $minAmt || $amount > $maxAmt) {
        throw new RuntimeException("Deposit amount must be between ₹{$minAmt} and ₹{$maxAmt}.");
    }

    $baseUrl = get_base_url();
    $orderId = 'ORD' . strtoupper(bin2hex(random_bytes(6)));
    $returnUrl = $baseUrl . '/api/wallet/gateway/return?order_id=' . urlencode($orderId);
    $webhookUrl = $baseUrl . '/api/wallet/gateway/webhook';

    $gatewayOrderId = null;
    $gatewayPaymentUrl = null;
    $createOrderUrl = trim((string)($cfg['createOrderUrl'] ?? ''));

    if ($createOrderUrl !== '') {
        $headers = [
            'Content-Type' => 'application/json',
            'Accept'       => 'application/json',
            'Authorization'=> 'Bearer ' . $token,
            'x-api-key'    => $token,
            'x-client-id'  => $token,
        ];
        if ($secret !== '') {
            $headers['x-client-secret'] = $secret;
        }

        $resp = pg_http_post_json($createOrderUrl, $headers, [
            'user_token'      => $token,
            'api_token'       => $token,
            'order_id'        => $orderId,
            'client_txn_id'   => $orderId,
            'amount'          => (string)$amount,
            'order_amount'    => $amount,
            'order_currency'  => 'INR',
            'currency'        => 'INR',
            'customer_mobile' => $user['mobile'] ?: '9999999999',
            'customer_name'   => $user['full_name'] ?: $user['username'],
            'customer_email'  => $user['email'],
            'redirect_url'    => $returnUrl,
            'return_url'      => $returnUrl,
            'callback_url'    => $webhookUrl,
            'webhook_url'     => $webhookUrl,
            'remark1'         => $user['username'],
            'remark2'         => $user['id'],
        ]);

        $gwJson = json_decode($resp['raw'], true);
        if (!is_array($gwJson)) {
            throw new RuntimeException('Payment gateway returned a non-JSON response when creating order.');
        }

        $flat = pg_flatten_payload($gwJson);
        $okFlag = $flat['status'] ?? null;
        if ($resp['status'] < 200 || $resp['status'] >= 300 || $okFlag === false || $okFlag === 'false' || $okFlag === 'error') {
            $msg = pg_pick_string($flat, ['message', 'error', 'msg']) ?: "Payment gateway rejected order creation ({$resp['status']}).";
            throw new RuntimeException($msg);
        }

        $rawPayUrl = pg_pick_string($flat, ['payment_url', 'payment_link', 'checkout_url', 'short_url', 'url', 'upi_link']);
        if ($rawPayUrl !== '' && !is_safe_external_https_url($rawPayUrl)) {
            throw new RuntimeException('Payment gateway returned an unsafe payment redirect URL.');
        }
        $gatewayPaymentUrl = $rawPayUrl !== '' ? $rawPayUrl : null;
        $gatewayOrderId = pg_pick_string($flat, ['gateway_order_id', 'cf_order_id', 'orderId', 'txn_id', 'id']) ?: $orderId;
    }

    $pdo = get_pdo();
    $now = now_utc_mysql();
    $txId = random_id('tx');
    $title = trim((string)($cfg['displayName'] ?? 'Payment Gateway')) . ' Deposit';
    $provider = (string)($cfg['provider'] ?? 'upi_gateway');

    // NEVER credit wallet_balance here — stays Pending until verified gateway return call!
    $pdo->beginTransaction();
    try {
        $pdo->prepare(
            "INSERT INTO wallet_transactions (id, user_id, tx_type, direction, amount, title, reference_id, status, note, created_at)
             VALUES (?, ?, 'deposit', 'credit', ?, ?, ?, 'Pending', ?, ?)"
        )->execute([
            $txId,
            $user['id'],
            $amount,
            $title,
            $orderId,
            'Awaiting verified return call from Payment Gateway',
            $now,
        ]);

        $pdo->prepare(
            "INSERT INTO payment_orders (id, user_id, username, transaction_id, amount, provider, status, gateway_order_id, gateway_payment_url, created_at)
             VALUES (?, ?, ?, ?, ?, ?, 'Pending', ?, ?, ?)"
        )->execute([
            $orderId,
            $user['id'],
            $user['username'],
            $txId,
            $amount,
            $provider,
            $gatewayOrderId,
            $gatewayPaymentUrl,
            $now,
        ]);

        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }

    $orderStmt = $pdo->prepare('SELECT * FROM payment_orders WHERE id = ? LIMIT 1');
    $orderStmt->execute([$orderId]);
    $txStmt = $pdo->prepare('SELECT * FROM wallet_transactions WHERE id = ? LIMIT 1');
    $txStmt->execute([$txId]);

    return [
        'order'       => format_payment_order_row($orderStmt->fetch()),
        'transaction' => format_tx_row($txStmt->fetch()),
        'user'        => format_user_row($user),
    ];
}

function query_gateway_status_server_side(array $order): array {
    $secrets = get_effective_gateway_secrets();
    $cfg = $secrets['config'];
    $token = $secrets['effectiveToken'];
    $secret = $secrets['effectiveSecret'];
    $checkUrl = trim((string)($cfg['checkStatusUrl'] ?? ''));

    if ($checkUrl === '' || $token === '' || !is_safe_external_https_url($checkUrl)) {
        return ['reachable' => false, 'kind' => 'pending', 'verifiedAmount' => null, 'gatewayTxnId' => null, 'note' => 'No server-side checkStatusUrl configured.'];
    }

    $headers = [
        'Content-Type' => 'application/json',
        'Accept'       => 'application/json',
        'Authorization'=> 'Bearer ' . $token,
        'x-api-key'    => $token,
        'x-client-id'  => $token,
    ];
    if ($secret !== '') {
        $headers['x-client-secret'] = $secret;
    }

    try {
        $resp = pg_http_post_json($checkUrl, $headers, [
            'user_token'       => $token,
            'api_token'        => $token,
            'order_id'         => $order['id'],
            'client_txn_id'    => $order['id'],
            'gateway_order_id' => $order['gateway_order_id'] ?: $order['id'],
        ]);
    } catch (Throwable $e) {
        return ['reachable' => false, 'kind' => 'pending', 'verifiedAmount' => null, 'gatewayTxnId' => null, 'note' => $e->getMessage()];
    }

    if ($resp['status'] < 200 || $resp['status'] >= 300) {
        return ['reachable' => false, 'kind' => 'pending', 'verifiedAmount' => null, 'gatewayTxnId' => null, 'note' => "Status check HTTP {$resp['status']}"];
    }

    $raw = json_decode($resp['raw'], true);
    $flat = is_array($raw) ? pg_flatten_payload($raw) : [];
    $statusStr = pg_pick_string($flat, ['txnStatus', 'payment_status', 'order_status', 'status', 'state']);
    $amtStr = pg_pick_string($flat, ['amount', 'order_amount', 'txn_amount']);
    $parsedAmt = $amtStr !== '' && is_numeric($amtStr) ? (int)round((float)$amtStr) : null;
    $txnId = pg_pick_string($flat, ['utr', 'txn_id', 'cf_payment_id', 'payment_id', 'bank_ref', 'id']) ?: null;

    return [
        'reachable'      => true,
        'kind'           => pg_normalize_status_kind($statusStr),
        'verifiedAmount' => $parsedAmt,
        'gatewayTxnId'   => $txnId,
        'note'           => $statusStr ?: 'Checked gateway status',
    ];
}

function finalize_order_success(string $orderId, ?string $gatewayTxnId, string $note): array {
    $pdo = get_pdo();
    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare('SELECT * FROM payment_orders WHERE id = ? FOR UPDATE');
        $stmt->execute([$orderId]);
        $order = $stmt->fetch();
        if (!$order) {
            throw new RuntimeException('Payment order not found.');
        }

        if ($order['status'] === 'Completed') {
            $uStmt = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
            $uStmt->execute([$order['user_id']]);
            $pdo->commit();
            return ['order' => format_payment_order_row($order), 'user' => format_user_row($uStmt->fetch()), 'alreadyProcessed' => true];
        }

        $now = now_utc_mysql();
        $finalTxnId = $gatewayTxnId ?: ($order['gateway_txn_id'] ?: $order['id']);
        $safeNote = substr($note, 0, 180);

        $pdo->prepare(
            "UPDATE payment_orders SET status = 'Completed', verified_at = ?, gateway_txn_id = ?, callback_payload_note = ? WHERE id = ?"
        )->execute([$now, $finalTxnId, $safeNote, $order['id']]);

        $pdo->prepare('UPDATE users SET wallet_balance = wallet_balance + ? WHERE id = ?')
            ->execute([(int)$order['amount'], $order['user_id']]);

        $pdo->prepare(
            "UPDATE wallet_transactions SET status = 'Completed', reference_id = ?, note = ? WHERE id = ?"
        )->execute([$finalTxnId, $safeNote, $order['transaction_id']]);

        $pdo->prepare(
            "INSERT INTO notifications (id, user_id, category, title, message, is_read, created_at)
             VALUES (?, ?, 'Reward', 'Payment Verified & Credited', ?, 0, ?)"
        )->execute([
            random_id('ntf'),
            $order['user_id'],
            "₹{$order['amount']} deposit confirmed by Payment Gateway (Ref: {$finalTxnId}).",
            $now,
        ]);

        $pdo->commit();

        $oStmt = $pdo->prepare('SELECT * FROM payment_orders WHERE id = ? LIMIT 1');
        $oStmt->execute([$order['id']]);
        $uStmt = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
        $uStmt->execute([$order['user_id']]);

        return [
            'order' => format_payment_order_row($oStmt->fetch()),
            'user' => format_user_row($uStmt->fetch()),
            'alreadyProcessed' => false,
        ];
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
}

function finalize_order_failed(string $orderId, string $note): array {
    $pdo = get_pdo();
    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare('SELECT * FROM payment_orders WHERE id = ? FOR UPDATE');
        $stmt->execute([$orderId]);
        $order = $stmt->fetch();
        if (!$order) {
            throw new RuntimeException('Payment order not found.');
        }

        if ($order['status'] === 'Pending') {
            $now = now_utc_mysql();
            $safeNote = substr($note, 0, 180);
            $pdo->prepare(
                "UPDATE payment_orders SET status = 'Failed', verified_at = ?, callback_payload_note = ? WHERE id = ?"
            )->execute([$now, $safeNote, $order['id']]);

            $pdo->prepare(
                "UPDATE wallet_transactions SET status = 'Rejected', note = ? WHERE id = ? AND status = 'Pending'"
            )->execute([$safeNote, $order['transaction_id']]);
        }

        $pdo->commit();
        $oStmt = $pdo->prepare('SELECT * FROM payment_orders WHERE id = ? LIMIT 1');
        $oStmt->execute([$order['id']]);
        return format_payment_order_row($oStmt->fetch());
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
}

function process_gateway_callback(string $orderId, array $body, string $rawBodyString): array {
    $pdo = get_pdo();
    $stmt = $pdo->prepare('SELECT * FROM payment_orders WHERE id = ? OR gateway_order_id = ? LIMIT 1');
    $stmt->execute([$orderId, $orderId]);
    $order = $stmt->fetch();

    if (!$order) {
        return ['statusCode' => 404, 'ok' => false, 'message' => 'Payment order not found.', 'order' => null, 'alreadyProcessed' => false];
    }
    if ($order['status'] === 'Completed') {
        return ['statusCode' => 200, 'ok' => true, 'message' => 'Payment already verified.', 'order' => format_payment_order_row($order), 'alreadyProcessed' => true];
    }

    $secrets = get_effective_gateway_secrets();
    $cfg = $secrets['config'];
    $token = $secrets['effectiveToken'];
    $secret = $secrets['effectiveSecret'];
    $flat = pg_flatten_payload($body);

    $reportedStatus = pg_pick_string($flat, ['status', 'txnStatus', 'payment_status', 'order_status', 'event', 'state']);
    $reportedAmtRaw = pg_pick_string($flat, ['amount', 'order_amount', 'txn_amount']);
    $reportedAmt = $reportedAmtRaw !== '' && is_numeric($reportedAmtRaw) ? (int)round((float)$reportedAmtRaw) : null;
    $gatewayTxnId = pg_pick_string($flat, ['utr', 'txn_id', 'cf_payment_id', 'payment_id', 'bank_ref']) ?: null;

    // Collect token or signature from headers or payload
    $authHdr = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
    $bearer = stripos($authHdr, 'Bearer ') === 0 ? trim(substr($authHdr, 7)) : '';
    $providedToken =
        trim((string)($_SERVER['HTTP_X_GATEWAY_TOKEN'] ?? '')) ?:
        trim((string)($_SERVER['HTTP_X_API_TOKEN'] ?? '')) ?:
        trim((string)($_SERVER['HTTP_X_GATEWAY_SECRET'] ?? '')) ?:
        $bearer ?:
        pg_pick_string($flat, ['api_token', 'user_token', 'secret', 'webhook_secret']);

    $providedSig =
        trim((string)($_SERVER['HTTP_X_WEBHOOK_SIGNATURE'] ?? '')) ?:
        trim((string)($_SERVER['HTTP_X_RAZORPAY_SIGNATURE'] ?? '')) ?:
        trim((string)($_SERVER['HTTP_X_SIGNATURE'] ?? '')) ?:
        pg_pick_string($flat, ['signature', 'hmac', 'hash']);

    $authenticated = false;
    if ($providedToken !== '') {
        if (($token !== '' && hash_equals($token, $providedToken)) || ($secret !== '' && hash_equals($secret, $providedToken))) {
            $authenticated = true;
        }
    }
    if (!$authenticated && $providedSig !== '') {
        $key = $secret !== '' ? $secret : $token;
        if ($key !== '') {
            $rawHmac = hash_hmac('sha256', $rawBodyString, $key);
            $canonicalHmac = hash_hmac('sha256', "{$order['id']}|{$order['amount']}|{$reportedStatus}", $key);
            if (hash_equals($rawHmac, $providedSig) || hash_equals($canonicalHmac, $providedSig)) {
                $authenticated = true;
            }
        }
    }

    // Authoritative server-side verification if checkStatusUrl is configured
    $checkUrl = trim((string)($cfg['checkStatusUrl'] ?? ''));
    if ($checkUrl !== '' && is_safe_external_https_url($checkUrl)) {
        $checked = query_gateway_status_server_side($order);
        if (!$checked['reachable']) {
            return ['statusCode' => 502, 'ok' => false, 'message' => "Could not reach gateway status check ({$checked['note']}). Balance not credited.", 'order' => format_payment_order_row($order), 'alreadyProcessed' => false];
        }
        if ($checked['kind'] === 'paid') {
            if ($checked['verifiedAmount'] !== null && $checked['verifiedAmount'] !== (int)$order['amount']) {
                $failedOrder = finalize_order_failed($order['id'], "Amount mismatch from gateway ({$checked['verifiedAmount']} != {$order['amount']})");
                return ['statusCode' => 400, 'ok' => false, 'message' => 'Payment amount mismatch. Order marked failed without crediting balance.', 'order' => $failedOrder, 'alreadyProcessed' => false];
            }
            $done = finalize_order_success($order['id'], $checked['gatewayTxnId'] ?: $gatewayTxnId, 'Verified via gateway status API');
            return ['statusCode' => 200, 'ok' => true, 'message' => 'Payment verified and credited.', 'order' => $done['order'], 'alreadyProcessed' => $done['alreadyProcessed']];
        }
        if ($checked['kind'] === 'failed') {
            $failedOrder = finalize_order_failed($order['id'], 'Gateway reported: ' . $checked['note']);
            return ['statusCode' => 200, 'ok' => false, 'message' => 'Gateway reported payment failed.', 'order' => $failedOrder, 'alreadyProcessed' => false];
        }
        return ['statusCode' => 202, 'ok' => false, 'message' => 'Payment is still pending confirmation from gateway.', 'order' => format_payment_order_row($order), 'alreadyProcessed' => false];
    }

    if (!$authenticated) {
        return ['statusCode' => 401, 'ok' => false, 'message' => 'Unverified gateway callback rejected. Valid API token or HMAC signature required.', 'order' => format_payment_order_row($order), 'alreadyProcessed' => false];
    }

    $kind = pg_normalize_status_kind($reportedStatus);
    if ($kind === 'paid') {
        if ($reportedAmt !== null && $reportedAmt !== (int)$order['amount']) {
            $failedOrder = finalize_order_failed($order['id'], "Callback amount mismatch ({$reportedAmt} != {$order['amount']})");
            return ['statusCode' => 400, 'ok' => false, 'message' => 'Amount mismatch. Balance not credited.', 'order' => $failedOrder, 'alreadyProcessed' => false];
        }
        $done = finalize_order_success($order['id'], $gatewayTxnId, 'Verified via signed gateway webhook');
        return ['statusCode' => 200, 'ok' => true, 'message' => 'Payment verified and credited.', 'order' => $done['order'], 'alreadyProcessed' => $done['alreadyProcessed']];
    }

    if ($kind === 'failed') {
        $failedOrder = finalize_order_failed($order['id'], 'Gateway status: ' . ($reportedStatus ?: 'FAILED'));
        return ['statusCode' => 200, 'ok' => false, 'message' => 'Payment failed/cancelled.', 'order' => $failedOrder, 'alreadyProcessed' => false];
    }

    return ['statusCode' => 202, 'ok' => false, 'message' => 'Callback received; payment still pending.', 'order' => format_payment_order_row($order), 'alreadyProcessed' => false];
}

function poll_gateway_order_status(array $order, array $user): array {
    $cfg = get_payment_gateway_config();
    $checkUrl = trim((string)($cfg['checkStatusUrl'] ?? ''));

    if ($order['status'] === 'Pending' && $checkUrl !== '' && is_safe_external_https_url($checkUrl)) {
        $checked = query_gateway_status_server_side($order);
        if ($checked['reachable'] && $checked['kind'] === 'paid') {
            if ($checked['verifiedAmount'] === null || $checked['verifiedAmount'] === (int)$order['amount']) {
                finalize_order_success($order['id'], $checked['gatewayTxnId'], 'Verified via gateway status check');
            } else {
                finalize_order_failed($order['id'], "Amount mismatch ({$checked['verifiedAmount']} != {$order['amount']})");
            }
        } elseif ($checked['reachable'] && $checked['kind'] === 'failed') {
            finalize_order_failed($order['id'], 'Gateway reported: ' . $checked['note']);
        }
    }

    $pdo = get_pdo();
    $oStmt = $pdo->prepare('SELECT * FROM payment_orders WHERE id = ? LIMIT 1');
    $oStmt->execute([$order['id']]);
    $latestOrder = $oStmt->fetch();

    $tStmt = $pdo->prepare('SELECT * FROM wallet_transactions WHERE id = ? LIMIT 1');
    $tStmt->execute([$order['transaction_id']]);
    $latestTx = $tStmt->fetch();

    $uStmt = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
    $uStmt->execute([$user['id']]);
    $latestUser = $uStmt->fetch() ?: $user;

    return [
        'order' => format_payment_order_row($latestOrder),
        'transaction' => $latestTx ? format_tx_row($latestTx) : null,
        'user' => format_user_row($latestUser),
    ];
}
