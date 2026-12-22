import React, { useState, useEffect } from 'react';
import { SurveyLeadRequest } from '../../../types/pinproof.ts';
import { pinproofService } from '../../../services/pinproofService.ts';
import { Compass, Clock, MapPin, CheckCircle2, User, Phone, Mail, FileText, ArrowRight, ShieldCheck, Filter } from 'lucide-react';

interface PinProofLeadDashboardProps {
  onSelectPropertyLead?: (propertyId: string) => void;
}

export const PinProofLeadDashboard: React.FC<PinProofLeadDashboardProps> = ({
  onSelectPropertyLead
}) => {
  const [leads, setLeads] = useState<SurveyLeadRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedLead, setSelectedLead] = useState<SurveyLeadRequest | null>(null);
  const [filterType, setFilterType] = useState<string>('all');
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    const fetchLeads = async () => {
      setLoading(true);
      try {
        const data = await pinproofService.getSurveyRequests();
        setLeads(data);
        if (data.length > 0) setSelectedLead(data[0]);
      } catch (e) {
        setLoadError((e as Error).message || 'Could not load your requests.');
      } finally {
        setLoading(false);
      }
    };
    fetchLeads();
  }, []);


  const filteredLeads = leads.filter(l => {
    if (filterType === 'all') return true;
    return l.status === filterType;
  });

  return (
    <div className="space-y-8 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-950 border border-emerald-500/40 text-emerald-300 text-xs font-semibold uppercase tracking-wider mb-2">
            <Compass className="w-3.5 h-3.5" />
            Survey requests
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">My Survey Requests</h1>
          <p className="text-xs sm:text-sm text-gray-400">
            Requests you've saved in PinProof. They aren't sent to surveyors automatically yet.
          </p>
          {loadError && <p className="text-xs text-red-400 mt-1" role="alert">{loadError}</p>}
        </div>

        {/* Status Filter */}
        <div className="flex items-center bg-gray-900 border border-gray-800 p-1 rounded-xl text-xs">
          <button
            type="button"
            onClick={() => setFilterType('all')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${filterType === 'all' ? 'bg-brand-accent text-white font-semibold' : 'text-gray-400'}`}
          >
            All Leads ({leads.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterType('matched')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${filterType === 'matched' ? 'bg-blue-600 text-white font-semibold' : 'text-gray-400'}`}
          >
            New Inbound
          </button>
          <button
            type="button"
            onClick={() => setFilterType('surveyor_assigned')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${filterType === 'surveyor_assigned' ? 'bg-emerald-600 text-white font-semibold' : 'text-gray-400'}`}
          >
            Accepted
          </button>
        </div>
      </div>

      {loading ? (
        <div className="p-12 text-center text-gray-400 text-xs">Loading leads inbox...</div>
      ) : leads.length === 0 ? (
        <div className="p-12 rounded-2xl bg-gray-900/60 border border-gray-800 text-center space-y-3">
          <Compass className="w-12 h-12 text-gray-600 mx-auto" />
          <h3 className="text-base font-bold text-white">No Inbound Leads Yet</h3>
          <p className="text-xs text-gray-400 max-w-md mx-auto">
            When property owners in your jurisdiction submit a survey intake, your matching inbox will populate here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Leads List */}
          <div className="lg:col-span-5 space-y-3">
            {filteredLeads.map((lead) => {
              const isSelected = selectedLead?.id === lead.id;
              const isAccepted = lead.status === 'surveyor_assigned';

              return (
                <div
                  key={lead.id}
                  onClick={() => setSelectedLead(lead)}
                  className={`p-4 rounded-2xl border transition-all cursor-pointer space-y-2.5 ${
                    isSelected
                      ? 'bg-gray-900 border-brand-accent shadow-lg shadow-brand-accent/10'
                      : 'bg-gray-900/70 border-gray-800 hover:border-gray-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-0.5 rounded text-xs font-semibold bg-gray-800 text-brand-accent">
                      {lead.projectType}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-xs font-semibold capitalize ${
                      isAccepted ? 'bg-emerald-950 text-emerald-300 border border-emerald-800' : 'bg-blue-950 text-blue-300 border border-blue-800'
                    }`}>
                      {lead.status.replace('_', ' ')}
                    </span>
                  </div>

                  <div>
                    <h4 className="text-sm font-bold text-white">{lead.propertyAddress}</h4>
                    <p className="text-xs text-gray-400 mt-0.5">Requestor: {lead.requestorName} ({lead.requestorRelationship})</p>
                  </div>

                  <div className="flex items-center justify-between text-xs text-gray-400 pt-2 border-t border-gray-800/80">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3 text-amber-400" />
                      {lead.desiredTimeline}
                    </span>
                    <span>{new Date(lead.createdAt).toLocaleDateString()}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right Column: Lead Inspection Detail View */}
          {selectedLead && (
            <div className="lg:col-span-7 p-6 rounded-3xl bg-gray-900 border border-gray-800 space-y-6 shadow-xl">
              <div className="flex items-start justify-between border-b border-gray-800 pb-4">
                <div>
                  <span className="text-xs font-semibold text-brand-accent uppercase tracking-wider">{selectedLead.projectType}</span>
                  <h2 className="text-xl font-bold text-white mt-1">{selectedLead.propertyAddress}</h2>
                  <p className="text-xs text-gray-400">Intake ID: {selectedLead.id}</p>
                </div>

                <div className="text-right">
                  <span className={`px-3 py-1 rounded-full text-xs font-semibold capitalize ${
                    selectedLead.status === 'surveyor_assigned' ? 'bg-emerald-950 text-emerald-300 border border-emerald-700' : 'bg-blue-950 text-blue-300 border border-blue-700'
                  }`}>
                    {selectedLead.status.replace('_', ' ')}
                  </span>
                </div>
              </div>

              {/* Project Scope & Description */}
              <div className="space-y-3 text-xs">
                <div className="p-4 rounded-xl bg-gray-950 border border-gray-800 space-y-2">
                  <strong className="text-white block font-semibold">Client Project Description:</strong>
                  <p className="text-gray-300 leading-relaxed">
                    {selectedLead.projectDescription || 'No additional notes entered by client.'}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-gray-950 border border-gray-800">
                    <span className="text-gray-400 block">Requested Completion:</span>
                    <strong className="text-white text-xs">{selectedLead.desiredTimeline}</strong>
                  </div>
                  <div className="p-3 rounded-xl bg-gray-950 border border-gray-800">
                    <span className="text-gray-400 block">Prior Plats / Deeds Available:</span>
                    <strong className="text-white text-xs">{selectedLead.hasExistingDeedOrPlat ? 'Yes, in client vault' : 'Unknown / None'}</strong>
                  </div>
                </div>

                {selectedLead.knownBoundaryConcerns && (
                  <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/20 text-amber-200">
                    <strong className="text-amber-300 block mb-1">Dispute / Concern Notes:</strong>
                    {selectedLead.knownBoundaryConcerns}
                  </div>
                )}

                {selectedLead.accessConditions && (
                  <div className="p-3 rounded-xl bg-gray-950 border border-gray-800 text-gray-300">
                    <strong className="text-gray-400 block mb-1">Terrain & Access Conditions:</strong>
                    {selectedLead.accessConditions}
                  </div>
                )}
              </div>

              {/* Contact Information Section */}
              <div className="p-4 rounded-xl bg-gray-950 border border-gray-800 space-y-2 text-xs">
                <strong className="text-white block font-semibold flex items-center gap-1.5">
                  <User className="w-4 h-4 text-brand-accent" />
                  Client Contact Information
                </strong>

                {selectedLead.status === 'surveyor_assigned' ? (
                  <div className="space-y-1.5 text-gray-300 pt-1">
                    <div className="flex items-center gap-2">
                      <span className="text-gray-400 w-20">Name:</span>
                      <strong className="text-white">{selectedLead.requestorName}</strong>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-gray-400 w-20">Email:</span>
                      <a href={`mailto:${selectedLead.requestorEmail}`} className="text-brand-accent hover:underline">
                        {selectedLead.requestorEmail}
                      </a>
                    </div>
                    {selectedLead.requestorPhone && (
                      <div className="flex items-center gap-2">
                        <span className="text-gray-400 w-20">Phone:</span>
                        <span className="text-white">{selectedLead.requestorPhone}</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-3 rounded-lg bg-gray-900 border border-gray-800/80 text-gray-400 text-xs">
                    Full phone and direct email are shielded until you accept the lead to protect client privacy.
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => onSelectPropertyLead && onSelectPropertyLead(selectedLead.propertyId)}
                  className="px-4 py-2.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-200 text-xs font-semibold"
                >
                  View Property Card
                </button>

              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
