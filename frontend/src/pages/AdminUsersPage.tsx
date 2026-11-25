import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon, IconButton } from "../components/Icon";
import {
  createAdminUserApi,
  deleteAdminUserApi,
  fetchAdminUsersApi,
  setUserActiveApi,
  updateAdminUserApi,
} from "../services/adminService";
import type { AdminUserPayload, ServerProfile } from "../types";
import { formatNumber } from "../utils/formatters";

type UserFormState = {
  name: string;
  email: string;
  password: string;
  rfidUid: string;
  birthDate: string;
  gender: string;
  weight: string;
  height: string;
  isActive: boolean;
};

function emptyForm(): UserFormState {
  return {
    name: "",
    email: "",
    password: "",
    rfidUid: "",
    birthDate: "",
    gender: "",
    weight: "",
    height: "",
    isActive: true,
  };
}

function formFromUser(user: ServerProfile | null): UserFormState {
  if (!user) return emptyForm();
  return {
    name: user.name,
    email: user.email,
    password: "",
    rfidUid: user.rfidUid ?? "",
    birthDate: user.birthDate ?? "",
    gender: user.gender ?? "",
    weight: user.weightKg != null ? String(user.weightKg) : "",
    height: user.heightCm != null ? String(user.heightCm) : "",
    isActive: user.isActive,
  };
}

