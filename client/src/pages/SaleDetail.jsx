import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import useApi from "../hooks/useApi";
import { cancelSale, confirmSale, money, date } from "../lib/sales";
import { Page, ErrorMessage, LoadState, Status, SaleLines } from "../components/sales/Common";

function Actions({ sale, reload }) {
  const navigate = useNavigate();
  const [dueDate, setDueDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  async function act(kind) {
    const message = kind === "confirm" ? "Confirm dispatch? This deducts finished stock and issues an invoice. This sale cannot then be edited or cancelled." : "Cancel this draft? Stock will not change.";
    if (!window.confirm(message)) return;
    setBusy(true); setError(null);
    try {
      if (kind === "confirm") {
        const result = await confirmSale(sale.id, dueDate ? { dueDate } : {});
        navigate(`/invoices/${result.invoice.id}`, { replace: true });
      } else { await cancelSale(sale.id); reload(); }
    } catch (err) { setError(err); } finally { setBusy(false); }
  }
  return <section className="sales-card print:hidden space-y-4">
    <h2 className="font-semibold">Ready to dispatch?</h2><p className="text-sm text-gray-600">Confirm only when goods leave stock. You can record cash or later payments on the invoice.</p>
    <ErrorMessage error={error} />
    <label className="block max-w-xs">Invoice due date (optional)<input className="sales-input" type="date" value={dueDate} disabled={busy} onChange={(e) => setDueDate(e.target.value)} /></label>
    <div className="flex flex-wrap gap-3"><button className="sales-primary" disabled={busy} onClick={() => act("confirm")}>{busy ? "Working…" : "Confirm & issue invoice"}</button><button className="sales-secondary" disabled={busy} onClick={() => act("cancel")}>Cancel draft</button></div>
  </section>;
}
export default function SaleDetail() {
  const { id } = useParams();
  const resource = useApi(`/sales/${id}`);
  const sale = resource.data;
  const customer = useApi(sale ? `/customers/${sale.customerId}` : null);
  return <Page title={sale?.number || "Sale details"} actions={<><Link className="sales-secondary" to="/sales">Back to sales</Link>{sale?.status === "DRAFT" && <Link className="sales-secondary" to={`/sales/${id}/edit`}>Edit draft</Link>}</>}>
    <LoadState resource={resource} />
    {sale && <>
      <div className="sales-card space-y-3"><Status value={sale.status} /><p>Customer: <Link className="sales-link" to={`/customers/${sale.customerId}`}>{sale.invoice?.customerName || customer.data?.name || `Customer #${sale.customerId}`}</Link></p><p className="text-sm text-gray-500">Created {date(sale.createdAt)}</p>
        <SaleLines items={sale.items} currency={sale.currency} /><p className="text-right font-semibold text-lg">Total: {money(sale.total, sale.currency)}</p>{sale.note && <p className="whitespace-pre-wrap">{sale.note}</p>}
      </div>
      {sale.status === "DRAFT" && <Actions key={sale.id} sale={sale} reload={resource.reload} />}
      {sale.invoice && <Link className="sales-primary" to={`/invoices/${sale.invoice.id}`}>Open invoice {sale.invoice.number}</Link>}
      {sale.status === "CANCELLED" && <p>This draft was cancelled. No stock was deducted.</p>}
    </>}
  </Page>;
}
