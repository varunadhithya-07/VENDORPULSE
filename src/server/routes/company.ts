import { Router } from 'express';
import { and, desc, eq, inArray, or } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  companies,
  companySettings,
  contracts,
  documents,
  incidents,
  notifications,
  paymentHistory,
  payments,
  projectMilestones,
  projectProgressLogs,
  projects,
  reviews,
  vendorRiskAssessments,
  vendors,
  workApplications,
  workOpportunities,
} from '../../db/schema.ts';
import { requireAuth, requireCompany, type AuthRequest } from '../../middleware/auth.ts';
import {
  addDaysISO,
  createNotification,
  diffDaysFromToday,
  getCompanyRiskWeights,
  getLatestRiskAssessment,
  recalculateEntityRatings,
  recalculateVendorRisk,
  syncContractsAndExpiryReminders,
  todayISO,
} from '../domain.ts';

export const companyRouter = Router();
companyRouter.use(requireAuth, requireCompany);

async function getCompanyAssociatedVendorIds(companyId: number): Promise<number[]> {
  const [directVendors, appVendors, projVendors, ctrVendors] = await Promise.all([
    db
      .select({ id: vendors.id })
      .from(vendors)
      .where(eq(vendors.addedByCompanyId, companyId)),
    db
      .select({ vendorId: workApplications.vendorId })
      .from(workApplications)
      .where(eq(workApplications.companyId, companyId)),
    db
      .select({ vendorId: projects.vendorId })
      .from(projects)
      .where(eq(projects.companyId, companyId)),
    db
      .select({ vendorId: contracts.vendorId })
      .from(contracts)
      .where(eq(contracts.companyId, companyId)),
  ]);

  const set = new Set<number>();
  for (const v of directVendors) set.add(v.id);
  for (const a of appVendors) set.add(a.vendorId);
  for (const p of projVendors) set.add(p.vendorId);
  for (const c of ctrVendors) set.add(c.vendorId);
  return [...set];
}

// 1. Company Dashboard
companyRouter.get('/dashboard', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const userId = req.auth!.userId;

    const syncedContracts = await syncContractsAndExpiryReminders({ companyId });
    const associatedIds = await getCompanyAssociatedVendorIds(companyId);

    const [
      companyVendors,
      companyWorks,
      companyProjects,
      companyPayments,
      companyApps,
      unreadNotifs,
    ] = await Promise.all([
      associatedIds.length > 0
        ? db.select().from(vendors).where(inArray(vendors.id, associatedIds))
        : Promise.resolve([]),
      db.select().from(workOpportunities).where(eq(workOpportunities.companyId, companyId)),
      db.select().from(projects).where(eq(projects.companyId, companyId)),
      db.select().from(payments).where(eq(payments.companyId, companyId)),
      db
        .select()
        .from(workApplications)
        .where(and(eq(workApplications.companyId, companyId), eq(workApplications.status, 'Pending'))),
      db
        .select()
        .from(notifications)
        .where(and(eq(notifications.recipientUserId, userId), eq(notifications.isRead, false)))
        .orderBy(desc(notifications.createdAt))
        .limit(8),
    ]);

    const totalPaid = companyPayments.reduce((s, p) => s + p.amountPaid, 0);
    const totalDue = companyPayments.reduce((s, p) => s + p.amountDue, 0);

    const expiringContracts = syncedContracts.filter((c) => c.isExpiringWithin7Days);
    const expiredContracts = syncedContracts.filter((c) => c.isExpired);
    const highRiskVendors = companyVendors.filter((v) => v.riskLevel === 'High Risk');

    const projectStatusBreakdown = [
      {
        label: 'Not Started',
        count: companyProjects.filter((p) => p.status === 'Not Started').length,
      },
      {
        label: 'In Progress',
        count: companyProjects.filter((p) => p.status === 'In Progress').length,
      },
      {
        label: 'Under Review',
        count: companyProjects.filter((p) => p.status === 'Under Review').length,
      },
      {
        label: 'Completed',
        count: companyProjects.filter((p) => p.status === 'Completed').length,
      },
      {
        label: 'Delayed',
        count: companyProjects.filter((p) => p.status === 'Delayed').length,
      },
    ];

    const riskDistribution = [
      {
        label: 'Low Risk',
        count: companyVendors.filter((v) => v.riskLevel === 'Low Risk').length,
      },
      {
        label: 'Medium Risk',
        count: companyVendors.filter((v) => v.riskLevel === 'Medium Risk').length,
      },
      {
        label: 'High Risk',
        count: companyVendors.filter((v) => v.riskLevel === 'High Risk').length,
      },
    ];

    res.json({
      stats: {
        totalVendors: companyVendors.length,
        activeVendors: companyVendors.filter((v) => v.status === 'Active').length,
        availableWork: companyWorks.filter(
          (w) => w.status === 'Open' || w.status === 'Applications Received',
        ).length,
        assignedProjects: companyProjects.length,
        completedProjects: companyProjects.filter((p) => p.status === 'Completed').length,
        pendingProjects: companyProjects.filter((p) => p.status !== 'Completed').length,
        pendingApplications: companyApps.length,
        totalPaid: Number(totalPaid.toFixed(2)),
        totalDue: Number(totalDue.toFixed(2)),
        contractsExpiringSoon: expiringContracts.length,
        expiredContracts: expiredContracts.length,
        highRiskVendors: highRiskVendors.length,
      },
      projectStatusBreakdown,
      riskDistribution,
      expiringContracts,
      expiredContracts,
      highRiskVendorsList: highRiskVendors,
      recentProjects: companyProjects.slice(0, 5).map((p) => ({
        ...p,
        vendorName:
          companyVendors.find((v) => v.id === p.vendorId)?.vendorName ?? 'Assigned Vendor',
      })),
      unreadNotifications: unreadNotifs,
    });
  } catch (error) {
    console.error('Company dashboard error:', error);
    res.status(500).json({ error: 'Failed to load company dashboard.' });
  }
});

