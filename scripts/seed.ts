// scripts/seed.ts
// Adds sample branches and routing rules so you can test routing immediately.
// Run with: npx tsx scripts/seed.ts

import { prisma } from '../lib/db';

function seed() {
  console.log('Seeding demo data...\n');

  const tlv = prisma.branch.create({ name: 'Tel Aviv',       arboxBranchId: 'ARBOX_TLV_001', isActive: true });
  const jer = prisma.branch.create({ name: 'Jerusalem',      arboxBranchId: 'ARBOX_JER_002', isActive: true });
  const hai = prisma.branch.create({ name: 'Haifa',          arboxBranchId: 'ARBOX_HAI_003', isActive: true });
  const def = prisma.branch.create({ name: 'Default Branch', arboxBranchId: 'ARBOX_DEF_000', isActive: true });

  console.log('✓ Branches:', [tlv, jer, hai, def].map(b => `${b.name} (${b.arboxBranchId})`).join(', '));

  prisma.routingRule.create({ name: 'Tel Aviv Campaign', priority: 30, field: 'campaign_name', operator: 'contains', value: 'Tel Aviv',   branchId: tlv.id, isActive: true });
  prisma.routingRule.create({ name: 'Jerusalem City',    priority: 20, field: 'city',          operator: 'equals',   value: 'Jerusalem',  branchId: jer.id, isActive: true });
  prisma.routingRule.create({ name: 'Haifa Form',        priority: 10, field: 'form_name',     operator: 'contains', value: 'Haifa',      branchId: hai.id, isActive: true });
  prisma.routingRule.create({ name: 'Facebook Default',  priority:  5, field: 'source',        operator: 'equals',   value: 'facebook',   branchId: def.id, isActive: true });

  console.log('✓ Routing rules: 4 created (priority 30 → 5)');
  console.log('\n→ Open http://localhost:3000/settings/branches to see branches');
  console.log('→ Open http://localhost:3000/settings/routing  to see routing rules');
  console.log('→ Open http://localhost:3000/leads/new          to submit a test lead\n');
}

seed();
