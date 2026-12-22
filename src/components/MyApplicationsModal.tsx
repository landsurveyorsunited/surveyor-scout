import { NotifyToggle } from './NotifyToggle.tsx';
import {CandidateActions} from './Employer/PipelineTools.tsx';
import React, { useState, useEffect, useMemo } from 'react';
import {
  XIcon,
  TrashIcon,
  BellIcon,
  UserCircleIcon,
  BriefcaseIcon,
  MapPinIcon,
  ChartBarIcon,
  PlusIcon,
  EditIcon,
  ClockIcon,
  ArrowDownTrayIcon,
  StarIcon,
  StarOutlineIcon,
  CheckCircle2Icon,
} from './icons.tsx';
import {
  TrackedApplication,
  JobWithCompanyInfo,
  ApplicationStatus,
  JobAlert,
  User,
  PDHEntry,
  Company,
  StoredApplication,
} from '../types.ts';
import { SettingsPanel } from './SettingsPanel.tsx';
import { applicationService } from '../services/applicationService.ts';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { useDialog } from '../hooks/useDialog.ts';

interface DashboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  allJobs: JobWithCompanyInfo[];
  trackedApplications: TrackedApplication[];
  onUpdateStatus: (jobId: string, status: ApplicationStatus, companyId: string) => void;
  onUntrack: (jobId: string) => void;
  onUpdateNotes: (jobId: string, notes: string) => void;
  onUpdateReminders: (jobId: string, reminders: any[]) => void;
  jobAlerts: JobAlert[];
  onAddAlert: (alertData: Omit<JobAlert, 'id' | 'createdDate'>) => void;
  onRemoveAlert: (alertId: string) => void;
  onRunAlert?: (alert: JobAlert) => void;
  user: User;
  onUserUpdate: (updatedData: Partial<User>) => Promise<User | null | undefined>;
  defaultTab?: Tab;
  initialAlertData?: Partial<JobAlert> | null;
  favoriteIds: string[];
  toggleFavorite: (id: string) => void;
  companies: Company[];
  onCompanySelect: (company: Company) => void;
}

type Tab = 'pipeline' | 'alerts' | 'settings';

