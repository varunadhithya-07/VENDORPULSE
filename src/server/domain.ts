import { and, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  companies,
  companySettings,
  contracts,
  documents,
  incidents,
  notifications,
  projects,
  reviews,
  vendorRiskAssessments,
  vendors,
} from '../db/schema.ts';

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addDaysISO(baseDate: Date, days: number): string {
  const d = new Date(baseDate.getTime() + days * 86400000);
  return d.toISOString().slice(0, 10);
}

export function diffDaysFromToday(dateISO: string): number {
  const today = new Date(`${todayISO()}T00:00:00Z`).getTime();
  const target = new Date(`${dateISO}T00:00:00Z`).getTime();
  return Math.ceil((target - today) / 86400000);
}

export async function createNotification(params: {
  recipientUserId: number;
  recipientRole: 'COMPANY' | 'VENDOR';
  type: string;
  title: string;
  message: string;
  relatedEntityType?: string;
  relatedEntityId?: number;
}) {
  await db.insert(notifications).values({
    recipientUserId: params.recipientUserId,
    recipientRole: params.recipientRole,
    type: params.type,
    title: params.title,
    message: params.message,
    relatedEntityType: params.relatedEntityType ?? '',
    relatedEntityId: params.relatedEntityId ?? null,
    isRead: false,
  });
}

export async function getCompanyRiskWeights(companyId?: number) {
  if (companyId) {
    const [settings] = await db
      .select()
      .from(companySettings)
      .where(eq(companySettings.companyId, companyId))
      .limit(1);
    if (settings) {
      return {
        weightDelayedProject: settings.weightDelayedProject,
        weightMissedDeadline: settings.weightMissedDeadline,
        weightLowRating: settings.weightLowRating,
        weightExpiredDoc: settings.weightExpiredDoc,
        weightIncident: settings.weightIncident,
        weightIncompleteProject: settings.weightIncompleteProject,
        expiryReminderDays: settings.expiryReminderDays,
      };
    }
  }
  return {
    weightDelayedProject: 18,
    weightMissedDeadline: 16,
    weightLowRating: 20,
    weightExpiredDoc: 15,
    weightIncident: 15,
    weightIncompleteProject: 12,
    expiryReminderDays: 7,
  };
}

/**
 * Automatically evaluates contract end dates against today's date,
 * updates contract statuses (Active / Expiring Soon / Expired),
 * and generates 7-day expiry notifications if not already notified.
 */
