import { Router } from 'express';
import { requireInternalKey } from '../middleware/errorHandler.js';
import { runSpecSheetAgent } from '../agents/specSheetAgent.js';
import { runSearchKeywordsAgent } from '../agents/searchKeywordsAgent.js';
import { runOrderSheetAgent } from '../agents/orderSheetAgent.js';
import { runNotificationAgent } from '../agents/notificationAgent.js';
import { writeAgentLog } from '../utils/agentLog.js';
import { logger } from '../utils/logger.js';

const router = Router();
router.use(requireInternalKey);

async function safeRun(name, fn) {
  try {
    const data = await fn();
    return { ok: true, data };
  } catch (err) {
    logger.error(`${name} failed:`, err);
    return { ok: false, error: err.message || String(err) };
  }
}

router.post('/application-submitted', async (req, res, next) => {
  try {
    const { applicationId, payload = {} } = req.body || {};
    const agentsRun = ['notificationAgent'];
    const results = {};
    const errors = [];

    const notif = await safeRun('notificationAgent', () =>
      runNotificationAgent({ event: 'application.submitted', applicationId, payload })
    );
    results.notificationAgent = notif.ok ? notif.data : 'failed';
    if (!notif.ok) errors.push({ agent: 'notificationAgent', error: notif.error });

    await writeAgentLog({ trigger: 'application-submitted', applicationId, agentsRun, results, errors });
    res.json({ ok: errors.length === 0, results, errors });
  } catch (err) { next(err); }
});

router.post('/payment-completed', async (req, res, next) => {
  console.log('>>> [WEBHOOK] /payment-completed ENTER body=', JSON.stringify(req.body));
  try {
    const { applicationId, bookingId, payload = {} } = req.body || {};
    const agentsRun = ['notificationAgent'];
    const results = {};
    const errors = [];

    const notif = await safeRun('notificationAgent', () =>
      runNotificationAgent({ event: 'payment.completed', applicationId, bookingId, payload })
    );
    results.notificationAgent = notif.ok ? notif.data : 'failed';
    if (!notif.ok) errors.push({ agent: 'notificationAgent', error: notif.error });

    await writeAgentLog({ trigger: 'payment-completed', applicationId, agentsRun, results, errors });
    console.log('>>> [WEBHOOK] /payment-completed EXIT errors=%d', errors.length);
    res.json({ ok: errors.length === 0, results, errors });
  } catch (err) {
    console.error('>>> [WEBHOOK] /payment-completed EXCEPTION:', err);
    next(err);
  }
});

router.post('/booking-status-change', async (req, res, next) => {
  console.log('>>> [WEBHOOK] /booking-status-change ENTER body=', JSON.stringify(req.body));
  try {
    const { bookingId, applicationId, status, payload = {} } = req.body || {};
    const agentsRun = [];
    const results = {};
    const errors = [];

    console.log('>>> [WEBHOOK] /booking-status-change PARSED bookingId=%s status=%s applicationId=%s', bookingId, status, applicationId);

    if (status === 'confirmed') {
      console.log('>>> [WEBHOOK] /booking-status-change BRANCH=confirmed → notificationAgent');
      agentsRun.push('notificationAgent');
      const notif = await safeRun('notificationAgent', () =>
        runNotificationAgent({ event: 'booking.confirmed', applicationId, bookingId, payload })
      );
      results.notificationAgent = notif.ok ? notif.data : 'failed';
      if (!notif.ok) errors.push({ agent: 'notificationAgent', error: notif.error });
    } else if (status === 'bank_transfer_pending') {
      console.log('>>> [WEBHOOK] /booking-status-change BRANCH=bank_transfer_pending → notificationAgent');
      agentsRun.push('notificationAgent');
      const notif = await safeRun('notificationAgent', () =>
        runNotificationAgent({ event: 'booking.bank_transfer_pending', applicationId, bookingId, payload })
      );
      results.notificationAgent = notif.ok ? notif.data : 'failed';
      if (!notif.ok) errors.push({ agent: 'notificationAgent', error: notif.error });
    } else {
      console.log('>>> [WEBHOOK] /booking-status-change BRANCH=%s (no agent dispatched)', status);
    }

    await writeAgentLog({ trigger: 'booking-status-change', applicationId, agentsRun, results, errors });
    console.log('>>> [WEBHOOK] /booking-status-change EXIT agentsRun=%o errors=%d', agentsRun, errors.length);
    res.json({ ok: errors.length === 0, status, results, errors });
  } catch (err) {
    console.error('>>> [WEBHOOK] /booking-status-change EXCEPTION:', err);
    next(err);
  }
});

