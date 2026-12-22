export type PinProofStatus =
  | 'unclaimed'
  | 'claimed'
  | 'survey_requested'
  | 'surveyor_assigned'
  | 'fieldwork_scheduled'
  | 'fieldwork_completed'
  | 'professional_review'
  | 'surveyor_verified'
  | 'update_requested'
  | 'superseded'
  | 'archived';

export type GeometryTrustTier =
  | 'approximate_parcel' // Dashed Amber (#F59E0B) - Assessor/GIS/Owner
  | 'owner_supplied'     // Dashed Gray (#9CA3AF)
  | 'ai_extracted'       // Dotted Indigo (#6366F1) - Needs human review
  | 'surveyor_reviewed'  // Solid Teal (#0D9488)
  | 'surveyor_verified'; // Solid Emerald (#10B981) - Official Surveyor Seal

export type MonumentStatus =
  | 'found'
  | 'set'
  | 'recovered'
  | 'disturbed'
  | 'destroyed'
  | 'inaccessible'
  | 'not_searched';

export interface MonumentRecord {
  id: string;
  code: string; // e.g., "CP-NW", "PIN-1"
  status: MonumentStatus;
  type: string; // e.g., '1/2" Iron Rebar with Yellow Plastic Cap LS#10442'
  material: string; // Iron Rebar, Pipe, Concrete Monument, Brass Disk, Stone
  size: string; // e.g. 1/2" x 24", 5/8"
  markings?: string;
  condition: 'pristine' | 'leaning' | 'flush' | 'sub-surface' | 'exposed' | 'damaged';
  observedDate: string;
  coordinates?: {
    lat: number;
    lng: number;
    elevationFt?: number;
  };
  coordinateMethod?: 'RTK_GNSS' | 'Total_Station_Traverse' | 'Static_GPS' | 'Cadastral_Computation';
  statedAccuracyFt?: number;
  photoUrls: string[];
  referenceTies?: string[]; // e.g. "N42°E 14.2' to 12\" White Oak blazed"
  isPublicCoordinates: boolean; // Hide exact coordinates from public if private
}

export interface VaultDocument {
  id: string;
  fileName: string;
  documentType:
    | 'signed_survey'
    | 'plat'
    | 'deed'
    | 'legal_description'
    | 'elevation_certificate'
    | 'field_sketch'
    | 'corner_photo'
    | 'title_document'
    | 'permit'
    | 'owner_supplied'
    | 'correspondence';
  fileUrl: string;
  fileSizeBytes: number;
  mimeType: string;
  uploadedAt: string;
  uploadedBy: string;
  uploadedByName?: string;
  isPublic: boolean;
  aiExtractionSummary?: string;
  aiExtractionApproved: boolean;
  version: number;
}

export interface PinProofRecord {
  id: string;
  propertyId: string;
  address: {
    street: string;
    city: string;
    state: string;
    zip: string;
    county?: string;
    apn?: string; // Assessor Parcel Number
    latitude: number;
    longitude: number;
    lotNumber?: string;
    subdivisionName?: string;
  };
  status: PinProofStatus;
  
  // Ownership or authorization claim
  ownerClaim?: {
    claimantId: string;
    claimantName: string;
    relationship:
      | 'Owner'
      | 'Prospective Buyer'
      | 'Seller'
      | 'Tenant with Authorization'
      | 'Realtor / Broker'
      | 'Attorney'
      | 'Title / Closing Professional'
      | 'Contractor'
      | 'HOA Representative'
      | 'Other Authorized Party';
    claimedAt: string;
    purpose: string;
    contactEmail: string;
    contactPhone?: string;
    proofOfOwnershipNote?: string;
  };

