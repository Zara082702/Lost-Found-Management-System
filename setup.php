<?php

if (PHP_SAPI !== 'cli') { exit('CLI only'); }
require __DIR__ . '/config.php';
[$s, $user, $pass] = $argv + [null, null, null];
if (!$user || !$pass || strlen($pass) < 8) { exit("Usage: php setup.php <username> <password (8+ chars)>\n"); }
$hash = password_hash($pass, PASSWORD_DEFAULT);
$st = db()->prepare("SELECT id FROM users WHERE student_id = ? AND role = 'admin'");
$st->execute([$user]);
if ($st->fetch()) {
    db()->prepare("UPDATE users SET password_hash = ? WHERE student_id = ? AND role = 'admin'")->execute([$hash, $user]);
    echo "Admin password updated.\n";
} else {
    db()->prepare("INSERT INTO users (student_id, full_name, password_hash, role) VALUES (?, 'School Admin', ?, 'admin')")->execute([$user, $hash]);
    echo "Admin created.\n";
}