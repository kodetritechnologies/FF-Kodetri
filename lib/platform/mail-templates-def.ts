export const PLATFORM_MAIL_TEMPLATE_TYPES = [
  "admin_login_otp",
  "admin_register_otp",
  "super_admin_login_otp",
  "admin_password_reset",
  "admin_welcome",
  "custom",
] as const;

export const PLATFORM_SYSTEM_MAIL_TYPES: Record<
  string,
  { label: string; variables: Record<string, string> }
> = {
  admin_login_otp: {
    label: "Sent when an Admin requests a login OTP",
    variables: {
      name: "Admin first name",
      email: "Admin email address",
      code: "6-digit OTP",
      minutes: "OTP validity in minutes",
      site_name: "Website name",
    },
  },
  admin_register_otp: {
    label: "Sent when registering a new website to verify email via OTP",
    variables: {
      email: "Email address",
      code: "6-digit OTP",
      minutes: "OTP validity in minutes",
    },
  },
  super_admin_login_otp: {
    label: "Sent when a Super Admin requests a login OTP",
    variables: {
      name: "Super Admin name",
      email: "Super Admin email address",
      code: "6-digit OTP",
      minutes: "OTP validity in minutes",
    },
  },
  admin_password_reset: {
    label: "Sent when an Admin resets their password via platform mail",
    variables: {
      name: "First name",
      email: "Email address",
      link: "Reset link (valid 1 hour)",
      site_name: "Website name",
    },
  },
  admin_welcome: {
    label: "Sent after a new Admin website registration completes",
    variables: {
      name: "Admin first name",
      email: "Admin email address",
      site_name: "Website name",
      url: "Public website URL",
      admin_url: "Admin panel URL",
    },
  },
};

export interface DefaultPlatformTemplateSeed {
  title: string;
  type: (typeof PLATFORM_MAIL_TEMPLATE_TYPES)[number];
  subject: string;
  content: string;
}

/** Built-in responsive, Quill/richText-compatible default templates seeded for Super Admin. */
export const DEFAULT_PLATFORM_TEMPLATES: DefaultPlatformTemplateSeed[] = [
  {
    title: "Admin Registration Verification OTP",
    type: "admin_register_otp",
    subject: "{{code}} is your website registration verification OTP",
    content: [
      '<h2 style="color: #10261a; font-size: 20px; font-weight: 700;">Verify your email address</h2>',
      '<p>Hello,</p>',
      '<p>Use the 6-digit verification code below to confirm <strong>{{email}}</strong> on the <strong>Create Your Website</strong> setup wizard:</p>',
      '<blockquote style="background-color: #eef6ef; text-align: center;"><span style="color: #1d4a26; font-size: 28px; font-weight: 700;">{{code}}</span></blockquote>',
      '<p>This OTP is valid for <strong>{{minutes}} minutes</strong>. For your security, never share this verification code with anyone.</p>',
      '<p style="color: #5c6f62; font-size: 13px;">If you did not try to register a website, you can safely ignore this email.</p>',
    ].join(""),
  },
  {
    title: "Admin Login OTP",
    type: "admin_login_otp",
    subject: "{{code}} is your Admin sign-in OTP — {{site_name}}",
    content: [
      '<h2 style="color: #10261a; font-size: 20px; font-weight: 700;">Admin Panel Sign-In OTP</h2>',
      '<p>Hello <strong>{{name}}</strong>,</p>',
      '<p>We received a sign-in request for your Admin account (<strong>{{email}}</strong>) on <strong>{{site_name}}</strong>. Enter this 6-digit OTP to continue:</p>',
      '<blockquote style="background-color: #eef6ef; text-align: center;"><span style="color: #1d4a26; font-size: 28px; font-weight: 700;">{{code}}</span></blockquote>',
      '<p>This OTP expires in <strong>{{minutes}} minutes</strong>. Do not forward or share this code with anyone.</p>',
      '<p style="color: #5c6f62; font-size: 13px;">If you did not request this login OTP, no action is needed and your account remains safe.</p>',
    ].join(""),
  },
  {
    title: "Super Admin Login OTP",
    type: "super_admin_login_otp",
    subject: "{{code}} is your Super Admin security OTP",
    content: [
      '<h2 style="color: #10261a; font-size: 20px; font-weight: 700;">Platform Control Sign-In OTP</h2>',
      '<p>Hello <strong>{{name}}</strong>,</p>',
      '<p>Use the security OTP below to verify your <strong>Super Admin</strong> sign-in for <strong>{{email}}</strong>:</p>',
      '<blockquote style="background-color: #eef6ef; text-align: center;"><span style="color: #1d4a26; font-size: 28px; font-weight: 700;">{{code}}</span></blockquote>',
      '<p>Valid for <strong>{{minutes}} minutes</strong>. Treat this code as confidential and never share it.</p>',
      '<p style="color: #5c6f62; font-size: 13px;">If you did not initiate this request, check your Super Admin access settings immediately.</p>',
    ].join(""),
  },
  {
    title: "Admin Password Reset Link",
    type: "admin_password_reset",
    subject: "Reset your Admin password — {{site_name}}",
    content: [
      '<h2 style="color: #10261a; font-size: 20px; font-weight: 700;">Reset Your Password</h2>',
      '<p>Hello <strong>{{name}}</strong>,</p>',
      '<p>We received a password reset request for your Admin account (<strong>{{email}}</strong>) on <strong>{{site_name}}</strong>.</p>',
      '<p>Click the reset link below to choose a new password (valid for <strong>1 hour</strong>):</p>',
      '<blockquote style="background-color: #eef6ef; text-align: center;">{{link}}</blockquote>',
      '<p style="color: #5c6f62; font-size: 13px;">If you did not request a password reset, you can ignore this message and your current password will stay unchanged.</p>',
    ].join(""),
  },
  {
    title: "New Website Welcome Email",
    type: "admin_welcome",
    subject: "Your website {{site_name}} is ready!",
    content: [
      '<h2 style="color: #10261a; font-size: 20px; font-weight: 700;">Welcome to {{site_name}}</h2>',
      '<p>Hello <strong>{{name}}</strong>,</p>',
      '<p>Your new website <strong>{{site_name}}</strong> has been created and is ready to manage.</p>',
      '<ul><li><strong>Website URL:</strong> {{url}}</li><li><strong>Admin Panel:</strong> {{admin_url}}</li><li><strong>Admin Email:</strong> {{email}}</li></ul>',
      '<p>You can log in any time using your email and 6-digit OTP to customize pages, products, themes, and settings.</p>',
    ].join(""),
  },
];

export const platformTemplateTypeLabel = (type: string) => type.replace(/_/g, " ");
export const isPlatformTemplateType = (value: string) => /^[a-z][a-z0-9_]{1,59}$/.test(value);
