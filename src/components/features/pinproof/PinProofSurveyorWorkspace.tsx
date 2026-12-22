import React, { useState } from 'react';
import { PinProofRecord, MonumentRecord } from '../../../types/pinproof.ts';
import { ShieldCheck, Plus, Trash2, ArrowLeft, CheckCircle2, AlertTriangle, FileText, Upload, Sparkles } from 'lucide-react';
import { pinproofService } from '../../../services/pinproofService.ts';
import { useToast } from '../../../hooks/useToast.ts';

interface PinProofSurveyorWorkspaceProps {
  property: PinProofRecord;
  onBack: () => void;
  onSaveVerification: (updatedProperty: PinProofRecord) => void;
}

export const PinProofSurveyorWorkspace: React.FC<PinProofSurveyorWorkspaceProps> = ({
  property,
  onBack,
  onSaveVerification
}) => {
  const { showToast } = useToast();
  const existingVerif = property.surveyorVerification;

  // Professional Credentials Form State
  const [surveyorName, setSurveyorName] = useState(existingVerif?.surveyorName || '');
  const [licenseNumber, setLicenseNumber] = useState(existingVerif?.licenseNumber || '');
  const [licenseJurisdiction, setLicenseJurisdiction] = useState(existingVerif?.licenseJurisdiction || '');
  const [firmName, setFirmName] = useState(existingVerif?.firmName || '');
  const [projectNumber, setProjectNumber] = useState(existingVerif?.surveyProjectNumber || '');
  const [surveyDate, setSurveyDate] = useState(existingVerif?.surveyDate || new Date().toISOString().split('T')[0]);
  const [basisOfBearings, setBasisOfBearings] = useState(existingVerif?.basisOfBearings || '');
  const [horizontalDatum, setHorizontalDatum] = useState(existingVerif?.horizontalDatum || 'NAD83 (2011)');
  const [verticalDatum, setVerticalDatum] = useState(existingVerif?.verticalDatum || 'NAVD88 (GEOID18)');
  const [certificationStatement, setCertificationStatement] = useState(
    existingVerif?.certificationStatement ||
    'I hereby certify that this boundary survey was performed on the ground under my direct supervision, that all property corners recovered or set are correctly shown, and that there are no visible encroachments except as noted.'
  );

  // Monument Inventory State
  const [monuments, setMonuments] = useState<MonumentRecord[]>(
    property.monuments && property.monuments.length > 0
      ? property.monuments
      : [
          {
            id: 'mon-new-1',
            code: 'PIN-NW',
            status: 'found',
            type: '1/2" Iron Rod with Red Plastic Cap',
            material: 'Iron Rod',
            size: '1/2" x 24"',
            condition: 'flush',
            observedDate: new Date().toISOString().split('T')[0],
            coordinates: { lat: property.address.latitude + 0.0003, lng: property.address.longitude - 0.0004 },
            statedAccuracyFt: 0.03,
            coordinateMethod: 'RTK_GNSS',
            photoUrls: [],
            referenceTies: ['N45°E 18.2 ft to Live Oak'],
            isPublicCoordinates: true
          },
          {
            id: 'mon-new-2',
            code: 'PIN-NE',
            status: 'set',
            type: '5/8" Iron Rod with Aluminum Cap stamped RPLS',
            material: 'Iron Rod / Aluminum Cap',
            size: '5/8" x 30"',
            condition: 'pristine',
            observedDate: new Date().toISOString().split('T')[0],
            coordinates: { lat: property.address.latitude + 0.0003, lng: property.address.longitude + 0.0004 },
            statedAccuracyFt: 0.02,
            coordinateMethod: 'RTK_GNSS',
            photoUrls: [],
            referenceTies: ['S12°E 14.5 ft to Power Pole'],
            isPublicCoordinates: true
          }
        ]
  );

  // Plain Language Summary State
  const [summaryOverview, setSummaryOverview] = useState(
    property.plainLanguageSummary?.overview ||
    `This parcel was field surveyed and boundary corners monumented on ${surveyDate}. All four property corners have been recovered or set with capped steel monuments.`
  );

  const [saving, setSaving] = useState(false);
  const [signedPdfUrl, setSignedPdfUrl] = useState(existingVerif?.originalSignedPdfUrl || '');

  const addMonument = () => {
    const nextCode = `PIN-${monuments.length + 1}`;
    const newMon: MonumentRecord = {
      id: `mon-${Date.now()}`,
      code: nextCode,
      status: 'set',
      type: '1/2" Rebar with Yellow Plastic Cap',
      material: 'Iron Rebar',
      size: '1/2" x 24"',
      condition: 'pristine',
      observedDate: new Date().toISOString().split('T')[0],
      coordinates: { lat: property.address.latitude, lng: property.address.longitude },
      statedAccuracyFt: 0.03,
      coordinateMethod: 'RTK_GNSS',
      photoUrls: [],
      referenceTies: [],
      isPublicCoordinates: true
    };
    setMonuments([...monuments, newMon]);
  };

  const removeMonument = (id: string) => {
    setMonuments(monuments.filter(m => m.id !== id));
  };

  const updateMonumentField = (id: string, field: keyof MonumentRecord, value: any) => {
    setMonuments(monuments.map(m => (m.id === id ? { ...m, [field]: value } : m)));
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!surveyorName || !licenseNumber) return;

    setSaving(true);
    try {
      const verifData: NonNullable<PinProofRecord['surveyorVerification']> = {
        verifiedAt: new Date().toISOString(),
        surveyorId: 'surv-active',
        surveyorName,
        firmName,
        licenseNumber,
        licenseJurisdiction,
        licenseVerificationDate: new Date().toISOString().split('T')[0],
        surveyProjectNumber: projectNumber,
        surveyDate,
        basisOfBearings,
        horizontalDatum,
        verticalDatum,
        linearUnits: 'US_Survey_Feet',
        certificationStatement,
        originalSignedPdfUrl: signedPdfUrl,
        revisionNumber: (existingVerif?.revisionNumber || 0) + 1
      };

      const plainSummary: PinProofRecord['plainLanguageSummary'] = {
        overview: summaryOverview,
        boundaryHighlights: [
          'All corners verified on the ground with physical capped pins.',
          'Platted setbacks and easements noted on final certified plat.'
        ],
        monumentNotes: `${monuments.length} monumented points verified and recorded.`,
        lastUpdated: new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
      };

      const updated = await pinproofService.submitSurveyorVerification(
        property.id,
        verifData,
        monuments,
        property.boundaryGeometry,
        plainSummary
      );

      onSaveVerification(updated);
      showToast('Survey details saved to this property.', 'success');
      onBack();
    } catch (err) {
      console.error('Failed to publish verification:', err);
      showToast((err as Error).message || 'Could not save the survey details. Please try again.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-16">
      {/* Header */}
      <div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs text-gray-400 hover:text-white mb-2 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Workspace</span>
        </button>
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-emerald-950 border border-emerald-500/40 text-emerald-400">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white">Licensed Surveyor Verification Workspace</h1>
            <p className="text-xs text-gray-400">
              Publish legal survey credentials, physical monument inventory, geodetic datums, and homeowner explanations.
            </p>
          </div>
        </div>
      </div>

      {/* Mandatory Professional Notice */}
      <div className="p-4 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-xs text-emerald-200 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <strong className="text-emerald-300 font-semibold block mb-0.5">Professional Certification Boundary</strong>
          Only appropriately licensed or registered professional land surveyors may certify and issue a Surveyor Verified PinProof record. All entries must reflect actual on-the-ground survey findings.
        </div>
      </div>

      <form onSubmit={handlePublish} className="space-y-8">
        {/* Section 1: Professional Survey Record */}
        <div className="p-6 rounded-2xl bg-gray-900 border border-gray-800 space-y-4 shadow-xl">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <FileText className="w-4 h-4 text-brand-accent" />
            1. Professional Credentials & Survey Record
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block text-gray-300 font-semibold mb-1">Responsible Surveyor Name *</label>
              <input
                type="text"
                required
                value={surveyorName}
                onChange={(e) => setSurveyorName(e.target.value)}
                placeholder="Your name, PLS"
                className="w-full px-3.5 py-2.5 rounded-xl bg-gray-950 border border-gray-700 text-white text-xs focus:ring-1 focus:ring-brand-accent focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-gray-300 font-semibold mb-1">License / Registration Number *</label>
              <input
                type="text"
                required
                value={licenseNumber}
                onChange={(e) => setLicenseNumber(e.target.value)}
                placeholder="License number"
                className="w-full px-3.5 py-2.5 rounded-xl bg-gray-950 border border-gray-700 text-white text-xs focus:ring-1 focus:ring-brand-accent focus:outline-none font-mono"
              />
            </div>

            <div>
              <label className="block text-gray-300 font-semibold mb-1">Licensing Jurisdiction *</label>
              <input
                type="text"
                required
                value={licenseJurisdiction}
                onChange={(e) => setLicenseJurisdiction(e.target.value)}
                placeholder="Texas Board of Professional Engineers and Land Surveyors (TBPELS)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-gray-950 border border-gray-700 text-white text-xs focus:ring-1 focus:ring-brand-accent focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-gray-300 font-semibold mb-1">Surveying Firm Name</label>
              <input
                type="text"
                value={firmName}
                onChange={(e) => setFirmName(e.target.value)}
                placeholder="Firm name"
                className="w-full px-3.5 py-2.5 rounded-xl bg-gray-950 border border-gray-700 text-white text-xs focus:ring-1 focus:ring-brand-accent focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-gray-300 font-semibold mb-1">Project / Job Number</label>
              <input
                type="text"
                value={projectNumber}
                onChange={(e) => setProjectNumber(e.target.value)}
                placeholder="LSG-2026-0188"
                className="w-full px-3.5 py-2.5 rounded-xl bg-gray-950 border border-gray-700 text-white text-xs focus:ring-1 focus:ring-brand-accent focus:outline-none font-mono"
              />
            </div>

            <div>
              <label className="block text-gray-300 font-semibold mb-1">Date of Field Survey</label>
              <input
                type="date"
                value={surveyDate}
                onChange={(e) => setSurveyDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-gray-950 border border-gray-700 text-white text-xs focus:ring-1 focus:ring-brand-accent focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 text-xs">
            <div>
              <label className="block text-gray-300 font-semibold mb-1">Basis of Bearings</label>
              <input
                type="text"
                value={basisOfBearings}
                onChange={(e) => setBasisOfBearings(e.target.value)}
                placeholder="NAD83 Grid North"
                className="w-full px-3.5 py-2 rounded-xl bg-gray-950 border border-gray-700 text-white text-xs focus:ring-1 focus:ring-brand-accent focus:outline-none font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-gray-300 font-semibold mb-1">Horizontal Datum</label>
              <input
                type="text"
                value={horizontalDatum}
                onChange={(e) => setHorizontalDatum(e.target.value)}
                placeholder="NAD83 (2011)"
                className="w-full px-3.5 py-2 rounded-xl bg-gray-950 border border-gray-700 text-white text-xs focus:ring-1 focus:ring-brand-accent focus:outline-none font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-gray-300 font-semibold mb-1">Vertical Datum</label>
              <input
                type="text"
                value={verticalDatum}
                onChange={(e) => setVerticalDatum(e.target.value)}
                placeholder="NAVD88"
                className="w-full px-3.5 py-2 rounded-xl bg-gray-950 border border-gray-700 text-white text-xs focus:ring-1 focus:ring-brand-accent focus:outline-none font-mono text-xs"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Monument Inventory */}
        <div className="p-6 rounded-2xl bg-gray-900 border border-gray-800 space-y-4 shadow-xl">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                2. Monument Inventory ({monuments.length} Pins)
              </h3>
              <p className="text-xs text-gray-400">Record found, set, or recovered corner monuments with physical descriptions and reference ties.</p>
            </div>
            <button
              type="button"
              onClick={addMonument}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-brand-accent text-xs font-semibold transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Corner Pin</span>
            </button>
          </div>

          <div className="space-y-3">
            {monuments.map((mon, index) => (
              <div key={mon.id} className="p-4 rounded-xl bg-gray-950 border border-gray-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-white text-xs px-2 py-0.5 bg-gray-900 rounded">
                      #{index + 1} {mon.code}
                    </span>
                    <select
                      value={mon.status}
                      onChange={(e) => updateMonumentField(mon.id, 'status', e.target.value)}
                      className="px-2 py-1 rounded bg-gray-900 border border-gray-700 text-xs text-gray-200 capitalize"
                    >
                      <option value="found">Found</option>
                      <option value="set">Set</option>
                      <option value="recovered">Recovered</option>
                      <option value="disturbed">Disturbed</option>
                      <option value="inaccessible">Inaccessible</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => removeMonument(mon.id)}
                    className="text-gray-400 hover:text-red-400 p-1"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="text-gray-400 block mb-0.5">Physical Description</label>
                    <input
                      type="text"
                      value={mon.type}
                      onChange={(e) => updateMonumentField(mon.id, 'type', e.target.value)}
                      placeholder='1/2" Iron Rod with Cap'
                      className="w-full px-2.5 py-1.5 rounded bg-gray-900 border border-gray-700 text-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-gray-400 block mb-0.5">Cap / Stamped Markings</label>
                    <input
                      type="text"
                      value={mon.markings || ''}
                      onChange={(e) => updateMonumentField(mon.id, 'markings', e.target.value)}
                      placeholder="STERLING RPLS 10442"
                      className="w-full px-2.5 py-1.5 rounded bg-gray-900 border border-gray-700 text-white text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-gray-400 block mb-0.5">Condition</label>
                    <select
                      value={mon.condition}
                      onChange={(e) => updateMonumentField(mon.id, 'condition', e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded bg-gray-900 border border-gray-700 text-white text-xs capitalize"
                    >
                      <option value="pristine">Pristine / Set New</option>
                      <option value="flush">Flush with Surface</option>
                      <option value="leaning">Leaning</option>
                      <option value="sub-surface">Sub-Surface (Buried)</option>
                      <option value="exposed">Exposed</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="text-gray-400 block mb-0.5">Measurement Method & Accuracy</label>
                    <input
                      type="text"
                      value={`${mon.coordinateMethod || 'RTK_GNSS'} (±${mon.statedAccuracyFt || 0.03} ft)`}
                      readOnly
                      className="w-full px-2.5 py-1.5 rounded bg-gray-900/50 border border-gray-800 text-gray-400 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-gray-400 block mb-0.5">Witness / Reference Ties</label>
                    <input
                      type="text"
                      value={mon.referenceTies?.[0] || ''}
                      onChange={(e) => updateMonumentField(mon.id, 'referenceTies', [e.target.value])}
                      placeholder="e.g. N45°E 18.4 ft to Live Oak"
                      className="w-full px-2.5 py-1.5 rounded bg-gray-900 border border-gray-700 text-white text-xs"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Section 3: Plain-Language Summary for Homeowner */}
        <div className="p-6 rounded-2xl bg-gray-900 border border-gray-800 space-y-4 shadow-xl">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-brand-accent" />
            3. Plain-Language Homeowner Summary
          </h3>
          <p className="text-xs text-gray-400">
            Translate technical legal plat details into clear terms for fence builders, appraisers, and homeowners.
          </p>

          <div>
            <label className="block text-gray-300 text-xs font-semibold mb-1">Executive Summary *</label>
            <textarea
              rows={3}
              required
              value={summaryOverview}
              onChange={(e) => setSummaryOverview(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-gray-950 border border-gray-700 text-white text-xs focus:ring-1 focus:ring-brand-accent focus:outline-none"
            />
          </div>
        </div>

        {/* Section 4: Professional Certification Declaration */}
        <div className="p-6 rounded-2xl bg-emerald-950/40 border border-emerald-500/40 space-y-4 shadow-xl">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            4. Surveyor Certification Declaration
          </h3>

          <textarea
            rows={3}
            required
            value={certificationStatement}
            onChange={(e) => setCertificationStatement(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-gray-950 border border-emerald-700/50 text-emerald-200 text-xs font-serif italic focus:outline-none"
          />

          <div className="pt-2 flex items-center justify-between border-t border-emerald-800/40">
            <span className="text-xs text-emerald-300/80">
              By publishing, you apply the official Surveyor Verified seal to this PinProof record.
            </span>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold shadow-lg shadow-emerald-950 flex items-center gap-2"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{saving ? 'Publishing...' : 'Publish Surveyor Verified PinProof'}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
