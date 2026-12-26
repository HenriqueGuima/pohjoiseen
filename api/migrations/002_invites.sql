-- One-time codes that let someone create an account. Only the SHA-256 of a code is stored.

CREATE TABLE invites (
  code_hash BINARY(32) NOT NULL PRIMARY KEY,
  created_by INT UNSIGNED NOT NULL,
  expires_at DATETIME NOT NULL,
  CONSTRAINT fk_invites_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
