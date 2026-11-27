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
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>Battles Game — Esports Tournament Arena</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css" />
  <style>
    body { font-family: Inter, system-ui, -apple-system, sans-serif; -webkit-tap-highlight-color: transparent; }
    .no-scrollbar::-webkit-scrollbar { display: none; }
    .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
  </style>
</head>
<body class="bg-[#050E24] text-white min-h-screen">
  <!-- Toast Banner -->
  <div id="toastBox" class="hidden fixed top-4 left-1/2 -translate-x-1/2 z-[90] max-w-sm w-[92%] bg-slate-900/95 border border-cyan-400/40 text-white text-xs font-semibold px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2">
    <i class="fa-solid fa-circle-info text-cyan-400"></i>
    <span id="toastText" class="flex-1"></span>
  </div>

  <!-- Full-Screen Auth Gate (shown when logged out) -->
  <div id="authGate" class="hidden fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4" style="background-color:#d4d6dc;">
    <div class="w-full max-w-[420px] flex flex-col">
      <!-- Created Account Success Card -->
      <div id="createdSuccessCard" class="hidden bg-white text-slate-900 rounded-3xl p-6 shadow-2xl text-center space-y-4">
        <div class="w-16 h-16 mx-auto rounded-2xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center text-3xl">
          <i class="fa-solid fa-circle-check"></i>
        </div>
        <h2 class="text-xl font-extrabold">Account Created!</h2>
        <p class="text-xs text-slate-600">Welcome to <span class="brandNameSpan font-bold">Battles Game</span>, <span id="createdUsernameSpan" class="font-bold text-indigo-700"></span>! Your profile &amp; wallet are ready.</p>
        <button onclick="confirmCreatedAccount()" class="w-full py-3.5 rounded-2xl font-bold text-sm text-white shadow-lg bg-[#6200ee] hover:opacity-95">
          OK — Enter Matches Arena
        </button>
      </div>

      <!-- Login / Register Form Container -->
      <div id="authFormCard" class="bg-white/95 backdrop-blur text-slate-900 rounded-3xl p-6 shadow-2xl">
        <div class="flex items-center justify-between mb-4">
          <div>
            <p id="authHeading1" class="text-xs font-semibold text-slate-500">Welcome to,</p>
            <h1 id="authHeading2" class="text-2xl font-black tracking-tight text-slate-900">Login</h1>
          </div>
          <img id="authLogoImg" src="" alt="Logo" class="hidden w-12 h-12 rounded-2xl object-cover border border-slate-200" />
        </div>

        <!-- Saved Accounts Quick Chips -->
        <div id="savedAccountsBox" class="hidden mb-4">
          <p class="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Saved Accounts</p>
          <div id="savedAccountsList" class="flex flex-wrap gap-2"></div>
        </div>

        <div class="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 mb-4">
          <button type="button" id="tabLoginBtn" onclick="switchAuthMode('login')" class="py-2 rounded-lg text-xs font-bold bg-white shadow text-slate-900">Login</button>
          <button type="button" id="tabRegisterBtn" onclick="switchAuthMode('register')" class="py-2 rounded-lg text-xs font-bold text-slate-600">Register</button>
        </div>

        <p id="authErrorBox" class="hidden mb-3 text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2"></p>

        <!-- Login Form -->
        <form id="loginForm" onsubmit="submitLogin(event)" class="space-y-3">
          <div>
            <label class="text-[11px] font-bold text-slate-600">Email / Username / Mobile</label>
            <input id="loginIdentifier" type="text" required placeholder="Enter email, username or mobile" class="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
          </div>
          <div>
            <label class="text-[11px] font-bold text-slate-600">Password</label>
            <input id="loginPassword" type="password" required placeholder="Enter password" class="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
          </div>
          <button id="loginSubmitBtn" type="submit" class="w-full py-3 rounded-xl font-bold text-sm text-white shadow-lg" style="background-color:#6200ee;">
            Login to Arena
          </button>
        </form>

        <!-- Register Form -->
        <form id="registerForm" onsubmit="submitRegister(event)" class="hidden space-y-2.5">
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="text-[11px] font-bold text-slate-600">First Name</label>
              <input id="regFirst" type="text" required placeholder="First name" class="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label class="text-[11px] font-bold text-slate-600">Last Name</label>
              <input id="regLast" type="text" required placeholder="Last name" class="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
          </div>
          <div>
            <label class="text-[11px] font-bold text-slate-600">Username (Also Your Refer Code)</label>
            <input id="regUsername" type="text" required minlength="3" maxlength="20" placeholder="e.g. ProGamer99" class="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label class="text-[11px] font-bold text-slate-600">Mobile Number</label>
            <input id="regMobile" type="tel" required placeholder="10-digit mobile number" class="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label class="text-[11px] font-bold text-slate-600">Email Address</label>
            <input id="regEmail" type="email" required placeholder="you@gmail.com" class="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label class="text-[11px] font-bold text-slate-600">Password</label>
            <input id="regPassword" type="password" required minlength="6" placeholder="Min 6 characters" class="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label class="text-[11px] font-bold text-slate-600">Refer Code (Optional)</label>
            <input id="regRef" type="text" placeholder="Friend's username" class="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <button id="regSubmitBtn" type="submit" class="w-full py-3 rounded-xl font-bold text-sm text-white shadow-lg" style="background-color:#6200ee;">
            Create Account
          </button>
        </form>

        <div class="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
          <span>Battles Game Official</span>
          <a href="/?admin=1" class="font-bold text-indigo-600 hover:underline"><i class="fa-solid fa-shield-halved mr-1"></i>Admin / Staff Login</a>
        </div>
      </div>
    </div>
  </div>

  <!-- Main Player Shell -->
  <div id="appShell" class="max-w-md mx-auto min-h-screen flex flex-col pb-24 relative bg-[#081730] shadow-2xl">
    <!-- Top Header -->
    <header class="sticky top-0 z-30 bg-[#050E24]/95 backdrop-blur border-b border-white/10 px-4 py-3 flex items-center justify-between">
      <div class="flex items-center gap-2.5">
        <img id="hdrLogo" src="" alt="" class="hidden w-9 h-9 rounded-xl object-cover border border-amber-400/40" />
        <div id="hdrFallbackLogo" class="w-9 h-9 rounded-xl bg-gradient-to-br from-red-600 to-amber-500 flex items-center justify-center font-black text-sm shadow">
          <i class="fa-solid fa-crosshairs"></i>
        </div>
        <div>
          <h1 id="hdrAppName" class="text-sm font-black tracking-wide uppercase">Battles Game</h1>
          <p class="text-[10px] text-cyan-300 font-semibold">Esports Tournament Arena</p>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <button onclick="switchView('wallet')" class="flex items-center gap-1.5 bg-emerald-500/15 border border-emerald-400/40 px-2.5 py-1.5 rounded-xl text-xs font-extrabold text-emerald-300">
          <i class="fa-solid fa-wallet text-emerald-400"></i>
          <span>₹<span id="hdrBalance">0</span></span>
        </button>
        <button onclick="switchView('notifications')" class="relative w-9 h-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-slate-200">
          <i class="fa-solid fa-bell text-sm"></i>
          <span id="hdrUnreadDot" class="hidden absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-500"></span>
        </button>
      </div>
    </header>

    <!-- Dynamic Main Views -->
    <main class="flex-1 p-3.5 space-y-4">
      <!-- HOME VIEW -->
      <section id="view-home" class="space-y-4">
        <div id="announcementBar" class="hidden bg-amber-500/10 border border-amber-400/30 rounded-xl px-3 py-2 flex items-center gap-2 text-xs text-amber-200">
          <i class="fa-solid fa-bullhorn text-amber-400 shrink-0"></i>
          <p id="announcementText" class="truncate font-medium"></p>
        </div>

        <div id="bannerContainer" class="space-y-2"></div>

        <div>
          <div class="flex items-center justify-between mb-2.5">
            <h2 class="text-sm font-extrabold uppercase tracking-wider text-white flex items-center gap-2">
              <i class="fa-solid fa-gamepad text-red-500"></i> Esports Contests
            </h2>
            <button onclick="openCategory('All Games')" class="text-[11px] font-bold text-cyan-400">View All</button>
          </div>
          <div id="gameTilesGrid" class="grid grid-cols-3 gap-2.5"></div>
        </div>

        <div>
          <div class="flex items-center justify-between mb-2">
            <h2 class="text-sm font-extrabold uppercase tracking-wider text-white">Upcoming Matches</h2>
            <button onclick="loadBootstrap()" class="text-xs text-slate-400 hover:text-white"><i class="fa-solid fa-rotate"></i></button>
          </div>
          <div id="homeTournamentsList" class="space-y-3"></div>
        </div>
      </section>

      <!-- CONTESTS / MATCHES VIEW -->
      <section id="view-contests" class="hidden space-y-3">
        <div class="flex items-center justify-between">
          <h2 id="contestsTitle" class="text-base font-black uppercase">All Contests</h2>
          <button onclick="openCategory('All Games')" class="text-xs text-cyan-400 font-bold">Reset Filter</button>
        </div>
        <div class="grid grid-cols-3 gap-2 bg-white/5 p-1 rounded-xl border border-white/10">
          <button onclick="setContestTab('Upcoming')" data-ctab="Upcoming" class="ctab-btn py-2 rounded-lg text-xs font-bold bg-red-600 text-white">Upcoming</button>
          <button onclick="setContestTab('Ongoing')" data-ctab="Ongoing" class="ctab-btn py-2 rounded-lg text-xs font-bold text-slate-300">Ongoing</button>
          <button onclick="setContestTab('Resulted')" data-ctab="Resulted" class="ctab-btn py-2 rounded-lg text-xs font-bold text-slate-300">Results</button>
        </div>
        <div id="contestsList" class="space-y-3"></div>
      </section>

      <!-- LEADERBOARD VIEW -->
      <section id="view-leaderboard" class="hidden space-y-3">
        <div class="flex items-center justify-between">
          <h2 class="text-base font-black uppercase flex items-center gap-2"><i class="fa-solid fa-trophy text-amber-400"></i> Top Players</h2>
          <button onclick="loadBootstrap()" class="text-xs px-2.5 py-1 rounded-lg bg-white/10 font-bold"><i class="fa-solid fa-rotate mr-1"></i>Refresh</button>
        </div>
        <p class="text-[11px] text-slate-400">Automatic live rankings based on player balance, earnings &amp; wins.</p>
        <div id="leaderboardList" class="space-y-2"></div>
      </section>

      <!-- EARN / REFER VIEW -->
      <section id="view-earn" class="hidden space-y-4">
        <div class="bg-gradient-to-br from-indigo-900/70 to-slate-900 border border-indigo-400/30 rounded-2xl p-4 space-y-3">
          <div class="flex items-center gap-2.5">
            <div class="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center text-lg">
              <i class="fa-solid fa-gift"></i>
            </div>
            <div>
              <h2 class="text-sm font-black uppercase">Refer &amp; Earn</h2>
              <p class="text-[11px] text-slate-300">Your Username is your official Refer Code</p>
            </div>
          </div>
          <div class="bg-black/40 border border-white/15 rounded-xl px-4 py-3 flex items-center justify-between">
            <div>
              <p class="text-[10px] uppercase tracking-wider text-slate-400">Your Refer Code</p>
              <p id="myReferCodeText" class="text-lg font-black tracking-wider text-cyan-300">—</p>
            </div>
            <button onclick="copyReferCode()" class="px-3.5 py-2 rounded-xl bg-cyan-500 text-slate-950 text-xs font-extrabold">
              <i class="fa-solid fa-copy mr-1"></i>Copy
            </button>
          </div>
        </div>

        <div class="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-2.5">
          <h3 class="text-xs font-extrabold uppercase text-slate-300">Redeem Friend's Refer Code</h3>
          <div class="flex gap-2">
            <input id="applyRefInput" type="text" placeholder="Enter friend's username" class="flex-1 bg-slate-950/70 border border-white/15 rounded-xl px-3 py-2 text-xs text-white" />
            <button onclick="applyReferCode()" class="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold">Apply</button>
          </div>
        </div>

        <div class="bg-white/5 border border-white/10 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <h3 class="text-sm font-bold">Daily Check-In Bonus</h3>
            <p class="text-[11px] text-slate-400">Claim +25 Coins once every day</p>
          </div>
          <button onclick="claimDailyReward()" class="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-extrabold">Claim</button>
        </div>
      </section>

      <!-- WALLET VIEW -->
      <section id="view-wallet" class="hidden space-y-4">
        <div class="bg-gradient-to-br from-[#0B2248] to-[#07142D] border border-white/15 rounded-2xl p-4 text-center space-y-3">
          <p class="text-xs text-slate-300 font-bold uppercase tracking-wider">Total Balance</p>
          <p class="text-3xl font-black text-white">₹<span id="walletTotalBalance">0</span></p>
          <div class="grid grid-cols-2 gap-2 pt-2 border-t border-white/10 text-xs">
            <div class="bg-white/5 rounded-xl p-2">
              <p class="text-slate-400 text-[10px]">Deposit Balance</p>
              <p class="font-extrabold text-emerald-400">₹<span id="walletDepBalance">0</span></p>
            </div>
            <div class="bg-white/5 rounded-xl p-2">
              <p class="text-slate-400 text-[10px]">Win Balance</p>
              <p class="font-extrabold text-amber-400">₹<span id="walletWinBalance">0</span></p>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-2.5 pt-1">
            <button onclick="openWalletSub('deposit')" class="py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-extrabold text-xs">
              <i class="fa-solid fa-plus mr-1"></i>Add Money
            </button>
            <button onclick="openWalletSub('withdraw')" class="py-2.5 rounded-xl bg-red-600 text-white font-extrabold text-xs">
              <i class="fa-solid fa-arrow-up-right-from-square mr-1"></i>Withdraw
            </button>
          </div>
        </div>

        <!-- Deposit Gateway Box -->
        <div id="walletDepositBox" class="hidden bg-white/5 border border-emerald-400/30 rounded-2xl p-4 space-y-3">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-extrabold text-emerald-300">Add Money (Payment Gateway)</h3>
            <span id="pgStatusPill" class="text-[10px] font-bold px-2 py-0.5 rounded bg-white/10">Checking...</span>
          </div>
          <p id="pgDisabledNotice" class="hidden text-xs text-amber-300 bg-amber-500/10 border border-amber-400/30 rounded-xl p-2.5">
            Payment Gateway abhi Admin Panel mein configure ya enable nahi hai.
          </p>
          <div class="grid grid-cols-4 gap-2">
            <button type="button" onclick="setDepositAmt(20)" class="py-1.5 rounded-lg bg-white/10 text-xs font-bold">₹20</button>
            <button type="button" onclick="setDepositAmt(50)" class="py-1.5 rounded-lg bg-white/10 text-xs font-bold">₹50</button>
            <button type="button" onclick="setDepositAmt(100)" class="py-1.5 rounded-lg bg-white/10 text-xs font-bold">₹100</button>
            <button type="button" onclick="setDepositAmt(500)" class="py-1.5 rounded-lg bg-white/10 text-xs font-bold">₹500</button>
          </div>
          <input id="depositAmountInput" type="number" min="10" max="50000" placeholder="Enter amount (Min ₹10)" class="w-full bg-slate-950/80 border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white" />
          <button id="initiateDepositBtn" onclick="initiatePaymentDeposit()" class="w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-extrabold text-xs">
            Proceed to Payment Gateway
          </button>

          <!-- Pending Payment Order Card -->
          <div id="pendingOrderBox" class="hidden bg-slate-950/90 border border-cyan-400/40 rounded-xl p-3 space-y-2 text-xs">
            <div class="flex items-center justify-between">
              <span class="font-bold text-cyan-300">Order: <span id="pendingOrderId"></span></span>
              <span id="pendingOrderStatus" class="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold">Pending</span>
            </div>
            <p class="text-[11px] text-slate-300">Balance tabhi credit hoga jab Payment Gateway se verified return call aayega.</p>
            <div class="flex items-center gap-2">
              <a id="pendingCheckoutLink" href="#" target="_blank" rel="noopener noreferrer" class="hidden flex-1 text-center py-2 rounded-lg bg-cyan-500 text-slate-950 font-extrabold">
                Open Gateway Checkout
              </a>
              <button onclick="checkPendingOrderNow()" class="px-3 py-2 rounded-lg bg-white/10 font-bold">Verify Status</button>
            </div>
          </div>
        </div>

        <!-- Withdraw Box (Min ₹50) -->
        <div id="walletWithdrawBox" class="hidden bg-white/5 border border-red-400/30 rounded-2xl p-4 space-y-3">
          <h3 class="text-sm font-extrabold text-red-300">Withdraw Winning Amount (Min ₹50)</h3>
          <input id="withdrawAmountInput" type="number" min="50" max="50000" placeholder="Amount (Minimum ₹50)" class="w-full bg-slate-950/80 border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white" />
          <input id="withdrawUpiInput" type="text" placeholder="Enter UPI ID / Paytm Number" class="w-full bg-slate-950/80 border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white" />
          <button onclick="submitWithdrawal()" class="w-full py-2.5 rounded-xl bg-red-600 text-white font-extrabold text-xs">
            Submit Withdrawal Request
          </button>
        </div>

        <div>
          <h3 class="text-xs font-extrabold uppercase text-slate-300 mb-2">Wallet History</h3>
          <div id="walletTxList" class="space-y-2"></div>
        </div>
      </section>

      <!-- MENU & PROFILE VIEW -->
      <section id="view-menu" class="hidden space-y-3">
        <div class="bg-white/5 border border-white/10 rounded-2xl p-4 flex items-center gap-3">
          <div class="w-12 h-12 rounded-2xl bg-cyan-500/20 text-cyan-300 flex items-center justify-center text-xl font-black">
            <i class="fa-solid fa-user-astronaut"></i>
          </div>
          <div class="flex-1 min-w-0">
            <h3 id="menuPlayerName" class="text-sm font-black truncate">—</h3>
            <p id="menuPlayerEmail" class="text-[11px] text-slate-400 truncate">—</p>
            <p class="text-[10px] text-amber-300 font-bold mt-0.5">UID: <span id="menuPlayerUid">—</span></p>
          </div>
        </div>

        <div class="bg-white/5 border border-white/10 rounded-2xl p-4 grid grid-cols-4 gap-2 text-center">
          <div><p class="text-[10px] text-slate-400">Matches</p><p id="statMatches" class="text-sm font-black">0</p></div>
          <div><p class="text-[10px] text-slate-400">Wins</p><p id="statWins" class="text-sm font-black text-emerald-400">0</p></div>
          <div><p class="text-[10px] text-slate-400">Kills</p><p id="statKills" class="text-sm font-black text-red-400">0</p></div>
          <div><p class="text-[10px] text-slate-400">Won ₹</p><p id="statEarnings" class="text-sm font-black text-amber-400">0</p></div>
        </div>

        <div class="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-2.5">
          <h4 class="text-xs font-extrabold uppercase text-slate-300">Update Player Profile</h4>
          <input id="profFullName" type="text" placeholder="Full Name" class="w-full bg-slate-950/70 border border-white/15 rounded-xl px-3 py-2 text-xs" />
          <input id="profGameUid" type="text" placeholder="Free Fire UID (8-12 digits)" class="w-full bg-slate-950/70 border border-white/15 rounded-xl px-3 py-2 text-xs" />
          <input id="profMobile" type="text" placeholder="Mobile Number" class="w-full bg-slate-950/70 border border-white/15 rounded-xl px-3 py-2 text-xs" />
          <button onclick="savePlayerProfile()" class="w-full py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-extrabold text-xs">Save Profile</button>
        </div>

        <button onclick="switchView('support')" class="w-full py-3 rounded-xl bg-white/5 border border-white/10 text-xs font-bold flex items-center justify-between px-4">
          <span><i class="fa-solid fa-headset mr-2 text-cyan-400"></i>Customer Support</span>
          <i class="fa-solid fa-chevron-right text-slate-500"></i>
        </button>

        <button onclick="logoutPlayer()" class="w-full py-3 rounded-xl bg-red-600/20 border border-red-500/40 text-red-300 font-extrabold text-xs">
          <i class="fa-solid fa-right-from-bracket mr-1"></i>Logout Account
        </button>
      </section>

      <!-- NOTIFICATIONS VIEW -->
      <section id="view-notifications" class="hidden space-y-3">
        <div class="flex items-center justify-between">
          <h2 class="text-base font-black uppercase">Notifications</h2>
          <button onclick="markAllRead()" class="text-xs text-cyan-400 font-bold">Mark All Read</button>
        </div>
        <div id="notificationsList" class="space-y-2"></div>
      </section>

      <!-- SUPPORT VIEW -->
      <section id="view-support" class="hidden space-y-4">
        <h2 class="text-base font-black uppercase">Customer Support</h2>
        <form onsubmit="submitTicket(event)" class="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-2.5">
          <input id="tktSubject" type="text" required placeholder="Subject (e.g. Payment / Match Result)" class="w-full bg-slate-950/70 border border-white/15 rounded-xl px-3 py-2 text-xs" />
          <input id="tktMatchCode" type="text" placeholder="Match Code (Optional)" class="w-full bg-slate-950/70 border border-white/15 rounded-xl px-3 py-2 text-xs" />
          <textarea id="tktMessage" rows="3" required placeholder="Describe your issue..." class="w-full bg-slate-950/70 border border-white/15 rounded-xl px-3 py-2 text-xs"></textarea>
          <button type="submit" class="w-full py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-extrabold text-xs">Send Support Ticket</button>
        </form>
        <div id="ticketsList" class="space-y-2"></div>
      </section>
    </main>

    <!-- Bottom Navigation -->
    <nav class="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md z-40 bg-[#050E24]/95 backdrop-blur border-t border-white/10 grid grid-cols-5 py-2 px-1">
      <button onclick="switchView('home')" class="bnav-btn flex flex-col items-center gap-0.5 text-[10px] font-bold text-red-400" data-view="home">
        <i class="fa-solid fa-house text-base"></i><span>Home</span>
      </button>
      <button onclick="switchView('contests')" class="bnav-btn flex flex-col items-center gap-0.5 text-[10px] font-bold text-slate-400" data-view="contests">
        <i class="fa-solid fa-gamepad text-base"></i><span>Matches</span>
      </button>
      <button onclick="switchView('earn')" class="bnav-btn flex flex-col items-center gap-0.5 text-[10px] font-bold text-slate-400" data-view="earn">
        <i class="fa-solid fa-gift text-base"></i><span>Refer</span>
      </button>
      <button onclick="switchView('leaderboard')" class="bnav-btn flex flex-col items-center gap-0.5 text-[10px] font-bold text-slate-400" data-view="leaderboard">
        <i class="fa-solid fa-trophy text-base"></i><span>Rank</span>
      </button>
      <button onclick="switchView('menu')" class="bnav-btn flex flex-col items-center gap-0.5 text-[10px] font-bold text-slate-400" data-view="menu">
        <i class="fa-solid fa-bars text-base"></i><span>Profile</span>
      </button>
    </nav>
  </div>

  <!-- Room Credentials Modal -->
  <div id="roomModal" class="hidden fixed inset-0 z-[70] bg-black/75 flex items-center justify-center p-4">
    <div class="w-full max-w-sm bg-slate-900 border border-cyan-400/30 rounded-2xl p-5 space-y-3">
      <div class="flex items-center justify-between">
        <h3 class="text-sm font-black text-cyan-300">Match Room Credentials</h3>
        <button onclick="closeRoomModal()" class="text-slate-400 hover:text-white"><i class="fa-solid fa-xmark"></i></button>
      </div>
      <div id="roomModalBody" class="text-xs space-y-2 text-slate-200"></div>
    </div>
  </div>

