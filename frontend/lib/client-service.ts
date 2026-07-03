import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
  type QueryDocumentSnapshot,
  type Timestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { Client } from "@/lib/types";

export interface CreateClientInput {
  studioId: string;
  fullName: string;
  phone: string;
  email?: string;
  companyName?: string;
  notes?: string;
  linkedUserUid?: string;
}

export interface UpdateClientInput {
  fullName: string;
  phone: string;
  email?: string;
  companyName?: string;
  notes?: string;
  linkedUserUid?: string;
}

interface ClientDoc {
  studioId: string;
  fullName: string;
  phone: string;
  email?: string;
  companyName?: string;
  notes?: string;
  linkedUserUid?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

function normalizeOptionalString(value?: string): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function normalizeEmail(value?: string | null): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  return normalized.length > 0 ? normalized : null;
}

function toIsoString(value: unknown): string | undefined {
  if (!value) return undefined;
  if (typeof value === "string") return value;
  if (typeof value === "object" && value !== null && "toDate" in value) {
    return (value as Timestamp).toDate().toISOString();
  }
  return undefined;
}

function mapClientDoc(snapshot: QueryDocumentSnapshot<DocumentData>): Client {
  const data = snapshot.data() as ClientDoc;

  return {
    id: snapshot.id,
    studioId: data.studioId,
    fullName: data.fullName,
    phone: data.phone,
    email: normalizeOptionalString(data.email),
    companyName: normalizeOptionalString(data.companyName),
    notes: normalizeOptionalString(data.notes),
    linkedUserUid: normalizeOptionalString(data.linkedUserUid),
    createdAt: toIsoString(data.createdAt) ?? new Date().toISOString(),
    updatedAt: toIsoString(data.updatedAt),
  };
}

function buildOptionalPatchFields(input: {
  email?: string;
  companyName?: string;
  notes?: string;
  linkedUserUid?: string;
}): Record<string, string | ReturnType<typeof deleteField>> {
  const email = normalizeEmail(input.email) ?? undefined;
  const companyName = normalizeOptionalString(input.companyName);
  const notes = normalizeOptionalString(input.notes);
  const linkedUserUid = normalizeOptionalString(input.linkedUserUid);

  return {
    email: email ?? deleteField(),
    companyName: companyName ?? deleteField(),
    notes: notes ?? deleteField(),
    linkedUserUid: linkedUserUid ?? deleteField(),
  };
}

