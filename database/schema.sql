-- Team Task Manager — MySQL schema reference
--
-- You normally do NOT need to run this by hand: the Flask app calls
-- db.create_all() on startup and creates these tables automatically the
-- first time it connects to an empty database. This file is provided so
-- you can inspect the schema, run it manually if you prefer, or use it
-- for documentation / ER-diagram purposes.

CREATE DATABASE IF NOT EXISTS team_task_manager
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE team_task_manager;

-- ---------------------------------------------------------------------
-- users
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(120) NOT NULL,
  email         VARCHAR(180) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at    DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- projects
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS projects (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(150) NOT NULL,
  description TEXT,
  owner_id    INT NOT NULL,
  created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- project_members  (join table: who belongs to a project, and their role)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS project_members (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  project_id  INT NOT NULL,
  user_id     INT NOT NULL,
  role        ENUM('admin', 'member') NOT NULL DEFAULT 'member',
  joined_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_project_user (project_id, user_id),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- tasks
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tasks (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  project_id   INT NOT NULL,
  title        VARCHAR(200) NOT NULL,
  description  TEXT,
  status       ENUM('todo', 'in_progress', 'done') NOT NULL DEFAULT 'todo',
  priority     ENUM('low', 'medium', 'high') NOT NULL DEFAULT 'medium',
  assigned_to  INT,
  created_by   INT NOT NULL,
  due_date     DATE,
  created_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (assigned_to) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- Relationships summary
-- ---------------------------------------------------------------------
-- users        1 --- N  projects            (owner_id)
-- users        N --- N  projects            (via project_members, carries `role`)
-- projects     1 --- N  tasks
-- users        1 --- N  tasks               (created_by)
-- users        1 --- N  tasks               (assigned_to, nullable)
