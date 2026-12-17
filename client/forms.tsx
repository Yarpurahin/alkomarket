import { cloneElement, createContext, useContext, useId, useState, type ReactElement, type ReactNode } from 'react';
import { ZodError } from 'zod';
import { message } from './api';

const FieldErrors = createContext<Record<string, string>>({});

export function Field({ label, children, className }: {
  label: ReactNode;
  children: ReactElement<{ name?: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }>;
  className?: string;
}) {
  const errors = useContext(FieldErrors);
  const id = useId();
  const error = errors[children.props.name ?? ''];
  const control = cloneElement(children, {
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? id : undefined,
  });

  return <div className="form-field">
    <label className={className}>{className === 'checkbox' ? <>{control}{label}</> : <>{label}{control}</>}</label>
    {error && <p className="field-error" id={id} role="alert">{error}</p>}
  </div>;
}

export function Form({ submit, children, label, done, className = '' }: {
  submit: (data: FormData) => Promise<void>;
  children: ReactNode;
  label: string;
  done?: string;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState({ error: false, text: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  return <form className={`form ${className}`} noValidate onChange={event => {
    const name = event.target.getAttribute('name');
    if (name && errors[name]) setErrors({ ...errors, [name]: '' });
  }} onSubmit={async event => {
    event.preventDefault();
    const element = event.currentTarget;
    setBusy(true);
    setStatus({ error: false, text: '' });
    setErrors({});
    try {
      await submit(new FormData(element));
      setStatus({ error: false, text: done ?? '' });
    } catch (error) {
      if (error instanceof ZodError) {
        const fields: Record<string, string> = {};
        for (const issue of error.issues) {
          const name = String(issue.path[0] ?? '');
          if (name) fields[name] ??= issue.message;
          else setStatus({ error: true, text: issue.message });
        }
        setErrors(fields);
      } else setStatus({ error: true, text: message(error) });
    } finally {
      setBusy(false);
    }
  }}>
    <fieldset disabled={busy}>
      <FieldErrors.Provider value={errors}>{children}</FieldErrors.Provider>
      <button className="button" type="submit">{busy ? 'Сохраняем…' : label}</button>
    </fieldset>
    {status.text && <p className={status.error ? 'alert' : 'success'} role={status.error ? 'alert' : 'status'}>{status.text}</p>}
  </form>;
}

export const statusLabels = { new: 'Новое', in_progress: 'В работе', resolved: 'Закрыто' } as const;

export function Loading({ busy, error }: { busy: boolean; error?: string }) {
  if (error) return <p className="alert" role="alert">{error}</p>;
  return busy ? <p role="status">Загрузка…</p> : null;
}
