export type UserRole = 'SUPER_ADMIN' | 'ADMIN' | 'STAFF' | 'DOCTOR' | 'PATIENT';

export type BookingStatus =
  | 'BOOKED'
  | 'CONFIRMED'
  | 'SAMPLE_COLLECTION'
  | 'SAMPLE_RECEIVED'
  | 'PROCESSING'
  | 'REPORT_READY'
  | 'COMPLETED'
  | 'CANCELLED';

export type ReportStatus =
  | 'UPLOADED'
  | 'PENDING_VERIFICATION'
  | 'APPROVED'
  | 'REJECTED';

export type PaymentMethod = 'CASH' | 'UPI' | 'ONLINE';
export type PaymentStatus = 'PENDING' | 'UNDER_REVIEW' | 'VERIFIED' | 'REFUNDED' | 'FAILED';

export const TEST_CATEGORIES = [
  'Hematology',
  'Biochemistry',
  'Clinical Pathology',
  'Microbiology',
  'Immunology',
  'Serology',
  'Thyroid Profile',
  'Liver Function',
  'Kidney Function',
  'Lipid Profile',
  'Diabetes Profile',
  'Health Packages',
] as const;

export const BOOKING_STATUS_FLOW: BookingStatus[] = [
  'BOOKED',
  'CONFIRMED',
  'SAMPLE_COLLECTION',
  'SAMPLE_RECEIVED',
  'PROCESSING',
  'REPORT_READY',
  'COMPLETED',
];

export const TIME_SLOTS = [
  '07:00 AM - 08:30 AM',
  '08:30 AM - 10:00 AM',
  '10:00 AM - 11:30 AM',
  '11:30 AM - 01:00 PM',
  '02:00 PM - 04:00 PM',
  '04:00 PM - 06:00 PM',
] as const;

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  phone?: string;
  role: UserRole;
  branchId?: string;
  active: boolean;
  permissions?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Branch {
  id: string;
  name: string;
  code: string;
  city: string;
  address: string;
  phone: string;
  hours?: string;
  homeCollectionAvailable?: boolean;
  active: boolean;
  createdAt: string;
}

export interface DiagnosticTest {
  id: string;
  name: string;
  code: string;
  category: string;
  description?: string;
  price: number;
  sampleType: string;
  preparation?: string;
  turnaroundTime: string;
  fastingRequired: boolean;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HealthPackage {
  id: string;
  name: string;
  code: string;
  category?: string;
  description?: string;
  includedTestsSummary?: string;
  testCount?: number;
  originalPrice: number;
  discountedPrice: number;
  fastingRequired: boolean;
  turnaroundTime: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Doctor {
  id: string;
  name: string;
  qualification: string;
  specialization: string;
  registrationNumber: string;
  branchId?: string;
  experienceYears?: number;
  bio?: string;
  photoUrl?: string;
  userUid?: string;
  active: boolean;
  createdAt: string;
}

export interface FamilyMember {
  id: string;
  ownerUid: string;
  fullName: string;
  relation: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  phone?: string;
  createdAt: string;
}

export interface Booking {
  id: string;
  bookingCode: string;
  patientUid: string;
  patientName: string;
  patientEmail?: string;
  patientPhone: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  branchId: string;
  collectionType: 'HOME_COLLECTION' | 'LAB_VISIT';
  address?: string;
  bookingDate: string;
  timeSlot: string;
  itemsSummary: string;
  totalAmount: number;
  status: BookingStatus;
  assignedStaffUid?: string;
  assignedStaffName?: string;
  sampleBarcode?: string;
  notes?: string;
  paymentMethod: PaymentMethod;
  paymentStatus: 'PENDING' | 'UNDER_REVIEW' | 'VERIFIED' | 'REFUNDED' | 'FAILED';
  createdAt: string;
  updatedAt: string;
}

export interface Report {
  id: string;
  reportNumber: string;
  bookingId: string;
  bookingCode: string;
  patientUid: string;
  patientName: string;
  patientPhone?: string;
  testSummary: string;
  reportDate: string;
  fileId: string;
  fileName: string;
  fileSize: number;
  assignedDoctorUid?: string;
  assignedDoctorName?: string;
  status: ReportStatus;
  verificationNotes?: string;
  digitalSignatureText?: string;
  uploadedByUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface Payment {
  id: string;
  invoiceNumber: string;
  bookingId: string;
  bookingCode: string;
  patientUid: string;
  patientName: string;
  amount: number;
  method: PaymentMethod;
  transactionRef?: string;
  status: PaymentStatus;
  screenshotFileId?: string;
  screenshotFileName?: string;
  submittedAt?: string;
  verifiedByUid?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationItem {
  id: string;
  recipientUid: string;
  channel: 'IN_APP' | 'EMAIL' | 'SMS' | 'WHATSAPP';
  deliveryStatus: 'LOGGED_IN_APP' | 'PROVIDER_NOT_CONFIGURED' | 'SENT';
  title: string;
  message: string;
  bookingCode?: string;
  read: boolean;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId: string;
  details?: string;
  createdAt: string;
}

export interface GalleryItem {
  id: string;
  title: string;
  desc: string;
  imageUrl: string;
}

export interface TestimonialItem {
  id: string;
  name: string;
  context: string;
  statement: string;
}

export interface VisitorLog {
  id: string;
  page: string;
  deviceType: 'Desktop' | 'Mobile' | 'Tablet';
  sessionKey: string;
  referrer: string;
  visitedAt: string;
}

export interface SiteContent {
  id: string;
  labName?: string;
  heroTitle: string;
  heroSubtitle: string;
  emergencyHelpline: string;
  contactEmail: string;
  operatingHours: string;
  announcement?: string;
  heroImageUrl?: string;
  homeCollectionImageUrl?: string;
  microscopyImageUrl?: string;
  receptionImageUrl?: string;
  aboutTitle?: string;
  aboutBody1?: string;
  aboutBody2?: string;
  homeCollectionTitle?: string;
  homeCollectionSubtitle?: string;
  privacyText?: string;
  termsText?: string;
  galleryItems?: GalleryItem[];
  testimonials?: TestimonialItem[];
  updatedAt: string;
}

export interface SystemSetting {
  id: string;
  upiId?: string;
  paymentMerchantName?: string;
  paymentQrUrl?: string;
  enableCashPayment: boolean;
  enableUpiPayment: boolean;
  enableOnlineGateway: boolean;
  reportRetentionDays: number;
  requireDoctorSignature: boolean;
  sessionTimeoutMinutes: number;
  updatedAt: string;
}

export type PublicPage =
  | 'home'
  | 'about'
  | 'tests'
  | 'categories'
  | 'packages'
  | 'test-details'
  | 'home-collection'
  | 'booking'
  | 'reports'
  | 'doctors'
  | 'laboratory'
  | 'gallery'
  | 'contact'
  | 'privacy'
  | 'terms'
  | 'auth';
