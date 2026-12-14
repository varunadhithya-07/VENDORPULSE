export type UserRole = 'COMPANY' | 'VENDOR';

export interface CompanyProfile {
  id: number;
  userId: number;
  companyName: string;
  ownerName: string;
  email: string;
  phone: string;
  address: string;
  industry: string;
  averageRating: number;
  reviewCount: number;
  createdAt: string;
}

export interface VendorProfile {
  id: number;
  userId: number | null;
  addedByCompanyId: number | null;
  vendorCode: string;
  vendorName: string;
  contactPerson: string;
  email: string;
  phone: string;
  address: string;
  serviceCategory: string;
  businessDescription: string;
  status: string;
  performanceRating: number;
  reviewCount: number;
  riskScore: number;
  riskLevel: 'Low Risk' | 'Medium Risk' | 'High Risk' | string;
  assignedProjectsCount?: number;
  isAssociated?: boolean;
  createdAt: string;
}

export interface AuthUser {
  userId: number;
  email: string;
  role: UserRole;
  displayName: string;
  companyId?: number;
  vendorId?: number;
  profile: CompanyProfile | VendorProfile;
}

export interface WorkOpportunity {
  id: number;
  companyId: number;
  workCode: string;
  title: string;
  description: string;
  serviceCategory: string;
  requiredSkills: string;
  location: string;
  budget: number;
  expectedStartDate: string;
  deadline: string;
  priority: string;
  vendorsRequired: number;
  additionalRequirements: string;
  attachmentName: string;
  status: string;
  applicationCount?: number;
  pendingApplicationCount?: number;
  assignedCount?: number;
  company?: {
    id: number;
    companyName: string;
    industry: string;
    address: string;
    averageRating: number;
  } | null;
  myApplication?: WorkApplication | null;
  createdAt: string;
}

export interface WorkApplication {
  id: number;
  workId: number;
  vendorId: number;
  companyId: number;
  proposal: string;
  estimatedDays: number;
  proposedBudget: number;
  status: 'Pending' | 'Accepted' | 'Rejected' | 'Withdrawn' | string;
  createdAt: string;
  work?: WorkOpportunity;
  vendor?: VendorProfile;
  companyName?: string;
}

export interface ProjectMilestone {
  id: number;
  projectId: number;
  title: string;
  description: string;
  startDate: string;
  expectedDate: string;
  actualDate: string | null;
  targetPercentage: number;
  status: string;
  proofDocument: string;
}

export interface ProgressLog {
  id: number;
  projectId: number;
  updatedByRole: string;
  updatedByName: string;
  percentage: number;
  status: string;
  note: string;
  proofDocument: string;
  createdAt: string;
}

export interface ProjectRecord {
  id: number;
  projectCode: string;
  workId: number | null;
  companyId: number;
  vendorId: number;
  projectName: string;
  description: string;
  assignedDate: string;
  startDate: string;
  deadline: string;
  actualCompletionDate: string | null;
  contractAmount: number;
  amountPaid: number;
  amountDue: number;
  status: string;
  completionPercentage: number;
  submissionNotes: string;
  submissionProofName: string;
  reviewFeedback: string;
  vendor?: VendorProfile;
  company?: CompanyProfile;
  milestones?: ProjectMilestone[];
  progressLogs?: ProgressLog[];
  hasCompanyReview?: boolean;
  hasVendorReview?: boolean;
}

export interface ContractRecord {
  id: number;
  contractCode: string;
  projectId: number;
  companyId: number;
  vendorId: number;
  title: string;
  startDate: string;
  endDate: string;
  totalAmount: number;
  amountPaid: number;
  amountDue: number;
  status: string;
  documentName: string;
  termsSummary: string;
  daysRemaining: number;
  isExpiringWithin7Days: boolean;
  isExpired: boolean;
  companyName: string;
  vendorName: string;
}

export interface PaymentRecord {
  id: number;
  projectId: number;
  contractId: number | null;
  companyId: number;
  vendorId: number;
  totalAmount: number;
  amountPaid: number;
  amountDue: number;
  paymentStatus: 'Pending' | 'Partially Paid' | 'Fully Paid' | string;
  lastPaymentDate: string | null;
  projectName: string;
  projectCode: string;
  vendorName?: string;
  companyName?: string;
}

export interface PaymentHistoryEntry {
  id: number;
  paymentId: number;
  projectId: number;
  amount: number;
  paymentDate: string;
  paymentMethod: string;
  transactionReference: string;
  notes: string;
  projectName: string;
  vendorName?: string;
  companyName?: string;
}

