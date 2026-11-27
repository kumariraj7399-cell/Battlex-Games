-- Adept Play — Complete MySQL 8.0 Database Schema
-- Enforces foreign keys, indexed queries, RBAC, atomic wallet ledger, and room gating.

CREATE DATABASE IF NOT EXISTS adept_play CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE adept_play;

CREATE TABLE users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(80) NOT NULL,
  username VARCHAR(32) NOT NULL UNIQUE,
  email VARCHAR(120) NOT NULL UNIQUE,
  mobile VARCHAR(20) NOT NULL,
  game_name VARCHAR(40) NOT NULL DEFAULT 'Free Fire',
  game_uid VARCHAR(20) NOT NULL,
  avatar_id VARCHAR(40) NOT NULL DEFAULT 'crest-cyan',
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('user', 'staff', 'admin') NOT NULL DEFAULT 'user',
  account_status ENUM('Verified', 'Active', 'Restricted') NOT NULL DEFAULT 'Verified',
  wallet_balance INT NOT NULL DEFAULT 0,
  reward_points INT NOT NULL DEFAULT 0,
  total_matches INT UNSIGNED NOT NULL DEFAULT 0,
  total_wins INT UNSIGNED NOT NULL DEFAULT 0,
  total_losses INT UNSIGNED NOT NULL DEFAULT 0,
  referral_code VARCHAR(20) NOT NULL UNIQUE,
  referred_by VARCHAR(20) NULL,
  daily_reward_last_claimed DATE NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_users_role (role),
  INDEX idx_users_uid (game_uid)
) ENGINE=InnoDB;

CREATE TABLE tournaments (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(20) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  game_category VARCHAR(60) NOT NULL,
  game_mode VARCHAR(60) NOT NULL,
  map_name VARCHAR(40) NOT NULL,
  match_type ENUM('Solo', 'Duo', 'Squad') NOT NULL DEFAULT 'Solo',
  entry_fee INT UNSIGNED NOT NULL DEFAULT 0,
  prize_pool INT UNSIGNED NOT NULL DEFAULT 0,
  per_kill_reward INT UNSIGNED NOT NULL DEFAULT 0,
  total_slots SMALLINT UNSIGNED NOT NULL,
  joined_count SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  match_date DATE NOT NULL,
  match_time VARCHAR(30) NOT NULL,
  registration_status ENUM('Open', 'Full', 'Closed') NOT NULL DEFAULT 'Open',
  match_status ENUM('Upcoming', 'Ongoing', 'Completed', 'Cancelled') NOT NULL DEFAULT 'Upcoming',
  banner_url VARCHAR(255) NOT NULL,
  rules_json JSON NOT NULL,
  prize_distribution_json JSON NOT NULL,
  room_id VARCHAR(64) NULL,
  room_password VARCHAR(64) NULL,
  room_revealed TINYINT(1) NOT NULL DEFAULT 0,
  match_instructions TEXT NULL,
  result_status ENUM('Pending', 'In Progress', 'Published', 'Cancelled') NOT NULL DEFAULT 'Pending',
  winner_info TEXT NULL,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_trn_status (match_status, registration_status),
  INDEX idx_trn_category (game_category)
) ENGINE=InnoDB;

CREATE TABLE tournament_registrations (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tournament_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  player_username VARCHAR(32) NOT NULL,
  game_uid VARCHAR(20) NOT NULL,
  team_name VARCHAR(60) NOT NULL DEFAULT 'Solo',
  team_members_json JSON NULL,
  entry_fee INT UNSIGNED NOT NULL,
  status ENUM('Confirmed', 'Refunded', 'Completed') NOT NULL DEFAULT 'Confirmed',
  joined_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_active_reg (tournament_id, user_id),
  FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE wallet_transactions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  tx_type ENUM('entry', 'refund', 'bonus', 'deposit', 'withdrawal', 'prize') NOT NULL,
  direction ENUM('credit', 'debit') NOT NULL,
  amount INT UNSIGNED NOT NULL,
  title VARCHAR(140) NOT NULL,
  reference_id VARCHAR(60) NOT NULL,
  status ENUM('Completed', 'Pending', 'Rejected') NOT NULL DEFAULT 'Completed',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_wallet_user_created (user_id, created_at)
) ENGINE=InnoDB;

CREATE TABLE announcements (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  category ENUM('Running', 'Rules', 'Notice', 'Admin', 'Update') NOT NULL DEFAULT 'Notice',
  title VARCHAR(120) NOT NULL,
  message TEXT NOT NULL,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE notifications (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  category ENUM('Tournament', 'Match Starting', 'Room Details', 'Result', 'Reward', 'Admin', 'System') NOT NULL,
  title VARCHAR(120) NOT NULL,
  message TEXT NOT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_ntf_user_read (user_id, is_read)
) ENGINE=InnoDB;

CREATE TABLE support_tickets (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ticket_code VARCHAR(20) NOT NULL UNIQUE,
  user_id INT UNSIGNED NOT NULL,
  category VARCHAR(60) NOT NULL,
  subject VARCHAR(120) NOT NULL,
  match_code VARCHAR(20) NULL,
  message TEXT NOT NULL,
  status ENUM('Open', 'In Review', 'Resolved') NOT NULL DEFAULT 'Open',
  staff_reply TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE referrals (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  referrer_user_id INT UNSIGNED NOT NULL,
  referred_user_id INT UNSIGNED NOT NULL UNIQUE,
  bonus_awarded INT UNSIGNED NOT NULL DEFAULT 50,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (referrer_user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (referred_user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
