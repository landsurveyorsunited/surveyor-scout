import React, { useState } from 'react';
import { Search, MapPin, ShieldCheck, AlertTriangle, FileText, ArrowRight, CheckCircle2, Filter, Plus } from 'lucide-react';
import { PinProofRecord, PinProofStatus } from '../../../types/pinproof.ts';

interface PinProofPropertySearchProps {
  properties: PinProofRecord[];
  onSelectProperty: (propertyId: string) => void;
  onStartClaim: (initialAddress?: string) => void;
  onRequestSurvey: (initialAddress?: string) => void;
}

export const PinProofPropertySearch: React.FC<PinProofPropertySearchProps> = ({
  properties,
  onSelectProperty,
  onStartClaim,
  onRequestSurvey
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'verified' | 'requested' | 'unclaimed'>('all');

  const filteredProperties = properties.filter((prop) => {
    const term = searchTerm.toLowerCase().trim();
    const matchesSearch =
      !term ||
      prop.address.street.toLowerCase().includes(term) ||
      prop.address.city.toLowerCase().includes(term) ||
      prop.address.state.toLowerCase().includes(term) ||
      (prop.address.apn && prop.address.apn.toLowerCase().includes(term)) ||
      (prop.surveyorVerification?.surveyorName && prop.surveyorVerification.surveyorName.toLowerCase().includes(term));

    if (!matchesSearch) return false;

    if (statusFilter === 'verified') return prop.status === 'surveyor_verified';
    if (statusFilter === 'requested') return prop.status === 'survey_requested';
    if (statusFilter === 'unclaimed') return prop.status === 'unclaimed';
    return true;
  });

  return (
    <div className="space-y-8 pb-12">
      {/* Header & Search Bar */}
      <div className="space-y-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-accent/20 border border-brand-accent/40 text-brand-accent text-xs font-semibold uppercase tracking-wider mb-2">
            <Search className="w-3.5 h-3.5" />
            Property Boundary Directory
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">Search Property PinProof Records</h1>
          <p className="text-sm text-gray-400">
            Search by street address, Assessor Parcel Number (APN), or licensed surveyor to view verified records.
          </p>
        </div>

        {/* Search Input Box */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="e.g. 4208 Spicewood Springs Rd, or APN 0142090412..."
              className="w-full pl-12 pr-4 py-3.5 rounded-xl bg-gray-900 border border-gray-700 text-white placeholder-gray-500 focus:outline-none focus:border-brand-accent focus:ring-1 focus:ring-brand-accent text-sm shadow-inner"
            />
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center bg-gray-900 border border-gray-700 rounded-xl p-1 text-xs">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`px-3 py-2 rounded-lg font-medium transition-colors ${
                  statusFilter === 'all' ? 'bg-brand-accent text-white' : 'text-gray-400 hover:text-white'
                }`}
              >
                All ({properties.length})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('verified')}
                className={`px-3 py-2 rounded-lg font-medium transition-colors ${
                  statusFilter === 'verified' ? 'bg-emerald-600 text-white' : 'text-gray-400 hover:text-white'
                }`}
              >
                Verified
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('requested')}
                className={`px-3 py-2 rounded-lg font-medium transition-colors ${
                  statusFilter === 'requested' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-white'
                }`}
              >
                Pending
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('unclaimed')}
                className={`px-3 py-2 rounded-lg font-medium transition-colors ${
                  statusFilter === 'unclaimed' ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-white'
                }`}
              >
                Unclaimed
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Mandatory Disclaimer */}
      <div className="p-3.5 rounded-xl bg-gray-900/60 border border-gray-800 text-xs text-gray-400 flex items-center justify-between">
        <span className="flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>Approximate parcel references are from county GIS. Surveyor Verified seals represent certified on-the-ground surveys.</span>
        </span>
        <button
          type="button"
          onClick={() => onRequestSurvey(searchTerm)}
          className="text-brand-accent font-semibold hover:underline shrink-0 text-xs ml-4"
        >
          Can't find your address? Request Survey →
        </button>
      </div>

      {/* Property Results Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredProperties.map((prop) => {
          const isVerified = prop.status === 'surveyor_verified';
          const isRequested = prop.status === 'survey_requested';
          const isUnclaimed = prop.status === 'unclaimed';

          return (
            <div
              key={prop.id}
              className="rounded-2xl bg-gray-900/80 border border-gray-800 hover:border-gray-700 p-5 space-y-4 shadow-xl transition-all flex flex-col justify-between"
            >
              <div className="space-y-3">
                {/* Status Badges */}
                <div className="flex items-center justify-between">
                  {isVerified ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-950 border border-emerald-500/40 text-emerald-300">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                      Surveyor Verified
                    </span>
                  ) : isRequested ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-950 border border-blue-500/40 text-blue-300">
                      <CheckCircle2 className="w-3.5 h-3.5 text-blue-400" />
                      Survey Requested
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-800 text-gray-300 border border-gray-700">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                      Unclaimed GIS Parcel
                    </span>
                  )}

                  {prop.boundaryGeometry?.approximateAcreage && (
                    <span className="text-xs text-gray-400 font-medium">
                      {prop.boundaryGeometry.approximateAcreage} Acres
                    </span>
                  )}
                </div>

                {/* Address */}
                <div>
                  <h3 className="text-base font-bold text-white leading-snug">{prop.address.street}</h3>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {prop.address.city}, {prop.address.state} {prop.address.zip}
                  </p>
                  {prop.address.apn && (
                    <p className="text-xs font-mono text-gray-400 mt-1">APN: {prop.address.apn}</p>
                  )}
                </div>

                {/* Surveyor or Geometry Details */}
                <div className="p-3 rounded-xl bg-gray-950 border border-gray-800/80 text-xs space-y-1">
                  {isVerified && prop.surveyorVerification ? (
                    <>
                      <div className="text-gray-300">
                        <span className="text-gray-400">Surveyor:</span> {prop.surveyorVerification.surveyorName}
                      </div>
                      <div className="text-emerald-400 font-mono text-xs">
                        {prop.surveyorVerification.licenseNumber}
                      </div>
                      <div className="text-gray-400 text-xs pt-1 border-t border-gray-800">
                        {prop.monuments?.length || 0} Recovered/Set Pins on Record
                      </div>
                    </>
                  ) : (
                    <div className="text-amber-400/90 text-xs leading-relaxed">
                      Dashed approximate GIS boundaries. No certified on-ground survey record on file.
                    </div>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-3 border-t border-gray-800 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSelectProperty(prop.id)}
                  className="flex-1 py-2 px-3 rounded-lg bg-gray-800 hover:bg-gray-700 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
                >
                  <span>View Card</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>

                {isUnclaimed && (
                  <button
                    type="button"
                    onClick={() => onStartClaim(prop.address.street)}
                    className="py-2 px-3 rounded-lg bg-brand-accent hover:bg-brand-accent/90 text-white text-xs font-semibold transition-colors flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Claim</span>
                  </button>
                )}

                {isRequested && (
                  <button
                    type="button"
                    onClick={() => onSelectProperty(prop.id)}
                    className="py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors"
                  >
                    Status Timeline
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {filteredProperties.length === 0 && (
        <div className="p-12 rounded-2xl bg-gray-900/60 border border-gray-800 text-center space-y-4">
          <MapPin className="w-12 h-12 text-gray-600 mx-auto" />
          <h3 className="text-lg font-bold text-white">No Properties Found</h3>
          <p className="text-sm text-gray-400 max-w-md mx-auto">
            We don't have a cached GIS parcel or PinProof record for "{searchTerm}" yet. You can start a new survey intake or request geocoding assistance.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onRequestSurvey(searchTerm)}
              className="px-5 py-2.5 rounded-xl bg-brand-accent hover:bg-brand-accent/90 text-white text-xs font-semibold"
            >
              Request a Boundary Survey for This Address
            </button>
            <button
              type="button"
              onClick={() => onStartClaim(searchTerm)}
              className="px-5 py-2.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-200 text-xs font-semibold"
            >
              Claim & Add Property
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
