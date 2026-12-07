import { Router } from 'express';
import { requireSession } from '../middleware/session.js';
import { referralSummary, redeemReferral } from '../services/referrals.js';
const router = Router();
router.use(requireSession);
router.get('/', async (req, res, next) => {
  try { res.json(await referralSummary(req.prisma, req.user)); } catch (error) { next(error); }
});
router.post('/redeem', async (req, res, next) => {
  try { res.json(await redeemReferral(req.prisma, req.user, req.body.code)); } catch (error) { next(error); }
});
export default router;