// 2. Vendor Management
companyRouter.get('/vendors', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const search = String(req.query['search'] ?? '').trim().toLowerCase();
    const category = String(req.query['category'] ?? '').trim();
    const riskLevel = String(req.query['riskLevel'] ?? '').trim();
    const scope = String(req.query['scope'] ?? 'associated');

    const associatedIds = await getCompanyAssociatedVendorIds(companyId);

    const vendorRows =
      scope === 'all'
        ? await db.select().from(vendors).orderBy(desc(vendors.createdAt))
        : associatedIds.length > 0
          ? await db
              .select()
              .from(vendors)
              .where(inArray(vendors.id, associatedIds))
              .orderBy(desc(vendors.createdAt))
          : [];

    const companyProjects = await db
      .select()
      .from(projects)
      .where(eq(projects.companyId, companyId));

    const filtered = vendorRows
      .map((v) => {
        const assignedProjectsCount = companyProjects.filter((p) => p.vendorId === v.id).length;
        return {
          ...v,
          assignedProjectsCount,
          isAssociated: associatedIds.includes(v.id),
        };
      })
      .filter((v) => {
        if (category && category !== 'ALL' && v.serviceCategory !== category) return false;
        if (riskLevel && riskLevel !== 'ALL' && v.riskLevel !== riskLevel) return false;
        if (search) {
          const hay =
            `${v.vendorCode} ${v.vendorName} ${v.contactPerson} ${v.email} ${v.serviceCategory}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      });

    res.json({ vendors: filtered });
  } catch (error) {
    console.error('Get vendors error:', error);
    res.status(500).json({ error: 'Failed to load vendors.' });
  }
});

companyRouter.post('/vendors', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const {
      vendorName,
      contactPerson,
      email,
      phone,
      address,
      serviceCategory,
      businessDescription,
      status,
    } = req.body ?? {};

    if (!vendorName || !contactPerson || !email || !phone || !address || !serviceCategory) {
      res.status(400).json({ error: 'All required vendor fields must be filled.' });
      return;
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = await db
      .select()
      .from(vendors)
      .where(eq(vendors.email, normalizedEmail))
      .limit(1);

    if (existing.length > 0) {
      // Link existing platform vendor to this company roster
      const v = existing[0];
      if (!v.addedByCompanyId) {
        await db
          .update(vendors)
          .set({ addedByCompanyId: companyId })
          .where(eq(vendors.id, v.id));
      }
      res.status(200).json({ vendor: { ...v, addedByCompanyId: v.addedByCompanyId ?? companyId } });
      return;
    }

    const vendorCode = `VND-${Math.floor(1000 + Math.random() * 9000)}`;
    const [created] = await db
      .insert(vendors)
      .values({
        addedByCompanyId: companyId,
        vendorCode,
        vendorName: String(vendorName).trim(),
        contactPerson: String(contactPerson).trim(),
        email: normalizedEmail,
        phone: String(phone).trim(),
        address: String(address).trim(),
        serviceCategory: String(serviceCategory).trim(),
        businessDescription: String(businessDescription || 'Approved company vendor partner.').trim(),
        status: status || 'Active',
      })
      .returning();

    await recalculateVendorRisk(created.id, companyId);
    const [updated] = await db.select().from(vendors).where(eq(vendors.id, created.id)).limit(1);
    res.status(201).json({ vendor: updated });
  } catch (error) {
    console.error('Create vendor error:', error);
    res.status(500).json({ error: 'Failed to add vendor.' });
  }
});

companyRouter.get('/vendors/:id', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const vendorId = Number(req.params['id']);
    if (!Number.isFinite(vendorId)) {
      res.status(400).json({ error: 'Invalid vendor ID.' });
      return;
    }

    const associatedIds = await getCompanyAssociatedVendorIds(companyId);
    if (!associatedIds.includes(vendorId)) {
      res.status(403).json({ error: 'Vendor is not associated with your company.' });
      return;
    }

    const [vendor] = await db.select().from(vendors).where(eq(vendors.id, vendorId)).limit(1);
    if (!vendor) {
      res.status(404).json({ error: 'Vendor not found.' });
      return;
    }

    const [vendorProjects, vendorContracts, vendorReviews, vendorDocs, vendorIncidents, latestRisk] =
      await Promise.all([
        db
          .select()
          .from(projects)
          .where(and(eq(projects.vendorId, vendorId), eq(projects.companyId, companyId)))
          .orderBy(desc(projects.createdAt)),
        db
          .select()
          .from(contracts)
          .where(and(eq(contracts.vendorId, vendorId), eq(contracts.companyId, companyId)))
          .orderBy(desc(contracts.createdAt)),
        db
          .select()
          .from(reviews)
          .where(
            and(
              eq(reviews.vendorId, vendorId),
              eq(reviews.companyId, companyId),
              eq(reviews.reviewerRole, 'COMPANY'),
            ),
          )
          .orderBy(desc(reviews.createdAt)),
        db.select().from(documents).where(eq(documents.vendorId, vendorId)),
        db
          .select()
          .from(incidents)
          .where(and(eq(incidents.vendorId, vendorId), eq(incidents.companyId, companyId))),
        getLatestRiskAssessment(vendorId),
      ]);

    res.json({
      vendor,
      projects: vendorProjects,
      contracts: vendorContracts,
      reviews: vendorReviews,
      documents: vendorDocs,
      incidents: vendorIncidents,
      riskAssessment: latestRisk,
    });
  } catch (error) {
    console.error('Get vendor detail error:', error);
    res.status(500).json({ error: 'Failed to load vendor profile.' });
  }
});

companyRouter.put('/vendors/:id', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const vendorId = Number(req.params['id']);
    const associatedIds = await getCompanyAssociatedVendorIds(companyId);
    if (!associatedIds.includes(vendorId)) {
      res.status(403).json({ error: 'Not authorized to edit this vendor.' });
      return;
    }

    const { vendorName, contactPerson, phone, address, serviceCategory, businessDescription, status } =
      req.body ?? {};

    const [existing] = await db.select().from(vendors).where(eq(vendors.id, vendorId)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Vendor not found.' });
      return;
    }

    const [updated] = await db
      .update(vendors)
      .set({
        vendorName: vendorName ?? existing.vendorName,
        contactPerson: contactPerson ?? existing.contactPerson,
        phone: phone ?? existing.phone,
        address: address ?? existing.address,
        serviceCategory: serviceCategory ?? existing.serviceCategory,
        businessDescription: businessDescription ?? existing.businessDescription,
        status: status ?? existing.status,
      })
      .where(eq(vendors.id, vendorId))
      .returning();

    res.json({ vendor: updated });
  } catch (error) {
    console.error('Update vendor error:', error);
    res.status(500).json({ error: 'Failed to update vendor.' });
  }
});

companyRouter.delete('/vendors/:id', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const vendorId = Number(req.params['id']);
    const [existing] = await db.select().from(vendors).where(eq(vendors.id, vendorId)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Vendor not found.' });
      return;
    }

    // Check active projects
    const activeProjects = await db
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.vendorId, vendorId), eq(projects.companyId, companyId)));

    if (activeProjects.length > 0) {
      // Unlink / suspend instead of cascading project destruction if active projects exist
      await db
        .update(vendors)
        .set({
          addedByCompanyId: existing.addedByCompanyId === companyId ? null : existing.addedByCompanyId,
          status: 'Inactive',
        })
        .where(eq(vendors.id, vendorId));
      res.json({ message: 'Vendor deactivated and unlinked from company roster.' });
      return;
    }

    if (existing.addedByCompanyId === companyId && !existing.userId) {
      await db.delete(vendors).where(eq(vendors.id, vendorId));
    } else {
      await db
        .update(vendors)
        .set({ addedByCompanyId: null })
        .where(eq(vendors.id, vendorId));
    }
    res.json({ message: 'Vendor removed from company roster.' });
  } catch (error) {
    console.error('Delete vendor error:', error);
    res.status(500).json({ error: 'Failed to remove vendor.' });
  }
});

// 3. Company Work List
companyRouter.get('/work', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const works = await db
      .select()
      .from(workOpportunities)
      .where(eq(workOpportunities.companyId, companyId))
      .orderBy(desc(workOpportunities.createdAt));

    const apps = await db
      .select()
      .from(workApplications)
      .where(eq(workApplications.companyId, companyId));

    const assignedProjects = await db
      .select()
      .from(projects)
      .where(eq(projects.companyId, companyId));

    const enriched = works.map((w) => ({
      ...w,
      applicationCount: apps.filter((a) => a.workId === w.id).length,
      pendingApplicationCount: apps.filter((a) => a.workId === w.id && a.status === 'Pending')
        .length,
      assignedCount: assignedProjects.filter((p) => p.workId === w.id).length,
    }));

    res.json({ workList: enriched });
  } catch (error) {
    console.error('Get work list error:', error);
    res.status(500).json({ error: 'Failed to load company work list.' });
  }
});

companyRouter.post('/work', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const {
      title,
      description,
      serviceCategory,
      requiredSkills,
      location,
      budget,
      expectedStartDate,
      deadline,
      priority,
      vendorsRequired,
      additionalRequirements,
      attachmentName,
    } = req.body ?? {};

    const numericBudget = Number(budget);
    const numericVendorsReq = Number(vendorsRequired || 1);

    if (
      !title ||
      !description ||
      !serviceCategory ||
      !requiredSkills ||
      !location ||
      !Number.isFinite(numericBudget) ||
      numericBudget <= 0 ||
      !expectedStartDate ||
      !deadline
    ) {
      res.status(400).json({ error: 'Please complete all required work opportunity fields.' });
      return;
    }

    const workCode = `WRK-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
    const [created] = await db
      .insert(workOpportunities)
      .values({
        companyId,
        workCode,
        title: String(title).trim(),
        description: String(description).trim(),
        serviceCategory: String(serviceCategory).trim(),
        requiredSkills: String(requiredSkills).trim(),
        location: String(location).trim(),
        budget: numericBudget,
        expectedStartDate: String(expectedStartDate),
        deadline: String(deadline),
        priority: priority || 'Medium',
        vendorsRequired: Number.isFinite(numericVendorsReq) ? Math.max(1, numericVendorsReq) : 1,
        additionalRequirements: String(additionalRequirements || '').trim(),
        attachmentName: String(attachmentName || '').trim(),
        status: 'Open',
      })
      .returning();

    // Notify matching registered vendors
    const matchingVendors = await db
      .select()
      .from(vendors)
      .where(and(eq(vendors.serviceCategory, created.serviceCategory), eq(vendors.status, 'Active')));

    for (const v of matchingVendors) {
      if (v.userId) {
        await createNotification({
          recipientUserId: v.userId,
          recipientRole: 'VENDOR',
          type: 'NEW_MATCHING_WORK',
          title: 'New Work Opportunity Matching Your Category',
          message: `"${created.title}" (${created.serviceCategory}, Budget: $${created.budget.toLocaleString()}) is now open for applications.`,
          relatedEntityType: 'WORK',
          relatedEntityId: created.id,
        });
      }
    }

    res.status(201).json({ work: created });
  } catch (error) {
    console.error('Create work error:', error);
    res.status(500).json({ error: 'Failed to publish work opportunity.' });
  }
});

companyRouter.put('/work/:id', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const workId = Number(req.params['id']);

    const [existing] = await db
      .select()
      .from(workOpportunities)
      .where(and(eq(workOpportunities.id, workId), eq(workOpportunities.companyId, companyId)))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: 'Work opportunity not found.' });
      return;
    }

    const body = req.body ?? {};
    const [updated] = await db
      .update(workOpportunities)
      .set({
        title: body.title ?? existing.title,
        description: body.description ?? existing.description,
        serviceCategory: body.serviceCategory ?? existing.serviceCategory,
        requiredSkills: body.requiredSkills ?? existing.requiredSkills,
        location: body.location ?? existing.location,
        budget: body.budget !== undefined ? Number(body.budget) : existing.budget,
        expectedStartDate: body.expectedStartDate ?? existing.expectedStartDate,
        deadline: body.deadline ?? existing.deadline,
        priority: body.priority ?? existing.priority,
        vendorsRequired:
          body.vendorsRequired !== undefined
            ? Number(body.vendorsRequired)
            : existing.vendorsRequired,
        additionalRequirements: body.additionalRequirements ?? existing.additionalRequirements,
        attachmentName: body.attachmentName ?? existing.attachmentName,
        status: body.status ?? existing.status,
        updatedAt: new Date(),
      })
      .where(eq(workOpportunities.id, workId))
      .returning();

    res.json({ work: updated });
  } catch (error) {
    console.error('Update work error:', error);
    res.status(500).json({ error: 'Failed to update work opportunity.' });
  }
});

