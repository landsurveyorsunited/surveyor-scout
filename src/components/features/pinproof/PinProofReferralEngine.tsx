import React, { useState } from 'react';
import { FindMyPinStory, PinProofRecord } from '../../../types/pinproof.ts';
import { Share2, Sparkles, Download, Check, ShieldCheck, ArrowLeft, Image as ImageIcon, QrCode, Copy } from 'lucide-react';
import { pinproofService } from '../../../services/pinproofService.ts';
import { useToast } from '../../../hooks/useToast.ts';

interface PinProofReferralEngineProps {
  property?: PinProofRecord;
  existingStories: FindMyPinStory[];
  onBack: () => void;
  onStoryCreated: (story: FindMyPinStory) => void;
}

export const PinProofReferralEngine: React.FC<PinProofReferralEngineProps> = ({
  property,
  existingStories,
  onBack,
  onStoryCreated
}) => {
  const { showToast } = useToast();
  const [activeSubTab, setActiveSubTab] = useState<'create' | 'gallery'>('create');

  // Story Form State
  const [title, setTitle] = useState('');
  const [initialBelief, setInitialBelief] = useState('');
  const [triggerQuestion, setTriggerQuestion] = useState('');
  const [fieldInvestigation, setFieldInvestigation] = useState('');
  const [professionalFinding, setProfessionalFinding] = useState('');
  const [whyItMattered, setWhyItMattered] = useState('');
  const [ownerApproved, setOwnerApproved] = useState(true);
  const [surveyorApproved, setSurveyorApproved] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Social Preview Format
  const [socialFormat, setSocialFormat] = useState<'square' | 'story' | 'yard-sign'>('square');

  const handleCreateStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !initialBelief.trim()) return;

    setSubmitting(true);
    try {
      const created = await pinproofService.createFindMyPinStory({
        propertyId: property?.id || 'pp-custom',
        ownerName: property?.ownerClaim?.claimantName || 'Property Owner',
        neighborhood: property?.address.subdivisionName || 'Local Neighborhood',
        city: property?.address.city || '',
        state: property?.address.state || '',
        surveyorFirm: property?.surveyorVerification?.firmName || 'Licensed Land Surveying Firm',
        surveyorName: property?.surveyorVerification?.surveyorName || 'Professional Surveyor',
        surveyYear: new Date().getFullYear().toString(),
        title,
        initialBelief,
        triggerQuestion,
        fieldInvestigation,
        professionalFinding,
        whyItMattered,
        monumentPhotoUrl: property?.monuments?.[0]?.photoUrls?.[0] || '',
        ownerApproved,
        surveyorApproved,
        isPublic: true
      });

      onStoryCreated(created);
      showToast('Your #FindMyPin story is now shared with other members.', 'success');
      setActiveSubTab('gallery');
    } catch (err) {
      console.error('Failed to create story:', err);
      showToast((err as Error).message || 'Could not share your story. Please try again.', 'error');
    } finally {
      setSubmitting(false);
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
          <span>Back to PinProof</span>
        </button>
        <div className="flex items-center gap-2 text-brand-accent text-xs font-semibold uppercase tracking-wider">
          <Share2 className="w-4 h-4" />
          Public Education & Viral Storytelling
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white mt-1">#FindMyPin Movement</h1>
        <p className="text-xs sm:text-sm text-gray-400">
          Share your boundary discovery journey. Inspire neighbors to protect their land and understand why professional land surveying matters.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-gray-800 pb-2 text-xs font-medium">
        <button
          type="button"
          onClick={() => setActiveSubTab('create')}
          className={`px-4 py-2 rounded-lg transition-colors ${
            activeSubTab === 'create' ? 'bg-brand-accent text-white font-semibold' : 'text-gray-400 hover:text-white'
          }`}
        >
          Create #FindMyPin Story
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('gallery')}
          className={`px-4 py-2 rounded-lg transition-colors ${
            activeSubTab === 'gallery' ? 'bg-brand-accent text-white font-semibold' : 'text-gray-400 hover:text-white'
          }`}
        >
          Community Stories Gallery ({existingStories.length})
        </button>
      </div>

      {activeSubTab === 'create' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left: 4-Step Narrative Builder Form */}
          <div className="lg:col-span-7 space-y-6">
            <form onSubmit={handleCreateStory} className="p-6 rounded-3xl bg-gray-900 border border-gray-800 space-y-4 shadow-xl">
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">Story Title *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. The Mystery of the 3-Foot Missing Garden Border"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-gray-950 border border-gray-700 text-white text-xs focus:ring-1 focus:ring-brand-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  1. What Did You Originally Believe?
                </label>
                <textarea
                  rows={2}
                  required
                  value={initialBelief}
                  onChange={(e) => setInitialBelief(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-gray-950 border border-gray-700 text-white text-xs focus:ring-1 focus:ring-brand-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  2. What Question Prompted the Survey?
                </label>
                <textarea
                  rows={2}
                  required
                  value={triggerQuestion}
                  onChange={(e) => setTriggerQuestion(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-gray-950 border border-gray-700 text-white text-xs focus:ring-1 focus:ring-brand-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  3. What Evidence Did the Surveyor Uncover?
                </label>
                <textarea
                  rows={2}
                  required
                  value={fieldInvestigation}
                  onChange={(e) => setFieldInvestigation(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-gray-950 border border-gray-700 text-white text-xs focus:ring-1 focus:ring-brand-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  4. Professional Finding & Why It Mattered
                </label>
                <textarea
                  rows={2}
                  required
                  value={whyItMattered}
                  onChange={(e) => setWhyItMattered(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-gray-950 border border-gray-700 text-white text-xs focus:ring-1 focus:ring-brand-accent focus:outline-none"
                />
              </div>

              <div className="pt-2 border-t border-gray-800 space-y-2 text-xs">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="ownerApp"
                    checked={ownerApproved}
                    onChange={(e) => setOwnerApproved(e.target.checked)}
                    className="rounded border-gray-700 text-brand-accent"
                  />
                  <label htmlFor="ownerApp" className="text-gray-300 cursor-pointer">
                    Property Owner approval granted for public educational sharing
                  </label>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="survApp"
                    checked={surveyorApproved}
                    onChange={(e) => setSurveyorApproved(e.target.checked)}
                    className="rounded border-gray-700 text-brand-accent"
                  />
                  <label htmlFor="survApp" className="text-gray-300 cursor-pointer">
                    Licensed Surveyor approval granted (confidential coordinates protected)
                  </label>
                </div>
              </div>

              <div className="pt-4">
                <button
                  type="submit"
                  disabled={submitting || !ownerApproved || !surveyorApproved}
                  className="w-full py-3 rounded-xl bg-brand-accent hover:bg-brand-accent/90 disabled:opacity-50 text-white text-xs font-bold shadow-lg flex items-center justify-center gap-2"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{submitting ? 'Publishing Story...' : 'Publish #FindMyPin Story'}</span>
                </button>
              </div>
            </form>
          </div>

          {/* Right: Live Social Graphic Preview */}
          <div className="lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Social Preview</span>
              <div className="flex bg-gray-900 border border-gray-800 p-1 rounded-lg text-xs">
                <button
                  type="button"
                  onClick={() => setSocialFormat('square')}
                  className={`px-2 py-1 rounded ${socialFormat === 'square' ? 'bg-brand-accent text-white font-semibold' : 'text-gray-400'}`}
                >
                  1:1 Post
                </button>
                <button
                  type="button"
                  onClick={() => setSocialFormat('story')}
                  className={`px-2 py-1 rounded ${socialFormat === 'story' ? 'bg-brand-accent text-white font-semibold' : 'text-gray-400'}`}
                >
                  9:16 Story
                </button>
                <button
                  type="button"
                  onClick={() => setSocialFormat('yard-sign')}
                  className={`px-2 py-1 rounded ${socialFormat === 'yard-sign' ? 'bg-brand-accent text-white font-semibold' : 'text-gray-400'}`}
                >
                  Yard Sign
                </button>
              </div>
            </div>

            {/* Graphic Container */}
            <div className={`p-6 rounded-3xl bg-gradient-to-br from-gray-900 via-gray-950 to-black border border-gray-800 shadow-2xl flex flex-col justify-between space-y-4 ${
              socialFormat === 'story' ? 'min-h-[500px]' : socialFormat === 'yard-sign' ? 'border-4 border-amber-500 bg-black text-amber-300' : 'min-h-[380px]'
            }`}>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-brand-accent/20 border border-brand-accent text-brand-accent">
                    #FindMyPin
                  </span>
                  <span className="text-xs text-gray-400 font-mono">PinProof™ Standard</span>
                </div>

                <h3 className="text-lg font-extrabold text-white leading-tight">
                  {title || 'The Boundary Discovery Story'}
                </h3>
                <p className="text-xs text-gray-400 italic">
                  "{initialBelief}"
                </p>
              </div>

              <div className="p-3 rounded-xl bg-gray-900/90 border border-gray-800 text-xs text-gray-300 space-y-1">
                <div className="text-emerald-400 font-semibold text-xs flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  What the Licensed Surveyor Uncovered:
                </div>
                <p className="text-xs text-gray-300">{fieldInvestigation}</p>
                <p className="text-xs text-emerald-300/90 font-medium pt-1 border-t border-gray-800">
                  {whyItMattered}
                </p>
              </div>

              <div className="pt-2 border-t border-gray-800 flex items-center justify-between text-xs text-gray-400">
                <span>Surveyor Scout Community</span>
                <span className="text-brand-accent font-semibold">Verify Before You Build</span>
              </div>
            </div>

          </div>
        </div>
      ) : (
        /* Stories Gallery */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {existingStories.map((story) => (
            <div key={story.id} className="p-6 rounded-2xl bg-gray-900 border border-gray-800 space-y-4 shadow-xl">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs text-brand-accent font-semibold">{story.neighborhood}, {story.city}, {story.state}</span>
                  <h3 className="text-base font-bold text-white mt-0.5">{story.title}</h3>
                </div>
                <span className="px-2 py-0.5 rounded text-xs font-semibold bg-emerald-950 text-emerald-300 border border-emerald-800">
                  Verified Survey
                </span>
              </div>

              <div className="space-y-2 text-xs text-gray-300">
                <div>
                  <span className="text-gray-400 block font-medium">Initial Belief:</span>
                  <p className="italic text-gray-300">"{story.initialBelief}"</p>
                </div>
                <div>
                  <span className="text-gray-400 block font-medium">Field Investigation:</span>
                  <p className="text-gray-300">{story.fieldInvestigation}</p>
                </div>
                <div>
                  <span className="text-gray-400 block font-medium">Why It Mattered:</span>
                  <p className="text-emerald-400">{story.whyItMattered}</p>
                </div>
              </div>

              <div className="pt-3 border-t border-gray-800 flex items-center justify-between text-xs text-gray-400">
                <span>By {story.surveyorFirm}</span>
                <span className="text-brand-accent font-semibold">{story.sharesCount} Community Shares</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
