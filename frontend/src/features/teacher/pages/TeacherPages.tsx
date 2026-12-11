import { useState, type ChangeEvent } from "react"
import { Link, useParams, useSearchParams } from "react-router-dom"
import { useForm } from "react-hook-form"
import { ArrowLeft, Archive, BookOpenCheck, CalendarDays, Clock3, FileText, GraduationCap, Layers3, Search, SlidersHorizontal, Users, type LucideIcon } from "lucide-react"
import { useQuery } from "@tanstack/react-query"

import { ManagementPageLayout, PageContainer, SearchInput } from "@/components/shared"
import { EmptyState } from "@/components/shared/EmptyState"
import { ErrorState } from "@/components/shared/ErrorState"
import { LoadingSpinner } from "@/components/shared/LoadingSpinner"
import { PageHeader } from "@/components/shared/PageHeader"
import { StatusBadge } from "@/components/shared/StatusBadge"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { TeacherStats, TeacherTable, SafeDetails } from "@/features/teacher/components/TeacherComponents"
import { useDebouncedSearchInput } from "@/features/admin/hooks/use-debounced-search-input"
import { getAdminActivityPlaceholderIcon, getAdminActivityTemplateThumbnail } from "@/features/admin/utils/admin-activity"
import { useTeacherDashboard, useTeacherDetail, useTeacherList, useTeacherPost } from "@/features/teacher/hooks/use-teacher"
import type { TeacherRecord, TeacherResource } from "@/features/teacher/types/teacher.types"
import { getTeacherActivityCategoryLabel, getTeacherActivityTemplateLabel } from "@/features/teacher/utils/teacher-activity"
import { isRecord, text } from "@/features/teacher/utils/teacher-record"
import { apiRequest } from "@/lib/api"
import { Pagination } from "@/components/shared"

const titles: Record<TeacherResource, string> = {
  classes: "Kelas Saya",
  students: "Murid",
  activities: "Aktiviti Digital",
  assignments: "Tugasan",
  submissions: "Penghantaran",
  assessments: "Penilaian",
  evidence: "Bukti PBD",
  mastery: "Penguasaan PBD",
  notifications: "Notifikasi",
  announcements: "Pengumuman",
  ai: "Draf AI",
}

const paths: Partial<Record<TeacherResource, string>> = {
  classes: "/guru/kelas",
  activities: "/guru/aktiviti",
  assignments: "/guru/tugasan",
  submissions: "/guru/penghantaran",
  assessments: "/guru/penilaian",
}

type AssignmentListRecord = {
  id: string
  title: string
  status: string
  createdAt: string
  updatedAt: string
  startAt: string | null
  dueAt: string | null
  activity: {
    id: string
    title: string
    rendererKey: string | null
    status: string
  }
  targets: {
    classCount: number
    studentCount: number
    effectiveStudentCount: number
    classes: Array<{ id: string; className: string }>
  }
}

type AssignmentDetailRecord = AssignmentListRecord & {
  instructions: string | null
  priority: string
  isRequired: boolean
  attemptsAllowed: number | null
  showResultsAfterCompletion: boolean
  availableUntil: string | null
  school: {
    id: string
    schoolName: string
  }
  assignedBy: {
    teacherId: string
    name: string
  }
	  targets: AssignmentListRecord["targets"] & {
	    students: Array<{
	      id: string
	      studentId?: string
	      fullName: string
	      className: string
	      remedialSkill?: { id: string; code: string; name: string } | null
	    }>
	  }
  availability: {
    status: string
    isAvailableNow: boolean
    isUpcoming: boolean
    isOverdue: boolean
    isClosed: boolean
  }
}

function State({
  loading,
  error,
  retry,
}: {
  loading: boolean
  error: unknown
  retry: () => void
}) {
  if (loading) {
    return (
      <div className="grid min-h-48 place-items-center">
        <LoadingSpinner label="Memuatkan data..." />
      </div>
    )
  }

  if (error) {
    return (
      <ErrorState
        title="Tidak dapat memuatkan data"
        description="Sila cuba lagi."
        actionLabel="Cuba lagi"
        onAction={retry}
      />
    )
  }

  return null
}

