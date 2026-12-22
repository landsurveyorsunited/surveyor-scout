import React, { useState } from 'react';
import { Notice } from '../Org/ui.tsx';
import { btnSecondary, errText } from './dirUi.tsx';
import { templateSheets, sheetsToImport } from '../../utils/dirSheet.js';

// SheetJS (official build), loaded only when a researcher downloads or uploads a workbook.
const XLSX_URL = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs';
let xlsxP: Promise<any> | null = null;
const loadXlsx = () => (xlsxP ||= import(/* @vite-ignore */ XLSX_URL).catch((e) => { xlsxP = null; throw e; }));
const TEXT_ROWS = 300; // pre-formatted as Text so Excel keeps leading zeros and doesn't turn dates into numbers

type Issue = { tab: string; row: number; column?: string; message: string };

async function downloadTemplate() {
  const XLSX = await loadXlsx();
  const wb = XLSX.utils.book_new();
  for (const { name, rows } of templateSheets()) {
    const ws = XLSX.utils.aoa_to_sheet(rows);
    if (name === 'README') {
      ws['!cols'] = [{ wch: 18 }, { wch: 22 }, { wch: 9 }, { wch: 80 }];
    } else {
      const width = rows[0].length;
      const last = name === 'Batch' ? 1 : TEXT_ROWS;
      for (let r = 1; r <= last; r++) for (let c = 0; c < width; c++) ws[XLSX.utils.encode_cell({ r, c })] = { t: 'z', z: '@' };
      for (let c = 0; c < width; c++) ws[XLSX.utils.encode_cell({ r: 0, c })].z = '@';
      ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: last, c: width - 1 } });
      ws['!cols'] = rows[0].map((h: string) => ({ wch: Math.max(12, h.length + 2) }));
    }
    XLSX.utils.book_append_sheet(wb, ws, name);
  }
  XLSX.writeFile(wb, 'surveyorscout-research-template.xlsx', { sheetStubs: true, compression: true });
}

async function readWorkbook(file: File) {
  const XLSX = await loadXlsx();
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const tabs: Record<string, any[][]> = {};
  // raw values: text cells stay text (leading zeros intact); numbers and dates arrive as numbers for the converter to recover.
  for (const name of wb.SheetNames) tabs[name] = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: '', blankrows: false });
  return sheetsToImport(tabs);
}

const where = (i: Issue) => `${i.tab} row ${i.row}${i.column ? ` · ${i.column}` : ''}`;
const IssueRows: React.FC<{ list: Issue[]; tone: string }> = ({ list, tone }) => (
  <ul className="max-h-64 overflow-y-auto space-y-0.5 text-xs">
    {list.slice(0, 200).map((i, n) => <li key={n} className={tone}><code className="text-gray-400">{where(i)}</code> {i.message}</li>)}
    {list.length > 200 && <li className="text-gray-400">…and {list.length - 200} more</li>}
  </ul>
);

/** Research workbook: download the .xlsx template, or upload a filled one and drop its JSON into the paste box. */
export const DirTemplate: React.FC<{ onConverted: (json: string) => void }> = ({ onConverted }) => {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [errors, setErrors] = useState<Issue[]>([]);
  const [warnings, setWarnings] = useState<Issue[]>([]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setMsg(null); setErrors([]); setWarnings([]);
    try { await fn(); } catch (e) { setMsg({ tone: 'error', text: errText(e) }); } finally { setBusy(false); }
  };
  const upload = (f?: File) => f && run(async () => {
    const r = await readWorkbook(f);
    setWarnings(r.warnings);
    if (r.errors.length || !r.payload) {
      setErrors(r.errors);
      setMsg({ tone: 'error', text: `${r.errors.length} problem${r.errors.length === 1 ? '' : 's'} in ${f.name}. Fix the workbook and upload it again.` });
      return;
    }
    onConverted(JSON.stringify(r.payload, null, 2));
    const n = r.payload.companies.length;
    setMsg({ tone: 'success', text: `Converted ${n} firm${n === 1 ? '' : 's'} from ${f.name} into the box below. Check it next.` });
  });

  return (
    <section className="space-y-2" aria-label="Research workbook">
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => run(downloadTemplate)} disabled={busy} className={btnSecondary}>Download template</button>
        <label className={`${btnSecondary} cursor-pointer focus-within:ring-2 focus-within:ring-brand-accent`}>
          {busy ? 'Working…' : 'Upload workbook'}
          <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" disabled={busy}
            onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
      </div>
      {msg && <div aria-live="polite"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      {errors.length > 0 && <IssueRows list={errors} tone="text-red-300" />}
      {warnings.length > 0 && <IssueRows list={warnings} tone="text-amber-200" />}
    </section>
  );
};
