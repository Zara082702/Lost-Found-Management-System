<?php
declare(strict_types=1);
require __DIR__ . '/config.php';

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
ini_set('display_errors', '0');                 
session_set_cookie_params(['httponly' => true, 'samesite' => 'Strict', 'secure' => !empty($_SERVER['HTTPS'])]);
session_start();

function out($data, int $code = 200): void { http_response_code($code); echo json_encode($data); exit; }
function fail(string $msg, int $code = 400): void { out(['error' => $msg], $code); }
function clean(?string $v): string { return trim(strip_tags((string)$v)); }
function input(): array { $j = json_decode(file_get_contents('php://input') ?: '[]', true); return is_array($j) ? $j : []; }
function me(): ?array { return $_SESSION['user'] ?? null; }
function need(?string $role = null): array {
    $u = me(); if (!$u) fail('Please log in.', 401);
    if ($role && $u['role'] !== $role) fail('Not allowed.', 403);
    return $u;
}
function check_len(string $v, int $min, int $max, string $label): string {
    $l = mb_strlen($v); if ($l < $min || $l > $max) fail("$label must be $min-$max characters."); return $v;
}

set_exception_handler(function (Throwable $e) { error_log($e->getMessage()); fail('Something went wrong. Please try again.', 500); });

$action = $_GET['action'] ?? '';
$in = input();


if ($_SERVER['REQUEST_METHOD'] === 'POST' && !in_array($action, ['login', 'register'], true)) {
    $tok = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!isset($_SESSION['csrf']) || !hash_equals($_SESSION['csrf'], $tok)) fail('Session expired. Refresh the page.', 403);
}

function start_session_for(array $u): void {
    session_regenerate_id(true);
    $_SESSION['user'] = ['id' => (int)$u['id'], 'student_id' => $u['student_id'], 'full_name' => $u['full_name'], 'grade' => $u['grade'], 'role' => $u['role']];
    $_SESSION['csrf'] = bin2hex(random_bytes(32));
}
function session_payload(): array { return ['user' => me(), 'csrf' => $_SESSION['csrf'] ?? null]; }

