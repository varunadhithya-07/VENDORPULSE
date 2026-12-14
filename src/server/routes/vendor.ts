import { Router } from 'express';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  companies,
  documents,
  notifications,
  paymentHistory,
  payments,
  projectMilestones,
  projectProgressLogs,
  projects,
  reviews,
  vendors,
  workApplications,
  workOpportunities,
} from '../../db/schema.ts';
import { requireAuth, requireVendor, type AuthRequest } from '../../middleware/auth.ts';
import {
  createNotification,
  diffDaysFromToday,
  getLatestRiskAssessment,
  recalculateEntityRatings,
  recalculateVendorRisk,
  syncContractsAndExpiryReminders,
  todayISO,
} from '../domain.ts';

export const vendorRouter = Router();
vendorRouter.use(requireAuth, requireVendor);

// 1. Vendor Dashboard
vendorRouter.get('/dashboard', async (req: AuthRequest, res) => {
  try {
    const vendorId = req.auth!.vendorId!;
    const userId = req.auth!.userId;

    const syncedContracts = await syncContractsAndExpiryReminders({ vendorId });

    const [vendor] = await db.select().from(vendors).where(eq(vendors.id, vendorId)).limit(1);
    const [openWorks, myApps, myProjects, myPayments, unreadNotifs] = await Promise.all([
      db
        .select()
        .from(workOpportunities)
        .where(
          inArray(workOpportunities.status, ['Open', 'Applications Received']),
        ),
      db.select().from(workApplications).where(eq(workApplications.vendorId, vendorId)),
      db.select().from(projects).where(eq(projects.vendorId, vendorId)),
      db.select().from(payments).where(eq(payments.vendorId, vendorId)),
      db
        .select()
        .from(notifications)
        .where(and(eq(notifications.recipientUserId, userId), eq(notifications.isRead, false)))
        .orderBy(desc(notifications.createdAt))
        .limit(8),
    ]);

    const expiringWithin7Days = syncedContracts.filter((c) => c.isExpiringWithin7Days);
    const expiredContracts = syncedContracts.filter((c) => c.isExpired);
    const totalEarnings = myPayments.reduce((s, p) => s + p.amountPaid, 0);
    const pendingPayments = myPayments.reduce((s, p) => s + p.amountDue, 0);

    const matchingWorks = openWorks.filter(
      (w) => !vendor || w.serviceCategory === vendor.serviceCategory,
    );

    res.json({
      vendor,
      stats: {
        availableWork: matchingWorks.length,
        allOpenWork: openWorks.length,
        appliedProjects: myApps.length,
        assignedProjects: myProjects.length,
        inProgressProjects: myProjects.filter(
          (p) => p.status === 'In Progress' || p.status === 'Under Review',
        ).length,
        completedProjects: myProjects.filter((p) => p.status === 'Completed').length,
        pendingPayments: Number(pendingPayments.toFixed(2)),
        totalEarnings: Number(totalEarnings.toFixed(2)),
        contractsExpiring7Days: expiringWithin7Days.length,
        expiredContractsCount: expiredContracts.length,
      },
      expiringContractsReminder: expiringWithin7Days,
      expiredContractsReminder: expiredContracts,
      activeProjects: myProjects.slice(0, 5),
      unreadNotifications: unreadNotifs,
    });
  } catch (error) {
    console.error('Vendor dashboard error:', error);
    res.status(500).json({ error: 'Failed to load vendor dashboard.' });
  }
});

