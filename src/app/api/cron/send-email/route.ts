import { handleSchedule } from '@vercel/schedules';

import { sendEmail } from '@/utils/sendemail';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * POST — Vercel Schedules (`@vercel/schedules`) 전용 핸들러.
 * schedule/v1beta 트리거로 private 함수가 되며, 스케줄러만 호출할 수 있습니다.
 *
 * 로컬 즉시 실행:
 *   vercel schedules invoke send-email --local
 */
export const POST = handleSchedule(async (metadata) => {
  const scheduledAt = metadata.scheduledAt;
  const kst = scheduledAt.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' });

  console.log(
    `[schedule/send-email] ${metadata.name} run ${metadata.executionId} scheduledAt=${scheduledAt.toISOString()}`,
  );

  const info = await sendEmail({
    subject: `[allpoyou] 스케줄 메일 ${kst}`,
    text: `스케줄 발송입니다.\n시각(KST): ${kst}\nUTC: ${scheduledAt.toISOString()}\nexpression: ${metadata.expression}`,
  });

  console.log('[schedule/send-email] sent', {
    messageId: info.messageId,
    accepted: info.accepted,
    rejected: info.rejected,
  });
});
