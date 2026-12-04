import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  DEFAULT_SITE_CONTENT,
  DEFAULT_SYSTEM_SETTING,
  SEED_BRANCHES,
  SEED_DOCTORS,
  SEED_PACKAGES,
  SEED_TESTS,
} from '../data/seedCatalog';
import type {
  AuditLog,
  Booking,
  Branch,
  DiagnosticTest,
  Doctor,
  FamilyMember,
  HealthPackage,
  NotificationItem,
  Payment,
  Report,
  SiteContent,
  SystemSetting,
  UserProfile,
} from '../types/diagnostic';

export function makeId(prefix: string): string {
  const rand = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  return `${prefix}-${rand}`;
}

export async function writeAuditLog(entry: Omit<AuditLog, 'id' | 'createdAt'>): Promise<void> {
  const id = makeId('audit');
  const payload: AuditLog = {
    id,
    ...entry,
    createdAt: new Date().toISOString(),
  };
  try {
    await setDoc(doc(db, 'auditLogs', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `auditLogs/${id}`);
  }
}

export async function createNotification(
  item: Omit<NotificationItem, 'id' | 'createdAt' | 'read'>
): Promise<void> {
  const id = makeId('notif');
  const payload: NotificationItem = {
    id,
    ...item,
    read: false,
    createdAt: new Date().toISOString(),
  };
  try {
    await setDoc(doc(db, 'notifications', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `notifications/${id}`);
  }
}

export async function seedInitialCatalogIfEmpty(): Promise<{ seeded: boolean }> {
  try {
    const existingTests = await getDocs(collection(db, 'tests'));
    if (!existingTests.empty) {
      return { seeded: false };
    }
    const batch = writeBatch(db);
    for (const branch of SEED_BRANCHES) {
      batch.set(doc(db, 'branches', branch.id), branch);
    }
    for (const t of SEED_TESTS) {
      batch.set(doc(db, 'tests', t.id), t);
    }
    for (const p of SEED_PACKAGES) {
      batch.set(doc(db, 'packages', p.id), p);
    }
    for (const d of SEED_DOCTORS) {
      batch.set(doc(db, 'doctors', d.id), d);
    }
    batch.set(doc(db, 'siteContent', 'main'), DEFAULT_SITE_CONTENT);
    batch.set(doc(db, 'systemSettings', 'global'), DEFAULT_SYSTEM_SETTING);
    await batch.commit();
    return { seeded: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'seedInitialCatalog');
  }
}

// Public Catalog Subscriptions
export function subscribeTests(onData: (items: DiagnosticTest[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'tests'),
    (snap) => {
      if (snap.empty) {
        onData(SEED_TESTS);
        return;
      }
      onData(snap.docs.map((d) => d.data() as DiagnosticTest));
    },
    (err) => {
      console.warn('Tests listener fallback:', err.message);
      onData(SEED_TESTS);
    }
  );
}

export function subscribePackages(onData: (items: HealthPackage[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'packages'),
    (snap) => {
      if (snap.empty) {
        onData(SEED_PACKAGES);
        return;
      }
      onData(snap.docs.map((d) => d.data() as HealthPackage));
    },
    (err) => {
      console.warn('Packages listener fallback:', err.message);
      onData(SEED_PACKAGES);
    }
  );
}

export function subscribeBranches(onData: (items: Branch[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'branches'),
    (snap) => {
      if (snap.empty) {
        onData(SEED_BRANCHES);
        return;
      }
      onData(snap.docs.map((d) => d.data() as Branch));
    },
    (err) => {
      console.warn('Branches listener fallback:', err.message);
      onData(SEED_BRANCHES);
    }
  );
}

export function subscribeDoctors(onData: (items: Doctor[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'doctors'),
    (snap) => {
      if (snap.empty) {
        onData(SEED_DOCTORS);
        return;
      }
      onData(snap.docs.map((d) => d.data() as Doctor));
    },
    (err) => {
      console.warn('Doctors listener fallback:', err.message);
      onData(SEED_DOCTORS);
    }
  );
}

export function subscribeSiteContent(onData: (item: SiteContent) => void): Unsubscribe {
  return onSnapshot(
    doc(db, 'siteContent', 'main'),
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_SITE_CONTENT);
        return;
      }
      onData(snap.data() as SiteContent);
    },
    () => {
      onData(DEFAULT_SITE_CONTENT);
    }
  );
}