<script>
const SAVED_KEY = 'bg_saved_accounts';
let memToken = null;
let state = {
  user: null,
  appConfig: null,
  tournaments: [],
  announcements: [],
  leaderboard: { Global: [] },
  paymentGateway: null,
  transactions: [],
  notifications: [],
  tickets: [],
  selectedCategory: 'All Games',
  contestTab: 'Upcoming',
  activeOrder: null,
  pollTimer: null,
  pendingCreatedUser: null
};

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}

function safeHref(url) {
  const s = String(url || '').trim();
  if (!s) return '';
  if (s.startsWith('/') && !s.startsWith('//')) return s;
  try {
    const u = new URL(s);
    return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : '';
  } catch { return ''; }
}

function showToast(msg) {
  const box = document.getElementById('toastBox');
  document.getElementById('toastText').textContent = String(msg || '');
  box.classList.remove('hidden');
  clearTimeout(window.__toastTmr);
  window.__toastTmr = setTimeout(() => box.classList.add('hidden'), 4000);
}

async function apiReq(url, opts = {}) {
  const headers = { 'X-Requested-With': 'XMLHttpRequest', ...(opts.headers || {}) };
  if (opts.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
  if (memToken) headers['Authorization'] = 'Bearer ' + memToken;
  const res = await fetch(url, { ...opts, credentials: 'same-origin', headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || ('Request failed (' + res.status + ')'));
  return data;
}

function getSavedAccounts() {
  try {
    const arr = JSON.parse(localStorage.getItem(SAVED_KEY) || '[]');
    return Array.isArray(arr) ? arr.slice(0, 5) : [];
  } catch { return []; }
}

function saveAccountHint(u) {
  const list = getSavedAccounts().filter(x => x.email !== u.email);
  list.unshift({ username: u.username, email: u.email, fullName: u.fullName });
  try { localStorage.setItem(SAVED_KEY, JSON.stringify(list.slice(0, 5))); } catch {}
}

function renderSavedChips() {
  const list = getSavedAccounts();
  const box = document.getElementById('savedAccountsBox');
  const wrap = document.getElementById('savedAccountsList');
  if (!list.length) { box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  wrap.innerHTML = list.map(a =>
    `<button type="button" onclick="prefillSaved('${esc(a.email)}')" class="px-2.5 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-bold text-indigo-800">${esc(a.username)}</button>`
  ).join('');
}

function prefillSaved(email) {
  switchAuthMode('login');
  document.getElementById('loginIdentifier').value = email;
  document.getElementById('loginPassword').focus();
}

function switchAuthMode(mode) {
  const isLogin = mode === 'login';
  document.getElementById('loginForm').classList.toggle('hidden', !isLogin);
  document.getElementById('registerForm').classList.toggle('hidden', isLogin);
  document.getElementById('tabLoginBtn').className = isLogin ? 'py-2 rounded-lg text-xs font-bold bg-white shadow text-slate-900' : 'py-2 rounded-lg text-xs font-bold text-slate-600';
  document.getElementById('tabRegisterBtn').className = !isLogin ? 'py-2 rounded-lg text-xs font-bold bg-white shadow text-slate-900' : 'py-2 rounded-lg text-xs font-bold text-slate-600';
  document.getElementById('authErrorBox').classList.add('hidden');
}

function showAuthError(msg) {
  const el = document.getElementById('authErrorBox');
  el.textContent = msg;
  el.classList.remove('hidden');
}

async function submitLogin(e) {
  e.preventDefault();
  try {
    const res = await apiReq('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        identifier: document.getElementById('loginIdentifier').value.trim(),
        password: document.getElementById('loginPassword').value
      })
    });
    memToken = res.token;
    state.user = res.user;
    saveAccountHint(res.user);
    await afterLogin();
  } catch (err) { showAuthError(err.message); }
}

