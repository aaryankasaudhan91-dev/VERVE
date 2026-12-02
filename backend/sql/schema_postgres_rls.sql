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
    evidence_tier TEXT NOT NULL CHECK (evidence_tier IN ('LIVE_CODING', 'MENTOR_ATTESTED', 'MCQ_ASSESSED', 'DECLARED')),
    evidence_summary TEXT NOT NULL,
    verified_at TIMESTAMPTZ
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

-- Row-Level Security Policies
ALTER TABLE student_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE skill_verifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_student_profiles ON student_profiles
    USING (college_id = current_setting('app.current_college_id', true)::uuid);

CREATE POLICY tenant_isolation_skill_verifications ON skill_verifications
    USING (college_id = current_setting('app.current_college_id', true)::uuid);