function isAssignmentListRecord(value: TeacherRecord): value is AssignmentListRecord {
  return (
    typeof value.id === "string"
    && typeof value.title === "string"
    && typeof value.status === "string"
    && isRecord(value.activity)
    && typeof value.activity.title === "string"
    && isRecord(value.targets)
  )
}

function isAssignmentDetailRecord(value: TeacherRecord): value is AssignmentDetailRecord {
  return (
    isAssignmentListRecord(value)
    && "assignedBy" in value
    && isRecord(value.assignedBy)
    && "school" in value
    && isRecord(value.school)
    && "availability" in value
    && isRecord(value.availability)
  )
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return "Tidak ditetapkan"

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value

  return new Intl.DateTimeFormat("ms-MY", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date)
}

function formatTargetSummary(record: AssignmentListRecord): string {
  if (record.targets.classCount > 0 && record.targets.studentCount > 0) {
    return `${record.targets.classCount} kelas • ${record.targets.studentCount} murid dipilih`
  }
  if (record.targets.classCount > 0) {
    return `${record.targets.classCount} kelas`
  }
  return `${record.targets.effectiveStudentCount} murid`
}

const assignmentStatusOptions = ["DRAFT", "SCHEDULED", "ACTIVE", "CLOSED", "CANCELLED", "ARCHIVED"] as const

function assignmentStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    DRAFT: "Draf",
    SCHEDULED: "Dijadualkan",
    ACTIVE: "Aktif",
    CLOSED: "Ditutup",
    CANCELLED: "Dibatalkan",
    ARCHIVED: "Diarkibkan",
  }
  return labels[status.toUpperCase()] ?? status.replaceAll("_", " ")
}

function assignmentAvailabilityLabel(status: string): string {
  const labels: Record<string, string> = {
    AVAILABLE: "Tersedia",
    UPCOMING: "Akan Datang",
    OVERDUE: "Lewat",
    CLOSED: "Ditutup",
    CANCELLED: "Dibatalkan",
  }

  return labels[status.toUpperCase()] ?? assignmentStatusLabel(status)
}

function getAssignmentResultRange(meta: { page: number; limit: number; total: number }): string {
  if (meta.total === 0) return "0 tugasan ditemui"
  const start = (meta.page - 1) * meta.limit + 1
  const end = Math.min(meta.page * meta.limit, meta.total)
  return `Menunjukkan ${start}-${end} daripada ${meta.total} tugasan`
}

function getAssignmentThumbnail(assignment: AssignmentListRecord): { src: string; alt: string } | null {
  return getAdminActivityTemplateThumbnail({ rendererKey: assignment.activity.rendererKey })
}

function getAssignmentPlaceholderCategory(assignment: AssignmentListRecord): "READING" | "WRITING" {
  return getTeacherActivityCategoryLabel({ rendererKey: assignment.activity.rendererKey }) === "Menulis" ? "WRITING" : "READING"
}

const assignmentSummaryCards: Array<{
  key: "total" | "active" | "scheduled" | "closed"
  title: string
  description: string
  icon: LucideIcon
  iconClassName: string
}> = [
  { key: "total", title: "Jumlah Tugasan", description: "Semua tugasan yang telah diberikan", icon: FileText, iconClassName: "border-primary/15 bg-primary/10 text-primary" },
  { key: "active", title: "Aktif", description: "Tugasan sedang tersedia kepada murid", icon: BookOpenCheck, iconClassName: "border-secondary/20 bg-secondary/10 text-secondary" },
  { key: "scheduled", title: "Dijadualkan", description: "Tugasan yang belum bermula", icon: CalendarDays, iconClassName: "border-accent/20 bg-accent/10 text-accent" },
  { key: "closed", title: "Tamat / Selesai", description: "Tugasan yang telah tamat", icon: Archive, iconClassName: "border-border bg-muted text-muted-foreground" },
]