async function submitRegister(e) {
  e.preventDefault();
  try {
    const fullName = (document.getElementById('regFirst').value + ' ' + document.getElementById('regLast').value).trim();
    const res = await apiReq('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        fullName,
        username: document.getElementById('regUsername').value.trim(),
        mobile: document.getElementById('regMobile').value.trim(),
        email: document.getElementById('regEmail').value.trim(),
        password: document.getElementById('regPassword').value,
        referralCode: document.getElementById('regRef').value.trim() || undefined
      })
    });
    memToken = res.token;
    state.pendingCreatedUser = res.user;
    saveAccountHint(res.user);
    document.getElementById('authFormCard').classList.add('hidden');
    document.getElementById('createdUsernameSpan').textContent = res.user.username;
    document.getElementById('createdSuccessCard').classList.remove('hidden');
  } catch (err) { showAuthError(err.message); }
}

async function confirmCreatedAccount() {
  state.user = state.pendingCreatedUser;
  state.pendingCreatedUser = null;
  document.getElementById('createdSuccessCard').classList.add('hidden');
  document.getElementById('authFormCard').classList.remove('hidden');
  await afterLogin();
}

async function afterLogin() {
  document.getElementById('authGate').classList.add('hidden');
  await loadBootstrap();
  await loadMySummary();
}

