import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  Upload,
  Search,
  Eye,
  Download,
  Trash2,
  CheckCircle2,
  XCircle,
  Share2,
  Folder,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

export const DOC_CATEGORIES = ['Prescription', 'Lab Report', 'Scan/X-Ray', 'Discharge Summary', 'Vaccine Certificate', 'Other'];
const ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp,.doc,.docx';
const MAX_BYTES = 15 * 1024 * 1024;

const fmtSize = (bytes) => {
  if (!bytes && bytes !== 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const fmtDate = (d) => {
  if (!d) return '';
  const date = new Date(d);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};

const inputCls =
  'w-full px-3.5 py-2.5 rounded-xl bg-slate-50 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#008985] focus:bg-white transition-all';
const labelCls = 'block text-[11px] font-bold text-slate-700 uppercase mb-1';

// Fetch a document through the authenticated API and hand back a blob URL.
export const fetchDocumentBlobUrl = async (docId) => {
  const res = await api.get(`/documents/${docId}/file`, { responseType: 'blob' });
  return URL.createObjectURL(res.data);
};

export default function Documents() {
  const { members } = useAuth();
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [memberFilter, setMemberFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState(null);
  const [busyId, setBusyId] = useState('');

  const [showUpload, setShowUpload] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({ memberId: '', title: '', category: 'Prescription', doctorOrLab: '', recordDate: '', notes: '', file: null });

  const showNotice = (type, text) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 4500);
  };

  const load = useCallback(async () => {
    try {
      const res = await api.get('/documents');
      setDocs(res.data.documents || []);
      setLoadError('');
    } catch (err) {
      setLoadError(err.response?.data?.message || 'Could not load documents. Check your connection and refresh.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const memberOf = (d) => String(d.memberId?._id || d.memberId);

  const scoped = useMemo(() => docs.filter((d) => memberFilter === 'all' || memberOf(d) === memberFilter), [docs, memberFilter]);

  const visible = scoped.filter((d) => {
    if (categoryFilter !== 'All' && d.category !== categoryFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [d.title, d.doctorOrLab, d.notes, d.fileName].some((v) => (v || '').toLowerCase().includes(q));
  });

  // ---- view / download
  const openDoc = async (doc) => {
    // Open the tab synchronously so popup blockers allow it, then point it at the file.
    const win = window.open('', '_blank');
    setBusyId(doc._id);
    try {
      const url = await fetchDocumentBlobUrl(doc._id);
      if (win) win.location.href = url;
      else window.location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      if (win) win.close();
      showNotice('error', 'Could not open this document. It may have been removed.');
    } finally {
      setBusyId('');
    }
  };

  const downloadDoc = async (doc) => {
    setBusyId(doc._id);
    try {
      const url = await fetchDocumentBlobUrl(doc._id);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.fileName || doc.title;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (err) {
      showNotice('error', 'Could not download this document.');
    } finally {
      setBusyId('');
    }
  };

  const deleteDoc = async (doc) => {
    if (!window.confirm(`Delete "${doc.title}"? The file will be permanently removed.`)) return;
    setBusyId(doc._id);
    try {
      await api.delete(`/documents/${doc._id}`);
      showNotice('success', `"${doc.title}" was deleted.`);
      await load();
    } catch (err) {
      showNotice('error', err.response?.data?.message || 'Could not delete the document.');
    } finally {
      setBusyId('');
    }
  };

  // ---- upload
  const openUpload = () => {
    setForm({
      memberId: memberFilter !== 'all' ? memberFilter : members?.[0]?._id || '',
      title: '',
      category: categoryFilter !== 'All' ? categoryFilter : 'Prescription',
      doctorOrLab: '',
      recordDate: '',
      notes: '',
      file: null,
    });
    setFormError('');
    setShowUpload(true);
  };

  const onFile = (e) => {
    const file = e.target.files?.[0] || null;
    setFormError('');
    if (file && file.size > MAX_BYTES) {
      setFormError('File is too large (maximum 15 MB).');
      e.target.value = '';
      setForm((f) => ({ ...f, file: null }));
      return;
    }
    setForm((f) => ({ ...f, file, title: f.title || (file ? file.name.replace(/\.[^.]+$/, '') : '') }));
  };

  const submitUpload = async (e) => {
    e.preventDefault();
    if (!form.file) {
      setFormError('Choose a file to upload.');
      return;
    }
    setUploading(true);
    setFormError('');
    const fd = new FormData();
    fd.append('file', form.file);
    fd.append('memberId', form.memberId);
    fd.append('title', form.title.trim());
    fd.append('category', form.category);
    if (form.doctorOrLab.trim()) fd.append('doctorOrLab', form.doctorOrLab.trim());
    if (form.recordDate) fd.append('recordDate', form.recordDate);
    if (form.notes.trim()) fd.append('notes', form.notes.trim());
    try {
      await api.post('/documents', fd);
      setShowUpload(false);
      showNotice('success', `"${form.title.trim() || form.file.name}" was uploaded.`);
      await load();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Upload failed. Check your connection and try again.');
    } finally {
      setUploading(false);
    }
  };

  const hasMembers = members && members.length > 0;

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto space-y-6 bg-[#EDF5F4] min-h-screen">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#008985]">Documents</span>
          <h1 className="text-2xl font-black tracking-tight text-slate-900 flex items-center gap-2.5">Medical Document Vault</h1>
          <p className="text-xs text-slate-500 mt-1">Prescriptions, lab reports and scans for each family member. Only your family can open them.</p>
        </div>
        <button
          onClick={openUpload}
          disabled={!hasMembers}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#013A40] hover:bg-[#024D55] disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
        >
          <Upload className="w-4 h-4" />
          <span>Upload Document</span>
        </button>
      </div>

      {notice && (
        <div
          className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm ${
            notice.type === 'error' ? 'bg-rose-50 text-rose-800' : 'bg-emerald-50 text-emerald-800'
          }`}
        >
          {notice.type === 'error' ? <XCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          <span>{notice.text}</span>
        </div>
      )}
      {loadError && <div className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-amber-50 text-amber-800">{loadError}</div>}

      {!hasMembers && !loading && (
        <div className="bg-white rounded-3xl p-8 text-center text-sm text-slate-500 shadow-sm">
          Add a family member first, then you can upload their documents.
        </div>
      )}

      {hasMembers && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Member list */}
          <aside className="space-y-2">
            <span className="text-[11px] font-bold uppercase text-slate-500">Family member</span>
            {[{ _id: 'all', fullName: 'Everyone', relation: 'All documents' }, ...members].map((m) => {
              const id = String(m._id);
              const count = id === 'all' ? docs.length : docs.filter((d) => memberOf(d) === id).length;
              const active = memberFilter === id;
              return (
                <button
                  key={id}
                  onClick={() => setMemberFilter(id)}
                  className={`w-full p-3 rounded-2xl text-left flex items-center justify-between gap-2 transition-all cursor-pointer ${
                    active ? 'bg-[#013A40] text-white shadow-md' : 'bg-white hover:bg-slate-50 text-slate-800 shadow-xs'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{m.fullName}</div>
                    <div className={`text-[11px] ${active ? 'text-[#80CED7]' : 'text-slate-500'}`}>{m.relation}</div>
                  </div>
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${active ? 'bg-white/15' : 'bg-slate-100 text-slate-600'}`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </aside>

          {/* Documents */}
          <section className="lg:col-span-3 bg-white rounded-3xl p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-1 flex-wrap">
                {['All', ...DOC_CATEGORIES].map((c) => {
                  const count = c === 'All' ? scoped.length : scoped.filter((d) => d.category === c).length;
                  return (
                    <button
                      key={c}
                      onClick={() => setCategoryFilter(c)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                        categoryFilter === c ? 'bg-[#013A40] text-white' : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {c} <span className="opacity-60">{count}</span>
                    </button>
                  );
                })}
              </div>
              <div className="relative md:w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-50 text-xs focus:outline-none focus:ring-2 focus:ring-[#008985]"
                  placeholder="Search documents"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>

            {loading ? (
              <p className="text-xs text-slate-400">Loading…</p>
            ) : visible.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <Folder className="w-10 h-10 text-slate-300 mx-auto" />
                <p className="text-sm text-slate-500">{docs.length === 0 ? 'No documents uploaded yet.' : 'No documents match this filter.'}</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {visible.map((d) => {
                  const busy = busyId === d._id;
                  return (
                    <div key={d._id} className="p-4 rounded-2xl border border-slate-200 bg-[#FBFDFD] space-y-2">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#E6F7F3] text-[#008985] flex items-center justify-center shrink-0">
                          <FileText className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <span className="text-[10px] font-bold uppercase text-[#008985]">{d.category}</span>
                          <h3 className="text-sm font-bold text-slate-900 line-clamp-2 leading-snug">{d.title}</h3>
                          <p className="text-[11px] text-slate-500">
                            {d.memberId?.fullName && <>{d.memberId.fullName} • </>}
                            {fmtDate(d.recordDate)}
                            {d.fileSize ? ` • ${fmtSize(d.fileSize)}` : ''}
                          </p>
                          {d.doctorOrLab && <p className="text-[11px] text-slate-500">{d.doctorOrLab}</p>}
                          {d.notes && <p className="text-[11px] text-slate-600 mt-1">{d.notes}</p>}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 pt-2 border-t border-slate-100">
                        <button
                          disabled={busy}
                          onClick={() => openDoc(d)}
                          className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-[#008985] hover:bg-[#E6F7F3] flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Eye className="w-3.5 h-3.5" /> View
                        </button>
                        <button
                          disabled={busy}
                          onClick={() => downloadDoc(d)}
                          className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-slate-600 hover:bg-slate-100 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Download className="w-3.5 h-3.5" /> Download
                        </button>
                        <Link
                          to={`/doctor-sharing?member=${memberOf(d)}&doc=${d._id}`}
                          className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-slate-600 hover:bg-slate-100 flex items-center gap-1"
                        >
                          <Share2 className="w-3.5 h-3.5" /> Share
                        </Link>
                        <button
                          disabled={busy}
                          onClick={() => deleteDoc(d)}
                          title="Delete"
                          className="ml-auto p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Upload modal */}
      {showUpload && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl max-h-[92vh] overflow-y-auto space-y-4">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Upload className="w-5 h-5 text-[#008985]" /> Upload Document
            </h2>
            <form onSubmit={submitUpload} className="space-y-3.5">
              <div>
                <label className={labelCls}>For</label>
                <select required className={inputCls} value={form.memberId} onChange={(e) => setForm({ ...form, memberId: e.target.value })}>
                  {(members || []).map((m) => (
                    <option key={m._id} value={m._id}>
                      {m.fullName} ({m.relation})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>File (PDF, image or Word, max 15 MB)</label>
                <input type="file" required accept={ACCEPT} onChange={onFile} className="w-full text-xs" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Title</label>
                  <input
                    required
                    maxLength={150}
                    className={inputCls}
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelCls}>Category</label>
                  <select className={inputCls} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                    {DOC_CATEGORIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Doctor / lab (optional)</label>
                  <input
                    maxLength={150}
                    className={inputCls}
                    value={form.doctorOrLab}
                    onChange={(e) => setForm({ ...form, doctorOrLab: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelCls}>Report date (optional)</label>
                  <input
                    type="date"
                    max={new Date().toLocaleDateString('en-CA')}
                    className={inputCls}
                    value={form.recordDate}
                    onChange={(e) => setForm({ ...form, recordDate: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <label className={labelCls}>Notes (optional)</label>
                <input maxLength={500} className={inputCls} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </div>

              {formError && <div className="px-3 py-2 rounded-xl bg-rose-50 text-rose-800 text-xs font-semibold">{formError}</div>}

              <div className="flex justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowUpload(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-slate-800 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="px-5 py-2.5 text-xs font-bold bg-[#013A40] hover:bg-[#024D55] disabled:opacity-60 text-white rounded-xl shadow-sm cursor-pointer"
                >
                  {uploading ? 'Uploading…' : 'Upload'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
