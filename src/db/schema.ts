import {
  sqliteTable,
  integer,
  text,
  real,
  uniqueIndex,
  index,
} from 'drizzle-orm/sqlite-core';

// 1. Users (Unified auth identity for Company & Vendor roles)
export const users = sqliteTable(
  'users',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash').notNull(),
    role: text('role').notNull(), // 'COMPANY' | 'VENDOR'
    displayName: text('display_name').notNull(),
    emailVerified: integer('email_verified', { mode: 'boolean' }).default(true).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [index('idx_users_role').on(table.role)],
);

// 1b. Email OTP Verifications (for new Company & Vendor registrations)
export const emailOtps = sqliteTable(
  'email_otps',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    email: text('email').notNull(),
    role: text('role').notNull(), // 'COMPANY' | 'VENDOR'
    otpHash: text('otp_hash').notNull(),
    expiresAt: integer('expires_at').notNull(), // Unix ms timestamp
    attempts: integer('attempts').default(0).notNull(),
    consumed: integer('consumed', { mode: 'boolean' }).default(false).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [index('idx_email_otps_lookup').on(table.email, table.role)],
);

// 2. Companies
export const companies = sqliteTable(
  'companies',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: integer('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    companyName: text('company_name').notNull(),
    ownerName: text('owner_name').notNull(),
    email: text('email').notNull().unique(),
    phone: text('phone').notNull(),
    address: text('address').notNull(),
    industry: text('industry').notNull(),
    averageRating: real('average_rating').default(0).notNull(),
    reviewCount: integer('review_count').default(0).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [index('idx_companies_industry').on(table.industry)],
);

// 3. Vendors
export const vendors = sqliteTable(
  'vendors',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: integer('user_id')
      .unique()
      .references(() => users.id, { onDelete: 'set null' }),
    addedByCompanyId: integer('added_by_company_id').references(() => companies.id, {
      onDelete: 'set null',
    }),
    vendorCode: text('vendor_code').notNull().unique(),
    vendorName: text('vendor_name').notNull(),
    contactPerson: text('contact_person').notNull(),
    email: text('email').notNull().unique(),
    phone: text('phone').notNull(),
    address: text('address').notNull(),
    serviceCategory: text('service_category').notNull(),
    businessDescription: text('business_description').notNull(),
    status: text('status').default('Active').notNull(),
    performanceRating: real('performance_rating').default(0).notNull(),
    reviewCount: integer('review_count').default(0).notNull(),
    riskScore: integer('risk_score').default(10).notNull(),
    riskLevel: text('risk_level').default('Low Risk').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [
    index('idx_vendors_category').on(table.serviceCategory),
    index('idx_vendors_risk_level').on(table.riskLevel),
    index('idx_vendors_company').on(table.addedByCompanyId),
  ],
);

// 4. Work Opportunities (Company Work List)
export const workOpportunities = sqliteTable(
  'work_opportunities',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    companyId: integer('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    workCode: text('work_code').notNull().unique(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    serviceCategory: text('service_category').notNull(),
    requiredSkills: text('required_skills').notNull(),
    location: text('location').notNull(),
    budget: real('budget').notNull(),
    expectedStartDate: text('expected_start_date').notNull(),
    deadline: text('deadline').notNull(),
    priority: text('priority').default('Medium').notNull(),
    vendorsRequired: integer('vendors_required').default(1).notNull(),
    additionalRequirements: text('additional_requirements').default('').notNull(),
    attachmentName: text('attachment_name').default('').notNull(),
    status: text('status').default('Open').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .$defaultFn(() => new Date())
      .notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp' })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [
    index('idx_work_company').on(table.companyId),
    index('idx_work_category').on(table.serviceCategory),
    index('idx_work_status').on(table.status),
  ],
);

// 5. Work Applications
export const workApplications = sqliteTable(
  'work_applications',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    workId: integer('work_id')
      .notNull()
      .references(() => workOpportunities.id, { onDelete: 'cascade' }),
    vendorId: integer('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'cascade' }),
    companyId: integer('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    proposal: text('proposal').notNull(),
    estimatedDays: integer('estimated_days').notNull(),
    proposedBudget: real('proposed_budget').notNull(),
    status: text('status').default('Pending').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .$defaultFn(() => new Date())
      .notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp' })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex('uq_work_vendor_app').on(table.workId, table.vendorId),
    index('idx_apps_company').on(table.companyId),
    index('idx_apps_vendor').on(table.vendorId),
  ],
);

// 6. Projects (Assigned Projects)
export const projects = sqliteTable(
  'projects',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    projectCode: text('project_code').notNull().unique(),
    workId: integer('work_id').references(() => workOpportunities.id, { onDelete: 'set null' }),
    companyId: integer('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    vendorId: integer('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'cascade' }),
    projectName: text('project_name').notNull(),
    description: text('description').notNull(),
    assignedDate: text('assigned_date').notNull(),
    startDate: text('start_date').notNull(),
    deadline: text('deadline').notNull(),
    actualCompletionDate: text('actual_completion_date'),
    contractAmount: real('contract_amount').notNull(),
    amountPaid: real('amount_paid').default(0).notNull(),
    amountDue: real('amount_due').notNull(),
    status: text('status').default('Not Started').notNull(),
    completionPercentage: integer('completion_percentage').default(0).notNull(),
    submissionNotes: text('submission_notes').default('').notNull(),
    submissionProofName: text('submission_proof_name').default('').notNull(),
    reviewFeedback: text('review_feedback').default('').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .$defaultFn(() => new Date())
      .notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp' })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [
    index('idx_projects_company').on(table.companyId),
    index('idx_projects_vendor').on(table.vendorId),
    index('idx_projects_status').on(table.status),
  ],
);

