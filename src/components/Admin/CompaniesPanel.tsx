import React, { useEffect, useMemo, useState } from 'react';
import { Company } from '../../types.ts';
import { companyService } from '../../services/companyService.ts';
import { COMPANIES_EVENT,loadCompany } from '../../services/database.ts';
import {FirmManagement} from '../Employer/FirmManagement.tsx';
import { useToast } from '../Toast.tsx';
import { TrashIcon } from '../icons.tsx';
import { AdminPanel } from '../AdminDashboard.tsx';
import { tap, cardActions, CardFields, CardField } from './ResponsiveTable.tsx';
import { OwnerHealthSection } from './OwnerHealthSection.tsx';

/** Admin list of every firm: status, owner, and remove / un-verify actions. */
export const CompaniesPanel: React.FC<{ onDataChange: () => void; confirmAction: (config: any) => void }> = ({ onDataChange, confirmAction }) => {
  const { showToast } = useToast();
  const [companies, setCompanies] = useState<Company[]>([...companyService.getCompanies()]);
  const [query, setQuery] = useState('');
  const [manageId,setManageId]=useState<string|null>(null);
  const managed=companies.find(c=>c.id===manageId);

  useEffect(() => {
    const refresh = () => setCompanies([...companyService.getCompanies()]);
    window.addEventListener(COMPANIES_EVENT, refresh);
    return () => window.removeEventListener(COMPANIES_EVENT, refresh);
  }, []);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? companies.filter((c) => `${c.name} ${c.address.city} ${c.address.state} ${c.ownerUsername || ''}`.toLowerCase().includes(q))
      : companies;
    return [...list].sort((a, b) => a.name.localeCompare(b.name));
  }, [companies, query]);

  const remove = (c: Company) =>
    confirmAction({
      title: `Remove ${c.name}?`,
      message: 'This deletes the listing with its jobs, reviews and claims. It cannot be undone.',
      isDestructive: true,
      onConfirm: async () => {
        try {
          await companyService.deleteCompany(c.id);
          onDataChange();
          showToast(`${c.name} removed.`, 'success');
        } catch (err: any) {
          showToast(err.message || 'Could not remove the firm.', 'error');
        }
      },
    });

  const unverify = (c: Company) =>
    confirmAction({
      title: `Remove the verified badge from ${c.name}?`,
      message: c.claimedByUserId
        ? `@${c.ownerUsername} will be notified with your reason. You can undo this from the Activity log.`
        : 'You can undo this from the Activity log.',
      isDestructive: true,
      confirmLabel: 'Remove badge',
      reason: { required: true, presets: ['License expired', 'License not found with the state board', 'Name on license does not match', 'Requested by the owner'] },
      onConfirm: async (reason) => {
        try {
          await companyService.updateVerificationStatus(c.id, 'rejected', reason);
          onDataChange();
          showToast(`Verified badge removed from ${c.name}.`, 'success');
        } catch (err: any) {
          showToast(err.message || 'Could not update the firm.', 'error');
        }
      },
    });

  const toggleFeatured = async (c: Company) => {
    try {
      const next = !(c as any).isFeatured;
      // A new feature lasts 30 days; the admin can renew it.
      const until = next ? new Date(Date.now() + 30 * 864e5).toISOString() : undefined;
      await companyService.setFeatured(c.id, next, until);
      onDataChange();
      showToast(next ? `${c.name} is featured for 30 days.` : `${c.name} is no longer featured.`, 'success');
    } catch (err: any) {
      showToast(err.message || 'Could not update the firm.', 'error');
    }
  };

  const status = (c: Company) =>
    c.isVerified ? (
      <span className="text-emerald-400">License verified</span>
    ) : c.claimedByUserId ? (
      <span className="text-blue-300">Claimed</span>
    ) : (
      <span className="text-gray-400">Unclaimed</span>
    );

  const openManage = async (c: Company) => { try { await loadCompany(c.id, true); setManageId(c.id); } catch (e: any) { showToast(e.message, 'error'); } };
  const reviewContact = (c: Company) => confirmAction({
    title:`Confirm contact details for ${c.name}?`,
    message:`Review the changed details: ${c.phone||'No phone'} · ${c.email||'No email'} · ${c.website||'No website'}. Confirm only after checking them.`,
    confirmLabel:'Confirm contact details',
    onConfirm:async()=>{try{await companyService.updateVerificationStatus(c.id,'approved','Contact details re-checked');onDataChange();showToast('Contact details confirmed.','success');}catch(e:any){showToast(e.message,'error');}},
  });
  const owner = (c: Company) => c.ownerUsername ? (
    <a href={`https://websim.com/@${c.ownerUsername}`} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">
      @{c.ownerUsername}
    </a>
  ) : (
    '—'
  );
  /** The row's actions: inline text links in the table, wrapped 44px buttons in the phone card. */
  const rowActions = (c: Company, phone = false) => {
    const b = phone ? 'inline-flex items-center justify-center px-3 rounded-lg border border-gray-700 bg-gray-900 text-sm font-bold' : 'text-xs hover:underline mr-3';
    return (
      <>
        <button className={`${b} text-blue-400`} onClick={() => openManage(c)}>History & team</button>
        {c.contactChangedSinceVerification&&<button className={`${b} text-amber-300`} onClick={() => reviewContact(c)}>Review changed contact</button>}
        <button onClick={() => toggleFeatured(c)} className={`${b} ${(c as any).isFeatured ? 'text-brand-accent' : 'text-gray-400'}`} aria-pressed={!!(c as any).isFeatured}>
          {(c as any).isFeatured ? '★ Featured' : 'Feature'}
        </button>
        {c.isVerified && (
          <button onClick={() => unverify(c)} className={`${b} text-yellow-400`}>
            Remove badge
          </button>
        )}
        <button onClick={() => remove(c)} aria-label={`Remove ${c.name}`} className={phone ? `${b} text-red-300 gap-1` : 'p-1 text-gray-400 hover:text-red-400 align-middle'}>
          <TrashIcon className="w-4 h-4" />{phone && 'Remove'}
        </button>
      </>
    );
  };

  return (
    <AdminPanel title={`Firms (${companies.length})`}>
      <details open className="mb-6 rounded-xl border border-gray-800 p-3">
        <summary className="cursor-pointer text-sm font-bold text-white">Owner health</summary>
        <div className="mt-3"><OwnerHealthSection /></div>
      </details>
      {managed&&<div className="mb-4 space-y-2">
        <div className="flex justify-between items-center text-white"><strong>{managed.name}</strong><button onClick={()=>setManageId(null)} className={`text-xs underline ${tap}`}>Close history & team</button></div>
        <FirmManagement key={managed.id} company={managed} onChange={onDataChange}/>
      </div>}
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search by name, city, state or owner"
        className="w-full mb-4 bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-base md:text-sm min-h-[44px] md:min-h-0 text-white focus:border-brand-accent outline-none"
      />
      <div className="overflow-x-auto">
        <table className="hidden md:table w-full text-sm text-left text-gray-300">
          <thead className="text-xs text-gray-400 uppercase bg-gray-900">
            <tr>
              <th className="px-4 py-2">Firm</th>
              <th className="px-4 py-2">Status</th>
              <th className="px-4 py-2">Owner</th>
              <th className="px-4 py-2 text-right">Reviews · Jobs</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {shown.map((c) => (
              <tr key={c.id} className="border-b border-gray-800">
                <td className="px-4 py-2">
                  <p className="font-semibold text-white">{c.name}</p>
                  <p className="text-xs text-gray-400">{c.address.city}, {c.address.state}</p>
                </td>
                <td className="px-4 py-2 text-xs">{status(c)}</td>
                <td className="px-4 py-2 text-xs">{owner(c)}</td>
                <td className="px-4 py-2 text-xs text-right tabular-nums">
                  {c.reviewCount} · {c.activeJobCount??c.jobs.length}
                </td>
                <td className="px-4 py-2 text-right whitespace-nowrap">
                  {rowActions(c)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <ul className="md:hidden space-y-2">
          {shown.map((c) => (
            <li key={c.id} className="p-3 rounded-xl border border-gray-800 bg-gray-900/60 space-y-2">
              <div>
                <p className="font-semibold text-white break-words">{c.name}</p>
                <p className="text-xs text-gray-400">{c.address.city}, {c.address.state}</p>
              </div>
              <CardFields>
                <CardField label="Status">{status(c)}</CardField>
                <CardField label="Owner">{owner(c)}</CardField>
                <CardField label="Reviews · Jobs"><span className="tabular-nums">{c.reviewCount} · {c.activeJobCount??c.jobs.length}</span></CardField>
              </CardFields>
              <div className={`flex flex-wrap gap-2 ${cardActions}`}>{rowActions(c, true)}</div>
            </li>
          ))}
        </ul>
        {shown.length === 0 && <p className="text-gray-400 text-sm italic mt-4">No firms match.</p>}
      </div>
    </AdminPanel>
  );
};
