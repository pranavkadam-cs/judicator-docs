-- ─────────────────────────────────────────────────────────────
--  Vigil.OS / Judicator Docs — Supabase Database & Storage Schema
--  Run this script in your Supabase SQL Editor:
--  https://supabase.com/dashboard/project/_/sql
-- ─────────────────────────────────────────────────────────────

-- 1. Enable pgcrypto for cryptographic hashing & UUIDs
create extension if not exists "pgcrypto";

-- Eliminate policies left behind by earlier public demo schema versions.
drop policy if exists "Allow all access to registry snapshot" on public.vigil_registry_snapshot;
drop policy if exists "Allow read/write access to vigil_users" on public.vigil_users;
drop policy if exists "Allow read/write access to vigil_cases" on public.vigil_cases;
drop policy if exists "Allow read/write access to vigil_documents" on public.vigil_documents;
drop policy if exists "Allow read/write access to vigil_audit_events" on public.vigil_audit_events;
drop policy if exists "Allow read/write access to vigil_assets" on public.vigil_assets;
drop policy if exists "Allow read/write access to vigil_notifications" on public.vigil_notifications;
drop policy if exists "Public Access to Evidence Vault Objects" on storage.objects;
drop policy if exists "Allow Upload to Evidence Vault" on storage.objects;
drop policy if exists "Allow Update in Evidence Vault" on storage.objects;
drop policy if exists "Allow Delete in Evidence Vault" on storage.objects;


