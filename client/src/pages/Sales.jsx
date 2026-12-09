import { Link, useSearchParams } from "react-router-dom";
import useApi from "../hooks/useApi";
import { money, date, queryString } from "../lib/sales";
import { Page, Pagination, Status, LoadState } from "../components/sales/Common";

export default function Sales({ invoices = false }) {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get("page")) || 1);
  const filters = { page, customerId: params.get("customerId"), status: invoices ? null : params.get("status"), search: params.get("search"), from: params.get("from"), to: params.get("to") };
  const resource = useApi(`/${invoices ? "invoices" : "sales"}?${queryString(filters)}`);
  function filter(key, value) {
    setParams((old) => { const next = new URLSearchParams(old); value ? next.set(key, value) : next.delete(key); next.delete("page"); return next; });
  }
  return <Page title={invoices ? "Invoices" : "Sales"} actions={<><Link className="sales-secondary" to={invoices ? "/sales" : "/invoices"}>{invoices ? "View sales" : "View invoices"}</Link><Link className="sales-primary" to="/sales/new">New sale</Link></>}>
    <p className="text-gray-600">{invoices ? "Open an invoice to collect payment or review its balance." : "Save a draft, then confirm when goods leave stock. Confirmation issues an invoice."}</p>
    <div className="flex flex-wrap items-end gap-4">
      <label className="text-sm">Search number<input className="sales-input" maxLength={100} value={filters.search || ""} onChange={(e) => filter("search", e.target.value)} /></label>
      {!invoices && <label className="text-sm">Status<select aria-label="Status" className="sales-input" value={filters.status || ""} onChange={(e) => filter("status", e.target.value)}><option value="">All statuses</option>{["DRAFT", "CONFIRMED", "CANCELLED"].map((s) => <option key={s}>{s}</option>)}</select></label>}
      <label className="text-sm">From<input className="sales-input" type="date" value={filters.from || ""} onChange={(e) => filter("from", e.target.value)} /></label>
      <label className="text-sm">To<input className="sales-input" type="date" value={filters.to || ""} onChange={(e) => filter("to", e.target.value)} /></label>
      <button className="sales-secondary" onClick={() => setParams({})}>Clear filters{filters.customerId ? ` (customer #${filters.customerId})` : ""}</button>
    </div>
    <LoadState resource={resource} />
    {resource.data && <><div className="sales-card overflow-x-auto"><table className="sales-table"><thead><tr><th>Number</th><th>Customer</th><th>Date</th><th>Status</th><th>Total</th>{invoices && <th>Balance</th>}</tr></thead>
      <tbody>{resource.data.data.map((row) => <tr key={row.id}>
        <td><Link className="sales-link" to={`/${invoices ? "invoices" : "sales"}/${row.id}`}>{row.number}</Link></td>
        <td>{invoices ? row.customerName : <Link className="sales-link" to={`/customers/${row.customerId}`}>{row.invoice?.customerName || `Customer #${row.customerId}`}</Link>}</td>
        <td>{date(invoices ? row.issuedAt : row.createdAt)}</td><td><Status value={invoices ? row.paymentStatus : row.status} /></td><td className="whitespace-nowrap">{money(row.total, row.currency)}</td>{invoices && <td className="whitespace-nowrap">{money(row.balanceDue, row.currency)}</td>}
      </tr>)}</tbody></table>{!resource.data.data.length && <p className="p-5 text-gray-500">No {invoices ? "invoices" : "sales"} found.</p>}</div>
      <Pagination page={page} count={resource.data.data.length} onChange={(value) => setParams((old) => { const next = new URLSearchParams(old); next.set("page", value); return next; })} /></>}
  </Page>;
}
