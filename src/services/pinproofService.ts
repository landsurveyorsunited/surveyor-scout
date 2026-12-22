import { db, collection, doc, getDoc, getDocs, setDoc } from './docStore.ts';
import { PinProofRecord, SurveyLeadRequest, FindMyPinStory, NeighborhoodParticipation, MonumentRecord, VaultDocument } from '../types/pinproof.ts';

/**
 * PinProof data lives on the project backend (/api/docs). Records and survey requests are
 * private to the member who created them; #FindMyPin stories are shared with every signed-in
 * member. Every write goes to the server first and throws if it is refused, so screens can
 * show the error instead of pretending the change was saved.
 */
const RECORDS = 'pinproofRecords';
const REQUESTS = 'pinproofRequests';
const STORIES = 'pinproofStories';

const newId = (prefix: string) =>
  `${prefix}-${(crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '') : Math.random().toString(36).slice(2)).slice(0, 16)}`;
const nowIso = () => new Date().toISOString();

class PinProofService {
  private records: PinProofRecord[] = [];

  private remember(record: PinProofRecord) {
    const i = this.records.findIndex((r) => r.id === record.id);
    if (i >= 0) this.records[i] = record;
    else this.records.unshift(record);
  }

  private async saveRecord(record: PinProofRecord): Promise<PinProofRecord> {
    const saved = { ...record, updatedAt: nowIso() };
    await setDoc(doc(db, RECORDS, saved.id), saved);
    this.remember(saved);
    return saved;
  }

  /** Saves changes to one of your records (e.g. its visibility settings). */
  updateRecord(record: PinProofRecord): Promise<PinProofRecord> {
    return this.saveRecord(record);
  }

  /** Your property records, filtered by address, APN, surveyor or firm. */
  async searchProperties(queryStr: string): Promise<PinProofRecord[]> {
    const snap = await getDocs(collection(db, RECORDS));
    this.records = snap.docs.map((d: any) => d.data() as PinProofRecord);
    const q = (queryStr || '').trim().toLowerCase();
    if (!q) return this.records;
    return this.records.filter((record) => {
      const a = record.address;
      const text = `${a.street} ${a.city} ${a.state} ${a.zip} ${a.apn || ''} ${a.county || ''} ${record.surveyorVerification?.surveyorName || ''} ${record.surveyorVerification?.firmName || ''} ${record.id}`;
      return text.toLowerCase().includes(q);
    });
  }

  async getPropertyById(idOrToken: string): Promise<PinProofRecord | null> {
    const cached = this.records.find((r) => r.id === idOrToken || r.shareToken === idOrToken || r.propertyId === idOrToken);
    if (cached) return cached;
    const snap = await getDoc(doc(db, RECORDS, idOrToken));
    if (!snap.exists()) return null;
    const record = snap.data() as PinProofRecord;
    this.remember(record);
    return record;
  }

  async claimProperty(propertyId: string, claimData: NonNullable<PinProofRecord['ownerClaim']>): Promise<PinProofRecord> {
    const prop = await this.getPropertyById(propertyId);
    if (!prop) throw new Error('That property could not be found.');
    return this.saveRecord({ ...prop, ownerClaim: claimData, status: prop.status === 'unclaimed' ? 'claimed' : prop.status });
  }

  /** Saves a survey request, plus a property record for its address so it shows up in your workspace. */
  async submitSurveyRequest(request: Omit<SurveyLeadRequest, 'id' | 'createdAt' | 'updatedAt' | 'matchedSurveyorIds'>): Promise<SurveyLeadRequest> {
    const t = nowIso();
    let prop = this.records.find((r) => r.id === request.propertyId || r.propertyId === request.propertyId);
    if (!prop) {
      const r = request as any;
      prop = {
        id: newId('pp'),
        propertyId: request.propertyId || newId('PROP'),
        address: {
          street: r.address?.street || r.street || r.propertyAddress || 'Address not given',
          city: r.address?.city || r.city || '',
          state: r.address?.state || r.state || '',
          zip: r.address?.zip || r.zip || '',
          latitude: r.address?.latitude ?? r.latitude ?? 0,
          longitude: r.address?.longitude ?? r.longitude ?? 0,
        },
        status: 'survey_requested',
        monuments: [],
        vaultDocuments: [],
        publicVisibility: {
          enabled: false, generalLocation: true, surveyorIdentity: false, boundaryGeometry: false,
          monuments: false, monumentCoordinates: false, allowNeighborDiscovery: false,
        },
        shareToken: newId('token'),
        createdAt: t,
        updatedAt: t,
      } as PinProofRecord;
    }
    const newRequest: SurveyLeadRequest = {
      ...request,
      propertyId: prop.id,
      id: newId('req'),
      matchedSurveyorIds: [],
      createdAt: t,
      updatedAt: t,
    };
    await setDoc(doc(db, REQUESTS, newRequest.id), newRequest);
    await this.saveRecord({ ...prop, status: 'survey_requested' });
    return newRequest;
  }

