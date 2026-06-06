/**
 * @pharmacy-fefo/shared
 *
 * API contract types shared between the NestJS backend and the React frontend —
 * mirror DOMAIN_MODEL.md / API.md. Single source of truth to avoid FE/BE drift.
 */

export const SHARED_PACKAGE_NAME = '@pharmacy-fefo/shared';

export type Role = 'ADMIN' | 'MANAGER' | 'PHARMACIST';
export type UserStatus = 'ACTIVE' | 'INVITED' | 'DISABLED';
export type BatchStatus = 'ACTIVE' | 'QUARANTINED' | 'DEPLETED';
export type MovementType = 'RECEIVE' | 'DISPENSE' | 'WRITE_OFF';
export type ProductForm =
  | 'TABLET'
  | 'CAPSULE'
  | 'SYRUP'
  | 'INJECTION'
  | 'CREAM'
  | 'DROPS'
  | 'OTHER';
export type NotificationType = 'NEAR_EXPIRY' | 'LOW_STOCK' | 'SYSTEM';

export const PRODUCT_FORMS: ProductForm[] = [
  'TABLET',
  'CAPSULE',
  'SYRUP',
  'INJECTION',
  'CREAM',
  'DROPS',
  'OTHER',
];

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  tenantSlug?: string;
}

export interface UserProfile {
  id: string;
  tenantId: string;
  email: string;
  fullName: string;
  role: Role;
  status: UserStatus;
  createdAt: string;
}

export interface Product {
  id: string;
  name: string;
  genericName: string | null;
  brand: string | null;
  form: ProductForm;
  strength: string | null;
  barcode: string | null;
  atcCode: string | null;
  unitsPerPack: number;
  reorderPoint: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductDetail extends Product {
  onHand: number;
}

export interface Batch {
  id: string;
  productId: string;
  batchNumber: string;
  expiryDate: string;
  quantityUnits: number;
  costPrice: string;
  supplierName: string | null;
  receivedAt: string;
  status: BatchStatus;
}

export interface InventoryRow extends Product {
  onHand: number;
}

export interface StockMovement {
  id: string;
  productId: string;
  batchId: string;
  type: MovementType;
  quantityUnits: number;
  reason: string | null;
  dispenseId: string | null;
  actorUserId: string;
  createdAt: string;
}

export interface DispenseAllocation {
  batchId: string;
  batchNumber: string;
  expiryDate: string;
  units: number;
}

export interface DispenseResult {
  dispenseId: string;
  productId: string;
  requestedUnits: number;
  allocations: DispenseAllocation[];
}

export interface TenantSettings {
  tenantId: string;
  nearExpiryThresholdsDays: number[];
  lowStockEnabled: boolean;
  digestSendHour: number;
  timezone: string;
  autoQuarantineExpired: boolean;
}

export interface NearExpiryFinding {
  batchId: string;
  productId: string;
  productName: string;
  batchNumber: string;
  expiryDate: string;
  quantityUnits: number;
  daysToExpiry: number;
}

export interface LowStockFinding {
  productId: string;
  productName: string;
  onHand: number;
  reorderPoint: number;
}

export interface AlertFindings {
  nearExpiry: NearExpiryFinding[];
  lowStock: LowStockFinding[];
}

export interface Notification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  data: unknown;
  readAt: string | null;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  before: unknown;
  after: unknown;
  createdAt: string;
}

export interface InviteResult {
  id: string;
  email: string;
  role: Role;
  expiresAt: string;
  token: string;
}

export interface Paginated<T> {
  data: T[];
  page: number;
  limit: number;
  total: number;
}
