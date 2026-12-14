-- Speeds up the sign-up rate limit in /api/auth/start (src/lib/signupLimit.ts),
-- which counts recent "auth.account_created" rows. The app works without it;
-- this only keeps that count fast as audit_logs grows.
create index if not exists idx_audit_action_created on audit_logs (action, created_at desc);
