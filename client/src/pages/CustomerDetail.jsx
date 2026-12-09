import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import useApi from "../hooks/useApi";
import { saveCustomer, money } from "../lib/sales";
import { Page, ErrorMessage, LoadState } from "../components/sales/Common";

function CustomerForm({ customer }) {
  const navigate = useNavigate();
  const [name, setName] = useState(customer?.name || "");
  const [phone, setPhone] = useState(customer?.phone || "");
  const [email, setEmail] = useState(customer?.email || "");
  const [address, setAddress] = useState(customer?.billingAddress || "");
  const [active, setActive] = useState(customer?.active ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError(null);
    try {
      await saveCustomer(customer?.id, { name, phone: phone || null, email: email || null, billingAddress: address || null, active });
      navigate("/customers");
    } catch (err) { setError(err); } finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="sales-card max-w-2xl space-y-4">
    <ErrorMessage error={error} />
    <fieldset disabled={busy} className="space-y-4">
      <label className="block">Name<input className="sales-input" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="block">Phone<input className="sales-input" type="tel" maxLength={50} value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
      <label className="block">Email<input className="sales-input" type="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className="block">Billing address<textarea className="sales-input" maxLength={1000} value={address} onChange={(e) => setAddress(e.target.value)} /></label>
      <label className="flex gap-2 items-center"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Active — available for new sales</label>
      <button className="sales-primary" type="submit">{busy ? "Saving…" : "Save customer"}</button>
    </fieldset>
  </form>;
}
export default function CustomerDetail() {
  const { id } = useParams();
  const resource = useApi(id ? `/customers/${id}` : null);
  return <Page title={id ? "Customer details" : "New customer"} actions={<Link className="sales-secondary" to="/customers">Back to customers</Link>}>
    <LoadState resource={resource} />
    {(!id || resource.data) && <>
      {resource.data && <div className="sales-card"><h2 className="font-semibold mb-2">Outstanding balance</h2>
        {Object.keys(resource.data.balances).length ? Object.entries(resource.data.balances).map(([currency, amount]) => <p key={currency}>{money(amount, currency)}</p>) : <p>No invoices yet.</p>}
        <Link className="sales-link inline-block mt-3" to={`/sales?customerId=${id}`}>View customer sales</Link>
      </div>}
      <CustomerForm key={id || "new"} customer={resource.data} />
    </>}
  </Page>;
}
