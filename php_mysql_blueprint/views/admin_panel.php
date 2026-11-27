<?php
declare(strict_types=1);
if (!defined('BATTLES_PHP_APP')) {
    http_response_code(403);
    exit('Direct access forbidden');
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Battles Game — Admin &amp; Staff Panel</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css" />
</head>
<body class="bg-[#040B1A] text-slate-100 min-h-screen">
  <div id="admToast" class="hidden fixed top-4 right-4 z-[90] bg-slate-900 border border-cyan-400/40 text-xs font-bold px-4 py-3 rounded-xl shadow-2xl"></div>

  <!-- Admin Auth Gate -->
  <div id="admAuthGate" class="min-h-screen flex items-center justify-center p-4">
    <div class="w-full max-w-md bg-[#0A162E] border border-white/10 rounded-3xl p-6 shadow-2xl space-y-5">
      <div class="flex items-center justify-between">
        <div>
          <p class="text-[11px] font-black uppercase tracking-wider text-cyan-400">Battles Game Portal</p>
          <h1 id="admAuthTitle" class="text-xl font-black">Admin / Staff Login</h1>
        </div>
        <a href="/" class="text-xs font-bold text-slate-300 hover:text-white"><i class="fa-solid fa-arrow-left mr-1"></i>Player App</a>
      </div>

      <p id="admAuthErr" class="hidden text-xs font-semibold text-red-300 bg-red-500/15 border border-red-500/30 rounded-xl p-3"></p>

      <!-- First-Run Super Admin Setup Form -->
      <form id="admSetupForm" onsubmit="submitAdminSetup(event)" class="hidden space-y-3">
        <p class="text-xs text-amber-300 bg-amber-500/10 border border-amber-400/30 rounded-xl p-2.5">
          First-run setup: Create your Super Admin Gmail &amp; Password to unlock the panel.
        </p>
        <input id="setupAdmUser" type="text" required placeholder="Admin Username" class="w-full bg-slate-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm" />
        <input id="setupAdmEmail" type="email" required placeholder="Admin Gmail ID" class="w-full bg-slate-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm" />
        <input id="setupAdmPass" type="password" required minlength="6" placeholder="Admin Password (min 6 chars)" class="w-full bg-slate-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm" />
        <input id="setupAdmPin" type="text" placeholder="Optional 2FA PIN (4-6 digits)" class="w-full bg-slate-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm" />
        <button type="submit" class="w-full py-3 rounded-xl bg-indigo-600 font-extrabold text-sm">Create Super Admin &amp; Enter</button>
      </form>

      <!-- Admin / Staff Login Form -->
      <form id="admLoginForm" onsubmit="submitAdminLogin(event)" class="space-y-3">
        <input id="admLoginId" type="text" required placeholder="Admin or Staff Gmail / Username" class="w-full bg-slate-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm" />
        <input id="admLoginPass" type="password" required placeholder="Password" class="w-full bg-slate-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm" />
        <input id="admLogin2fa" type="text" placeholder="2FA PIN (if enabled)" class="hidden w-full bg-slate-950 border border-cyan-400/40 rounded-xl px-3.5 py-2.5 text-sm" />
        <button type="submit" class="w-full py-3 rounded-xl bg-red-600 hover:bg-red-500 font-extrabold text-sm">Login to Admin Panel</button>
      </form>
    </div>
  </div>

  <!-- Admin Dashboard Shell -->
  <div id="admShell" class="hidden min-h-screen flex flex-col lg:flex-row">
    <!-- Sidebar -->
    <aside class="w-full lg:w-64 bg-[#071126] border-b lg:border-b-0 lg:border-r border-white/10 p-4 flex flex-col gap-3 shrink-0">
      <div class="flex items-center justify-between">
        <div>
          <p class="text-[10px] font-black uppercase text-red-400">Battles Game</p>
          <h2 class="text-sm font-black">Control Center</h2>
          <p id="admActorBadge" class="text-[10px] text-cyan-300 font-semibold"></p>
        </div>
        <button onclick="adminLogout()" class="px-2.5 py-1.5 rounded-lg bg-red-500/20 text-red-300 text-xs font-bold"><i class="fa-solid fa-power-off"></i></button>
      </div>

      <nav class="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible pb-2 lg:pb-0 text-xs font-bold">
        <button onclick="showAdmSec('dashboard')" class="adm-nav px-3 py-2 rounded-xl bg-white/10 text-left whitespace-nowrap" data-sec="dashboard"><i class="fa-solid fa-chart-pie w-5 text-cyan-400"></i>Dashboard</button>
        <button onclick="showAdmSec('tournaments')" class="adm-nav px-3 py-2 rounded-xl hover:bg-white/5 text-left whitespace-nowrap" data-sec="tournaments"><i class="fa-solid fa-trophy w-5 text-amber-400"></i>Tournaments</button>
        <button onclick="showAdmSec('results')" class="adm-nav px-3 py-2 rounded-xl hover:bg-white/5 text-left whitespace-nowrap" data-sec="results"><i class="fa-solid fa-award w-5 text-emerald-400"></i>Results &amp; Winners</button>
        <button onclick="showAdmSec('wallet')" class="adm-nav px-3 py-2 rounded-xl hover:bg-white/5 text-left whitespace-nowrap" data-sec="wallet"><i class="fa-solid fa-wallet w-5 text-emerald-400"></i>Wallet &amp; Gateway Orders</button>
        <button onclick="showAdmSec('users')" class="adm-nav px-3 py-2 rounded-xl hover:bg-white/5 text-left whitespace-nowrap" data-sec="users"><i class="fa-solid fa-users w-5 text-sky-400"></i>Users</button>
        <button onclick="showAdmSec('staff')" class="adm-nav px-3 py-2 rounded-xl hover:bg-white/5 text-left whitespace-nowrap" data-sec="staff"><i class="fa-solid fa-user-shield w-5 text-indigo-400"></i>Staff Panel</button>
        <button onclick="showAdmSec('interior')" class="adm-nav px-3 py-2 rounded-xl hover:bg-white/5 text-left whitespace-nowrap" data-sec="interior"><i class="fa-solid fa-images w-5 text-pink-400"></i>Games &amp; Banners</button>
        <button onclick="showAdmSec('settings')" class="adm-nav px-3 py-2 rounded-xl hover:bg-white/5 text-left whitespace-nowrap" data-sec="settings"><i class="fa-solid fa-gear w-5 text-amber-300"></i>App &amp; Payment API</button>
        <button onclick="showAdmSec('comms')" class="adm-nav px-3 py-2 rounded-xl hover:bg-white/5 text-left whitespace-nowrap" data-sec="comms"><i class="fa-solid fa-headset w-5 text-cyan-300"></i>Support &amp; Notices</button>
        <button onclick="showAdmSec('security')" class="adm-nav px-3 py-2 rounded-xl hover:bg-white/5 text-left whitespace-nowrap" data-sec="security"><i class="fa-solid fa-shield-halved w-5 text-red-400"></i>Logs &amp; Backup</button>
      </nav>
      <a href="/" class="mt-auto text-center py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-slate-300">Open Player App</a>
    </aside>

    <!-- Main Admin Content -->
    <main class="flex-1 p-4 lg:p-6 space-y-6 overflow-y-auto">
      <!-- DASHBOARD -->
      <section id="adm-sec-dashboard" class="adm-sec space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="text-lg font-black">Dashboard Overview</h2>
          <button onclick="loadOverview()" class="px-3 py-1.5 rounded-xl bg-white/10 text-xs font-bold"><i class="fa-solid fa-rotate mr-1"></i>Refresh</button>
        </div>
        <div id="kpiGrid" class="grid grid-cols-2 sm:grid-cols-4 gap-3"></div>
      </section>

      <!-- TOURNAMENTS -->
      <section id="adm-sec-tournaments" class="adm-sec hidden space-y-4">
        <h2 class="text-lg font-black">Tournament Management</h2>
        <form onsubmit="createTournament(event)" class="bg-[#0A162E] border border-white/10 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <input id="tName" required placeholder="Tournament Title" class="bg-slate-950 border border-white/15 rounded-xl px-3 py-2" />
          <select id="tCategory" class="bg-slate-950 border border-white/15 rounded-xl px-3 py-2">
            <option>BR FULL MAP</option><option>CS 1V1 / 2V2</option><option>BR SURVIVAL</option><option>LW 1V1 / 2V2</option>
            <option>BR SURVIVAL 2</option><option>CS ONETAP</option><option>LW LOSE</option><option>LW 15 ENTRY</option>
            <option>ONLY UMP</option><option>FREE MATCH</option><option>CS 4V4</option><option>LW HEADSHOT</option>
          </select>
          <select id="tType" class="bg-slate-950 border border-white/15 rounded-xl px-3 py-2"><option>Solo</option><option>Duo</option><option>Squad</option></select>
          <input id="tMap" value="Bermuda" placeholder="Map Name" class="bg-slate-950 border border-white/15 rounded-xl px-3 py-2" />
          <input id="tFee" type="number" value="20" placeholder="Entry Fee ₹" class="bg-slate-950 border border-white/15 rounded-xl px-3 py-2" />
          <input id="tPrize" type="number" value="500" placeholder="Prize Pool ₹" class="bg-slate-950 border border-white/15 rounded-xl px-3 py-2" />
          <input id="tKill" type="number" value="10" placeholder="Per Kill ₹" class="bg-slate-950 border border-white/15 rounded-xl px-3 py-2" />
          <input id="tSlots" type="number" value="48" placeholder="Total Slots" class="bg-slate-950 border border-white/15 rounded-xl px-3 py-2" />
          <input id="tDate" type="date" class="bg-slate-950 border border-white/15 rounded-xl px-3 py-2" />
          <input id="tTime" value="08:00 PM" placeholder="Match Time" class="bg-slate-950 border border-white/15 rounded-xl px-3 py-2" />
          <input id="tRoomId" placeholder="Room ID" class="bg-slate-950 border border-white/15 rounded-xl px-3 py-2" />
          <input id="tRoomPass" placeholder="Room Password" class="bg-slate-950 border border-white/15 rounded-xl px-3 py-2" />
          <input id="tBannerUrl" placeholder="Banner Image URL (optional)" class="sm:col-span-2 bg-slate-950 border border-white/15 rounded-xl px-3 py-2" />
          <button type="submit" class="py-2 rounded-xl bg-emerald-500 text-slate-950 font-extrabold">+ Create Tournament</button>
        </form>
        <div id="admTournamentsList" class="space-y-2.5"></div>
      </section>

      <!-- RESULTS -->
      <section id="adm-sec-results" class="adm-sec hidden space-y-4">
        <h2 class="text-lg font-black">Publish Match Result &amp; Credit Prize</h2>
        <form onsubmit="publishResult(event)" class="bg-[#0A162E] border border-white/10 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <select id="resTrnSelect" class="bg-slate-950 border border-white/15 rounded-xl px-3 py-2"></select>
          <input id="resUser" required placeholder="Player Username" class="bg-slate-950 border border-white/15 rounded-xl px-3 py-2" />
          <input id="resUid" placeholder="Player UID" class="bg-slate-950 border border-white/15 rounded-xl px-3 py-2" />
          <input id="resKills" type="number" value="0" placeholder="Kills" class="bg-slate-950 border border-white/15 rounded-xl px-3 py-2" />
          <input id="resPoints" type="number" value="100" placeholder="Winning Prize ₹" class="bg-slate-950 border border-white/15 rounded-xl px-3 py-2" />
          <label class="flex items-center gap-2 font-bold"><input id="resWinner" type="checkbox" checked /> Mark Winner</label>
          <button type="submit" class="sm:col-span-3 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-extrabold">Publish Result &amp; Auto-Credit Wallet</button>
        </form>
        <div id="admResultsList" class="space-y-2"></div>
      </section>

      <!-- WALLET & PAYMENT GATEWAY ORDERS -->
      <section id="adm-sec-wallet" class="adm-sec hidden space-y-4">
        <h2 class="text-lg font-black">Payment Gateway Orders &amp; Withdrawals</h2>
        <div class="bg-[#0A162E] border border-cyan-400/25 rounded-2xl p-4 space-y-2.5">
          <h3 class="text-xs font-extrabold uppercase text-cyan-300">Payment Gateway Deposit Orders</h3>
          <div id="admPaymentOrdersList" class="space-y-2"></div>
        </div>
        <div class="bg-[#0A162E] border border-white/10 rounded-2xl p-4 space-y-2.5">
          <h3 class="text-xs font-extrabold uppercase text-amber-300">Pending Withdrawals</h3>
          <div id="admWithdrawalsList" class="space-y-2"></div>
        </div>
      </section>

      <!-- USERS -->
      <section id="adm-sec-users" class="adm-sec hidden space-y-4">
        <h2 class="text-lg font-black">Registered Players</h2>
        <div id="admUsersList" class="space-y-2"></div>
      </section>

      <!-- STAFF -->
      <section id="adm-sec-staff" class="adm-sec hidden space-y-4">
        <h2 class="text-lg font-black">Staff Panel Accounts</h2>
        <form onsubmit="createStaff(event)" class="bg-[#0A162E] border border-white/10 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
          <input id="stfUser" required placeholder="Staff Username" class="bg-slate-950 border border-white/15 rounded-xl px-3 py-2" />
          <input id="stfEmail" type="email" required placeholder="Staff Email" class="bg-slate-950 border border-white/15 rounded-xl px-3 py-2" />
          <input id="stfPass" type="password" required minlength="6" placeholder="Staff Password" class="bg-slate-950 border border-white/15 rounded-xl px-3 py-2" />
          <select id="stfRole" class="bg-slate-950 border border-white/15 rounded-xl px-3 py-2">
            <option>Tournament Manager</option><option>Match Manager</option><option>Result Manager</option><option>User Support</option>
          </select>
          <button type="submit" class="sm:col-span-4 py-2.5 rounded-xl bg-indigo-600 font-extrabold">+ Create Staff Login</button>
        </form>
        <div id="admStaffList" class="space-y-2"></div>
      </section>

      <!-- GAMES & BANNERS INTERIOR -->
      <section id="adm-sec-interior" class="adm-sec hidden space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="text-lg font-black">Game Tiles &amp; Banner URLs</h2>
          <button onclick="saveTilesAndBanners()" class="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold">Save Changes</button>
        </div>
        <div id="admTilesEditor" class="grid grid-cols-1 sm:grid-cols-2 gap-3"></div>
      </section>

      <!-- APP SETTINGS + PAYMENT GATEWAY API TOKEN -->
      <section id="adm-sec-settings" class="adm-sec hidden space-y-5">
        <h2 class="text-lg font-black">App Settings &amp; Payment Gateway</h2>
        <form onsubmit="saveAppSettings(event)" class="bg-[#0A162E] border border-white/10 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div><label class="font-bold text-slate-400">App Name</label><input id="setAppName" class="mt-1 w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2" /></div>
          <div><label class="font-bold text-slate-400">App Logo URL</label><input id="setLogoUrl" class="mt-1 w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2" /></div>
          <div><label class="font-bold text-slate-400">Login Bg Color</label><input id="setLoginBg" class="mt-1 w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2" /></div>
          <div><label class="font-bold text-slate-400">Home Bg Color</label><input id="setHomeBg" class="mt-1 w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2" /></div>
          <label class="flex items-center gap-2 font-bold"><input id="setMaint" type="checkbox" /> Maintenance Mode</label>
          <label class="flex items-center gap-2 font-bold"><input id="setReg" type="checkbox" checked /> Registration Enabled</label>
          <button type="submit" class="sm:col-span-2 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-extrabold">Save App Interior Settings</button>
        </form>

        <form onsubmit="savePaymentGateway(event)" class="bg-[#0A162E] border border-emerald-400/30 rounded-2xl p-4 space-y-3 text-xs">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-black text-emerald-300"><i class="fa-solid fa-credit-card mr-1.5"></i>Payment Gateway &amp; API Token Settings</h3>
            <label class="flex items-center gap-2 font-bold"><input id="pgEnabled" type="checkbox" /> Enable Gateway</label>
          </div>
          <p class="text-[11px] text-slate-300">Webhook URL: <code class="text-cyan-300" id="pgWebhookUrl"></code> | Return URL: <code class="text-cyan-300" id="pgReturnUrl"></code></p>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label class="font-bold text-slate-400">Provider</label>
              <select id="pgProvider" class="mt-1 w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2">
                <option value="upi_gateway">UPI Gateway</option><option value="cashfree">Cashfree</option><option value="razorpay">Razorpay</option><option value="custom_webhook">Custom Webhook</option>
              </select>
            </div>
            <div><label class="font-bold text-slate-400">Display Name</label><input id="pgDisplayName" class="mt-1 w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2" /></div>
            <div><label class="font-bold text-slate-400">API Token <span id="pgTokenMask" class="text-emerald-400"></span></label><input id="pgApiToken" type="password" placeholder="Paste new API token to save" class="mt-1 w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2" /></div>
            <div><label class="font-bold text-slate-400">Webhook Secret <span id="pgSecretMask" class="text-emerald-400"></span></label><input id="pgApiSecret" type="password" placeholder="Paste webhook secret (optional)" class="mt-1 w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2" /></div>
            <div><label class="font-bold text-slate-400">Create-Order HTTPS URL</label><input id="pgCreateUrl" placeholder="https://..." class="mt-1 w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2" /></div>
            <div><label class="font-bold text-slate-400">Check-Status HTTPS URL</label><input id="pgStatusUrl" placeholder="https://..." class="mt-1 w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2" /></div>
            <div><label class="font-bold text-slate-400">Min Deposit (₹10+)</label><input id="pgMinDep" type="number" min="10" value="10" class="mt-1 w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2" /></div>
            <div><label class="font-bold text-slate-400">Max Deposit</label><input id="pgMaxDep" type="number" value="50000" class="mt-1 w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2" /></div>
          </div>
          <button type="submit" class="w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-extrabold">Save Payment Gateway Settings</button>
        </form>
      </section>

      <!-- COMMS & SUPPORT -->
      <section id="adm-sec-comms" class="adm-sec hidden space-y-4">
        <h2 class="text-lg font-black">Announcements, Broadcast &amp; Support Tickets</h2>
        <form onsubmit="createAnnouncement(event)" class="bg-[#0A162E] border border-white/10 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <input id="annTitle" required placeholder="Announcement Title" class="bg-slate-950 border border-white/15 rounded-xl px-3 py-2" />
          <input id="annMsg" required placeholder="Announcement Message" class="bg-slate-950 border border-white/15 rounded-xl px-3 py-2" />
          <button type="submit" class="py-2 rounded-xl bg-amber-500 text-slate-950 font-extrabold">Publish Notice</button>
        </form>
        <div id="admTicketsList" class="space-y-2"></div>
      </section>

      <!-- SECURITY & BACKUP -->
      <section id="adm-sec-security" class="adm-sec hidden space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="text-lg font-black">Security Logs &amp; Backup</h2>
          <a href="/api/manage/backup/json" class="px-3.5 py-2 rounded-xl bg-cyan-500 text-slate-950 text-xs font-extrabold">Download JSON Backup</a>
        </div>
        <div id="admLogsList" class="space-y-1.5 text-xs"></div>
      </section>
    </main>
  </div>

<script>
let admToken = null;
let ov = null;
let appCfg = null;

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}