  async getSurveyRequests(): Promise<SurveyLeadRequest[]> {
    const snap = await getDocs(collection(db, REQUESTS));
    return snap.docs
      .map((d: any) => d.data() as SurveyLeadRequest)
      .sort((a: SurveyLeadRequest, b: SurveyLeadRequest) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }

  async submitSurveyorVerification(
    propertyId: string,
    verification: NonNullable<PinProofRecord['surveyorVerification']>,
    monuments: MonumentRecord[],
    boundaryGeometry?: PinProofRecord['boundaryGeometry'],
    plainSummary?: PinProofRecord['plainLanguageSummary']
  ): Promise<PinProofRecord> {
    const prop = await this.getPropertyById(propertyId);
    if (!prop) throw new Error('That property could not be found.');
    return this.saveRecord({
      ...prop,
      surveyorVerification: verification,
      monuments,
      ...(boundaryGeometry ? {
        boundaryGeometry: {
          ...boundaryGeometry,
          trustTier: 'surveyor_verified',
          disclaimer: `Boundary survey entered by ${verification.surveyorName}, ${verification.licenseNumber} (${verification.licenseJurisdiction}).`,
        },
      } : {}),
      ...(plainSummary ? { plainLanguageSummary: plainSummary } : {}),
      status: 'surveyor_verified',
    });
  }

  async addVaultDocument(propertyId: string, document: Omit<VaultDocument, 'id' | 'uploadedAt' | 'version'>): Promise<PinProofRecord> {
    const prop = await this.getPropertyById(propertyId);
    if (!prop) throw new Error('That property could not be found.');
    const existing = prop.vaultDocuments || [];
    const newDoc: VaultDocument = { ...document, id: newId('doc'), uploadedAt: nowIso(), version: existing.length + 1 };
    return this.saveRecord({ ...prop, vaultDocuments: [newDoc, ...existing] });
  }

  /** #FindMyPin stories shared by every signed-in member, newest first. */
  async getFindMyPinStories(): Promise<FindMyPinStory[]> {
    const snap = await getDocs(collection(db, STORIES));
    return snap.docs
      .map((d: any) => d.data() as FindMyPinStory)
      .sort((a: FindMyPinStory, b: FindMyPinStory) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }

  async createFindMyPinStory(story: Omit<FindMyPinStory, 'id' | 'createdAt' | 'sharesCount'>): Promise<FindMyPinStory> {
    const newStory: FindMyPinStory = { ...story, id: newId('story'), sharesCount: 0, createdAt: nowIso() };
    await setDoc(doc(db, STORIES, newStory.id), newStory);
    return newStory;
  }

  /** Your records grouped by subdivision (or city). Real counts only — no invented totals. */
  getNeighborhoods(records: PinProofRecord[] = this.records): NeighborhoodParticipation[] {
    const groups = new Map<string, PinProofRecord[]>();
    for (const r of records) {
      const name = r.address.subdivisionName || r.address.city;
      if (!name) continue;
      const key = `${name}|${r.address.city}|${r.address.state}`;
      groups.set(key, [...(groups.get(key) || []), r]);
    }
    return [...groups.entries()].map(([key, rs]) => {
      const [name, city, state] = key.split('|');
      const verified = rs.filter((r) => r.status === 'surveyor_verified').length;
      return {
        areaId: key,
        name,
        city,
        state,
        totalProperties: rs.length,
        participatingProperties: rs.length,
        verifiedCount: verified,
        activeRequestsCount: rs.filter((r) => r.status === 'survey_requested').length,
        completionPercentage: Math.round((verified / rs.length) * 100),
        communityTarget: 100,
      };
    });
  }

  getQrCodeUrl(record: PinProofRecord): string {
    const shareUrl = `${window.location.origin}${window.location.pathname}#/pinproof?token=${encodeURIComponent(record.shareToken || record.id)}`;
    return `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(shareUrl)}`;
  }
}

export const pinproofService = new PinProofService();
