import Link from "next/link";
import { BuiltinScope } from "@/components/site/builtin-scope";
import { cartCount } from "@/lib/store/cart";
import { currentCustomer } from "@/lib/store/customer-auth";
import { isStore } from "@/lib/store/site";

/** Cart and account buttons, on every page of a store website (built-in design and themes). */
export async function StoreDock() {
  if (!(await isStore())) return null;
  const [count, customer] = await Promise.all([cartCount(), currentCustomer()]);
  return (
    <BuiltinScope>
      <nav className="store-dock" aria-label="Shop">
        <Link href="/shop" aria-label="Shop">
          <i className="bi bi-shop" aria-hidden="true" />
          <span className="d-none d-sm-inline">Shop</span>
        </Link>
        <Link href={customer ? "/account" : "/account/login"} aria-label={customer ? "My account" : "Sign in"}>
          <i className="bi bi-person" aria-hidden="true" />
          <span className="d-none d-sm-inline">{customer ? customer.name.split(" ")[0] : "Sign in"}</span>
        </Link>
        <Link href="/cart" aria-label={`Cart, ${count} item(s)`} data-testid="dock-cart">
          <i className="bi bi-bag" aria-hidden="true" />
          Cart {count ? <span className="badge rounded-pill" data-testid="dock-count">{count}</span> : null}
        </Link>
      </nav>
    </BuiltinScope>
  );
}
