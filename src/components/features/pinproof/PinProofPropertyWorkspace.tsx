import React, { useState } from 'react';
import { PinProofRecord, VaultDocument, MonumentRecord } from '../../../types/pinproof.ts';
import { PinProofMap } from './PinProofMap.tsx';
import { PinProofDocumentVault } from './PinProofDocumentVault.tsx';
import { ShieldCheck, Share2, QrCode, Lock, Eye, CheckCircle2, AlertTriangle, Copy, Check, Download, ArrowLeft, Sparkles, MapPin } from 'lucide-react';
import { pinproofService } from '../../../services/pinproofService.ts';
import { useToast } from '../../../hooks/useToast.ts';

interface PinProofPropertyWorkspaceProps {
  property: PinProofRecord;
  onBack: () => void;
  onOpenVerifyWorkspace: (propertyId: string) => void;
  onStartStory: (propertyId: string) => void;
  onUpdateProperty: (updated: PinProofRecord) => void;
}

export const PinProofPropertyWorkspace: React.FC<PinProofPropertyWorkspaceProps> = ({
  property,
  onBack,
  onOpenVerifyWorkspace,
  onStartStory,
  onUpdateProperty
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'vault' | 'privacy' | 'share'>('overview');
  const [copiedLink, setCopiedLink] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const { showToast } = useToast();

  const isVerified = property.status === 'surveyor_verified';
  const qrUrl = pinproofService.getQrCodeUrl(property);
  const shareUrl = `${window.location.origin}${window.location.pathname}#/pinproof?token=${encodeURIComponent(property.shareToken || property.id)}`;

  const copyShareLink = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleUploadDocument = async (doc: Omit<VaultDocument, 'id' | 'uploadedAt' | 'version'>) => {
    const updated = await pinproofService.addVaultDocument(property.id, doc);
    onUpdateProperty(updated);
  };

  const togglePrivacySetting = async (key: keyof PinProofRecord['publicVisibility']) => {
    try {
      const updated = await pinproofService.updateRecord({
        ...property,
        publicVisibility: { ...property.publicVisibility, [key]: !property.publicVisibility[key] },
      });
      onUpdateProperty(updated);
    } catch (e) {
      showToast((e as Error).message || 'Could not save that setting. Please try again.', 'error');
    }
  };

  return (
    <div className="space-y-8 pb-16">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs text-gray-400 hover:text-white mb-2 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to PinProof</span>
          </button>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white">{property.address.street}</h1>
            {isVerified ? (
              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-950 border border-emerald-500/40 text-emerald-300 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                Surveyor Verified
              </span>
            ) : (
              <span className="px-3 py-1 rounded-full text-xs font-medium bg-amber-950 border border-amber-500/40 text-amber-300 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                Approximate Parcel Reference
              </span>
            )}
          </div>
          <p className="text-xs text-gray-400 mt-1">
            {property.address.city}, {property.address.state} {property.address.zip} • APN: {property.address.apn || 'Pending'}
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowQrModal(true)}
            className="px-3.5 py-2 rounded-xl bg-gray-900 border border-gray-700 hover:border-gray-600 text-gray-200 text-xs font-semibold flex items-center gap-1.5 shadow"
          >
            <QrCode className="w-4 h-4 text-brand-accent" />
            <span>QR Code</span>
          </button>

          <button
            type="button"
            onClick={copyShareLink}
            className="px-3.5 py-2 rounded-xl bg-gray-900 border border-gray-700 hover:border-gray-600 text-gray-200 text-xs font-semibold flex items-center gap-1.5 shadow"
          >
            {copiedLink ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            <span>{copiedLink ? 'Copied!' : 'Share Link'}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenVerifyWorkspace(property.id)}
            className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1.5 shadow-lg shadow-emerald-950"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Surveyor Console</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-gray-800 pb-2 text-xs font-medium">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`px-4 py-2 rounded-lg transition-colors ${
            activeTab === 'overview' ? 'bg-brand-accent text-white font-semibold' : 'text-gray-400 hover:text-white'
          }`}
        >
          Property Overview & Map
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('vault')}
          className={`px-4 py-2 rounded-lg transition-colors flex items-center gap-1.5 ${
            activeTab === 'vault' ? 'bg-brand-accent text-white font-semibold' : 'text-gray-400 hover:text-white'
          }`}
        >
          <Lock className="w-3.5 h-3.5" />
          <span>Document Vault ({property.vaultDocuments?.length || 0})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('privacy')}
          className={`px-4 py-2 rounded-lg transition-colors ${
            activeTab === 'privacy' ? 'bg-brand-accent text-white font-semibold' : 'text-gray-400 hover:text-white'
          }`}
        >
          Privacy & Visibility
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('share')}
          className={`px-4 py-2 rounded-lg transition-colors flex items-center gap-1.5 ${
            activeTab === 'share' ? 'bg-brand-accent text-white font-semibold' : 'text-gray-400 hover:text-white'
          }`}
        >
          <Share2 className="w-3.5 h-3.5 text-blue-400" />
          <span>#FindMyPin Story</span>
        </button>
      </div>

      {/* Tab: Overview */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Interactive Map */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-gray-400">
              <span className="font-semibold text-white">Boundary Visualization & Monument Geometry</span>
              <span className="text-xs text-gray-400">Green = Certified Boundary • Amber = County GIS Approximate</span>
            </div>
            <PinProofMap property={property} height="520px" />
          </div>

          {/* Verification & Monuments Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Surveyor Verification Card */}
            <div className="lg:col-span-2 p-6 rounded-2xl bg-gray-900/80 border border-gray-800 space-y-4 shadow-xl">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
                Licensed Survey Verification Record
              </h3>

              {isVerified && property.surveyorVerification ? (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-gray-950 border border-gray-800">
                    <div>
                      <span className="text-gray-400 block">Responsible Surveyor:</span>
                      <strong className="text-white text-sm">{property.surveyorVerification.surveyorName}</strong>
                    </div>
                    <div>
                      <span className="text-gray-400 block">License & Jurisdiction:</span>
                      <strong className="text-emerald-400 text-sm font-mono">{property.surveyorVerification.licenseNumber}</strong>
                      <p className="text-xs text-gray-400 mt-0.5">{property.surveyorVerification.licenseJurisdiction}</p>
                    </div>
                    <div>
                      <span className="text-gray-400 block">Surveying Firm:</span>
                      <span className="text-gray-200">{property.surveyorVerification.firmName}</span>
                    </div>
                    <div>
                      <span className="text-gray-400 block">Project # / Date:</span>
                      <span className="text-gray-200">{property.surveyorVerification.surveyProjectNumber} • {property.surveyorVerification.surveyDate}</span>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-gray-950 border border-gray-800 space-y-1">
                    <span className="text-gray-400 block font-semibold">Geodetic Basis & Datums:</span>
                    <div className="text-gray-300 font-mono text-xs">
                      Basis of Bearings: {property.surveyorVerification.basisOfBearings || 'NAD83 State Plane'}
                    </div>
                    <div className="text-gray-300 font-mono text-xs">
                      Horizontal Datum: {property.surveyorVerification.horizontalDatum || 'NAD83'} • Vertical: {property.surveyorVerification.verticalDatum || 'NAVD88'}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-emerald-200 text-xs italic leading-relaxed">
                    "{property.surveyorVerification.certificationStatement}"
                  </div>
                </div>
              ) : (
                <div className="p-6 rounded-xl bg-gray-950 border border-gray-800 text-center space-y-3 text-xs text-gray-400">
                  <AlertTriangle className="w-8 h-8 text-amber-400 mx-auto" />
                  <div className="text-white font-semibold">No Certified Boundary On Record</div>
                  <p className="max-w-md mx-auto">
                    This parcel currently relies on approximate public GIS lines. To establish legal reliance and set corner pins, request a survey from a licensed surveyor.
                  </p>
                </div>
              )}
            </div>

            {/* Monuments Counter & Corner Pins */}
            <div className="p-6 rounded-2xl bg-gray-900/80 border border-gray-800 space-y-4 shadow-xl">
              <h3 className="text-base font-bold text-white">Corner Monuments</h3>
              <div className="text-3xl font-extrabold text-white">
                {property.monuments?.length || 0}
                <span className="text-xs font-normal text-gray-400 ml-2">Total Verified Pins</span>
              </div>

              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {property.monuments && property.monuments.length > 0 ? (
                  property.monuments.map((m: MonumentRecord) => (
                    <div key={m.id} className="p-3 rounded-xl bg-gray-950 border border-gray-800 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-white">{m.code}</span>
                        <span className={`px-2 py-0.5 rounded text-xs uppercase font-semibold ${
                          m.status === 'found' ? 'bg-emerald-950 text-emerald-300 border border-emerald-800' :
                          m.status === 'set' ? 'bg-blue-950 text-blue-300 border border-blue-800' :
                          'bg-amber-950 text-amber-300 border border-amber-800'
                        }`}>
                          {m.status}
                        </span>
                      </div>
                      <p className="text-gray-300 text-xs truncate">{m.type}</p>
                      {m.coordinates && m.isPublicCoordinates && (
                        <div className="text-xs font-mono text-gray-400">
                          {m.coordinates.lat.toFixed(5)}, {m.coordinates.lng.toFixed(5)}
                        </div>
                      )}
                    </div>
                  ))
                ) : (
                  <div className="text-xs text-gray-400 italic text-center py-4">
                    No monument points logged.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Vault */}
      {activeTab === 'vault' && (
        <PinProofDocumentVault
          property={property}
          onUploadDocument={handleUploadDocument}
          isOwnerOrSurveyor={true}
        />
      )}

      {/* Tab: Privacy & Visibility */}
      {activeTab === 'privacy' && (
        <div className="max-w-2xl p-6 rounded-2xl bg-gray-900 border border-gray-800 space-y-6 shadow-xl">
          <div>
            <h3 className="text-base font-bold text-white">Public Card Privacy Controls</h3>
            <p className="text-xs text-gray-400">Choose what information is visible on the public Property Card vs kept private.</p>
          </div>

          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-gray-950 border border-gray-800">
              <div>
                <strong className="text-white block">Public Property Card Active</strong>
                <span className="text-gray-400">Allow visitors with your share link to view the verified property card.</span>
              </div>
              <input
                type="checkbox"
                checked={property.publicVisibility.enabled}
                onChange={() => togglePrivacySetting('enabled')}
                className="rounded border-gray-700 text-brand-accent focus:ring-brand-accent w-4 h-4 cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between p-3.5 rounded-xl bg-gray-950 border border-gray-800">
              <div>
                <strong className="text-white block">Display Boundary Polygon</strong>
                <span className="text-gray-400">Show the high-contrast property boundary line on the public map.</span>
              </div>
              <input
                type="checkbox"
                checked={property.publicVisibility.boundaryGeometry}
                onChange={() => togglePrivacySetting('boundaryGeometry')}
                className="rounded border-gray-700 text-brand-accent focus:ring-brand-accent w-4 h-4 cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between p-3.5 rounded-xl bg-gray-950 border border-gray-800">
              <div>
                <strong className="text-white block">Display Monument Coordinates</strong>
                <span className="text-gray-400">Publish exact GPS coordinate numbers on monument cards. (Recommended: Private)</span>
              </div>
              <input
                type="checkbox"
                checked={property.publicVisibility.monumentCoordinates}
                onChange={() => togglePrivacySetting('monumentCoordinates')}
                className="rounded border-gray-700 text-brand-accent focus:ring-brand-accent w-4 h-4 cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between p-3.5 rounded-xl bg-gray-950 border border-gray-800">
              <div>
                <strong className="text-white block">Allow Neighborhood Discovery</strong>
                <span className="text-gray-400">Count this verified boundary towards your neighborhood's completion challenge.</span>
              </div>
              <input
                type="checkbox"
                checked={property.publicVisibility.allowNeighborDiscovery}
                onChange={() => togglePrivacySetting('allowNeighborDiscovery')}
                className="rounded border-gray-700 text-brand-accent focus:ring-brand-accent w-4 h-4 cursor-pointer"
              />
            </div>
          </div>
        </div>
      )}

      {/* Tab: #FindMyPin Story */}
      {activeTab === 'share' && (
        <div className="max-w-2xl p-6 rounded-2xl bg-gray-900 border border-gray-800 space-y-4 shadow-xl">
          <div className="flex items-center gap-2 text-brand-accent text-xs font-semibold uppercase tracking-wider">
            <Share2 className="w-4 h-4" />
            Viral Land Surveying Movement
          </div>
          <h3 className="text-xl font-bold text-white">Share Your #FindMyPin Story</h3>
          <p className="text-xs text-gray-300 leading-relaxed">
            Did your survey reveal a surprise boundary, resolve a fence dispute, or uncover a lost historical monument?
            Create an educational story to inspire your neighbors to protect their land.
          </p>

          <button
            type="button"
            onClick={() => onStartStory(property.id)}
            className="px-6 py-2.5 rounded-xl bg-brand-accent hover:bg-brand-accent/90 text-white text-xs font-semibold flex items-center gap-2 shadow-lg"
          >
            <Sparkles className="w-4 h-4" />
            <span>Open #FindMyPin Story Creator</span>
          </button>
        </div>
      )}

      {/* QR Code Modal */}
      {showQrModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-sm bg-gray-900 border border-gray-800 rounded-2xl p-6 text-center space-y-4 shadow-2xl">
            <div className="flex justify-between items-center pb-2 border-b border-gray-800">
              <h4 className="text-sm font-bold text-white">Property PinProof QR Code</h4>
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                className="text-gray-400 hover:text-white text-xs"
              >
                ✕
              </button>
            </div>

            <div className="p-4 bg-white rounded-xl inline-block shadow-inner mx-auto">
              <img src={qrUrl} alt="PinProof QR Code" className="w-48 h-48" />
            </div>

            <p className="text-xs text-gray-300">
              Scan with any mobile camera to open this certified boundary card. Ideal for printed yard signs, permits, and closing packets.
            </p>

            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={copyShareLink}
                className="px-4 py-2 rounded-xl bg-gray-800 text-gray-200 text-xs font-semibold hover:bg-gray-700"
              >
                Copy Link
              </button>
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                className="px-4 py-2 rounded-xl bg-brand-accent text-white text-xs font-semibold"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
