import crypto from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';
import {
  adeptStore,
  type StoredPaymentOrder,
  type StoredTransaction,
  type StoredUser,
} from './store.ts';
import {
  constantTimeEqualString,
  getEffectivePaymentGatewaySecrets,
  isSafeExternalHttpsUrl,
  sanitizeUser,
} from './authHelpers.ts';

function pickString(obj: Record<string, unknown>, keys: string[]): string {
  for (const k of keys) {
    const val = obj[k];
    if (typeof val === 'string' && val.trim()) return val.trim();
    if (typeof val === 'number' && Number.isFinite(val)) return String(val);
  }
  return '';
}

function flattenPayload(body: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...body };
  for (const nestedKey of ['data', 'result', 'order', 'payment', 'payload']) {
    const nested = body[nestedKey];
    if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
      const rec = nested as Record<string, unknown>;
      for (const [k, v] of Object.entries(rec)) {
        if (out[k] === undefined) {
          out[k] = v;
        }
        if (v && typeof v === 'object' && !Array.isArray(v)) {
          for (const [subK, subV] of Object.entries(v as Record<string, unknown>)) {
            if (out[subK] === undefined) {
              out[subK] = subV;
            }
          }
        }
      }
    }
  }
  return out;
}

function normalizeStatusKind(rawStatus: string): 'paid' | 'failed' | 'pending' {
  const s = rawStatus.trim().toUpperCase();
  if (
    s === 'SUCCESS' ||
    s === 'COMPLETED' ||
    s === 'PAID' ||
    s === 'TXN_SUCCESS' ||
    s === 'CAPTURED' ||
    s === 'SETTLED' ||
    s === 'PAYMENT.CAPTURED' ||
    s === 'ORDER_PAID' ||
    s === 'TRUE' ||
    s === '1'
  ) {
    return 'paid';
  }
  if (
    s === 'FAILED' ||
    s === 'FAILURE' ||
    s === 'CANCELLED' ||
    s === 'CANCELED' ||
    s === 'EXPIRED' ||
    s === 'REJECTED' ||
    s === 'DECLINED' ||
    s === 'PAYMENT.FAILED' ||
    s === 'TXN_FAILURE'
  ) {
    return 'failed';
  }
  return 'pending';
}