async function logoutPlayer() {
  try { await apiReq('/api/auth/logout', { method: 'POST' }); } catch {}
  memToken = null;
  state.user = null;
  renderSavedChips();
  document.getElementById('authGate').classList.remove('hidden');
  showToast('Logged out cleanly.');
}

async function loadMySummary() {
  try {
    const sum = await apiReq('/api/me/summary');
    state.user = sum.user;
    state.transactions = sum.transactions || [];
    state.notifications = sum.notifications || [];
    state.tickets = sum.tickets || [];
    renderAll();
  } catch {}
}

async function loadBootstrap() {
  try {
    const data = await apiReq('/api/bootstrap');
    state.appConfig = data.appConfig;
    state.announcements = data.announcements || [];
    state.tournaments = data.tournaments || [];
    state.leaderboard = data.leaderboard || { Global: [] };
    state.paymentGateway = data.paymentGateway;
    if (data.user) state.user = data.user;
    applyAppBranding();
    renderAll();
    if (!state.user) {
      renderSavedChips();
      document.getElementById('authGate').classList.remove('hidden');
    } else {
      document.getElementById('authGate').classList.add('hidden');
      await loadMySummary();
    }
  } catch (err) { showToast(err.message); }
}

function applyAppBranding() {
  const cfg = state.appConfig || {};
  document.getElementById('hdrAppName').textContent = cfg.appName || 'Battles Game';
  document.querySelectorAll('.brandNameSpan').forEach(el => { el.textContent = cfg.appName || 'Battles Game'; });
  if (cfg.homeBgColor) document.getElementById('appShell').style.backgroundColor = cfg.homeBgColor;
  if (cfg.loginBgColor) document.getElementById('authGate').style.backgroundColor = cfg.loginBgColor;
  if (cfg.loginHeadingLine1) document.getElementById('authHeading1').textContent = cfg.loginHeadingLine1;
  if (cfg.loginHeadingLine2) document.getElementById('authHeading2').textContent = cfg.loginHeadingLine2;
  const logoSrc = safeHref(cfg.appLogoUrl);
  if (logoSrc) {
    document.getElementById('hdrLogo').src = logoSrc;
    document.getElementById('hdrLogo').classList.remove('hidden');
    document.getElementById('hdrFallbackLogo').classList.add('hidden');
  }
  const authLogo = safeHref(cfg.loginLogoUrl);
  if (authLogo) {
    document.getElementById('authLogoImg').src = authLogo;
    document.getElementById('authLogoImg').classList.remove('hidden');
  }
}

