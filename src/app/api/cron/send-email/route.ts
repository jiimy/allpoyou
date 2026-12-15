import { type NextRequest } from 'next/server';

import { sendEmail } from '@/utils/sendemail';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function authorize(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return process.env.NODE_ENV === 'development';
  }

  const auth = request.headers.get('authorization');
  if (auth === `Bearer ${secret}`) return true;
  if (request.headers.get('x-vercel-cron') === '1') return true;
  return false;
}

/**
 * GET /api/cron/send-email
 *
 * 정해진 스케줄(vercel.json crons)로 호출되는 이메일 발송 엔드포인트.
 * 로컬 테스트:
 *   curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/send-email
 */
export async function GET(request: NextRequest) {
  if (!authorize(request)) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const now = new Date();
  const kst = now.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' });

  try {
    const info = await sendEmail({
      subject: `[allpoyou] 스케줄 메일 ${kst}`,
      text: `스케줄 발송 테스트입니다.\n시각(KST): ${kst}\nUTC: ${now.toISOString()}`,
    });

    return Response.json({
      ok: true,
      message: '이메일 발송 완료',
      messageId: info.messageId,
      accepted: info.accepted,
      rejected: info.rejected,
      at: now.toISOString(),
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : '이메일 발송에 실패했습니다.';
    console.error('[cron/send-email]', message);
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}