companyRouter.delete('/work/:id', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const workId = Number(req.params['id']);

    const [existing] = await db
      .select()
      .from(workOpportunities)
      .where(and(eq(workOpportunities.id, workId), eq(workOpportunities.companyId, companyId)))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: 'Work opportunity not found.' });
      return;
    }

    await db.delete(workOpportunities).where(eq(workOpportunities.id, workId));
    res.json({ message: 'Work opportunity deleted.' });
  } catch (error) {
    console.error('Delete work error:', error);
    res.status(500).json({ error: 'Failed to delete work opportunity.' });
  }
});

// Direct assignment of work opportunity to one or multiple selected vendors
companyRouter.post('/work/:id/assign', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const workId = Number(req.params['id']);
    const { vendorIds, contractAmount } = req.body ?? {};

    if (!Array.isArray(vendorIds) || vendorIds.length === 0) {
      res.status(400).json({ error: 'Select at least one vendor to assign.' });
      return;
    }

    const [work] = await db
      .select()
      .from(workOpportunities)
      .where(and(eq(workOpportunities.id, workId), eq(workOpportunities.companyId, companyId)))
      .limit(1);

    if (!work) {
      res.status(404).json({ error: 'Work opportunity not found.' });
      return;
    }

    const createdProjects = [];
    for (const rawVid of vendorIds) {
      const vid = Number(rawVid);
      const [vendor] = await db.select().from(vendors).where(eq(vendors.id, vid)).limit(1);
      if (!vendor) continue;

      const amount = Number(contractAmount || work.budget);
      const projectCode = `PRJ-${Math.floor(1000 + Math.random() * 9000)}`;
      const assignedDate = todayISO();

      const [proj] = await db
        .insert(projects)
        .values({
          projectCode,
          workId: work.id,
          companyId,
          vendorId: vendor.id,
          projectName: work.title,
          description: work.description,
          assignedDate,
          startDate: work.expectedStartDate,
          deadline: work.deadline,
          contractAmount: amount,
          amountPaid: 0,
          amountDue: amount,
          status: 'Not Started',
          completionPercentage: 0,
        })
        .returning();

      await db.insert(projectMilestones).values([
        {
          projectId: proj.id,
          title: 'Kickoff & Site Mobilization',
          description: 'Initial safety inspection, mobilization, and schedule sign-off.',
          startDate: work.expectedStartDate,
          expectedDate: work.expectedStartDate,
          targetPercentage: 25,
          status: 'Not Started',
        },
        {
          projectId: proj.id,
          title: 'Core Execution Phase',
          description: 'Primary deliverables execution against technical scope.',
          startDate: work.expectedStartDate,
          expectedDate: work.deadline,
          targetPercentage: 75,
          status: 'Not Started',
        },
        {
          projectId: proj.id,
          title: 'Final QA & Handover',
          description: 'Completion inspection, proof upload, and final client sign-off.',
          startDate: work.deadline,
          expectedDate: work.deadline,
          targetPercentage: 100,
          status: 'Not Started',
        },
      ]);

      const contractCode = `CTR-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
      const [ctr] = await db
        .insert(contracts)
        .values({
          contractCode,
          projectId: proj.id,
          companyId,
          vendorId: vendor.id,
          title: work.title,
          startDate: assignedDate,
          endDate: work.deadline,
          totalAmount: amount,
          amountPaid: 0,
          amountDue: amount,
          status: 'Active',
          documentName: `MSA_${proj.projectCode}_${vendor.vendorCode}.pdf`,
          termsSummary: `Standard VendorPulse Master Service Agreement for ${work.title}.`,
        })
        .returning();

      await db.insert(payments).values({
        projectId: proj.id,
        contractId: ctr.id,
        companyId,
        vendorId: vendor.id,
        totalAmount: amount,
        amountPaid: 0,
        amountDue: amount,
        paymentStatus: 'Pending',
      });

      if (vendor.userId) {
        await createNotification({
          recipientUserId: vendor.userId,
          recipientRole: 'VENDOR',
          type: 'PROJECT_ASSIGNED',
          title: 'New Project Assigned',
          message: `You have been assigned "${work.title}" (${proj.projectCode}) with a contract value of $${amount.toLocaleString()}.`,
          relatedEntityType: 'PROJECT',
          relatedEntityId: proj.id,
        });
      }

      createdProjects.push(proj);
    }

    await db
      .update(workOpportunities)
      .set({ status: 'Assigned', updatedAt: new Date() })
      .where(eq(workOpportunities.id, work.id));

    await syncContractsAndExpiryReminders({ companyId });
    res.status(201).json({ assignedProjects: createdProjects });
  } catch (error) {
    console.error('Assign work error:', error);
    res.status(500).json({ error: 'Failed to assign work.' });
  }
});

// 4. Vendor Applications
companyRouter.get('/applications', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const apps = await db
      .select()
      .from(workApplications)
      .where(eq(workApplications.companyId, companyId))
      .orderBy(desc(workApplications.createdAt));

    if (apps.length === 0) {
      res.json({ applications: [] });
      return;
    }

    const workIds = [...new Set(apps.map((a) => a.workId))];
    const vendorIds = [...new Set(apps.map((a) => a.vendorId))];

    const [works, vendorRows] = await Promise.all([
      db.select().from(workOpportunities).where(inArray(workOpportunities.id, workIds)),
      db.select().from(vendors).where(inArray(vendors.id, vendorIds)),
    ]);

    const workMap = new Map(works.map((w) => [w.id, w]));
    const vendorMap = new Map(vendorRows.map((v) => [v.id, v]));

    const enriched = apps.map((a) => ({
      ...a,
      work: workMap.get(a.workId),
      vendor: vendorMap.get(a.vendorId),
    }));

    res.json({ applications: enriched });
  } catch (error) {
    console.error('Get applications error:', error);
    res.status(500).json({ error: 'Failed to load vendor applications.' });
  }
});

companyRouter.post('/applications/:id/decide', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const appId = Number(req.params['id']);
    const { decision } = req.body ?? {}; // 'ACCEPT' | 'REJECT'

    if (decision !== 'ACCEPT' && decision !== 'REJECT') {
      res.status(400).json({ error: 'Decision must be ACCEPT or REJECT.' });
      return;
    }

    const [application] = await db
      .select()
      .from(workApplications)
      .where(and(eq(workApplications.id, appId), eq(workApplications.companyId, companyId)))
      .limit(1);

    if (!application) {
      res.status(404).json({ error: 'Application not found.' });
      return;
    }

    if (application.status !== 'Pending') {
      res.status(400).json({ error: 'Application has already been processed.' });
      return;
    }

    const [work] = await db
      .select()
      .from(workOpportunities)
      .where(eq(workOpportunities.id, application.workId))
      .limit(1);

    const [vendor] = await db
      .select()
      .from(vendors)
      .where(eq(vendors.id, application.vendorId))
      .limit(1);

    if (!work || !vendor) {
      res.status(404).json({ error: 'Related work or vendor record missing.' });
      return;
    }

    if (decision === 'REJECT') {
      await db
        .update(workApplications)
        .set({ status: 'Rejected', updatedAt: new Date() })
        .where(eq(workApplications.id, appId));

      if (vendor.userId) {
        await createNotification({
          recipientUserId: vendor.userId,
          recipientRole: 'VENDOR',
          type: 'APPLICATION_REJECTED',
          title: 'Application Not Selected',
          message: `Your application for "${work.title}" was declined by the company.`,
          relatedEntityType: 'WORK',
          relatedEntityId: work.id,
        });
      }

      res.json({ status: 'Rejected' });
      return;
    }

    // ACCEPT -> Create Project, Milestones, Contract, Payment Ledger, Notification
    await db
      .update(workApplications)
      .set({ status: 'Accepted', updatedAt: new Date() })
      .where(eq(workApplications.id, appId));

    const projectCode = `PRJ-${Math.floor(1000 + Math.random() * 9000)}`;
    const assignedDate = todayISO();
    const contractAmount = application.proposedBudget || work.budget;

    const [project] = await db
      .insert(projects)
      .values({
        projectCode,
        workId: work.id,
        companyId,
        vendorId: vendor.id,
        projectName: work.title,
        description: work.description,
        assignedDate,
        startDate: work.expectedStartDate,
        deadline: work.deadline,
        contractAmount,
        amountPaid: 0,
        amountDue: contractAmount,
        status: 'Not Started',
        completionPercentage: 0,
      })
      .returning();

    await db.insert(projectMilestones).values([
      {
        projectId: project.id,
        title: 'Kickoff & Mobilization',
        description: 'Resource staging, site access clearance, and baseline plan.',
        startDate: work.expectedStartDate,
        expectedDate: addDaysISO(new Date(`${work.expectedStartDate}T00:00:00Z`), 5),
        targetPercentage: 25,
        status: 'Not Started',
      },
      {
        projectId: project.id,
        title: 'Primary Execution & Testing',
        description: 'Deliver core scope items per specifications.',
        startDate: work.expectedStartDate,
        expectedDate: work.deadline,
        targetPercentage: 75,
        status: 'Not Started',
      },
      {
        projectId: project.id,
        title: 'Completion & Documentation Handover',
        description: 'Final inspection and submission of proof documents.',
        startDate: work.deadline,
        expectedDate: work.deadline,
        targetPercentage: 100,
        status: 'Not Started',
      },
    ]);

    const contractCode = `CTR-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
    const [contract] = await db
      .insert(contracts)
      .values({
        contractCode,
        projectId: project.id,
        companyId,
        vendorId: vendor.id,
        title: work.title,
        startDate: assignedDate,
        endDate: work.deadline,
        totalAmount: contractAmount,
        amountPaid: 0,
        amountDue: contractAmount,
        status: 'Active',
        documentName: `MSA_${projectCode}_${vendor.vendorCode}.pdf`,
        termsSummary: `Executed upon acceptance of proposal (${application.estimatedDays} estimated days).`,
      })
      .returning();

    await db.insert(payments).values({
      projectId: project.id,
      contractId: contract.id,
      companyId,
      vendorId: vendor.id,
      totalAmount: contractAmount,
      amountPaid: 0,
      amountDue: contractAmount,
      paymentStatus: 'Pending',
    });

    // Check if required vendor slots are filled
    const acceptedApps = await db
      .select({ id: workApplications.id })
      .from(workApplications)
      .where(
        and(eq(workApplications.workId, work.id), eq(workApplications.status, 'Accepted')),
      );

    await db
      .update(workOpportunities)
      .set({
        status: acceptedApps.length >= work.vendorsRequired ? 'Assigned' : 'Applications Received',
        updatedAt: new Date(),
      })
      .where(eq(workOpportunities.id, work.id));

    if (vendor.userId) {
      await createNotification({
        recipientUserId: vendor.userId,
        recipientRole: 'VENDOR',
        type: 'APPLICATION_ACCEPTED',
        title: 'Application Accepted & Project Assigned',
        message: `Congratulations! Your proposal for "${work.title}" (${project.projectCode}) was accepted. A contract (${contract.contractCode}) has been issued.`,
        relatedEntityType: 'PROJECT',
        relatedEntityId: project.id,
      });
    }

    await syncContractsAndExpiryReminders({ companyId });
    res.status(201).json({ status: 'Accepted', project, contract });
  } catch (error) {
    console.error('Decide application error:', error);
    res.status(500).json({ error: 'Failed to process application decision.' });
  }
});