const PipelinePanel: React.FC<{
  trackedApplications: TrackedApplication[];
  employerSyncedApps: StoredApplication[];
  allJobs: JobWithCompanyInfo[];
  onUpdateStatus: (id: string, status: ApplicationStatus, companyId: string) => void;
  onUntrack: (id: string) => void;
  onUpdateNotes: (id: string, notes: string) => void;
  onUpdateReminders: (id: string, reminders: any[]) => void;
}> = ({
  trackedApplications,
  employerSyncedApps,
  allJobs,
  onUpdateStatus,
  onUntrack,
  onUpdateNotes,
  onUpdateReminders,
}) => {
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [tempNote, setTempNote] = useState('');
  const [viewingRemindersId, setViewingRemindersId] = useState<string | null>(null);
  const [newReminder, setNewReminder] = useState({ date: '', note: '' });
  const [withdrawn,setWithdrawn]=useState<string[]>([]);

  // Merge live employer ATS stage updates with locally tracked applications
  const mergedApps = useMemo(() => {
    const employerByJobId = new Map<string, StoredApplication>();
    employerSyncedApps.forEach((ea) => {
      if (!employerByJobId.has(ea.jobId)) employerByJobId.set(ea.jobId, ea);
    });

    const result = trackedApplications.map((app) => {
      const synced = employerByJobId.get(app.jobId);
      if (synced) {
        const employerChanged = synced.status !== app.status || Boolean(synced.employerNotes);
        return {
          ...app,
          status: withdrawn.includes(synced.id)?'Withdrawn' as ApplicationStatus:synced.status || app.status,
          employerNotes: synced.employerNotes,
          employerUpdated: employerChanged && synced.updatedAt !== synced.date,
        };
      }
      return { ...app, employerNotes: undefined, employerUpdated: false };
    });

    // Include any submitted applications not yet in trackedApplications
    const trackedIds = new Set(trackedApplications.map((a) => a.jobId));
    employerSyncedApps.forEach((ea) => {
      if (!trackedIds.has(ea.jobId)) {
        result.push({
          id: ea.id,
          jobId: ea.jobId,
          jobTitle: ea.jobTitle,
          companyName: ea.companyName,
          status: withdrawn.includes(ea.id)?'Withdrawn' as ApplicationStatus:ea.status,
          appliedDate: ea.date,
          employerNotes: ea.employerNotes,
          employerUpdated: ea.updatedAt !== ea.date,
        });
      }
    });

    return result;
  }, [trackedApplications, employerSyncedApps,withdrawn]);

  const columns = useMemo(() => {
    const cols: Record<ApplicationStatus, typeof mergedApps> = {
      Applied: [],
      Screening: [],
      Interviewing: [],
      Offer: [],
      Rejected: [],
      Hired: [],
      Withdrawn: [],
    };
    mergedApps.forEach((app) => {
      if (cols[app.status]) cols[app.status].push(app);
    });
    return cols;
  }, [mergedApps]);

  const onDragEnd = (result: DropResult) => {
    const { source, destination, draggableId } = result;
    if (!destination || source.droppableId === destination.droppableId) return;
    const job = allJobs.find((j) => j.id === draggableId);
    if(employerSyncedApps.some(a=>a.jobId===draggableId))return;
    onUpdateStatus(draggableId, destination.droppableId as ApplicationStatus, job?.companyId || '');
  };

  const addReminder = (jobId: string) => {
    if (!newReminder.date || !newReminder.note) return;
    const app = trackedApplications.find((a) => a.jobId === jobId);
    const currentReminders = app?.reminders || [];
    const updated = [
      ...currentReminders,
      { id: Math.random().toString(36).slice(2, 11), ...newReminder, completed: false },
    ];
    onUpdateReminders(jobId, updated);
    setNewReminder({ date: '', note: '' });
  };

  const toggleReminder = (jobId: string, reminderId: string) => {
    const app = trackedApplications.find((a) => a.jobId === jobId);
    if (!app?.reminders) return;
    const updated = app.reminders.map((r) => (r.id === reminderId ? { ...r, completed: !r.completed } : r));
    onUpdateReminders(jobId, updated);
  };

  const deleteReminder = (jobId: string, reminderId: string) => {
    const app = trackedApplications.find((a) => a.jobId === jobId);
    if (!app?.reminders) return;
    const updated = app.reminders.filter((r) => r.id !== reminderId);
    onUpdateReminders(jobId, updated);
  };

  return (
    <div className="flex flex-col h-full space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-gray-400">
          Drag cards on desktop or use the stage selector on any device. Employer ATS updates sync automatically.
        </p>
        <span className="text-xs font-bold text-brand-accent tabular-nums">
          {mergedApps.length} Tracked Application{mergedApps.length === 1 ? '' : 's'}
        </span>
      </div>

      <div className="flex gap-4 flex-grow overflow-x-auto pb-4">
        <DragDropContext onDragEnd={onDragEnd}>
          {(Object.keys(columns) as ApplicationStatus[]).map((status) => (
            <div key={status} className="flex-shrink-0 w-72 sm:w-80 bg-gray-900/60 border border-gray-800 rounded-xl p-3 flex flex-col">
              <h4 className="font-bold text-gray-300 uppercase text-xs mb-3 flex justify-between items-center">
                <span>{status}</span>
                <span className="bg-gray-800 px-2 py-0.5 rounded text-white tabular-nums">
                  {columns[status].length}
                </span>
              </h4>
              <Droppable droppableId={status}>
                {(provided) => (
                  <div ref={provided.innerRef} {...provided.droppableProps} className="flex-grow space-y-3 min-h-[120px]">
                    {columns[status].map((app, index) => {
                      const job = allJobs.find((j) => j.id === app.jobId);
                      const activeReminders = app.reminders?.filter((r) => !r.completed).length || 0;
                      return (
                        <Draggable key={app.jobId} draggableId={app.jobId} index={index} isDragDisabled={employerSyncedApps.some(a=>a.jobId===app.jobId)}>
                          {(dragProvided) => (
                            <div
                              ref={dragProvided.innerRef}
                              {...dragProvided.draggableProps}
                              {...dragProvided.dragHandleProps}
                              className="bg-gray-800 p-3.5 rounded-xl border border-gray-700 hover:border-gray-500 transition-all space-y-2"
                              style={dragProvided.draggableProps.style}
                            >
                              <div className="flex justify-between items-start gap-2">
                                <div className="min-w-0">
                                  <p className="font-bold text-white text-sm truncate">
                                    {job?.title || 'Surveying Position'}
                                  </p>
                                  <p className="text-xs text-brand-accent truncate">
                                    {job?.companyName || 'Surveying Firm'}
                                  </p>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingNoteId(editingNoteId === app.jobId ? null : app.jobId);
                                      setTempNote(app.notes || '');
                                    }}
                                    aria-label="Edit notes"
                                    className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg bg-gray-900/70 hover:text-brand-accent text-gray-300"
                                  >
                                    <EditIcon className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setViewingRemindersId(viewingRemindersId === app.jobId ? null : app.jobId)
                                    }
                                    aria-label="Toggle follow-up reminders"
                                    className={`min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg bg-gray-900/70 hover:text-brand-accent ${
                                      activeReminders > 0 ? 'text-brand-accent' : 'text-gray-300'
                                    }`}
                                  >
                                    <BellIcon className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onUntrack(app.jobId)}
                                    aria-label="Remove application"
                                    className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg bg-gray-900/70 text-gray-400 hover:text-red-400"
                                  >
                                    <TrashIcon className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              {app.employerUpdated && (
                                <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold">
                                  <CheckCircle2Icon className="w-3 h-3" /> Employer Updated Status
                                </div>
                              )}
                              {employerSyncedApps.find(a=>a.jobId===app.jobId)&&<CandidateActions
                                application={{...employerSyncedApps.find(a=>a.jobId===app.jobId),status:app.status}}
                                onWithdraw={()=>setWithdrawn(list=>[...list,employerSyncedApps.find(a=>a.jobId===app.jobId)!.id])}/>}

                              {app.employerNotes && (
                                <div className="text-xs text-emerald-200 bg-emerald-950/40 border border-emerald-700/40 p-2 rounded-lg">
                                  <span className="font-bold uppercase text-xs text-emerald-400 block mb-0.5">
                                    Note from Hiring Firm
                                  </span>
                                  {app.employerNotes}
                                </div>
                              )}

                              {/* Touch-friendly mobile stage selector */}
                              <div className="flex items-center justify-between gap-2 pt-1">
                                <span className="text-xs text-gray-400">
                                  {new Date(app.appliedDate).toLocaleDateString()}
                                </span>
                                <select
                                  disabled={employerSyncedApps.some(a=>a.jobId===app.jobId)}
                                  aria-label={`Change stage for ${job?.title || 'application'}`}
                                  value={app.status}
                                  onChange={(e) =>
                                    onUpdateStatus(
                                      app.jobId,
                                      e.target.value as ApplicationStatus,
                                      job?.companyId || ''
                                    )
                                  }
                                  className="min-h-[32px] bg-gray-900 border border-gray-600 rounded-md px-2 py-1 text-xs font-semibold text-white"
                                >
                                  <option value="Applied">Applied</option>
                                  <option value="Screening">Screening</option>
                                  <option value="Interviewing">Interviewing</option>
                                  <option value="Offer">Offer</option>
                                  <option value="Rejected">Rejected</option>
                                  <option value="Hired">Hired</option>
                                  <option value="Withdrawn">Withdrawn</option>
                                </select>
                              </div>

                              {editingNoteId === app.jobId ? (
                                <div className="pt-1 space-y-1.5">
                                  <textarea
                                    autoFocus
                                    value={tempNote}
                                    onChange={(e) => setTempNote(e.target.value)}
                                    className="w-full bg-gray-900 text-xs text-white p-2 rounded-lg border border-gray-600"
                                    rows={2}
                                    placeholder="Personal interview notes..."
                                  />
                                  <div className="flex gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onUpdateNotes(app.jobId, tempNote);
                                        setEditingNoteId(null);
                                      }}
                                      className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs px-3 py-1 rounded-md font-bold"
                                    >
                                      Save
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingNoteId(null)}
                                      className="bg-gray-700 text-gray-200 text-xs px-3 py-1 rounded-md"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                app.notes && (
                                  <p className="text-xs text-gray-300 italic bg-black/25 p-2 rounded-lg">
                                    &ldquo;{app.notes}&rdquo;
                                  </p>
                                )
                              )}

                              {viewingRemindersId === app.jobId && (
                                <div className="mt-2 space-y-2 bg-gray-900/70 p-2.5 rounded-lg border border-gray-700">
                                  <p className="text-xs font-bold text-gray-400 uppercase">Follow-up Reminders</p>
                                  <div className="space-y-1">
                                    {app.reminders?.map((r) => (
                                      <div key={r.id} className="flex items-center justify-between gap-2 text-xs bg-gray-800 p-1.5 rounded">
                                        <div className="flex items-center gap-2 overflow-hidden">
                                          <input
                                            type="checkbox"
                                            checked={r.completed}
                                            onChange={() => toggleReminder(app.jobId, r.id)}
                                            className="rounded border-gray-600 bg-gray-700 text-brand-accent"
                                          />
                                          <span className={`truncate ${r.completed ? 'line-through text-gray-400' : 'text-gray-200'}`}>
                                            {r.note} ({new Date(r.date).toLocaleDateString()})
                                          </span>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => deleteReminder(app.jobId, r.id)}
                                          className="text-gray-400 hover:text-red-400 p-1"
                                        >
                                          <TrashIcon className="w-3 h-3" />
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                  <div className="pt-2 border-t border-gray-700 space-y-1.5">
                                    <input
                                      type="date"
                                      value={newReminder.date}
                                      onChange={(e) => setNewReminder({ ...newReminder, date: e.target.value })}
                                      className="w-full bg-gray-800 text-xs text-white p-1.5 rounded border border-gray-700"
                                    />
                                    <div className="flex gap-1.5">
                                      <input
                                        placeholder="Follow up with PLS..."
                                        value={newReminder.note}
                                        onChange={(e) => setNewReminder({ ...newReminder, note: e.target.value })}
                                        className="flex-grow bg-gray-800 text-xs text-white p-1.5 rounded border border-gray-700"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => addReminder(app.jobId)}
                                        className="bg-brand-accent text-black px-2.5 rounded font-bold"
                                      >
                                        <PlusIcon className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </Draggable>
                      );
                    })}
                    {provided.placeholder}
                  </div>
                )}
              </Droppable>
            </div>
          ))}
        </DragDropContext>
      </div>
    </div>
  );
};

