import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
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
  Image as ImageIcon,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../components/Dialog';
import Skeleton from '../components/Skeleton';
import useModal from '../hooks/useModal';
import { labelOf } from '../utils/format';
import usePageTitle from '../hooks/usePageTitle';
import MemberAvatar, { memberTone } from '../components/MemberAvatar';

export const DOC_CATEGORIES = ['Prescription', 'Lab Report', 'Scan/X-Ray', 'Discharge Summary', 'Vaccine Certificate', 'Other'];
const ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp,.doc,.docx';

// What kind of file it is, from its type or name, for the tile on each card.
const fileKind = (d) => {
  const t = `${d.fileType || ''} ${d.fileName || ''}`.toLowerCase();
  if (t.includes('pdf')) return { label: 'PDF', image: false };
  if (/image|\.(jpe?g|png|webp)/.test(t)) return { label: 'Image', image: true };
  if (/word|\.docx?/.test(t)) return { label: 'Word', image: false };
  return { label: 'File', image: false };
};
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
  'w-full px-3.5 py-2.5 rounded-xl bg-white border border-line text-base text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:border-brand-600 transition-all';
const labelCls = 'block text-sm font-semibold text-slate-700 mb-1.5';

// Fetch a document through the authenticated API and hand back a blob URL.
export const fetchDocumentBlobUrl = async (docId) => {
  const res = await api.get(`/documents/${docId}/file`, { responseType: 'blob' });
  return URL.createObjectURL(res.data);
};

