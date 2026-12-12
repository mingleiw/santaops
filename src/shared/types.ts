export const SERVICE_IDS = ["factory", "gift-registry", "warehouse", "delivery"] as const;
export type ServiceId = (typeof SERVICE_IDS)[number];

export const DISASTERS = [
  {
    id: "blizzard-factory-outage",
    label: "Blizzard Factory Outage",
    short: "Blizzard",
  },
  {
    id: "sleigh-fleet-gridlock",
    label: "Sleigh Fleet Gridlock",
    short: "Gridlock",
  },
  {
    id: "rogue-elf-credential-leak",
    label: "Rogue Elf Credential Leak",
    short: "Rogue Elf",
  },
  {
    id: "christmas-eve-mega-crisis",
    label: "Christmas Eve Mega-Crisis",
    short: "Mega Crisis",
  },
] as const;

export type ScenarioId = (typeof DISASTERS)[number]["id"];

export type Health = "healthy" | "degraded" | "offline";
export type OrderStatus =
  | "pending"
  | "processing"
  | "packed"
  | "in-transit"
  | "blocked"
  | "rerouted"
  | "delivered";
export type Priority = "P0" | "P1" | "P2";
export type ApprovalAction = "restore_service" | "reroute_delivery" | "revoke_credential";
export type ApprovalStatus = "pending" | "approved" | "denied";
export type Severity = "P0" | "P1" | "RECOVERED" | "ALL CLEAR";
export type AgentRole = "chief" | "engineering" | "logistics" | "security";
export type AgentRunState =
  | "idle"
  | "thinking"
  | "calling_tool"
  | "awaiting_approval"
  | "complete"
  | "error";
export type MissionStatus = "idle" | "running" | "awaiting_approval" | "completed" | "failed";

export interface ServiceView {
  id: ServiceId;
  name: string;
  health: Health;
  latencyMs: number;
  errorRate: number;
  throughputPerMin: number;
  dependencies: ServiceId[];
  statusDetail: string;
}

export interface OrderView {
  id: string;
  gift: string;
  sku: string;
  quantity: number;
  region: string;
  destination: string;
  priority: Priority;
  status: OrderStatus;
  routeId: string;
  blockedReason?: string;
  reservedSku?: string;
}

export interface InventoryView {
  sku: string;
  name: string;
  onHand: number;
  reserved: number;
  available: number;
}

export interface RouteView {
  id: string;
  name: string;
  cost: number;
  capacity: number;
  used: number;
  remaining: number;
  status: "open" | "stalled";
  highCost: boolean;
  regions: string[];
}

export interface CredentialView {
  id: string;
  service: ServiceId;
  name: string;
  kind: string;
  masked: string;
  prefix: string;
  status: "active" | "compromised" | "revoked";
}

export type ApprovalPhase = "requested" | "approved" | "rejected" | "executed" | "verified";

export interface ApprovalView {
  id: string;
  action: ApprovalAction;
  target: string;
  reason: string;
  estimatedCost: number;
  status: ApprovalStatus;
  phase: ApprovalPhase;
  requestedBy: string;
  approver?: string;
  createdAt: string;
  decidedAt?: string;
  executedAt?: string;
  verifiedAt?: string;
  consumed: boolean;
}

export interface IncidentView {
  id: string;
  scenarioId: ScenarioId;
  severity: "P0" | "P1";
  title: string;
  summary: string;
  status: "open" | "resolved";
}

export interface LogView {
  id: string;
  service: ServiceId;
  level: "info" | "warn" | "error";
  message: string;
  ts: string;
}

export type ActivityBadge = "PROPOSAL" | "NEW EVIDENCE" | "PLAN CHANGED" | "PARALLEL ACTION" | "VERIFIED";

export interface WorldEvent {
  seq: number;
  ts: string;
  type: string;
  summary: string;
  actor?: string;
  tool?: string;
  ok?: boolean;
  badge?: ActivityBadge;
  args?: unknown;
  result?: unknown;
  stateVersion?: number;
}

export type WorkshopRoom = "hearth" | "factory" | "registry" | "warehouse" | "delivery";

export interface AgentView {
  state: AgentRunState;
  lastMessage: string;
  currentRoom: WorkshopRoom;
  statusText: string;
}

export interface MissionView {
  id: string | null;
  goal: string;
  status: MissionStatus;
  error?: string;
  agents: Record<AgentRole, AgentView>;
}

export interface VerificationCheck {
  id: "verify_service_health" | "verify_order_fulfillment" | "verify_security" | "get_budget_status";
  pass: boolean;
  detail: string;
}

export interface VerificationReport {
  allPassed: boolean;
  checks: VerificationCheck[];
  failed: string[];
}

export interface CrisisSnapshot {
  factory: string;
  warehouse: string;
  fleet: string;
  threat: string;
  blockedGifts: number;
  budgetRemaining: number;
}

export interface MissionClock {
  label: "SIMULATED";
  totalSeconds: number;
  remainingSeconds: number;
  running: boolean;
  asOf: string;
}

export interface BudgetPlan {
  fast: { label: string; cost: number; verdict: string };
  coordinated: { label: string; low: number; high: number; verdict: string };
}

export type LeaseStatus = "active" | "compromised" | "revoked" | "rotated";

export interface LeaseView {
  leaseId: string;
  itemRef: string;
  grantedTo: string;
  ttlSeconds: number;
  remainingSeconds: number;
  status: LeaseStatus;
}

export interface InterceptView {
  id: string;
  timestamp: string;
  source: string;
  blockedPayload: string;
  targetRef: string;
  actionTaken: string;
}

export interface OnePasswordVault {
  vaultName: "North Pole Ops";
  plaintextSecretsExposed: number;
  leases: LeaseView[];
  intercepts: InterceptView[];
}

export interface McpBridge {
  endpoint: "POST /mcp";
  live: true;
  toolCount: number;
  callCount: number;
  model: string;
}

export interface PublicWorld {
  simulated: true;
  stateVersion: number;
  readiness: number;
  severity: Severity;
  activeScenario: ScenarioId | null;
  budget: { total: number; spent: number; remaining: number };
  secretsLeaked: number;
  pendingGifts: number;
  blockedGifts: number;
  activeAgents: number;
  clock: MissionClock;
  verification: VerificationReport;
  crisisBefore: CrisisSnapshot | null;
  budgetPlan: BudgetPlan | null;
  onePasswordVault: OnePasswordVault;
  mcp: McpBridge;
  services: ServiceView[];
  orders: OrderView[];
  inventory: InventoryView[];
  routes: RouteView[];
  credentials: CredentialView[];
  approvals: ApprovalView[];
  incidents: IncidentView[];
  logs: LogView[];
  events: WorldEvent[];
  mission: MissionView;
  policy: {
    budgetTotal: number;
    highCostApprovalThreshold: number;
    note: string;
  };
}

export const BUDGET_TOTAL = 5000;
export const HIGH_COST_USD = 800;
export const HUMAN_OPERATOR = "human-operator";
