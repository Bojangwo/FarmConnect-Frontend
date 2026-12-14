import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { changePassword } from "../services/accountApi";
export default function ChangePassword() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirm: "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  let user;
  try {
    user = JSON.parse(sessionStorage.getItem("user"));
  } catch {
    user = null;
  }
  if (!user || !sessionStorage.getItem("token"))
    return <Navigate to="/login" replace />;
  function signOut(message) {
    sessionStorage.removeItem("token");
    sessionStorage.removeItem("user");
    navigate("/login", { replace: true, state: { message } });
  }
  async function submit(e) {
    e.preventDefault();
    setError("");
    if (form.newPassword !== form.confirm)
      return setError("Passwords do not match.");
    setBusy(true);
    try {
      await changePassword({
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      });
      signOut("Password updated. Sign in with your new password.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="min-h-screen bg-[#FAF9F4] p-6 grid place-items-center">
      <section className="w-full max-w-md rounded-2xl border border-[#E1E8DC] bg-white p-8 shadow-sm">
        <h1 className="font-serif text-3xl text-[#194C35]">Change Password</h1>
        <p className="my-4 text-sm text-[#718073]">
          {user.mustChangePassword
            ? "Choose a personal password before accessing your account."
            : "Keep your FarmConnect account secure."}{" "}
          Use at least 12 characters.
        </p>
        <form onSubmit={submit} className="space-y-4">
          {[
            ["currentPassword", "Current password"],
            ["newPassword", "New password"],
            ["confirm", "Confirm new password"],
          ].map(([key, label]) => (
            <label key={key} className="block text-sm">
              {label}
              <input
                className="mt-1 w-full rounded-xl border p-3"
                type="password"
                autoComplete={
                  key === "currentPassword"
                    ? "current-password"
                    : "new-password"
                }
                required
                minLength={key === "currentPassword" ? undefined : 12}
                value={form[key]}
                onChange={(e) =>
                  setForm((old) => ({ ...old, [key]: e.target.value }))
                }
              />
            </label>
          ))}
          {error && (
            <p role="alert" className="text-red-700 text-sm">
              {error}
            </p>
          )}
          <button
            disabled={busy}
            className="w-full rounded-xl bg-[#194C35] p-3 text-white"
          >
            {busy ? "Updating..." : "Update password"}
          </button>
        </form>
        <button
          disabled={busy}
          onClick={() => signOut()}
          className="mt-4 text-sm underline"
        >
          Sign out
        </button>
        {!user.mustChangePassword && (
          <button
            disabled={busy}
            onClick={() => navigate(-1)}
            className="ml-4 text-sm underline"
          >
            Go back
          </button>
        )}
      </section>
    </main>
  );
}
