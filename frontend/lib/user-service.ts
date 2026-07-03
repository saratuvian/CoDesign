import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from "firebase/firestore";
import {
  updateEmail,
  updateProfile,
  type User as FirebaseUser,
} from "firebase/auth";
import { db } from "@/lib/firebase";
import { clientService } from "@/lib/client-service";
import type { UserProfile, UserRole } from "@/lib/types";

export interface CreateUserProfileInput {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  studioId: string;
}

export interface UpdateUserSettingsInput {
  displayName: string;
  email: string;
  phone: string;
}

function parseRole(value: unknown): UserRole | null {
  if (value === "designer" || value === "client") return value;
  return null;
}

function normalizeTimestamp(value: unknown): string | undefined {
  if (!value) return undefined;
  if (typeof value === "string") return value;
  if (typeof value === "object" && value !== null && "toDate" in value) {
    return (value as Timestamp).toDate().toISOString();
  }
  return undefined;
}

function normalizeEmail(value?: string | null): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  return normalized.length > 0 ? normalized : null;
}

function normalizePhone(value?: string | null): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
}

function mapUserProfile(
  uid: string,
  data: Record<string, unknown>,
): UserProfile | null {
  const role = parseRole(data.role);
  const studioId =
    typeof data.studioId === "string" && data.studioId.trim().length > 0
      ? data.studioId.trim()
      : null;

  if (!role || !studioId) {
    return null;
  }

  return {
    uid,
    email: typeof data.email === "string" ? data.email : "",
    displayName:
      typeof data.displayName === "string" && data.displayName.trim().length > 0
        ? data.displayName
        : "משתמש",
    phone:
      typeof data.phone === "string"
        ? data.phone
        : typeof data.phone === "number"
          ? String(data.phone)
          : undefined,
    role,
    studioId,
    createdAt: normalizeTimestamp(data.createdAt),
    updatedAt: normalizeTimestamp(data.updatedAt),
  };
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  if (!db) return null;
  const snapshot = await getDoc(doc(db, "users", uid));
  if (!snapshot.exists()) return null;
  return mapUserProfile(snapshot.id, snapshot.data());
}

