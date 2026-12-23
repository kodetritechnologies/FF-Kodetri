import { recaptchaKeys } from "@/lib/credentials";

/** The site key and the small loader, while reCAPTCHA is switched on under Credentials Setting. */
export async function RecaptchaTags() {
  const keys = await recaptchaKeys();
  if (!keys) return null;
  return (
    <>
      <meta name="site-recaptcha" content={keys.siteKey} />
      <script src="/site/recaptcha.js" async />
    </>
  );
}
