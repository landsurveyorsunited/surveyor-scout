import React, { useEffect, useState } from 'react';
import { MapPin, Calendar, Clock, FileText, CheckCircle2, ShieldCheck, ArrowRight, ArrowLeft, AlertTriangle, User, Mail, Phone, Upload, Sparkles } from 'lucide-react';
import { SurveyLeadRequest } from '../../../types/pinproof.ts';
import { geocodeAddress } from '../../../utils/googleMapsLoader.ts';
import { useAuth } from '../../../hooks/useAuth.ts';

interface PinProofSurveyRequestProps {
  initialAddress?: string;
  onSubmitRequest: (request: Omit<SurveyLeadRequest, 'id' | 'createdAt' | 'updatedAt' | 'matchedSurveyorIds'>) => Promise<void>;
  onCancel: () => void;
  onSignIn?: () => void;
}

const PROJECT_TYPES: SurveyLeadRequest['projectType'][] = [
  'Install a Fence',
  'Build an Addition',
  'Add a Pool',
  'Add a Shed or Accessory Structure',
  'Improve a Driveway',
  'Landscape Near Boundary',
  'Resolve a Neighbor Concern',
  'Buy or Sell Property',
  'Locate Corners / Pins',
  'Review an Easement',
  'Subdivide or Combine',
  'Begin Construction',
  'Replace a Lost Survey',
  'Other'
];