switch ($action) {

case 'register': 
    $sid = check_len(clean($in['student_id'] ?? ''), 4, 30, 'Student ID');
    if (!preg_match('/^[A-Za-z0-9\-]+$/', $sid)) fail('Student ID may only use letters, numbers and dashes.');
    $name = check_len(clean($in['full_name'] ?? ''), 2, 100, 'Full name');
    $grade = check_len(clean($in['grade'] ?? ''), 1, 30, 'Grade / section');
    $pw = (string)($in['password'] ?? '');
    if (strlen($pw) < 8) fail('Password must be at least 8 characters.');
    $st = db()->prepare('SELECT id FROM users WHERE student_id = ?'); $st->execute([$sid]);
    if ($st->fetch()) fail('That Student ID is already registered.', 409);
    $st = db()->prepare("INSERT INTO users (student_id, full_name, grade, password_hash, role) VALUES (?,?,?,?, 'student')");
    $st->execute([$sid, $name, $grade, password_hash($pw, PASSWORD_DEFAULT)]);
    out(['ok' => true], 201);

case 'login': 
    $role = ($in['role'] ?? '') === 'admin' ? 'admin' : 'student';
    $sid = clean($in['student_id'] ?? ''); $pw = (string)($in['password'] ?? '');
    if ($sid === '' || $pw === '') fail('Enter your ID and password.');
    $st = db()->prepare('SELECT * FROM users WHERE student_id = ? AND role = ?'); $st->execute([$sid, $role]);
    $u = $st->fetch();
    if (!$u || !password_verify($pw, $u['password_hash'])) fail('Wrong ID or password.', 401);
    start_session_for($u);
    out(session_payload());

case 'me': out(session_payload());

case 'logout': $_SESSION = []; session_destroy(); out(['ok' => true]);

case 'items_list':
    $u = need();
    if ($u['role'] === 'admin') {
        $rows = db()->query('SELECT i.*, u.full_name reporter, u.student_id reporter_sid FROM items i JOIN users u ON u.id = i.reporter_id ORDER BY i.created_at DESC')->fetchAll();
    } else {
        
        $st = db()->prepare('SELECT * FROM items WHERE reporter_id = ? ORDER BY created_at DESC'); $st->execute([$u['id']]);
        $rows = $st->fetchAll();
    }
    out($rows);

    case 'lost_catalog': 
    need('student');
    out(db()->query("SELECT id, name, category, location, date_event, description, IF(category = 'Wallet / ID', NULL, photo) AS photo FROM items WHERE type='lost' AND status IN ('pending','stored') ORDER BY created_at DESC")->fetchAll());

case 'catalog': 
    need('student');
    out(db()->query("SELECT id, name, category, location, date_event, description, IF(category = 'Wallet / ID', NULL, photo) AS photo FROM items WHERE type='found' AND status='stored' ORDER BY created_at DESC")->fetchAll());

case 'item_save': 
    $u = need();
    $type = $in['type'] ?? ''; if (!in_array($type, ['lost', 'found'], true)) fail('Choose lost or found.');
    $name = check_len(clean($in['name'] ?? ''), 2, 100, 'Item name');
    $cat = check_len(clean($in['category'] ?? ''), 2, 40, 'Category');
    $desc = check_len(clean($in['description'] ?? ''), 0, 1000, 'Description');
    $loc = check_len(clean($in['location'] ?? ''), 2, 120, 'Location');
    $date = (string)($in['date_event'] ?? '');
    $d = DateTime::createFromFormat('Y-m-d', $date);
    if (!$d || $d->format('Y-m-d') !== $date || $d > new DateTime('today')) fail('Enter a valid date that is not in the future.');
    $id = (int)($in['id'] ?? 0);
    if ($id === 0) {
        $status = $u['role'] === 'admin' && $type === 'found' ? 'stored' : 'pending';
        $st = db()->prepare('INSERT INTO items (reporter_id,type,name,category,description,location,date_event,status) VALUES (?,?,?,?,?,?,?,?)');
        $st->execute([$u['id'], $type, $name, $cat, $desc, $loc, $date, $status]);
        out(['ok' => true, 'id' => (int)db()->lastInsertId()], 201);
    }
    if ($u['role'] === 'admin') {
        $status = $in['status'] ?? 'pending'; if (!in_array($status, ['pending', 'stored', 'returned', 'closed'], true)) fail('Bad status.');
        $st = db()->prepare('UPDATE items SET type=?,name=?,category=?,description=?,location=?,date_event=?,status=? WHERE id=?');
        $st->execute([$type, $name, $cat, $desc, $loc, $date, $status, $id]);
    } else { 
        $st = db()->prepare("UPDATE items SET type=?,name=?,category=?,description=?,location=?,date_event=? WHERE id=? AND reporter_id=? AND status='pending'");
        $st->execute([$type, $name, $cat, $desc, $loc, $date, $id, $u['id']]);
        if ($st->rowCount() === 0) fail('This report can no longer be edited.', 403);
    }
    out(['ok' => true]);

case 'item_delete':
    $u = need(); $id = (int)($in['id'] ?? 0);
    if ($u['role'] === 'admin') { $st = db()->prepare('DELETE FROM items WHERE id=?'); $st->execute([$id]); }
    else { $st = db()->prepare("DELETE FROM items WHERE id=? AND reporter_id=? AND status='pending'"); $st->execute([$id, $u['id']]); }
    if ($st->rowCount() === 0) fail('Nothing deleted.', 403);
    out(['ok' => true]);

case 'claim_create':
    $u = need('student'); $iid = (int)($in['item_id'] ?? 0);
    $proof = check_len(clean($in['proof_text'] ?? ''), 10, 1000, 'Proof of ownership');
    $psid = clean($in['proof_student_id'] ?? '');
    if ($psid !== $u['student_id']) fail('Enter your own Student ID to verify.');
    $st = db()->prepare("SELECT id FROM items WHERE id=? AND type='found' AND status='stored'"); $st->execute([$iid]);
    if (!$st->fetch()) fail('That item is not available to claim.', 404);
    $st = db()->prepare("SELECT id FROM claims WHERE item_id=? AND claimant_id=? AND status='pending'"); $st->execute([$iid, $u['id']]);
    if ($st->fetch()) fail('You already sent a claim for this item.', 409);
    $st = db()->prepare('INSERT INTO claims (item_id,claimant_id,proof_student_id,proof_text) VALUES (?,?,?,?)');
    $st->execute([$iid, $u['id'], $psid, $proof]);
    out(['ok' => true], 201);

case 'claims_list':
    $u = need();
    $sql = 'SELECT c.*, i.name item_name, u.full_name claimant, u.student_id claimant_sid FROM claims c JOIN items i ON i.id=c.item_id JOIN users u ON u.id=c.claimant_id';
    if ($u['role'] === 'admin') { $rows = db()->query("$sql ORDER BY c.created_at DESC")->fetchAll(); }
    else { $st = db()->prepare("$sql WHERE c.claimant_id=? ORDER BY c.created_at DESC"); $st->execute([$u['id']]); $rows = $st->fetchAll(); }
    out($rows);

case 'claim_decide':
    need('admin'); $id = (int)($in['id'] ?? 0); $dec = $in['decision'] ?? '';
    if (!in_array($dec, ['approved', 'rejected'], true)) fail('Bad decision.');
    $pdo = db(); $pdo->beginTransaction();
    $st = $pdo->prepare("UPDATE claims SET status=? WHERE id=? AND status='pending'"); $st->execute([$dec, $id]);
    if ($st->rowCount() === 0) { $pdo->rollBack(); fail('Claim already decided.', 409); }
    if ($dec === 'approved') {
        $pdo->prepare("UPDATE items SET status='returned' WHERE id=(SELECT item_id FROM (SELECT item_id FROM claims WHERE id=?) t)")->execute([$id]);
    }
    $pdo->commit(); out(['ok' => true]);
case 'item_photo': 
    $u = need(); $id = (int)($_POST['id'] ?? 0);
    $st = db()->prepare('SELECT reporter_id, status, photo FROM items WHERE id=?'); $st->execute([$id]); $it = $st->fetch();
    if (!$it || ($u['role'] !== 'admin' && ((int)$it['reporter_id'] !== $u['id'] || $it['status'] !== 'pending'))) fail('Not allowed.', 403);
    $f = $_FILES['photo'] ?? null;
    if (!$f || $f['error'] !== UPLOAD_ERR_OK) fail('Photo upload failed.');
    if ($f['size'] > 3 * 1024 * 1024) fail('Photo must be 3 MB or smaller.');
    $info = @getimagesize($f['tmp_name']);
    $ext = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'][$info['mime'] ?? ''] ?? null;
    if (!$ext) fail('Only JPG, PNG or WebP images are allowed.');
    $name = bin2hex(random_bytes(12)) . '.' . $ext;
    if (!is_dir(__DIR__ . '/uploads')) mkdir(__DIR__ . '/uploads', 0755);
    if (!move_uploaded_file($f['tmp_name'], __DIR__ . '/uploads/' . $name)) fail('Could not save the photo.', 500);
    if ($it['photo']) @unlink(__DIR__ . '/uploads/' . basename($it['photo']));
    db()->prepare('UPDATE items SET photo=? WHERE id=?')->execute([$name, $id]);
    out(['ok' => true, 'photo' => $name]);

default: fail('Unknown action.', 404);
}
