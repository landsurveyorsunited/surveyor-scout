import React, { useEffect, useState } from 'react';
import { MapPin, Calendar, Clock, FileText, CheckCircle2, ShieldCheck, ArrowRight, ArrowLeft, AlertTriangle, User, Mail, Phone, Upload, Sparkles } from 'lucide-react';
import { SurveyLeadRequest } from '../../../types/pinproof.ts';
import { geocodeAddress } from '../../../utils/googleMapsLoader.ts';
import { useAuth } from '../../../hooks/useAuth.ts';
import { directoryV2 } from '../../../services/directoryV2.ts';

// PinProof wording → the directory's project and timing keys (server.js PROPERTY_PROJECTS, INQUIRY_TIMINGS).
const SCOUT_PROJECT: Record<string, string> = {
  'Install a Fence': 'fence', 'Build an Addition': 'fence', 'Add a Pool': 'build', 'Add a Shed or Accessory Structure': 'build',
  'Improve a Driveway': 'boundary', 'Landscape Near Boundary': 'boundary', 'Resolve a Neighbor Concern': 'dispute',
  'Buy or Sell Property': 'purchase', 'Locate Corners / Pins': 'boundary', 'Review an Easement': 'boundary',
  'Subdivide or Combine': 'split', 'Begin Construction': 'construction', 'Replace a Lost Survey': 'boundary', Other: 'not_sure',
};
const SCOUT_TIMING: Record<string, string> = {
  'Immediate / Active Dispute': 'asap', 'Within 30 Days': 'one_month', 'Within 90 Days': 'three_months', 'Flexible / Planning': 'flexible',
};
// "123 Main St, Austin, TX 78759" → street, city, state, ZIP. The server geocodes from city/ZIP and state.
function parseAddress(a: string) {
  const parts = a.split(',').map((x) => x.trim()).filter((x) => x && !/^(usa?|united states)$/i.test(x));
  const tail = parts[parts.length - 1] || '';
  const m = tail.match(/^([A-Za-z]{2})\.?\s*(\d{5})?(?:-\d{4})?$/);
  if (!m) return { street: a, city: '', state: '', zip: (a.match(/\b(\d{5})(?:-\d{4})?\s*$/) || [])[1] || '' };
  return { street: parts.slice(0, -2).join(', '), city: parts.length > 1 ? parts[parts.length - 2] : '', state: m[1].toUpperCase(), zip: m[2] || '' };
}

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
  const [sendToFirms, setSendToFirms] = useState(true);
  const [sent, setSent] = useState<null | { reference: string; firms: number }>(null);
  const [sendError, setSendError] = useState('');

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
      if (sendToFirms) {
        try {
          const details = [
            projectDescription.trim() || projectType,
            knownConcerns.trim() && `Boundary concerns: ${knownConcerns.trim()}`,
            accessConditions.trim() && `Site access: ${accessConditions.trim()}`,
            hasDeedOrPlat && 'I have a deed, plat or prior survey to share.',
            `Relationship to property: ${relationship}. Sent from PinProof.`,
          ].filter(Boolean).join('\n');
          const r = await directoryV2.sendScoutRequest({
            idempotencyKey: `pinproof-${user?.id || ''}-${Date.now()}`,
            projectType: SCOUT_PROJECT[projectType] || 'not_sure',
            timing: SCOUT_TIMING[timeline] || 'flexible',
            site: parseAddress(address),
            contact: { name, email, phone, preferred: 'email' },
            message: details,
          });
          setSent({ reference: r.request.reference, firms: r.request.firmsAlerted });
        } catch (err) {
          setSendError((err as Error).message || 'It could not be sent to firms.');
        }
      }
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
          <h2 className="text-2xl font-bold text-white">{sent ? 'Survey request sent' : 'Survey request saved'}</h2>
          <p className="text-sm text-gray-400">
            {sent
              ? `Request ${sent.reference} went to ${sent.firms} licensed surveying firm${sent.firms === 1 ? '' : 's'} near this address, and a copy is saved in your PinProof workspace. You'll be notified when a firm claims it; follow it under My requests.`
              : sendError
                ? `It's saved to your PinProof workspace, but it wasn't sent to any firm: ${sendError}`
                : "It's saved to your PinProof workspace only. No surveyor has been sent this request or your contact details."}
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
          Save your property and goals to your PinProof workspace and send them to licensed surveying firms near the address.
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
              <p className="text-xs text-gray-400">Saved with this request in your workspace, and shared with the firms it's sent to.</p>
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
              <label className="flex items-start gap-2 cursor-pointer text-gray-300">
                <input type="checkbox" checked={sendToFirms} onChange={(e) => setSendToFirms(e.target.checked)} className="mt-0.5 rounded border-gray-700 text-brand-accent focus:ring-brand-accent" />
                <span>Send this request to licensed surveying firms near this address. They'll get your name, contact details and project description, and the first to claim it will contact you.</span>
              </label>
              {!sendToFirms && <p>Only saved to your workspace. No surveyor will see it.</p>}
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
                {submitting ? (sendToFirms ? 'Sending...' : 'Saving...') : sendToFirms ? 'Send Survey Request' : 'Save Survey Request'}
                <CheckCircle2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
};
