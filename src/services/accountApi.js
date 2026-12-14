const base = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
async function request(path, method, body) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${sessionStorage.getItem("token")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "Request failed.");
  return data;
}
export const createDeliveryAgent = (body) =>
  request("/admin/delivery-agents", "POST", body);
export const resetAgentPassword = (id, temporaryPassword) =>
  request(`/admin/delivery-agents/${id}/password`, "PATCH", {
    temporaryPassword,
  });
export const changePassword = (body) =>
  request("/auth/change-password", "PATCH", body);
