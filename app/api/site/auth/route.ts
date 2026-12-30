import { z } from "zod";
import { assertSameOrigin, getClientIp } from "@/lib/http/request";
import { fail, ok, route } from "@/lib/http/response";
import { notify } from "@/lib/notifications";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { plainText } from "@/lib/security/sanitize";
import { mergeGuestCart, readCart } from "@/lib/store/cart";
import {
  authMethod,
  currentCustomer,
  CustomerAuthError,
  isLocalAuthEnvironment,
  registerCustomer,
  requestCode,
  signInWithPassword,
  signOutCustomer,
  verifyCode,
} from "@/lib/store/customer-auth";
import { getRegisterFields } from "@/lib/store/register-form";
import { isStore } from "@/lib/store/site";

export const dynamic = "force-dynamic";

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("login"),
    who: z.string().trim().min(1, "Please enter your email or mobile number.").max(150),
    password: z.string().max(200).optional().default(""),
    code: z.string().trim().max(12).optional().default(""),
  }),
  z.object({
    action: z.literal("register"),
    name: z.string().trim().min(1, "Please enter your full name.").max(120),
    email: z.string().trim().max(150).optional().default(""),
    phone: z.string().trim().max(30).optional().default(""),
    password: z.string().max(200).optional().default(""),
    confirm: z.string().max(200).optional().default(""),
    marketing: z.boolean().optional().default(false),
    extra: z.record(z.string(), z.unknown()).optional(),
  }),
  z.object({
    action: z.literal("logout"),
  }),
]);

/** Returns storefront customer auth configuration (method, custom signup fields, sign-in state). */
export const GET = route(async () => {
  const store = await isStore();
  if (!store) {
    return ok(
      { isStore: false, method: "email_password", isLocalOtp: false, signedIn: false, customer: null, registerFields: [] },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  const [method, isLocalOtp, customer, registerFields] = await Promise.all([
    authMethod(),
    isLocalAuthEnvironment(),
    currentCustomer(),
    getRegisterFields(),
  ]);
  return ok(
    {
      isStore: true,
      method,
      isLocalOtp,
      signedIn: Boolean(customer),
      customer: customer ? { name: customer.name, email: customer.email, phone: customer.phone } : null,
      registerFields,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
});

/** Handles modal Sign In, Create Account, OTP verification (123456 on localhost), and Sign Out. */
export const POST = route(async (request: Request) => {
  assertSameOrigin(request);
  await enforceRateLimit({
    scope: "site-auth",
    identifier: getClientIp(request.headers),
    max: 40,
    windowMs: 60_000,
  });

  if (!(await isStore())) {
    return fail("Store checkout is switched off on this website.", 404, "store_off");
  }

  const body = await request.json().catch(() => ({}));
  const data = postSchema.parse(body);
  const [method, isLocalOtp] = await Promise.all([authMethod(), isLocalAuthEnvironment()]);

  try {
    if (data.action === "logout") {
      await signOutCustomer();
      return ok({ isStore: true, signedIn: false, customer: null, cart: await readCart() });
    }

    if (data.action === "login") {
      if (method === "email_password") {
        await signInWithPassword(data.who, data.password);
      } else if (!data.code) {
        await requestCode(data.who);
        return ok({
          isStore: true,
          signedIn: false,
          step: "code",
          who: data.who,
          method,
          isLocalOtp,
          message: "If an account exists, a 6-digit OTP has been sent. Enter it below.",
        });
      } else {
        await verifyCode(data.who, data.code);
      }
      const customer = await currentCustomer();
      if (customer) await mergeGuestCart(customer.id);
      const cart = await readCart();
      return ok({
        isStore: true,
        signedIn: Boolean(customer),
        customer: customer ? { name: customer.name, email: customer.email, phone: customer.phone } : null,
        cart,
      });
    }

    if (method === "email_password" && data.password !== data.confirm) {
      return fail("Passwords do not match. Please try again.", 400, "auth_error");
    }

    const cleanName = plainText(data.name);
    const res = await registerCustomer({
      name: cleanName,
      email: data.email,
      phone: data.phone,
      password: data.password,
      marketing: data.marketing,
      extra: data.extra ?? {},
    });

    void notify(
      "customer_registration",
      {
        subject: `New customer: ${cleanName}`,
        text: `${cleanName} (${data.email || data.phone}) created an account.`,
        link: "/admin/customers",
      },
      { inbox: { module: "Customer", icon: "person-plus", href: "/admin/customers" } },
    );

    if (res.next === "code") {
      return ok({
        isStore: true,
        signedIn: false,
        step: "code",
        who: res.who ?? (method === "mobile_otp" ? data.phone : data.email),
        method,
        isLocalOtp,
        message: "Account created! Enter the 6-digit OTP to finish signing in.",
      });
    }

    const customer = await currentCustomer();
    if (customer) await mergeGuestCart(customer.id);
    const cart = await readCart();
    return ok({
      isStore: true,
      signedIn: Boolean(customer),
      customer: customer ? { name: customer.name, email: customer.email, phone: customer.phone } : null,
      cart,
    });
  } catch (error) {
    if (error instanceof CustomerAuthError) {
      return fail(error.message, 400, "auth_error");
    }
    throw error;
  }
});
