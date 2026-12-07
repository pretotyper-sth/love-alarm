import { Router } from 'express';
import { sendConnectionSuccessNotification } from '../services/pushNotification.js';
import { normalizeInstagramUsername } from '../utils/instagramUsername.js';
import { allowLegacySession } from '../middleware/session.js';

const router = Router();
router.use(allowLegacySession);
router.param('id', (req, res, next, id) => {
  if (req.user && id !== req.user.id) return res.status(403).json({ error: '본인 계정만 변경할 수 있어요.' });
  next();
});

/**
 * GET /api/users/:id
 * 사용자 정보 조회
 */
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const user = await req.prisma.user.findUnique({
      where: { id },
    });

    if (!user) {
      return res.status(404).json({ error: '사용자를 찾을 수 없습니다.' });
    }

    res.json({ user });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ error: '사용자 조회 중 오류가 발생했습니다.' });
  }
});

/**
 * PUT /api/users/:id/instagram
 * 인스타그램 ID 등록/수정
 * 
 * Body: { instagramId: string }
 * 
 * 참고: 인스타그램 ID 중복 허용 (여러 사용자가 같은 ID 사용 가능)
 * - 실제 소유자 확인은 인스타그램 OAuth 연동 시 구현
 */
router.put('/:id/instagram', async (req, res) => {
  try {
    const { id } = req.params;
    const { instagramId } = req.body;

    if (!instagramId) {
      return res.status(400).json({ error: 'instagramId가 필요합니다.' });
    }

    const user = await req.prisma.user.update({
      where: { id },
      data: { instagramId },
    });

    res.json({ user });
  } catch (error) {
    console.error('Update instagram error:', error);
    res.status(500).json({ error: '인스타그램 ID 수정 중 오류가 발생했습니다.' });
  }
});

/**
 * DELETE /api/users/:id/instagram-auth
 * 인스타그램 인증 해제 + 해당 인증 ID로 등록한 알람 정리
 *
 * Body: { verifiedUsername?: string }
 */
router.delete('/:id/instagram-auth', async (req, res) => {
  try {
    const { id } = req.params;
    const { verifiedUsername } = req.body || {};

    const user = await req.prisma.user.findUnique({
      where: { id },
    });

    if (!user) {
      return res.status(404).json({ error: '사용자를 찾을 수 없습니다.' });
    }

    const latestVerifiedSession = await req.prisma.verificationSession.findFirst({
      where: {
        userId: id,
        status: 'verified',
      },
      orderBy: { updatedAt: 'desc' },
    });

    const normalizedVerifiedUsername =
      normalizeInstagramUsername(latestVerifiedSession?.instagramUsername) ||
      normalizeInstagramUsername(verifiedUsername) ||
      normalizeInstagramUsername(user.instagramId) ||
      null;

    if (normalizedVerifiedUsername) {
      const alarmsToDelete = await req.prisma.alarm.findMany({
        where: {
          userId: id,
          fromInstagramId: normalizedVerifiedUsername,
          deletedAt: null,
        },
      });

      for (const alarmToDelete of alarmsToDelete) {
        if (alarmToDelete.status === 'matched' && alarmToDelete.fromInstagramId) {
          const reverseAlarm = await req.prisma.alarm.findFirst({
            where: {
              fromInstagramId: alarmToDelete.targetInstagramId,
              targetInstagramId: alarmToDelete.fromInstagramId,
              deletedAt: null,
            },
            include: { user: true },
          });

          if (reverseAlarm) {
            await req.prisma.alarm.update({
              where: { id: reverseAlarm.id },
              data: { status: 'waiting' },
            });

            await req.prisma.match.deleteMany({
              where: {
                OR: [
                  { user1Id: alarmToDelete.userId, user2Id: reverseAlarm.userId },
                  { user1Id: reverseAlarm.userId, user2Id: alarmToDelete.userId },
                ],
              },
            });

            const targetSocketId = req.userSockets.get(reverseAlarm.userId);
            if (targetSocketId) {
              req.io.to(targetSocketId).emit('matchCanceled', {
                message: '매칭이 해제되었습니다',
                canceledBy: alarmToDelete.fromInstagramId,
              });
            }
          }
        }

        await req.prisma.alarm.update({
          where: { id: alarmToDelete.id },
          data: { deletedAt: new Date() },
        });
        await req.prisma.messageDelivery.updateMany({ where: { alarmId: alarmToDelete.id, deletedAt: null }, data: { deletedAt: new Date() } });
      }
    }

    const [updatedUser] = await req.prisma.$transaction([
      req.prisma.user.update({
        where: { id },
        data: { instagramId: null },
      }),
      req.prisma.verificationSession.updateMany({
        where: {
          userId: id,
          status: 'verified',
        },
        data: { status: 'expired' },
      }),
    ]);

    res.json({
      success: true,
      user: updatedUser,
    });
  } catch (error) {
    console.error('Disconnect instagram auth error:', error);
    res.status(500).json({ error: '인증 해제 중 오류가 발생했습니다.' });
  }
});