export async function createUserProfileIfMissing(
  input: CreateUserProfileInput,
): Promise<void> {
  if (!db) return;
  const ref = doc(db, "users", input.uid);
  const snapshot = await getDoc(ref);
  if (snapshot.exists()) return;

  await setDoc(ref, {
    uid: input.uid,
    email: input.email,
    displayName: input.displayName,
    role: input.role,
    studioId: input.studioId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function ensureClientProfileFromMatchedClient(
  authUser: FirebaseUser,
): Promise<UserProfile | null> {
  if (!db) return null;

  const userRef = doc(db, "users", authUser.uid);

  const existingProfile = await getUserProfile(authUser.uid);
  if (existingProfile) {
    if (!normalizePhone(existingProfile.phone)) {
      const normalizedExistingEmail = normalizeEmail(authUser.email);
      if (normalizedExistingEmail) {
        const matchedClientForExisting = await clientService.findClientByEmail(
          normalizedExistingEmail,
        );
        const matchedPhone = normalizePhone(matchedClientForExisting?.phone);
        if (matchedPhone) {
          await updateDoc(userRef, {
            phone: matchedPhone,
            updatedAt: serverTimestamp(),
          });
          const refreshedProfile = await getUserProfile(authUser.uid);
          return refreshedProfile ?? existingProfile;
        }
      }
    }
    return existingProfile;
  }

  const normalizedEmail = normalizeEmail(authUser.email);
  if (!normalizedEmail) {
    return null;
  }

  const matchedClient = await clientService.findClientByEmail(normalizedEmail);
  if (!matchedClient) {
    return null;
  }

  try {
    const matchedPhone = normalizePhone(matchedClient.phone);
    await setDoc(userRef, {
      uid: authUser.uid,
      email: normalizedEmail,
      displayName: matchedClient.fullName,
      ...(matchedPhone ? { phone: matchedPhone } : {}),
      role: "client",
      studioId: matchedClient.studioId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.error(
      "[user-service.ensureClientProfileFromMatchedClient] users document creation failed",
      error,
    );
    throw error;
  }

  let canLinkMembership = true;
  const clientRef = doc(db, "clients", matchedClient.id);
  const clientSnapshot = await getDoc(clientRef);

  if (clientSnapshot.exists()) {
    const clientData = clientSnapshot.data() as Record<string, unknown>;
    const existingLinkedUserUid =
      typeof clientData.linkedUserUid === "string"
        ? clientData.linkedUserUid.trim()
        : "";

    if (existingLinkedUserUid && existingLinkedUserUid !== authUser.uid) {
      canLinkMembership = false;
      console.warn(
        "[user-service.ensureClientProfileFromMatchedClient] matched client is linked to another uid",
        {
          clientId: matchedClient.id,
          existingLinkedUserUid,
          authUid: authUser.uid,
        },
      );
    } else if (existingLinkedUserUid !== authUser.uid) {
      await updateDoc(clientRef, {
        linkedUserUid: authUser.uid,
        updatedAt: serverTimestamp(),
      });
    }
  }

  if (canLinkMembership) {
    const projectClientsSnapshot = await getDocs(
      query(
        collection(db, "projectClients"),
        where("studioId", "==", matchedClient.studioId),
        where("clientId", "==", matchedClient.id),
      ),
    );

    for (const projectClientSnapshot of projectClientsSnapshot.docs) {
      const projectClientData = projectClientSnapshot.data() as Record<
        string,
        unknown
      >;
      const projectIdValue =
        typeof projectClientData.projectId === "string"
          ? projectClientData.projectId.trim()
          : "";

      if (!projectIdValue) {
        continue;
      }

      const memberId = `${projectIdValue}_${authUser.uid}`;
      const memberRef = doc(db, "projectMembers", memberId);
      const memberSnapshot = await getDoc(memberRef);
      const existingMemberData = memberSnapshot.exists()
        ? (memberSnapshot.data() as Record<string, unknown>)
        : null;

      await setDoc(memberRef, {
        studioId: matchedClient.studioId,
        projectId: projectIdValue,
        userUid: authUser.uid,
        role: "client",
        clientId: matchedClient.id,
        isActive: true,
        createdAt: existingMemberData?.createdAt ?? serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  const createdProfile = await getUserProfile(authUser.uid);
  if (createdProfile) {
    return createdProfile;
  }

  return {
    uid: authUser.uid,
    email: normalizedEmail,
    displayName: matchedClient.fullName,
    role: "client",
    studioId: matchedClient.studioId,
  };
}

export function subscribeToUserProfile(
  uid: string,
  callback: (profile: UserProfile | null) => void,
): () => void {
  if (!db) {
    callback(null);
    return () => {};
  }

  return onSnapshot(doc(db, "users", uid), (snapshot) => {
    if (!snapshot.exists()) {
      callback(null);
      return;
    }

    callback(mapUserProfile(snapshot.id, snapshot.data()));
  });
}

export async function updateUserSettings(
  authUser: FirebaseUser,
  input: UpdateUserSettingsInput,
): Promise<void> {
  const nextDisplayName = input.displayName.trim();
  const nextEmail = normalizeEmail(input.email);
  const nextPhoneRaw = input.phone.trim();

  if (!nextDisplayName) {
    throw new Error("יש להזין שם תצוגה.");
  }
  if (!nextEmail) {
    throw new Error("יש להזין כתובת אימייל תקינה.");
  }

  const currentAuthEmail = normalizeEmail(authUser.email);
  const shouldUpdateEmail = currentAuthEmail !== nextEmail;

  if ((authUser.displayName ?? "") !== nextDisplayName) {
    try {
      await updateProfile(authUser, { displayName: nextDisplayName });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      throw new Error(`עדכון שם התצוגה נכשל: ${message}`);
    }
  }

  let emailUpdateError: Error | null = null;
  if (shouldUpdateEmail) {
    try {
      await updateEmail(authUser, nextEmail);
    } catch (error) {
      const errorCode =
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        typeof (error as { code?: unknown }).code === "string"
          ? (error as { code: string }).code
          : "";

      if (errorCode === "auth/requires-recent-login") {
        emailUpdateError = new Error(
          "עדכון האימייל דורש אימות מחדש. יש להתנתק ולהתחבר שוב, ואז לנסות לעדכן את האימייל.",
        );
      } else {
        const message = error instanceof Error ? error.message : "Unknown error";
        emailUpdateError = new Error(`עדכון האימייל נכשל: ${message}`);
      }
    }
  }

  if (!db) return;

  const userRef = doc(db, "users", authUser.uid);
  const snapshot = await getDoc(userRef);
  const currentData = snapshot.exists()
    ? (snapshot.data() as Record<string, unknown>)
    : {};

  const currentDisplayName =
    typeof currentData.displayName === "string" ? currentData.displayName : "";
  const currentEmail = normalizeEmail(
    typeof currentData.email === "string" ? currentData.email : null,
  );
  const currentPhoneRaw =
    typeof currentData.phone === "string"
      ? currentData.phone
      : typeof currentData.phone === "number"
        ? String(currentData.phone)
        : "";
  const nextPhone = normalizePhone(nextPhoneRaw) ?? "";

  const updatePayload: Record<string, unknown> = {};
  if (currentDisplayName !== nextDisplayName) {
    updatePayload.displayName = nextDisplayName;
  }
  if (!emailUpdateError && currentEmail !== nextEmail) {
    updatePayload.email = nextEmail;
  }
  if (currentPhoneRaw !== nextPhone) {
    updatePayload.phone = nextPhone;
  }

  if (Object.keys(updatePayload).length === 0) {
    return;
  }

  updatePayload.updatedAt = serverTimestamp();
  await setDoc(userRef, updatePayload, { merge: true });

  if (emailUpdateError) {
    throw emailUpdateError;
  }
}

export async function updateUserProfile(
  authUser: FirebaseUser,
  input: UpdateUserSettingsInput,
): Promise<void> {
  await updateUserSettings(authUser, input);
}