-- ─────────────────────────────────────────────────────────────
-- 2. Registry Snapshot Table (Atomic State Synchronization)
-- ─────────────────────────────────────────────────────────────
create table if not exists public.vigil_registry_snapshot (
    id text primary key default 'active',
    version integer not null default 1,
    data jsonb not null,
    updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

comment on table public.vigil_registry_snapshot is 'Stores atomic snapshot state of the Vigil.OS case registry and forensic audit log';

-- Enable Row Level Security (RLS)
alter table public.vigil_registry_snapshot enable row level security;

-- Server-only policy for confidential registry data
-- No public / authenticated policies: server-only, service-role access to confidential legal data.


-- ─────────────────────────────────────────────────────────────
-- 3. Normalized Relational Tables for Deep Querying
-- ─────────────────────────────────────────────────────────────

-- Users Table
create table if not exists public.vigil_users (
    id text primary key,
    name text not null,
    email text unique not null,
    badge text not null,
    role text not null,
    password_hash text not null,
    is_active boolean default true,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null,
    last_login_at timestamp with time zone
);

alter table public.vigil_users enable row level security;
-- No public / authenticated policies: server-only, service-role access to confidential legal data.

-- Cases Table
create table if not exists public.vigil_cases (
    id text primary key,
    case_number text unique not null,
    title text not null,
    summary text default '',
    status text not null,
    priority text not null,
    classification text not null,
    jurisdiction text not null,
    lead text not null,
    lead_id text not null,
    assigned_officer_ids jsonb default '[]'::jsonb,
    statute text default '',
    tags jsonb default '[]'::jsonb,
    opened_at timestamp with time zone default timezone('utc'::text, now()) not null,
    closed_at timestamp with time zone
);

alter table public.vigil_cases enable row level security;
-- No public / authenticated policies: server-only, service-role access to confidential legal data.

-- Documents Table
create table if not exists public.vigil_documents (
    id text primary key,
    case_id text not null references public.vigil_cases(id) on delete cascade,
    ref_id text not null,
    name text not null,
    category text not null,
    classification text not null,
    status text not null,
    current_version text not null default 'v1.0.0',
    versions jsonb not null default '[]'::jsonb,
    tags jsonb default '[]'::jsonb,
    shared_with jsonb default '[]'::jsonb,
    storage text not null default 'supabase',
    cloud_uri text,
    ocr_status text,
    ocr_text text,
    ocr_engine text,
    created_by_id text not null,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null,
    updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create index if not exists idx_vigil_docs_case on public.vigil_documents(case_id);
create index if not exists idx_vigil_docs_status on public.vigil_documents(status);

alter table public.vigil_documents enable row level security;
-- No public / authenticated policies: server-only, service-role access to confidential legal data.

-- Audit Events Table (Chain of Custody)
create table if not exists public.vigil_audit_events (
    id text primary key,
    at timestamp with time zone default timezone('utc'::text, now()) not null,
    action text not null,
    actor_id text not null,
    actor_name text not null,
    actor_badge text not null,
    actor_role text not null,
    case_id text,
    document_id text,
    document_ref text,
    target_name text,
    sha256 text,
    prev_hash text,
    integrity_status text,
    details text,
    metadata jsonb default '{}'::jsonb
);

create index if not exists idx_vigil_audit_action on public.vigil_audit_events(action);
create index if not exists idx_vigil_audit_doc on public.vigil_audit_events(document_id);
create index if not exists idx_vigil_audit_sha256 on public.vigil_audit_events(sha256);

alter table public.vigil_audit_events enable row level security;
-- No public / authenticated policies: server-only, service-role access to confidential legal data.

-- Assets Table
create table if not exists public.vigil_assets (
    id text primary key,
    tag text unique not null,
    name text not null,
    category text not null,
    serial text not null,
    status text not null,
    assigned_to text not null,
    station text not null,
    acquired_at timestamp with time zone not null,
    last_service_at timestamp with time zone not null,
    service_interval_days integer default 90,
    linked_case_id text references public.vigil_cases(id) on delete set null,
    events jsonb default '[]'::jsonb
);

alter table public.vigil_assets enable row level security;
-- No public / authenticated policies: server-only, service-role access to confidential legal data.

-- Notifications Table
create table if not exists public.vigil_notifications (
    id text primary key,
    user_id text not null,
    type text not null,
    title text not null,
    message text not null,
    is_read boolean default false,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null,
    linked_entity_id text,
    linked_entity_type text
);

create index if not exists idx_vigil_notifs_user on public.vigil_notifications(user_id, is_read);

alter table public.vigil_notifications enable row level security;
-- No public / authenticated policies: server-only, service-role access to confidential legal data.


-- ─────────────────────────────────────────────────────────────
-- ── Explicit defense in depth: prevent direct browser access to legal records.
revoke all privileges on table public.vigil_registry_snapshot from public, anon, authenticated;
grant select, insert, update, delete on table public.vigil_registry_snapshot to service_role;
revoke all privileges on table public.vigil_users from public, anon, authenticated;
grant select, insert, update, delete on table public.vigil_users to service_role;
revoke all privileges on table public.vigil_cases from public, anon, authenticated;
grant select, insert, update, delete on table public.vigil_cases to service_role;
revoke all privileges on table public.vigil_documents from public, anon, authenticated;
grant select, insert, update, delete on table public.vigil_documents to service_role;
revoke all privileges on table public.vigil_audit_events from public, anon, authenticated;
grant select, insert, update, delete on table public.vigil_audit_events to service_role;
revoke all privileges on table public.vigil_assets from public, anon, authenticated;
grant select, insert, update, delete on table public.vigil_assets to service_role;
revoke all privileges on table public.vigil_notifications from public, anon, authenticated;
grant select, insert, update, delete on table public.vigil_notifications to service_role;

-- -- 4. Supabase Storage Bucket Setup (evidence-vault)
-- ─────────────────────────────────────────────────────────────

-- Create evidence-vault storage bucket if it does not already exist
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
    'evidence-vault',
    'evidence-vault',
    false,
    52428800, -- 50 MB
    null       -- null = allow all MIME types
)
on conflict (id) do update set
    public = false,
    file_size_limit = 52428800;

-- Intentionally NO anonymous or authenticated Storage policies.
-- Deliberately no client-level storage policy. Service-role access is server-side only.

-- Deliberately no client-level storage policy. Service-role access is server-side only.

-- Deliberately no client-level storage policy. Service-role access is server-side only.

-- Deliberately no client-level storage policy. Service-role access is server-side only.

-- ─────────────────────────────────────────────────────────────
-- Done: private evidence storage, restricted relational tables and RLS are configured.
-- ─────────────────────────────────────────────────────────────