function switchView(view) {
  document.querySelectorAll('main > section').forEach(s => s.classList.add('hidden'));
  const target = document.getElementById('view-' + view);
  if (target) target.classList.remove('hidden');
  document.querySelectorAll('.bnav-btn').forEach(b => {
    const active = b.dataset.view === view;
    b.className = 'bnav-btn flex flex-col items-center gap-0.5 text-[10px] font-bold ' + (active ? 'text-red-400' : 'text-slate-400');
  });
  if (view === 'leaderboard') loadBootstrap();
}

function openCategory(cat) {
  state.selectedCategory = cat;
  document.getElementById('contestsTitle').textContent = cat === 'All Games' ? 'All Contests' : cat;
  switchView('contests');
  renderTournaments();
}

function setContestTab(tab) {
  state.contestTab = tab;
  document.querySelectorAll('.ctab-btn').forEach(b => {
    const act = b.dataset.ctab === tab;
    b.className = 'ctab-btn py-2 rounded-lg text-xs font-bold ' + (act ? 'bg-red-600 text-white' : 'text-slate-300');
  });
  renderTournaments();
}

function renderAll() {
  const u = state.user;
  if (u) {
    document.getElementById('hdrBalance').textContent = u.walletBalance;
    document.getElementById('walletTotalBalance').textContent = u.walletBalance;
    document.getElementById('walletDepBalance').textContent = u.walletBalance;
    document.getElementById('walletWinBalance').textContent = u.totalEarnings || 0;
    document.getElementById('myReferCodeText').textContent = u.username;
    document.getElementById('menuPlayerName').textContent = u.fullName || u.username;
    document.getElementById('menuPlayerEmail').textContent = u.email;
    document.getElementById('menuPlayerUid').textContent = u.gameUid;
    document.getElementById('statMatches').textContent = u.totalMatches;
    document.getElementById('statWins').textContent = u.totalWins;
    document.getElementById('statKills').textContent = u.totalKills;
    document.getElementById('statEarnings').textContent = u.totalEarnings;
    document.getElementById('profFullName').value = u.fullName || '';
    document.getElementById('profGameUid').value = u.gameUid || '';
    document.getElementById('profMobile').value = u.mobile || '';
  }

  // Announcements
  const ann = state.announcements[0];
  if (ann) {
    document.getElementById('announcementBar').classList.remove('hidden');
    document.getElementById('announcementText').textContent = ann.title + ' — ' + ann.message;
  }

  // Banners
  const banners = (state.appConfig && state.appConfig.banners) || [];
  document.getElementById('bannerContainer').innerHTML = banners.slice(0, 3).map(b => {
    const img = safeHref(b.imageUrl);
    return `<div class="rounded-2xl overflow-hidden border border-white/10 bg-slate-900 relative">
      ${img ? `<img src="${esc(img)}" class="w-full h-36 object-cover opacity-80" alt="" />` : ''}
      <div class="p-3 bg-gradient-to-t from-slate-950 via-slate-950/70 to-transparent">
        <span class="text-[10px] font-black uppercase text-amber-400">${esc(b.tag || 'LIVE')}</span>
        <h3 class="text-sm font-black">${esc(b.title)}</h3>
        <p class="text-[11px] text-slate-300">${esc(b.subtitle)}</p>
      </div>
    </div>`;
  }).join('');

  // Game Tiles
  const tiles = (state.appConfig && state.appConfig.gameTiles) || [];
  document.getElementById('gameTilesGrid').innerHTML = tiles.map(t => {
    const img = safeHref(t.imageUrl);
    return `<button onclick="openCategory('${esc(t.category)}')" class="rounded-2xl overflow-hidden border border-white/10 bg-slate-900 text-left flex flex-col">
      <div class="h-24 w-full bg-slate-800 relative">
        ${img ? `<img src="${esc(img)}" class="w-full h-full object-cover" alt="" />` : ''}
        <div class="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent"></div>
        <span class="absolute bottom-1.5 left-2 right-2 text-[10px] font-black leading-tight text-white">${esc(t.posterTitle)}</span>
      </div>
      <div class="px-2 py-1.5 bg-[#0B1D3B] text-[10px] font-extrabold text-center text-cyan-200 truncate w-full">${esc(t.bottomLabel)}</div>
    </button>`;
  }).join('');

  // Payment Gateway Status
  const pg = state.paymentGateway;
  const pill = document.getElementById('pgStatusPill');
  const notice = document.getElementById('pgDisabledNotice');
  if (pg && pg.enabled && pg.configured) {
    pill.textContent = pg.displayName + ' Ready';
    pill.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300';
    notice.classList.add('hidden');
  } else {
    pill.textContent = 'Not Configured';
    pill.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300';
    notice.classList.remove('hidden');
  }

  renderTournaments();
  renderLeaderboard();
  renderWalletTx();
  renderNotifications();
  renderTickets();
}