export default function Documents() {
  usePageTitle('Documents');
  const dialog = useDialog();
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
  useModal(showUpload, () => setShowUpload(false));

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
    if (!(await dialog.confirm({ title: `Delete ${doc.title}?`, body: 'The file will be permanently removed.', confirmLabel: 'Delete', danger: true }))) return;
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
    <div className="px-4 sm:px-6 py-6 sm:py-8 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Documents</h1>
          <p className="text-base text-slate-600 mt-1">Prescriptions, lab reports and scans for each family member. Only your family can open them.</p>
        </div>
        <button
          onClick={openUpload}
          disabled={!hasMembers}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-brand-900 hover:bg-brand-800 disabled:opacity-50 text-white rounded-xl text-sm font-semibold cursor-pointer"
        >
          <Upload className="w-4 h-4" />
          <span>Upload document</span>
        </button>
      </div>

      {notice && (
        <div
          role={notice.type === 'error' ? 'alert' : 'status'}
          className={`fixed bottom-24 lg:bottom-5 right-5 left-5 sm:left-auto sm:max-w-sm z-[55] px-4 py-3 rounded-xl text-sm font-semibold flex items-center gap-2 shadow-pop border ${
            notice.type === 'error' ? 'bg-red-50 text-red-900 border-red-200' : 'bg-emerald-50 text-emerald-900 border-emerald-200'
          }`}
        >
          {notice.type === 'error' ? <XCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          <span>{notice.text}</span>
        </div>
      )}
      {loadError && <div className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-amber-50 text-amber-800">{loadError}</div>}

      {!hasMembers && !loading && (
        <div className="bg-white rounded-2xl p-8 text-center text-base text-slate-500 border border-line">
          Add a family member first, then you can upload their documents.
        </div>
      )}

      {hasMembers && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Member list */}
          <aside className="space-y-2">
            <span className="text-sm font-semibold text-slate-600">Family member</span>
            {[{ _id: 'all', fullName: 'Everyone', relation: 'All documents' }, ...members].map((m) => {
              const id = String(m._id);
              const count = id === 'all' ? docs.length : docs.filter((d) => memberOf(d) === id).length;
              const active = memberFilter === id;
              return (
                <button
                  key={id}
                  onClick={() => setMemberFilter(id)}
                  className={`w-full p-3 rounded-2xl text-left flex items-center justify-between gap-3 transition-all cursor-pointer ${
                    active ? 'bg-brand-900 text-white' : 'bg-white hover:bg-slate-50 text-slate-800 border border-line'
                  }`}
                >
                  {id === 'all' ? (
                    <span className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${active ? 'bg-white/15 text-white' : 'bg-brand-50 text-brand-700'}`} aria-hidden="true">
                      <Users className="w-4 h-4" />
                    </span>
                  ) : (
                    <MemberAvatar member={m} size="sm" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold truncate">{m.fullName}</div>
                    <div className={`text-xs ${active ? 'text-brand-300' : 'text-slate-500'}`}>{m.relation}</div>
                  </div>
                  <span
                    className={`text-xs font-semibold px-2 py-0.5 rounded-lg ${active ? 'bg-white/15' : 'bg-slate-100 text-slate-600'}`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </aside>

          {/* Documents */}
          <section className="lg:col-span-3 bg-white rounded-2xl p-5 sm:p-6 space-y-4 border border-line">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-1 flex-wrap">
                {['All', ...DOC_CATEGORIES].map((c) => {
                  const count = c === 'All' ? scoped.length : scoped.filter((d) => d.category === c).length;
                  return (
                    <button
                      key={c}
                      onClick={() => setCategoryFilter(c)}
                      className={`px-2.5 py-1.5 rounded-lg text-sm font-semibold cursor-pointer ${
                        categoryFilter === c ? 'bg-brand-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {c === 'All' ? 'All' : labelOf(c)} <span className="opacity-70">{count}</span>
                    </button>
                  );
                })}
              </div>
              <div className="relative md:w-56">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-white border border-line text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-600"
                  placeholder="Search documents"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>

            {loading ? (
              <Skeleton variant="cards" rows={4} />
            ) : visible.length === 0 ? (
              <div className="py-10 text-center space-y-3">
                <Folder className="w-10 h-10 text-slate-400 mx-auto" />
                <p className="text-base text-slate-600">
                  {docs.length === 0 ? 'No documents yet. Add prescriptions, lab reports or scans.' : 'No documents match this filter.'}
                </p>
                {docs.length === 0 && hasMembers && (
                  <button type="button" onClick={openUpload} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-slate-50 border border-line text-brand-800 text-sm font-semibold cursor-pointer">
                    <Upload className="w-4 h-4" /> Upload document
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {visible.map((d) => {
                  const busy = busyId === d._id;
                  return (
                    <div key={d._id} className="p-4 rounded-2xl border border-line bg-white hover:border-brand-300 transition-colors space-y-3">
                      <div className="flex items-start gap-3">
                        <div className="w-14 h-16 rounded-xl bg-canvas border border-line text-brand-800 flex flex-col items-center justify-center gap-1 shrink-0">
                          {fileKind(d).image ? <ImageIcon className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
                          <span className="text-xs font-bold text-slate-600">{fileKind(d).label}</span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <span className="text-sm font-semibold text-brand-700">{labelOf(d.category)}</span>
                          <h3 className="text-base font-semibold text-slate-900 line-clamp-2 leading-snug">{d.title}</h3>
                          <p className="text-xs text-slate-500">
                            {d.memberId?.fullName && <>{d.memberId.fullName} • </>}
                            {fmtDate(d.recordDate)}
                            {d.fileSize ? ` • ${fmtSize(d.fileSize)}` : ''}
                          </p>
                          {d.doctorOrLab && <p className="text-xs text-slate-500">{d.doctorOrLab}</p>}
                          {d.notes && <p className="text-xs text-slate-600 mt-1">{d.notes}</p>}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 pt-3 border-t border-line">
                        <button
                          disabled={busy}
                          onClick={() => openDoc(d)}
                          className="px-3 py-1.5 rounded-lg text-sm font-semibold text-brand-800 bg-brand-50 hover:bg-brand-100 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Eye className="w-4 h-4" /> View
                        </button>
                        <button
                          disabled={busy}
                          onClick={() => downloadDoc(d)}
                          className="px-3 py-1.5 rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-100 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Download className="w-4 h-4" /> Download
                        </button>
                        <Link
                          to={`/doctor-sharing?member=${memberOf(d)}&doc=${d._id}`}
                          className="px-3 py-1.5 rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-100 flex items-center gap-1.5"
                        >
                          <Share2 className="w-4 h-4" /> Share
                        </Link>
                        <button
                          disabled={busy}
                          onClick={() => deleteDoc(d)}
                          title="Delete"
                          aria-label={`Delete ${d.title}`}
                          className="ml-auto p-2 rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-4 h-4" />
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
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 sm:p-7 shadow-pop max-h-[92vh] overflow-y-auto space-y-4">
            <h2 className="text-xl font-semibold text-slate-900 flex items-center gap-2">
              <Upload className="w-5 h-5 text-brand-700" /> Upload document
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
                <input type="file" required accept={ACCEPT} onChange={onFile} className="w-full text-sm text-slate-700 file:mr-3 file:px-4 file:py-2 file:rounded-xl file:border file:border-line file:bg-white hover:file:bg-slate-50 file:text-sm file:font-semibold file:text-brand-800 file:cursor-pointer" />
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
                      <option key={c} value={c}>
                        {labelOf(c)}
                      </option>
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

              {formError && <div className="px-3 py-2 rounded-xl bg-rose-50 text-rose-800 text-sm font-semibold">{formError}</div>}

              <div className="flex justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowUpload(false)}
                  className="px-4 py-2 text-sm font-semibold text-slate-500 hover:text-slate-800 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="px-5 py-2.5 text-sm font-semibold bg-brand-900 hover:bg-brand-800 disabled:opacity-60 text-white rounded-xl cursor-pointer"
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
