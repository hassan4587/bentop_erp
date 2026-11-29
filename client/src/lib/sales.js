import api from "./api";

export const saveCustomer = async (id, body) => (await (id ? api.put(`/customers/${id}`, body) : api.post("/customers", body))).data;
export const saveSale = async (id, body) => (await (id ? api.put(`/sales/${id}`, body) : api.post("/sales", body))).data;
export const confirmSale = async (id, body) => (await api.post(`/sales/${id}/confirm`, body)).data;
export const cancelSale = async (id) => (await api.post(`/sales/${id}/cancel`)).data;
export const payInvoice = async (id, body) => (await api.post(`/invoices/${id}/payments`, body)).data;
export const reversePayment = async (id, reason) => (await api.post(`/payments/${id}/reverse`, { reason })).data;

export function money(value, currency = "") {
  return `${currency} ${Number(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`.trim();
}
export function date(value) {
  return value ? new Date(value).toLocaleString() : "—";
}
export function queryString(values) {
  return new URLSearchParams(Object.entries(values).filter(([, value]) => value !== "" && value != null)).toString();
}
