import React, { useState, useEffect } from 'react';
import { PinProofRecord, FindMyPinStory, NeighborhoodParticipation, SurveyLeadRequest } from '../../../types/pinproof.ts';
import { pinproofService } from '../../../services/pinproofService.ts';
import { PinProofLanding } from './PinProofLanding.tsx';
import { PinProofPropertySearch } from './PinProofPropertySearch.tsx';
import { PinProofSurveyRequest } from './PinProofSurveyRequest.tsx';
import { PinProofPropertyWorkspace } from './PinProofPropertyWorkspace.tsx';
import { PinProofSurveyorWorkspace } from './PinProofSurveyorWorkspace.tsx';
import { PinProofPropertyCard } from './PinProofPropertyCard.tsx';
import { PinProofNeighborhoodMap } from './PinProofNeighborhoodMap.tsx';
import { PinProofReferralEngine } from './PinProofReferralEngine.tsx';
import { PinProofLeadDashboard } from './PinProofLeadDashboard.tsx';
import { ShieldCheck, Compass, ArrowLeft } from 'lucide-react';

export type PinProofSubView =
  | 'landing'
  | 'search'
  | 'request'
  | 'workspace'
  | 'verify'
  | 'card'
  | 'neighborhood'
  | 'find-my-pin'
  | 'leads';

interface PinProofRootProps {
  initialPropertyId?: string;
  onExit?: () => void;
  /** Opens the app's sign-in dialog; the survey request form needs an account. */
  onSignIn?: () => void;
}