/**
 * PATCH /api/users/:id/settings
 * 알림 설정 변경
 */
router.patch('/:id/settings', async (req, res) => {
  try {
    const { id } = req.params;
    const { pushEnabled, tossAppEnabled, messagePushEnabled, messageTossAppEnabled } = req.body;

    const ALLOWED_FIELDS = ['pushEnabled', 'tossAppEnabled', 'messagePushEnabled', 'messageTossAppEnabled', 'rewardNotificationsEnabled'];
    const updateData = {};
    for (const field of ALLOWED_FIELDS) {
      if (req.body[field] !== undefined) {
        if (typeof req.body[field] !== 'boolean') return res.status(400).json({ error: '알림 설정을 확인해 주세요.' });
        updateData[field] = req.body[field];
      }
    }

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({ error: '변경할 설정이 없습니다.' });
    }

    const user = await req.prisma.user.update({
      where: { id },
      data: updateData,
    });

    res.json({ user });
  } catch (error) {
    console.error('Update settings error:', error);
    res.status(500).json({ error: '설정 변경 중 오류가 발생했습니다.' });
  }
});

/**
 * POST /api/users/:id/test-push
 * [개발용] 푸시 알림 테스트
 * 
 * 1계정으로 푸시 알림 테스트할 때 사용
 */
router.post('/:id/test-push', async (req, res) => {
  try {
    const { id } = req.params;

    const user = await req.prisma.user.findUnique({
      where: { id },
    });

    if (!user) {
      return res.status(404).json({ error: '사용자를 찾을 수 없습니다.' });
    }

    // 강제로 알림 발송 테스트 (설정 무시)
    const testUser = { ...user, pushEnabled: true, tossAppEnabled: true };
    const result = await sendConnectionSuccessNotification(testUser);

    res.json({ 
      success: result.success, 
      result,
      user: {
        id: user.id,
        tossUserId: user.tossUserId,
        pushEnabled: user.pushEnabled,
        tossAppEnabled: user.tossAppEnabled,
      }
    });
  } catch (error) {
    console.error('Test push error:', error);
    res.status(500).json({ error: error.message || '푸시 테스트 중 오류가 발생했습니다.' });
  }
});

/**
 * POST /api/users/:id/claim-adfree
 * 30일 체크인 보상 - 광고 영구 제거
 */
router.post('/:id/claim-adfree', async (req, res) => {
  try {
    const { id } = req.params;

    const user = await req.prisma.user.findUnique({ where: { id } });
    if (!user) return res.status(404).json({ error: '사용자를 찾을 수 없습니다.' });
    if (user.adFree) return res.json({ user, alreadyClaimed: true });

    const updatedUser = await req.prisma.user.update({
      where: { id },
      data: { adFree: true },
    });

    res.json({ user: updatedUser });
  } catch (error) {
    console.error('Claim adFree error:', error);
    res.status(500).json({ error: '광고 제거 처리 중 오류가 발생했습니다.' });
  }
});

/**
 * POST /api/users/:id/purchase-slot
 * 알람 슬롯 구매 (결제 성공 후 호출)
 * 
 * 결제 연동 전: 바로 슬롯 증가
 * 결제 연동 후: 결제 검증 후 슬롯 증가
 */
router.post('/:id/purchase-slot', async (req, res) => {
  try {
    const { id } = req.params;

    const user = await req.prisma.user.findUnique({
      where: { id },
    });

    if (!user) {
      return res.status(404).json({ error: '사용자를 찾을 수 없습니다.' });
    }

    // 슬롯 1개 증가
    const updatedUser = await req.prisma.user.update({
      where: { id },
      data: { maxSlots: user.maxSlots + 1 },
    });

    res.json({ user: updatedUser, newMaxSlots: updatedUser.maxSlots });
  } catch (error) {
    console.error('Purchase slot error:', error);
    res.status(500).json({ error: '슬롯 구매 중 오류가 발생했습니다.' });
  }
});

export default router;