function toast(msg) {
  const el = document.getElementById('admToast');
  el.textContent = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 3500);
}

async function admApi(url, opts = {}) {
  const headers = { 'X-Requested-With': 'XMLHttpRequest', ...(opts.headers || {}) };
  if (opts.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
  if (admToken) headers['Authorization'] = 'Bearer ' + admToken;
  const res = await fetch(url, { ...opts, credentials: 'same-origin', headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || ('Request failed (' + res.status + ')'));
  return data;
}

async function initAdmin() {
  try {
    const st = await admApi('/api/admin-auth/status');
    if (!st.superAdminSetupComplete) {
      document.getElementById('admAuthTitle').textContent = 'Super Admin Setup';
      document.getElementById('admSetupForm').classList.remove('hidden');
      document.getElementById('admLoginForm').classList.add('hidden');
    }
  } catch {}
  try { await loadOverview(); } catch {}
}

async function submitAdminSetup(e) {
  e.preventDefault();
  try {
    const res = await admApi('/api/admin-auth/setup', {
      method: 'POST',
      body: JSON.stringify({
        username: document.getElementById('setupAdmUser').value.trim(),
        email: document.getElementById('setupAdmEmail').value.trim(),
        password: document.getElementById('setupAdmPass').value,
        twoFactorPin: document.getElementById('setupAdmPin').value.trim() || undefined
      })
    });
    admToken = res.token;
    await loadOverview();
  } catch (err) {
    const er = document.getElementById('admAuthErr'); er.textContent = err.message; er.classList.remove('hidden');
  }
}

async function submitAdminLogin(e) {
  e.preventDefault();
  try {
    const res = await admApi('/api/admin-auth/login', {
      method: 'POST',
      body: JSON.stringify({
        identifier: document.getElementById('admLoginId').value.trim(),
        password: document.getElementById('admLoginPass').value,
        twoFactorCode: document.getElementById('admLogin2fa').value.trim() || undefined
      })
    });
    if (res.requires2FA) {
      document.getElementById('admLogin2fa').classList.remove('hidden');
      toast('Enter your 2FA PIN.');
      return;
    }
    admToken = res.token;
    await loadOverview();
  } catch (err) {
    const er = document.getElementById('admAuthErr'); er.textContent = err.message; er.classList.remove('hidden');
  }
}

async function adminLogout() {
  try { await admApi('/api/admin-auth/logout', { method: 'POST' }); } catch {}
  admToken = null;
  document.getElementById('admShell').classList.add('hidden');
  document.getElementById('admAuthGate').classList.remove('hidden');
}

function showAdmSec(sec) {
  document.querySelectorAll('.adm-sec').forEach(s => s.classList.add('hidden'));
  document.getElementById('adm-sec-' + sec).classList.remove('hidden');
  document.querySelectorAll('.adm-nav').forEach(b => {
    b.className = 'adm-nav px-3 py-2 rounded-xl text-left whitespace-nowrap ' + (b.dataset.sec === sec ? 'bg-white/10 text-white' : 'text-slate-300 hover:bg-white/5');
  });
}

async function loadOverview() {
  const [data, boot] = await Promise.all([admApi('/api/manage/overview'), admApi('/api/bootstrap')]);
  ov = data;
  appCfg = boot.appConfig;
  document.getElementById('admAuthGate').classList.add('hidden');
  document.getElementById('admShell').classList.remove('hidden');
  document.getElementById('admActorBadge').textContent = ov.actor.email + ' (' + ov.actor.role + ')';
  renderOverview();
}

function renderOverview() {
  const k = ov.kpis;
  const cards = [
    ['Total Users', k.totalUsers], ['Active Users', k.activeUsers], ['Staff Members', k.totalStaff], ['Tournaments', k.totalTournaments],
    ['Upcoming', k.upcomingTournaments], ['Ongoing', k.ongoingTournaments], ['Completed', k.completedTournaments], ['Open Tickets', k.openTickets]
  ];
  document.getElementById('kpiGrid').innerHTML = cards.map(([lbl, val]) =>
    `<div class="bg-[#0A162E] border border-white/10 rounded-2xl p-4"><p class="text-[11px] text-slate-400 font-bold">${esc(lbl)}</p><p class="text-2xl font-black mt-1">${esc(val)}</p></div>`
  ).join('');

  // Tournaments & Result select
  document.getElementById('resTrnSelect').innerHTML = ov.tournaments.map(t => `<option value="${esc(t.id)}">${esc(t.name)} (${esc(t.code)})</option>`).join('');
  document.getElementById('admTournamentsList').innerHTML = ov.tournaments.map(t => `<div class="bg-[#0A162E] border border-white/10 rounded-xl p-3 text-xs flex flex-wrap items-center justify-between gap-2">
    <div><p class="font-black">${esc(t.name)} <span class="text-cyan-400">(${esc(t.code)})</span></p><p class="text-slate-400">${esc(t.gameCategory)} · ₹${esc(t.entryFee)} · ${esc(t.joinedCount)}/${esc(t.totalSlots)} · Room: ${esc(t.roomId || '—')}</p></div>
    <div class="flex gap-2">
      <button onclick="toggleRoomReveal('${esc(t.id)}', ${!t.roomRevealed})" class="px-2.5 py-1 rounded-lg bg-cyan-500/20 text-cyan-300 font-bold">${t.roomRevealed ? 'Hide Room' : 'Reveal Room'}</button>
      <button onclick="deleteTournament('${esc(t.id)}')" class="px-2.5 py-1 rounded-lg bg-red-500/20 text-red-300 font-bold">Delete</button>
    </div>
  </div>`).join('');

  // Payment Gateway Orders
  const orders = ov.paymentOrders || [];
  document.getElementById('admPaymentOrdersList').innerHTML = orders.length ? orders.map(o => `<div class="bg-slate-950/70 border border-white/10 rounded-xl p-2.5 text-xs flex items-center justify-between">
    <div><p class="font-bold">${esc(o.username)} — ₹${esc(o.amount)} <span class="text-amber-300">(${esc(o.status)})</span></p><p class="text-[10px] text-slate-400">${esc(o.id)} · ${esc(o.gatewayTxnId || 'Awaiting callback')}</p></div>
    ${o.status === 'Pending' ? `<div class="flex gap-1.5"><button onclick="resolveOrder('${esc(o.id)}','approve')" class="px-2.5 py-1 rounded-lg bg-emerald-500 text-slate-950 font-bold">Verify &amp; Credit</button><button onclick="resolveOrder('${esc(o.id)}','reject')" class="px-2.5 py-1 rounded-lg bg-red-600 font-bold">Reject</button></div>` : ''}
  </div>`).join('') : '<p class="text-xs text-slate-400">No gateway orders yet.</p>';

  // Pending Withdrawals
  document.getElementById('admWithdrawalsList').innerHTML = ov.pendingWithdrawals.length ? ov.pendingWithdrawals.map(w => `<div class="bg-slate-950/70 border border-white/10 rounded-xl p-2.5 text-xs flex items-center justify-between">
    <div><p class="font-bold">${esc(w.title)} — ₹${esc(w.amount)}</p><p class="text-[10px] text-slate-400">${esc(w.referenceId)}</p></div>
    <div class="flex gap-1.5"><button onclick="resolveWithdraw('${esc(w.id)}','approve')" class="px-2.5 py-1 rounded-lg bg-emerald-500 text-slate-950 font-bold">Approve</button><button onclick="resolveWithdraw('${esc(w.id)}','reject')" class="px-2.5 py-1 rounded-lg bg-red-600 font-bold">Reject</button></div>
  </div>`).join('') : '<p class="text-xs text-slate-400">No pending withdrawals.</p>';

  // Users
  document.getElementById('admUsersList').innerHTML = ov.users.map(u => `<div class="bg-[#0A162E] border border-white/10 rounded-xl p-3 text-xs flex items-center justify-between">
    <div><p class="font-bold">${esc(u.username)} (${esc(u.email)})</p><p class="text-slate-400">Balance: ₹${esc(u.walletBalance)} · Status: ${esc(u.accountStatus)}</p></div>
    <div class="flex gap-2">
      <button onclick="toggleBlockUser('${esc(u.id)}', '${u.accountStatus === 'Blocked' ? 'Verified' : 'Blocked'}')" class="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 font-bold">${u.accountStatus === 'Blocked' ? 'Unblock' : 'Block'}</button>
    </div>
  </div>`).join('');

  // Staff
  document.getElementById('admStaffList').innerHTML = ov.staffMembers.map(s => `<div class="bg-[#0A162E] border border-white/10 rounded-xl p-3 text-xs flex items-center justify-between">
    <div><p class="font-bold">${esc(s.username)} — ${esc(s.roleTitle)}</p><p class="text-slate-400">${esc(s.email)} (${esc(s.status)})</p></div>
    <button onclick="deleteStaff('${esc(s.id)}')" class="px-2.5 py-1 rounded-lg bg-red-500/20 text-red-300 font-bold">Delete</button>
  </div>`).join('');

  // Game Tiles Editor
  document.getElementById('admTilesEditor').innerHTML = (appCfg.gameTiles || []).map((g, idx) => `<div class="bg-[#0A162E] border border-white/10 rounded-xl p-3 text-xs space-y-2">
    <p class="font-black text-cyan-300">${esc(g.category)}</p>
    <input data-tile-title="${idx}" value="${esc(g.posterTitle)}" placeholder="Poster Title" class="w-full bg-slate-950 border border-white/15 rounded-lg px-2.5 py-1.5" />
    <input data-tile-img="${idx}" value="${esc(g.imageUrl)}" placeholder="Image URL" class="w-full bg-slate-950 border border-white/15 rounded-lg px-2.5 py-1.5" />
  </div>`).join('');

  // App Settings & Payment Gateway Settings
  document.getElementById('setAppName').value = appCfg.appName || '';
  document.getElementById('setLogoUrl').value = appCfg.appLogoUrl || '';
  document.getElementById('setLoginBg').value = appCfg.loginBgColor || '#d4d6dc';
  document.getElementById('setHomeBg').value = appCfg.homeBgColor || '#081730';
  document.getElementById('setMaint').checked = Boolean(appCfg.maintenanceMode);
  document.getElementById('setReg').checked = appCfg.registrationEnabled !== false;

  const pg = ov.paymentGateway || {};
  document.getElementById('pgEnabled').checked = Boolean(pg.enabled);
  document.getElementById('pgProvider').value = pg.provider || 'upi_gateway';
  document.getElementById('pgDisplayName').value = pg.displayName || 'UPI Payment Gateway';
  document.getElementById('pgTokenMask').textContent = pg.hasApiToken ? '(' + pg.apiTokenMasked + ')' : '(Not set)';
  document.getElementById('pgSecretMask').textContent = pg.hasApiSecret ? '(' + pg.apiSecretMasked + ')' : '';
  document.getElementById('pgCreateUrl').value = pg.createOrderUrl || '';
  document.getElementById('pgStatusUrl').value = pg.checkStatusUrl || '';
  document.getElementById('pgMinDep').value = pg.minDeposit || 10;
  document.getElementById('pgMaxDep').value = pg.maxDeposit || 50000;
  document.getElementById('pgWebhookUrl').textContent = location.origin + '/api/wallet/gateway/webhook';
  document.getElementById('pgReturnUrl').textContent = location.origin + '/api/wallet/gateway/return';

  // Tickets & Logs
  document.getElementById('admTicketsList').innerHTML = ov.tickets.map(t => `<div class="bg-[#0A162E] border border-white/10 rounded-xl p-3 text-xs space-y-1.5">
    <p class="font-bold">${esc(t.username)} — ${esc(t.subject)} (${esc(t.status)})</p>
    <p class="text-slate-300">${esc(t.message)}</p>
    <div class="flex gap-2"><input id="rep-${esc(t.id)}" placeholder="Reply to user..." class="flex-1 bg-slate-950 border border-white/15 rounded-lg px-2.5 py-1.5" /><button onclick="replyTicket('${esc(t.id)}')" class="px-3 py-1.5 rounded-lg bg-cyan-500 text-slate-950 font-bold">Resolve</button></div>
  </div>`).join('');

  document.getElementById('admLogsList').innerHTML = ov.auditLogs.map(l => `<div class="bg-[#0A162E] border border-white/10 rounded-lg px-3 py-2 flex justify-between">
    <span><strong>${esc(l.action)}</strong> · ${esc(l.details)}</span><span class="text-slate-400">${esc(l.actorEmail)}</span>
  </div>`).join('');
}

async function createTournament(e) {
  e.preventDefault();
  try {
    await admApi('/api/manage/tournaments', {
      method: 'POST',
      body: JSON.stringify({
        name: document.getElementById('tName').value.trim(),
        gameCategory: document.getElementById('tCategory').value,
        matchType: document.getElementById('tType').value,
        mapName: document.getElementById('tMap').value.trim(),
        entryFee: Number(document.getElementById('tFee').value),
        prizePool: Number(document.getElementById('tPrize').value),
        perKillReward: Number(document.getElementById('tKill').value),
        totalSlots: Number(document.getElementById('tSlots').value),
        matchDate: document.getElementById('tDate').value || new Date().toISOString().slice(0,10),
        matchTime: document.getElementById('tTime').value.trim(),
        roomId: document.getElementById('tRoomId').value.trim(),
        roomPassword: document.getElementById('tRoomPass').value.trim(),
        bannerUrl: document.getElementById('tBannerUrl').value.trim()
      })
    });
    toast('Tournament created!');
    e.target.reset();
    await loadOverview();
  } catch (err) { toast(err.message); }
}

async function toggleRoomReveal(id, reveal) {
  await admApi('/api/manage/tournaments/' + encodeURIComponent(id), { method: 'PATCH', body: JSON.stringify({ roomRevealed: reveal }) });
  await loadOverview();
}
async function deleteTournament(id) {
  await admApi('/api/manage/tournaments/' + encodeURIComponent(id), { method: 'DELETE' });
  await loadOverview();
}
async function publishResult(e) {
  e.preventDefault();
  try {
    await admApi('/api/manage/results', {
      method: 'POST',
      body: JSON.stringify({
        tournamentId: document.getElementById('resTrnSelect').value,
        playerUsername: document.getElementById('resUser').value.trim(),
        playerUid: document.getElementById('resUid').value.trim(),
        kills: Number(document.getElementById('resKills').value),
        matchPoints: Number(document.getElementById('resPoints').value),
        placementPoints: 0,
        winnerFlag: document.getElementById('resWinner').checked,
        status: 'Published'
      })
    });
    toast('Result published & balance credited!');
    await loadOverview();
  } catch (err) { toast(err.message); }
}
async function resolveOrder(id, decision) {
  await admApi('/api/manage/payment-orders/' + encodeURIComponent(id) + '/resolve', { method: 'POST', body: JSON.stringify({ decision }) });
  toast('Payment order updated.'); await loadOverview();
}
async function resolveWithdraw(id, decision) {
  await admApi('/api/manage/withdrawals/' + encodeURIComponent(id), { method: 'PATCH', body: JSON.stringify({ decision }) });
  toast('Withdrawal updated.'); await loadOverview();
}
async function toggleBlockUser(id, accountStatus) {
  await admApi('/api/manage/users/' + encodeURIComponent(id), { method: 'PATCH', body: JSON.stringify({ accountStatus }) });
  await loadOverview();
}
async function createStaff(e) {
  e.preventDefault();
  try {
    await admApi('/api/manage/staff', {
      method: 'POST',
      body: JSON.stringify({
        username: document.getElementById('stfUser').value.trim(),
        email: document.getElementById('stfEmail').value.trim(),
        password: document.getElementById('stfPass').value,
        roleTitle: document.getElementById('stfRole').value,
        permissions: ['view_only', 'manage_tournaments', 'manage_matches', 'manage_results', 'manage_tickets']
      })
    });
    e.target.reset(); toast('Staff added!'); await loadOverview();
  } catch (err) { toast(err.message); }
}
async function deleteStaff(id) {
  await admApi('/api/manage/staff/' + encodeURIComponent(id), { method: 'DELETE' });
  await loadOverview();
}
async function saveTilesAndBanners() {
  const nextTiles = (appCfg.gameTiles || []).map((g, idx) => ({
    ...g,
    posterTitle: document.querySelector(`[data-tile-title="${idx}"]`).value.trim() || g.posterTitle,
    imageUrl: document.querySelector(`[data-tile-img="${idx}"]`).value.trim() || g.imageUrl
  }));
  await admApi('/api/manage/interior', { method: 'PATCH', body: JSON.stringify({ gameTiles: nextTiles }) });
  toast('Game tiles updated!'); await loadOverview();
}
async function saveAppSettings(e) {
  e.preventDefault();
  try {
    await admApi('/api/manage/interior', {
      method: 'PATCH',
      body: JSON.stringify({
        appName: document.getElementById('setAppName').value.trim(),
        appLogoUrl: document.getElementById('setLogoUrl').value.trim(),
        loginBgColor: document.getElementById('setLoginBg').value.trim(),
        homeBgColor: document.getElementById('setHomeBg').value.trim(),
        maintenanceMode: document.getElementById('setMaint').checked,
        registrationEnabled: document.getElementById('setReg').checked
      })
    });
    toast('App settings saved!'); await loadOverview();
  } catch (err) { toast(err.message); }
}
async function savePaymentGateway(e) {
  e.preventDefault();
  try {
    await admApi('/api/manage/payment-gateway', {
      method: 'PATCH',
      body: JSON.stringify({
        enabled: document.getElementById('pgEnabled').checked,
        provider: document.getElementById('pgProvider').value,
        displayName: document.getElementById('pgDisplayName').value.trim(),
        apiToken: document.getElementById('pgApiToken').value.trim() || undefined,
        apiSecret: document.getElementById('pgApiSecret').value.trim() || undefined,
        createOrderUrl: document.getElementById('pgCreateUrl').value.trim(),
        checkStatusUrl: document.getElementById('pgStatusUrl').value.trim(),
        minDeposit: Number(document.getElementById('pgMinDep').value),
        maxDeposit: Number(document.getElementById('pgMaxDep').value)
      })
    });
    document.getElementById('pgApiToken').value = '';
    document.getElementById('pgApiSecret').value = '';
    toast('Payment Gateway settings saved!'); await loadOverview();
  } catch (err) { toast(err.message); }
}
async function createAnnouncement(e) {
  e.preventDefault();
  await admApi('/api/manage/announcements', { method: 'POST', body: JSON.stringify({ category: 'Notice', title: document.getElementById('annTitle').value.trim(), message: document.getElementById('annMsg').value.trim() }) });
  e.target.reset(); toast('Announcement published.'); await loadOverview();
}
async function replyTicket(id) {
  const reply = document.getElementById('rep-' + id).value.trim();
  await admApi('/api/manage/tickets/' + encodeURIComponent(id), { method: 'PATCH', body: JSON.stringify({ status: 'Resolved', reply }) });
  toast('Ticket resolved.'); await loadOverview();
}

initAdmin();
</script>
</body>
</html>
