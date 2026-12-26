-- Mistakes people report from an exercise, and how much each person practised per day and skill (for the charts).

CREATE TABLE reports (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  item VARCHAR(60) CHARACTER SET ascii NOT NULL,
  kind VARCHAR(12) CHARACTER SET ascii NOT NULL,
  what VARCHAR(12) CHARACTER SET ascii NOT NULL,
  note VARCHAR(500) NOT NULL,
  text VARCHAR(1000) NOT NULL,
  version VARCHAR(20) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_reports_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- skill: one letter, see SKILL in www/index.html; k is how many things were learned at the end of that day.
CREATE TABLE activity (
  user_id INT UNSIGNED NOT NULL,
  day DATE NOT NULL,
  skill CHAR(1) CHARACTER SET ascii NOT NULL,
  done INT UNSIGNED NOT NULL,
  good INT UNSIGNED NOT NULL,
  PRIMARY KEY (user_id, day, skill),
  CONSTRAINT fk_activity_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