// Role-Protected Subscriptions
export function subscribeBookings(
  uid: string,
  allAccess: boolean,
  onData: (items: Booking[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = allAccess
    ? query(collection(db, 'bookings'), orderBy('createdAt', 'desc'))
    : query(collection(db, 'bookings'), where('patientUid', '==', uid));

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as Booking);
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'bookings');
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeReports(
  uid: string,
  allAccess: boolean,
  onData: (items: Report[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = allAccess
    ? query(collection(db, 'reports'), orderBy('createdAt', 'desc'))
    : query(
        collection(db, 'reports'),
        where('patientUid', '==', uid),
        where('status', '==', 'APPROVED')
      );

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as Report);
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'reports');
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribePayments(
  uid: string,
  allAccess: boolean,
  onData: (items: Payment[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = allAccess
    ? query(collection(db, 'payments'), orderBy('createdAt', 'desc'))
    : query(collection(db, 'payments'), where('patientUid', '==', uid));

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as Payment);
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'payments');
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeFamilyMembers(
  uid: string,
  onData: (items: FamilyMember[]) => void
): Unsubscribe {
  const q = query(collection(db, 'familyMembers'), where('ownerUid', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as FamilyMember));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'familyMembers')
  );
}

export function subscribeNotifications(
  uid: string,
  onData: (items: NotificationItem[]) => void
): Unsubscribe {
  const q = query(collection(db, 'notifications'), where('recipientUid', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as NotificationItem);
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
  );
}

export function subscribeUsers(onData: (items: UserProfile[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'users'),
    (snap) => onData(snap.docs.map((d) => d.data() as UserProfile)),
    (err) => handleFirestoreError(err, OperationType.LIST, 'users')
  );
}

export function subscribeAuditLogs(onData: (items: AuditLog[]) => void): Unsubscribe {
  const q = query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as AuditLog)),
    (err) => handleFirestoreError(err, OperationType.LIST, 'auditLogs')
  );
}

export function subscribeSystemSettings(
  onData: (item: SystemSetting) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'systemSettings', 'global'),
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_SYSTEM_SETTING);
        return;
      }
      onData(snap.data() as SystemSetting);
    },
    (err) => handleFirestoreError(err, OperationType.GET, 'systemSettings/global')
  );
}

// Mutations
export async function saveTest(test: DiagnosticTest): Promise<void> {
  try {
    await setDoc(doc(db, 'tests', test.id), test);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `tests/${test.id}`);
  }
}

export async function removeTest(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'tests', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `tests/${id}`);
  }
}

export async function savePackage(pkg: HealthPackage): Promise<void> {
  try {
    await setDoc(doc(db, 'packages', pkg.id), pkg);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `packages/${pkg.id}`);
  }
}

export async function saveBranch(branch: Branch): Promise<void> {
  try {
    await setDoc(doc(db, 'branches', branch.id), branch);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `branches/${branch.id}`);
  }
}

export async function saveDoctor(doctor: Doctor): Promise<void> {
  try {
    await setDoc(doc(db, 'doctors', doctor.id), doctor);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `doctors/${doctor.id}`);
  }
}

export async function saveFamilyMember(member: FamilyMember): Promise<void> {
  try {
    await setDoc(doc(db, 'familyMembers', member.id), member);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `familyMembers/${member.id}`);
  }
}

export async function removeFamilyMember(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'familyMembers', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `familyMembers/${id}`);
  }
}

export async function createBookingWithPayment(
  booking: Booking,
  payment: Payment
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'bookings', booking.id), booking);
    batch.set(doc(db, 'payments', payment.id), payment);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `bookings/${booking.id}`);
  }
}

export async function updateBookingFields(
  id: string,
  fields: Partial<Booking>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'bookings', id), {
      ...fields,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `bookings/${id}`);
  }
}

export async function saveReport(report: Report): Promise<void> {
  try {
    await setDoc(doc(db, 'reports', report.id), report);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `reports/${report.id}`);
  }
}

export async function updateReportFields(
  id: string,
  fields: Partial<Report>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'reports', id), {
      ...fields,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reports/${id}`);
  }
}

export async function updatePaymentFields(
  id: string,
  fields: Partial<Payment>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'payments', id), {
      ...fields,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `payments/${id}`);
  }
}

export async function updateUserAccount(
  uid: string,
  fields: Partial<UserProfile>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...fields,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function saveSiteContent(content: SiteContent): Promise<void> {
  try {
    await setDoc(doc(db, 'siteContent', content.id), content);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `siteContent/${content.id}`);
  }
}

export async function saveSystemSettings(setting: SystemSetting): Promise<void> {
  try {
    await setDoc(doc(db, 'systemSettings', setting.id), setting);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `systemSettings/${setting.id}`);
  }
}

export async function markNotificationRead(id: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', id), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
  }
}
