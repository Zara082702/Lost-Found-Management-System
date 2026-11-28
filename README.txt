HCDC Lost & Found - setup (XAMPP / any PHP 8+ + MySQL)
1. Copy this folder into htdocs (e.g. htdocs/lostfound).
2. Import schema.sql in phpMyAdmin (or: mysql -u root < schema.sql).
3. Edit config.php if your MySQL user/password differ.
4. Create the admin:  php setup.php admin YourStrongPassword   then delete setup.php.
5. Open http://localhost/lostfound/index.html (students) and /admin.html (admin).