// 7. Project Milestones
export const projectMilestones = sqliteTable(
  'project_milestones',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    projectId: integer('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description').notNull(),
    startDate: text('start_date').notNull(),
    expectedDate: text('expected_date').notNull(),
    actualDate: text('actual_date'),
    targetPercentage: integer('target_percentage').default(25).notNull(),
    status: text('status').default('Not Started').notNull(),
    proofDocument: text('proof_document').default('').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .$defaultFn(() => new Date())
      .notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp' })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [index('idx_milestones_project').on(table.projectId)],
);

// 7b. Progress Update History
export const projectProgressLogs = sqliteTable(
  'project_progress_logs',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    projectId: integer('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    updatedByRole: text('updated_by_role').notNull(),
    updatedByName: text('updated_by_name').notNull(),
    percentage: integer('percentage').notNull(),
    status: text('status').notNull(),
    note: text('note').notNull(),
    proofDocument: text('proof_document').default('').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [index('idx_progress_logs_project').on(table.projectId)],
);

// 8. Contracts
export const contracts = sqliteTable(
  'contracts',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    contractCode: text('contract_code').notNull().unique(),
    projectId: integer('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    companyId: integer('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    vendorId: integer('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    startDate: text('start_date').notNull(),
    endDate: text('end_date').notNull(),
    totalAmount: real('total_amount').notNull(),
    amountPaid: real('amount_paid').default(0).notNull(),
    amountDue: real('amount_due').notNull(),
    status: text('status').default('Active').notNull(),
    documentName: text('document_name').default('Master_Service_Agreement.pdf').notNull(),
    termsSummary: text('terms_summary').default('').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .$defaultFn(() => new Date())
      .notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp' })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [
    index('idx_contracts_company').on(table.companyId),
    index('idx_contracts_vendor').on(table.vendorId),
    index('idx_contracts_end_date').on(table.endDate),
  ],
);

// 9. Payments
export const payments = sqliteTable(
  'payments',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    projectId: integer('project_id')
      .notNull()
      .unique()
      .references(() => projects.id, { onDelete: 'cascade' }),
    contractId: integer('contract_id').references(() => contracts.id, { onDelete: 'set null' }),
    companyId: integer('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    vendorId: integer('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'cascade' }),
    totalAmount: real('total_amount').notNull(),
    amountPaid: real('amount_paid').default(0).notNull(),
    amountDue: real('amount_due').notNull(),
    paymentStatus: text('payment_status').default('Pending').notNull(),
    lastPaymentDate: text('last_payment_date'),
    updatedAt: integer('updated_at', { mode: 'timestamp' })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [
    index('idx_payments_company').on(table.companyId),
    index('idx_payments_vendor').on(table.vendorId),
  ],
);

// 10. Payment History
export const paymentHistory = sqliteTable(
  'payment_history',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    paymentId: integer('payment_id')
      .notNull()
      .references(() => payments.id, { onDelete: 'cascade' }),
    projectId: integer('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    companyId: integer('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    vendorId: integer('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'cascade' }),
    amount: real('amount').notNull(),
    paymentDate: text('payment_date').notNull(),
    paymentMethod: text('payment_method').notNull(),
    transactionReference: text('transaction_reference').notNull(),
    notes: text('notes').default('').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [index('idx_payment_history_payment').on(table.paymentId)],
);

// 11. Reviews (Two-Way Review System)
export const reviews = sqliteTable(
  'reviews',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    projectId: integer('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    companyId: integer('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    vendorId: integer('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'cascade' }),
    reviewerRole: text('reviewer_role').notNull(),
    reviewerUserId: integer('reviewer_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    metricOneLabel: text('metric_one_label').notNull(),
    metricOneRating: integer('metric_one_rating').notNull(),
    metricTwoLabel: text('metric_two_label').notNull(),
    metricTwoRating: integer('metric_two_rating').notNull(),
    metricThreeRating: integer('metric_three_rating').notNull(),
    metricFourRating: integer('metric_four_rating').notNull(),
    overallRating: real('overall_rating').notNull(),
    feedback: text('feedback').notNull(),
    reviewDate: text('review_date').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex('uq_project_reviewer_role').on(table.projectId, table.reviewerRole),
    index('idx_reviews_vendor').on(table.vendorId),
    index('idx_reviews_company').on(table.companyId),
  ],
);

// 12. Notifications
export const notifications = sqliteTable(
  'notifications',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    recipientUserId: integer('recipient_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    recipientRole: text('recipient_role').notNull(),
    type: text('type').notNull(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    relatedEntityType: text('related_entity_type').default('').notNull(),
    relatedEntityId: integer('related_entity_id'),
    isRead: integer('is_read', { mode: 'boolean' }).default(false).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [index('idx_notifications_user').on(table.recipientUserId, table.isRead)],
);

// 13. Vendor Risk Assessments
export const vendorRiskAssessments = sqliteTable(
  'vendor_risk_assessments',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    vendorId: integer('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'cascade' }),
    companyId: integer('company_id').references(() => companies.id, { onDelete: 'cascade' }),
    riskScore: integer('risk_score').notNull(),
    riskLevel: text('risk_level').notNull(),
    delayedProjectsCount: integer('delayed_projects_count').default(0).notNull(),
    missedDeadlinesCount: integer('missed_deadlines_count').default(0).notNull(),
    lowRatingsCount: integer('low_ratings_count').default(0).notNull(),
    expiredDocsCount: integer('expired_docs_count').default(0).notNull(),
    incidentsCount: integer('incidents_count').default(0).notNull(),
    incompleteProjectsCount: integer('incomplete_projects_count').default(0).notNull(),
    reasonsJson: text('reasons_json').notNull(),
    weightsJson: text('weights_json').notNull(),
    calculatedAt: integer('calculated_at', { mode: 'timestamp' })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [index('idx_risk_vendor').on(table.vendorId)],
);

// 14. Documents (Compliance & Contract Docs)
export const documents = sqliteTable(
  'documents',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    vendorId: integer('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'cascade' }),
    companyId: integer('company_id').references(() => companies.id, { onDelete: 'set null' }),
    projectId: integer('project_id').references(() => projects.id, { onDelete: 'set null' }),
    documentType: text('document_type').notNull(),
    title: text('title').notNull(),
    fileName: text('file_name').notNull(),
    expiryDate: text('expiry_date').notNull(),
    status: text('status').default('Valid').notNull(),
    uploadedAt: integer('uploaded_at', { mode: 'timestamp' })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [index('idx_docs_vendor').on(table.vendorId)],
);

// 15. Incidents
export const incidents = sqliteTable(
  'incidents',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    vendorId: integer('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'cascade' }),
    companyId: integer('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    projectId: integer('project_id').references(() => projects.id, { onDelete: 'set null' }),
    severity: text('severity').default('Medium').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    status: text('status').default('Open').notNull(),
    reportedAt: text('reported_at').notNull(),
    resolvedAt: text('resolved_at'),
  },
  (table) => [
    index('idx_incidents_vendor').on(table.vendorId),
    index('idx_incidents_company').on(table.companyId),
  ],
);

// 16. Company Risk Settings (Configurable Risk Scoring Weights)
export const companySettings = sqliteTable('company_settings', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  companyId: integer('company_id')
    .notNull()
    .unique()
    .references(() => companies.id, { onDelete: 'cascade' }),
  weightDelayedProject: integer('weight_delayed_project').default(18).notNull(),
  weightMissedDeadline: integer('weight_missed_deadline').default(16).notNull(),
  weightLowRating: integer('weight_low_rating').default(20).notNull(),
  weightExpiredDoc: integer('weight_expired_doc').default(15).notNull(),
  weightIncident: integer('weight_incident').default(15).notNull(),
  weightIncompleteProject: integer('weight_incomplete_project').default(12).notNull(),
  expiryReminderDays: integer('expiry_reminder_days').default(7).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' })
    .$defaultFn(() => new Date())
    .notNull(),
});

// 17. Company-to-Company Tie-Ups & Partner Alliances
export const companyTieUps = sqliteTable(
  'company_tie_ups',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    tieUpCode: text('tie_up_code').notNull().unique(),
    requesterCompanyId: integer('requester_company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    targetCompanyId: integer('target_company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    tieUpType: text('tie_up_type').notNull(),
    title: text('title').notNull(),
    notes: text('notes').default('').notNull(),
    sharedVendorIdsJson: text('shared_vendor_ids_json').default('[]').notNull(),
    status: text('status').default('Pending').notNull(), // 'Pending' | 'Active' | 'Declined' | 'Ended'
    respondedAt: text('responded_at'),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .$defaultFn(() => new Date())
      .notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp' })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [
    index('idx_tie_ups_requester').on(table.requesterCompanyId),
    index('idx_tie_ups_target').on(table.targetCompanyId),
    index('idx_tie_ups_status').on(table.status),
  ],
);

// 18. Adopted Partner Vendor Links (Vendors added to a company's roster via tie-ups)
export const companyVendorLinks = sqliteTable(
  'company_vendor_links',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    companyId: integer('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    vendorId: integer('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'cascade' }),
    sourceCompanyId: integer('source_company_id').references(() => companies.id, {
      onDelete: 'set null',
    }),
    tieUpId: integer('tie_up_id').references(() => companyTieUps.id, { onDelete: 'set null' }),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [uniqueIndex('uq_company_vendor_link').on(table.companyId, table.vendorId)],
);