const AlertsPanel: React.FC<{
  alerts: JobAlert[];
  allJobs: JobWithCompanyInfo[];
  onAddAlert: (d: any) => void;
  onRemoveAlert: (id: string) => void;
  onRunAlert?: (alert: JobAlert) => void;
  initialData?: any;
}> = ({ alerts, allJobs, onAddAlert, onRemoveAlert, onRunAlert, initialData }) => {
  const [form, setForm] = useState({
    searchTerm: '',
    location: '',
    employmentType: 'all',
    experienceLevel: 'all',
  });
  useEffect(() => {
    if (initialData) setForm((prev) => ({ ...prev, ...initialData }));
  }, [initialData]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    onAddAlert({
      name: `${form.searchTerm || 'Surveying'} Jobs${form.location ? ` in ${form.location}` : ''}`,
      ...form,
      createdDate: new Date().toISOString(),
    });
    setForm({ searchTerm: '', location: '', employmentType: 'all', experienceLevel: 'all' });
  };

  const countMatchingJobs = (alert: JobAlert) => {
    const kw = (alert.searchTerm || '').trim().toLowerCase();
    const loc = (alert.location || '').trim().toLowerCase();
    return allJobs.filter((j) => {
      if (kw) {
        const blob = `${j.title} ${j.companyName} ${j.description} ${j.licenseRequired || ''}`.toLowerCase();
        if (!blob.includes(kw)) return false;
      }
      if (loc && !j.location.toLowerCase().includes(loc)) return false;
      if (alert.employmentType && alert.employmentType !== 'all' && j.employmentType !== alert.employmentType) return false;
      if (alert.experienceLevel && alert.experienceLevel !== 'all' && j.experienceLevel !== alert.experienceLevel) return false;
      return true;
    }).length;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h4 className="text-lg font-bold text-white">Job Alerts</h4>
          <p className="text-xs text-gray-400 mt-0.5">
            When a new job matches one of these, you get a notification in your websim inbox.
          </p>
        </div>
        <NotifyToggle label="Turn on notifications" />
      </div>
      <form onSubmit={submit} className="bg-gray-800 p-4 rounded-xl grid grid-cols-1 sm:grid-cols-2 gap-3 border border-gray-700">
        <input
          value={form.searchTerm}
          onChange={(e) => setForm({ ...form, searchTerm: e.target.value })}
          placeholder="Keywords (e.g. Party Chief, PLS, LiDAR)"
          className="min-h-[42px] bg-gray-900 px-3 py-2 rounded-lg border border-gray-700 text-sm text-white"
        />
        <input
          value={form.location}
          onChange={(e) => setForm({ ...form, location: e.target.value })}
          placeholder="City or State (e.g. TX, Denver)"
          className="min-h-[42px] bg-gray-900 px-3 py-2 rounded-lg border border-gray-700 text-sm text-white"
        />
        <select
          value={form.employmentType}
          onChange={(e) => setForm({ ...form, employmentType: e.target.value })}
          className="min-h-[42px] bg-gray-900 px-3 py-2 rounded-lg border border-gray-700 text-sm text-white"
        >
          <option value="all">Any Employment Type</option>
          <option value="Full-time">Full-time</option>
          <option value="Part-time">Part-time</option>
          <option value="Contract">Contract</option>
          <option value="Internship">Internship</option>
        </select>
        <select
          value={form.experienceLevel}
          onChange={(e) => setForm({ ...form, experienceLevel: e.target.value })}
          className="min-h-[42px] bg-gray-900 px-3 py-2 rounded-lg border border-gray-700 text-sm text-white"
        >
          <option value="all">Any Experience Level</option>
          <option value="Entry">Entry</option>
          <option value="Mid">Mid</option>
          <option value="Senior">Senior</option>
          <option value="Principal">Principal</option>
        </select>
        <button className="sm:col-span-2 min-h-[44px] bg-brand-accent text-black font-extrabold py-2.5 rounded-xl text-sm hover:bg-orange-400">
          Save Alert
        </button>
      </form>

      <div className="space-y-3">
        {alerts.length === 0 ? (
          <p className="text-center text-sm text-gray-400 py-8 bg-gray-900/50 rounded-xl border border-dashed border-gray-700">
            No saved job alerts yet. Create one above to track matching roles.
          </p>
        ) : (
          alerts.map((a) => {
            const matchCount = countMatchingJobs(a);
            return (
              <div
                key={a.id}
                className="bg-gray-900 p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-gray-700"
              >
                <div>
                  <p className="font-bold text-white">{a.name}</p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {[a.searchTerm || 'Any keyword', a.location || 'Any location', a.employmentType !== 'all' ? a.employmentType : null]
                      .filter(Boolean)
                      .join(' • ')}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {onRunAlert && (
                    <button
                      type="button"
                      onClick={() => onRunAlert(a)}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-brand-accent/15 hover:bg-brand-accent text-brand-accent hover:text-black border border-brand-accent/40 text-xs font-bold tabular-nums transition-colors"
                    >
                      View {matchCount} Matching {matchCount === 1 ? 'Job' : 'Jobs'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onRemoveAlert(a.id)}
                    aria-label="Delete alert"
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-gray-400 hover:text-red-400 hover:bg-gray-800 transition-colors"
                  >
                    <TrashIcon className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};



export const MyApplicationsModal: React.FC<DashboardModalProps> = (props) => {
  const dialogRef = useDialog(props.onClose);
  const [activeTab, setActiveTab] = useState<Tab>(props.defaultTab || 'pipeline');
  const [employerSyncedApps, setEmployerSyncedApps] = useState<StoredApplication[]>([]);

  useEffect(() => {
    if (props.defaultTab) setActiveTab(props.defaultTab);
  }, [props.defaultTab, props.isOpen]);

  useEffect(() => {
    if (!props.isOpen || !props.user) return;
    applicationService
      .getApplicationsByUser(props.user.id, props.user.email)
      .then(setEmployerSyncedApps)
      .catch(() => {});
  }, [props.isOpen, props.user?.id, props.user?.email]);

  if (!props.isOpen) return null;

  const navItems = [
    { id: 'pipeline', label: 'My Pipeline', icon: ChartBarIcon },
    { id: 'alerts', label: 'Job Alerts', icon: BellIcon },
    { id: 'settings', label: 'Settings', icon: MapPinIcon },
  ];

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" className="fixed inset-0 bg-black/80 flex justify-center items-center z-50 p-0 sm:p-4" onClick={props.onClose}>
      <div
        className="bg-brand-secondary sm:rounded-2xl shadow-2xl w-full max-w-7xl h-full sm:h-[90vh] flex flex-col overflow-hidden border border-gray-700 animate-fade-in-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 bg-gray-900 border-b border-gray-700 flex justify-between items-center">
          <h2 className="text-lg sm:text-xl font-bold text-brand-accent truncate mr-2">
            My Applications
          </h2>
          <button
            type="button"
            onClick={props.onClose}
            aria-label="Close My Applications"
            className="text-gray-400 hover:text-white p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg"
          >
            <XIcon className="w-6 h-6" />
          </button>
        </div>

        {/* Mobile Tab Navigation */}
        <div className="md:hidden flex overflow-x-auto bg-gray-800 border-b border-gray-700 no-scrollbar sticky top-0 z-10">
          {navItems.map((i) => (
            <button
              key={i.id}
              type="button"
              onClick={() => setActiveTab(i.id as Tab)}
              className={`flex-shrink-0 min-h-[44px] flex items-center gap-2 px-4 py-3 text-xs font-bold uppercase tracking-wider transition-all border-b-2 whitespace-nowrap ${
                activeTab === i.id
                  ? 'text-brand-accent border-brand-accent bg-brand-accent/5'
                  : 'text-gray-300 border-transparent hover:text-white'
              }`}
            >
              <i.icon className="w-4 h-4" />
              {i.label}
            </button>
          ))}
        </div>

        <div className="flex-grow flex overflow-hidden flex-col md:flex-row">
          <div className="w-64 bg-gray-800 border-r border-gray-700 hidden md:flex flex-col p-4 space-y-1">
            {navItems.map((i) => (
              <button
                key={i.id}
                type="button"
                onClick={() => setActiveTab(i.id as Tab)}
                className={`w-full min-h-[44px] flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all ${
                  activeTab === i.id
                    ? 'bg-brand-accent text-black shadow-lg'
                    : 'text-gray-300 hover:bg-gray-700'
                }`}
              >
                <i.icon className="w-5 h-5" />
                {i.label}
              </button>
            ))}
          </div>
          <div className="flex-grow p-4 sm:p-6 overflow-y-auto bg-brand-primary no-scrollbar">
            {activeTab === 'pipeline' && (
              <PipelinePanel
                trackedApplications={props.trackedApplications}
                employerSyncedApps={employerSyncedApps}
                allJobs={props.allJobs}
                onUpdateStatus={props.onUpdateStatus}
                onUntrack={props.onUntrack}
                onUpdateNotes={props.onUpdateNotes}
                onUpdateReminders={props.onUpdateReminders}
              />
            )}
            {activeTab === 'alerts' && (
              <AlertsPanel
                alerts={props.jobAlerts}
                allJobs={props.allJobs}
                onAddAlert={props.onAddAlert}
                onRemoveAlert={props.onRemoveAlert}
                onRunAlert={props.onRunAlert}
                initialData={props.initialAlertData}
              />
            )}
            {activeTab === 'settings' && <SettingsPanel user={props.user} onUpdate={props.onUserUpdate} />}
          </div>
        </div>
      </div>
    </div>
  );
};