export async function initiateGatewayOrder(params: {
  user: StoredUser;
  amount: number;
  baseUrl: string;
}): Promise<{ order: StoredPaymentOrder; transaction: StoredTransaction }> {
  const { user, amount, baseUrl } = params;
  const db = adeptStore.getState();
  const { config, effectiveToken, effectiveSecret } = getEffectivePaymentGatewaySecrets();

  if (!config.enabled || !effectiveToken) {
    throw new Error('Payment Gateway is not enabled or API Token is not configured in Admin Panel.');
  }

  const minAmt = Math.max(10, Number(config.minDeposit) || 10);
  const maxAmt = Math.max(minAmt, Number(config.maxDeposit) || 50000);
  if (!Number.isInteger(amount) || amount < minAmt || amount > maxAmt) {
    throw new Error(`Deposit amount must be between ₹${minAmt} and ₹${maxAmt}.`);
  }

  const nowIso = new Date().toISOString();
  const orderId = `ORD${crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`;
  const returnUrl = `${baseUrl}/api/wallet/gateway/return?order_id=${encodeURIComponent(orderId)}`;
  const webhookUrl = `${baseUrl}/api/wallet/gateway/webhook`;

  let gatewayOrderId: string | null = null;
  let gatewayPaymentUrl: string | null = null;

  if (config.createOrderUrl) {
    if (!isSafeExternalHttpsUrl(config.createOrderUrl)) {
      throw new Error('Payment Gateway Create-Order URL must be a valid public HTTPS endpoint.');
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${effectiveToken}`,
      'x-api-key': effectiveToken,
      'x-client-id': effectiveToken,
    };
    if (effectiveSecret) {
      headers['x-client-secret'] = effectiveSecret;
    }

    const requestBody = {
      user_token: effectiveToken,
      api_token: effectiveToken,
      order_id: orderId,
      client_txn_id: orderId,
      amount: String(amount),
      order_amount: amount,
      order_currency: 'INR',
      currency: 'INR',
      customer_mobile: user.mobile || '9999999999',
      customer_name: user.fullName || user.username,
      customer_email: user.email,
      redirect_url: returnUrl,
      return_url: returnUrl,
      callback_url: webhookUrl,
      webhook_url: webhookUrl,
      remark1: user.username,
      remark2: user.id,
    };

    const gwRes = await fetch(config.createOrderUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(10000),
    });

    const gwRaw = await gwRes.text();
    let gwJson: Record<string, unknown> = {};
    try {
      gwJson = JSON.parse(gwRaw) as Record<string, unknown>;
    } catch {
      throw new Error('Payment gateway returned a non-JSON response when creating order.');
    }

    const flat = flattenPayload(gwJson);
    const gwOkFlag = flat.status;
    if (!gwRes.ok || gwOkFlag === false || gwOkFlag === 'false' || gwOkFlag === 'error') {
      const errMsg =
        pickString(flat, ['message', 'error', 'msg']) ||
        `Payment gateway rejected order creation (${gwRes.status}).`;
      throw new Error(errMsg);
    }

    const rawPayUrl = pickString(flat, [
      'payment_url',
      'payment_link',
      'checkout_url',
      'short_url',
      'url',
      'upi_link',
    ]);
    if (rawPayUrl && !isSafeExternalHttpsUrl(rawPayUrl)) {
      throw new Error('Payment gateway returned an unsafe payment redirect URL.');
    }
    gatewayPaymentUrl = rawPayUrl || null;
    gatewayOrderId =
      pickString(flat, ['gateway_order_id', 'cf_order_id', 'orderId', 'txn_id', 'id']) || orderId;
  }

  // Create Pending transaction & order — NEVER credit walletBalance until verified gateway return call!
  const tx: StoredTransaction = {
    id: `tx-${crypto.randomUUID().slice(0, 8)}`,
    userId: user.id,
    type: 'deposit',
    amount,
    direction: 'credit',
    title: `${config.displayName || 'Payment Gateway'} Deposit`,
    referenceId: orderId,
    status: 'Pending',
    createdAt: nowIso,
    note: 'Awaiting verified return call from Payment Gateway',
  };

  const order: StoredPaymentOrder = {
    id: orderId,
    userId: user.id,
    username: user.username,
    transactionId: tx.id,
    amount,
    provider: config.provider,
    status: 'Pending',
    gatewayOrderId,
    gatewayPaymentUrl,
    gatewayTxnId: null,
    createdAt: nowIso,
    verifiedAt: null,
  };

  db.transactions.unshift(tx);
  db.paymentOrders.unshift(order);
  adeptStore.persist();

  return { order, transaction: tx };
}

export async function queryGatewayStatusServerSide(order: StoredPaymentOrder): Promise<{
  reachable: boolean;
  kind: 'paid' | 'failed' | 'pending';
  verifiedAmount: number | null;
  gatewayTxnId: string | null;
  note: string;
}> {
  const { config, effectiveToken, effectiveSecret } = getEffectivePaymentGatewaySecrets();
  if (!config.checkStatusUrl || !effectiveToken || !isSafeExternalHttpsUrl(config.checkStatusUrl)) {
    return {
      reachable: false,
      kind: 'pending',
      verifiedAmount: null,
      gatewayTxnId: null,
      note: 'No server-side checkStatusUrl configured.',
    };
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    Authorization: `Bearer ${effectiveToken}`,
    'x-api-key': effectiveToken,
    'x-client-id': effectiveToken,
  };
  if (effectiveSecret) {
    headers['x-client-secret'] = effectiveSecret;
  }

  const res = await fetch(config.checkStatusUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      user_token: effectiveToken,
      api_token: effectiveToken,
      order_id: order.id,
      client_txn_id: order.id,
      gateway_order_id: order.gatewayOrderId || order.id,
    }),
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    return {
      reachable: false,
      kind: 'pending',
      verifiedAmount: null,
      gatewayTxnId: null,
      note: `Status check HTTP ${res.status}`,
    };
  }

  const raw = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const flat = flattenPayload(raw);
  const statusStr = pickString(flat, [
    'txnStatus',
    'payment_status',
    'order_status',
    'status',
    'state',
  ]);
  const amtStr = pickString(flat, ['amount', 'order_amount', 'txn_amount']);
  const parsedAmt = amtStr ? Math.round(Number(amtStr)) : null;
  const txnId =
    pickString(flat, ['utr', 'txn_id', 'cf_payment_id', 'payment_id', 'bank_ref', 'id']) || null;

  return {
    reachable: true,
    kind: normalizeStatusKind(statusStr),
    verifiedAmount: parsedAmt !== null && Number.isFinite(parsedAmt) ? parsedAmt : null,
    gatewayTxnId: txnId,
    note: statusStr || 'Checked gateway status',
  };
}

function finalizeOrderSuccess(
  order: StoredPaymentOrder,
  gatewayTxnId: string | null,
  note: string,
): { order: StoredPaymentOrder; user?: ReturnType<typeof sanitizeUser> } {
  const db = adeptStore.getState();
  if (order.status === 'Completed') {
    const existingUser = db.users.find((u) => u.id === order.userId);
    return { order, user: existingUser ? sanitizeUser(existingUser) : undefined };
  }

  const user = db.users.find((u) => u.id === order.userId);
  if (!user) {
    throw new Error('Order owner account not found.');
  }

  const nowIso = new Date().toISOString();
  order.status = 'Completed';
  order.verifiedAt = nowIso;
  order.gatewayTxnId = gatewayTxnId || order.gatewayTxnId || order.id;
  order.callbackPayloadNote = note.slice(0, 160);

  user.walletBalance += order.amount;

  const tx = db.transactions.find((t) => t.id === order.transactionId);
  if (tx) {
    tx.status = 'Completed';
    tx.referenceId = order.gatewayTxnId || order.id;
    tx.note = note.slice(0, 160);
  }

  db.notifications.unshift({
    id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
    userId: user.id,
    category: 'Reward',
    title: 'Payment Verified & Credited',
    message: `₹${order.amount} deposit confirmed by Payment Gateway (Ref: ${order.gatewayTxnId}).`,
    read: false,
    createdAt: nowIso,
  });

  adeptStore.persist();
  return { order, user: sanitizeUser(user) };
}

function finalizeOrderFailed(order: StoredPaymentOrder, note: string): StoredPaymentOrder {
  const db = adeptStore.getState();
  if (order.status !== 'Pending') return order;

  const nowIso = new Date().toISOString();
  order.status = 'Failed';
  order.verifiedAt = nowIso;
  order.callbackPayloadNote = note.slice(0, 160);

  const tx = db.transactions.find((t) => t.id === order.transactionId);
  if (tx && tx.status === 'Pending') {
    tx.status = 'Rejected';
    tx.note = note.slice(0, 160);
  }

  adeptStore.persist();
  return order;
}

export async function processGatewayCallback(params: {
  orderId: string;
  body: Record<string, unknown>;
  rawBodyString: string;
  headers: IncomingHttpHeaders;
}): Promise<{
  statusCode: number;
  ok: boolean;
  message: string;
  order?: StoredPaymentOrder;
  alreadyProcessed?: boolean;
}> {
  const db = adeptStore.getState();
  const order = db.paymentOrders.find(
    (o) => o.id === params.orderId || o.gatewayOrderId === params.orderId,
  );
  if (!order) {
    return { statusCode: 404, ok: false, message: 'Payment order not found.' };
  }

  if (order.status === 'Completed') {
    return {
      statusCode: 200,
      ok: true,
      message: 'Payment already verified.',
      order,
      alreadyProcessed: true,
    };
  }

  const { config, effectiveToken, effectiveSecret } = getEffectivePaymentGatewaySecrets();
  const flat = flattenPayload(params.body);

  const reportedStatus = pickString(flat, [
    'status',
    'txnStatus',
    'payment_status',
    'order_status',
    'event',
    'state',
  ]);
  const reportedAmountRaw = pickString(flat, ['amount', 'order_amount', 'txn_amount']);
  const reportedAmount = reportedAmountRaw ? Math.round(Number(reportedAmountRaw)) : null;
  const gatewayTxnId =
    pickString(flat, ['utr', 'txn_id', 'cf_payment_id', 'payment_id', 'bank_ref']) || null;

  // Extract verification proof (signature OR token OR server-side checkStatusUrl)
  const headerBearer =
    typeof params.headers.authorization === 'string' &&
    params.headers.authorization.startsWith('Bearer ')
      ? params.headers.authorization.slice(7).trim()
      : '';
  const providedToken =
    (typeof params.headers['x-gateway-token'] === 'string' ? params.headers['x-gateway-token'].trim() : '') ||
    (typeof params.headers['x-api-token'] === 'string' ? params.headers['x-api-token'].trim() : '') ||
    (typeof params.headers['x-gateway-secret'] === 'string' ? params.headers['x-gateway-secret'].trim() : '') ||
    headerBearer ||
    pickString(flat, ['api_token', 'user_token', 'secret', 'webhook_secret']);

  const providedSignature =
    (typeof params.headers['x-webhook-signature'] === 'string'
      ? params.headers['x-webhook-signature'].trim()
      : '') ||
    (typeof params.headers['x-razorpay-signature'] === 'string'
      ? params.headers['x-razorpay-signature'].trim()
      : '') ||
    (typeof params.headers['x-signature'] === 'string'
      ? params.headers['x-signature'].trim()
      : '') ||
    pickString(flat, ['signature', 'hmac', 'hash']);

  let authenticatedByCrypto = false;
  if (providedToken) {
    if (
      (effectiveToken && constantTimeEqualString(providedToken, effectiveToken)) ||
      (effectiveSecret && constantTimeEqualString(providedToken, effectiveSecret))
    ) {
      authenticatedByCrypto = true;
    }
  }

  if (!authenticatedByCrypto && providedSignature) {
    const signingKey = effectiveSecret || effectiveToken;
    if (signingKey) {
      const expectedRawHmac = crypto
        .createHmac('sha256', signingKey)
        .update(params.rawBodyString || '')
        .digest('hex');
      const expectedCanonicalHmac = crypto
        .createHmac('sha256', signingKey)
        .update(`${order.id}|${order.amount}|${reportedStatus}`)
        .digest('hex');
      if (
        constantTimeEqualString(providedSignature, expectedRawHmac) ||
        constantTimeEqualString(providedSignature, expectedCanonicalHmac)
      ) {
        authenticatedByCrypto = true;
      }
    }
  }

  // If checkStatusUrl is configured, always verify authoritatively with the external gateway server
  if (config.checkStatusUrl && isSafeExternalHttpsUrl(config.checkStatusUrl)) {
    const checked = await queryGatewayStatusServerSide(order);
    if (!checked.reachable) {
      return {
        statusCode: 502,
        ok: false,
        message: `Could not reach gateway status check (${checked.note}). Balance not credited.`,
        order,
      };
    }
    if (checked.kind === 'paid') {
      if (checked.verifiedAmount !== null && checked.verifiedAmount !== order.amount) {
        finalizeOrderFailed(order, `Amount mismatch from gateway (${checked.verifiedAmount} != ${order.amount})`);
        return {
          statusCode: 400,
          ok: false,
          message: 'Payment amount mismatch. Order marked failed without crediting balance.',
          order,
        };
      }
      const res = finalizeOrderSuccess(order, checked.gatewayTxnId || gatewayTxnId, 'Verified via gateway status API');
      return { statusCode: 200, ok: true, message: 'Payment verified and credited.', order: res.order };
    }
    if (checked.kind === 'failed') {
      const updated = finalizeOrderFailed(order, `Gateway reported: ${checked.note}`);
      return { statusCode: 200, ok: false, message: 'Gateway reported payment failed.', order: updated };
    }
    return {
      statusCode: 202,
      ok: false,
      message: 'Payment is still pending confirmation from gateway.',
      order,
    };
  }

  // No checkStatusUrl configured — require valid token or HMAC signature from gateway webhook
  if (!authenticatedByCrypto) {
    return {
      statusCode: 401,
      ok: false,
      message: 'Unverified gateway callback rejected. Valid API token or HMAC signature required.',
      order,
    };
  }

  const kind = normalizeStatusKind(reportedStatus);
  if (kind === 'paid') {
    if (reportedAmount !== null && Number.isFinite(reportedAmount) && reportedAmount !== order.amount) {
      finalizeOrderFailed(order, `Callback amount mismatch (${reportedAmount} != ${order.amount})`);
      return {
        statusCode: 400,
        ok: false,
        message: 'Amount mismatch. Balance not credited.',
        order,
      };
    }
    const res = finalizeOrderSuccess(order, gatewayTxnId, 'Verified via signed gateway webhook');
    return { statusCode: 200, ok: true, message: 'Payment verified and credited.', order: res.order };
  }

  if (kind === 'failed') {
    const updated = finalizeOrderFailed(order, `Gateway status: ${reportedStatus || 'FAILED'}`);
    return { statusCode: 200, ok: false, message: 'Payment failed/cancelled.', order: updated };
  }

  return {
    statusCode: 202,
    ok: false,
    message: 'Callback received; payment still pending.',
    order,
  };
}

export async function pollOrderStatus(
  order: StoredPaymentOrder,
  user: StoredUser,
): Promise<{
  order: StoredPaymentOrder;
  transaction: StoredTransaction | undefined;
  user: ReturnType<typeof sanitizeUser>;
}> {
  const db = adeptStore.getState();
  const { config } = getEffectivePaymentGatewaySecrets();

  if (order.status === 'Pending' && config.checkStatusUrl && isSafeExternalHttpsUrl(config.checkStatusUrl)) {
    try {
      const checked = await queryGatewayStatusServerSide(order);
      if (checked.reachable && checked.kind === 'paid') {
        if (checked.verifiedAmount === null || checked.verifiedAmount === order.amount) {
          finalizeOrderSuccess(order, checked.gatewayTxnId, 'Verified via gateway status check');
        } else {
          finalizeOrderFailed(order, `Amount mismatch (${checked.verifiedAmount} != ${order.amount})`);
        }
      } else if (checked.reachable && checked.kind === 'failed') {
        finalizeOrderFailed(order, `Gateway reported: ${checked.note}`);
      }
    } catch {
      // Keep pending if temporary network error
    }
  }

  const tx = db.transactions.find((t) => t.id === order.transactionId);
  return {
    order,
    transaction: tx,
    user: sanitizeUser(user),
  };
}