// 5. Assigned Projects & Task Tracking
companyRouter.get('/projects', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const projectRows = await db
      .select()
      .from(projects)
      .where(eq(projects.companyId, companyId))
      .orderBy(desc(projects.createdAt));

    if (projectRows.length === 0) {
      res.json({ projects: [] });
      return;
    }

    const vendorIds = [...new Set(projectRows.map((p) => p.vendorId))];
    const projectIds = projectRows.map((p) => p.id);

    const [vendorRows, milestoneRows, logRows, reviewRows] = await Promise.all([
      db.select().from(vendors).where(inArray(vendors.id, vendorIds)),
      db.select().from(projectMilestones).where(inArray(projectMilestones.projectId, projectIds)),
      db
        .select()
        .from(projectProgressLogs)
        .where(inArray(projectProgressLogs.projectId, projectIds))
        .orderBy(desc(projectProgressLogs.createdAt)),
      db.select().from(reviews).where(inArray(reviews.projectId, projectIds)),
    ]);

    const vendorMap = new Map(vendorRows.map((v) => [v.id, v]));

    const enriched = projectRows.map((p) => ({
      ...p,
      vendor: vendorMap.get(p.vendorId),
      milestones: milestoneRows.filter((m) => m.projectId === p.id),
      progressLogs: logRows.filter((l) => l.projectId === p.id),
      hasCompanyReview: reviewRows.some(
        (r) => r.projectId === p.id && r.reviewerRole === 'COMPANY',
      ),
      hasVendorReview: reviewRows.some(
        (r) => r.projectId === p.id && r.reviewerRole === 'VENDOR',
      ),
    }));

    res.json({ projects: enriched });
  } catch (error) {
    console.error('Get company projects error:', error);
    res.status(500).json({ error: 'Failed to load projects.' });
  }
});

