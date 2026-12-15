/**
 * 로컬 이메일 발송 테스트 (.env.local 우선)
 *
 *   npm run test:email
 */
import dotenv from 'dotenv';
import nodemailer from 'nodemailer';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// 로컬: .env.local → 배포용 .env 순으로 로드 (이미 있는 키는 덮어쓰지 않음)
dotenv.config({ path: path.join(root, '.env.local') });
dotenv.config({ path: path.join(root, '.env') });

const service = process.env.email_service?.trim();
const user = process.env.user?.trim();
const pass = process.env.pass?.trim();
const to = process.env.email_to?.trim() || 'rudwnok123@naver.com';

if (!service || !user || !pass) {
  console.error('실패: email_service / user / pass 가 .env.local 에 필요합니다.');
  process.exit(1);
}

const now = new Date();
const kst = now.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' });

const transporter = nodemailer.createTransport({
  service,
  auth: { user, pass },
});

try {
  const info = await transporter.sendMail({
    from: user,
    to,
    subject: `[allpoyou] 로컬 테스트 메일 ${kst}`,
    text: `로컬(.env.local) 발송 테스트입니다.\n시각(KST): ${kst}\nUTC: ${now.toISOString()}`,
  });

  console.log('Email Sent');
  console.log('  to:', to);
  console.log('  messageId:', info.messageId);
  console.log('  accepted:', info.accepted);
  console.log('  rejected:', info.rejected);
} catch (error) {
  console.error('Email Failed:', error instanceof Error ? error.message : error);
  process.exit(1);
}