export const PinProofRoot: React.FC<PinProofRootProps> = ({
  initialPropertyId,
  onExit,
  onSignIn
}) => {
  const [subView, setSubView] = useState<PinProofSubView>(initialPropertyId ? 'card' : 'landing');
  const [properties, setProperties] = useState<PinProofRecord[]>([]);
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>(initialPropertyId || '');
  const [stories, setStories] = useState<FindMyPinStory[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Request intake preset address
  const [requestPresetAddress, setRequestPresetAddress] = useState('');

  useEffect(() => {
    const initData = async () => {
      setLoading(true);
      setLoadError('');
      try {
        const [props, st] = await Promise.all([pinproofService.searchProperties(''), pinproofService.getFindMyPinStories()]);
        setProperties(props);
        setStories(st);
        // A shared link opens that property's card: #/pinproof?token=…
        const params = new URLSearchParams(window.location.hash.split('?')[1] || window.location.search);
        const propParam = params.get('property') || params.get('token');
        if (propParam) {
          const match = props.find((p: PinProofRecord) => p.id === propParam || p.shareToken === propParam || p.propertyId === propParam);
          if (match) {
            setSelectedPropertyId(match.id);
            setSubView('card');
          }
        }
      } catch (e) {
        setLoadError((e as Error).message || 'Could not load your PinProof data.');
      } finally {
        setLoading(false);
      }
    };

    initData();
  }, []);

  const selectedProperty = properties.find(p => p.id === selectedPropertyId) || properties[0];
  const neighborhoods: NeighborhoodParticipation[] = pinproofService.getNeighborhoods(properties);

  const handleNavigate = (view: PinProofSubView, propId?: string) => {
    if (propId) {
      setSelectedPropertyId(propId);
    }
    setSubView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartClaim = (address?: string) => {
    setRequestPresetAddress(address || '');
    setSubView('request');
  };

  const handleRequestSurvey = (address?: string) => {
    setRequestPresetAddress(address || '');
    setSubView('request');
  };

  const handleSubmitSurveyRequest = async (requestData: Omit<SurveyLeadRequest, 'id' | 'createdAt' | 'updatedAt' | 'matchedSurveyorIds'>) => {
    const saved = await pinproofService.submitSurveyRequest(requestData);
    const updatedList = await pinproofService.searchProperties('');
    setProperties(updatedList);
    setSelectedPropertyId(saved.propertyId);
  };

  const handleUpdateProperty = (updated: PinProofRecord) => {
    setProperties((list) => list.map(p => p.id === updated.id ? updated : p));
  };

  const handleStoryCreated = (newStory: FindMyPinStory) => {
    setStories((list) => [newStory, ...list]);
  };

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      {/* Top Module Sub-Navigation Bar */}
      <nav className="sticky top-0 z-30 bg-gray-950/95 backdrop-blur-md border-b border-gray-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14 gap-2">
            {/* Logo / Brand Indicator */}
            <div className="flex items-center gap-2.5">
              {onExit && (
                <button
                  type="button"
                  onClick={onExit}
                  className="p-1.5 rounded-lg bg-gray-900 border border-gray-800 hover:bg-gray-800 text-gray-400 hover:text-white transition-colors mr-1"
                  title="Return to Directory"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => handleNavigate('landing')}
                className="flex items-center gap-2 font-bold text-sm text-white hover:text-brand-accent transition-colors"
              >
                <div className="w-7 h-7 rounded-lg bg-emerald-950 border border-emerald-500/50 flex items-center justify-center text-emerald-400">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <span>PinProof™</span>
              </button>
            </div>

            {/* Sub-nav tabs */}
            <div className="hidden md:flex items-center gap-1 text-xs">
              <button
                type="button"
                onClick={() => handleNavigate('landing')}
                className={`px-3 py-1.5 rounded-lg transition-colors ${
                  subView === 'landing' ? 'bg-brand-accent text-white font-semibold' : 'text-gray-300 hover:text-white hover:bg-gray-900'
                }`}
              >
                Overview
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('search')}
                className={`px-3 py-1.5 rounded-lg transition-colors ${
                  subView === 'search' ? 'bg-brand-accent text-white font-semibold' : 'text-gray-300 hover:text-white hover:bg-gray-900'
                }`}
              >
                Search Properties
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('request')}
                className={`px-3 py-1.5 rounded-lg transition-colors ${
                  subView === 'request' ? 'bg-brand-accent text-white font-semibold' : 'text-gray-300 hover:text-white hover:bg-gray-900'
                }`}
              >
                Request Survey
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('workspace', selectedPropertyId)}
                className={`px-3 py-1.5 rounded-lg transition-colors ${
                  subView === 'workspace' ? 'bg-brand-accent text-white font-semibold' : 'text-gray-300 hover:text-white hover:bg-gray-900'
                }`}
              >
                Property Workspace
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('card', selectedPropertyId)}
                className={`px-3 py-1.5 rounded-lg transition-colors ${
                  subView === 'card' ? 'bg-brand-accent text-white font-semibold' : 'text-gray-300 hover:text-white hover:bg-gray-900'
                }`}
              >
                Public Card
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('neighborhood')}
                className={`px-3 py-1.5 rounded-lg transition-colors ${
                  subView === 'neighborhood' ? 'bg-brand-accent text-white font-semibold' : 'text-gray-300 hover:text-white hover:bg-gray-900'
                }`}
              >
                Neighborhood
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('find-my-pin')}
                className={`px-3 py-1.5 rounded-lg transition-colors ${
                  subView === 'find-my-pin' ? 'bg-brand-accent text-white font-semibold' : 'text-gray-300 hover:text-white hover:bg-gray-900'
                }`}
              >
                #FindMyPin
              </button>
            </div>

            {/* Right Buttons: Leads & Admin */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleNavigate('leads')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                  subView === 'leads' ? 'bg-emerald-600 text-white' : 'bg-gray-900 hover:bg-gray-800 text-emerald-400 border border-emerald-800/40'
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">My Requests</span>
              </button>

            </div>
          </div>
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        {loadError && <p className="mb-4 text-sm text-red-400" role="alert">{loadError}</p>}
        {loading && <p className="mb-4 text-sm text-gray-400" role="status">Loading…</p>}
        {!loading && !selectedProperty && ['workspace', 'verify', 'card'].includes(subView) && (
          <div className="max-w-md mx-auto text-center py-16 space-y-3">
            <p className="text-white font-semibold">You don't have any properties in PinProof yet.</p>
            <p className="text-sm text-gray-400">Request a survey for an address and it will appear here.</p>
            <button type="button" onClick={() => handleNavigate('request')} className="px-4 py-2 rounded-lg bg-brand-accent text-black text-sm font-bold">Request a survey</button>
          </div>
        )}
        {subView === 'landing' && (
          <PinProofLanding
            onNavigate={handleNavigate}
            featuredProperty={properties[0]}
            featuredStories={stories}
          />
        )}

        {subView === 'search' && (
          <PinProofPropertySearch
            properties={properties}
            onSelectProperty={(id) => handleNavigate('card', id)}
            onStartClaim={handleStartClaim}
            onRequestSurvey={handleRequestSurvey}
          />
        )}

        {subView === 'request' && (
          <PinProofSurveyRequest
            initialAddress={requestPresetAddress}
            onSubmitRequest={handleSubmitSurveyRequest}
            onSignIn={onSignIn}
            onCancel={() => handleNavigate('landing')}
          />
        )}

        {subView === 'workspace' && selectedProperty && (
          <PinProofPropertyWorkspace
            property={selectedProperty}
            onBack={() => handleNavigate('landing')}
            onOpenVerifyWorkspace={(id) => handleNavigate('verify', id)}
            onStartStory={(id) => handleNavigate('find-my-pin', id)}
            onUpdateProperty={handleUpdateProperty}
          />
        )}

        {subView === 'verify' && selectedProperty && (
          <PinProofSurveyorWorkspace
            property={selectedProperty}
            onBack={() => handleNavigate('workspace', selectedProperty.id)}
            onSaveVerification={handleUpdateProperty}
          />
        )}

        {subView === 'card' && selectedProperty && (
          <PinProofPropertyCard
            property={selectedProperty}
            onBack={() => handleNavigate('search')}
            onRequestSurveyNearby={(addr) => handleRequestSurvey(addr)}
          />
        )}

        {subView === 'neighborhood' && (
          <PinProofNeighborhoodMap
            neighborhoods={neighborhoods}
            onRequestSurveyInArea={(area) => handleRequestSurvey(area)}
          />
        )}

        {subView === 'find-my-pin' && (
          <PinProofReferralEngine
            property={selectedProperty}
            existingStories={stories}
            onBack={() => handleNavigate('landing')}
            onStoryCreated={handleStoryCreated}
          />
        )}

        {subView === 'leads' && (
          <PinProofLeadDashboard
            onSelectPropertyLead={(propId) => handleNavigate('card', propId)}
          />
        )}

      </main>
    </div>
  );
};