companyRouter.post('/projects/:id/review-submission', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const projectId = Number(req.params['id']);
    const { decision, feedback } = req.body ?? {}; // 'APPROVE' | 'REQUEST_CORRECTIONS'

    if (decision !== 'APPROVE' && decision !== 'REQUEST_CORRECTIONS') {
      res.status(400).json({ error: 'Invalid review decision.' });
      return;
    }

    const [project] = await db
      .select()
      .from(projects)
      .where(and(eq(projects.id, projectId), eq(projects.companyId, companyId)))
      .limit(1);

    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }

    const [vendor] = await db
      .select()
      .from(vendors)
      .where(eq(vendors.id, project.vendorId))
      .limit(1);
    const [company] = await db
      .select()
      .from(companies)
      .where(eq(companies.id, companyId))
      .limit(1);

    if (decision === 'APPROVE') {
      const completionDate = todayISO();
      await db
        .update(projects)
        .set({
          status: 'Completed',
          completionPercentage: 100,
          actualCompletionDate: completionDate,
          reviewFeedback: String(feedback || 'Approved and verified.').trim(),
          updatedAt: new Date(),
        })
        .where(eq(projects.id, projectId));

      await db
        .update(projectMilestones)
        .set({ status: 'Completed', actualDate: completionDate, updatedAt: new Date() })
        .where(eq(projectMilestones.projectId, projectId));

      if (project.workId) {
        await db
          .update(workOpportunities)
          .set({ status: 'Completed', updatedAt: new Date() })
          .where(eq(workOpportunities.id, project.workId));
      }

      await db
        .update(contracts)
        .set({ status: 'Completed', updatedAt: new Date() })
        .where(and(eq(contracts.projectId, projectId), eq(contracts.companyId, companyId)));

      await db.insert(projectProgressLogs).values({
        projectId,
        updatedByRole: 'COMPANY',
        updatedByName: company?.companyName || 'Company Admin',
        percentage: 100,
        status: 'Completed',
        note: String(feedback || 'Completion submission approved by company.').trim(),
      });

      if (vendor?.userId) {
        await createNotification({
          recipientUserId: vendor.userId,
          recipientRole: 'VENDOR',
          type: 'PROJECT_APPROVED',
          title: 'Project Completion Approved',
          message: `"${project.projectName}" has been approved and marked Completed. You can now submit a review.`,
          relatedEntityType: 'PROJECT',
          relatedEntityId: projectId,
        });
      }
    } else {
      await db
        .update(projects)
        .set({
          status: 'In Progress',
          completionPercentage: 75,
          reviewFeedback: String(feedback || 'Corrections requested before sign-off.').trim(),
          updatedAt: new Date(),
        })
        .where(eq(projects.id, projectId));

      await db.insert(projectProgressLogs).values({
        projectId,
        updatedByRole: 'COMPANY',
        updatedByName: company?.companyName || 'Company Admin',
        percentage: 75,
        status: 'In Progress',
        note: `Corrections requested: ${String(feedback || 'Please review deliverables.').trim()}`,
      });

      if (vendor?.userId) {
        await createNotification({
          recipientUserId: vendor.userId,
          recipientRole: 'VENDOR',
          type: 'CORRECTIONS_REQUESTED',
          title: 'Project Corrections Requested',
          message: `Changes were requested on "${project.projectName}": ${String(feedback || 'See project notes.')}`,
          relatedEntityType: 'PROJECT',
          relatedEntityId: projectId,
        });
      }
    }

    await recalculateVendorRisk(project.vendorId, companyId);
    const [updated] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
    res.json({ project: updated });
  } catch (error) {
    console.error('Review submission error:', error);
    res.status(500).json({ error: 'Failed to review project submission.' });
  }
});

companyRouter.post('/projects/:id/milestones', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const projectId = Number(req.params['id']);
    const { title, description, startDate, expectedDate, targetPercentage } = req.body ?? {};

    const [project] = await db
      .select()
      .from(projects)
      .where(and(eq(projects.id, projectId), eq(projects.companyId, companyId)))
      .limit(1);

    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }

    if (!title || !description || !startDate || !expectedDate) {
      res.status(400).json({ error: 'All milestone fields are required.' });
      return;
    }

    const [created] = await db
      .insert(projectMilestones)
      .values({
        projectId,
        title: String(title).trim(),
        description: String(description).trim(),
        startDate: String(startDate),
        expectedDate: String(expectedDate),
        targetPercentage: Number(targetPercentage || 50),
        status: 'Not Started',
      })
      .returning();

    res.status(201).json({ milestone: created });
  } catch (error) {
    console.error('Add milestone error:', error);
    res.status(500).json({ error: 'Failed to create milestone.' });
  }
});

