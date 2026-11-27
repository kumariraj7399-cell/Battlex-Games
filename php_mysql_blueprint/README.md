# Battles Game — 100% Full PHP 8+ & MySQL 8.0 Version

Is folder (`/php_mysql_blueprint`) mein aapke poore **Battles Game** app ka **complete PHP + HTML + Tailwind CSS + JavaScript + Font Awesome + MySQL** full-stack version ready hai — bina kisi Node.js ya Vite build ke seedha PHP hosting (Hostinger / cPanel / XAMPP / Acode) par chalne ke liye!

## Included Files
- `index.php` — Main front controller (sabhi `/api/*` endpoints + Player App & Admin Panel views serve karta hai).
- `views/player_app.php` — Complete Player UI (Full-screen Login/Register, Saved Accounts chips, Home Game Tiles, Tournaments Join/Leave/Room ID, Automatic Balance Leaderboard, Refer Code = Username, Wallet + Payment Gateway Recharge + Withdraw >= ₹50, Profile, Notifications, Customer Support).
- `views/admin_panel.php` — Complete Admin & Staff Panel (`/?admin=1` ya `/admin` par khulta hai: Super Admin First-Run Setup, Admin/Staff Login + 2FA PIN, Tournaments, Results/Winner auto-credit, Payment Gateway API Token Settings & Deposit Order Verification, Withdrawals, Banners & Game Tile URLs, Staff Login Management, Announcements, Tickets & Backup).
- `schema.sql` — Complete MySQL 8.0 database schema.
- `.env.php.example` — MySQL credentials & API secrets template (copy karke `.env.php` banayein).
- `.htaccess` — Apache rewrite rules aur `.env.php` / `schema.sql` security protection.
- `config_and_auth.php`, `payment_gateway.php`, `api_tournaments_room.php`, `api_wallet_and_user.php`, `api_admin.php`, `api_admin_extras.php` — Complete backend modules.

## Run / Deploy Instructions
1. Apne MySQL mein `schema.sql` import karein.
2. `.env.php.example` ko `.env.php` naam se copy karke `DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASS`, aur `APP_BASE_URL` bharein.
3. `/php_mysql_blueprint/` ke saare files aur `views/` folder ko apne PHP server (`public_html/`) mein upload karein.
4. Player App open karne ke liye `https://yourdomain.com/` kholein aur Admin Panel ke liye `https://yourdomain.com/?admin=1` kholein.
