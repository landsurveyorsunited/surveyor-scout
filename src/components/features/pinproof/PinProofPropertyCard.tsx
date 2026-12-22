import React, { useState } from 'react';
import { PinProofRecord, MonumentRecord } from '../../../types/pinproof.ts';
import { PinProofMap } from './PinProofMap.tsx';
import { ShieldCheck, AlertTriangle, QrCode, Download, Share2, MapPin, Printer, ArrowLeft, Check, Sparkles, ExternalLink, MessageSquare } from 'lucide-react';
import { pinproofService } from '../../../services/pinproofService.ts';

interface PinProofPropertyCardProps {
  property: PinProofRecord;
  onBack: () => void;
  onRequestSurveyNearby: (address: string) => void;
}

export const PinProofPropertyCard: React.FC<PinProofPropertyCardProps> = ({
  property,
  onBack,
  onRequestSurveyNearby
}) => {
  const [copied, setCopied] = useState(false);

  const isVerified = property.status === 'surveyor_verified';
  const qrUrl = pinproofService.getQrCodeUrl(property);
  const shareUrl = `${window.location.origin}/?view=pinproof&property=${property.id}`;

  const copyLink = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-16">
      {/* Top Bar with Actions */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs text-gray-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Directory</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={copyLink}
            className="px-3 py-1.5 rounded-lg bg-gray-900 border border-gray-800 hover:border-gray-700 text-xs text-gray-300 hover:text-white flex items-center gap-1.5"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Share2 className="w-3.5 h-3.5" />}
            <span>{copied ? 'Link Copied' : 'Share'}</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="px-3 py-1.5 rounded-lg bg-gray-900 border border-gray-800 hover:border-gray-700 text-xs text-gray-300 hover:text-white flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Card</span>
          </button>
        </div>
      </div>

      {/* Main Property Card Frame */}
      <div className="rounded-3xl bg-gray-900/90 border border-gray-800 p-6 sm:p-10 space-y-8 shadow-2xl relative overflow-hidden">
        {/* Certificate Header Banner */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 border-b border-gray-800 pb-6">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xs uppercase tracking-widest font-mono text-gray-400">
                PinProof™ Digital Boundary Identity
              </span>
              <span className="text-xs font-mono text-gray-400">• {property.propertyId}</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
              {property.address.street}
            </h1>
            <p className="text-sm text-gray-300">
              {property.address.city}, {property.address.state} {property.address.zip} • {property.address.county || ''} County
            </p>
            {property.address.lotNumber && (
              <p className="text-xs text-gray-400 font-mono mt-0.5">
                {property.address.lotNumber} ({property.address.subdivisionName || 'Platted Subdivision'})
              </p>
            )}
          </div>

          {/* Official Verification Seal or Approximate Warning */}
          <div className="shrink-0 text-center sm:text-right">
            {isVerified ? (
              <div className="inline-flex flex-col items-center sm:items-end p-4 rounded-2xl bg-emerald-950/60 border border-emerald-500/50 shadow-lg">
                <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
                  <ShieldCheck className="w-6 h-6" />
                  <span>SURVEYOR VERIFIED</span>
                </div>
                <div className="text-xs font-mono text-emerald-200 mt-1">
                  {property.surveyorVerification?.licenseNumber}
                </div>
                <div className="text-xs text-emerald-300/80">
                  {property.surveyorVerification?.surveyDate}
                </div>
              </div>
            ) : (
              <div className="inline-flex flex-col items-center sm:items-end p-4 rounded-2xl bg-amber-950/50 border border-amber-500/40 text-amber-300">
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                  <span>APPROXIMATE GIS PARCEL</span>
                </div>
                <div className="text-xs text-amber-300/70 mt-1">Not a certified boundary survey</div>
              </div>
            )}
          </div>
        </div>

        {/* Map View */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-gray-400">
            <span className="font-semibold text-white">Boundary Map & Recovered Corner Pins</span>
            <span className="font-mono text-xs">
              {property.boundaryGeometry?.approximateAcreage ? `${property.boundaryGeometry.approximateAcreage} Acres` : ''}
            </span>
          </div>
          <PinProofMap property={property} height="440px" />
        </div>

        {/* Homeowner Plain-Language Summary */}
        {property.plainLanguageSummary && (
          <div className="p-6 rounded-2xl bg-gray-950 border border-gray-800 space-y-3">
            <div className="flex items-center gap-2 font-bold text-sm text-white">
              <Sparkles className="w-4 h-4 text-brand-accent" />
              Plain-Language Survey Explanation
            </div>
            <p className="text-xs sm:text-sm text-gray-300 leading-relaxed">
              {property.plainLanguageSummary.overview}
            </p>
            {property.plainLanguageSummary.boundaryHighlights && (
              <ul className="list-disc pl-5 space-y-1 text-xs text-gray-400">
                {property.plainLanguageSummary.boundaryHighlights.map((hl: string, i: number) => (
                  <li key={i}>{hl}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Corner Monuments Showcase */}
        {property.monuments && property.monuments.length > 0 && (
          <div className="space-y-4">
            <h3 className="text-base font-bold text-white">Corner Monuments on Record</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {property.monuments.map((m: MonumentRecord) => (
                <div key={m.id} className="p-3.5 rounded-xl bg-gray-950 border border-gray-800 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-white text-xs">{m.code}</span>
                    <span className={`px-2 py-0.5 rounded text-xs font-semibold uppercase ${
                      m.status === 'found' ? 'bg-emerald-950 text-emerald-300 border border-emerald-800' :
                      m.status === 'set' ? 'bg-blue-950 text-blue-300 border border-blue-800' :
                      'bg-amber-950 text-amber-300 border border-amber-800'
                    }`}>
                      {m.status}
                    </span>
                  </div>
                  <p className="text-gray-300 font-medium">{m.type}</p>
                  <div className="flex justify-between text-xs text-gray-400">
                    <span>Condition: {m.condition}</span>
                    <span>Observed: {m.observedDate}</span>
                  </div>
                  {m.referenceTies && m.referenceTies.length > 0 && (
                    <div className="text-xs text-gray-400 italic pt-1 border-t border-gray-800">
                      Tie: {m.referenceTies[0]}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Surveyor Credentials Badge */}
        {isVerified && property.surveyorVerification && (
          <div className="p-5 rounded-2xl bg-gray-950 border border-gray-800 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <span className="text-gray-400 block">Responsible Professional:</span>
              <strong className="text-white text-sm">{property.surveyorVerification.surveyorName}</strong>
              <div className="text-emerald-400 font-mono text-xs mt-0.5">
                {property.surveyorVerification.licenseNumber}
              </div>
              <div className="text-gray-400 text-xs mt-0.5">
                {property.surveyorVerification.licenseJurisdiction}
              </div>
            </div>
            <div>
              <span className="text-gray-400 block">Survey Firm & Project:</span>
              <div className="text-gray-200 font-medium">{property.surveyorVerification.firmName}</div>
              <div className="text-gray-400 font-mono text-xs mt-0.5">
                Project #{property.surveyorVerification.surveyProjectNumber} • {property.surveyorVerification.surveyDate}
              </div>
              <div className="text-gray-400 text-xs mt-0.5">
                Bearings: {property.surveyorVerification.basisOfBearings}
              </div>
            </div>
          </div>
        )}

        {/* QR Code & Neighbor CTA */}
        <div className="pt-6 border-t border-gray-800 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <img src={qrUrl} alt="QR Code" className="w-20 h-20 bg-white p-1 rounded-lg shrink-0 shadow" />
            <div className="text-xs text-gray-400">
              <strong className="text-white block font-medium">Verify from Any Device</strong>
              Scan QR code to access this verified digital property identity on mobile, or share with title agents.
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onRequestSurveyNearby(property.address.street)}
              className="px-5 py-2.5 rounded-xl bg-brand-accent hover:bg-brand-accent/90 text-white text-xs font-semibold transition-all shadow"
            >
              Request a Survey for Nearby Parcel
            </button>
            
          </div>
        </div>

        {/* Global Legal Footnote */}
        <div className="pt-4 border-t border-gray-800/80 text-xs text-gray-400 text-center leading-relaxed">
          PinProof helps organize and communicate property survey information. Approximate parcel GIS data, owner-submitted lines, and AI-generated summaries are not substitutes for a boundary survey performed and certified on the ground by a qualified land surveyor.
        </div>
      </div>

      {/* Discrepancy Modal */}
    </div>
  );
};