function tournamentCardHtml(t) {
  const banner = safeHref(t.bannerUrl);
  return `<div class="bg-[#0C1E3E] border border-white/10 rounded-2xl overflow-hidden">
    ${banner ? `<img src="${esc(banner)}" class="w-full h-32 object-cover" alt="" />` : ''}
    <div class="p-3.5 space-y-2.5">
      <div class="flex items-start justify-between gap-2">
        <div>
          <span class="text-[10px] font-black text-cyan-300 uppercase">${esc(t.gameCategory)} · ${esc(t.matchType)}</span>
          <h3 class="text-sm font-black">${esc(t.name)}</h3>
          <p class="text-[11px] text-slate-400">${esc(t.matchDate)} · ${esc(t.matchTime)} · ${esc(t.mapName)}</p>
        </div>
        <span class="text-[10px] font-bold px-2 py-1 rounded-lg bg-white/10">${esc(t.matchStatus)}</span>
      </div>
      <div class="grid grid-cols-3 gap-2 text-center bg-black/25 rounded-xl p-2 text-xs">
        <div><p class="text-[10px] text-slate-400">Prize Pool</p><p class="font-black text-amber-400">₹${esc(t.prizePool)}</p></div>
        <div><p class="text-[10px] text-slate-400">Per Kill</p><p class="font-black text-cyan-300">₹${esc(t.perKillReward)}</p></div>
        <div><p class="text-[10px] text-slate-400">Entry Fee</p><p class="font-black text-emerald-400">₹${esc(t.entryFee)}</p></div>
      </div>
      <div class="flex items-center justify-between text-[11px] text-slate-300">
        <span>Slots: <strong>${esc(t.joinedCount)}/${esc(t.totalSlots)}</strong></span>
        <div class="flex gap-2">
          ${t.isUserJoined
            ? `<button onclick="viewRoom('${esc(t.id)}')" class="px-3 py-1.5 rounded-lg bg-cyan-500 text-slate-950 font-extrabold">Room ID</button>
               <button onclick="leaveMatch('${esc(t.id)}')" class="px-3 py-1.5 rounded-lg bg-red-600/30 text-red-200 font-bold">Leave</button>`
            : `<button onclick="joinMatch('${esc(t.id)}')" class="px-4 py-1.5 rounded-lg bg-red-600 text-white font-extrabold">Join Now</button>`
          }
        </div>
      </div>
    </div>
  </div>`;
}

