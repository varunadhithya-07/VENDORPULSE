import { count, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  companies,
  companySettings,
  companyTieUps,
  companyVendorLinks,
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
  users,
  vendors,
  workApplications,
  workOpportunities,
} from '../db/schema.ts';
import { hashPassword } from './crypto.ts';
import {
  addDaysISO,
  recalculateEntityRatings,
  recalculateVendorRisk,
  syncContractsAndExpiryReminders,
  todayISO,
} from './domain.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    await runSeed();
    await ensurePartnerEcosystemSeeded();
  })().catch((err) => {
    seedPromise = null;
    throw err;
  });
  return seedPromise;
}

async function runSeed(): Promise<void> {
  const [{ value: existingCompanies }] = await db.select({ value: count() }).from(companies);
  if (Number(existingCompanies) > 0) {
    return;
  }

  const now = new Date();
  const demoPassHash = hashPassword('Demo@1234');

  // 1. Seed 2 Companies
  const [userComp1] = await db
    .insert(users)
    .values({
      email: 'apex@company.demo',
      passwordHash: demoPassHash,
      role: 'COMPANY',
      displayName: 'Apex Industrial Systems',
    })
    .returning();

  const [userComp2] = await db
    .insert(users)
    .values({
      email: 'meridian@company.demo',
      passwordHash: demoPassHash,
      role: 'COMPANY',
      displayName: 'Meridian Logistics Corp',
    })
    .returning();

  const [comp1] = await db
    .insert(companies)
    .values({
      userId: userComp1.id,
      companyName: 'Apex Industrial Systems',
      ownerName: 'Elena Vance',
      email: 'apex@company.demo',
      phone: '+1 (415) 890-2410',
      address: '450 Foundry Way, Suite 800, San Francisco, CA',
      industry: 'Industrial Manufacturing',
      averageRating: 4.8,
      reviewCount: 1,
    })
    .returning();

  const [comp2] = await db
    .insert(companies)
    .values({
      userId: userComp2.id,
      companyName: 'Meridian Logistics Corp',
      ownerName: 'Marcus Sterling',
      email: 'meridian@company.demo',
      phone: '+1 (312) 640-9180',
      address: '1200 Harbor Boulevard, Chicago, IL',
      industry: 'Supply Chain & Warehousing',
      averageRating: 4.5,
      reviewCount: 0,
    })
    .returning();

  await db.insert(companySettings).values([
    { companyId: comp1.id, expiryReminderDays: 7 },
    { companyId: comp2.id, expiryReminderDays: 7 },
  ]);

  // 2. Seed 5 Vendors
  const vendorDefs = [
    {
      email: 'volt@vendor.demo',
      vendorCode: 'VND-1001',
      vendorName: 'VoltEdge Electrical & Controls',
      contactPerson: 'David Chen',
      phone: '+1 (415) 332-7741',
      address: '890 Gridiron Ave, Oakland, CA',
      serviceCategory: 'Electrical Services',
      businessDescription:
        'Commercial switchgear, high-voltage preventive maintenance, automated power diagnostics, and LEED lighting retrofits.',
      addedByCompanyId: comp1.id,
      status: 'Active',
    },
    {
      email: 'stratos@vendor.demo',
      vendorCode: 'VND-1002',
      vendorName: 'Stratos Cloud & Security',
      contactPerson: 'Priya Nair',
      phone: '+1 (650) 419-8830',
      address: '210 Cyber Park, San Jose, CA',
      serviceCategory: 'IT & Cybersecurity',
      businessDescription:
        'SOC 2 compliance hardening, OT/IT network segmentation, zero-trust firewall deployment, and continuous vulnerability auditing.',
      addedByCompanyId: comp1.id,
      status: 'Active',
    },
    {
      email: 'ironclad@vendor.demo',
      vendorCode: 'VND-1003',
      vendorName: 'Ironclad HVAC & Mechanical',
      contactPerson: 'Robert Alvarez',
      phone: '+1 (510) 782-1904',
      address: '74 Industrial Parkway, Fremont, CA',
      serviceCategory: 'HVAC & Mechanical',
      businessDescription:
        'Cleanroom chiller maintenance, industrial air handling units, thermal recovery systems, and building automation.',
      addedByCompanyId: comp1.id,
      status: 'Active',
    },
    {
      email: 'vanguard@vendor.demo',
      vendorCode: 'VND-1004',
      vendorName: 'Vanguard Civil & Structural',
      contactPerson: 'Gregory Holt',
      phone: '+1 (925) 504-6620',
      address: '305 Quarry Road, Concord, CA',
      serviceCategory: 'Civil & Construction',
      businessDescription:
        'Structural slab reinforcement, loading dock resurfacing, seismic retrofitting, and industrial safety barriers.',
      addedByCompanyId: comp1.id,
      status: 'Under Review',
    },
    {
      email: 'precision@vendor.demo',
      vendorCode: 'VND-1005',
      vendorName: 'Precision Fleet & Logistics',
      contactPerson: 'Hannah Brooks',
      phone: '+1 (312) 901-4452',
      address: '550 Freight Terminal Rd, Joliet, IL',
      serviceCategory: 'Logistics & Transport',
      businessDescription:
        'Dedicated temperature-controlled freight, last-mile industrial equipment hauling, and yard orchestration.',
      addedByCompanyId: comp2.id,
      status: 'Active',
    },
  ];

  const seededVendors = [];
  for (const vd of vendorDefs) {
    const [u] = await db
      .insert(users)
      .values({
        email: vd.email,
        passwordHash: demoPassHash,
        role: 'VENDOR',
        displayName: vd.vendorName,
      })
      .returning();

    const [v] = await db
      .insert(vendors)
      .values({
        userId: u.id,
        addedByCompanyId: vd.addedByCompanyId,
        vendorCode: vd.vendorCode,
        vendorName: vd.vendorName,
        contactPerson: vd.contactPerson,
        email: vd.email,
        phone: vd.phone,
        address: vd.address,
        serviceCategory: vd.serviceCategory,
        businessDescription: vd.businessDescription,
        status: vd.status,
      })
      .returning();

    seededVendors.push({ ...v, user: u });
  }

  const [vVolt, vStratos, vIronclad, vVanguard, vPrecision] = seededVendors;

  // 3. Seed Work Opportunities
  const [work1, work2, work3, work4, work5, work6] = await db
    .insert(workOpportunities)
    .values([
      {
        companyId: comp1.id,
        workCode: 'WRK-2026-01',
        title: 'Plant B Main Switchgear Preventive Maintenance',
        description:
          'Annual thermal imaging, breaker calibration, arc-flash relay verification, and backup generator load bank testing for Building B.',
        serviceCategory: 'Electrical Services',
        requiredSkills: 'NFPA 70E, High-Voltage Switchgear, Thermal Diagnostics',
        location: 'San Francisco, CA — Plant B',
        budget: 24500,
        expectedStartDate: addDaysISO(now, 5),
        deadline: addDaysISO(now, 35),
        priority: 'High',
        vendorsRequired: 1,
        additionalRequirements: 'Valid OSHA-30 and high-voltage license required on site.',
        attachmentName: 'PlantB_Electrical_Specs.pdf',
        status: 'Applications Received',
      },
      {
        companyId: comp1.id,
        workCode: 'WRK-2026-02',
        title: 'Zero-Trust OT/IT Network Segmentation Audit',
        description:
          'Segment factory floor PLC networks from corporate ERP VLANs and deploy automated intrusion alerts.',
        serviceCategory: 'IT & Cybersecurity',
        requiredSkills: 'Cisco/Palo Alto Firewalls, IEC 62443, Penetration Testing',
        location: 'Remote + San Francisco HQ',
        budget: 38000,
        expectedStartDate: addDaysISO(now, 7),
        deadline: addDaysISO(now, 45),
        priority: 'Critical',
        vendorsRequired: 1,
        additionalRequirements: 'SOC 2 Type II attestation mandatory.',
        attachmentName: 'OT_Network_Topology_v3.pdf',
        status: 'Open',
      },
      {
        companyId: comp1.id,
        workCode: 'WRK-2026-03',
        title: 'Cleanroom Chiller & Air Handler Overhaul',
        description:
          'Replace variable frequency drives and recalibrate cleanroom HEPA pressure differentials across Zone 1–4.',
        serviceCategory: 'HVAC & Mechanical',
        requiredSkills: 'Chiller Controls, HEPA Balancing, ASHRAE Standards',
        location: 'San Francisco, CA — Cleanroom Wing',
        budget: 32000,
        expectedStartDate: addDaysISO(now, -25),
        deadline: addDaysISO(now, 15),
        priority: 'High',
        vendorsRequired: 1,
        additionalRequirements: 'Weekend shutdown window coordination required.',
        attachmentName: 'Chiller_Overhaul_SOW.pdf',
        status: 'In Progress',
      },
      {
        companyId: comp1.id,
        workCode: 'WRK-2026-04',
        title: 'Loading Bay 4 Seismic & Concrete Resurfacing',
        description:
          'Reinforce expansion joints, install heavy-duty bollards, and resurface 4,500 sq ft industrial bay.',
        serviceCategory: 'Civil & Construction',
        requiredSkills: 'Epoxy Resurfacing, Structural Steel, Seismic Anchoring',
        location: 'San Francisco, CA — Bay 4',
        budget: 45000,
        expectedStartDate: addDaysISO(now, -45),
        deadline: addDaysISO(now, -5),
        priority: 'High',
        vendorsRequired: 1,
        additionalRequirements: 'Must maintain adjacent bay clearance.',
        attachmentName: 'Bay4_Structural_Drawings.pdf',
        status: 'In Progress',
      },
      {
        companyId: comp1.id,
        workCode: 'WRK-2026-05',
        title: 'Headquarters LED Smart Metering Upgrade',
        description:
          'Install sub-panel smart energy meters and high-bay occupancy LED arrays across administrative floors.',
        serviceCategory: 'Electrical Services',
        requiredSkills: 'Smart Metering, BACnet Integration, Commercial Lighting',
        location: 'San Francisco, CA — HQ',
        budget: 18500,
        expectedStartDate: addDaysISO(now, -50),
        deadline: addDaysISO(now, -12),
        priority: 'Medium',
        vendorsRequired: 1,
        additionalRequirements: 'After-hours installation.',
        attachmentName: 'HQ_Metering_Plan.pdf',
        status: 'Completed',
      },
      {
        companyId: comp2.id,
        workCode: 'WRK-2026-06',
        title: 'Midwest Cold-Chain Dedicated Shuttle Route',
        description:
          'Daily refrigerated fleet shuttle between Joliet hub and regional distribution centers with live temperature logging.',
        serviceCategory: 'Logistics & Transport',
        requiredSkills: 'Cold-Chain DOT Compliance, ELD Telemetry, Reefer Maintenance',
        location: 'Chicago / Joliet, IL',
        budget: 29000,
        expectedStartDate: addDaysISO(now, -24),
        deadline: addDaysISO(now, 6),
        priority: 'Medium',
        vendorsRequired: 1,
        additionalRequirements: 'Continuous -18°C audit log export.',
        attachmentName: 'Midwest_Route_SLA.pdf',
        status: 'In Progress',
      },
    ])
    .returning();

  // 4. Seed Work Applications
  await db.insert(workApplications).values([
    {
      workId: work1.id,
      vendorId: vVolt.id,
      companyId: comp1.id,
      proposal:
        'Full NFPA 70E infrared thermography team available with certified Fluke calibration kits and zero-downtime transfer sequencing.',
      estimatedDays: 14,
      proposedBudget: 23800,
      status: 'Pending',
    },
    {
      workId: work3.id,
      vendorId: vIronclad.id,
      companyId: comp1.id,
      proposal: 'Two senior HVAC technicians assigned with spare VFD modules stocked locally.',
      estimatedDays: 35,
      proposedBudget: 32000,
      status: 'Accepted',
    },
    {
      workId: work4.id,
      vendorId: vVanguard.id,
      companyId: comp1.id,
      proposal: 'Rapid-cure industrial epoxy and structural steel crew ready for Bay 4.',
      estimatedDays: 30,
      proposedBudget: 45000,
      status: 'Accepted',
    },
    {
      workId: work5.id,
      vendorId: vVolt.id,
      companyId: comp1.id,
      proposal: 'Turnkey BACnet sub-metering and LED fixture replacement completed in 3 weekends.',
      estimatedDays: 28,
      proposedBudget: 18500,
      status: 'Accepted',
    },
    {
      workId: work6.id,
      vendorId: vPrecision.id,
      companyId: comp2.id,
      proposal: 'Three ThermoKing reefer units with automated telemetry feeds dedicated to Meridian.',
      estimatedDays: 30,
      proposedBudget: 29000,
      status: 'Accepted',
    },
  ]);

  // 5. Seed Assigned Projects
  const [proj1, proj2, proj3, proj4, proj5] = await db
    .insert(projects)
    .values([
      {
        projectCode: 'PRJ-501',
        workId: work3.id,
        companyId: comp1.id,
        vendorId: vIronclad.id,
        projectName: 'Cleanroom Chiller & Air Handler Overhaul',
        description:
          'VFD replacement and HEPA pressure balancing across Cleanroom Zones 1–4.',
        assignedDate: addDaysISO(now, -26),
        startDate: addDaysISO(now, -25),
        deadline: addDaysISO(now, 15),
        contractAmount: 32000,
        amountPaid: 16000,
        amountDue: 16000,
        status: 'In Progress',
        completionPercentage: 65,
      },
      {
        projectCode: 'PRJ-502',
        workId: work4.id,
        companyId: comp1.id,
        vendorId: vVanguard.id,
        projectName: 'Loading Bay 4 Seismic & Concrete Resurfacing',
        description:
          'Expansion joint reinforcement, bollard installation, and epoxy slab resurfacing.',
        assignedDate: addDaysISO(now, -46),
        startDate: addDaysISO(now, -45),
        deadline: addDaysISO(now, -5),
        contractAmount: 45000,
        amountPaid: 15000,
        amountDue: 30000,
        status: 'Delayed',
        completionPercentage: 45,
      },
      {
        projectCode: 'PRJ-503',
        workId: work5.id,
        companyId: comp1.id,
        vendorId: vVolt.id,
        projectName: 'Headquarters LED Smart Metering Upgrade',
        description:
          'BACnet smart meter installation and LED retrofit across all 4 admin floors.',
        assignedDate: addDaysISO(now, -52),
        startDate: addDaysISO(now, -50),
        deadline: addDaysISO(now, -12),
        actualCompletionDate: addDaysISO(now, -14),
        contractAmount: 18500,
        amountPaid: 18500,
        amountDue: 0,
        status: 'Completed',
        completionPercentage: 100,
        submissionNotes: 'All 24 smart sub-meters calibrated and feeding into BMS.',
        submissionProofName: 'HQ_Metering_Signoff_Report.pdf',
      },
      {
        projectCode: 'PRJ-504',
        workId: null,
        companyId: comp1.id,
        vendorId: vStratos.id,
        projectName: 'Cloud Backup Vault & Disaster Recovery Drill',
        description:
          'Immutable S3/cloud backup replication and full tabletop failover validation.',
        assignedDate: addDaysISO(now, -20),
        startDate: addDaysISO(now, -18),
        deadline: addDaysISO(now, 4),
        contractAmount: 21000,
        amountPaid: 10500,
        amountDue: 10500,
        status: 'Under Review',
        completionPercentage: 100,
        submissionNotes:
          'RPO verified under 15 minutes; failover drill logs uploaded for CISO approval.',
        submissionProofName: 'DR_Failover_Audit_Evidence.pdf',
      },
      {
        projectCode: 'PRJ-505',
        workId: work6.id,
        companyId: comp2.id,
        vendorId: vPrecision.id,
        projectName: 'Midwest Cold-Chain Dedicated Shuttle Route',
        description:
          'Refrigerated daily freight corridor between Joliet hub and regional distribution centers.',
        assignedDate: addDaysISO(now, -25),
        startDate: addDaysISO(now, -24),
        deadline: addDaysISO(now, 6),
        contractAmount: 29000,
        amountPaid: 14500,
        amountDue: 14500,
        status: 'In Progress',
        completionPercentage: 75,
      },
    ])
    .returning();

  // 6. Seed Milestones & Progress Logs
  await db.insert(projectMilestones).values([
    {
      projectId: proj1.id,
      title: 'Site Lockout & VFD Disassembly',
      description: 'De-energize chilled water pumps and extract legacy drives.',
      startDate: addDaysISO(now, -25),
      expectedDate: addDaysISO(now, -15),
      actualDate: addDaysISO(now, -15),
      targetPercentage: 25,
      status: 'Completed',
      proofDocument: 'Lockout_Tagout_Checklist.pdf',
    },
    {
      projectId: proj1.id,
      title: 'New VFD Commissioning & Controls Wiring',
      description: 'Install replacement drives and link Modbus telemetry.',
      startDate: addDaysISO(now, -14),
      expectedDate: addDaysISO(now, -2),
      actualDate: addDaysISO(now, -1),
      targetPercentage: 65,
      status: 'Completed',
      proofDocument: 'VFD_Commissioning_Sheet.pdf',
    },
    {
      projectId: proj1.id,
      title: 'Cleanroom HEPA Differential Balancing',
      description: 'Final airflow certification across Zones 1–4.',
      startDate: addDaysISO(now, 0),
      expectedDate: addDaysISO(now, 14),
      targetPercentage: 100,
      status: 'In Progress',
    },
    {
      projectId: proj2.id,
      title: 'Slab Grinding & Structural Joint Prep',
      description: 'Prepare concrete expansion joints in Bay 4.',
      startDate: addDaysISO(now, -45),
      expectedDate: addDaysISO(now, -28),
      actualDate: addDaysISO(now, -22),
      targetPercentage: 45,
      status: 'Completed',
    },
    {
      projectId: proj2.id,
      title: 'Epoxy Coat & Bollard Anchoring',
      description: 'Anchor seismic bollards and apply industrial topcoat.',
      startDate: addDaysISO(now, -20),
      expectedDate: addDaysISO(now, -6),
      targetPercentage: 100,
      status: 'Delayed',
    },
  ]);

  await db.insert(projectProgressLogs).values([
    {
      projectId: proj1.id,
      updatedByRole: 'VENDOR',
      updatedByName: 'Ironclad HVAC & Mechanical',
      percentage: 25,
      status: 'In Progress',
      note: 'Legacy VFDs safely decommissioned and removed from Cleanroom Plant.',
      proofDocument: 'Lockout_Tagout_Checklist.pdf',
    },
    {
      projectId: proj1.id,
      updatedByRole: 'VENDOR',
      updatedByName: 'Ironclad HVAC & Mechanical',
      percentage: 65,
      status: 'In Progress',
      note: 'All 4 replacement VFDs energized and calibrated; beginning final HEPA zone balancing.',
      proofDocument: 'VFD_Commissioning_Sheet.pdf',
    },
    {
      projectId: proj4.id,
      updatedByRole: 'VENDOR',
      updatedByName: 'Stratos Cloud & Security',
      percentage: 100,
      status: 'Under Review',
      note: 'Completed full disaster recovery failover drill and uploaded evidence package.',
      proofDocument: 'DR_Failover_Audit_Evidence.pdf',
    },
  ]);

  // 7. Seed Contracts with REAL date offsets for 7-Day Expiry Reminders & Expired highlight
  const [ctr1, ctr2, ctr3, ctr4, ctr5] = await db
    .insert(contracts)
    .values([
      {
        contractCode: 'CTR-2026-101',
        projectId: proj1.id,
        companyId: comp1.id,
        vendorId: vIronclad.id,
        title: 'Cleanroom Chiller & Air Handler Overhaul',
        startDate: addDaysISO(now, -26),
        endDate: addDaysISO(now, 4), // EXPIRES IN 4 DAYS -> triggers 7-day reminder!
        totalAmount: 32000,
        amountPaid: 16000,
        amountDue: 16000,
        status: 'Expiring Soon',
        documentName: 'MSA_Ironclad_Cleanroom_2026.pdf',
        termsSummary: 'Net-30 milestone billing; 24h SLA for critical cleanroom alarms.',
      },
      {
        contractCode: 'CTR-2026-102',
        projectId: proj2.id,
        companyId: comp1.id,
        vendorId: vVanguard.id,
        title: 'Loading Bay 4 Seismic & Concrete Resurfacing',
        startDate: addDaysISO(now, -46),
        endDate: addDaysISO(now, -3), // EXPIRED 3 DAYS AGO!
        totalAmount: 45000,
        amountPaid: 15000,
        amountDue: 30000,
        status: 'Expired',
        documentName: 'MSA_Vanguard_Bay4_2026.pdf',
        termsSummary: 'Fixed-price structural contract with liquidated delay clause.',
      },
      {
        contractCode: 'CTR-2026-103',
        projectId: proj3.id,
        companyId: comp1.id,
        vendorId: vVolt.id,
        title: 'Headquarters LED Smart Metering Upgrade',
        startDate: addDaysISO(now, -52),
        endDate: addDaysISO(now, 60),
        totalAmount: 18500,
        amountPaid: 18500,
        amountDue: 0,
        status: 'Completed',
        documentName: 'MSA_VoltEdge_HQ_2026.pdf',
        termsSummary: 'Turnkey electrical installation with 2-year workmanship warranty.',
      },
      {
        contractCode: 'CTR-2026-104',
        projectId: proj4.id,
        companyId: comp1.id,
        vendorId: vStratos.id,
        title: 'Cloud Backup Vault & Disaster Recovery Drill',
        startDate: addDaysISO(now, -20),
        endDate: addDaysISO(now, 42),
        totalAmount: 21000,
        amountPaid: 10500,
        amountDue: 10500,
        status: 'Active',
        documentName: 'MSA_Stratos_DR_2026.pdf',
        termsSummary: 'SOC 2 compliant cloud recovery agreement, 50% upfront / 50% on signoff.',
      },
      {
        contractCode: 'CTR-2026-201',
        projectId: proj5.id,
        companyId: comp2.id,
        vendorId: vPrecision.id,
        title: 'Midwest Cold-Chain Dedicated Shuttle Route',
        startDate: addDaysISO(now, -25),
        endDate: addDaysISO(now, 6), // EXPIRES IN 6 DAYS -> triggers 7-day reminder for Precision!
        totalAmount: 29000,
        amountPaid: 14500,
        amountDue: 14500,
        status: 'Expiring Soon',
        documentName: 'MSA_Precision_ColdChain_2026.pdf',
        termsSummary: 'Dedicated 3-truck fleet with continuous thermal compliance.',
      },
    ])
    .returning();

  // 8. Seed Payments & Payment History
  const [pay1, pay2, pay3, pay4, pay5] = await db
    .insert(payments)
    .values([
      {
        projectId: proj1.id,
        contractId: ctr1.id,
        companyId: comp1.id,
        vendorId: vIronclad.id,
        totalAmount: 32000,
        amountPaid: 16000,
        amountDue: 16000,
        paymentStatus: 'Partially Paid',
        lastPaymentDate: addDaysISO(now, -12),
      },
      {
        projectId: proj2.id,
        contractId: ctr2.id,
        companyId: comp1.id,
        vendorId: vVanguard.id,
        totalAmount: 45000,
        amountPaid: 15000,
        amountDue: 30000,
        paymentStatus: 'Partially Paid',
        lastPaymentDate: addDaysISO(now, -35),
      },
      {
        projectId: proj3.id,
        contractId: ctr3.id,
        companyId: comp1.id,
        vendorId: vVolt.id,
        totalAmount: 18500,
        amountPaid: 18500,
        amountDue: 0,
        paymentStatus: 'Fully Paid',
        lastPaymentDate: addDaysISO(now, -10),
      },
      {
        projectId: proj4.id,
        contractId: ctr4.id,
        companyId: comp1.id,
        vendorId: vStratos.id,
        totalAmount: 21000,
        amountPaid: 10500,
        amountDue: 10500,
        paymentStatus: 'Partially Paid',
        lastPaymentDate: addDaysISO(now, -16),
      },
      {
        projectId: proj5.id,
        contractId: ctr5.id,
        companyId: comp2.id,
        vendorId: vPrecision.id,
        totalAmount: 29000,
        amountPaid: 14500,
        amountDue: 14500,
        paymentStatus: 'Partially Paid',
        lastPaymentDate: addDaysISO(now, -10),
      },
    ])
    .returning();

  await db.insert(paymentHistory).values([
    {
      paymentId: pay1.id,
      projectId: proj1.id,
      companyId: comp1.id,
      vendorId: vIronclad.id,
      amount: 16000,
      paymentDate: addDaysISO(now, -12),
      paymentMethod: 'ACH Wire Transfer',
      transactionReference: 'ACH-994210-A',
      notes: '50% mobilization and equipment procurement milestone',
    },
    {
      paymentId: pay2.id,
      projectId: proj2.id,
      companyId: comp1.id,
      vendorId: vVanguard.id,
      amount: 15000,
      paymentDate: addDaysISO(now, -35),
      paymentMethod: 'ACH Wire Transfer',
      transactionReference: 'ACH-991844-B',
      notes: 'Initial site preparation deposit',
    },
    {
      paymentId: pay3.id,
      projectId: proj3.id,
      companyId: comp1.id,
      vendorId: vVolt.id,
      amount: 9250,
      paymentDate: addDaysISO(now, -40),
      paymentMethod: 'Corporate ACH',
      transactionReference: 'ACH-988120-1',
      notes: 'Initial project mobilization',
    },
    {
      paymentId: pay3.id,
      projectId: proj3.id,
      companyId: comp1.id,
      vendorId: vVolt.id,
      amount: 9250,
      paymentDate: addDaysISO(now, -10),
      paymentMethod: 'Corporate ACH',
      transactionReference: 'ACH-994990-2',
      notes: 'Final completion settlement',
    },
    {
      paymentId: pay4.id,
      projectId: proj4.id,
      companyId: comp1.id,
      vendorId: vStratos.id,
      amount: 10500,
      paymentDate: addDaysISO(now, -16),
      paymentMethod: 'Wire Transfer',
      transactionReference: 'WIRE-772104',
      notes: 'Phase 1 vault architecture milestone',
    },
    {
      paymentId: pay5.id,
      projectId: proj5.id,
      companyId: comp2.id,
      vendorId: vPrecision.id,
      amount: 14500,
      paymentDate: addDaysISO(now, -10),
      paymentMethod: 'Corporate ACH',
      transactionReference: 'ACH-662019',
      notes: 'Bi-weekly fleet operations retainer',
    },
  ]);

  // 9. Seed Two-Way Reviews on Completed Project (proj3)
  await db.insert(reviews).values([
    {
      projectId: proj3.id,
      companyId: comp1.id,
      vendorId: vVolt.id,
      reviewerRole: 'COMPANY',
      reviewerUserId: userComp1.id,
      metricOneLabel: 'Work Quality',
      metricOneRating: 5,
      metricTwoLabel: 'Timeliness',
      metricTwoRating: 5,
      metricThreeRating: 5,
      metricFourRating: 5,
      overallRating: 5.0,
      feedback:
        'VoltEdge delivered ahead of schedule with spotless panel labeling and zero operational disruption.',
      reviewDate: addDaysISO(now, -11),
    },
    {
      projectId: proj3.id,
      companyId: comp1.id,
      vendorId: vVolt.id,
      reviewerRole: 'VENDOR',
      reviewerUserId: vVolt.user.id,
      metricOneLabel: 'Payment Reliability',
      metricOneRating: 5,
      metricTwoLabel: 'Work Clarity',
      metricTwoRating: 5,
      metricThreeRating: 5,
      metricFourRating: 4,
      overallRating: 4.75,
      feedback:
        'Clear technical drawings and prompt milestone payment release within 48 hours of sign-off.',
      reviewDate: addDaysISO(now, -9),
    },
  ]);

  // 10. Seed Compliance Documents & Incidents (drives transparent risk scoring!)
  await db.insert(documents).values([
    {
      vendorId: vVolt.id,
      companyId: comp1.id,
      documentType: 'ISO Certification',
      title: 'ISO 45001 Electrical Safety Certificate',
      fileName: 'VoltEdge_ISO45001_2027.pdf',
      expiryDate: addDaysISO(now, 180),
      status: 'Valid',
    },
    {
      vendorId: vStratos.id,
      companyId: comp1.id,
      documentType: 'Safety Compliance',
      title: 'SOC 2 Type II Attestation Report',
      fileName: 'Stratos_SOC2_2027.pdf',
      expiryDate: addDaysISO(now, 240),
      status: 'Valid',
    },
    {
      vendorId: vIronclad.id,
      companyId: comp1.id,
      documentType: 'Insurance',
      title: 'Commercial Liability Policy ($5M)',
      fileName: 'Ironclad_COI_2026.pdf',
      expiryDate: addDaysISO(now, 10),
      status: 'Expiring Soon',
    },
    {
      vendorId: vVanguard.id,
      companyId: comp1.id,
      documentType: 'Safety Compliance',
      title: 'OSHA Site Safety & Crane Permit',
      fileName: 'Vanguard_OSHA_Permit.pdf',
      expiryDate: addDaysISO(now, -14), // EXPIRED -> contributes to High Risk!
      status: 'Expired',
    },
    {
      vendorId: vPrecision.id,
      companyId: comp2.id,
      documentType: 'License',
      title: 'DOT Cold-Chain Carrier Operating Authority',
      fileName: 'Precision_DOT_2027.pdf',
      expiryDate: addDaysISO(now, 150),
      status: 'Valid',
    },
  ]);

  await db.insert(incidents).values([
    {
      vendorId: vVanguard.id,
      companyId: comp1.id,
      projectId: proj2.id,
      severity: 'High',
      title: 'Unannounced Crew Absence & Missed Concrete Pour Window',
      description:
        'Crew failed to arrive during scheduled 6:00 AM Bay 4 pour window, delaying adjacent dock operations by 4 days.',
      status: 'Open',
      reportedAt: addDaysISO(now, -8),
    },
    {
      vendorId: vVanguard.id,
      companyId: comp1.id,
      projectId: proj2.id,
      severity: 'Medium',
      title: 'Expired OSHA Permit Flagged at Gate Security',
      description: 'Subcontractor gate entry halted pending updated safety certification.',
      status: 'Open',
      reportedAt: addDaysISO(now, -4),
    },
  ]);

  // 11. Seed initial notifications & compute real risk scores + contract reminders
  await db.insert(notifications).values([
    {
      recipientUserId: userComp1.id,
      recipientRole: 'COMPANY',
      type: 'NEW_APPLICATION',
      title: 'New Vendor Application Received',
      message:
        'VoltEdge Electrical & Controls applied to "Plant B Main Switchgear Preventive Maintenance" with a proposed budget of $23,800.',
      relatedEntityType: 'WORK',
      relatedEntityId: work1.id,
      isRead: false,
    },
    {
      recipientUserId: userComp1.id,
      recipientRole: 'COMPANY',
      type: 'COMPLETION_SUBMITTED',
      title: 'Project Completion Submitted for Review',
      message:
        'Stratos Cloud & Security submitted final completion evidence for "Cloud Backup Vault & Disaster Recovery Drill".',
      relatedEntityType: 'PROJECT',
      relatedEntityId: proj4.id,
      isRead: false,
    },
    {
      recipientUserId: vVolt.user.id,
      recipientRole: 'VENDOR',
      type: 'REVIEW_RECEIVED',
      title: 'New 5.0-Star Review Received',
      message:
        'Apex Industrial Systems rated your work on "Headquarters LED Smart Metering Upgrade" 5.0 / 5.0.',
      relatedEntityType: 'PROJECT',
      relatedEntityId: proj3.id,
      isRead: false,
    },
  ]);

  await recalculateEntityRatings(vVolt.id, comp1.id);
  for (const v of seededVendors) {
    await recalculateVendorRisk(v.id, v.addedByCompanyId ?? undefined);
  }
  await syncContractsAndExpiryReminders();
}

