import React, { useState } from 'react';
import { FileText, Upload, Download, Eye, ShieldCheck, Clock, Lock, Sparkles, Check, AlertCircle, X, Plus, Trash2 } from 'lucide-react';
import { VaultDocument, PinProofRecord } from '../../../types/pinproof.ts';
import { api, fileToDataUrl, MAX_UPLOAD_BYTES } from '../../../services/api.ts';

interface PinProofDocumentVaultProps {
  property: PinProofRecord;
  onUploadDocument: (doc: Omit<VaultDocument, 'id' | 'uploadedAt' | 'version'>) => Promise<void>;
  isOwnerOrSurveyor?: boolean;
}

export const PinProofDocumentVault: React.FC<PinProofDocumentVaultProps> = ({
  property,
  onUploadDocument,
  isOwnerOrSurveyor = true
}) => {
  const [showUploadModal, setShowUploadModal] = useState(false);

  // Upload state
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [docType, setDocType] = useState<VaultDocument['documentType']>('plat');
  const [uploading, setUploading] = useState(false);

  const closeUpload = () => { setShowUploadModal(false); setFile(null); setError(''); };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) { setError('That file is too large (max 2 MB).'); return; }

    setUploading(true);
    setError('');
    try {
      // The file goes to private storage that only you can open.
      const { id } = await api<{ id: string }>('/api/files', { body: { kind: 'pinproof', file: { name: file.name, type: file.type, dataUrl: await fileToDataUrl(file) } } });
      await onUploadDocument({
        fileName: file.name,
        documentType: docType,
        fileUrl: `/api/files/${encodeURIComponent(id)}`,
        fileSizeBytes: file.size,
        mimeType: file.type || 'application/octet-stream',
        uploadedBy: 'me',
        uploadedByName: property.ownerClaim?.claimantName || 'You',
        isPublic: false,
      } as Omit<VaultDocument, 'id' | 'uploadedAt' | 'version'>);
      closeUpload();
    } catch (err) {
      console.error('Document upload error:', err);
      setError((err as Error).message || 'The document could not be saved. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <Lock className="w-4 h-4 text-emerald-400" />
            Secure Property Document Vault
          </h3>
          <p className="text-xs text-gray-400">
            Immutable, versioned repository for signed boundary plats, deeds, elevation certificates, and corner photos.
          </p>
        </div>

        {isOwnerOrSurveyor && (
          <button
            type="button"
            onClick={() => setShowUploadModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-accent hover:bg-brand-accent/90 text-white text-xs font-semibold shadow transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload Document</span>
          </button>
        )}
      </div>

      {/* Document List */}
      <div className="space-y-3">
        {property.vaultDocuments && property.vaultDocuments.length > 0 ? (
          property.vaultDocuments.map((doc: VaultDocument) => (
            <div
              key={doc.id}
              className="p-4 rounded-xl bg-gray-950 border border-gray-800 hover:border-gray-700 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-lg bg-gray-900 border border-gray-800 text-brand-accent">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-semibold text-white">{doc.fileName}</h4>
                    <span className="px-2 py-0.5 rounded text-xs font-mono bg-gray-800 text-gray-300">
                      v{doc.version}
                    </span>
                    {doc.isPublic ? (
                      <span className="px-1.5 py-0.5 rounded text-xs font-semibold bg-blue-950 text-blue-300 border border-blue-800">
                        Public Card
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.5 rounded text-xs font-semibold bg-gray-800 text-gray-400">
                        Private Vault
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-gray-400 capitalize mt-0.5">
                    Type: {doc.documentType.replace('_', ' ')} • Uploaded by {doc.uploadedByName || 'User'} on {new Date(doc.uploadedAt).toLocaleDateString()}
                  </p>

                  {/* AI Proposal Chip */}
                  {doc.aiExtractionSummary && (
                    <div className="mt-2 p-2 rounded-lg bg-indigo-950/40 border border-indigo-500/30 text-xs text-indigo-200/90 flex items-start gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-indigo-400 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold text-indigo-300">AI Extracted Summary: </span>
                        {doc.aiExtractionSummary}
                        {!doc.aiExtractionApproved && (
                          <span className="block text-xs text-indigo-400/80 font-mono mt-0.5">
                            Status: Requires professional land surveyor review
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 self-end sm:self-center">
                {doc.fileUrl && doc.fileUrl !== '#' ? (
                  <>
                    <a href={doc.fileUrl} target="_blank" rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 text-xs font-medium flex items-center gap-1.5 transition-colors">
                      <Eye className="w-3.5 h-3.5" />
                      <span>Open</span>
                    </a>
                    <a href={doc.fileUrl} download={doc.fileName}
                      className="px-3 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 text-xs font-medium flex items-center gap-1.5 transition-colors">
                      <Download className="w-3.5 h-3.5" />
                      <span>Download</span>
                    </a>
                  </>
                ) : (
                  <span className="text-xs text-gray-400">No file attached</span>
                )}
              </div>
            </div>
          ))
        ) : (
          <div className="p-8 rounded-xl bg-gray-950/60 border border-gray-800 text-center space-y-2 text-xs text-gray-400">
            <Lock className="w-8 h-8 text-gray-600 mx-auto" />
            <p className="font-medium text-white">No documents uploaded yet.</p>
            <p>Upload deed recordings, historical plats, or fence permits to build your property's permanent vault.</p>
          </div>
        )}
      </div>

      {/* Upload Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-md bg-gray-900 border border-gray-800 rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-gray-800">
              <h4 className="text-base font-bold text-white flex items-center gap-2">
                <Upload className="w-4 h-4 text-brand-accent" />
                Upload to PinProof Vault
              </h4>
              <button
                type="button"
                onClick={closeUpload}
                className="text-gray-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpload} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">Document Category</label>
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value as any)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-gray-950 border border-gray-700 text-white text-xs focus:ring-1 focus:ring-brand-accent focus:outline-none"
                >
                  <option value="signed_survey">Signed & Sealed Survey Plat</option>
                  <option value="plat">Subdivision Recorded Plat</option>
                  <option value="deed">Warranty / Deed of Trust</option>
                  <option value="elevation_certificate">FEMA Elevation Certificate</option>
                  <option value="field_sketch">Surveyor Field Sketch</option>
                  <option value="corner_photo">Corner Monument Photo</option>
                  <option value="permit">Municipal Building Permit</option>
                  <option value="owner_supplied">Owner Supplied Reference</option>
                </select>
              </div>

              <label className="block p-3 rounded-xl border border-dashed border-gray-700 bg-gray-950/80 text-center space-y-2 py-6 cursor-pointer hover:border-brand-accent">
                <Upload className="w-6 h-6 text-gray-400 mx-auto" />
                <div className="text-xs text-gray-300">{file ? file.name : 'Choose a file'}</div>
                <div className="text-xs text-gray-400">PDF, Word, PNG, JPG or WebP · max 2 MB</div>
                <input type="file" className="sr-only" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp"
                  onChange={(e) => { setFile(e.target.files?.[0] || null); setError(''); }} />
              </label>

              {error && <p className="text-xs text-red-400" role="alert">{error}</p>}

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={closeUpload}
                  className="px-4 py-2 rounded-xl bg-gray-800 text-gray-300 text-xs font-semibold hover:bg-gray-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading || !file}
                  className="px-5 py-2 rounded-xl bg-brand-accent hover:bg-brand-accent/90 disabled:opacity-50 text-white text-xs font-semibold"
                >
                  {uploading ? 'Uploading...' : 'Add to Vault'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
