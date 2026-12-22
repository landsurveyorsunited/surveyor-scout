import React from 'react';
import { ShieldCheck, MapPin, Search, FileText, ArrowRight, CheckCircle2, Lock, Users, Sparkles, AlertTriangle, Compass, Share2 } from 'lucide-react';
import { PinProofRecord, FindMyPinStory, MonumentRecord } from '../../../types/pinproof.ts';

interface PinProofLandingProps {
  onNavigate: (view: 'search' | 'request' | 'workspace' | 'verify' | 'card' | 'neighborhood' | 'find-my-pin' | 'leads' | 'admin', propertyId?: string) => void;
  featuredProperty?: PinProofRecord;
  featuredStories?: FindMyPinStory[];
}

export const PinProofLanding: React.FC<PinProofLandingProps> = ({
  onNavigate,
  featuredProperty,
  featuredStories = []
}) => {
  return (
    <div className="space-y-12 pb-16">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-b from-gray-900 via-gray-900 to-gray-950 border border-gray-800 p-8 sm:p-12 shadow-2xl">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-brand-accent/20 via-transparent to-transparent pointer-events-none" />
        
        {/* Top Badges */}
        <div className="relative z-10 flex flex-wrap items-center gap-3 mb-6">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-brand-accent/20 border border-brand-accent/40 text-brand-accent text-xs font-semibold uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4 text-brand-accent" />
            Surveyor Scout PinProof™
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-950/60 border border-emerald-500/30 text-emerald-300 text-xs font-medium">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            Surveyor-Verified Boundary Standard
          </div>
        </div>

        {/* Hero Copy */}
        <div className="relative z-10 max-w-3xl space-y-4">
          <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight leading-tight">
            The Surveyor-Verified Digital Boundary & Property Vault
          </h1>
          <p className="text-base sm:text-lg text-gray-300 leading-relaxed">
            Stop guessing where your land begins and ends based on inaccurate consumer GPS or approximate tax maps. 
            <strong> PinProof</strong> connects property owners with licensed land surveyors to discover, monument, and securely archive legally verified property boundaries.
          </p>
        </div>

        {/* Primary Action Buttons */}
        <div className="relative z-10 mt-8 flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => onNavigate('search')}
            className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl bg-brand-accent hover:bg-brand-accent/90 text-white font-semibold text-sm shadow-lg shadow-brand-accent/25 transition-all transform active:scale-95"
          >
            <Search className="w-4 h-4" />
            Search Any Property Address
          </button>

          <button
            type="button"
            onClick={() => onNavigate('request')}
            className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-white font-semibold text-sm border border-gray-700 transition-all transform active:scale-95"
          >
            <MapPin className="w-4 h-4 text-emerald-400" />
            Request a Survey Quote
          </button>

          <button
            type="button"
            onClick={() => onNavigate('find-my-pin')}
            className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-gray-900/80 hover:bg-gray-800 text-gray-300 hover:text-white text-xs font-medium border border-gray-800 transition-colors"
          >
            <Share2 className="w-3.5 h-3.5 text-blue-400" />
            #FindMyPin Stories
          </button>

          <button
            type="button"
            onClick={() => onNavigate('leads')}
            className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-950/40 hover:bg-emerald-900/50 text-emerald-300 text-xs font-medium border border-emerald-800/40 transition-colors ml-auto"
          >
            <Compass className="w-3.5 h-3.5" />
            Surveyor Lead Portal
          </button>
        </div>

        {/* Global Mandatory Disclosure Banner */}
        <div className="relative z-10 mt-8 p-4 rounded-xl bg-amber-950/40 border border-amber-500/30 text-xs text-amber-200/90 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <strong className="text-amber-300 font-semibold block mb-0.5">Professional Survey Boundary Disclosure</strong>
            PinProof helps organize and communicate property survey information. Approximate parcel GIS data, owner-submitted lines, and AI-generated summaries are not substitutes for a boundary survey performed and certified on the ground by a licensed land surveyor.
          </div>
        </div>
      </section>

      {/* 3 Core Value Pillars */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="p-6 rounded-2xl bg-gray-900/60 border border-gray-800 hover:border-brand-accent/40 transition-colors space-y-3">
          <div className="w-12 h-12 rounded-xl bg-emerald-950/80 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-white">For Property Owners</h3>
          <p className="text-sm text-gray-400 leading-relaxed">
            Avoid thousands in neighbor fence disputes or building setback code violations. Verify your true corner pins before putting a shovel in the ground.
          </p>
        </div>

        <div className="p-6 rounded-2xl bg-gray-900/60 border border-gray-800 hover:border-brand-accent/40 transition-colors space-y-3">
          <div className="w-12 h-12 rounded-xl bg-blue-950/80 border border-blue-500/30 flex items-center justify-center text-blue-400">
            <Lock className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-white">Permanent Digital Vault</h3>
          <p className="text-sm text-gray-400 leading-relaxed">
            Never lose your sealed survey plat, title deed, or elevation certificate again. Securely share verified boundary cards with contractors, appraisers, and buyers.
          </p>
        </div>

        <div className="p-6 rounded-2xl bg-gray-900/60 border border-gray-800 hover:border-brand-accent/40 transition-colors space-y-3">
          <div className="w-12 h-12 rounded-xl bg-amber-950/80 border border-amber-500/30 flex items-center justify-center text-amber-400">
            <Users className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-white">For Licensed Surveyors</h3>
          <p className="text-sm text-gray-400 leading-relaxed">
            Receive qualified local boundary leads from educated property owners. Showcase verified projects, publish immutable plats, and protect your professional standard.
          </p>
        </div>
      </section>

      {/* Featured Verified Sample Showcase */}
      {featuredProperty?.status === 'surveyor_verified' && (
        <section className="rounded-3xl bg-gray-900/80 border border-gray-800 p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-800 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-950 border border-emerald-500/40 text-emerald-300">
                  Your verified property
                </span>
                <span className="text-xs text-gray-400">{featuredProperty.address.city}{featuredProperty.address.state ? `, ${featuredProperty.address.state}` : ''}</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-white mt-1">
                {featuredProperty.address.street}
              </h2>
              <p className="text-xs text-gray-400">
                {featuredProperty.address.city}, {featuredProperty.address.state} {featuredProperty.address.zip} • APN: {featuredProperty.address.apn}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('card', featuredProperty.id)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-all self-start sm:self-center"
            >
              <span>View Full PinProof Card</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 rounded-xl overflow-hidden border border-gray-800 bg-gray-950 p-4 space-y-4">
              <div className="flex items-center justify-between text-xs text-gray-400">
                <span className="font-semibold text-gray-200">Surveyor Seal & Credentials</span>
                <span className="text-emerald-400 font-mono">Status: Verified</span>
              </div>
              <div className="p-3 rounded-lg bg-gray-900 border border-gray-800 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-gray-400">Responsible Surveyor:</span>
                  <span className="font-bold text-white">{featuredProperty.surveyorVerification?.surveyorName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">License Jurisdiction:</span>
                  <span className="text-gray-300">{featuredProperty.surveyorVerification?.licenseNumber} ({featuredProperty.surveyorVerification?.licenseJurisdiction})</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">Firm Name:</span>
                  <span className="text-gray-300">{featuredProperty.surveyorVerification?.firmName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">Basis of Bearings:</span>
                  <span className="text-gray-300 font-mono text-xs">{featuredProperty.surveyorVerification?.basisOfBearings}</span>
                </div>
              </div>

              {featuredProperty.plainLanguageSummary && (
                <div className="p-3 rounded-lg bg-gray-900/50 border border-gray-800 text-xs text-gray-300 space-y-2">
                  <div className="font-semibold text-white flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-brand-accent" />
                    Plain-Language Homeowner Summary
                  </div>
                  <p className="text-gray-300 leading-relaxed">
                    {featuredProperty.plainLanguageSummary.overview}
                  </p>
                  <ul className="list-disc pl-4 space-y-1 text-gray-400">
                    {featuredProperty.plainLanguageSummary.boundaryHighlights.map((hl: string, i: number) => (
                      <li key={i}>{hl}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Monuments Counter & Quick Facts */}
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-gray-950 border border-gray-800 space-y-3">
                <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Monument Inventory</h4>
                <div className="text-3xl font-extrabold text-white">
                  {featuredProperty.monuments?.length || 0}
                  <span className="text-xs font-normal text-gray-400 ml-2">Corner Pins Recovered/Set</span>
                </div>
                <div className="space-y-1.5 text-xs">
                  {featuredProperty.monuments?.map((mon: MonumentRecord) => (
                    <div key={mon.id} className="flex items-center justify-between p-2 rounded bg-gray-900/80 border border-gray-800/80">
                      <span className="font-mono font-bold text-gray-200">{mon.code}</span>
                      <span className="text-emerald-400 capitalize">{mon.status}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-brand-accent/10 border border-brand-accent/30 space-y-2">
                <h4 className="text-xs font-bold text-brand-accent uppercase">Own This Property?</h4>
                <p className="text-xs text-gray-300">
                  Access the complete high-resolution plat PDF, elevation notes, and manage share permissions.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('workspace', featuredProperty.id)}
                  className="w-full py-2 rounded-lg bg-brand-accent hover:bg-brand-accent/90 text-white text-xs font-semibold transition-colors mt-2"
                >
                  Open Property Workspace
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* #FindMyPin Community Story Spotlight */}
      {featuredStories.length > 0 && (
        <section className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2 text-brand-accent text-xs font-semibold uppercase tracking-wider">
                <Share2 className="w-3.5 h-3.5" />
                Community Stories
              </div>
              <h2 className="text-2xl font-bold text-white mt-1">#FindMyPin Experiences</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('find-my-pin')}
              className="text-xs font-medium text-brand-accent hover:underline flex items-center gap-1"
            >
              <span>View All Stories</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {featuredStories.slice(0, 2).map((story) => (
              <div key={story.id} className="p-6 rounded-2xl bg-gray-900/70 border border-gray-800 space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-xs text-gray-400">{story.neighborhood}, {story.city}, {story.state}</span>
                    <h3 className="text-base font-bold text-white mt-0.5">{story.title}</h3>
                  </div>
                  <span className="px-2 py-0.5 rounded text-xs font-semibold bg-blue-950 text-blue-300 border border-blue-800">
                    #FindMyPin
                  </span>
                </div>

                <div className="space-y-2 text-xs text-gray-300">
                  <div>
                    <strong className="text-gray-400 block">Initial Belief:</strong>
                    <p className="italic text-gray-300">"{story.initialBelief}"</p>
                  </div>
                  <div>
                    <strong className="text-gray-400 block">What Was Discovered:</strong>
                    <p className="text-emerald-300">{story.professionalFinding}</p>
                  </div>
                </div>

                <div className="pt-3 border-t border-gray-800 flex items-center justify-between text-xs text-gray-400">
                  <span>Verified by {story.surveyorFirm}</span>
                  <span className="text-brand-accent font-semibold">{story.sharesCount} Shares</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* How It Works 4-Step Process */}
      <section className="rounded-3xl bg-gray-900/40 border border-gray-800 p-8 space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <h2 className="text-2xl sm:text-3xl font-bold text-white">How PinProof Works</h2>
          <p className="text-xs sm:text-sm text-gray-400">
            From initial approximate discovery to an immutable, surveyor-verified digital property record.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="p-5 rounded-xl bg-gray-900 border border-gray-800 space-y-2.5">
            <div className="w-8 h-8 rounded-lg bg-gray-800 flex items-center justify-center font-bold text-sm text-white">
              1
            </div>
            <h4 className="text-sm font-bold text-white">Search or Claim</h4>
            <p className="text-xs text-gray-400 leading-relaxed">
              Locate your address or parcel APN. View approximate county GIS boundaries with clear disclaimers.
            </p>
          </div>

          <div className="p-5 rounded-xl bg-gray-900 border border-gray-800 space-y-2.5">
            <div className="w-8 h-8 rounded-lg bg-brand-accent/20 text-brand-accent border border-brand-accent/40 flex items-center justify-center font-bold text-sm">
              2
            </div>
            <h4 className="text-sm font-bold text-white">Request Field Survey</h4>
            <p className="text-xs text-gray-400 leading-relaxed">
              Describe your fence, pool, or boundary project. Match directly with licensed local land surveyors.
            </p>
          </div>

          <div className="p-5 rounded-xl bg-gray-900 border border-gray-800 space-y-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-900/40 text-blue-300 border border-blue-700/40 flex items-center justify-center font-bold text-sm">
              3
            </div>
            <h4 className="text-sm font-bold text-white">Field Investigation</h4>
            <p className="text-xs text-gray-400 leading-relaxed">
              The licensed surveyor recovers or sets permanent iron pins, verifies deeds, and prepares the certified plat.
            </p>
          </div>

          <div className="p-5 rounded-xl bg-gray-900 border border-gray-800 space-y-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-900/40 text-emerald-300 border border-emerald-700/40 flex items-center justify-center font-bold text-sm">
              4
            </div>
            <h4 className="text-sm font-bold text-white">Issue PinProof Seal</h4>
            <p className="text-xs text-gray-400 leading-relaxed">
              The surveyor signs and issues the immutable digital boundary identity, document vault, and QR Property Card.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
