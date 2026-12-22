import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Shield, Loader2, FileSearch, Scale, Info, BookOpen } from 'lucide-react';
import Markdown from 'react-markdown';
import { api } from '../../../services/api.ts';

export const BoundaryAnalysis: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [analysis, setAnalysis] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [formData, setFormData] = useState({
    description: 'Adjoiner installed a vinyl fence encroaching 4.8 feet over our client’s deed line based on a 1992 unrecorded fence agreement with a prior owner.',
    evidence: 'Warranty Deed recorded 2004 (Book 8412, Page 119), 5/8" capped iron rebars recovered at both front and rear corners matching recorded plat, 1992 handwritten note signed by previous owner.',
    jurisdiction: 'Florida'
  });

  const sampleScenarios = [
    {
      name: 'Fence Encroachment & Unrecorded Note',
      description: 'Adjoiner installed a vinyl fence encroaching 4.8 feet over our client’s deed line based on a 1992 unrecorded fence agreement with a prior owner.',
      evidence: 'Warranty Deed recorded 2004 (Book 8412, Page 119), 5/8" capped iron rebars recovered at both front and rear corners matching recorded plat, 1992 handwritten note signed by previous owner.',
      jurisdiction: 'Florida'
    },
    {
      name: 'Senior vs. Junior Deed Overlap',
      description: 'Two adjoining parcels created from parent tract have overlapping legal descriptions where senior deed calls for 200 ft frontage and junior deed calls for 150 ft, leaving an 18-ft strip overlap.',
      evidence: 'Senior deed dated 1968, Junior deed dated 1974, original stone monument found at west boundary, iron pipe at east boundary.',
      jurisdiction: 'Texas'
    },
    {
      name: 'Monument vs. Distance Call Discrepancy',
      description: 'Deed calls "North 89°30\' East 300.00 feet to an old 4-inch concrete right-of-way monument", but measured field distance to found monument is 314.50 feet.',
      evidence: 'DOT right-of-way marker undisturbed since 1956, tax assessor aerial overlay showing 300 ft.',
      jurisdiction: 'Georgia'
    }
  ];

  const handleAnalyze = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api<{ analysis: string }>('/api/boundary/analyze', { body: formData });
      setAnalysis(data.analysis);
    } catch (e) {
      setError((e as Error).message || 'Boundary analysis failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col lg:flex-row h-full bg-[#111827] text-white overflow-hidden font-sans">
      {/* Input Panel */}
      <div className="w-full lg:w-1/3 p-6 border-r border-gray-800 overflow-y-auto bg-gray-900/60">
        <div className="flex items-center gap-2 mb-6">
          <div className="p-2 bg-orange-500/10 rounded-lg text-[#ff9900]">
            <Shield size={24} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white">Boundary Dispute AI</h2>
            <p className="text-xs text-gray-400">Legal hierarchy & retracement conflict analyzer</p>
          </div>
        </div>

        {/* Quick Scenario Templates */}
        <div className="mb-4">
          <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <BookOpen size={13} className="text-[#ff9900]" /> Sample Scenarios
          </label>
          <div className="flex flex-col gap-1.5">
            {sampleScenarios.map((sc, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setFormData({ description: sc.description, evidence: sc.evidence, jurisdiction: sc.jurisdiction })}
                className="text-left text-xs bg-gray-800/80 hover:bg-gray-700/80 p-2 rounded-lg border border-gray-700/60 transition-all text-gray-300 hover:text-white"
              >
                <div className="font-semibold text-white">{sc.name}</div>
                <div className="text-xs text-gray-400 truncate">{sc.jurisdiction} • {sc.description.slice(0, 45)}...</div>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div className="bg-orange-900/20 border border-orange-900/50 p-3.5 rounded-xl flex gap-3">
            <Info className="text-[#ff9900] shrink-0" size={18} />
            <p className="text-xs text-orange-200 leading-relaxed">
              Provides technical evaluation of priority of calls and senior rights. Always verify with county land records and legal counsel.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-1">Dispute Description & Claims</label>
            <textarea
              className="w-full bg-gray-950 border border-gray-700 rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-[#ff9900] outline-none h-28 text-white"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Describe the encroachment, overlapping deed calls, or physical disagreement..."
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-1">Available Evidence / Monuments Found</label>
            <textarea
              className="w-full bg-gray-950 border border-gray-700 rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-[#ff9900] outline-none h-28 text-white"
              value={formData.evidence}
              onChange={(e) => setFormData({ ...formData, evidence: e.target.value })}
              placeholder="List deed dates, found iron pins, stone monuments, fence ages, unrecorded plats..."
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-1">Jurisdiction / State</label>
            <input
              type="text"
              className="w-full bg-gray-950 border border-gray-700 rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-[#ff9900] outline-none text-white"
              value={formData.jurisdiction}
              onChange={(e) => setFormData({ ...formData, jurisdiction: e.target.value })}
              placeholder="e.g. Florida, Texas, California"
            />
          </div>

          <button
            onClick={handleAnalyze}
            disabled={loading || !formData.description}
            className="w-full bg-[#ff9900] hover:bg-orange-500 disabled:opacity-50 text-black font-bold py-3.5 rounded-xl flex items-center justify-center gap-2 transition-all shadow-lg shadow-orange-500/20 cursor-pointer"
          >
            {loading ? <Loader2 className="animate-spin" size={20} /> : <FileSearch size={20} />}
            {loading ? 'Evaluating Precedents & Calls...' : 'Analyze Boundary Conflict'}
          </button>
          {error && <p className="text-sm text-red-400" role="alert">{error}</p>}
        </div>
      </div>

      {/* Analysis Output */}
      <div className="flex-grow p-6 overflow-y-auto bg-[#0b0f19]">
        {analysis ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className="max-w-4xl mx-auto space-y-6"
          >
            <div className="bg-gray-900 rounded-2xl border border-gray-800 p-8 shadow-2xl prose prose-invert max-w-none text-gray-200 leading-relaxed font-sans text-sm">
              <Markdown>{analysis}</Markdown>
            </div>
          </motion.div>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-gray-400 text-center max-w-md mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-gray-800/80 flex items-center justify-center mb-4 text-[#ff9900]">
              <Scale size={32} />
            </div>
            <h3 className="text-xl font-bold text-white mb-2">Automated Boundary Dispute Evaluation</h3>
            <p className="text-sm text-gray-400 leading-relaxed">
              Enter boundary conflict descriptions, conflicting deeds, and recovered monuments to generate an AI evaluation of senior rights, priority of calls, and adverse possession criteria.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

