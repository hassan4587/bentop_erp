import { useState } from "react";
import { createRawMaterial, updateRawMaterial } from "../lib/rawMaterials";

export default function AddRawMaterialModal({ material, onClose, onSaved }) {
  const isEditing = Boolean(material);

  const [name, setName] = useState(material?.name || "");
  const [unit, setUnit] = useState(material?.unit || "");
  const [reorderLevel, setReorderLevel] = useState(material?.reorderLevel ?? 0);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const payload = { name, unit, reorderLevel: Number(reorderLevel) };
      if (isEditing) {
        await updateRawMaterial(material.id, payload);
      } else {
        await createRawMaterial(payload);
      }
      onSaved();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to save");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-lg shadow-lg p-6 w-full max-w-md"
      >
        <h2 className="text-lg font-bold mb-4 text-gray-800">
          {isEditing ? "Edit Raw Material" : "Add Raw Material"}
        </h2>

        {error && (
          <div className="mb-4 text-sm text-red-600 bg-red-50 p-2 rounded">
            {error}
          </div>
        )}

        <label className="block mb-1 text-sm font-medium text-gray-700">
          Name
        </label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          className="w-full mb-4 px-3 py-2 border border-gray-300 rounded-md"
        />

        <label className="block mb-1 text-sm font-medium text-gray-700">
          Unit (e.g. kg, liters)
        </label>
        <input
          value={unit}
          onChange={(e) => setUnit(e.target.value)}
          required
          className="w-full mb-4 px-3 py-2 border border-gray-300 rounded-md"
        />

        <label className="block mb-1 text-sm font-medium text-gray-700">
          Reorder Level
        </label>
        <input
          type="number"
          min="0"
          step="any"
          value={reorderLevel}
          onChange={(e) => setReorderLevel(e.target.value)}
          className="w-full mb-6 px-3 py-2 border border-gray-300 rounded-md"
        />

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-md text-gray-600 hover:bg-gray-100"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
          >
            {submitting ? "Saving..." : "Save"}
          </button>
        </div>
      </form>
    </div>
  );
}
