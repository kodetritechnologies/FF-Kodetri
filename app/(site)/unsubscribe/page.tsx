import type { Metadata } from "next";
import { BuiltinScope } from "@/components/site/builtin-scope";
import { PageTitle } from "@/components/site/page-title";
import { readUnsubscribe } from "@/lib/marketing/send";
import { unsubscribeAction } from "./actions";

export const metadata: Metadata = {
  title: { absolute: "Unsubscribe" },
  description: "Manage marketing email preferences cleanly in one click.",
  robots: { index: false, follow: false },
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

/** Where the link at the bottom of marketing emails leads. */
export default async function UnsubscribePage({ searchParams }: Props) {
  const params = await searchParams;
  const a = first(params.a);
  const t = first(params.t);
  const address = a && t ? readUnsubscribe(a, t) : null;
  return (
    <BuiltinScope>
      <>
        <PageTitle title="Unsubscribe" />
        <div className="container py-5" style={{ maxWidth: 640 }}>
          {params.done && address ? (
            <div className="alert alert-success">
              <strong>{address}</strong> has been unsubscribed. You will not get marketing messages from us any more.
            </div>
          ) : address ? (
            <form action={unsubscribeAction} className="card card-body">
              <input type="hidden" name="a" value={a} />
              <input type="hidden" name="t" value={t} />
              <p>
                Stop marketing emails and messages to <strong>{address}</strong>?
              </p>
              <div>
                <button type="submit" className="btn btn-primary">
                  Yes, unsubscribe me
                </button>
              </div>
            </form>
          ) : (
            <div className="alert alert-warning">This unsubscribe link is not valid. Please use the link from the email you received.</div>
          )}
        </div>
      </>
    </BuiltinScope>
  );
}