/** Satu halaman CRUD user untuk admin: daftar, tambah, edit, hapus, aktif/nonaktif. */
export function AdminUsersPage() {
  const [users, setUsers] = useState<ServerProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<ServerProfile | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const list = await fetchAdminUsersApi();
      setUsers(list);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat daftar user");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return users;
    return users.filter(
      (user) =>
        user.name.toLowerCase().includes(needle) ||
        user.email.toLowerCase().includes(needle),
    );
  }, [users, query]);

  const openCreate = () => {
    setEditingUser(null);
    setFormOpen(true);
    setError("");
    setNotice("");
  };

  const openEdit = (user: ServerProfile) => {
    setEditingUser(user);
    setFormOpen(true);
    setError("");
    setNotice("");
  };

  const handleSaved = (saved: ServerProfile, isEdit: boolean) => {
    setUsers((list) => {
      const next = isEdit
        ? list.map((user) => (user.id === saved.id ? saved : user))
        : [...list, saved];
      return next.sort((a, b) => a.name.localeCompare(b.name));
    });
    setFormOpen(false);
    setEditingUser(null);
    setNotice(
      isEdit
        ? `User "${saved.name}" berhasil diperbarui.`
        : `User "${saved.name}" berhasil dibuat.`,
    );
  };

  const toggleActive = async (user: ServerProfile) => {
    setBusyId(user.id);
    setError("");
    try {
      const updated = await setUserActiveApi(user.id, !user.isActive);
      setUsers((list) =>
        list.map((item) => (item.id === updated.id ? updated : item)),
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal mengubah status user",
      );
    } finally {
      setBusyId(null);
    }
  };

  const removeUser = async (user: ServerProfile) => {
    if (!window.confirm(`Hapus user "${user.name}"? Tindakan ini permanen.`))
      return;
    setBusyId(user.id);
    setError("");
    setNotice("");
    try {
      await deleteAdminUserApi(user.id);
      setUsers((list) => list.filter((item) => item.id !== user.id));
      setNotice(`User "${user.name}" dihapus.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus user");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="admin-users">
      {error && (
        <div className="app-notice app-notice--error" role="alert">
          <span>{error}</span>
          <button
            aria-label="Tutup pesan"
            onClick={() => setError("")}
            type="button"
          >
            ×
          </button>
        </div>
      )}
      {notice && (
        <div className="app-notice app-notice--success" role="status">
          <span>{notice}</span>
          <button
            aria-label="Tutup pesan"
            onClick={() => setNotice("")}
            type="button"
          >
            ×
          </button>
        </div>
      )}

      <section className="panel">
        <div className="panel__header admin-users__header">
          <div>
            <p className="section-kicker">Manajemen akun</p>
            <h2>User Management</h2>
          </div>
          <div className="panel__actions">
            <input
              aria-label="Cari user"
              className="admin-search"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari nama atau email…"
              type="search"
              value={query}
            />
            <button
              className="primary-button admin-users__add"
              onClick={openCreate}
              type="button"
            >
              <Icon name="profile" size={18} />
              <span>Tambah User</span>
            </button>
          </div>
        </div>

        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Nama</th>
                <th>Email</th>
                <th>RFID</th>
                <th>Berat / Tinggi</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={6}>Memuat data user…</td>
                </tr>
              )}
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={6}>
                    {users.length === 0
                      ? "Belum ada user terdaftar."
                      : "Tidak ada user yang cocok dengan pencarian."}
                  </td>
                </tr>
              )}
              {filtered.map((user) => (
                <tr key={user.id}>
                  <td>{user.name}</td>
                  <td>{user.email}</td>
                  <td>{user.hasRfid ? (user.rfidUid ?? "Terdaftar") : "-"}</td>
                  <td>
                    {formatNumber(user.weightKg, "kg")} /{" "}
                    {formatNumber(user.heightCm, "cm")}
                  </td>
                  <td>
                    <span
                      className={`status-pill status-pill--${user.isActive ? "completed" : "abandoned"}`}
                    >
                      {user.isActive ? "Aktif" : "Nonaktif"}
                    </span>
                  </td>
                  <td>
                    <div className="table-actions">
                      <button
                        className="ghost-button"
                        onClick={() => openEdit(user)}
                        type="button"
                      >
                        Edit
                      </button>
                      <button
                        className="ghost-button"
                        disabled={busyId === user.id}
                        onClick={() => toggleActive(user)}
                        type="button"
                      >
                        {user.isActive ? "Nonaktifkan" : "Aktifkan"}
                      </button>
                      <button
                        className="danger-button table-actions__danger"
                        disabled={busyId === user.id}
                        onClick={() => removeUser(user)}
                        type="button"
                      >
                        Hapus
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {formOpen && (
        <UserFormModal
          onClose={() => {
            setFormOpen(false);
            setEditingUser(null);
          }}
          onSaved={handleSaved}
          user={editingUser}
        />
      )}
    </div>
  );
}

function UserFormModal({
  user,
  onClose,
  onSaved,
}: {
  user: ServerProfile | null;
  onClose: () => void;
  onSaved: (saved: ServerProfile, isEdit: boolean) => void;
}) {
  const isEdit = user !== null;
  const [form, setForm] = useState<UserFormState>(() => formFromUser(user));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const today = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const update = (field: keyof UserFormState, value: string | boolean) => {
    setForm((current) => ({ ...current, [field]: value }));
    setError("");
  };

  const save = async () => {
    const name = form.name.trim();
    const email = form.email.trim();
    const password = form.password.trim();
    const weight = Number(form.weight);
    const height = Number(form.height);

    if (!name) return setError("Nama wajib diisi.");
    if (!/^\S+@\S+\.\S+$/.test(email))
      return setError("Format email tidak valid.");
    if (!isEdit && password.length < 6)
      return setError("Password minimal 6 karakter.");
    if (isEdit && password && password.length < 6)
      return setError("Password baru minimal 6 karakter.");
    if (
      !form.weight ||
      !Number.isFinite(weight) ||
      weight < 20 ||
      weight > 300
    ) {
      return setError("Berat badan harus antara 20–300 kg.");
    }
    if (
      !form.height ||
      !Number.isFinite(height) ||
      height < 80 ||
      height > 250
    ) {
      return setError("Tinggi badan harus antara 80–250 cm.");
    }
    if (form.birthDate && form.birthDate > today) {
      return setError("Tanggal lahir tidak boleh di masa depan.");
    }

    const payload: AdminUserPayload = {
      name,
      email,
      rfidUid: form.rfidUid.trim() || null,
      birthDate: form.birthDate || null,
      gender: form.gender || null,
      weightKg: weight,
      heightCm: height,
      isActive: form.isActive,
    };
    if (password) payload.password = password;

    setSaving(true);
    setError("");
    try {
      const saved = user
        ? await updateAdminUserApi(user.id, payload)
        : await createAdminUserApi(payload);
      onSaved(saved, isEdit);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan user");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      role="presentation"
    >
      <div
        aria-labelledby="user-form-title"
        aria-modal="true"
        className="modal"
        role="dialog"
      >
        <div className="modal__header">
          <div>
            <p className="section-kicker">
              {isEdit ? "Ubah akun rider" : "Akun rider baru"}
            </p>
            <h2 id="user-form-title">{isEdit ? "Edit User" : "Tambah User"}</h2>
          </div>
          <IconButton icon="close" label="Tutup form" onClick={onClose} />
        </div>

        <div className="modal__body">
          <div className="profile-form admin-user-form">
            <label htmlFor="admin-user-name">Nama</label>
            <input
              id="admin-user-name"
              onChange={(event) => update("name", event.target.value)}
              placeholder="Nama lengkap rider"
              type="text"
              value={form.name}
            />

            <label htmlFor="admin-user-email">Email</label>
            <input
              autoComplete="off"
              id="admin-user-email"
              onChange={(event) => update("email", event.target.value)}
              placeholder="nama@email.com"
              type="email"
              value={form.email}
            />

            <label htmlFor="admin-user-password">
              Password
              {isEdit && (
                <span className="admin-form__hint">
                  {" "}
                  (kosongkan jika tidak diubah)
                </span>
              )}
            </label>
            <input
              autoComplete="new-password"
              id="admin-user-password"
              onChange={(event) => update("password", event.target.value)}
              placeholder={
                isEdit ? "Password baru (opsional)" : "Minimal 6 karakter"
              }
              type="password"
              value={form.password}
            />

            <div className="profile-form__row">
              <div>
                <label htmlFor="admin-user-rfid">RFID UID</label>
                <input
                  id="admin-user-rfid"
                  onChange={(event) => update("rfidUid", event.target.value)}
                  placeholder="Opsional"
                  type="text"
                  value={form.rfidUid}
                />
              </div>
              <div>
                <label htmlFor="admin-user-birth">Tanggal lahir</label>
                <input
                  id="admin-user-birth"
                  max={today}
                  onChange={(event) => update("birthDate", event.target.value)}
                  type="date"
                  value={form.birthDate}
                />
              </div>
            </div>

            <div className="profile-form__row">
              <div>
                <label htmlFor="admin-user-gender">Gender</label>
                <select
                  id="admin-user-gender"
                  onChange={(event) => update("gender", event.target.value)}
                  value={form.gender}
                >
                  <option value="">Pilih gender</option>
                  <option value="L">Laki-laki</option>
                  <option value="P">Perempuan</option>
                </select>
              </div>
              <div>
                <label htmlFor="admin-user-active">Status akun</label>
                <label className="checkbox-field" htmlFor="admin-user-active">
                  <input
                    checked={form.isActive}
                    id="admin-user-active"
                    onChange={(event) =>
                      update("isActive", event.target.checked)
                    }
                    type="checkbox"
                  />
                  <span>Akun aktif</span>
                </label>
              </div>
            </div>

            <div className="profile-form__row">
              <div>
                <label htmlFor="admin-user-weight">Berat (kg)</label>
                <input
                  id="admin-user-weight"
                  inputMode="decimal"
                  max="300"
                  min="20"
                  onChange={(event) => update("weight", event.target.value)}
                  placeholder="Contoh: 65"
                  step="0.1"
                  type="number"
                  value={form.weight}
                />
              </div>
              <div>
                <label htmlFor="admin-user-height">Tinggi (cm)</label>
                <input
                  id="admin-user-height"
                  inputMode="decimal"
                  max="250"
                  min="80"
                  onChange={(event) => update("height", event.target.value)}
                  placeholder="Contoh: 172"
                  step="0.1"
                  type="number"
                  value={form.height}
                />
              </div>
            </div>
          </div>

          {error && (
            <p className="profile-message profile-message--error" role="alert">
              {error}
            </p>
          )}
        </div>

        <div className="modal__footer">
          <button className="ghost-button" onClick={onClose} type="button">
            Batal
          </button>
          <button
            className="primary-button admin-modal__save"
            disabled={saving}
            onClick={save}
            type="button"
          >
            <span>
              {saving
                ? "Menyimpan…"
                : isEdit
                  ? "Simpan Perubahan"
                  : "Simpan User"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