export interface ReviewRecord {
  id: number;
  projectId: number;
  companyId: number;
  vendorId: number;
  reviewerRole: 'COMPANY' | 'VENDOR';
  metricOneLabel: string;
  metricOneRating: number;
  metricTwoLabel: string;
  metricTwoRating: number;
  metricThreeRating: number;
  metricFourRating: number;
  overallRating: number;
  feedback: string;
  reviewDate: string;
  projectName: string;
  vendorName?: string;
  companyName?: string;
}

export interface AppNotification {
  id: number;
  recipientUserId: number;
  recipientRole: string;
  type: string;
  title: string;
  message: string;
  relatedEntityType: string;
  relatedEntityId: number | null;
  isRead: boolean;
  createdAt: string;
}

export interface RiskAssessment {
  id: number;
  vendorId: number;
  riskScore: number;
  riskLevel: string;
  delayedProjectsCount: number;
  missedDeadlinesCount: number;
  lowRatingsCount: number;
  expiredDocsCount: number;
  incidentsCount: number;
  incompleteProjectsCount: number;
  reasons: string[];
  weights: Record<string, number>;
  calculatedAt: string;
}

export interface ComplianceDocument {
  id: number;
  vendorId: number;
  documentType: string;
  title: string;
  fileName: string;
  expiryDate: string;
  status: string;
  vendorName?: string;
  daysRemaining?: number;
}

export interface IncidentRecord {
  id: number;
  vendorId: number;
  companyId: number;
  projectId: number | null;
  severity: string;
  title: string;
  description: string;
  status: string;
  reportedAt: string;
  resolvedAt: string | null;
  vendorName?: string;
}

export interface RiskWeights {
  weightDelayedProject: number;
  weightMissedDeadline: number;
  weightLowRating: number;
  weightExpiredDoc: number;
  weightIncident: number;
  weightIncompleteProject: number;
  expiryReminderDays: number;
}

export const SERVICE_CATEGORIES = [
  'Electrical Services',
  'IT & Cybersecurity',
  'HVAC & Mechanical',
  'Civil & Construction',
  'Logistics & Transport',
  'Facilities & Janitorial',
  'Equipment Maintenance',
  'Environmental & Safety',
] as const;

export const INDUSTRIES = [
  'Industrial Manufacturing',
  'Supply Chain & Warehousing',
  'Commercial Real Estate',
  'Energy & Utilities',
  'Healthcare Operations',
  'Technology & Data Centers',
] as const;

export const TIE_UP_TYPES = [
  'Joint Vendor Pool',
  'Co-Bidding Alliance',
  'Supply Chain Synergy',
  'Compliance & Risk Sharing',
] as const;

export interface PartnerVendorPreview {
  id: number;
  vendorCode: string;
  vendorName: string;
  serviceCategory: string;
  performanceRating: number;
  riskScore: number;
  riskLevel: string;
  alreadyInMyRoster: boolean;
}

export interface CompanyRecommendation {
  company: {
    id: number;
    companyName: string;
    ownerName: string;
    email: string;
    phone: string;
    address: string;
    industry: string;
    averageRating: number;
    reviewCount: number;
  };
  matchScore: number;
  matchTier: 'High Synergy' | 'Strong Match' | 'Good Fit';
  matchReasons: string[];
  completedProjectsCount: number;
  openWorkCount: number;
  verifiedVendorCount: number;
  sharedVendorCount: number;
  recommendedVendors: PartnerVendorPreview[];
  existingTieUp: {
    id: number;
    status: string;
    direction: 'INCOMING' | 'OUTGOING';
  } | null;
}

export interface CompanyTieUpRecord {
  id: number;
  tieUpCode: string;
  requesterCompanyId: number;
  targetCompanyId: number;
  tieUpType: string;
  title: string;
  notes: string;
  status: 'Pending' | 'Active' | 'Declined' | 'Ended' | string;
  direction: 'INCOMING' | 'OUTGOING';
  respondedAt: string | null;
  createdAt: string;
  partnerCompany: {
    id: number;
    companyName: string;
    ownerName: string;
    email: string;
    phone: string;
    address: string;
    industry: string;
    averageRating: number;
    reviewCount: number;
  };
  sharedVendors: PartnerVendorPreview[];
  partnerTopVendors: PartnerVendorPreview[];
}
