# Battles Game — Pure HTML5 Version

Is folder (`/html_version`) mein aapke poore **Battles Game** app ke pure `.html` files hain (HTML5 + Tailwind CSS + Font Awesome + Vanilla JavaScript — koi React build ya PHP tags nahi).

## Files
1. `index.html` — Player App (Full-screen Login/Register, Saved Accounts chips, Home 12 Game Tiles, Tournaments Join/Leave/Room ID, Automatic Leaderboard, Refer Code = Username, Wallet + Payment Gateway Recharge + Withdraw min ₹50, Profile, Notifications & Support).
2. `admin.html` — Complete Admin & Staff Panel (Super Admin Setup, Admin/Staff Login + 2FA, Dashboard KPIs, Tournaments, Results/Winners, Payment Gateway API Token Settings & Deposit Order Verification, Withdrawals, Users, Staff Accounts, Game Tiles & Banners, Announcements, Support Tickets & Backup).

## Backend Connect Kaise Karein
- Agar aap in files ko apne PHP ya Node server ke saath same domain par host karte hain, toh ye seedhe `/api/*` se connect ho jaate hain.
- Agar aap Acode / Android WebView se remote server par connect karna chahte hain, toh URL mein `?api=https://yourdomain.com` pass karein ya script ke top par `BATTLES_API_BASE` set karein.
