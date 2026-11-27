-- Battles Game — Complete MySQL 8.0 Database Schema
-- Enforces foreign keys, indexed queries, RBAC, atomic wallet ledger,
-- Payment Gateway orders, room gating, and audit logs.

CREATE DATABASE IF NOT EXISTS battles_game CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE battles_game;

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(40) PRIMARY KEY,
  full_name VARCHAR(80) NOT NULL,
  username VARCHAR(32) NOT NULL UNIQUE,
  email VARCHAR(120) NOT NULL UNIQUE,
  mobile VARCHAR(20) NOT NULL,
  game_name VARCHAR(60) NOT NULL DEFAULT 'Free Fire MAX',
  game_uid VARCHAR(20) NOT NULL,
  avatar_id VARCHAR(40) NOT NULL DEFAULT 'crest-cyan',
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('user', 'staff', 'admin', 'super_admin') NOT NULL DEFAULT 'user',
  account_status ENUM('Verified', 'Active', 'Restricted', 'Blocked', 'Suspended') NOT NULL DEFAULT 'Verified',
  wallet_balance INT NOT NULL DEFAULT 250,
  reward_points INT NOT NULL DEFAULT 50,
  total_matches INT UNSIGNED NOT NULL DEFAULT 0,
  total_kills INT UNSIGNED NOT NULL DEFAULT 0,
  total_earnings INT UNSIGNED NOT NULL DEFAULT 0,
  total_wins INT UNSIGNED NOT NULL DEFAULT 0,
  total_losses INT UNSIGNED NOT NULL DEFAULT 0,
  referral_code VARCHAR(32) NOT NULL UNIQUE,
  referred_by VARCHAR(32) NULL,
  daily_reward_last_claimed DATE NULL,
  claimed_achievements_json JSON NOT NULL,
  importance_notice_enabled TINYINT(1) NOT NULL DEFAULT 1,
  admin_notes TEXT NULL,
  suspended_until DATETIME NULL,
  registration_date DATE NOT NULL,
  last_active_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_users_role (role),
  INDEX idx_users_status_balance (account_status, wallet_balance DESC),
  INDEX idx_users_uid (game_uid)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS admin_accounts (
  id VARCHAR(40) PRIMARY KEY,
  username VARCHAR(40) NOT NULL,
  email VARCHAR(120) NOT NULL UNIQUE,
  role ENUM('super_admin', 'admin') NOT NULL DEFAULT 'super_admin',
  avatar_url VARCHAR(500) NOT NULL DEFAULT '',
  password_hash VARCHAR(255) NOT NULL,
  two_factor_enabled TINYINT(1) NOT NULL DEFAULT 0,
  two_factor_pin_hash VARCHAR(255) NULL,
  failed_attempts INT UNSIGNED NOT NULL DEFAULT 0,
  locked_until BIGINT UNSIGNED NULL,
  last_login_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS staff_members (
  id VARCHAR(40) PRIMARY KEY,
  staff_code VARCHAR(32) NOT NULL UNIQUE,
  username VARCHAR(40) NOT NULL,
  email VARCHAR(120) NOT NULL UNIQUE,
  avatar_url VARCHAR(500) NOT NULL DEFAULT '',
  password_hash VARCHAR(255) NOT NULL,
  role_title VARCHAR(60) NOT NULL DEFAULT 'Tournament Manager',
  permissions_json JSON NOT NULL,
  status ENUM('Active', 'Inactive', 'Blocked') NOT NULL DEFAULT 'Active',
  two_factor_enabled TINYINT(1) NOT NULL DEFAULT 0,
  two_factor_pin_hash VARCHAR(255) NULL,
  failed_attempts INT UNSIGNED NOT NULL DEFAULT 0,
  locked_until BIGINT UNSIGNED NULL,
  last_login_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS user_sessions (
  id VARCHAR(40) PRIMARY KEY,
  token_hash CHAR(64) NOT NULL UNIQUE,
  actor_type ENUM('user', 'admin_account', 'staff_account') NOT NULL DEFAULT 'user',
  actor_id VARCHAR(40) NOT NULL,
  email VARCHAR(120) NOT NULL,
  username VARCHAR(40) NOT NULL,
  role VARCHAR(24) NOT NULL,
  ip_address VARCHAR(64) NOT NULL DEFAULT '',
  expires_at BIGINT UNSIGNED NOT NULL,
  last_seen_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_sessions_actor (actor_type, actor_id),
  INDEX idx_sessions_expires (expires_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS app_settings (
  setting_key VARCHAR(64) PRIMARY KEY,
  setting_value JSON NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS tournaments (
  id VARCHAR(40) PRIMARY KEY,
  code VARCHAR(24) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  description TEXT NULL,
  game_category VARCHAR(60) NOT NULL,
  game_mode VARCHAR(60) NOT NULL,
  map_name VARCHAR(60) NOT NULL,
  match_type ENUM('Solo', 'Duo', 'Squad') NOT NULL DEFAULT 'Solo',
  entry_fee INT UNSIGNED NOT NULL DEFAULT 0,
  prize_pool INT UNSIGNED NOT NULL DEFAULT 0,
  per_kill_reward INT UNSIGNED NOT NULL DEFAULT 0,
  total_slots SMALLINT UNSIGNED NOT NULL,
  joined_count SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  match_date DATE NOT NULL,
  match_time VARCHAR(40) NOT NULL,
  reg_start_time VARCHAR(40) NULL,
  reg_end_time VARCHAR(40) NULL,
  entry_requirements VARCHAR(255) NULL,
  registration_status ENUM('Open', 'Full', 'Closed') NOT NULL DEFAULT 'Open',
  match_status ENUM('Upcoming', 'Ongoing', 'Completed', 'Cancelled') NOT NULL DEFAULT 'Upcoming',
  published TINYINT(1) NOT NULL DEFAULT 1,
  banner_url VARCHAR(500) NOT NULL DEFAULT '',
  rules_json JSON NOT NULL,
  prize_distribution_json JSON NOT NULL,
  room_id VARCHAR(64) NULL,
  room_password VARCHAR(64) NULL,
  room_revealed TINYINT(1) NOT NULL DEFAULT 0,
  match_instructions TEXT NULL,
  result_status ENUM('Pending', 'In Progress', 'Published', 'Cancelled') NOT NULL DEFAULT 'Pending',
  winner_info TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_trn_status (match_status, registration_status),
  INDEX idx_trn_category (game_category)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS tournament_registrations (
  id VARCHAR(40) PRIMARY KEY,
  tournament_id VARCHAR(40) NOT NULL,
  tournament_name VARCHAR(120) NOT NULL,
  tournament_code VARCHAR(24) NOT NULL,
  user_id VARCHAR(40) NOT NULL,
  player_username VARCHAR(40) NOT NULL,
  game_uid VARCHAR(20) NOT NULL,
  team_name VARCHAR(80) NOT NULL DEFAULT 'Solo',
  team_slot INT UNSIGNED NULL,
  position_slot INT UNSIGNED NULL,
  team_members_json JSON NOT NULL,
  entry_fee INT UNSIGNED NOT NULL DEFAULT 0,
  status ENUM('Confirmed', 'Refunded', 'Completed') NOT NULL DEFAULT 'Confirmed',
  joined_at DATETIME NOT NULL,
  UNIQUE KEY uniq_active_reg (tournament_id, user_id),
  FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS matches (
  id VARCHAR(40) PRIMARY KEY,
  code VARCHAR(24) NOT NULL UNIQUE,
  tournament_id VARCHAR(40) NULL,
  title VARCHAR(140) NOT NULL,
  game_category VARCHAR(60) NOT NULL,
  match_date DATE NOT NULL,
  match_time VARCHAR(40) NOT NULL,
  match_type ENUM('Solo', 'Duo', 'Squad') NOT NULL DEFAULT 'Solo',
  status ENUM('Upcoming', 'Ongoing', 'Completed', 'Cancelled') NOT NULL DEFAULT 'Upcoming',
  room_id VARCHAR(64) NOT NULL DEFAULT '',
  room_password VARCHAR(64) NOT NULL DEFAULT '',
  room_revealed TINYINT(1) NOT NULL DEFAULT 0,
  instructions TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS match_results (
  id VARCHAR(40) PRIMARY KEY,
  tournament_id VARCHAR(40) NOT NULL,
  match_id VARCHAR(40) NULL,
  tournament_name VARCHAR(120) NOT NULL,
  player_user_id VARCHAR(40) NULL,
  player_username VARCHAR(40) NOT NULL,
  player_uid VARCHAR(24) NOT NULL,
  position INT UNSIGNED NOT NULL DEFAULT 1,
  kills INT UNSIGNED NOT NULL DEFAULT 0,
  match_points INT NOT NULL DEFAULT 0,
  placement_points INT NOT NULL DEFAULT 0,
  total_points INT NOT NULL DEFAULT 0,
  winner_flag TINYINT(1) NOT NULL DEFAULT 0,
  screenshot_url VARCHAR(500) NOT NULL DEFAULT '',
  notes TEXT NULL,
  status ENUM('Draft', 'Published') NOT NULL DEFAULT 'Published',
  dispute_status ENUM('None', 'Pending', 'Resolved') NOT NULL DEFAULT 'None',
  dispute_note TEXT NULL,
  audit_trail_json JSON NOT NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS rewards (
  id VARCHAR(40) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  description TEXT NULL,
  points INT UNSIGNED NOT NULL DEFAULT 0,
  tournament_id VARCHAR(40) NOT NULL,
  tournament_name VARCHAR(120) NOT NULL,
  winner_username VARCHAR(40) NOT NULL,
  status ENUM('Pending', 'Completed') NOT NULL DEFAULT 'Pending',
  created_at DATETIME NOT NULL,
  verified_at DATETIME NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS wallet_transactions (
  id VARCHAR(40) PRIMARY KEY,
  user_id VARCHAR(40) NOT NULL,
  tx_type ENUM('entry', 'refund', 'bonus', 'deposit', 'withdrawal', 'prize', 'adjustment') NOT NULL,
  direction ENUM('credit', 'debit') NOT NULL,
  amount INT UNSIGNED NOT NULL,
  title VARCHAR(160) NOT NULL,
  reference_id VARCHAR(80) NOT NULL,
  status ENUM('Completed', 'Pending', 'Rejected') NOT NULL DEFAULT 'Completed',
  note VARCHAR(255) NULL,
  created_at DATETIME NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_wallet_user_created (user_id, created_at DESC)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS payment_orders (
  id VARCHAR(40) PRIMARY KEY,
  user_id VARCHAR(40) NOT NULL,
  username VARCHAR(40) NOT NULL,
  transaction_id VARCHAR(40) NOT NULL,
  amount INT UNSIGNED NOT NULL,
  provider VARCHAR(32) NOT NULL DEFAULT 'upi_gateway',
  status ENUM('Pending', 'Completed', 'Failed', 'Expired') NOT NULL DEFAULT 'Pending',
  gateway_order_id VARCHAR(100) NULL,
  gateway_payment_url VARCHAR(600) NULL,
  gateway_txn_id VARCHAR(100) NULL,
  callback_payload_note VARCHAR(200) NULL,
  created_at DATETIME NOT NULL,
  verified_at DATETIME NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_pay_orders_user (user_id, created_at DESC),
  INDEX idx_pay_orders_gw (gateway_order_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS announcements (
  id VARCHAR(40) PRIMARY KEY,
  category ENUM('Running', 'Rules', 'Notice', 'Admin', 'Update', 'Important') NOT NULL DEFAULT 'Notice',
  title VARCHAR(140) NOT NULL,
  message TEXT NOT NULL,
  published TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS notifications (
  id VARCHAR(40) PRIMARY KEY,
  user_id VARCHAR(40) NOT NULL,
  category VARCHAR(32) NOT NULL DEFAULT 'System',
  title VARCHAR(140) NOT NULL,
  message TEXT NOT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  scheduled_at VARCHAR(40) NULL,
  target_scope VARCHAR(20) NULL,
  created_at DATETIME NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_ntf_user_read (user_id, is_read)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS support_tickets (
  id VARCHAR(40) PRIMARY KEY,
  user_id VARCHAR(40) NOT NULL,
  username VARCHAR(40) NOT NULL,
  category VARCHAR(60) NOT NULL,
  subject VARCHAR(140) NOT NULL,
  match_code VARCHAR(32) NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  status ENUM('Open', 'In Review', 'Resolved', 'Closed') NOT NULL DEFAULT 'Open',
  reply TEXT NULL,
  assigned_staff_id VARCHAR(40) NULL,
  assigned_staff_name VARCHAR(40) NULL,
  admin_notes TEXT NULL,
  history_json JSON NOT NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS referrals (
  id VARCHAR(40) PRIMARY KEY,
  referrer_user_id VARCHAR(40) NOT NULL,
  referred_user_id VARCHAR(40) NOT NULL UNIQUE,
  referred_username VARCHAR(40) NOT NULL,
  referrer_username VARCHAR(40) NULL,
  bonus_awarded INT UNSIGNED NOT NULL DEFAULT 50,
  status ENUM('Completed', 'Pending') NOT NULL DEFAULT 'Completed',
  created_at DATETIME NOT NULL,
  FOREIGN KEY (referrer_user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (referred_user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS login_history (
  id VARCHAR(40) PRIMARY KEY,
  actor_type ENUM('admin', 'staff', 'user') NOT NULL,
  actor_id VARCHAR(40) NOT NULL,
  email VARCHAR(120) NOT NULL,
  username VARCHAR(40) NOT NULL,
  role VARCHAR(24) NOT NULL,
  success TINYINT(1) NOT NULL DEFAULT 0,
  reason VARCHAR(200) NULL,
  ip_address VARCHAR(64) NOT NULL DEFAULT '',
  created_at DATETIME NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(40) PRIMARY KEY,
  actor_type ENUM('super_admin', 'admin', 'staff') NOT NULL,
  actor_id VARCHAR(40) NOT NULL,
  actor_email VARCHAR(120) NOT NULL,
  actor_username VARCHAR(40) NOT NULL,
  action VARCHAR(80) NOT NULL,
  module VARCHAR(60) NOT NULL,
  target VARCHAR(120) NOT NULL,
  details TEXT NOT NULL,
  created_at DATETIME NOT NULL
) ENGINE=InnoDB;
