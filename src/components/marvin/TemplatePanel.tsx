import React, { useState, useEffect, useRef } from 'react';
import { TEMPLATES, buildPrompt, MarvinTemplate } from './templates.ts';

const CATEGORIES = ['For Job Seekers', 'For Employers'] as const;

/** Template list, then a short form for the chosen template. */
export const TemplatePanel: React.FC<{
  defaultCategory: (typeof CATEGORIES)[number];
  onSubmit: (prompt: string) => void;
  onClose: () => void;
}> = ({ defaultCategory, onSubmit, onClose }) => {
  const [category, setCategory] = useState(defaultCategory);
  const [active, setActive] = useState<MarvinTemplate | null>(null);

  if (active) {
    return <TemplateForm template={active} onBack={() => setActive(null)} onSubmit={onSubmit} />;
  }

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-2" role="tablist">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              role="tab"
              aria-selected={category === c}
              onClick={() => setCategory(c)}
              className={`text-xs sm:text-sm font-bold py-1.5 px-3 rounded-lg min-h-[36px] transition-colors ${
                category === c ? 'bg-brand-accent text-black' : 'bg-gray-700 text-white hover:bg-gray-600'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
        <button type="button" onClick={onClose} className="text-sm font-semibold text-gray-400 hover:text-white px-2 min-h-[36px]">
          Back to chat
        </button>
      </div>
      <div className="grid sm:grid-cols-2 gap-2">
        {TEMPLATES.filter((t) => t.category === category).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActive(t)}
            className="text-left bg-gray-800 p-3 rounded-lg hover:bg-gray-700 transition-colors border border-gray-700/70"
          >
            <p className="font-semibold text-white text-sm">{t.title}</p>
          </button>
        ))}
      </div>
    </div>
  );
};

const TemplateForm: React.FC<{
  template: MarvinTemplate;
  onBack: () => void;
  onSubmit: (prompt: string) => void;
}> = ({ template, onBack, onSubmit }) => {
  const [values, setValues] = useState<Record<string, string>>({});
  const firstRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  useEffect(() => { firstRef.current?.focus(); }, []);
  const ready = template.fields.every((f) => !f.required || (values[f.key] || '').trim());
  const field = 'w-full bg-gray-900 px-3 py-2 rounded-lg text-sm text-white border border-gray-700 focus:border-brand-accent focus:outline-none';

  return (
    <form
      className="p-4 space-y-3"
      onSubmit={(e) => { e.preventDefault(); if (ready) onSubmit(buildPrompt(template, values)); }}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-bold text-white">{template.title}</h3>
        <button type="button" onClick={onBack} className="text-sm font-semibold text-gray-400 hover:text-white px-2 min-h-[36px]">
          All templates
        </button>
      </div>
      {template.fields.map((f, i) => (
        <label key={f.key} className="block">
          <span className="block text-xs font-semibold text-gray-300 mb-1">
            {f.label}{f.required && <span className="text-brand-accent"> *</span>}
          </span>
          {f.multiline ? (
            <textarea
              ref={i === 0 ? firstRef : undefined}
              rows={3}
              value={values[f.key] || ''}
              placeholder={f.placeholder}
              onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
              className={`${field} resize-y`}
            />
          ) : (
            <input
              ref={i === 0 ? firstRef : undefined}
              value={values[f.key] || ''}
              placeholder={f.placeholder}
              onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
              className={field}
            />
          )}
        </label>
      ))}
      <button
        type="submit"
        disabled={!ready}
        className="min-h-[44px] w-full sm:w-auto bg-brand-accent text-black font-extrabold px-6 rounded-xl hover:bg-orange-400 disabled:opacity-50 text-sm"
      >
        Ask Marvin
      </button>
    </form>
  );
};
