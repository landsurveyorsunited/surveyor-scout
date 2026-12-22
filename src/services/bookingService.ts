
import { db } from './docStore.ts';
import { collection, addDoc, getDocs, query, where, updateDoc, doc, orderBy, deleteDoc } from './docStore.ts';
import { Appointment } from '../types.ts';
import { handleFirestoreError, OperationType } from './firestoreUtils.ts';

const COLLECTION_NAME = 'appointments';

export const bookingService = {
    getAppointments: async (companyId?: string, userId?: string): Promise<Appointment[]> => {
        try {
            const appointmentsRef = collection(db, COLLECTION_NAME);
            let q = query(appointmentsRef, orderBy('createdAt', 'desc'));
            
            if (companyId) {
                q = query(appointmentsRef, where('companyId', '==', companyId), orderBy('createdAt', 'desc'));
            } else if (userId) {
                q = query(appointmentsRef, where('userId', '==', userId), orderBy('createdAt', 'desc'));
            }
            
            const snapshot = await getDocs(q);
            return snapshot.docs.map(doc => ({
                ...doc.data(),
                id: doc.id
            } as Appointment));
        } catch (e) {
            handleFirestoreError(e, OperationType.LIST, COLLECTION_NAME);
            return [];
        }
    },

    requestAppointment: async (appointment: Omit<Appointment, 'id' | 'status' | 'createdAt'>): Promise<Appointment> => {
        try {
            const newAppointment: Omit<Appointment, 'id'> = {
                ...appointment,
                status: 'pending',
                createdAt: new Date().toISOString()
            };
            
            const docRef = await addDoc(collection(db, COLLECTION_NAME), newAppointment);
            return { ...newAppointment, id: docRef.id };
        } catch (e) {
            handleFirestoreError(e, OperationType.WRITE, COLLECTION_NAME);
            throw e;
        }
    },

    updateAppointmentStatus: async (id: string, status: Appointment['status']): Promise<void> => {
        try {
            const docRef = doc(db, COLLECTION_NAME, id);
            await updateDoc(docRef, { status });
        } catch (e) {
            handleFirestoreError(e, OperationType.UPDATE, `${COLLECTION_NAME}/${id}`);
            throw e;
        }
    },

    deleteAppointment: async (id: string): Promise<void> => {
        try {
            const docRef = doc(db, COLLECTION_NAME, id);
            await deleteDoc(docRef);
        } catch (e) {
            handleFirestoreError(e, OperationType.DELETE, `${COLLECTION_NAME}/${id}`);
            throw e;
        }
    },

    submitQuoteRequest: async (quote: any): Promise<any> => {
        try {
            const quotesRef = collection(db, 'quote_requests');
            const docRef = await addDoc(quotesRef, {
                ...quote,
                createdAt: new Date().toISOString(),
                status: quote.status || 'Pending Quote'
            });
            return { ...quote, id: docRef.id };
        } catch (e) {
            handleFirestoreError(e, OperationType.WRITE, 'quote_requests');
            return quote;
        }
    }
};
