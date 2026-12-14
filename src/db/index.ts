import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import fs from 'fs';
import path from 'path';
import * as schema from './schema.ts';

declare global {
  var _sqliteDb: Database.Database | undefined;
}

const DB_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = process.env['SQLITE_DB_PATH']
  ? path.resolve(process.cwd(), process.env['SQLITE_DB_PATH'])
  : path.join(DB_DIR, 'vendorpulse.db');

function initializeSqliteSchema(sqlite: Database.Database) {
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      display_name TEXT NOT NULL,
      email_verified INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

    CREATE TABLE IF NOT EXISTS email_otps (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL,
      role TEXT NOT NULL,
      otp_hash TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      consumed INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE INDEX IF NOT EXISTS idx_email_otps_lookup ON email_otps(email, role);

    CREATE TABLE IF NOT EXISTS companies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      company_name TEXT NOT NULL,
      owner_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      address TEXT NOT NULL,
      industry TEXT NOT NULL,
      average_rating REAL NOT NULL DEFAULT 0,
      review_count INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE INDEX IF NOT EXISTS idx_companies_industry ON companies(industry);

    CREATE TABLE IF NOT EXISTS vendors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER UNIQUE REFERENCES users(id) ON DELETE SET NULL,
      added_by_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL,
      vendor_code TEXT NOT NULL UNIQUE,
      vendor_name TEXT NOT NULL,
      contact_person TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      address TEXT NOT NULL,
      service_category TEXT NOT NULL,
      business_description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active',
      performance_rating REAL NOT NULL DEFAULT 0,
      review_count INTEGER NOT NULL DEFAULT 0,
      risk_score INTEGER NOT NULL DEFAULT 10,
      risk_level TEXT NOT NULL DEFAULT 'Low Risk',
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE INDEX IF NOT EXISTS idx_vendors_category ON vendors(service_category);
    CREATE INDEX IF NOT EXISTS idx_vendors_risk_level ON vendors(risk_level);
    CREATE INDEX IF NOT EXISTS idx_vendors_company ON vendors(added_by_company_id);

    CREATE TABLE IF NOT EXISTS work_opportunities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      work_code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      service_category TEXT NOT NULL,
      required_skills TEXT NOT NULL,
      location TEXT NOT NULL,
      budget REAL NOT NULL,
      expected_start_date TEXT NOT NULL,
      deadline TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'Medium',
      vendors_required INTEGER NOT NULL DEFAULT 1,
      additional_requirements TEXT NOT NULL DEFAULT '',
      attachment_name TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Open',
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      updated_at INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE INDEX IF NOT EXISTS idx_work_company ON work_opportunities(company_id);
    CREATE INDEX IF NOT EXISTS idx_work_category ON work_opportunities(service_category);
    CREATE INDEX IF NOT EXISTS idx_work_status ON work_opportunities(status);

    CREATE TABLE IF NOT EXISTS work_applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      work_id INTEGER NOT NULL REFERENCES work_opportunities(id) ON DELETE CASCADE,
      vendor_id INTEGER NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      proposal TEXT NOT NULL,
      estimated_days INTEGER NOT NULL,
      proposed_budget REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending',
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      updated_at INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE UNIQUE INDEX IF NOT EXISTS uq_work_vendor_app ON work_applications(work_id, vendor_id);
    CREATE INDEX IF NOT EXISTS idx_apps_company ON work_applications(company_id);
    CREATE INDEX IF NOT EXISTS idx_apps_vendor ON work_applications(vendor_id);

    CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_code TEXT NOT NULL UNIQUE,
      work_id INTEGER REFERENCES work_opportunities(id) ON DELETE SET NULL,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      vendor_id INTEGER NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
      project_name TEXT NOT NULL,
      description TEXT NOT NULL,
      assigned_date TEXT NOT NULL,
      start_date TEXT NOT NULL,
      deadline TEXT NOT NULL,
      actual_completion_date TEXT,
      contract_amount REAL NOT NULL,
      amount_paid REAL NOT NULL DEFAULT 0,
      amount_due REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'Not Started',
      completion_percentage INTEGER NOT NULL DEFAULT 0,
      submission_notes TEXT NOT NULL DEFAULT '',
      submission_proof_name TEXT NOT NULL DEFAULT '',
      review_feedback TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      updated_at INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE INDEX IF NOT EXISTS idx_projects_company ON projects(company_id);
    CREATE INDEX IF NOT EXISTS idx_projects_vendor ON projects(vendor_id);
    CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);

    CREATE TABLE IF NOT EXISTS project_milestones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      start_date TEXT NOT NULL,
      expected_date TEXT NOT NULL,
      actual_date TEXT,
      target_percentage INTEGER NOT NULL DEFAULT 25,
      status TEXT NOT NULL DEFAULT 'Not Started',
      proof_document TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      updated_at INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE INDEX IF NOT EXISTS idx_milestones_project ON project_milestones(project_id);

    CREATE TABLE IF NOT EXISTS project_progress_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      updated_by_role TEXT NOT NULL,
      updated_by_name TEXT NOT NULL,
      percentage INTEGER NOT NULL,
      status TEXT NOT NULL,
      note TEXT NOT NULL,
      proof_document TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE INDEX IF NOT EXISTS idx_progress_logs_project ON project_progress_logs(project_id);

    CREATE TABLE IF NOT EXISTS contracts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      contract_code TEXT NOT NULL UNIQUE,
      project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      vendor_id INTEGER NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      total_amount REAL NOT NULL,
      amount_paid REAL NOT NULL DEFAULT 0,
      amount_due REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active',
      document_name TEXT NOT NULL DEFAULT 'Master_Service_Agreement.pdf',
      terms_summary TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      updated_at INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE INDEX IF NOT EXISTS idx_contracts_company ON contracts(company_id);
    CREATE INDEX IF NOT EXISTS idx_contracts_vendor ON contracts(vendor_id);
    CREATE INDEX IF NOT EXISTS idx_contracts_end_date ON contracts(end_date);

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL UNIQUE REFERENCES projects(id) ON DELETE CASCADE,
      contract_id INTEGER REFERENCES contracts(id) ON DELETE SET NULL,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      vendor_id INTEGER NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
      total_amount REAL NOT NULL,
      amount_paid REAL NOT NULL DEFAULT 0,
      amount_due REAL NOT NULL,
      payment_status TEXT NOT NULL DEFAULT 'Pending',
      last_payment_date TEXT,
      updated_at INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE INDEX IF NOT EXISTS idx_payments_company ON payments(company_id);
    CREATE INDEX IF NOT EXISTS idx_payments_vendor ON payments(vendor_id);

    CREATE TABLE IF NOT EXISTS payment_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      payment_id INTEGER NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
      project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      vendor_id INTEGER NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
      amount REAL NOT NULL,
      payment_date TEXT NOT NULL,
      payment_method TEXT NOT NULL,
      transaction_reference TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE INDEX IF NOT EXISTS idx_payment_history_payment ON payment_history(payment_id);

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      vendor_id INTEGER NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
      reviewer_role TEXT NOT NULL,
      reviewer_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      metric_one_label TEXT NOT NULL,
      metric_one_rating INTEGER NOT NULL,
      metric_two_label TEXT NOT NULL,
      metric_two_rating INTEGER NOT NULL,
      metric_three_rating INTEGER NOT NULL,
      metric_four_rating INTEGER NOT NULL,
      overall_rating REAL NOT NULL,
      feedback TEXT NOT NULL,
      review_date TEXT NOT NULL,
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE UNIQUE INDEX IF NOT EXISTS uq_project_reviewer_role ON reviews(project_id, reviewer_role);
    CREATE INDEX IF NOT EXISTS idx_reviews_vendor ON reviews(vendor_id);
    CREATE INDEX IF NOT EXISTS idx_reviews_company ON reviews(company_id);

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipient_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      recipient_role TEXT NOT NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      related_entity_type TEXT NOT NULL DEFAULT '',
      related_entity_id INTEGER,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(recipient_user_id, is_read);

    CREATE TABLE IF NOT EXISTS vendor_risk_assessments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vendor_id INTEGER NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
      company_id INTEGER REFERENCES companies(id) ON DELETE CASCADE,
      risk_score INTEGER NOT NULL,
      risk_level TEXT NOT NULL,
      delayed_projects_count INTEGER NOT NULL DEFAULT 0,
      missed_deadlines_count INTEGER NOT NULL DEFAULT 0,
      low_ratings_count INTEGER NOT NULL DEFAULT 0,
      expired_docs_count INTEGER NOT NULL DEFAULT 0,
      incidents_count INTEGER NOT NULL DEFAULT 0,
      incomplete_projects_count INTEGER NOT NULL DEFAULT 0,
      reasons_json TEXT NOT NULL,
      weights_json TEXT NOT NULL,
      calculated_at INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE INDEX IF NOT EXISTS idx_risk_vendor ON vendor_risk_assessments(vendor_id);

    CREATE TABLE IF NOT EXISTS documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vendor_id INTEGER NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
      company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL,
      project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
      document_type TEXT NOT NULL,
      title TEXT NOT NULL,
      file_name TEXT NOT NULL,
      expiry_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Valid',
      uploaded_at INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE INDEX IF NOT EXISTS idx_docs_vendor ON documents(vendor_id);

    CREATE TABLE IF NOT EXISTS incidents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vendor_id INTEGER NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
      severity TEXT NOT NULL DEFAULT 'Medium',
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Open',
      reported_at TEXT NOT NULL,
      resolved_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_incidents_vendor ON incidents(vendor_id);
    CREATE INDEX IF NOT EXISTS idx_incidents_company ON incidents(company_id);

    CREATE TABLE IF NOT EXISTS company_settings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL UNIQUE REFERENCES companies(id) ON DELETE CASCADE,
      weight_delayed_project INTEGER NOT NULL DEFAULT 18,
      weight_missed_deadline INTEGER NOT NULL DEFAULT 16,
      weight_low_rating INTEGER NOT NULL DEFAULT 20,
      weight_expired_doc INTEGER NOT NULL DEFAULT 15,
      weight_incident INTEGER NOT NULL DEFAULT 15,
      weight_incomplete_project INTEGER NOT NULL DEFAULT 12,
      expiry_reminder_days INTEGER NOT NULL DEFAULT 7,
      updated_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS company_tie_ups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tie_up_code TEXT NOT NULL UNIQUE,
      requester_company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      target_company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      tie_up_type TEXT NOT NULL,
      title TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      shared_vendor_ids_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'Pending',
      responded_at TEXT,
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      updated_at INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE INDEX IF NOT EXISTS idx_tie_ups_requester ON company_tie_ups(requester_company_id);
    CREATE INDEX IF NOT EXISTS idx_tie_ups_target ON company_tie_ups(target_company_id);
    CREATE INDEX IF NOT EXISTS idx_tie_ups_status ON company_tie_ups(status);

    CREATE TABLE IF NOT EXISTS company_vendor_links (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      vendor_id INTEGER NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
      source_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL,
      tie_up_id INTEGER REFERENCES company_tie_ups(id) ON DELETE SET NULL,
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE UNIQUE INDEX IF NOT EXISTS uq_company_vendor_link ON company_vendor_links(company_id, vendor_id);
  `);
}

function getSqliteInstance(): Database.Database {
  if (!global._sqliteDb) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    const sqlite = new Database(DB_PATH);
    initializeSqliteSchema(sqlite);
    global._sqliteDb = sqlite;
  }
  return global._sqliteDb;
}

export const sqlite = getSqliteInstance();
export const db = drizzle(sqlite, { schema });
export { DB_PATH };