  // Official Licensed Land Surveyor Verification
  surveyorVerification?: {
    verifiedAt: string;
    surveyorId: string;
    surveyorName: string;
    firmName: string;
    firmAddress?: string;
    licenseNumber: string;
    licenseJurisdiction: string; // State / Province
    licenseVerificationDate: string;
    surveyProjectNumber: string;
    surveyDate: string;
    fieldworkDates?: string;
    basisOfBearings?: string; // e.g. "Grid North NAD83 (2011) Epoch 2010.00 State Plane TX Central"
    horizontalDatum?: string;
    verticalDatum?: string;
    linearUnits?: 'US_Survey_Feet' | 'International_Feet' | 'Meters';
    certificationStatement: string;
    originalSignedPdfUrl?: string;
    revisionNumber: number;
    supersedesRecordId?: string;
    jurisdictionDisclaimer?: string;
  };

  // Boundary geometry
  boundaryGeometry?: {
    type: 'Polygon';
    coordinates: [number, number][]; // [lng, lat]
    approximatePerimeterFt?: number;
    approximateAcreage?: number;
    trustTier: GeometryTrustTier;
    disclaimer: string;
  };

  // Monument inventory
  monuments: MonumentRecord[];

  // Document Vault
  vaultDocuments: VaultDocument[];

  // Visibility and privacy settings
  publicVisibility: {
    enabled: boolean;
    generalLocation: boolean;
    surveyorIdentity: boolean;
    boundaryGeometry: boolean;
    monuments: boolean;
    monumentCoordinates: boolean;
    allowNeighborDiscovery: boolean;
  };

  // Plain language explanation for property owner
  plainLanguageSummary?: {
    overview: string;
    boundaryHighlights: string[];
    monumentNotes: string;
    easementObservations?: string;
    lastUpdated: string;
  };

  shareToken: string;
  referralCode?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SurveyLeadRequest {
  id: string;
  propertyId: string;
  propertyAddress: string;
  latitude: number;
  longitude: number;
  requestorId: string;
  requestorName: string;
  requestorEmail: string;
  requestorPhone?: string;
  requestorRelationship: string;
  projectType:
    | 'Install a Fence'
    | 'Build an Addition'
    | 'Add a Pool'
    | 'Add a Shed or Accessory Structure'
    | 'Improve a Driveway'
    | 'Landscape Near Boundary'
    | 'Resolve a Neighbor Concern'
    | 'Buy or Sell Property'
    | 'Locate Corners / Pins'
    | 'Review an Easement'
    | 'Subdivide or Combine'
    | 'Begin Construction'
    | 'Replace a Lost Survey'
    | 'Other';
  projectDescription: string;
  desiredTimeline: 'Immediate / Active Dispute' | 'Within 30 Days' | 'Within 90 Days' | 'Flexible / Planning';
  knownSurveyHistory?: string;
  hasExistingDeedOrPlat: boolean;
  knownBoundaryConcerns?: string;
  accessConditions?: string; // e.g. "Gated, dogs, overgrown woods"
  matchedSurveyorIds: string[];
  acceptedBySurveyorId?: string;
  acceptedBySurveyorName?: string;
  status: 'new' | 'matched' | 'surveyor_assigned' | 'fieldwork_scheduled' | 'completed' | 'declined';
  estimatedCostRange?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FindMyPinStory {
  id: string;
  propertyId: string;
  ownerName: string;
  neighborhood: string;
  city: string;
  state: string;
  surveyorFirm: string;
  surveyorName: string;
  surveyYear: string;
  title: string;
  initialBelief: string;      // e.g. "We thought our property ended at the row of pine trees."
  triggerQuestion: string;    // e.g. "Our neighbor wanted to build a retaining wall right against the fence."
  fieldInvestigation: string; // e.g. "The surveyor uncovered an original 1978 iron pin buried 6 inches deep."
  professionalFinding: string;// e.g. "The true boundary was actually 4.2 feet further west than the old fence line."
  whyItMattered: string;      // e.g. "Saved both households thousands in dispute costs and kept our friendship intact."
  monumentPhotoUrl?: string;
  ownerApproved: boolean;
  surveyorApproved: boolean;
  isPublic: boolean;
  sharesCount: number;
  createdAt: string;
}

export interface NeighborhoodParticipation {
  areaId: string;
  name: string;
  city: string;
  state: string;
  totalProperties: number;
  participatingProperties: number;
  verifiedCount: number;
  activeRequestsCount: number;
  completionPercentage: number;
  communityTarget: number;
}
