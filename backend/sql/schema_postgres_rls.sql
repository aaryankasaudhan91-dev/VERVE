-- VERVE Production PostgreSQL 16 + pgvector Multi-Tenant RLS Schema
-- Enforce per-transaction tenant context via: SET LOCAL app.current_college_id = '<uuid>';

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE colleges (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    aishe_code TEXT NOT NULL UNIQUE,
    official_email TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('PENDING_EMAIL', 'VALIDATING', 'ACTIVE', 'REVIEW_REQUIRED', 'SUSPENDED', 'REJECTED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE college_domains (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    college_id UUID NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
    domain TEXT NOT NULL,
    verified BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE memberships (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    college_id UUID REFERENCES colleges(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('SUPER_ADMIN', 'COLLEGE_ADMIN', 'TP_OFFICER', 'EVALUATOR', 'STUDENT', 'RECRUITER')),
    status TEXT NOT NULL CHECK (status IN ('INVITED', 'PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'REVOKED')),
    UNIQUE (user_id, college_id, role)
);

CREATE TABLE skills (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    canonical_name TEXT NOT NULL UNIQUE,
    esco_code TEXT NOT NULL,
    decay_lambda DOUBLE PRECISION NOT NULL DEFAULT 0.002,
    embedding vector(384)
);

CREATE TABLE student_profiles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    college_id UUID NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    roll_number TEXT NOT NULL,
    branch TEXT NOT NULL,
    batch_year INT NOT NULL,
    cgpa NUMERIC(4,2) NOT NULL,
    active_backlogs INT NOT NULL DEFAULT 0,
    is_minor BOOLEAN NOT NULL DEFAULT FALSE,
    parental_consent_verified BOOLEAN NOT NULL DEFAULT FALSE,
    github_consent BOOLEAN NOT NULL DEFAULT FALSE,
    leetcode_consent BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE skill_verifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    college_id UUID NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
    skill_id UUID NOT NULL REFERENCES skills(id),
    status TEXT NOT NULL CHECK (status IN ('DECLARED', 'EVIDENCE_SUBMITTED', 'ASSESSED', 'VERIFIED', 'NEEDS_MORE_EVIDENCE', 'EXPIRED', 'DISPUTED')),
    level NUMERIC(3,1) NOT NULL DEFAULT 0.0,
    confidence DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    evidence_tier TEXT NOT NULL CHECK (evidence_tier IN ('LIVE_CODING', 'MENTOR_ATTESTED', 'MCQ_ASSESSED', 'DECLARED', 'GITHUB_COMMITS', 'LAB_SUBMISSION', 'COMPETITION_CERTIFICATE')),
    evidence_summary TEXT NOT NULL,
    evidence_url TEXT NOT NULL DEFAULT '',
    evidence_file_id TEXT NOT NULL DEFAULT '',
    source_course_id TEXT NOT NULL DEFAULT '',
    assigned_evaluator_id UUID REFERENCES users(id),
    verified_at TIMESTAMPTZ
);

CREATE TABLE sessions (
    jti UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    college_id UUID NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE consent_records (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    college_id UUID NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    purpose TEXT NOT NULL,
    granted BOOLEAN NOT NULL,
    parental_consent_verified BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE evidence_files (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    college_id UUID NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
    filename TEXT NOT NULL,
    content_type TEXT NOT NULL,
    size_bytes INT NOT NULL,
    sha256_digest TEXT NOT NULL,
    storage_key TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE placement_drives (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    college_id UUID NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
    company_name TEXT NOT NULL,
    role_title TEXT NOT NULL,
    slot_date DATE NOT NULL,
    rules_json JSONB NOT NULL,
    requirements_json JSONB NOT NULL,
    status TEXT NOT NULL
);

CREATE TABLE hitl_approvals (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    college_id UUID NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    driver_text TEXT NOT NULL,
    recommendation TEXT NOT NULL,
    status TEXT NOT NULL,
    appeal_id TEXT NOT NULL DEFAULT '',
    payload_json TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE eligibility_appeals (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    college_id UUID NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
    drive_id UUID NOT NULL REFERENCES placement_drives(id) ON DELETE CASCADE,
    reason TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE mock_attempts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    college_id UUID NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
    round1_aptitude INT NOT NULL,
    round2_coding DOUBLE PRECISION NOT NULL,
    round3_interview DOUBLE PRECISION NOT NULL,
    text_only_mode BOOLEAN NOT NULL DEFAULT FALSE,
    report_json JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    college_id UUID NOT NULL,
    actor_id UUID NOT NULL,
    actor_role TEXT NOT NULL,
    action_type TEXT NOT NULL,
    target_entity TEXT NOT NULL,
    rule_version TEXT NOT NULL DEFAULT 'v1.0',
    ip_address TEXT NOT NULL DEFAULT '',
    details_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE ledger_records (
    block_index BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    college_id UUID NOT NULL,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    event_type TEXT NOT NULL,
    actor_id UUID NOT NULL,
    data_hash TEXT NOT NULL,
    previous_hash TEXT NOT NULL,
    block_hash TEXT NOT NULL
);

-- Row-Level Security Policies across all tenant-owned tables
ALTER TABLE student_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE skill_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE consent_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE evidence_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE placement_drives ENABLE ROW LEVEL SECURITY;
ALTER TABLE hitl_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE eligibility_appeals ENABLE ROW LEVEL SECURITY;
ALTER TABLE mock_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_student_profiles ON student_profiles
    USING (college_id = current_setting('app.current_college_id', true)::uuid);

CREATE POLICY tenant_isolation_skill_verifications ON skill_verifications
    USING (college_id = current_setting('app.current_college_id', true)::uuid);

CREATE POLICY tenant_isolation_sessions ON sessions
    USING (college_id = current_setting('app.current_college_id', true)::uuid);

CREATE POLICY tenant_isolation_consent_records ON consent_records
    USING (college_id = current_setting('app.current_college_id', true)::uuid);

CREATE POLICY tenant_isolation_evidence_files ON evidence_files
    USING (college_id = current_setting('app.current_college_id', true)::uuid);

CREATE POLICY tenant_isolation_placement_drives ON placement_drives
    USING (college_id = current_setting('app.current_college_id', true)::uuid);

CREATE POLICY tenant_isolation_hitl_approvals ON hitl_approvals
    USING (college_id = current_setting('app.current_college_id', true)::uuid);

CREATE POLICY tenant_isolation_eligibility_appeals ON eligibility_appeals
    USING (college_id = current_setting('app.current_college_id', true)::uuid);

CREATE POLICY tenant_isolation_mock_attempts ON mock_attempts
    USING (college_id = current_setting('app.current_college_id', true)::uuid);

CREATE POLICY tenant_isolation_audit_logs ON audit_logs
    USING (college_id = current_setting('app.current_college_id', true)::uuid);
