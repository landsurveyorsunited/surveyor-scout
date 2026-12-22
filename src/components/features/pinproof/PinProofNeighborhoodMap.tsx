import React, { useState } from 'react';
import { NeighborhoodParticipation } from '../../../types/pinproof.ts';
import { Users, ShieldCheck, MapPin, Share2, Award, CheckCircle2, ArrowRight, Copy, Check } from 'lucide-react';

interface PinProofNeighborhoodMapProps {
  neighborhoods: NeighborhoodParticipation[];
  onRequestSurveyInArea: (areaName: string) => void;
}

export const PinProofNeighborhoodMap: React.FC<PinProofNeighborhoodMapProps> = ({
  neighborhoods,
  onRequestSurveyInArea
}) => {
  const [copiedAreaId, setCopiedAreaId] = useState<string | null>(null);

  const copyInviteLink = (area: NeighborhoodParticipation) => {
    const inviteUrl = `${window.location.origin}${window.location.pathname}#/pinproof`;
    navigator.clipboard.writeText(inviteUrl);
    setCopiedAreaId(area.areaId);
    setTimeout(() => setCopiedAreaId(null), 2500);
  };

  return (
    <div className="space-y-8 pb-16">
      {/* Header */}
      <div className="max-w-3xl space-y-2">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-950/80 border border-blue-500/40 text-blue-300 text-xs font-semibold uppercase tracking-wider">
          <Users className="w-3.5 h-3.5" />
          Neighborhoods
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white">Your Properties by Neighborhood</h1>
        <p className="text-xs sm:text-sm text-gray-400 leading-relaxed">
          Your PinProof properties grouped by subdivision or city, with how many have survey details entered.
        </p>
        {neighborhoods.length === 0 && <p className="text-sm text-gray-400 pt-4">No properties yet. Request a survey for an address to get started.</p>}
      </div>

      {/* Neighborhood Challenge Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {neighborhoods.map((area) => (
          <div
            key={area.areaId}
            className="p-6 rounded-2xl bg-gray-900/90 border border-gray-800 hover:border-gray-700 transition-all space-y-5 shadow-xl flex flex-col justify-between"
          >
            <div className="space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs text-brand-accent font-semibold">{area.city}, {area.state}</span>
                  <h3 className="text-lg font-bold text-white mt-0.5">{area.name}</h3>
                </div>
                <div className="p-2 rounded-xl bg-gray-950 border border-gray-800 text-emerald-400">
                  <ShieldCheck className="w-5 h-5" />
                </div>
              </div>

              {/* Progress Bar */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-gray-400">Boundary Verified Coverage:</span>
                  <span className="font-bold text-white">{area.completionPercentage}%</span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-gray-950 overflow-hidden border border-gray-800">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full transition-all duration-500"
                    style={{ width: `${area.completionPercentage}%` }}
                  />
                </div>
                <div className="flex justify-between text-xs text-gray-400">
                  <span>{area.verifiedCount} of {area.totalProperties} Parcels Verified</span>
                  <span>Goal: {area.communityTarget}%</span>
                </div>
              </div>

              {/* Key Metrics */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-gray-950 border border-gray-800/80">
                  <span className="text-gray-400 block text-xs">Active Requests:</span>
                  <strong className="text-blue-400 text-sm">{area.activeRequestsCount} Parcels</strong>
                </div>
                <div className="p-2.5 rounded-xl bg-gray-950 border border-gray-800/80">
                  <span className="text-gray-400 block text-xs">Community Shield:</span>
                  <strong className="text-emerald-400 text-sm">Tier 1 Active</strong>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="pt-4 border-t border-gray-800 flex items-center gap-2">
              <button
                type="button"
                onClick={() => onRequestSurveyInArea(`${area.name}, ${area.city}, ${area.state}`)}
                className="flex-1 py-2 px-3 rounded-lg bg-brand-accent hover:bg-brand-accent/90 text-white text-xs font-semibold transition-colors"
              >
                Join Neighborhood
              </button>
              <button
                type="button"
                onClick={() => copyInviteLink(area)}
                className="py-2 px-3 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 text-xs font-medium flex items-center gap-1 transition-colors"
              >
                {copiedAreaId === area.areaId ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Share2 className="w-3.5 h-3.5" />}
                <span>{copiedAreaId === area.areaId ? 'Copied' : 'Invite'}</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Community Challenge Rules */}
      <div className="p-6 rounded-2xl bg-gray-900/40 border border-gray-800 space-y-3">
        <h4 className="text-sm font-bold text-white flex items-center gap-2">
          <Award className="w-4 h-4 text-brand-accent" />
          The Neighborhood Boundary Defense Movement
        </h4>
        <p className="text-xs text-gray-300 leading-relaxed">
          When an entire block or subdivision verifies its corners with licensed surveyors, neighbor encroachment disputes drop to virtually zero, property values rise, and title transactions become seamless. 
          Inviting your neighbor grants you 6 months of free PinProof Vault cloud storage upon their survey completion.
        </p>
      </div>
    </div>
  );
};
