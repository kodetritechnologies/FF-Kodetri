import { BuiltinScope } from "@/components/site/builtin-scope";
import { getSite } from "@/lib/site";
import { readCart } from "@/lib/store/cart";
import { authMethod, currentCustomer, isLocalAuthEnvironment } from "@/lib/store/customer-auth";
import { paymentOptions } from "@/lib/store/orders";
import { getRegisterFields } from "@/lib/store/register-form";
import { isStore } from "@/lib/store/site";
import { SiteAuthModal } from "./site-auth-modal";

/** Server loader that hydrates the universal Sign In / OTP Modal & Cart Drawer on every e-commerce storefront. */
export async function StoreAuthHost() {
  if (!(await isStore())) return null;
  const [site, method, isLocalOtp, customer, registerFields, cart] = await Promise.all([
    getSite(),
    authMethod(),
    isLocalAuthEnvironment(),
    currentCustomer(),
    getRegisterFields(),
    readCart(),
  ]);
  const payments = await paymentOptions(cart.subtotal);

  return (
    <BuiltinScope>
      <SiteAuthModal
        key={`${customer?.id ?? "guest"}:${method}`}
        siteName={site?.name ?? "Storefront"}
        initialMethod={method}
        initialIsLocalOtp={isLocalOtp}
        initialCustomer={
          customer ? { name: customer.name, email: customer.email, phone: customer.phone } : null
        }
        initialRegisterFields={registerFields}
        initialCart={cart}
        initialPayments={{ cod: payments.cod, online: payments.online, codPrepay: payments.codPrepay }}
      />
    </BuiltinScope>
  );
}
