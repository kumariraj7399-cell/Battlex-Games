# Battles Game — Complete PHP 8+ & MySQL 8.0 Backend

Is folder (`/php_mysql_blueprint`) mein aapke pure Battles Game app ka **complete PHP + MySQL backend** ready hai (Acode / cPanel / Hostinger / VPS aur Android Capacitor APK dono ke liye).

## Included Files
1. `schema.sql` — Complete MySQL 8.0 tables (`users`, `admin_accounts`, `staff_members`, `user_sessions`, `app_settings`, `tournaments`, `tournament_registrations`, `matches`, `match_results`, `rewards`, `wallet_transactions`, `payment_orders`, `announcements`, `notifications`, `support_tickets`, `referrals`, `login_history`, `audit_logs`).
2. `.env.php.example` — Database credentials, Admin passcode, Payment Gateway API Token/Secret, aur CORS origins template (copy karke `.env.php` banayein).
3. `.htaccess` — Apache rewrite rules jo `/api/*` ko `index.php` par route karte hain aur `.env.php` / `schema.sql` ko public access se block karte hain.
4. `config_and_auth.php` — PDO MySQL connection, persistent `HttpOnly` cookie + `Bearer` token sessions, RBAC permissions, SSRF-safe HTTPS URL checks, aur CORS/CSRF guards.
5. `payment_gateway.php` — Payment Gateway API integration: Add Money order `Pending` rehta hai aur sirf verified webhook/return call + server-side status check ke baad hi wallet credit hota hai.
6. `api_tournaments_room.php` — `/api/bootstrap`, automatic `walletBalance` Leaderboard, atomic tournament Join/Leave (`FOR UPDATE`), aur Room ID/Password gating.
7. `api_wallet_and_user.php` — Register, Login, Logout, Profile, Payment Gateway initiate/status/webhook/return, Withdraw (>= ₹50), Daily Login, Referral (`username` = refer code), Achievements, Tickets.
8. `api_admin.php` & `api_admin_extras.php` — Super Admin + Admin + Staff Panel auth (lockout + 2FA), KPIs, Staff CRUD, Tournaments, Matches, Results, Banners/GameTiles/Logo Interior, Payment Gateway API Token settings, Support & Notifications.
9. `index.php` — Main `/api/*` front controller router (aur agar aap `npm run build` ka `dist/` folder yahan upload karein toh SPA bhi serve karta hai).

## Setup Steps (Hostinger / cPanel / Acode)
1. Apne MySQL database mein `schema.sql` import karein.
2. `.env.php.example` ko `.env.php` naam se copy karein aur apni `DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASS`, `APP_BASE_URL` bharein.
3. Saari PHP files + `.htaccess` + `.env.php` apne PHP server (`public_html/`) par upload karein.
4. Agar aap Android APK (`build-apk.yml`) is PHP backend se connect karna chahte hain, toh Vite build se pehle `.env` mein set karein:
   `VITE_API_BASE_URL=https://yourdomain.com`
