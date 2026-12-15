import nodemailer from 'nodemailer';

export type SendEmailOptions = {
  to?: string | string[];
  subject?: string;
  text?: string;
  html?: string;
};

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} 환경변수가 없습니다. (.env.local / .env 확인)`);
  }
  return value;
}

/** Gmail 등 nodemailer transporter 생성 */
export function createMailTransporter() {
  const service = requireEnv('email_service');
  const user = requireEnv('user');
  const pass = requireEnv('pass');

  return nodemailer.createTransport({
    service,
    auth: { user, pass },
  });
}

/**
 * 이메일 1통 발송.
 * - 로컬: Next가 `.env.local` 우선 로드
 * - 배포: `.env` / Vercel env 사용
 */
export async function sendEmail(options: SendEmailOptions = {}) {
  const user = requireEnv('user');
  const to =
    options.to ??
    process.env.email_to?.trim() ??
    'rudwnok123@naver.com';

  const transporter = createMailTransporter();
  const info = await transporter.sendMail({
    from: user,
    to,
    subject: options.subject ?? 'Nodemailer Test',
    text:
      options.text ??
      '노드 패키지 nodemailer를 이용해 보낸 이메일입니다.',
    html: options.html,
  });

  return info;
}
