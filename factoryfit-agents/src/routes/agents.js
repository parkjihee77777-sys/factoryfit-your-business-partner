import { Router } from 'express';
import { requireInternalKey } from '../middleware/errorHandler.js';
import { runSpecSheetAgent } from '../agents/specSheetAgent.js';
import { runSearchKeywordsAgent } from '../agents/searchKeywordsAgent.js';
import { runOrderSheetAgent } from '../agents/orderSheetAgent.js';
import { runNotificationAgent } from '../agents/notificationAgent.js';

const router = Router();
router.use(requireInternalKey);

router.post('/spec-sheet', async (req, res, next) => {
  try {
    const { applicationId, application } = req.body || {};
    const out = await runSpecSheetAgent({ applicationId, application });
    res.json({ ok: true, specSheet: out });
  } catch (err) { next(err); }
});

router.post('/search-keywords', async (req, res, next) => {
  try {
    const { applicationId, specSheet } = req.body || {};
    const out = await runSearchKeywordsAgent({ applicationId, specSheet });
    res.json({ ok: true, searchKeywords: out });
  } catch (err) { next(err); }
});

router.post('/order-sheet', async (req, res, next) => {
  try {
    const { applicationId } = req.body || {};
    const out = await runOrderSheetAgent({ applicationId });
    res.json({ ok: true, orderSheet: out });
  } catch (err) { next(err); }
});

router.post('/notify', async (req, res, next) => {
  try {
    const { event, applicationId, bookingId, payload } = req.body || {};
    const out = await runNotificationAgent({ event, applicationId, bookingId, payload });
    res.json({ ok: true, results: out });
  } catch (err) { next(err); }
});

export default router;
