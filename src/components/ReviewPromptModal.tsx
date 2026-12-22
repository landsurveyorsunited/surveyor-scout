import React from 'react';
import { Company } from '../types.ts';
import { XIcon } from './icons.tsx';
import { useDialog } from '../hooks/useDialog.ts';

interface ReviewPromptModalProps {
  company: Company | null;
  onClose: () => void;
  onLeaveReview: (company: Company) => void;
}

export const ReviewPromptModal: React.FC<ReviewPromptModalProps> = ({ company, onClose, onLeaveReview }) => {
  const dialogRef = useDialog(onClose);
  if (!company) return null;

  const handleLeaveReviewClick = () => {
    onLeaveReview(company);
  };

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" className="fixed inset-0 bg-black bg-opacity-75 flex justify-center items-center z-50 p-4" onClick={onClose}>
      <div className="bg-brand-secondary rounded-xl shadow-2xl w-full max-w-md transform transition-all animate-fade-in-up" onClick={(e) => e.stopPropagation()}>
        <div className="p-6 text-center">
          <div className="flex justify-end">
             <button onClick={onClose} className="text-gray-400 hover:text-white -mt-2 -mr-2">
                <XIcon className="w-5 h-5" />
             </button>
          </div>

          <h2 className="text-xl font-bold text-brand-accent mb-2">How was your experience?</h2>
          <p className="text-gray-300 mb-6">
            Your feedback helps others. Would you like to leave a review for <span className="font-bold text-white">{company.name}</span>?
          </p>
          
          <div className="flex justify-center gap-4">
            <button
              onClick={onClose}
              className="w-full bg-gray-600 text-white font-bold py-2 px-4 rounded-md hover:bg-gray-500 transition-colors"
            >
              Maybe Later
            </button>
            <button
              onClick={handleLeaveReviewClick}
              className="w-full bg-blue-600 text-white font-bold py-2 px-4 rounded-md hover:bg-blue-500 transition-colors"
            >
              Leave a Review
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