router.post('/application-status-change', async (req, res, next) => {
  try {
    const { applicationId, status, postStatus, payload = {} } = req.body || {};
    const agentsRun = [];
    const results = {};
    const errors = [];

    if (status === '상담 진행') {
      agentsRun.push('specSheetAgent');
      const spec = await safeRun('specSheetAgent', () => runSpecSheetAgent({ applicationId }));
      results.specSheetAgent = spec.ok ? 'success' : 'failed';
      if (!spec.ok) errors.push({ agent: 'specSheetAgent', error: spec.error });

      if (spec.ok) {
        agentsRun.push('searchKeywordsAgent');
        const kw = await safeRun('searchKeywordsAgent', () =>
          runSearchKeywordsAgent({ applicationId, specSheet: spec.data })
        );
        results.searchKeywordsAgent = kw.ok ? 'success' : 'failed';
        if (!kw.ok) errors.push({ agent: 'searchKeywordsAgent', error: kw.error });
      }

      agentsRun.push('notificationAgent');
      const notif = await safeRun('notificationAgent', () =>
        runNotificationAgent({ event: 'application.consulting', applicationId, payload })
      );
      results.notificationAgent = notif.ok ? notif.data : 'failed';
      if (!notif.ok) errors.push({ agent: 'notificationAgent', error: notif.error });
    }

    if (status === '보완 요청') {
      agentsRun.push('notificationAgent');
      const notif = await safeRun('notificationAgent', () =>
        runNotificationAgent({ event: 'application.supplement', applicationId, payload })
      );
      results.notificationAgent = notif.ok ? notif.data : 'failed';
      if (!notif.ok) errors.push({ agent: 'notificationAgent', error: notif.error });
    }

    if (postStatus === '상담 완료') {
      agentsRun.push('notificationAgent');
      const notif = await safeRun('notificationAgent', () =>
        runNotificationAgent({ event: 'application.completed', applicationId, payload })
      );
      results.notificationAgent = notif.ok ? notif.data : 'failed';
      if (!notif.ok) errors.push({ agent: 'notificationAgent', error: notif.error });
    }

    if (postStatus === '생산 진행 확정') {
      agentsRun.push('orderSheetAgent');
      const order = await safeRun('orderSheetAgent', () => runOrderSheetAgent({ applicationId }));
      results.orderSheetAgent = order.ok ? 'success' : 'failed';
      if (!order.ok) errors.push({ agent: 'orderSheetAgent', error: order.error });

      agentsRun.push('notificationAgent');
      const notif = await safeRun('notificationAgent', () =>
        runNotificationAgent({ event: 'application.production', applicationId, payload })
      );
      results.notificationAgent = notif.ok ? notif.data : 'failed';
      if (!notif.ok) errors.push({ agent: 'notificationAgent', error: notif.error });
    }

    if (postStatus === '종료') {
      agentsRun.push('notificationAgent');
      const notif = await safeRun('notificationAgent', () =>
        runNotificationAgent({ event: 'application.terminated', applicationId, payload })
      );
      results.notificationAgent = notif.ok ? notif.data : 'failed';
      if (!notif.ok) errors.push({ agent: 'notificationAgent', error: notif.error });
    }

    await writeAgentLog({
      trigger: 'application-status-change',
      applicationId,
      agentsRun,
      results,
      errors
    });

    res.json({ ok: errors.length === 0, status, postStatus, agentsRun, results, errors });
  } catch (err) { next(err); }
});

export default router;
