USE hcdc_lostfound;
ALTER TABLE users ADD COLUMN last_login DATETIME DEFAULT NULL;
