USE hcdc_lostfound;
-- Demo items (run once, after creating an admin). Owner = first admin account.
INSERT INTO items (reporter_id,type,name,category,description,location,date_event,status,photo) VALUES
((SELECT id FROM users WHERE role='admin' ORDER BY id LIMIT 1),'found','Of Wind and Wolves paperback','Books / Supplies','Red fantasy novel, slightly bent corners.','Library',CURDATE() - INTERVAL 1 DAY,'stored','book1.jpg'),
((SELECT id FROM users WHERE role='admin' ORDER BY id LIMIT 1),'found','The Wolves of War hardcover','Books / Supplies','White hardcover with teal title.','Room 204',CURDATE() - INTERVAL 2 DAY,'stored','book2.jpg'),
((SELECT id FROM users WHERE role='admin' ORDER BY id LIMIT 1),'found','Black iPhone 15','Phone / Gadget','Black phone, cracked camera ring. Locked.','Canteen',CURDATE() - INTERVAL 1 DAY,'stored','iphoneblack.jpg'),
((SELECT id FROM users WHERE role='admin' ORDER BY id LIMIT 1),'found','Purple iPhone','Phone / Gadget','Purple phone with no case.','Gym',CURDATE() - INTERVAL 3 DAY,'stored','iphonepurple.jpg'),
((SELECT id FROM users WHERE role='admin' ORDER BY id LIMIT 1),'found','Antique brass key','Keys','Ornate brass key, about 8 cm long.','Chapel',CURDATE() - INTERVAL 4 DAY,'stored','key1.jpg'),
((SELECT id FROM users WHERE role='admin' ORDER BY id LIMIT 1),'found','Gold house keychain','Keys','Two keys on a ring with a house-shaped tag.','Main gate',CURDATE() - INTERVAL 2 DAY,'stored','key2.jpg'),
((SELECT id FROM users WHERE role='admin' ORDER BY id LIMIT 1),'found','Brown leather wallet','Wallet / ID','Bi-fold, brown inside, black outside.','Hallway B',CURDATE() - INTERVAL 1 DAY,'stored','walletbrown.jpg'),
((SELECT id FROM users WHERE role='admin' ORDER BY id LIMIT 1),'found','Purple card wallet','Wallet / ID','Zipped card holder with key chain.','Quadrangle',CURDATE() - INTERVAL 5 DAY,'stored','walletpurple.jpg'),
((SELECT id FROM users WHERE role='admin' ORDER BY id LIMIT 1),'found','Blue water bottle','Water bottle','Blue tumbler with a strap on the lid.','Gym',CURDATE() - INTERVAL 2 DAY,'stored','bottleblue.jpg'),
((SELECT id FROM users WHERE role='admin' ORDER BY id LIMIT 1),'found','Black water bottle','Water bottle','Slim black bottle.','Garden',CURDATE() - INTERVAL 3 DAY,'stored','bottleblack.jpg');

