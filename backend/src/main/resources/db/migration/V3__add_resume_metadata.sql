-- ==========================================================
-- Migration V3: Add Resume File Metadata Columns
-- Project: Campus Placement Assistance
-- Target DB: H2 / MySQL 8.x / ANSI SQL
-- Note: MySQL 8 does not support 'ADD COLUMN IF NOT EXISTS' or 'CREATE INDEX IF NOT EXISTS'.
-- Flyway already guarantees each migration runs exactly once, so plain DDL is correct here.
-- ==========================================================

ALTER TABLE student_profiles ADD COLUMN resume_file_name VARCHAR(255);
ALTER TABLE student_profiles ADD COLUMN resume_storage_name VARCHAR(255);
ALTER TABLE student_profiles ADD COLUMN resume_file_size BIGINT;
ALTER TABLE student_profiles ADD COLUMN resume_content_type VARCHAR(100);
ALTER TABLE student_profiles ADD COLUMN resume_uploaded_at TIMESTAMP;

CREATE INDEX idx_student_phone ON student_profiles (phone);
