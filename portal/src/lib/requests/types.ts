import { z } from 'zod';

export const STATUSES = ['submitted', 'in_review', 'in_progress', 'completed', 'cancelled'] as const;
export type RequestStatus = (typeof STATUSES)[number];
export const PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;
export type Priority = (typeof PRIORITIES)[number];

export interface ServiceRequest {
  userId: string;
  id: string; // e.g. SR-20261205-4F2A
  serviceId: string;
  title: string;
  details: string;
  priority: Priority;
  status: RequestStatus;
  createdAt: string;
  updatedAt: string;
}

export const NewRequestSchema = z.object({
  serviceId: z.string().min(1),
  title: z.string().trim().min(4, 'Title must be at least 4 characters').max(120),
  details: z.string().trim().min(10, 'Please add a bit more detail (10+ characters)').max(4000),
  priority: z.enum(PRIORITIES).default('normal'),
});
export type NewRequest = z.infer<typeof NewRequestSchema>;

export interface RequestStore {
  list(userId: string): Promise<ServiceRequest[]>;
  get(userId: string, id: string): Promise<ServiceRequest | undefined>;
  create(userId: string, input: NewRequest): Promise<ServiceRequest>;
  setStatus(userId: string, id: string, status: RequestStatus): Promise<ServiceRequest | undefined>;
}

export function newRequestId(now = new Date()): string {
  const d = now.toISOString().slice(0, 10).replace(/-/g, '');
  const rand = Math.random().toString(16).slice(2, 6).toUpperCase();
  return `SR-${d}-${rand}`;
}