// 2. Available Work
vendorRouter.get('/work', async (req: AuthRequest, res) => {
  try {
    const vendorId = req.auth!.vendorId!;
    const filterMode = String(req.query['filter'] ?? 'matching'); // 'matching' | 'all'
    const search = String(req.query['search'] ?? '').trim().toLowerCase();

    const [vendor] = await db.select().from(vendors).where(eq(vendors.id, vendorId)).limit(1);

    const openWorks = await db
      .select()
      .from(workOpportunities)
      .where(inArray(workOpportunities.status, ['Open', 'Applications Received']))
      .orderBy(desc(workOpportunities.createdAt));

    const myApps = await db
      .select()
      .from(workApplications)
      .where(eq(workApplications.vendorId, vendorId));

    const companyIds = [...new Set(openWorks.map((w) => w.companyId))];
    const companyRows =
      companyIds.length > 0
        ? await db.select().from(companies).where(inArray(companies.id, companyIds))
        : [];
    const companyMap = new Map(companyRows.map((c) => [c.id, c]));

    const filtered = openWorks
      .filter((w) => {
        if (filterMode === 'matching' && vendor && w.serviceCategory !== vendor.serviceCategory) {
          return false;
        }
        if (search) {
          const hay =
            `${w.title} ${w.description} ${w.serviceCategory} ${w.requiredSkills} ${w.location}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      })
      .map((w) => {
        const myApp = myApps.find((a) => a.workId === w.id);
        const comp = companyMap.get(w.companyId);
        return {
          ...w,
          company: comp
            ? {
                id: comp.id,
                companyName: comp.companyName,
                industry: comp.industry,
                address: comp.address,
                averageRating: comp.averageRating,
              }
            : null,
          myApplication: myApp || null,
        };
      });

    res.json({ workOpportunities: filtered, vendorCategory: vendor?.serviceCategory ?? '' });
  } catch (error) {
    console.error('Get available work error:', error);
    res.status(500).json({ error: 'Failed to load available work.' });
  }
});

vendorRouter.post('/work/:id/apply', async (req: AuthRequest, res) => {
  try {
    const vendorId = req.auth!.vendorId!;
    const workId = Number(req.params['id']);
    const { proposal, estimatedDays, proposedBudget } = req.body ?? {};

    const estDays = Number(estimatedDays);
    const budget = Number(proposedBudget);

    if (!proposal || !Number.isFinite(estDays) || estDays <= 0 || !Number.isFinite(budget) || budget <= 0) {
      res.status(400).json({ error: 'Proposal, estimated completion days, and proposed budget are required.' });
      return;
    }

    const [work] = await db
      .select()
      .from(workOpportunities)
      .where(eq(workOpportunities.id, workId))
      .limit(1);

    if (!work) {
      res.status(404).json({ error: 'Work opportunity not found.' });
      return;
    }
    if (work.status !== 'Open' && work.status !== 'Applications Received') {
      res.status(400).json({ error: 'This work opportunity is no longer accepting applications.' });
      return;
    }

    const existing = await db
      .select({ id: workApplications.id })
      .from(workApplications)
      .where(and(eq(workApplications.workId, workId), eq(workApplications.vendorId, vendorId)))
      .limit(1);

    if (existing.length > 0) {
      res.status(409).json({ error: 'You have already applied to this work opportunity.' });
      return;
    }

    const [application] = await db
      .insert(workApplications)
      .values({
        workId,
        vendorId,
        companyId: work.companyId,
        proposal: String(proposal).trim(),
        estimatedDays: estDays,
        proposedBudget: budget,
        status: 'Pending',
      })
      .returning();

    if (work.status === 'Open') {
      await db
        .update(workOpportunities)
        .set({ status: 'Applications Received', updatedAt: new Date() })
        .where(eq(workOpportunities.id, workId));
    }

    const [company] = await db
      .select()
      .from(companies)
      .where(eq(companies.id, work.companyId))
      .limit(1);
    const [vendor] = await db.select().from(vendors).where(eq(vendors.id, vendorId)).limit(1);

    if (company?.userId) {
      await createNotification({
        recipientUserId: company.userId,
        recipientRole: 'COMPANY',
        type: 'NEW_APPLICATION',
        title: 'New Vendor Application Received',
        message: `${vendor?.vendorName ?? 'A vendor'} applied to "${work.title}" ($${budget.toLocaleString()}, ${estDays} days).`,
        relatedEntityType: 'WORK',
        relatedEntityId: workId,
      });
    }

    res.status(201).json({ application });
  } catch (error) {
    console.error('Apply work error:', error);
    res.status(500).json({ error: 'Failed to submit application.' });
  }
});

// 3. My Applications
vendorRouter.get('/applications', async (req: AuthRequest, res) => {
  try {
    const vendorId = req.auth!.vendorId!;
    const apps = await db
      .select()
      .from(workApplications)
      .where(eq(workApplications.vendorId, vendorId))
      .orderBy(desc(workApplications.createdAt));

    if (apps.length === 0) {
      res.json({ applications: [] });
      return;
    }

    const workIds = [...new Set(apps.map((a) => a.workId))];
    const companyIds = [...new Set(apps.map((a) => a.companyId))];

    const [works, companyRows] = await Promise.all([
      db.select().from(workOpportunities).where(inArray(workOpportunities.id, workIds)),
      db.select().from(companies).where(inArray(companies.id, companyIds)),
    ]);

    const workMap = new Map(works.map((w) => [w.id, w]));
    const compMap = new Map(companyRows.map((c) => [c.id, c]));

    res.json({
      applications: apps.map((a) => ({
        ...a,
        work: workMap.get(a.workId),
        companyName: compMap.get(a.companyId)?.companyName ?? 'Company',
      })),
    });
  } catch (error) {
    console.error('Get vendor applications error:', error);
    res.status(500).json({ error: 'Failed to load applications.' });
  }
});

vendorRouter.post('/applications/:id/withdraw', async (req: AuthRequest, res) => {
  try {
    const vendorId = req.auth!.vendorId!;
    const appId = Number(req.params['id']);

    const [existing] = await db
      .select()
      .from(workApplications)
      .where(and(eq(workApplications.id, appId), eq(workApplications.vendorId, vendorId)))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: 'Application not found.' });
      return;
    }
    if (existing.status !== 'Pending') {
      res.status(400).json({ error: 'Only pending applications can be withdrawn.' });
      return;
    }

    const [updated] = await db
      .update(workApplications)
      .set({ status: 'Withdrawn', updatedAt: new Date() })
      .where(eq(workApplications.id, appId))
      .returning();

    res.json({ application: updated });
  } catch (error) {
    console.error('Withdraw application error:', error);
    res.status(500).json({ error: 'Failed to withdraw application.' });
  }
});

// 4. Assigned Projects & Task Completion Tracking
vendorRouter.get('/projects', async (req: AuthRequest, res) => {
  try {
    const vendorId = req.auth!.vendorId!;
    const myProjects = await db
      .select()
      .from(projects)
      .where(eq(projects.vendorId, vendorId))
      .orderBy(desc(projects.createdAt));

    if (myProjects.length === 0) {
      res.json({ projects: [] });
      return;
    }

    const companyIds = [...new Set(myProjects.map((p) => p.companyId))];
    const projectIds = myProjects.map((p) => p.id);

    const [companyRows, milestoneRows, logRows, reviewRows] = await Promise.all([
      db.select().from(companies).where(inArray(companies.id, companyIds)),
      db.select().from(projectMilestones).where(inArray(projectMilestones.projectId, projectIds)),
      db
        .select()
        .from(projectProgressLogs)
        .where(inArray(projectProgressLogs.projectId, projectIds))
        .orderBy(desc(projectProgressLogs.createdAt)),
      db.select().from(reviews).where(inArray(reviews.projectId, projectIds)),
    ]);

    const compMap = new Map(companyRows.map((c) => [c.id, c]));

    res.json({
      projects: myProjects.map((p) => ({
        ...p,
        company: compMap.get(p.companyId),
        milestones: milestoneRows.filter((m) => m.projectId === p.id),
        progressLogs: logRows.filter((l) => l.projectId === p.id),
        hasVendorReview: reviewRows.some(
          (r) => r.projectId === p.id && r.reviewerRole === 'VENDOR',
        ),
        hasCompanyReview: reviewRows.some(
          (r) => r.projectId === p.id && r.reviewerRole === 'COMPANY',
        ),
      })),
    });
  } catch (error) {
    console.error('Get vendor projects error:', error);
    res.status(500).json({ error: 'Failed to load assigned projects.' });
  }
});

vendorRouter.post('/projects/:id/progress', async (req: AuthRequest, res) => {
  try {
    const vendorId = req.auth!.vendorId!;
    const projectId = Number(req.params['id']);
    const { completionPercentage, status, note, proofDocument, milestoneId, milestoneStatus } =
      req.body ?? {};

    const [project] = await db
      .select()
      .from(projects)
      .where(and(eq(projects.id, projectId), eq(projects.vendorId, vendorId)))
      .limit(1);

    if (!project) {
      res.status(404).json({ error: 'Assigned project not found.' });
      return;
    }

    if (project.status === 'Completed') {
      res.status(400).json({ error: 'Completed projects cannot be modified.' });
      return;
    }

    const pct = Math.min(100, Math.max(0, Number(completionPercentage ?? project.completionPercentage)));
    const allowedStatuses = ['Not Started', 'In Progress', 'Under Review', 'Delayed'];
    const nextStatus = allowedStatuses.includes(status)
      ? status
      : pct >= 100
        ? 'Under Review'
        : pct > 0
          ? 'In Progress'
          : project.status;

    const [updatedProject] = await db
      .update(projects)
      .set({
        completionPercentage: pct,
        status: nextStatus,
        updatedAt: new Date(),
      })
      .where(eq(projects.id, projectId))
      .returning();

    if (milestoneId) {
      await db
        .update(projectMilestones)
        .set({
          status: milestoneStatus || 'Completed',
          actualDate: milestoneStatus === 'Completed' ? todayISO() : null,
          proofDocument: String(proofDocument || '').trim(),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(projectMilestones.id, Number(milestoneId)),
            eq(projectMilestones.projectId, projectId),
          ),
        );
    }

    const [vendor] = await db.select().from(vendors).where(eq(vendors.id, vendorId)).limit(1);
    const [company] = await db
      .select()
      .from(companies)
      .where(eq(companies.id, project.companyId))
      .limit(1);

    await db.insert(projectProgressLogs).values({
      projectId,
      updatedByRole: 'VENDOR',
      updatedByName: vendor?.vendorName ?? 'Vendor',
      percentage: pct,
      status: nextStatus,
      note: String(note || `Progress updated to ${pct}% (${nextStatus}).`).trim(),
      proofDocument: String(proofDocument || '').trim(),
    });

    if (company?.userId) {
      await createNotification({
        recipientUserId: company.userId,
        recipientRole: 'COMPANY',
        type: 'PROGRESS_UPDATED',
        title: 'Project Progress Updated',
        message: `${vendor?.vendorName ?? 'Vendor'} updated "${project.projectName}" to ${pct}% (${nextStatus}).`,
        relatedEntityType: 'PROJECT',
        relatedEntityId: projectId,
      });
    }

    await recalculateVendorRisk(vendorId, project.companyId);
    res.json({ project: updatedProject });
  } catch (error) {
    console.error('Update progress error:', error);
    res.status(500).json({ error: 'Failed to update project progress.' });
  }
});

vendorRouter.post('/projects/:id/submit', async (req: AuthRequest, res) => {
  try {
    const vendorId = req.auth!.vendorId!;
    const projectId = Number(req.params['id']);
    const { submissionNotes, submissionProofName } = req.body ?? {};

    const [project] = await db
      .select()
      .from(projects)
      .where(and(eq(projects.id, projectId), eq(projects.vendorId, vendorId)))
      .limit(1);

    if (!project) {
      res.status(404).json({ error: 'Assigned project not found.' });
      return;
    }
    if (!submissionNotes) {
      res.status(400).json({ error: 'Please provide completion summary notes.' });
      return;
    }

    const [updatedProject] = await db
      .update(projects)
      .set({
        status: 'Under Review',
        completionPercentage: 100,
        submissionNotes: String(submissionNotes).trim(),
        submissionProofName: String(submissionProofName || 'Completion_Proof_Package.pdf').trim(),
        updatedAt: new Date(),
      })
      .where(eq(projects.id, projectId))
      .returning();

    const [vendor] = await db.select().from(vendors).where(eq(vendors.id, vendorId)).limit(1);
    const [company] = await db
      .select()
      .from(companies)
      .where(eq(companies.id, project.companyId))
      .limit(1);

    await db.insert(projectProgressLogs).values({
      projectId,
      updatedByRole: 'VENDOR',
      updatedByName: vendor?.vendorName ?? 'Vendor',
      percentage: 100,
      status: 'Under Review',
      note: `Work submitted for review: ${String(submissionNotes).trim()}`,
      proofDocument: String(submissionProofName || 'Completion_Proof_Package.pdf').trim(),
    });

    if (company?.userId) {
      await createNotification({
        recipientUserId: company.userId,
        recipientRole: 'COMPANY',
        type: 'COMPLETION_SUBMITTED',
        title: 'Project Completion Submitted',
        message: `${vendor?.vendorName ?? 'Vendor'} submitted final deliverables for "${project.projectName}". Ready for your approval.`,
        relatedEntityType: 'PROJECT',
        relatedEntityId: projectId,
      });
    }

    res.json({ project: updatedProject });
  } catch (error) {
    console.error('Submit completion error:', error);
    res.status(500).json({ error: 'Failed to submit project completion.' });
  }
});

// 5. My Contracts (with 7-day expiry reminders)
vendorRouter.get('/contracts', async (req: AuthRequest, res) => {
  try {
    const vendorId = req.auth!.vendorId!;
    const list = await syncContractsAndExpiryReminders({ vendorId });
    res.json({ contracts: list });
  } catch (error) {
    console.error('Get vendor contracts error:', error);
    res.status(500).json({ error: 'Failed to load contracts.' });
  }
});

// 6. Payments (Read-Only)
vendorRouter.get('/payments', async (req: AuthRequest, res) => {
  try {
    const vendorId = req.auth!.vendorId!;
    const paymentRows = await db
      .select()
      .from(payments)
      .where(eq(payments.vendorId, vendorId))
      .orderBy(desc(payments.updatedAt));

    if (paymentRows.length === 0) {
      res.json({ payments: [], history: [] });
      return;
    }

    const projectIds = [...new Set(paymentRows.map((p) => p.projectId))];
    const companyIds = [...new Set(paymentRows.map((p) => p.companyId))];

    const [projectRows, companyRows, historyRows] = await Promise.all([
      db.select().from(projects).where(inArray(projects.id, projectIds)),
      db.select().from(companies).where(inArray(companies.id, companyIds)),
      db
        .select()
        .from(paymentHistory)
        .where(eq(paymentHistory.vendorId, vendorId))
        .orderBy(desc(paymentHistory.createdAt)),
    ]);

    const projMap = new Map(projectRows.map((p) => [p.id, p]));
    const compMap = new Map(companyRows.map((c) => [c.id, c]));

    res.json({
      payments: paymentRows.map((p) => ({
        ...p,
        projectName: projMap.get(p.projectId)?.projectName ?? 'Project',
        projectCode: projMap.get(p.projectId)?.projectCode ?? '',
        companyName: compMap.get(p.companyId)?.companyName ?? 'Company',
      })),
      history: historyRows.map((h) => ({
        ...h,
        projectName: projMap.get(h.projectId)?.projectName ?? 'Project',
        companyName: compMap.get(h.companyId)?.companyName ?? 'Company',
      })),
    });
  } catch (error) {
    console.error('Get vendor payments error:', error);
    res.status(500).json({ error: 'Failed to load payment records.' });
  }
});

// 7. Two-Way Reviews (Vendor Side)
vendorRouter.get('/reviews', async (req: AuthRequest, res) => {
  try {
    const vendorId = req.auth!.vendorId!;
    const [allReviews, myProjects, companyRows] = await Promise.all([
      db
        .select()
        .from(reviews)
        .where(eq(reviews.vendorId, vendorId))
        .orderBy(desc(reviews.createdAt)),
      db.select().from(projects).where(eq(projects.vendorId, vendorId)),
      db.select().from(companies),
    ]);

    const projMap = new Map(myProjects.map((p) => [p.id, p]));
    const compMap = new Map(companyRows.map((c) => [c.id, c]));

    const eligibleProjects = myProjects
      .filter((p) => p.status === 'Completed')
      .map((p) => ({
        ...p,
        companyName: compMap.get(p.companyId)?.companyName ?? 'Company',
        alreadyReviewed: allReviews.some(
          (r) => r.projectId === p.id && r.reviewerRole === 'VENDOR',
        ),
      }));

    const statusOrder: Record<string, number> = {
      'Under Review': 0,
      'In Progress': 1,
      Delayed: 2,
      'Not Started': 3,
    };

    const upcomingProjects = myProjects
      .filter((p) => p.status !== 'Completed')
      .sort((a, b) => (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9))
      .map((p) => ({
        id: p.id,
        projectCode: p.projectCode,
        projectName: p.projectName,
        status: p.status,
        completionPercentage: p.completionPercentage,
        companyName: compMap.get(p.companyId)?.companyName ?? 'Company',
      }));

    res.json({
      reviews: allReviews.map((r) => ({
        ...r,
        projectName: projMap.get(r.projectId)?.projectName ?? 'Project',
        companyName: compMap.get(r.companyId)?.companyName ?? 'Company',
      })),
      eligibleProjects,
      upcomingProjects,
    });
  } catch (error) {
    console.error('Get vendor reviews error:', error);
    res.status(500).json({ error: 'Failed to load reviews.' });
  }
});

vendorRouter.post('/reviews', async (req: AuthRequest, res) => {
  try {
    const vendorId = req.auth!.vendorId!;
    const userId = req.auth!.userId;
    const {
      projectId,
      paymentReliability,
      workClarity,
      communication,
      professionalism,
      feedback,
    } = req.body ?? {};

    const pid = Number(projectId);
    const m1 = Number(paymentReliability);
    const m2 = Number(workClarity);
    const m3 = Number(communication);
    const m4 = Number(professionalism);

    if (
      !Number.isFinite(pid) ||
      [m1, m2, m3, m4].some((n) => !Number.isFinite(n) || n < 1 || n > 5) ||
      !feedback
    ) {
      res.status(400).json({ error: 'Valid 1-5 ratings and written feedback are required.' });
      return;
    }

    const [project] = await db
      .select()
      .from(projects)
      .where(and(eq(projects.id, pid), eq(projects.vendorId, vendorId)))
      .limit(1);

    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    if (project.status !== 'Completed') {
      res.status(400).json({ error: 'Reviews can only be submitted on completed projects.' });
      return;
    }

    const existing = await db
      .select({ id: reviews.id })
      .from(reviews)
      .where(and(eq(reviews.projectId, pid), eq(reviews.reviewerRole, 'VENDOR')))
      .limit(1);

    if (existing.length > 0) {
      res.status(409).json({ error: 'You have already reviewed this company for this project.' });
      return;
    }

    const overallRating = Number(((m1 + m2 + m3 + m4) / 4).toFixed(2));
    const [created] = await db
      .insert(reviews)
      .values({
        projectId: pid,
        companyId: project.companyId,
        vendorId,
        reviewerRole: 'VENDOR',
        reviewerUserId: userId,
        metricOneLabel: 'Payment Reliability',
        metricOneRating: m1,
        metricTwoLabel: 'Work Clarity',
        metricTwoRating: m2,
        metricThreeRating: m3,
        metricFourRating: m4,
        overallRating,
        feedback: String(feedback).trim(),
        reviewDate: todayISO(),
      })
      .returning();

    await recalculateEntityRatings(vendorId, project.companyId);

    const [company] = await db
      .select()
      .from(companies)
      .where(eq(companies.id, project.companyId))
      .limit(1);

    if (company?.userId) {
      await createNotification({
        recipientUserId: company.userId,
        recipientRole: 'COMPANY',
        type: 'REVIEW_RECEIVED',
        title: 'Vendor Submitted Project Review',
        message: `A vendor rated your organization ${overallRating}/5.0 on "${project.projectName}".`,
        relatedEntityType: 'PROJECT',
        relatedEntityId: pid,
      });
    }

    res.status(201).json({ review: created });
  } catch (error) {
    console.error('Submit vendor review error:', error);
    res.status(500).json({ error: 'Failed to submit review.' });
  }
});

// 8. Notifications
vendorRouter.get('/notifications', async (req: AuthRequest, res) => {
  try {
    const userId = req.auth!.userId;
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.recipientUserId, userId))
      .orderBy(desc(notifications.createdAt))
      .limit(50);
    res.json({ notifications: rows });
  } catch (error) {
    console.error('Get vendor notifications error:', error);
    res.status(500).json({ error: 'Failed to load notifications.' });
  }
});

vendorRouter.put('/notifications/:id/read', async (req: AuthRequest, res) => {
  try {
    const userId = req.auth!.userId;
    const notifId = Number(req.params['id']);
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, notifId), eq(notifications.recipientUserId, userId)));
    res.json({ success: true });
  } catch (error) {
    console.error('Mark notification read error:', error);
    res.status(500).json({ error: 'Failed to update notification.' });
  }
});

vendorRouter.put('/notifications/read-all', async (req: AuthRequest, res) => {
  try {
    const userId = req.auth!.userId;
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.recipientUserId, userId));
    res.json({ success: true });
  } catch (error) {
    console.error('Mark all notifications read error:', error);
    res.status(500).json({ error: 'Failed to mark notifications read.' });
  }
});

// 9. Vendor Profile & Compliance Documents
vendorRouter.get('/profile', async (req: AuthRequest, res) => {
  try {
    const vendorId = req.auth!.vendorId!;
    const [vendor] = await db.select().from(vendors).where(eq(vendors.id, vendorId)).limit(1);
    const docs = await db.select().from(documents).where(eq(documents.vendorId, vendorId));
    const risk = await getLatestRiskAssessment(vendorId);
    res.json({
      vendor,
      documents: docs.map((d) => ({ ...d, daysRemaining: diffDaysFromToday(d.expiryDate) })),
      riskAssessment: risk,
    });
  } catch (error) {
    console.error('Get vendor profile error:', error);
    res.status(500).json({ error: 'Failed to load vendor profile.' });
  }
});

vendorRouter.put('/profile', async (req: AuthRequest, res) => {
  try {
    const vendorId = req.auth!.vendorId!;
    const [existing] = await db.select().from(vendors).where(eq(vendors.id, vendorId)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Vendor not found.' });
      return;
    }

    const { vendorName, contactPerson, phone, address, serviceCategory, businessDescription } =
      req.body ?? {};

    const [updated] = await db
      .update(vendors)
      .set({
        vendorName: vendorName ?? existing.vendorName,
        contactPerson: contactPerson ?? existing.contactPerson,
        phone: phone ?? existing.phone,
        address: address ?? existing.address,
        serviceCategory: serviceCategory ?? existing.serviceCategory,
        businessDescription: businessDescription ?? existing.businessDescription,
      })
      .where(eq(vendors.id, vendorId))
      .returning();

    res.json({ vendor: updated });
  } catch (error) {
    console.error('Update vendor profile error:', error);
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

vendorRouter.post('/documents', async (req: AuthRequest, res) => {
  try {
    const vendorId = req.auth!.vendorId!;
    const { documentType, title, fileName, expiryDate } = req.body ?? {};
    if (!documentType || !title || !expiryDate) {
      res.status(400).json({ error: 'Document type, title, and expiry date are required.' });
      return;
    }

    const daysLeft = diffDaysFromToday(String(expiryDate));
    const status = daysLeft < 0 ? 'Expired' : daysLeft <= 14 ? 'Expiring Soon' : 'Valid';

    const [created] = await db
      .insert(documents)
      .values({
        vendorId,
        documentType: String(documentType),
        title: String(title).trim(),
        fileName: String(fileName || `${title}.pdf`).trim(),
        expiryDate: String(expiryDate),
        status,
      })
      .returning();

    await recalculateVendorRisk(vendorId);
    res.status(201).json({ document: created });
  } catch (error) {
    console.error('Upload vendor document error:', error);
    res.status(500).json({ error: 'Failed to upload compliance document.' });
  }
});