export async function syncContractsAndExpiryReminders(scope?: {
  companyId?: number;
  vendorId?: number;
}) {
  const conditions = [];
  if (scope?.companyId) conditions.push(eq(contracts.companyId, scope.companyId));
  if (scope?.vendorId) conditions.push(eq(contracts.vendorId, scope.vendorId));

  const rows =
    conditions.length > 0
      ? await db.select().from(contracts).where(and(...conditions))
      : await db.select().from(contracts);

  if (rows.length === 0) return [];

  const companyIds = [...new Set(rows.map((r) => r.companyId))];
  const vendorIds = [...new Set(rows.map((r) => r.vendorId))];

  const [companyRows, vendorRows, settingsRows] = await Promise.all([
    db.select().from(companies).where(inArray(companies.id, companyIds)),
    db.select().from(vendors).where(inArray(vendors.id, vendorIds)),
    db.select().from(companySettings).where(inArray(companySettings.companyId, companyIds)),
  ]);

  const companyMap = new Map(companyRows.map((c) => [c.id, c]));
  const vendorMap = new Map(vendorRows.map((v) => [v.id, v]));
  const settingsMap = new Map(settingsRows.map((s) => [s.companyId, s]));

  const enriched = [];

  for (const contract of rows) {
    const daysRemaining = diffDaysFromToday(contract.endDate);
    const amountDue = Math.max(0, Number((contract.totalAmount - contract.amountPaid).toFixed(2)));
    const reminderWindow = settingsMap.get(contract.companyId)?.expiryReminderDays ?? 7;

    let computedStatus = contract.status;
    if (contract.status !== 'Terminated' && contract.status !== 'Completed') {
      if (daysRemaining < 0) {
        computedStatus = 'Expired';
      } else if (daysRemaining <= reminderWindow) {
        computedStatus = 'Expiring Soon';
      } else {
        computedStatus = 'Active';
      }
    }

    if (computedStatus !== contract.status || amountDue !== contract.amountDue) {
      await db
        .update(contracts)
        .set({ status: computedStatus, amountDue, updatedAt: new Date() })
        .where(eq(contracts.id, contract.id));
    }

    // Generate 7-day reminder or expired notification once per contract + type
    const vendor = vendorMap.get(contract.vendorId);
    const company = companyMap.get(contract.companyId);

    if (
      (computedStatus === 'Expiring Soon' || computedStatus === 'Expired') &&
      vendor?.userId
    ) {
      const notifType =
        computedStatus === 'Expired' ? 'CONTRACT_EXPIRED' : 'CONTRACT_EXPIRING_SOON';
      const existingVendorNotif = await db
        .select({ id: notifications.id })
        .from(notifications)
        .where(
          and(
            eq(notifications.recipientUserId, vendor.userId),
            eq(notifications.type, notifType),
            eq(notifications.relatedEntityId, contract.id),
          ),
        )
        .limit(1);

      if (existingVendorNotif.length === 0) {
        const msg =
          computedStatus === 'Expired'
            ? `Your contract for ${contract.title} expired on ${contract.endDate}.`
            : `Your contract for ${contract.title} will expire in ${daysRemaining} day${daysRemaining === 1 ? '' : 's'} (${contract.endDate}).`;

        await createNotification({
          recipientUserId: vendor.userId,
          recipientRole: 'VENDOR',
          type: notifType,
          title:
            computedStatus === 'Expired'
              ? 'Contract Expired'
              : `Contract Expiring in ${daysRemaining} Day${daysRemaining === 1 ? '' : 's'}`,
          message: msg,
          relatedEntityType: 'CONTRACT',
          relatedEntityId: contract.id,
        });
      }
    }

    if (
      (computedStatus === 'Expiring Soon' || computedStatus === 'Expired') &&
      company?.userId
    ) {
      const notifType =
        computedStatus === 'Expired' ? 'COMPANY_CONTRACT_EXPIRED' : 'COMPANY_CONTRACT_EXPIRING';
      const existingCompanyNotif = await db
        .select({ id: notifications.id })
        .from(notifications)
        .where(
          and(
            eq(notifications.recipientUserId, company.userId),
            eq(notifications.type, notifType),
            eq(notifications.relatedEntityId, contract.id),
          ),
        )
        .limit(1);

      if (existingCompanyNotif.length === 0) {
        const msg =
          computedStatus === 'Expired'
            ? `Contract ${contract.contractCode} (${contract.title}) with ${vendor?.vendorName ?? 'Vendor'} expired on ${contract.endDate}.`
            : `Contract ${contract.contractCode} (${contract.title}) with ${vendor?.vendorName ?? 'Vendor'} expires in ${daysRemaining} day${daysRemaining === 1 ? '' : 's'}.`;

        await createNotification({
          recipientUserId: company.userId,
          recipientRole: 'COMPANY',
          type: notifType,
          title:
            computedStatus === 'Expired'
              ? 'Vendor Contract Expired'
              : 'Contract Expiring Soon',
          message: msg,
          relatedEntityType: 'CONTRACT',
          relatedEntityId: contract.id,
        });
      }
    }

    enriched.push({
      ...contract,
      status: computedStatus,
      amountDue,
      daysRemaining,
      isExpiringWithin7Days:
        computedStatus !== 'Terminated' &&
        computedStatus !== 'Completed' &&
        daysRemaining >= 0 &&
        daysRemaining <= reminderWindow,
      isExpired:
        computedStatus === 'Expired' ||
        (computedStatus !== 'Terminated' && computedStatus !== 'Completed' && daysRemaining < 0),
      companyName: company?.companyName ?? 'Company',
      vendorName: vendor?.vendorName ?? 'Vendor',
    });
  }

  return enriched;
}

/**
 * Transparent, rule-based vendor risk engine (0–100 score).
 * Calculates risk from delayed projects, missed deadlines, poor reviews,
 * expired compliance documents, open incidents, and incomplete projects.
 */
