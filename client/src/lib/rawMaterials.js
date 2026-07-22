import api from "./api";

export async function getRawMaterials() {
  const res = await api.get("/raw-materials");
  return res.data;
}

export async function createRawMaterial(data) {
  const res = await api.post("/raw-materials", data);
  return res.data;
}

export async function updateRawMaterial(id, data) {
  const res = await api.put(`/raw-materials/${id}`, data);
  return res.data;
}

export async function deleteRawMaterial(id) {
  await api.delete(`/raw-materials/${id}`);
}

export async function recordMovement(rawMaterialId, data) {
  const res = await api.post(
    `/stock-movement/${rawMaterialId}/movements`,
    data,
  );
  return res.data;
}

export async function getMovements(rawMaterialId) {
  const res = await api.get(`/stock-movement/${rawMaterialId}/movements`);
  return res.data;
}
