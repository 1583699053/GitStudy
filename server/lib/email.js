// 邮件发送服务
import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 465,
  secure: true,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

export async function sendVerificationCode(email, code) {
  await transporter.sendMail({
    from: `"GitStudy" <${process.env.SMTP_USER}>`,
    to: email,
    subject: '验证码 - GitStudy',
    html: `
      <div style="font-family: sans-serif; max-width: 400px; margin: 0 auto; padding: 20px;">
        <h2 style="color: #7c3aed;">GitStudy</h2>
        <p>您的验证码是：</p>
        <div style="background: #f3f4f6; padding: 20px; text-align: center; border-radius: 8px; margin: 20px 0;">
          <span style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #1f2937;">${code}</span>
        </div>
        <p style="color: #6b7280; font-size: 14px;">验证码 5 分钟内有效，请勿泄露给他人。</p>
      </div>
    `,
  });
}

export async function sendWelcomeEmail(email, nickname) {
  await transporter.sendMail({
    from: `"GitStudy" <${process.env.SMTP_USER}>`,
    to: email,
    subject: '欢迎加入 GitStudy！',
    html: `
      <div style="font-family: sans-serif; max-width: 400px; margin: 0 auto; padding: 20px;">
        <h2 style="color: #7c3aed;">欢迎，${nickname}！</h2>
        <p>感谢注册 GitStudy，通过做题学习 GitHub 开源项目的核心代码。</p>
        <p>开始你的学习之旅吧！</p>
      </div>
    `,
  });
}

export async function sendContactEmail(userEmail, message) {
  // 发送给管理员
  await transporter.sendMail({
    from: `"GitStudy" <${process.env.SMTP_USER}>`,
    to: 'gitstudyai@gmail.com',
    subject: '【用户反馈】GitStudy 收到新消息',
    html: `
      <div style="font-family: sans-serif; max-width: 500px; margin: 0 auto; padding: 20px;">
        <h2 style="color: #7c3aed;">收到用户反馈</h2>
        <div style="background: #f3f4f6; padding: 16px; border-radius: 8px; margin: 16px 0;">
          <p style="margin: 0 0 8px 0; color: #6b7280; font-size: 14px;">用户邮箱</p>
          <p style="margin: 0; color: #1f2937; font-weight: 500;">${userEmail}</p>
        </div>
        <div style="background: #f3f4f6; padding: 16px; border-radius: 8px; margin: 16px 0;">
          <p style="margin: 0 0 8px 0; color: #6b7280; font-size: 14px;">问题内容</p>
          <p style="margin: 0; color: #1f2937; white-space: pre-wrap;">${message}</p>
        </div>
        <p style="color: #6b7280; font-size: 12px; margin-top: 20px;">请及时回复用户</p>
      </div>
    `,
  });
}
