import { money } from "../../lib/sales";
import { Link } from "react-router-dom";

export function ErrorMessage({ error }) {
  if (!error) return null;
  const body = error.response?.data;
  return <div role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800 my-4">
    <p>{typeof error === "string" ? error : body?.error || "Could not reach the server. Please try again."}</p>
    {error.response?.status === 401 && <Link className="underline" to="/login">Sign in again</Link>}
    {body?.details?.map((detail, i) => <p key={i}>{detail.field || detail.path?.join(".")}: {detail.message}</p>)}
    {body?.shortages?.map((s) => <p key={s.productId}>{s.product}: need {s.required} {s.unit}; available {s.available}.</p>)}
  </div>;
}
export function Page({ title, actions, children }) {
  return <main className="max-w-6xl mx-auto p-4 sm:p-8 space-y-5">
    <header className="flex flex-wrap justify-between items-center gap-3"><h1 className="text-2xl font-bold text-gray-800">{title}</h1><div className="flex flex-wrap gap-3 print:hidden">{actions}</div></header>
    {children}
  </main>;
}
export function Status({ value }) {
  const color = ["CONFIRMED", "PAID", "ACTIVE"].includes(value) ? "bg-green-100 text-green-800" : ["CANCELLED", "ARCHIVED", "REVERSED"].includes(value) ? "bg-gray-100 text-gray-600" : "bg-amber-100 text-amber-900";
  return <span className={`inline-block self-start rounded px-2 py-1 text-xs font-semibold ${color}`}>{value.replaceAll("_", " ")}</span>;
}
export function Pagination({ page, count, onChange }) {
  return <div className="flex items-center justify-end gap-4 print:hidden">
    <button className="sales-secondary" disabled={page === 1} onClick={() => onChange(page - 1)}>Previous</button>
    <span className="text-sm">Page {page}</span>
    <button className="sales-secondary" disabled={count < 25} onClick={() => onChange(page + 1)}>Next</button>
  </div>;
}
export function LoadState({ resource }) {
  if (resource.loading) return <p role="status">Loading…</p>;
  if (resource.error) return <><ErrorMessage error={resource.error} /><button className="sales-secondary" onClick={resource.reload}>Retry loading</button></>;
  return null;
}
export function SaleLines({ items, currency }) {
  return <div className="overflow-x-auto"><table className="sales-table"><thead><tr><th>Product</th><th>Quantity</th><th>Unit price ({currency})</th><th>Line total ({currency})</th></tr></thead>
    <tbody>{items.map((item) => <tr key={item.id}><td><Link className="sales-link" to={`/products/${item.productId}`}>{item.productName}</Link></td><td>{item.quantity} {item.unit}</td><td>{money(item.unitPrice)}</td><td>{money(item.lineTotal)}</td></tr>)}</tbody>
  </table></div>;
}
