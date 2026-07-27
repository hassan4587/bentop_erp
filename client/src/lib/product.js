import api from "./api";

export async function getProducts() {
  const res = await api.get("/products");
  return res.data;
}

export async function getProduct(id) {
  const res = await api.get(`/products/${id}`);
  return res.data;
}

export async function createProduct(data) {
  const res = await api.post("/products", data);
  return res.data;
}

export async function updateProduct(id, data) {
  const res = await api.put(`/products/${id}`, data);
  return res.data;
}

export async function deleteProduct(id) {
  await api.delete(`/products/${id}`);
}

export async function addBomItem(productId, data) {
  const res = await api.post(`/products/${productId}/bom`, data);
  return res.data;
}

export async function removeBomItem(productId, rawMaterialId) {
  await api.delete(`/products/${productId}/bom/${rawMaterialId}`);
}
