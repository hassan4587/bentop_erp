import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import useApi from "../hooks/useApi";
import { payInvoice, reversePayment, money, date } from "../lib/sales";
import { Page, ErrorMessage, LoadState, Status, SaleLines } from "../components/sales/Common";

function PaymentForm({ invoice, reload }) {
  const storageKey = `bentop-pending-payment-${invoice.id}`;
  const [pending, setPending] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(storageKey)) || null; } catch { return null; }
  });
  const [amount, setAmount] = useState(pending?.amount || "");
  const [method, setMethod] = useState(pending?.method || "CASH");
  const [reference, setReference] = useState(pending?.reference || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError(null);
    const body = pending || { amount, method, reference: reference || null, idempotencyKey: crypto.randomUUID() };
    try {
      // Keep the same request across timeouts/reloads until its result is known.
      sessionStorage.setItem(storageKey, JSON.stringify(body));
      setPending(body);
      await payInvoice(invoice.id, body);
      sessionStorage.removeItem(storageKey);
      setPending(null);
      reload();
    } catch (err) {
      setError(err);
      if (err.response?.status >= 400 && err.response.status < 500) {
        sessionStorage.removeItem(storageKey);
        setPending(null);
      }
    } finally { setBusy(false); }
  }
  if (!pending && Number(invoice.balanceDue) === 0) return <p className="sales-card text-green-800">This invoice is fully paid.</p>;
  return <form onSubmit={submit} className="sales-card space-y-4 print:hidden">
    <h2 className="font-semibold">Record payment</h2><p>Outstanding: {money(invoice.balanceDue, invoice.currency)}</p>
    <ErrorMessage error={error} />
    {pending && <p className="text-amber-800 text-sm">A payment request is awaiting confirmation. Retry the same payment to check its result safely.</p>}
    <fieldset disabled={busy || Boolean(pending)} className="grid sm:grid-cols-3 gap-4">
      <label>Amount ({invoice.currency})<input className="sales-input" type="number" required min="0.01" step="0.01" max={invoice.balanceDue} value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
      <label>Method<select aria-label="Method" className="sales-input" value={method} onChange={(e) => setMethod(e.target.value)}>{["CASH", "BANK_TRANSFER", "CARD", "OTHER"].map((value) => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}</select></label>
      <label>Reference (optional)<input className="sales-input" maxLength={200} value={reference} onChange={(e) => setReference(e.target.value)} /></label>
    </fieldset>
    <button className="sales-primary" disabled={busy} type="submit">{busy ? "Recording…" : pending ? "Retry payment" : "Record payment"}</button>
  </form>;
}
function Reversal({ payment, reload }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  async function submit(e) {
    e.preventDefault();
    if (!window.confirm("Reverse this payment entry? The amount will become due again. This does not issue a refund.")) return;
    setBusy(true); setError(null);
    try { await reversePayment(payment.id, reason); reload(); }
    catch (err) { setError(err); } finally { setBusy(false); }
  }
  return <details className="print:hidden"><summary className="cursor-pointer text-red-700">Reverse entry</summary>
    <form onSubmit={submit} className="mt-3 space-y-2 min-w-48"><ErrorMessage error={error} />
      <label className="block">Reason<input className="sales-input" required maxLength={500} disabled={busy} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
      <button className="sales-secondary" disabled={busy} type="submit">{busy ? "Reversing…" : "Confirm reversal"}</button>
    </form></details>;
}
export default function InvoiceDetail() {
  const { id } = useParams();
  const resource = useApi(`/invoices/${id}`);
  const invoice = resource.data;
  return <Page title={invoice?.number || "Invoice"} actions={<><Link className="sales-secondary" to="/invoices">All invoices</Link>{invoice && <><Link className="sales-secondary" to={`/sales/${invoice.saleId}`}>View sale</Link><button className="sales-secondary" onClick={resource.reload}>Refresh</button><button className="sales-secondary" onClick={() => window.print()}>Print invoice</button></>}</>}>
    <LoadState resource={resource} />
    {invoice && <>
      <section className="sales-card space-y-4">
        <div className="flex flex-wrap justify-between gap-4"><div><h2 className="font-bold text-xl">Bentop ERP — Invoice</h2><p>{invoice.number}</p><p className="text-sm text-gray-600">Issued: {date(invoice.issuedAt)}</p><p className="text-sm text-gray-600">Due date: {invoice.dueDate ? invoice.dueDate.slice(0, 10) : "Not specified"}</p></div><Status value={invoice.paymentStatus} /></div>
        <div><p className="text-sm text-gray-500">Bill to</p><p className="font-semibold">{invoice.customerName}</p><p className="whitespace-pre-wrap">{invoice.billingAddress}</p><p>{invoice.customerPhone}</p><p>{invoice.customerEmail}</p></div>
        <SaleLines items={invoice.sale.items} currency={invoice.currency} />
        <dl className="ml-auto max-w-sm grid grid-cols-2 gap-2"><dt>Total</dt><dd className="text-right">{money(invoice.total, invoice.currency)}</dd><dt>Paid</dt><dd className="text-right">{money(invoice.paidAmount, invoice.currency)}</dd><dt className="font-semibold">Balance due</dt><dd className="text-right font-semibold">{money(invoice.balanceDue, invoice.currency)}</dd></dl>
        {invoice.sale.note && <p className="whitespace-pre-wrap text-sm">Note: {invoice.sale.note}</p>}
      </section>
      <PaymentForm key={invoice.id} invoice={invoice} reload={resource.reload} />
      <section className="sales-card"><h2 className="font-semibold mb-4">Payment history</h2>
        {!invoice.payments.length ? <p className="text-gray-500">No payments recorded.</p> : <div className="overflow-x-auto"><table className="sales-table"><thead><tr><th>Date</th><th>Amount</th><th>Method / reference</th><th>Status</th><th className="print:hidden">Action</th></tr></thead><tbody>
          {invoice.payments.map((p) => <tr key={p.id}><td>{date(p.paidAt)}</td><td className="whitespace-nowrap">{money(p.amount, invoice.currency)}</td><td>{p.method.replaceAll("_", " ")}<p className="text-gray-500">{p.reference}</p></td><td>{p.reversedAt ? <><Status value="REVERSED" /><p className="text-xs mt-2">{p.reversalReason}<br />{date(p.reversedAt)}</p></> : "Recorded"}</td><td className="print:hidden">{!p.reversedAt && <Reversal payment={p} reload={resource.reload} />}</td></tr>)}
        </tbody></table></div>}
      </section>
    </>}
  </Page>;
}
