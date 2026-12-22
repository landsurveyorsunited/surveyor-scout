import React, { useCallback, useEffect, useState } from 'react';
import { AdminPanel } from '../AdminDashboard.tsx';
import { Notice, LoadingBlock } from '../Org/ui.tsx';
import { tap } from './ResponsiveTable.tsx';
import { LoadError, PillTabs, errText } from './dirUi.tsx';
import { DirBatches } from './DirBatches.tsx';
import { DirStateRules } from './DirStateRules.tsx';
import { DirRechecks } from './DirRechecks.tsx';
import { DirShortlists } from './DirShortlists.tsx';
import { DirSuggestions } from './DirSuggestions.tsx';
import { DirTemplate } from './DirTemplate.tsx';
import { dirImport } from '../../services/dirImport.ts';

const SECTIONS = [['batches', 'Batches'], ['rules', 'State rules'], ['rechecks', 'Rechecks'], ['shortlists', 'Shortlists'], ['suggestions', 'Suggestions'], ['setting', 'Setting']] as const;
type Section = typeof SECTIONS[number][0];

const ClaimSetting: React.FC = () => {
  const [on, setOn] = useState<boolean | null>(null);
  const [err, setErr] = useState('');
  const [saveErr, setSaveErr] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setErr('');
    try { setOn((await dirImport.settings()).claimFastPath); } catch (e) { setErr(errText(e)); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const toggle = async (v: boolean) => {
    setBusy(true); setSaveErr('');
    try { setOn((await dirImport.saveSettings(v)).claimFastPath); } catch (e) { setSaveErr(errText(e)); }
    finally { setBusy(false); }
  };
  if (err && on === null) return <LoadError what="the setting" error={err} onRetry={load} />;
  if (on === null) return <LoadingBlock label="Loading setting" />;
  return (
    <div className="space-y-2">
      <label className={`flex items-start gap-3 text-sm text-white cursor-pointer ${tap}`}>
        <input type="checkbox" checked={on} disabled={busy} onChange={(e) => toggle(e.target.checked)} className="mt-1 w-5 h-5 accent-orange-500" />
        <span>
          Grant claims automatically when a verified company mailbox matches the researched website
          <span className="block text-xs text-gray-400 mt-1">Only for unowned firms with no competing claim and no other firm on that domain; every other claim waits for an admin.</span>
        </span>
      </label>
      {saveErr && <Notice tone="error">{saveErr}</Notice>}
    </div>
  );
};

/** Admin tab for the 50-state directory import: batches, state rules, rechecks, shortlists, suggestions and the claim setting. */
export const DirectoryImportPanel: React.FC<{ confirmAction: (c: any) => void; onDataChange?: () => void }> = ({ confirmAction, onDataChange }) => {
  const [section, setSection] = useState<Section>('batches');
  // A converted workbook remounts Batches (back to the paste box) filled with it, so Check runs the server validator as usual.
  const [batchesKey, setBatchesKey] = useState(0);
  const [converted, setConverted] = useState('');
  return (
    <AdminPanel title="Directory import">
      <div className="space-y-6">
        <PillTabs label="Directory import sections" value={section} onChange={setSection} options={SECTIONS} />
        {section === 'batches' && <DirTemplate onConverted={(json) => { setConverted(json); setBatchesKey((k) => k + 1); }} />}
        {section === 'batches' && <DirBatches key={batchesKey} confirmAction={confirmAction} onDataChange={onDataChange} initialText={converted} />}
        {section === 'rules' && <DirStateRules />}
        {section === 'rechecks' && <DirRechecks />}
        {section === 'shortlists' && <DirShortlists />}
        {section === 'suggestions' && <DirSuggestions />}
        {section === 'setting' && <ClaimSetting />}
      </div>
    </AdminPanel>
  );
};