function renderTournaments() {
  const homeList = document.getElementById('homeTournamentsList');
  const upcoming = state.tournaments.filter(t => t.matchStatus === 'Upcoming' || t.matchStatus === 'Ongoing');
  homeList.innerHTML = upcoming.length
    ? upcoming.slice(0, 8).map(tournamentCardHtml).join('')
    : '<p class="text-xs text-slate-400 text-center py-6 bg-white/5 rounded-2xl">Abhi koi match add nahi hai. Admin Panel se matches add karein.</p>';

  const filtered = state.tournaments.filter(t => {
    const catOk = state.selectedCategory === 'All Games' || t.gameCategory === state.selectedCategory;
    if (!catOk) return false;
    if (state.contestTab === 'Resulted') return t.matchStatus === 'Completed' || t.matchStatus === 'Cancelled';
    return t.matchStatus === state.contestTab;
  });
  document.getElementById('contestsList').innerHTML = filtered.length
    ? filtered.map(tournamentCardHtml).join('')
    : '<p class="text-xs text-slate-400 text-center py-6 bg-white/5 rounded-2xl">No contests found in this tab.</p>';
}

async function joinMatch(id) {
  if (!state.user) return;
  try {
    await apiReq('/api/tournaments/' + encodeURIComponent(id) + '/join', {
      method: 'POST',
      body: JSON.stringify({
        playerUsername: state.user.username,
        gameUid: state.user.gameUid,
        teamName: state.user.username,
        teamMembers: []
      })
    });
    showToast('Joined tournament successfully!');
    await loadBootstrap();
  } catch (err) { showToast(err.message); }
}

async function leaveMatch(id) {
  try {
    await apiReq('/api/tournaments/' + encodeURIComponent(id) + '/leave', { method: 'POST' });
    showToast('Entry cancelled & refunded.');
    await loadBootstrap();
  } catch (err) { showToast(err.message); }
}

async function viewRoom(id) {
  try {
    const r = await apiReq('/api/tournaments/' + encodeURIComponent(id) + '/room');
    document.getElementById('roomModalBody').innerHTML = `
      <p><strong>Match:</strong> ${esc(r.matchName)}</p>
      <p><strong>Room ID:</strong> <span class="text-cyan-300 font-black">${esc(r.roomId || 'Not set yet')}</span></p>
      <p><strong>Password:</strong> <span class="text-amber-300 font-black">${esc(r.roomPassword || 'Not set yet')}</span></p>
      ${r.matchInstructions ? `<p class="text-slate-300">${esc(r.matchInstructions)}</p>` : ''}
    `;
    document.getElementById('roomModal').classList.remove('hidden');
  } catch (err) { showToast(err.message); }
}
function closeRoomModal() { document.getElementById('roomModal').classList.add('hidden'); }

function renderLeaderboard() {
  const rows = (state.leaderboard && state.leaderboard.Global) || [];
  document.getElementById('leaderboardList').innerHTML = rows.length
    ? rows.map(r => `<div class="bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 flex items-center justify-between">
        <div class="flex items-center gap-3">
          <span class="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-300 font-black text-xs flex items-center justify-center">#${esc(r.rank)}</span>
          <div>
            <p class="text-xs font-extrabold">${esc(r.username)}</p>
            <p class="text-[10px] text-slate-400">${esc(r.totalWins)} Wins · ${esc(r.totalKills)} Kills</p>
          </div>
        </div>
        <div class="text-right">
          <p class="text-xs font-black text-emerald-400">₹${esc(r.walletBalance)}</p>
          <p class="text-[10px] text-slate-400">Balance</p>
        </div>
      </div>`).join('')
    : '<p class="text-xs text-slate-400 text-center py-6">No players found yet.</p>';
}

function openWalletSub(tab) {
  document.getElementById('walletDepositBox').classList.toggle('hidden', tab !== 'deposit');
  document.getElementById('walletWithdrawBox').classList.toggle('hidden', tab !== 'withdraw');
}
function setDepositAmt(v) { document.getElementById('depositAmountInput').value = String(v); }

async function initiatePaymentDeposit() {
  const amt = Number(document.getElementById('depositAmountInput').value);
  try {
    const res = await apiReq('/api/wallet/deposit/initiate', {
      method: 'POST',
      body: JSON.stringify({ amount: amt })
    });
    state.activeOrder = res.order;
    showOrderPendingBox(res.order);
    showToast('Order created (Pending). Complete payment via gateway.');
    await loadMySummary();
    startOrderPolling(res.order.id);
  } catch (err) { showToast(err.message); }
}

