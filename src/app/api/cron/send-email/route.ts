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
    subject: `왜 사유 없이 밴이되었나요? `,
    text: `치지직 마지막 대화내용은 몇달전이 마지막이고, 
그 마지막 대화도 엔드필드 청사진 컨텐츠 때였나. 컨텐츠도 잘진행하시고, 그때 분탕짓을 했다면 다른 스머는 채팅 블락을 하거나 밴을 하는데 그러지도 않으시고,

컨텐츠 끝나고 며칠이 지나서야 밴을 하시고 그때도 문의해서 풀렸는데(이때도 어떤 채팅으로 밴걸렸는지 의문)그때 당시 치지직 밴해지 요청의 마지막 채팅에서도 전혀 밴당할 사유(욕설, 비방등)도 없었던걸로 기억합니다. 

그 뒤로 채팅안치고, 카페에 글도 안썻는데 갑자기 밴하고 카페에서도 비밀글로 남겼는데 사유없이 카페도 밴하시고, 유튜브 댓글도 무시하고 도대체 왜그러는거죠?`,
  });


  // const info = await sendEmail({
  //   subject: `[allpoyou] 스케줄 메일 ${kst}`,
  //   text: `스케줄 발송입니다.\n시각(KST): ${kst}\nUTC: ${scheduledAt.toISOString()}\nexpression: ${metadata.expression}`,
  // });

  console.log('[schedule/send-email] sent', {
    messageId: info.messageId,
    accepted: info.accepted,
    rejected: info.rejected,
  });
});
