-- Values are JSON, including JSON strings. Preserve existing operator configuration.
INSERT OR IGNORE INTO config(key,value,updated_at) VALUES
('latest_version','"1.0.0"',datetime('now')),
('min_version','"1.0.0"',datetime('now')),
('update_url','""',datetime('now')),
('telemetry_interval_hours','6',datetime('now')),
('domain_rules_version','1',datetime('now')),
('domain_rules','{}',datetime('now')),
('notice','null',datetime('now'));