export const clientService = {
  async findClientByEmail(email: string): Promise<Client | null> {
    if (!db) return null;

    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail) {
      return null;
    }

    const clientsRef = collection(db, "clients");
    const matchingClientsQuery = query(
      clientsRef,
      where("email", "==", normalizedEmail),
    );
    const snapshot = await getDocs(matchingClientsQuery);

    if (snapshot.empty) {
      return null;
    }

    if (snapshot.docs.length > 1) {
      console.warn("[clientService.findClientByEmail] multiple clients matched email", {
        email: normalizedEmail,
        matches: snapshot.docs.length,
      });
      return null;
    }

    return mapClientDoc(snapshot.docs[0]);
  },

  async listByStudio(studioId: string): Promise<Client[]> {
    if (!db) return [];

    const clientsRef = collection(db, "clients");
    const clientsQuery = query(
      clientsRef,
      where("studioId", "==", studioId),
      orderBy("createdAt", "desc"),
    );
    const snapshot = await getDocs(clientsQuery);
    return snapshot.docs.map(mapClientDoc);
  },

  async getById(studioId: string, clientId: string): Promise<Client | null> {
    if (!db) return null;

    const clientRef = doc(db, "clients", clientId);
    const snapshot = await getDoc(clientRef);
    if (!snapshot.exists()) return null;

    const data = snapshot.data() as ClientDoc;
    if (data.studioId !== studioId) return null;

    return {
      id: snapshot.id,
      studioId: data.studioId,
      fullName: data.fullName,
      phone: data.phone,
      email: normalizeOptionalString(data.email),
      companyName: normalizeOptionalString(data.companyName),
      notes: normalizeOptionalString(data.notes),
      linkedUserUid: normalizeOptionalString(data.linkedUserUid),
      createdAt: toIsoString(data.createdAt) ?? new Date().toISOString(),
      updatedAt: toIsoString(data.updatedAt),
    };
  },

  async create(input: CreateClientInput): Promise<Client> {
    if (!db) {
      throw new Error("Firestore is not configured");
    }

    const clientsRef = collection(db, "clients");
    const email = normalizeEmail(input.email) ?? undefined;
    const companyName = normalizeOptionalString(input.companyName);
    const notes = normalizeOptionalString(input.notes);
    const linkedUserUid = normalizeOptionalString(input.linkedUserUid);

    const createdRef = await addDoc(clientsRef, {
      studioId: input.studioId,
      fullName: input.fullName.trim(),
      phone: input.phone.trim(),
      ...(email ? { email } : {}),
      ...(companyName ? { companyName } : {}),
      ...(notes ? { notes } : {}),
      ...(linkedUserUid ? { linkedUserUid } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const createdSnapshot = await getDoc(createdRef);
    if (!createdSnapshot.exists()) {
      throw new Error("Created client not found");
    }

    return mapClientDoc(createdSnapshot as QueryDocumentSnapshot<DocumentData>);
  },

  async update(clientId: string, patch: UpdateClientInput): Promise<Client> {
    if (!db) {
      throw new Error("Firestore is not configured");
    }

    const clientRef = doc(db, "clients", clientId);
    await updateDoc(clientRef, {
      fullName: patch.fullName.trim(),
      phone: patch.phone.trim(),
      ...buildOptionalPatchFields(patch),
      updatedAt: serverTimestamp(),
    });

    const updatedSnapshot = await getDoc(clientRef);
    if (!updatedSnapshot.exists()) {
      throw new Error("Client not found");
    }

    return mapClientDoc(updatedSnapshot as QueryDocumentSnapshot<DocumentData>);
  },

  async linkClientUserByEmail(
    uid: string,
    email: string,
    studioId: string,
  ): Promise<Client | null> {
    if (!db) {
      return null;
    }

    const normalizedEmail = normalizeOptionalString(email);
    if (!normalizedEmail) {
      return null;
    }

    const clientsRef = collection(db, "clients");
    const matchingClientsQuery = query(
      clientsRef,
      where("studioId", "==", studioId),
      where("email", "==", normalizedEmail),
    );

    try {
      const clientsSnapshot = await getDocs(matchingClientsQuery);
      if (clientsSnapshot.empty) {
        return null;
      }

      const clientSnapshot = clientsSnapshot.docs[0];
      const clientData = clientSnapshot.data() as ClientDoc;
      const existingLinkedUserUid = normalizeOptionalString(clientData.linkedUserUid);

      if (existingLinkedUserUid && existingLinkedUserUid !== uid) {
        return mapClientDoc(clientSnapshot);
      }

      const clientRef = doc(db, "clients", clientSnapshot.id);
      if (existingLinkedUserUid !== uid) {
        await updateDoc(clientRef, {
          linkedUserUid: uid,
          updatedAt: serverTimestamp(),
        });
      }

      const projectClientsRef = collection(db, "projectClients");
      const projectClientsQuery = query(
        projectClientsRef,
        where("studioId", "==", studioId),
        where("clientId", "==", clientSnapshot.id),
      );
      const projectClientsSnapshot = await getDocs(projectClientsQuery);

      for (const projectClient of projectClientsSnapshot.docs) {
        const projectClientData = projectClient.data() as {
          studioId?: string;
          projectId?: string;
        };
        const projectId = normalizeOptionalString(projectClientData.projectId);
        if (!projectId) {
          continue;
        }

        const memberId = `${projectId}_${uid}`;
        const memberRef = doc(db, "projectMembers", memberId);
        const existingMemberSnapshot = await getDoc(memberRef);

        if (existingMemberSnapshot.exists()) {
          await updateDoc(memberRef, {
            studioId,
            projectId,
            userUid: uid,
            role: "client",
            clientId: clientSnapshot.id,
            isActive: true,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(memberRef, {
            studioId,
            projectId,
            userUid: uid,
            role: "client",
            clientId: clientSnapshot.id,
            isActive: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      const linkedSnapshot = await getDoc(clientRef);
      if (!linkedSnapshot.exists()) {
        return null;
      }

      return mapClientDoc(linkedSnapshot as QueryDocumentSnapshot<DocumentData>);
    } catch (error) {
      console.error("[auto-link] linkClientUserByEmail failed", {
        code:
          typeof error === "object" && error !== null && "code" in error
            ? (error as { code?: unknown }).code
            : undefined,
        message: error instanceof Error ? error.message : String(error),
        studioId,
        normalizedEmail,
        uid,
        error,
      });
      throw error;
    }
  },

  async delete(clientId: string): Promise<void> {
    if (!db) {
      throw new Error("Firestore is not configured");
    }

    await deleteDoc(doc(db, "clients", clientId));
  },

  subscribeByStudio(
    studioId: string,
    callback: (clients: Client[]) => void,
  ): () => void {
    if (!db) {
      callback([]);
      return () => {};
    }

    const clientsRef = collection(db, "clients");
    const clientsQuery = query(
      clientsRef,
      where("studioId", "==", studioId),
      orderBy("createdAt", "desc"),
    );

    return onSnapshot(
      clientsQuery,
      (snapshot) => {
        callback(snapshot.docs.map(mapClientDoc));
      },
      (error) => {
        console.error("clientService.subscribeByStudio failed", error);
        callback([]);
      },
    );
  },
};
