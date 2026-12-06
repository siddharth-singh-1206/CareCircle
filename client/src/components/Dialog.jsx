import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Info } from 'lucide-react';

// In-app replacements for window.confirm / window.prompt / window.alert.
// Each returns a promise, so call sites read the same as before:
//   if (!(await confirm({ title, body, confirmLabel, danger: true }))) return;
//   const value = await prompt({ title, label, defaultValue, inputType: 'number' }); // null when cancelled
const DialogContext = createContext(null);

export function useDialog() {
  const ctx = useContext(DialogContext);
  if (!ctx) throw new Error('useDialog must be used inside <DialogProvider>');
  return ctx;
}

export function DialogProvider({ children }) {
  const [dialog, setDialog] = useState(null);

  const open = useCallback(
    (kind, opts) =>
      new Promise((resolve) => {
        setDialog({ kind, ...opts, resolve });
      }),
    []
  );

  const api = useRef({
    confirm: (opts) => open('confirm', opts),
    prompt: (opts) => open('prompt', opts),
    alert: (opts) => open('alert', opts),
  }).current;

  const close = (result) => {
    dialog?.resolve(result);
    setDialog(null);
  };

  return (
    <DialogContext.Provider value={api}>
      {children}
      {dialog && <DialogView dialog={dialog} onClose={close} />}
    </DialogContext.Provider>
  );
}

function DialogView({ dialog, onClose }) {
  const { kind, title, body, label, defaultValue = '', inputType = 'text', readOnly = false, danger = false } = dialog;
  const confirmLabel = dialog.confirmLabel || (kind === 'alert' ? 'OK' : kind === 'prompt' && readOnly ? 'Done' : 'Confirm');
  const cancelLabel = dialog.cancelLabel || 'Cancel';
  const [value, setValue] = useState(String(defaultValue));
  const [error, setError] = useState('');
  const inputRef = useRef(null);
  const confirmRef = useRef(null);
  const previousFocus = useRef(document.activeElement);

  const cancelResult = kind === 'confirm' ? false : kind === 'prompt' ? null : undefined;

  useEffect(() => {
    if (kind === 'prompt') {
      inputRef.current?.focus();
      inputRef.current?.select();
    } else {
      confirmRef.current?.focus();
    }
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose(cancelResult);
      }
    };
    document.addEventListener('keydown', onKey, true);
    const prev = previousFocus.current;
    return () => {
      document.removeEventListener('keydown', onKey, true);
      if (prev && typeof prev.focus === 'function') prev.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = (e) => {
    e.preventDefault();
    if (kind === 'prompt' && !readOnly) {
      const msg = dialog.validate ? dialog.validate(value) : '';
      if (msg) {
        setError(msg);
        return;
      }
      onClose(value);
      return;
    }
    onClose(kind === 'confirm' ? true : kind === 'prompt' ? value : undefined);
  };

  const Icon = danger ? AlertTriangle : Info;

  return (
    <div className="fixed inset-0 z-[60] bg-black/40 flex items-center justify-center p-4" onMouseDown={() => onClose(cancelResult)}>
      <form
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="cc-dialog-title"
        aria-describedby={body ? 'cc-dialog-body' : undefined}
        onSubmit={submit}
        onMouseDown={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl shadow-pop w-full max-w-md p-6 space-y-4"
      >
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              danger ? 'bg-red-50 text-red-700' : 'bg-brand-50 text-brand-700'
            }`}
          >
            <Icon className="w-5 h-5" />
          </div>
          <div className="min-w-0 space-y-1 pt-1.5">
            <h2 id="cc-dialog-title" className="text-lg font-semibold text-slate-900 leading-snug">
              {title}
            </h2>
            {body && (
              <p id="cc-dialog-body" className="text-base text-slate-600">
                {body}
              </p>
            )}
          </div>
        </div>

        {kind === 'prompt' && (
          <div>
            {label && (
              <label htmlFor="cc-dialog-input" className="block text-sm font-semibold text-slate-700 mb-1.5">
                {label}
              </label>
            )}
            <input
              id="cc-dialog-input"
              ref={inputRef}
              type={inputType}
              readOnly={readOnly}
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                setError('');
              }}
              aria-invalid={Boolean(error)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-line text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:border-brand-600"
            />
            {error && <p className="mt-1.5 text-sm font-semibold text-red-700">{error}</p>}
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
          {kind !== 'alert' && !(kind === 'prompt' && readOnly) && (
            <button
              type="button"
              onClick={() => onClose(cancelResult)}
              className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-line text-slate-800 text-sm font-semibold cursor-pointer"
            >
              {cancelLabel}
            </button>
          )}
          <button
            ref={confirmRef}
            type="submit"
            className={`px-4 py-2.5 rounded-xl text-white text-sm font-semibold cursor-pointer ${
              danger ? 'bg-red-600 hover:bg-red-700' : 'bg-brand-900 hover:bg-brand-800'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