export async function recalculateVendorRisk(vendorId: number, companyId?: number) {
  const weights = await getCompanyRiskWeights(companyId);
  const today = todayISO();

  const [vendorProjects, vendorReviews, vendorDocs, vendorIncidents] = await Promise.all([
    db.select().from(projects).where(eq(projects.vendorId, vendorId)),
    db
      .select()
      .from(reviews)
      .where(and(eq(reviews.vendorId, vendorId), eq(reviews.reviewerRole, 'COMPANY'))),
    db.select().from(documents).where(eq(documents.vendorId, vendorId)),
    db.select().from(incidents).where(eq(incidents.vendorId, vendorId)),
  ]);

  // Sync document statuses against today's date
  for (const doc of vendorDocs) {
    const daysLeft = diffDaysFromToday(doc.expiryDate);
    const nextStatus = daysLeft < 0 ? 'Expired' : daysLeft <= 14 ? 'Expiring Soon' : 'Valid';
    if (nextStatus !== doc.status) {
      await db.update(documents).set({ status: nextStatus }).where(eq(documents.id, doc.id));
      doc.status = nextStatus;
    }
  }

  const delayedProjectsCount = vendorProjects.filter((p) => p.status === 'Delayed').length;

  const missedDeadlinesCount = vendorProjects.filter((p) => {
    if (p.status === 'Completed' && p.actualCompletionDate) {
      return p.actualCompletionDate > p.deadline;
    }
    if (p.status !== 'Completed') {
      return p.deadline < today;
    }
    return false;
  }).length;

  const lowRatingsCount = vendorReviews.filter((r) => r.overallRating < 3.5).length;
  const expiredDocsCount = vendorDocs.filter((d) => d.status === 'Expired').length;
  const openIncidentsCount = vendorIncidents.filter((i) => i.status === 'Open').length;
  const incompleteProjectsCount = vendorProjects.filter(
    (p) => p.status !== 'Completed' && p.completionPercentage < 30 && p.startDate < today,
  ).length;

  const reasons: string[] = [];
  let rawScore = 5; // Baseline operational exposure

  if (delayedProjectsCount > 0) {
    const pts = delayedProjectsCount * weights.weightDelayedProject;
    rawScore += pts;
    reasons.push(
      `${delayedProjectsCount} delayed project${delayedProjectsCount > 1 ? 's' : ''} (+${pts} risk pts)`,
    );
  }
  if (missedDeadlinesCount > 0) {
    const pts = missedDeadlinesCount * weights.weightMissedDeadline;
    rawScore += pts;
    reasons.push(
      `${missedDeadlinesCount} missed deadline${missedDeadlinesCount > 1 ? 's' : ''} (+${pts} risk pts)`,
    );
  }
  if (lowRatingsCount > 0) {
    const pts = lowRatingsCount * weights.weightLowRating;
    rawScore += pts;
    reasons.push(
      `${lowRatingsCount} low review rating${lowRatingsCount > 1 ? 's' : ''} below 3.5 stars (+${pts} risk pts)`,
    );
  }
  if (expiredDocsCount > 0) {
    const pts = expiredDocsCount * weights.weightExpiredDoc;
    rawScore += pts;
    reasons.push(
      `${expiredDocsCount} expired compliance document${expiredDocsCount > 1 ? 's' : ''} (+${pts} risk pts)`,
    );
  }
  if (openIncidentsCount > 0) {
    const pts = openIncidentsCount * weights.weightIncident;
    rawScore += pts;
    reasons.push(
      `${openIncidentsCount} unresolved service incident${openIncidentsCount > 1 ? 's' : ''} (+${pts} risk pts)`,
    );
  }
  if (incompleteProjectsCount > 0) {
    const pts = incompleteProjectsCount * weights.weightIncompleteProject;
    rawScore += pts;
    reasons.push(
      `${incompleteProjectsCount} stalled/incomplete project${incompleteProjectsCount > 1 ? 's' : ''} (+${pts} risk pts)`,
    );
  }

  if (reasons.length === 0) {
    reasons.push('All deadlines met, valid compliance documentation, and strong performance ratings.');
  }

  const riskScore = Math.min(100, Math.max(0, rawScore));
  const riskLevel =
    riskScore >= 65 ? 'High Risk' : riskScore >= 35 ? 'Medium Risk' : 'Low Risk';

  await db
    .update(vendors)
    .set({ riskScore, riskLevel })
    .where(eq(vendors.id, vendorId));

  const [assessment] = await db
    .insert(vendorRiskAssessments)
    .values({
      vendorId,
      companyId: companyId ?? null,
      riskScore,
      riskLevel,
      delayedProjectsCount,
      missedDeadlinesCount,
      lowRatingsCount,
      expiredDocsCount,
      incidentsCount: openIncidentsCount,
      incompleteProjectsCount,
      reasonsJson: JSON.stringify(reasons),
      weightsJson: JSON.stringify(weights),
    })
    .returning();

  return {
    ...assessment,
    reasons,
    weights,
  };
}

export async function recalculateEntityRatings(vendorId: number, companyId: number) {
  const [vendorRevs, companyRevs] = await Promise.all([
    db
      .select()
      .from(reviews)
      .where(and(eq(reviews.vendorId, vendorId), eq(reviews.reviewerRole, 'COMPANY'))),
    db
      .select()
      .from(reviews)
      .where(and(eq(reviews.companyId, companyId), eq(reviews.reviewerRole, 'VENDOR'))),
  ]);

  if (vendorRevs.length > 0) {
    const avg =
      vendorRevs.reduce((acc, r) => acc + r.overallRating, 0) / vendorRevs.length;
    await db
      .update(vendors)
      .set({
        performanceRating: Number(avg.toFixed(2)),
        reviewCount: vendorRevs.length,
      })
      .where(eq(vendors.id, vendorId));
  }

  if (companyRevs.length > 0) {
    const avg =
      companyRevs.reduce((acc, r) => acc + r.overallRating, 0) / companyRevs.length;
    await db
      .update(companies)
      .set({
        averageRating: Number(avg.toFixed(2)),
        reviewCount: companyRevs.length,
      })
      .where(eq(companies.id, companyId));
  }
}

export async function getLatestRiskAssessment(vendorId: number) {
  const [latest] = await db
    .select()
    .from(vendorRiskAssessments)
    .where(eq(vendorRiskAssessments.vendorId, vendorId))
    .orderBy(desc(vendorRiskAssessments.calculatedAt))
    .limit(1);

  if (!latest) return null;
  return {
    ...latest,
    reasons: JSON.parse(latest.reasonsJson) as string[],
    weights: JSON.parse(latest.weightsJson) as Record<string, number>,
  };
}
