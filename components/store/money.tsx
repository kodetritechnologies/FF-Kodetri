/** An amount with the store's currency symbol: ₹1,250 or ₹1,250.50. */
export function money(symbol: string, value: number): string {
  return `${symbol}${value.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 })}`;
}

/** Price with the MRP struck through when on sale. */
export function Price({ symbol, price, mrp, from = false }: { symbol: string; price: number; mrp?: number; from?: boolean }) {
  return (
    <span className="store-price">
      {from ? <span className="small text-body-secondary me-1">From</span> : null}
      <strong>{money(symbol, price)}</strong>
      {mrp && mrp > price ? (
        <>
          <s className="text-body-secondary ms-2">{money(symbol, mrp)}</s>
          <span className="badge bg-danger-subtle text-danger ms-2">{Math.round(((mrp - price) / mrp) * 100)}% off</span>
        </>
      ) : null}
    </span>
  );
}