async function ensurePartnerEcosystemSeeded(): Promise<void> {
  const demoPassHash = hashPassword('Demo@1234');

  const partnerDefs = [
    {
      email: 'helios@company.demo',
      companyName: 'Helios Energy & Grid Corp',
      ownerName: 'Arjun Mehta',
      phone: '+1 (619) 554-8210',
      address: '920 Solar Ridge Ave, San Diego, CA',
      industry: 'Energy & Utilities',
      averageRating: 4.9,
      reviewCount: 3,
    },
    {
      email: 'northstar@company.demo',
      companyName: 'Northstar Tech & Data Centers',
      ownerName: 'Claire Lin',
      phone: '+1 (512) 730-4490',
      address: '400 Silicon Way, Austin, TX',
      industry: 'Technology & Data Centers',
      averageRating: 4.7,
      reviewCount: 2,
    },
  ];

  for (const p of partnerDefs) {
    const [existingComp] = await db
      .select({ id: companies.id })
      .from(companies)
      .where(eq(companies.email, p.email))
      .limit(1);
    if (!existingComp) {
      let [existingUser] = await db
        .select()
        .from(users)
        .where(eq(users.email, p.email))
        .limit(1);
      if (!existingUser) {
        [existingUser] = await db
          .insert(users)
          .values({
            email: p.email,
            passwordHash: demoPassHash,
            role: 'COMPANY',
            displayName: p.companyName,
          })
          .returning();
      }
      const [createdComp] = await db
        .insert(companies)
        .values({
          userId: existingUser.id,
          companyName: p.companyName,
          ownerName: p.ownerName,
          email: p.email,
          phone: p.phone,
          address: p.address,
          industry: p.industry,
          averageRating: p.averageRating,
          reviewCount: p.reviewCount,
        })
        .returning();
      await db.insert(companySettings).values({ companyId: createdComp.id, expiryReminderDays: 7 });
    }
  }

  const [apex] = await db
    .select()
    .from(companies)
    .where(eq(companies.email, 'apex@company.demo'))
    .limit(1);
  const [meridian] = await db
    .select()
    .from(companies)
    .where(eq(companies.email, 'meridian@company.demo'))
    .limit(1);
  const [helios] = await db
    .select()
    .from(companies)
    .where(eq(companies.email, 'helios@company.demo'))
    .limit(1);
  const [northstar] = await db
    .select()
    .from(companies)
    .where(eq(companies.email, 'northstar@company.demo'))
    .limit(1);

  const allVendors = await db.select().from(vendors);
  const byEmail = new Map(allVendors.map((v) => [v.email, v]));
  const volt = byEmail.get('volt@vendor.demo');
  const stratos = byEmail.get('stratos@vendor.demo');
  const ironclad = byEmail.get('ironclad@vendor.demo');
  const precision = byEmail.get('precision@vendor.demo');

  const [{ value: linkCount }] = await db.select({ value: count() }).from(companyVendorLinks);
  if (Number(linkCount) === 0) {
    const linksToInsert: Array<{ companyId: number; vendorId: number }> = [];
    if (helios && volt) linksToInsert.push({ companyId: helios.id, vendorId: volt.id });
    if (helios && ironclad) linksToInsert.push({ companyId: helios.id, vendorId: ironclad.id });
    if (northstar && stratos) linksToInsert.push({ companyId: northstar.id, vendorId: stratos.id });
    if (northstar && ironclad) linksToInsert.push({ companyId: northstar.id, vendorId: ironclad.id });
    if (meridian && precision) linksToInsert.push({ companyId: meridian.id, vendorId: precision.id });
    if (linksToInsert.length > 0) {
      await db.insert(companyVendorLinks).values(linksToInsert).onConflictDoNothing();
    }
  }

  const [{ value: tieUpCount }] = await db.select({ value: count() }).from(companyTieUps);
  if (Number(tieUpCount) === 0 && meridian && apex) {
    const sharedIds = precision ? [precision.id] : [];
    await db.insert(companyTieUps).values({
      tieUpCode: 'TIE-1001',
      requesterCompanyId: meridian.id,
      targetCompanyId: apex.id,
      tieUpType: 'Supply Chain Synergy',
      title: 'West Coast Freight & Plant Logistics Alliance',
      notes:
        'Proposing a reciprocal vendor pool tie-up to share DOT-certified cold-chain and freight logistics coverage for your Q3 plant expansions.',
      sharedVendorIdsJson: JSON.stringify(sharedIds),
      status: 'Pending',
    });
  }
}