function TeacherAssignmentSummaryCard({
  title,
  description,
  value,
  icon: Icon,
  iconClassName,
}: {
  title: string
  description: string
  value: number | null
  icon: LucideIcon
  iconClassName: string
}) {
  return (
    <article className="flex h-full flex-col rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6" aria-label={value === null ? `${title}: tidak tersedia` : `${title}: ${value}`}>
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2">
          <p className="text-sm font-medium text-muted-foreground">{title}</p>
          <p className="text-3xl font-semibold tracking-tight text-foreground">{value === null ? "Tidak tersedia" : String(value)}</p>
        </div>
        <div className={`flex size-12 shrink-0 items-center justify-center rounded-2xl border ${iconClassName}`}>
          <Icon className="size-5" aria-hidden="true" />
        </div>
      </div>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">{description}</p>
    </article>
  )
}

function TeacherAssignmentSummaryCards({
  assignments,
  total,
  isLoading,
}: {
  assignments: AssignmentListRecord[]
  total: number
  isLoading: boolean
}) {
  if (isLoading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-busy="true" aria-label="Memuatkan ringkasan tugasan">
        {assignmentSummaryCards.map((card) => (
          <div key={card.key} className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="mt-3 h-9 w-24" />
            <Skeleton className="mt-4 h-4 w-full" />
          </div>
        ))}
      </div>
    )
  }

  const active = assignments.filter((assignment) => assignment.status === "ACTIVE").length
  const scheduled = assignments.filter((assignment) => assignment.status === "SCHEDULED").length
  const closed = assignments.filter((assignment) => assignment.status === "CLOSED" || assignment.status === "CANCELLED" || assignment.status === "ARCHIVED").length
  const values = { total, active, scheduled, closed }

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {assignmentSummaryCards.map((card) => (
        <TeacherAssignmentSummaryCard
          key={card.key}
          title={card.title}
          description={card.description}
          value={values[card.key]}
          icon={card.icon}
          iconClassName={card.iconClassName}
        />
      ))}
    </div>
  )
}

