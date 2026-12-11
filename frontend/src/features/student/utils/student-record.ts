import type { StudentList, StudentRecord } from "@/features/student/types/student.types";
import { formatDateTime } from "@/utils/date";
import { getAdminActivityTemplateThumbnail, getAdminActivityThumbnail } from "@/features/admin/utils/admin-activity";
export const isRecord = (value: unknown): value is StudentRecord => typeof value === "object" && value !== null && !Array.isArray(value);
export const valueText = (value: unknown): string => typeof value === "string" || typeof value === "number" ? String(value) : "—";
export const recordId = (record: StudentRecord): string => valueText(record.id ?? record.assignmentId ?? record.submissionId ?? record.assessmentId);
export function listFrom(payload: unknown, key: string): StudentList { if (!isRecord(payload)) return { records: [], pagination: null }; return { records: Array.isArray(payload[key]) ? payload[key].filter(isRecord) : [], pagination: isRecord(payload.pagination) ? payload.pagination : null }; }
const blocked = /password|pin|token|secret|hash|correctanswer|acceptableanswer|iscorrect|internalnotes|audit|path|key$/i;
export const safeEntries = (record: StudentRecord): [string, unknown][] => Object.entries(record).filter(([key]) => !blocked.test(key));

export function assignmentAvailabilityLabel(status: unknown): string {
  const value = typeof status === "string" ? status.toUpperCase() : "";
  if (value === "AVAILABLE") return "Tersedia";
  if (value === "UPCOMING") return "Akan Datang";
  if (value === "OVERDUE" || value === "EXPIRED" || value === "CLOSED") return "Tamat";
  if (value === "CANCELLED") return "Dibatalkan";
  if (value === "ARCHIVED") return "Diarkibkan";
  return "Tidak tersedia";
}

export function assignmentAvailabilityTone(status: unknown): string {
  const value = typeof status === "string" ? status.toUpperCase() : "";
  if (value === "AVAILABLE") return "ACTIVE";
  if (value === "UPCOMING") return "PENDING";
  if (value === "OVERDUE" || value === "EXPIRED" || value === "CLOSED" || value === "CANCELLED" || value === "ARCHIVED") return "ARCHIVED";
  return "DRAFT";
}

export function assignmentAvailabilityMessage(status: unknown): string {
  const value = typeof status === "string" ? status.toUpperCase() : "";
  if (value === "UPCOMING") return "Aktiviti belum bermula.";
  if (value === "OVERDUE" || value === "EXPIRED" || value === "CLOSED") return "Tempoh aktiviti telah tamat.";
  if (value === "CANCELLED") return "Aktiviti telah dibatalkan.";
  if (value === "ARCHIVED") return "Aktiviti ini tidak lagi aktif.";
  return "Aktiviti tersedia untuk dibuka.";
}

export function formatStudentDateTime(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) return "Tidak ditetapkan";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Tidak ditetapkan" : formatDateTime(date);
}

export function studentAssignmentThumbnail(activity: StudentRecord): { src: string; alt: string } | null {
  return getAdminActivityThumbnail({ title: valueText(activity.title), media: Array.isArray(activity.media) ? activity.media as never[] : [] } as never)
    ?? getAdminActivityTemplateThumbnail({ name: typeof activity.templateName === "string" ? activity.templateName : null, code: typeof activity.templateCode === "string" ? activity.templateCode : null, rendererKey: typeof activity.rendererKey === "string" ? activity.rendererKey : null } as never);
}