function showOrderPendingBox(order) {
  const box = document.getElementById('pendingOrderBox');
  box.classList.remove('hidden');
  document.getElementById('pendingOrderId').textContent = order.id;
  document.getElementById('pendingOrderStatus').textContent = order.status;
  const link = document.getElementById('pendingCheckoutLink');
  const payUrl = safeHref(order.gatewayPaymentUrl);
  if (payUrl) {
    link.href = payUrl;
    link.classList.remove('hidden');
  } else {
    link.classList.add('hidden');
  }
}

function startOrderPolling(orderId) {
  clearInterval(state.pollTimer);
  state.pollTimer = setInterval(async () => {
    if (!state.activeOrder || state.activeOrder.status !== 'Pending') {
      clearInterval(state.pollTimer);
      return;
    }
    await checkPendingOrderNow(true);
  }, 3500);
}

async function checkPendingOrderNow(silent = false) {
  if (!state.activeOrder) return;
  try {
    const res = await apiReq('/api/wallet/deposit/status/' + encodeURIComponent(state.activeOrder.id));
    state.activeOrder = res.order;
    showOrderPendingBox(res.order);
    if (res.order.status === 'Completed') {
      clearInterval(state.pollTimer);
      showToast('Payment Verified! ₹' + res.order.amount + ' credited.');
      await loadMySummary();
    } else if (res.order.status === 'Failed') {
      clearInterval(state.pollTimer);
      showToast('Payment failed or rejected.');
      await loadMySummary();
    } else if (!silent) {
      showToast('Waiting for Payment Gateway verification.');
    }
  } catch (err) { if (!silent) showToast(err.message); }
}

async function submitWithdrawal() {
  const amount = Number(document.getElementById('withdrawAmountInput').value);
  const destination = document.getElementById('withdrawUpiInput').value.trim();
  try {
    await apiReq('/api/wallet/withdraw', { method: 'POST', body: JSON.stringify({ amount, destination }) });
    showToast('Withdrawal request queued (Min ₹50).');
    document.getElementById('withdrawAmountInput').value = '';
    await loadMySummary();
  } catch (err) { showToast(err.message); }
}

function renderWalletTx() {
  document.getElementById('walletTxList').innerHTML = state.transactions.length
    ? state.transactions.map(tx => `<div class="bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 flex items-center justify-between text-xs">
        <div>
          <p class="font-bold">${esc(tx.title)}</p>
          <p class="text-[10px] text-slate-400">${esc(tx.status)} · ${esc(tx.referenceId)}</p>
        </div>
        <span class="font-black ${tx.direction === 'credit' ? 'text-emerald-400' : 'text-red-400'}">
          ${tx.direction === 'credit' ? '+' : '-'}₹${esc(tx.amount)}
        </span>
      </div>`).join('')
    : '<p class="text-xs text-slate-400 text-center py-4">No transactions yet.</p>';
}

function copyReferCode() {
  if (!state.user) return;
  navigator.clipboard?.writeText(state.user.username);
  showToast('Refer code copied: ' + state.user.username);
}

async function applyReferCode() {
  try {
    await apiReq('/api/earn/referral/apply', { method: 'POST', body: JSON.stringify({ code: document.getElementById('applyRefInput').value.trim() }) });
    showToast('Referral bonus credited!');
    await loadMySummary();
  } catch (err) { showToast(err.message); }
}

async function claimDailyReward() {
  try {
    const res = await apiReq('/api/earn/daily-login', { method: 'POST' });
    showToast('Claimed +' + res.reward + ' Coins!');
    await loadMySummary();
  } catch (err) { showToast(err.message); }
}

async function savePlayerProfile() {
  try {
    await apiReq('/api/me/profile', {
      method: 'PATCH',
      body: JSON.stringify({
        fullName: document.getElementById('profFullName').value.trim(),
        gameUid: document.getElementById('profGameUid').value.trim(),
        mobile: document.getElementById('profMobile').value.trim()
      })
    });
    showToast('Profile saved.');
    await loadMySummary();
  } catch (err) { showToast(err.message); }
}

function renderNotifications() {
  const unread = state.notifications.filter(n => !n.read).length;
  document.getElementById('hdrUnreadDot').classList.toggle('hidden', unread === 0);
  document.getElementById('notificationsList').innerHTML = state.notifications.length
    ? state.notifications.map(n => `<div class="bg-white/5 border border-white/10 rounded-xl p-3 text-xs">
        <p class="font-bold text-cyan-300">${esc(n.title)}</p>
        <p class="text-slate-300 mt-0.5">${esc(n.message)}</p>
      </div>`).join('')
    : '<p class="text-xs text-slate-400 text-center py-4">No notifications.</p>';
}

async function markAllRead() {
  try { await apiReq('/api/notifications/read-all', { method: 'POST' }); await loadMySummary(); } catch {}
}

async function submitTicket(e) {
  e.preventDefault();
  try {
    await apiReq('/api/support/tickets', {
      method: 'POST',
      body: JSON.stringify({
        category: 'General',
        subject: document.getElementById('tktSubject').value.trim(),
        matchCode: document.getElementById('tktMatchCode').value.trim(),
        message: document.getElementById('tktMessage').value.trim()
      })
    });
    e.target.reset();
    showToast('Ticket submitted.');
    await loadMySummary();
  } catch (err) { showToast(err.message); }
}

function renderTickets() {
  document.getElementById('ticketsList').innerHTML = state.tickets.map(t => `<div class="bg-white/5 border border-white/10 rounded-xl p-3 text-xs space-y-1">
    <div class="flex justify-between font-bold"><span>${esc(t.subject)}</span><span class="text-amber-300">${esc(t.status)}</span></div>
    <p class="text-slate-300">${esc(t.message)}</p>
    ${t.reply ? `<p class="text-emerald-300 pt-1 border-t border-white/10"><strong>Reply:</strong> ${esc(t.reply)}</p>` : ''}
  </div>`).join('');
}

// Check URL params for wallet payment gateway return redirect
(function init() {
  const p = new URLSearchParams(window.location.search);
  if (p.get('view') === 'wallet' || p.get('payment_order')) {
    switchView('wallet');
    openWalletSub('deposit');
  }
  loadBootstrap();
})();
</script>
</body>
</html>
