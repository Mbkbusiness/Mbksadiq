import type { WorkspacePayload } from '../types/erp';
import type { AppLanguage } from './i18n';

export interface ErpNotification {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  detail: string;
  category: string;
}

export function buildWorkspaceNotifications(
  ws: WorkspacePayload,
  language: AppLanguage,
  offlinePendingCount = 0
): ErpNotification[] {
  const alerts: ErpNotification[] = [];
  const today = new Date();
  const soonCutoff = new Date(today.getTime() + 30 * 86400000).toISOString().slice(0, 10);
  const todayIso = today.toISOString().slice(0, 10);

  if (offlinePendingCount > 0) {
    alerts.push({
      id: 'offline-queue',
      severity: 'warning',
      category: 'Sync',
      title:
        language === 'ha'
          ? `Akwai ayyuka ${offlinePendingCount} a Offline Queue`
          : language === 'ar'
          ? `يوجد ${offlinePendingCount} عمليات بانتظار المزامنة`
          : `${offlinePendingCount} pending offline sync item(s)`,
      detail:
        language === 'ha'
          ? 'Za a tura su zuwa Supabase da zarar intanet ya dawo.'
          : language === 'ar'
          ? 'ستتم مزامنتها تلقائياً مع السحابة فور استعادة الاتصال.'
          : 'Will sync automatically to Supabase once connection restores.',
    });
  }

  for (const inv of ws.inventory) {
    const prod = ws.products.find((p) => p.id === inv.productId);
    if (!prod || !prod.trackInventory) continue;
    const qty = Number(inv.quantityOnHand || 0);
    const reorder = Number(prod.reorderLevel || 5);
    const branch = ws.branches.find((b) => b.id === inv.branchId)?.code || '';
    const pName = language === 'ha' && prod.nameHa ? prod.nameHa : prod.nameEn;

    if (qty <= 0) {
      alerts.push({
        id: `out-${inv.id}`,
        severity: 'critical',
        category: 'Stock',
        title:
          language === 'ha'
            ? `Kaya ya ƙare: ${pName}`
            : language === 'ar'
            ? `نفاد المخزون: ${pName}`
            : `Out of stock: ${pName}`,
        detail: `${prod.sku} · ${branch} (${qty} ${prod.unit})`,
      });
    } else if (qty <= reorder) {
      alerts.push({
        id: `low-${inv.id}`,
        severity: 'warning',
        category: 'Stock',
        title:
          language === 'ha'
            ? `Ƙarancin kaya: ${pName}`
            : language === 'ar'
            ? `انخفاض المخزون: ${pName}`
            : `Low stock alert: ${pName}`,
        detail: `${prod.sku} · ${branch} (${qty} / min ${reorder})`,
      });
    }
  }

  for (const prod of ws.products) {
    if (!prod.expiryDate) continue;
    const pName = language === 'ha' && prod.nameHa ? prod.nameHa : prod.nameEn;
    if (prod.expiryDate <= todayIso) {
      alerts.push({
        id: `exp-over-${prod.id}`,
        severity: 'critical',
        category: 'Expiry',
        title:
          language === 'ha'
            ? `Wa’adin kaya ya wuce: ${pName}`
            : language === 'ar'
            ? `منتج منتهي الصلاحية: ${pName}`
            : `Expired product: ${pName}`,
        detail: `${prod.sku} · ${prod.expiryDate}`,
      });
    } else if (prod.expiryDate <= soonCutoff) {
      alerts.push({
        id: `exp-soon-${prod.id}`,
        severity: 'warning',
        category: 'Expiry',
        title:
          language === 'ha'
            ? `Kaya ya kusa expiry: ${pName}`
            : language === 'ar'
            ? `قرب انتهاء الصلاحية: ${pName}`
            : `Expiring soon: ${pName}`,
        detail: `${prod.sku} · ${prod.expiryDate}`,
      });
    }
  }

  for (const rec of ws.receivables) {
    if (Number(rec.balanceDue) > 0) {
      const cust = ws.customers.find((c) => c.id === rec.customerId)?.fullName || rec.referenceNo;
      alerts.push({
        id: `ar-${rec.id}`,
        severity: rec.dueDate && rec.dueDate < todayIso ? 'critical' : 'info',
        category: 'Receivables',
        title:
          language === 'ha'
            ? `Bashin Abokin Ciniki: ${cust}`
            : language === 'ar'
            ? `دين مستحق من العميل: ${cust}`
            : `Outstanding Receivable: ${cust}`,
        detail: `${rec.referenceNo} · ₦${Number(rec.balanceDue).toLocaleString()}`,
      });
    }
  }

  for (const dc of ws.dailyClosings) {
    if (Math.abs(Number(dc.cashVariance)) >= 1) {
      alerts.push({
        id: `var-${dc.id}`,
        severity: 'warning',
        category: 'Closing',
        title:
          language === 'ha'
            ? `Bambancin kuɗi a rufe rana (${dc.closingDate})`
            : language === 'ar'
            ? `فرق نقدي في الإقفال اليومي (${dc.closingDate})`
            : `Cash variance on closing (${dc.closingDate})`,
        detail: `₦${Number(dc.cashVariance).toLocaleString()}`,
      });
    }
  }

  return alerts;
}