// 6. Contracts Management
companyRouter.get('/contracts', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const list = await syncContractsAndExpiryReminders({ companyId });
    res.json({ contracts: list });
  } catch (error) {
    console.error('Get company contracts error:', error);
    res.status(500).json({ error: 'Failed to load contracts.' });
  }
});

companyRouter.post('/contracts', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const { projectId, title, startDate, endDate, totalAmount, documentName, termsSummary } =
      req.body ?? {};

    const [project] = await db
      .select()
      .from(projects)
      .where(and(eq(projects.id, Number(projectId)), eq(projects.companyId, companyId)))
      .limit(1);

    if (!project) {
      res.status(404).json({ error: 'Selected project not found.' });
      return;
    }

    const numericTotal = Number(totalAmount || project.contractAmount);
    const amountDue = Math.max(0, Number((numericTotal - project.amountPaid).toFixed(2)));
    const contractCode = `CTR-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;

    const [created] = await db
      .insert(contracts)
      .values({
        contractCode,
        projectId: project.id,
        companyId,
        vendorId: project.vendorId,
        title: String(title || project.projectName).trim(),
        startDate: String(startDate || project.startDate),
        endDate: String(endDate || project.deadline),
        totalAmount: numericTotal,
        amountPaid: project.amountPaid,
        amountDue,
        status: 'Active',
        documentName: String(documentName || 'Service_Contract.pdf').trim(),
        termsSummary: String(termsSummary || '').trim(),
      })
      .returning();

    await syncContractsAndExpiryReminders({ companyId });
    res.status(201).json({ contract: created });
  } catch (error) {
    console.error('Create contract error:', error);
    res.status(500).json({ error: 'Failed to create contract.' });
  }
});

companyRouter.put('/contracts/:id', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const contractId = Number(req.params['id']);
    const [existing] = await db
      .select()
      .from(contracts)
      .where(and(eq(contracts.id, contractId), eq(contracts.companyId, companyId)))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: 'Contract not found.' });
      return;
    }

    const body = req.body ?? {};
    const totalAmount =
      body.totalAmount !== undefined ? Number(body.totalAmount) : existing.totalAmount;
    const amountDue = Math.max(0, Number((totalAmount - existing.amountPaid).toFixed(2)));

    await db
      .update(contracts)
      .set({
        title: body.title ?? existing.title,
        startDate: body.startDate ?? existing.startDate,
        endDate: body.endDate ?? existing.endDate,
        totalAmount,
        amountDue,
        documentName: body.documentName ?? existing.documentName,
        termsSummary: body.termsSummary ?? existing.termsSummary,
        status: body.status ?? existing.status,
        updatedAt: new Date(),
      })
      .where(eq(contracts.id, contractId));

    const updatedList = await syncContractsAndExpiryReminders({ companyId });
    const updated = updatedList.find((c) => c.id === contractId);
    res.json({ contract: updated });
  } catch (error) {
    console.error('Update contract error:', error);
    res.status(500).json({ error: 'Failed to update contract.' });
  }
});

companyRouter.post('/contracts/:id/terminate', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const contractId = Number(req.params['id']);
    const [existing] = await db
      .select()
      .from(contracts)
      .where(and(eq(contracts.id, contractId), eq(contracts.companyId, companyId)))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: 'Contract not found.' });
      return;
    }

    const [updated] = await db
      .update(contracts)
      .set({ status: 'Terminated', updatedAt: new Date() })
      .where(eq(contracts.id, contractId))
      .returning();

    const [vendor] = await db
      .select()
      .from(vendors)
      .where(eq(vendors.id, existing.vendorId))
      .limit(1);

    if (vendor?.userId) {
      await createNotification({
        recipientUserId: vendor.userId,
        recipientRole: 'VENDOR',
        type: 'CONTRACT_TERMINATED',
        title: 'Contract Terminated',
        message: `Contract ${existing.contractCode} (${existing.title}) has been terminated by the company.`,
        relatedEntityType: 'CONTRACT',
        relatedEntityId: contractId,
      });
    }

    res.json({ contract: updated });
  } catch (error) {
    console.error('Terminate contract error:', error);
    res.status(500).json({ error: 'Failed to terminate contract.' });
  }
});

// 7. Payment Management
companyRouter.get('/payments', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const paymentRows = await db
      .select()
      .from(payments)
      .where(eq(payments.companyId, companyId))
      .orderBy(desc(payments.updatedAt));

    if (paymentRows.length === 0) {
      res.json({ payments: [], history: [] });
      return;
    }

    const projectIds = [...new Set(paymentRows.map((p) => p.projectId))];
    const vendorIds = [...new Set(paymentRows.map((p) => p.vendorId))];

    const [projectRows, vendorRows, historyRows] = await Promise.all([
      db.select().from(projects).where(inArray(projects.id, projectIds)),
      db.select().from(vendors).where(inArray(vendors.id, vendorIds)),
      db
        .select()
        .from(paymentHistory)
        .where(eq(paymentHistory.companyId, companyId))
        .orderBy(desc(paymentHistory.createdAt)),
    ]);

    const projMap = new Map(projectRows.map((p) => [p.id, p]));
    const vendorMap = new Map(vendorRows.map((v) => [v.id, v]));

    const enrichedPayments = paymentRows.map((p) => ({
      ...p,
      projectName: projMap.get(p.projectId)?.projectName ?? 'Project',
      projectCode: projMap.get(p.projectId)?.projectCode ?? '',
      vendorName: vendorMap.get(p.vendorId)?.vendorName ?? 'Vendor',
    }));

    const enrichedHistory = historyRows.map((h) => ({
      ...h,
      projectName: projMap.get(h.projectId)?.projectName ?? 'Project',
      vendorName: vendorMap.get(h.vendorId)?.vendorName ?? 'Vendor',
    }));

    res.json({ payments: enrichedPayments, history: enrichedHistory });
  } catch (error) {
    console.error('Get payments error:', error);
    res.status(500).json({ error: 'Failed to load payment records.' });
  }
});

companyRouter.post('/payments/:projectId/record', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const projectId = Number(req.params['projectId']);
    const { amount, paymentDate, paymentMethod, transactionReference, notes } = req.body ?? {};

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0 || !paymentMethod || !transactionReference) {
      res.status(400).json({ error: 'Valid amount, payment method, and reference are required.' });
      return;
    }

    const [payment] = await db
      .select()
      .from(payments)
      .where(and(eq(payments.projectId, projectId), eq(payments.companyId, companyId)))
      .limit(1);

    if (!payment) {
      res.status(404).json({ error: 'Payment ledger not found for this project.' });
      return;
    }

    if (numericAmount > payment.amountDue + 0.01) {
      res.status(400).json({
        error: `Payment amount ($${numericAmount.toLocaleString()}) exceeds amount due ($${payment.amountDue.toLocaleString()}).`,
      });
      return;
    }

    const newPaid = Number((payment.amountPaid + numericAmount).toFixed(2));
    const newDue = Math.max(0, Number((payment.totalAmount - newPaid).toFixed(2)));
    const newStatus = newDue <= 0 ? 'Fully Paid' : 'Partially Paid';
    const effectiveDate = String(paymentDate || todayISO());

    const [updatedPayment] = await db
      .update(payments)
      .set({
        amountPaid: newPaid,
        amountDue: newDue,
        paymentStatus: newStatus,
        lastPaymentDate: effectiveDate,
        updatedAt: new Date(),
      })
      .where(eq(payments.id, payment.id))
      .returning();

    await db
      .update(projects)
      .set({ amountPaid: newPaid, amountDue: newDue, updatedAt: new Date() })
      .where(eq(projects.id, projectId));

    await db
      .update(contracts)
      .set({ amountPaid: newPaid, amountDue: newDue, updatedAt: new Date() })
      .where(and(eq(contracts.projectId, projectId), eq(contracts.companyId, companyId)));

    const [historyEntry] = await db
      .insert(paymentHistory)
      .values({
        paymentId: payment.id,
        projectId,
        companyId,
        vendorId: payment.vendorId,
        amount: numericAmount,
        paymentDate: effectiveDate,
        paymentMethod: String(paymentMethod).trim(),
        transactionReference: String(transactionReference).trim(),
        notes: String(notes || '').trim(),
      })
      .returning();

    const [proj] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
    const [vendor] = await db
      .select()
      .from(vendors)
      .where(eq(vendors.id, payment.vendorId))
      .limit(1);

    if (vendor?.userId) {
      await createNotification({
        recipientUserId: vendor.userId,
        recipientRole: 'VENDOR',
        type: 'PAYMENT_RECORDED',
        title: 'Payment Recorded',
        message: `A payment of $${numericAmount.toLocaleString()} (${transactionReference}) was recorded for "${proj?.projectName ?? 'Project'}". Remaining due: $${newDue.toLocaleString()}.`,
        relatedEntityType: 'PAYMENT',
        relatedEntityId: payment.id,
      });
    }

    res.status(201).json({ payment: updatedPayment, historyEntry });
  } catch (error) {
    console.error('Record payment error:', error);
    res.status(500).json({ error: 'Failed to record payment.' });
  }
});

// 8. Two-Way Reviews (Company Side)
companyRouter.get('/reviews', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const [allReviews, companyProjects, vendorRows] = await Promise.all([
      db
        .select()
        .from(reviews)
        .where(eq(reviews.companyId, companyId))
        .orderBy(desc(reviews.createdAt)),
      db.select().from(projects).where(eq(projects.companyId, companyId)),
      db.select().from(vendors),
    ]);

    const projMap = new Map(companyProjects.map((p) => [p.id, p]));
    const vendorMap = new Map(vendorRows.map((v) => [v.id, v]));

    const completedProjectsEligible = companyProjects
      .filter((p) => p.status === 'Completed')
      .map((p) => ({
        ...p,
        vendorName: vendorMap.get(p.vendorId)?.vendorName ?? 'Vendor',
        alreadyReviewed: allReviews.some(
          (r) => r.projectId === p.id && r.reviewerRole === 'COMPANY',
        ),
      }));

    const statusOrder: Record<string, number> = {
      'Under Review': 0,
      'In Progress': 1,
      Delayed: 2,
      'Not Started': 3,
    };

    const upcomingProjects = companyProjects
      .filter((p) => p.status !== 'Completed')
      .sort((a, b) => (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9))
      .map((p) => ({
        id: p.id,
        projectCode: p.projectCode,
        projectName: p.projectName,
        status: p.status,
        completionPercentage: p.completionPercentage,
        vendorName: vendorMap.get(p.vendorId)?.vendorName ?? 'Vendor',
      }));

    res.json({
      reviews: allReviews.map((r) => ({
        ...r,
        projectName: projMap.get(r.projectId)?.projectName ?? 'Project',
        vendorName: vendorMap.get(r.vendorId)?.vendorName ?? 'Vendor',
      })),
      eligibleProjects: completedProjectsEligible,
      upcomingProjects,
    });
  } catch (error) {
    console.error('Get company reviews error:', error);
    res.status(500).json({ error: 'Failed to load reviews.' });
  }
});

companyRouter.post('/reviews', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const userId = req.auth!.userId;
    const {
      projectId,
      workQuality,
      timeliness,
      communication,
      professionalism,
      feedback,
    } = req.body ?? {};

    const pid = Number(projectId);
    const m1 = Number(workQuality);
    const m2 = Number(timeliness);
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
      .where(and(eq(projects.id, pid), eq(projects.companyId, companyId)))
      .limit(1);

    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    if (project.status !== 'Completed') {
      res.status(400).json({ error: 'Reviews can only be submitted after project completion.' });
      return;
    }

    const existing = await db
      .select({ id: reviews.id })
      .from(reviews)
      .where(and(eq(reviews.projectId, pid), eq(reviews.reviewerRole, 'COMPANY')))
      .limit(1);

    if (existing.length > 0) {
      res.status(409).json({ error: 'You have already reviewed this completed project.' });
      return;
    }

    const overallRating = Number(((m1 + m2 + m3 + m4) / 4).toFixed(2));
    const [created] = await db
      .insert(reviews)
      .values({
        projectId: pid,
        companyId,
        vendorId: project.vendorId,
        reviewerRole: 'COMPANY',
        reviewerUserId: userId,
        metricOneLabel: 'Work Quality',
        metricOneRating: m1,
        metricTwoLabel: 'Timeliness',
        metricTwoRating: m2,
        metricThreeRating: m3,
        metricFourRating: m4,
        overallRating,
        feedback: String(feedback).trim(),
        reviewDate: todayISO(),
      })
      .returning();

    await recalculateEntityRatings(project.vendorId, companyId);
    await recalculateVendorRisk(project.vendorId, companyId);

    const [vendor] = await db
      .select()
      .from(vendors)
      .where(eq(vendors.id, project.vendorId))
      .limit(1);

    if (vendor?.userId) {
      await createNotification({
        recipientUserId: vendor.userId,
        recipientRole: 'VENDOR',
        type: 'REVIEW_RECEIVED',
        title: 'New Performance Review Received',
        message: `You received a ${overallRating}/5.0 rating for "${project.projectName}".`,
        relatedEntityType: 'PROJECT',
        relatedEntityId: pid,
      });
    }

    res.status(201).json({ review: created });
  } catch (error) {
    console.error('Submit company review error:', error);
    res.status(500).json({ error: 'Failed to submit review.' });
  }
});

// 9. Risk Assessment, Incidents, Compliance Documents
companyRouter.get('/risk', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const associatedIds = await getCompanyAssociatedVendorIds(companyId);
    const weights = await getCompanyRiskWeights(companyId);

    if (associatedIds.length === 0) {
      res.json({ assessments: [], incidents: [], documents: [], weights });
      return;
    }

    const [vendorRows, incidentRows, docRows] = await Promise.all([
      db.select().from(vendors).where(inArray(vendors.id, associatedIds)),
      db
        .select()
        .from(incidents)
        .where(eq(incidents.companyId, companyId))
        .orderBy(desc(incidents.reportedAt)),
      db.select().from(documents).where(inArray(documents.vendorId, associatedIds)),
    ]);

    const assessments = [];
    for (const v of vendorRows) {
      let latest = await getLatestRiskAssessment(v.id);
      if (!latest) {
        latest = await recalculateVendorRisk(v.id, companyId);
      }
      assessments.push({
        vendor: v,
        assessment: latest,
      });
    }

    const vendorMap = new Map(vendorRows.map((v) => [v.id, v]));

    res.json({
      assessments,
      incidents: incidentRows.map((i) => ({
        ...i,
        vendorName: vendorMap.get(i.vendorId)?.vendorName ?? 'Vendor',
      })),
      documents: docRows.map((d) => ({
        ...d,
        vendorName: vendorMap.get(d.vendorId)?.vendorName ?? 'Vendor',
        daysRemaining: diffDaysFromToday(d.expiryDate),
      })),
      weights,
    });
  } catch (error) {
    console.error('Get risk assessment error:', error);
    res.status(500).json({ error: 'Failed to load risk assessment data.' });
  }
});

companyRouter.post('/risk/:vendorId/recalculate', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const vendorId = Number(req.params['vendorId']);
    const assessment = await recalculateVendorRisk(vendorId, companyId);
    res.json({ assessment });
  } catch (error) {
    console.error('Recalculate risk error:', error);
    res.status(500).json({ error: 'Failed to recalculate risk.' });
  }
});

companyRouter.post('/incidents', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const { vendorId, projectId, severity, title, description } = req.body ?? {};
    const vid = Number(vendorId);
    if (!Number.isFinite(vid) || !title || !description) {
      res.status(400).json({ error: 'Vendor, title, and description are required.' });
      return;
    }

    const [created] = await db
      .insert(incidents)
      .values({
        vendorId: vid,
        companyId,
        projectId: projectId ? Number(projectId) : null,
        severity: severity || 'Medium',
        title: String(title).trim(),
        description: String(description).trim(),
        status: 'Open',
        reportedAt: todayISO(),
      })
      .returning();

    await recalculateVendorRisk(vid, companyId);

    const [vendor] = await db.select().from(vendors).where(eq(vendors.id, vid)).limit(1);
    if (vendor?.userId) {
      await createNotification({
        recipientUserId: vendor.userId,
        recipientRole: 'VENDOR',
        type: 'INCIDENT_REPORTED',
        title: 'Incident Logged on Your Account',
        message: `${severity || 'Medium'} incident "${created.title}" has been logged.`,
        relatedEntityType: 'INCIDENT',
        relatedEntityId: created.id,
      });
    }

    res.status(201).json({ incident: created });
  } catch (error) {
    console.error('Create incident error:', error);
    res.status(500).json({ error: 'Failed to log incident.' });
  }
});

companyRouter.put('/incidents/:id/resolve', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const incidentId = Number(req.params['id']);
    const [existing] = await db
      .select()
      .from(incidents)
      .where(and(eq(incidents.id, incidentId), eq(incidents.companyId, companyId)))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: 'Incident not found.' });
      return;
    }

    const [updated] = await db
      .update(incidents)
      .set({ status: 'Resolved', resolvedAt: todayISO() })
      .where(eq(incidents.id, incidentId))
      .returning();

    await recalculateVendorRisk(existing.vendorId, companyId);
    res.json({ incident: updated });
  } catch (error) {
    console.error('Resolve incident error:', error);
    res.status(500).json({ error: 'Failed to resolve incident.' });
  }
});

companyRouter.post('/documents', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const { vendorId, documentType, title, fileName, expiryDate } = req.body ?? {};
    const vid = Number(vendorId);
    if (!Number.isFinite(vid) || !documentType || !title || !expiryDate) {
      res.status(400).json({ error: 'Vendor, type, title, and expiry date are required.' });
      return;
    }

    const daysLeft = diffDaysFromToday(String(expiryDate));
    const status = daysLeft < 0 ? 'Expired' : daysLeft <= 14 ? 'Expiring Soon' : 'Valid';

    const [created] = await db
      .insert(documents)
      .values({
        vendorId: vid,
        companyId,
        documentType: String(documentType),
        title: String(title).trim(),
        fileName: String(fileName || `${title}.pdf`).trim(),
        expiryDate: String(expiryDate),
        status,
      })
      .returning();

    await recalculateVendorRisk(vid, companyId);
    res.status(201).json({ document: created });
  } catch (error) {
    console.error('Create document error:', error);
    res.status(500).json({ error: 'Failed to add compliance document.' });
  }
});

// 10. Notifications
companyRouter.get('/notifications', async (req: AuthRequest, res) => {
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
    console.error('Get company notifications error:', error);
    res.status(500).json({ error: 'Failed to load notifications.' });
  }
});

companyRouter.put('/notifications/:id/read', async (req: AuthRequest, res) => {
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

companyRouter.put('/notifications/read-all', async (req: AuthRequest, res) => {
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

// 11. Company Settings (Profile & Configurable Risk Scoring Weights)
companyRouter.get('/settings', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const [company] = await db
      .select()
      .from(companies)
      .where(eq(companies.id, companyId))
      .limit(1);
    const weights = await getCompanyRiskWeights(companyId);
    res.json({ company, settings: weights });
  } catch (error) {
    console.error('Get company settings error:', error);
    res.status(500).json({ error: 'Failed to load settings.' });
  }
});

companyRouter.put('/settings', async (req: AuthRequest, res) => {
  try {
    const companyId = req.auth!.companyId!;
    const {
      companyName,
      ownerName,
      phone,
      address,
      industry,
      weightDelayedProject,
      weightMissedDeadline,
      weightLowRating,
      weightExpiredDoc,
      weightIncident,
      weightIncompleteProject,
      expiryReminderDays,
    } = req.body ?? {};

    if (companyName || ownerName || phone || address || industry) {
      const [existing] = await db
        .select()
        .from(companies)
        .where(eq(companies.id, companyId))
        .limit(1);
      if (existing) {
        await db
          .update(companies)
          .set({
            companyName: companyName ?? existing.companyName,
            ownerName: ownerName ?? existing.ownerName,
            phone: phone ?? existing.phone,
            address: address ?? existing.address,
            industry: industry ?? existing.industry,
          })
          .where(eq(companies.id, companyId));
      }
    }

    const [existingSettings] = await db
      .select()
      .from(companySettings)
      .where(eq(companySettings.companyId, companyId))
      .limit(1);

    const payload = {
      weightDelayedProject: Number(
        weightDelayedProject ?? existingSettings?.weightDelayedProject ?? 18,
      ),
      weightMissedDeadline: Number(
        weightMissedDeadline ?? existingSettings?.weightMissedDeadline ?? 16,
      ),
      weightLowRating: Number(weightLowRating ?? existingSettings?.weightLowRating ?? 20),
      weightExpiredDoc: Number(weightExpiredDoc ?? existingSettings?.weightExpiredDoc ?? 15),
      weightIncident: Number(weightIncident ?? existingSettings?.weightIncident ?? 15),
      weightIncompleteProject: Number(
        weightIncompleteProject ?? existingSettings?.weightIncompleteProject ?? 12,
      ),
      expiryReminderDays: Number(
        expiryReminderDays ?? existingSettings?.expiryReminderDays ?? 7,
      ),
      updatedAt: new Date(),
    };

    if (existingSettings) {
      await db
        .update(companySettings)
        .set(payload)
        .where(eq(companySettings.companyId, companyId));
    } else {
      await db.insert(companySettings).values({ companyId, ...payload });
    }

    // Recalculate all associated vendors using updated risk weights
    const associatedIds = await getCompanyAssociatedVendorIds(companyId);
    for (const vid of associatedIds) {
      await recalculateVendorRisk(vid, companyId);
    }

    const [company] = await db
      .select()
      .from(companies)
      .where(eq(companies.id, companyId))
      .limit(1);
    res.json({ company, settings: payload });
  } catch (error) {
    console.error('Update company settings error:', error);
    res.status(500).json({ error: 'Failed to update settings.' });
  }
});