export const PinProofSurveyRequest: React.FC<PinProofSurveyRequestProps> = ({
  initialAddress = '',
  onSubmitRequest,
  onCancel,
  onSignIn
}) => {
  const { user, isLoading, login } = useAuth();
  const [signInError, setSignInError] = useState('');
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [submitting, setSubmitting] = useState(false);
  const [submittedRequest, setSubmittedRequest] = useState<boolean>(false);

  // Form State
  const [projectType, setProjectType] = useState<SurveyLeadRequest['projectType']>('Install a Fence');
  const [address, setAddress] = useState(initialAddress);
  const [projectDescription, setProjectDescription] = useState('');
  const [timeline, setTimeline] = useState<SurveyLeadRequest['desiredTimeline']>('Within 30 Days');
  const [hasDeedOrPlat, setHasDeedOrPlat] = useState(false);
  const [knownConcerns, setKnownConcerns] = useState('');
  const [accessConditions, setAccessConditions] = useState('');
  
  // Contact
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [relationship, setRelationship] = useState('Owner');

  const [error, setError] = useState('');

  // Fill contact details from the account once it is known, unless already typed.
  useEffect(() => {
    if (!user) return;
    setName((v) => v || user.name || '');
    setEmail((v) => v || (user as any).email || '');
    setPhone((v) => v || (user as any).phone || '');
  }, [user]);

  const startSignIn = () => {
    setSignInError('');
    if (onSignIn) return onSignIn();
    login().catch(() => setSignInError('Sign in to your websim account, then try again.'));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!address || !name || !email) return;

    setSubmitting(true);
    setError('');
    try {
      const point = await geocodeAddress(address);
      await onSubmitRequest({
        propertyId: '',
        propertyAddress: address,
        latitude: point?.lat ?? 0,
        longitude: point?.lng ?? 0,
        requestorId: '',
        requestorName: name,
        requestorEmail: email,
        requestorPhone: phone,
        requestorRelationship: relationship,
        projectType,
        projectDescription,
        desiredTimeline: timeline,
        hasExistingDeedOrPlat: hasDeedOrPlat,
        knownBoundaryConcerns: knownConcerns,
        accessConditions,
        status: 'new'
      });
      setSubmittedRequest(true);
    } catch (err) {
      console.error('Failed to submit survey request:', err);
      setError((err as Error).message || 'Your request could not be saved. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // Requests are saved to the signed-in account, so ask for sign-in before anyone fills in the form.
  if (!user) {
    return (
      <div className="max-w-2xl mx-auto p-8 rounded-3xl bg-gray-900 border border-gray-800 text-center space-y-4">
        {isLoading ? <p className="text-sm text-gray-400" role="status">Loading…</p> : <>
          <h2 className="text-xl font-bold text-white">Sign in to save a survey request</h2>
          <p className="text-sm text-gray-400">Survey requests are saved to your PinProof workspace, so you need an account first.</p>
          <div className="flex justify-center gap-2">
            <button type="button" onClick={startSignIn} className="px-6 py-2.5 rounded-xl bg-brand-accent hover:bg-brand-accent/90 text-white text-xs font-semibold">Sign in</button>
            <button type="button" onClick={onCancel} className="px-4 py-2.5 rounded-xl bg-gray-800 text-gray-300 text-xs font-semibold hover:bg-gray-700">Back to PinProof</button>
          </div>
          {signInError && <p className="text-xs text-red-400" role="alert">{signInError}</p>}
        </>}
      </div>
    );
  }

  if (submittedRequest) {
    return (
      <div className="max-w-2xl mx-auto p-8 rounded-3xl bg-gray-900 border border-gray-800 text-center space-y-6 animate-fade-in shadow-2xl">
        <div className="w-16 h-16 rounded-full bg-emerald-950/80 border border-emerald-500/40 text-emerald-400 flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <h2 className="text-2xl font-bold text-white">Survey request saved</h2>
          <p className="text-sm text-gray-400">
            It's saved to your PinProof workspace only. No surveyor has been sent this request or your contact details. To get a quote, contact firms near this address from the Directory.
          </p>
        </div>

        <button
          type="button"
          onClick={onCancel}
          className="px-6 py-2.5 rounded-xl bg-brand-accent hover:bg-brand-accent/90 text-white text-xs font-semibold shadow-lg"
        >
          Return to PinProof Hub
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6 pb-16">
      {/* Header */}
      <div>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 text-xs text-gray-400 hover:text-white mb-2 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to PinProof</span>
        </button>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white">Request a Boundary Survey</h1>
        <p className="text-xs sm:text-sm text-gray-400 mt-1">
          Record your property and goals in your PinProof workspace. This doesn't send anything to surveyors; use it to prepare before contacting firms from the Directory.
        </p>
      </div>

      {/* Step Indicator */}
      <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-gray-900 border border-gray-800 text-xs">
        <div className={`flex items-center gap-1.5 ${step >= 1 ? 'text-brand-accent font-semibold' : 'text-gray-400'}`}>
          <span className="w-5 h-5 rounded-full bg-gray-800 flex items-center justify-center text-xs">1</span>
          <span>Purpose</span>
        </div>
        <div className="w-8 h-0.5 bg-gray-800"></div>
        <div className={`flex items-center gap-1.5 ${step >= 2 ? 'text-brand-accent font-semibold' : 'text-gray-400'}`}>
          <span className="w-5 h-5 rounded-full bg-gray-800 flex items-center justify-center text-xs">2</span>
          <span>Property</span>
        </div>
        <div className="w-8 h-0.5 bg-gray-800"></div>
        <div className={`flex items-center gap-1.5 ${step >= 3 ? 'text-brand-accent font-semibold' : 'text-gray-400'}`}>
          <span className="w-5 h-5 rounded-full bg-gray-800 flex items-center justify-center text-xs">3</span>
          <span>Timeline</span>
        </div>
        <div className="w-8 h-0.5 bg-gray-800"></div>
        <div className={`flex items-center gap-1.5 ${step >= 4 ? 'text-brand-accent font-semibold' : 'text-gray-400'}`}>
          <span className="w-5 h-5 rounded-full bg-gray-800 flex items-center justify-center text-xs">4</span>
          <span>Contact</span>
        </div>
      </div>

      {/* Multi-Step Form */}
      <form onSubmit={handleSubmit} className="p-6 sm:p-8 rounded-3xl bg-gray-900/90 border border-gray-800 shadow-xl space-y-6">
        {/* Step 1: Project Type */}
        {step === 1 && (
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-bold text-white">What do you plan to do?</h3>
              <p className="text-xs text-gray-400">Selecting the primary project scope helps surveyors evaluate field gear and crew size.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {PROJECT_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setProjectType(type)}
                  className={`p-3 rounded-xl border text-left text-xs font-medium transition-all ${
                    projectType === type
                      ? 'bg-brand-accent/20 border-brand-accent text-white ring-1 ring-brand-accent'
                      : 'bg-gray-950 border-gray-800 text-gray-300 hover:border-gray-700'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>

            <div className="pt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-6 py-2.5 rounded-xl bg-brand-accent hover:bg-brand-accent/90 text-white text-xs font-semibold flex items-center gap-2"
              >
                <span>Continue to Property Details</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Property Details */}
        {step === 2 && (
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-bold text-white">Property Location & Site Conditions</h3>
              <p className="text-xs text-gray-400">Accurate location allows matching with surveyors registered in that county/state.</p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  Street Address, City, State, ZIP *
                </label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g. 4208 Spicewood Springs Rd, Austin, TX 78759"
                  className="w-full px-4 py-3 rounded-xl bg-gray-950 border border-gray-700 text-white placeholder-gray-500 text-xs focus:ring-1 focus:ring-brand-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  Describe Your Project / Goal
                </label>
                <textarea
                  rows={3}
                  value={projectDescription}
                  onChange={(e) => setProjectDescription(e.target.value)}
                  placeholder="e.g. Installing a 6-foot cedar privacy fence along south property line. Want to be sure we do not encroach on neighbor's driveway."
                  className="w-full px-4 py-3 rounded-xl bg-gray-950 border border-gray-700 text-white placeholder-gray-500 text-xs focus:ring-1 focus:ring-brand-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  Site Access & Terrain Conditions
                </label>
                <input
                  type="text"
                  value={accessConditions}
                  onChange={(e) => setAccessConditions(e.target.value)}
                  placeholder="e.g. Gated backyard, two friendly dogs, dense brush along rear creek."
                  className="w-full px-4 py-2.5 rounded-xl bg-gray-950 border border-gray-700 text-white placeholder-gray-500 text-xs focus:ring-1 focus:ring-brand-accent focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="hasPlat"
                  checked={hasDeedOrPlat}
                  onChange={(e) => setHasDeedOrPlat(e.target.checked)}
                  className="rounded border-gray-700 text-brand-accent focus:ring-brand-accent"
                />
                <label htmlFor="hasPlat" className="text-xs text-gray-300 cursor-pointer">
                  I have an existing title deed, plat, or prior survey map ready to share with the surveyor.
                </label>
              </div>
            </div>

            <div className="pt-4 flex justify-between">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-4 py-2.5 rounded-xl bg-gray-800 text-gray-300 text-xs font-semibold hover:bg-gray-700"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                disabled={!address.trim()}
                className="px-6 py-2.5 rounded-xl bg-brand-accent hover:bg-brand-accent/90 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-2"
              >
                <span>Continue to Timeline</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Timeline & Concerns */}
        {step === 3 && (
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-bold text-white">Desired Timeline & Boundary Concerns</h3>
              <p className="text-xs text-gray-400">Tell surveyors how soon you need the corners monumented.</p>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-gray-300">When do you need the survey completed?</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[
                  'Immediate / Active Dispute',
                  'Within 30 Days',
                  'Within 90 Days',
                  'Flexible / Planning'
                ].map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTimeline(t as any)}
                    className={`p-3 rounded-xl border text-left text-xs font-medium transition-colors ${
                      timeline === t
                        ? 'bg-brand-accent/20 border-brand-accent text-white ring-1 ring-brand-accent'
                        : 'bg-gray-950 border-gray-800 text-gray-300 hover:border-gray-700'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2">
              <label className="block text-xs font-semibold text-gray-300 mb-1">
                Any Known Boundary Concerns or Disputes?
              </label>
              <textarea
                rows={2}
                value={knownConcerns}
                onChange={(e) => setKnownConcerns(e.target.value)}
                placeholder="e.g. Neighbor's contractor placed stakes across what we believe is our gravel driveway."
                className="w-full px-4 py-2.5 rounded-xl bg-gray-950 border border-gray-700 text-white placeholder-gray-500 text-xs focus:ring-1 focus:ring-brand-accent focus:outline-none"
              />
            </div>

            <div className="pt-4 flex justify-between">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-4 py-2.5 rounded-xl bg-gray-800 text-gray-300 text-xs font-semibold hover:bg-gray-700"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => setStep(4)}
                className="px-6 py-2.5 rounded-xl bg-brand-accent hover:bg-brand-accent/90 text-white text-xs font-semibold flex items-center gap-2"
              >
                <span>Continue to Contact Info</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Step 4: Contact & Consent */}
        {step === 4 && (
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-bold text-white">Your Contact Information</h3>
              <p className="text-xs text-gray-400">Kept with this request in your workspace so it's ready when you contact a firm.</p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Marcus Vance"
                  className="w-full px-4 py-2.5 rounded-xl bg-gray-950 border border-gray-700 text-white placeholder-gray-500 text-xs focus:ring-1 focus:ring-brand-accent focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="marcus@example.com"
                    className="w-full px-4 py-2.5 rounded-xl bg-gray-950 border border-gray-700 text-white placeholder-gray-500 text-xs focus:ring-1 focus:ring-brand-accent focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1">Phone Number</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="(512) 555-0194"
                    className="w-full px-4 py-2.5 rounded-xl bg-gray-950 border border-gray-700 text-white placeholder-gray-500 text-xs focus:ring-1 focus:ring-brand-accent focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">Your Relationship to Property</label>
                <select
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-gray-950 border border-gray-700 text-white text-xs focus:ring-1 focus:ring-brand-accent focus:outline-none"
                >
                  <option value="Owner">Property Owner</option>
                  <option value="Prospective Buyer">Prospective Buyer under Contract</option>
                  <option value="Seller">Seller</option>
                  <option value="Realtor / Broker">Realtor / Broker</option>
                  <option value="Attorney">Attorney</option>
                  <option value="Contractor">General Contractor</option>
                </select>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-gray-950 border border-gray-800 text-xs text-gray-400 space-y-1">
              <div className="font-semibold text-gray-300">Privacy:</div>
              <p>
                Saving this request doesn't share your details with any surveyor. They're only sent when you contact a firm yourself.
              </p>
            </div>

            <div className="pt-4 flex justify-between">
              <button
                type="button"
                onClick={() => setStep(3)}
                className="px-4 py-2.5 rounded-xl bg-gray-800 text-gray-300 text-xs font-semibold hover:bg-gray-700"
              >
                Back
              </button>
              {error && <p className="text-xs text-red-400 self-center" role="alert">{error}</p>}
              <button
                type="submit"
                disabled={submitting || !name || !email}
                className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-2 shadow-lg shadow-emerald-950"
              >
                {submitting ? 'Saving...' : 'Save Survey Request'}
                <CheckCircle2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
};