function TeacherAssignmentFilters({
  search,
  status,
  onSearchChange,
  onStatusChange,
  onReset,
}: {
  search: string
  status: string
  onSearchChange: (value: string) => void
  onStatusChange: (value: string) => void
  onReset: () => void
}) {
  const { searchInput, handleSearchInputChange, resetSearchInput } = useDebouncedSearchInput({
    value: search,
    onChange: (patch) => onSearchChange(patch.search ?? ""),
  })

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
      <SearchInput
        value={searchInput}
        onChange={(value) => handleSearchInputChange({ target: { value } } as ChangeEvent<HTMLInputElement>)}
        placeholder="Cari nama aktiviti atau tugasan..."
        className="flex-1"
      />

      <label className="w-full text-sm sm:w-auto">
        <span className="sr-only">Status</span>
        <Select value={status || "all"} onValueChange={(value) => onStatusChange(value === "all" ? "" : value)}>
          <SelectTrigger id="teacher-assignment-status" className="!bg-background/40 sm:w-44">
            <SelectValue placeholder="Semua status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua status</SelectItem>
            {assignmentStatusOptions.map((option) => (
              <SelectItem key={option} value={option}>{assignmentStatusLabel(option)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>

      <Button
        type="button"
        variant="outline"
        className="w-full sm:w-auto"
        onClick={() => {
          resetSearchInput()
          onReset()
        }}
      >
        <SlidersHorizontal className="size-4" aria-hidden="true" />
        Reset
      </Button>
    </div>
  )
}

function TeacherAssignmentListSection({ rows }: { rows: TeacherRecord[] }) {
  const assignments = rows.filter(isAssignmentListRecord)

  if (assignments.length === 0) {
    return (
      <EmptyState
        icon={<Layers3 className="size-5" aria-hidden="true" />}
        title="Tiada tugasan lagi"
        description="Tugaskan aktiviti kepada murid untuk melihatnya di sini."
        action={<Button asChild><Link to="/guru/aktiviti">Lihat Aktiviti</Link></Button>}
      />
    )
  }

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {assignments.map((assignment) => (
        (() => {
          const thumbnail = getAssignmentThumbnail(assignment)

          return (
            <Card key={assignment.id} className="h-full overflow-hidden rounded-2xl border border-border bg-card py-0 shadow-sm transition-colors hover:border-primary/25 hover:bg-muted/15">
              <div className="aspect-[16/9] border-b border-border bg-muted/50">
                {thumbnail ? (
                  <img
                    src={thumbnail.src}
                    alt={thumbnail.alt}
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-muted via-card to-muted/60 text-muted-foreground">
                    {getAdminActivityPlaceholderIcon(getAssignmentPlaceholderCategory(assignment))}
                  </div>
                )}
              </div>
              <div className="flex h-full flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <CardTitle className="text-lg">{assignment.activity.title}</CardTitle>
                    <CardDescription>{getTeacherActivityCategoryLabel({ rendererKey: assignment.activity.rendererKey })}</CardDescription>
                  </div>
                  <div className="shrink-0">
                    <StatusBadge status={assignment.status} label={assignmentStatusLabel(assignment.status)} />
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <Badge variant="outline" className="rounded-full">
                    {`${assignment.targets.effectiveStudentCount} murid`}
                  </Badge>
                  {assignment.targets.classes[0]?.className ? (
                    <Badge variant="secondary" className="rounded-full">
                      {assignment.targets.classes[0].className}
                    </Badge>
                  ) : null}
                </div>

                <dl className="mt-4 grid gap-3 text-sm">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <CalendarDays className="size-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <dt className="text-muted-foreground">Tarikh Mula</dt>
                      <dd className="mt-1 break-words font-medium text-foreground">{formatDateTime(assignment.startAt)}</dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary/10 text-secondary">
                      <Clock3 className="size-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <dt className="text-muted-foreground">Tarikh Tamat</dt>
                      <dd className="mt-1 break-words font-medium text-foreground">{formatDateTime(assignment.dueAt)}</dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-accent">
                      <FileText className="size-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <dt className="text-muted-foreground">Dicipta</dt>
                      <dd className="mt-1 break-words font-medium text-foreground">{formatDateTime(assignment.createdAt)}</dd>
                    </div>
                  </div>
                </dl>

                <div className="mt-auto space-y-3 pt-5">
                  <Button asChild variant="outline" className="h-11 w-full rounded-xl px-4 font-semibold">
                    <Link to={`/guru/tugasan/${assignment.id}`}>Lihat</Link>
                  </Button>
                </div>
              </div>
            </Card>
          )
        })()
      ))}
    </div>
  )
}

function TeacherAssignmentListSkeleton() {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Memuatkan tugasan">
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
          <Skeleton className="aspect-[16/9] w-full rounded-none" />
          <div className="space-y-4 p-5">
            <div className="flex justify-between gap-3">
              <div className="space-y-2">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-4 w-20" />
              </div>
              <Skeleton className="h-8 w-24 rounded-full" />
            </div>
            <div className="flex gap-2">
              <Skeleton className="h-8 w-20 rounded-full" />
              <Skeleton className="h-8 w-24 rounded-full" />
            </div>
            <div className="space-y-3">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
            <Skeleton className="h-11 w-full rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  )
}

function TeacherAssignmentDetailSection({ record }: { record: TeacherRecord }) {
  if (!isAssignmentDetailRecord(record)) {
    return <SafeDetails record={record} />
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(320px,1fr)]">
      <div className="space-y-6">
        <Card className="rounded-2xl border-border bg-card py-0 shadow-sm">
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-2">
                <CardTitle className="text-xl">{record.activity.title}</CardTitle>
                <CardDescription>{getTeacherActivityCategoryLabel({ rendererKey: record.activity.rendererKey })}</CardDescription>
              </div>
              <StatusBadge status={record.status} label={assignmentStatusLabel(record.status)} />
            </div>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <div className="space-y-1">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Guru</p>
              <p className="text-sm font-medium text-foreground">{record.assignedBy.name}</p>
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Sekolah</p>
              <p className="text-sm font-medium text-foreground">{record.school.schoolName}</p>
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Tarikh Mula</p>
              <p className="text-sm text-foreground">{formatDateTime(record.startAt)}</p>
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Tarikh Tamat</p>
              <p className="text-sm text-foreground">{formatDateTime(record.dueAt)}</p>
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Tersedia Hingga</p>
              <p className="text-sm text-foreground">{formatDateTime(record.availableUntil)}</p>
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Sasaran</p>
              <p className="text-sm text-foreground">{formatTargetSummary(record)}</p>
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Had Percubaan</p>
              <p className="text-sm text-foreground">{record.attemptsAllowed ? `${record.attemptsAllowed} percubaan` : "Mengikut aktiviti"}</p>
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Status Ketersediaan</p>
              <p className="text-sm text-foreground">{assignmentAvailabilityLabel(record.availability.status)}</p>
            </div>
            <div className="space-y-1 sm:col-span-2 xl:col-span-3">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Arahan Guru</p>
              <p className="text-sm text-foreground">{record.instructions?.trim() || "Tiada arahan tambahan."}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border bg-card py-0 shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg">Murid Ditugaskan</CardTitle>
            <CardDescription>
              {`${record.targets.students.length} murid disimpan pada tugasan ini.`}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {record.targets.students.length > 0 ? (
              record.targets.students.map((student) => (
                <div
                  key={student.id}
                  className="flex flex-col gap-3 rounded-xl border border-border bg-muted/10 px-4 py-3 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="font-medium text-foreground">{student.fullName}</p>
                    <p className="text-sm text-muted-foreground">{student.studentId ?? student.id}</p>
                    <p className="text-sm text-muted-foreground">
                      <span className="font-medium text-foreground/80">Tahap Pemulihan:</span>{" "}
                      {student.remedialSkill ? `${student.remedialSkill.code} · ${student.remedialSkill.name}` : "Belum ditetapkan"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 self-start">
                    <Badge variant="outline" className="rounded-full">
                      {student.className}
                    </Badge>
                  </div>
                </div>
              ))
            ) : (
              <EmptyState title="Tiada murid direkodkan" description="Tugasan ini belum mempunyai sasaran murid yang boleh dipaparkan." />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="space-y-6 xl:sticky xl:top-6 xl:self-start">
        <Card className="rounded-2xl border-border bg-card py-0 shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg">Ringkasan Tugasan</CardTitle>
            <CardDescription>Maklumat bacaan pantas untuk pengesahan tugasan.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="flex items-center gap-2 text-muted-foreground">
              <GraduationCap className="size-4" aria-hidden="true" />
              <span>{getTeacherActivityTemplateLabel({ rendererKey: record.activity.rendererKey })}</span>
            </div>
            <div className="flex items-center gap-2 text-muted-foreground">
              <Users className="size-4" aria-hidden="true" />
              <span>{`${record.targets.effectiveStudentCount} sasaran berkesan`}</span>
            </div>
            <div className="flex items-center gap-2 text-muted-foreground">
              <FileText className="size-4" aria-hidden="true" />
              <span>{assignmentAvailabilityLabel(record.availability.status)}</span>
            </div>
            {record.targets.classes.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Kelas</p>
                <div className="flex flex-wrap gap-2">
                  {record.targets.classes.map((schoolClass) => (
                    <Badge key={schoolClass.id} variant="secondary" className="rounded-full">
                      {schoolClass.className}
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export function TeacherDashboardPage() {
  const query = useTeacherDashboard()
  const data = query.data ?? {}
  const summary = isRecord(data.summary) ? data.summary : {}
  const analytics = isRecord(data.analytics) ? data.analytics : {}

  return (
    <main className="space-y-6">
      <PageHeader title="Dashboard Guru" description="Ringkasan kelas dan kemajuan murid anda." />
      <State loading={query.isLoading} error={query.error} retry={() => void query.refetch()} />
      {!query.isLoading && !query.error ? (
        <>
          <TeacherStats
            items={[
              { label: "Kelas Saya", value: summary.totalAssignedClasses },
              { label: "Jumlah Murid", value: summary.totalAssignedStudents },
              { label: "Semakan Menunggu", value: analytics.pendingReviews },
              { label: "Tugasan", value: analytics.assignments },
              { label: "Purata Penguasaan", value: analytics.averageMastery },
              { label: "Trend Penguasaan", value: analytics.masteryTrend },
            ]}
          />
          <TeacherTable
            rows={Array.isArray(data.assignedClasses) ? data.assignedClasses.filter(isRecord) : []}
            detailPath={(row) => `/guru/kelas/${text(row.classId)}`}
            emptyMessage="Belum ada kelas ditetapkan."
          />
        </>
      ) : null}
    </main>
  )
}

function TeacherAssignmentManagementPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const page = Number(searchParams.get("page") ?? "1")
  const search = searchParams.get("search") ?? ""
  const status = searchParams.get("status") ?? ""
  const query = useTeacherList("assignments", {
    page: Number.isFinite(page) && page > 0 ? page : 1,
    limit: 12,
    search: search.trim() || undefined,
    status: status || undefined,
    sortBy: "createdAt",
    sortOrder: "desc",
  })
  const assignments = (query.data?.records ?? []).filter(isAssignmentListRecord)
  const pagination = query.data?.pagination
  const total = pagination?.total ?? assignments.length
  const hasActiveFilters = Boolean(search.trim() || status)

  const updateParams = (next: { page?: number; search?: string; status?: string }) => {
    const params = new URLSearchParams(searchParams)
    const nextPage = next.page ?? 1
    const nextSearch = next.search ?? search
    const nextStatus = next.status ?? status

    if (nextPage > 1) params.set("page", String(nextPage))
    else params.delete("page")

    if (nextSearch.trim()) params.set("search", nextSearch.trim())
    else params.delete("search")

    if (nextStatus) params.set("status", nextStatus)
    else params.delete("status")

    setSearchParams(params, { replace: true })
  }

  return (
    <PageContainer>
      <main className="mx-auto w-full max-w-7xl space-y-6">
        <PageHeader title="Tugasan" description="Urus tugasan aktiviti yang telah diberikan kepada murid." />

        <TeacherAssignmentSummaryCards
          assignments={assignments}
          total={total}
          isLoading={query.isLoading}
        />

        <TeacherAssignmentFilters
          search={search}
          status={status}
          onSearchChange={(value) => updateParams({ search: value, page: 1 })}
          onStatusChange={(value) => updateParams({ status: value, page: 1 })}
          onReset={() => setSearchParams({}, { replace: true })}
        />

        {pagination ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm font-medium text-foreground">{getAssignmentResultRange(pagination)}</p>
          </div>
        ) : null}

        {query.isLoading ? <TeacherAssignmentListSkeleton /> : null}

        {query.isError ? (
          <ErrorState
            title="Tugasan tidak dapat dimuatkan"
            description="Sila cuba semula."
            actionLabel="Cuba Lagi"
            onAction={() => void query.refetch()}
          />
        ) : null}

        {!query.isLoading && !query.isError && pagination && total === 0 ? (
          hasActiveFilters ? (
            <EmptyState
              icon={<Search className="size-5" aria-hidden="true" />}
              title="Tiada tugasan ditemui"
              description="Cuba ubah carian atau penapis anda."
              action={(
                <Button type="button" variant="outline" onClick={() => setSearchParams({}, { replace: true })}>
                  Reset
                </Button>
              )}
            />
          ) : (
            <EmptyState
              icon={<Layers3 className="size-5" aria-hidden="true" />}
              title="Tiada tugasan lagi"
              description="Tugaskan aktiviti kepada murid untuk melihatnya di sini."
              action={<Button asChild><Link to="/guru/aktiviti">Lihat Aktiviti</Link></Button>}
            />
          )
        ) : null}

        {!query.isLoading && !query.isError && total > 0 ? (
          <div className="space-y-6">
            <TeacherAssignmentListSection rows={query.data?.records ?? []} />
            {pagination && (pagination.totalPages ?? 1) > 1 ? (
              <Pagination
                page={pagination.page}
                totalPages={pagination.totalPages ?? 1}
                onPageChange={(nextPage) => updateParams({ page: nextPage })}
              />
            ) : null}
          </div>
        ) : null}
      </main>
    </PageContainer>
  )
}

function TeacherGenericListPage({ resource }: { resource: TeacherResource }) {
  const [search, setSearch] = useState("")
  const query = useTeacherList(resource, { page: 1, limit: 20, search: search || undefined })
  const base = paths[resource]

  return (
    <main className="space-y-6">
      <PageHeader title={titles[resource]} description="Data dipaparkan mengikut skop kebenaran guru." />
      <div className="max-w-md">
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Cari..."
          aria-label={`Cari ${titles[resource]}`}
        />
      </div>
      <State loading={query.isLoading} error={query.error} retry={() => void query.refetch()} />
      {!query.isLoading && !query.error ? (
        <TeacherTable
          rows={query.data?.records ?? []}
          detailPath={base ? (row) => `${base}/${text(row.id ?? row.classId)}` : undefined}
          emptyMessage={`Tiada ${titles[resource].toLowerCase()}.`}
        />
      ) : null}
    </main>
  )
}

export function TeacherListPage({ resource }: { resource: TeacherResource }) {
  if (resource === "assignments") {
    return <TeacherAssignmentManagementPage />
  }

  return <TeacherGenericListPage resource={resource} />
}

export function TeacherDetailPage({ resource }: { resource: TeacherResource }) {
  const params = useParams()
  const id = params.classId ?? params.studentId ?? params.activityId ?? params.assignmentId ?? params.submissionId ?? params.assessmentId ?? ""
  const query = useTeacherDetail(resource, id)

  if (resource === "assignments") {
    return (
      <ManagementPageLayout
        breadcrumb={[
          { label: "Home", to: "/guru/dashboard" },
          { label: "Tugasan", to: "/guru/tugasan" },
          { label: "Butiran Tugasan" },
        ]}
        title="Butiran Tugasan"
        description={query.data && isAssignmentDetailRecord(query.data) ? `${query.data.activity.title} · Maklumat tugasan yang telah diberikan kepada murid.` : "Maklumat tugasan yang telah diberikan kepada murid."}
        actions={(
          <Button asChild variant="outline" className="rounded-full">
            <Link to="/guru/tugasan">
              <ArrowLeft className="size-4" aria-hidden="true" />
              Kembali ke Tugasan
            </Link>
          </Button>
        )}
      >
        <State loading={query.isLoading} error={query.error} retry={() => void query.refetch()} />
        {query.data ? <TeacherAssignmentDetailSection record={query.data} /> : null}
      </ManagementPageLayout>
    )
  }

  return (
    <main className="space-y-6">
      <PageHeader title={titles[resource]} description="Maklumat dipaparkan mengikut skop kebenaran guru." />
      <State loading={query.isLoading} error={query.error} retry={() => void query.refetch()} />
      {query.data ? (
        <SafeDetails record={query.data} />
      ) : null}
      {resource === "submissions" && id ? <ReviewPanel submissionId={id} /> : null}
      {resource === "assessments" && id ? <AdjustmentPanel assessmentId={id} /> : null}
    </main>
  )
}

function ReviewPanel({ submissionId }: { submissionId: string }) {
  const post = useTeacherPost()
  const [feedback, setFeedback] = useState("")

  return (
    <section className="space-y-3 rounded-lg border border-border p-4">
      <h2 className="font-semibold">Semakan keseluruhan</h2>
      <p className="text-sm text-muted-foreground">
        Mulakan atau lengkapkan semakan hanya selepas backend mengesahkan status dan pemilikan semakan.
      </p>
      <textarea
        className="min-h-24 w-full rounded-lg border border-border bg-background p-3 text-sm"
        value={feedback}
        onChange={(event: ChangeEvent<HTMLTextAreaElement>) => setFeedback(event.target.value)}
        placeholder="Maklum balas keseluruhan"
      />
      <div className="flex flex-wrap gap-2">
        <Button disabled={post.isPending} onClick={() => post.mutate({ path: `/submissions/${submissionId}/start-review` })}>
          Mulakan semakan
        </Button>
        <Button
          variant="outline"
          disabled={post.isPending || !feedback.trim()}
          onClick={() => post.mutate({ path: `/submissions/${submissionId}/complete-review`, body: { decision: "APPROVED", overallFeedback: feedback } })}
        >
          Luluskan semakan
        </Button>
        <Button
          variant="destructive"
          disabled={post.isPending || !feedback.trim()}
          onClick={() => post.mutate({ path: `/submissions/${submissionId}/complete-review`, body: { decision: "REVISION_REQUIRED", overallFeedback: feedback } })}
        >
          Minta pembetulan
        </Button>
      </div>
      {post.error ? <p className="text-sm text-destructive">{post.error.message}</p> : null}
    </section>
  )
}

function AdjustmentPanel({ assessmentId }: { assessmentId: string }) {
  const post = useTeacherPost()
  const form = useForm<{ newMarks: string; reason: string; notes: string }>({
    defaultValues: { newMarks: "", reason: "", notes: "" },
  })

  return (
    <form
      className="space-y-3 rounded-lg border border-border p-4"
      onSubmit={form.handleSubmit((value) => post.mutate({
        path: `/assessments/${assessmentId}/adjustments`,
        body: {
          newMarks: Number(value.newMarks),
          reason: value.reason,
          notes: value.notes || null,
        },
      }))}
    >
      <h2 className="font-semibold">Pelarasan markah terkawal</h2>
      <Label htmlFor="marks">Markah baharu</Label>
      <Input id="marks" type="number" step="0.01" min="0" {...form.register("newMarks", { required: true })} />
      <Label htmlFor="reason">Sebab (kod backend)</Label>
      <Input id="reason" {...form.register("reason", { required: true })} />
      <Label htmlFor="notes">Nota</Label>
      <textarea id="notes" className="min-h-24 w-full rounded-lg border border-border bg-background p-3 text-sm" {...form.register("notes")} />
      <Button disabled={post.isPending} type="submit">Simpan pelarasan</Button>
      {post.error ? <p className="text-sm text-destructive">{post.error.message}</p> : null}
    </form>
  )
}

export function TeacherAssignmentFormPage() {
  const post = useTeacherPost()
  const form = useForm<{ title: string; digitalActivityId: string; classIds: string; instructions: string }>({
    defaultValues: { title: "", digitalActivityId: "", classIds: "", instructions: "" },
  })

  return (
    <main className="space-y-6">
      <PageHeader title="Tambah Tugasan" description="Tugasan diwujudkan sebagai DRAFT mengikut kontrak backend." />
      <form
        className="grid max-w-2xl gap-4 rounded-lg border border-border p-5"
        onSubmit={form.handleSubmit((value) => post.mutate({
          path: "/assignments",
          body: {
            title: value.title,
            digitalActivityId: value.digitalActivityId,
            classIds: value.classIds.split(",").map((id) => id.trim()).filter(Boolean),
            studentIds: [],
            instructions: value.instructions || null,
            isRequired: true,
            showResultsAfterCompletion: false,
          },
        }))}
      >
        <Label>
          Tajuk
          <Input {...form.register("title", { required: true })} />
        </Label>
        <Label>
          ID aktiviti digital diterbitkan
          <Input {...form.register("digitalActivityId", { required: true })} />
        </Label>
        <Label>
          ID kelas dibenarkan (pisahkan koma)
          <Input {...form.register("classIds", { required: true })} />
        </Label>
        <Label>
          Arahan
          <textarea className="min-h-24 w-full rounded-lg border border-border bg-background p-3 text-sm" {...form.register("instructions")} />
        </Label>
        <Button disabled={post.isPending} type="submit">Simpan DRAFT</Button>
        {post.error ? <p className="text-sm text-destructive">{post.error.message}</p> : null}
      </form>
    </main>
  )
}

export function TeacherPbdPage() {
  return <TeacherListPage resource="mastery" />
}

export function TeacherReportsPage() {
  return (
    <main className="space-y-6">
      <PageHeader title="Laporan" description="Pilih murid atau kelas daripada halaman berkaitan untuk laporan berautoriti." />
      <EmptyState title="Pilih skop laporan" description="Laporan murid dan kelas menggunakan endpoint laporan yang dilindungi backend." />
    </main>
  )
}

export function TeacherProfilePage() {
  const query = useQuery({
    queryKey: ["teacher", "profile"],
    queryFn: async () => {
      const value = await apiRequest<unknown>("/profile/me")
      return isRecord(value) && isRecord(value.profile) ? value.profile : {}
    },
  })

  return (
    <main className="space-y-6">
      <PageHeader title="Profil Saya" description="Maklumat akaun yang selamat sahaja dipaparkan." />
      <State loading={query.isLoading} error={query.error} retry={() => void query.refetch()} />
      {query.data ? <SafeDetails record={query.data} /> : null}
    </main>
  )
}
