import api from "./api";

export async function createBatch(data) {
  const res = await api.post("/production-batches", data);
  return res.data;
}

export async function getBatchHistory(productId) {
  const res = await api.get(`/production-batches/product/${productId}`);
  return res.data;
}
