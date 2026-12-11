import { Link } from "react-router-dom";
import { BookOpen, CalendarDays, Clock3, UserRound } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/shared/StatusBadge";
import type { StudentRecord } from "@/features/student/types/student.types";
import { assignmentAvailabilityLabel, assignmentAvailabilityMessage, assignmentAvailabilityTone, formatStudentDateTime, recordId, studentAssignmentThumbnail, valueText } from "@/features/student/utils/student-record";
import { getTeacherActivityCategoryLabel } from "@/features/teacher/utils/teacher-activity";
export function StudentStats({ items }: { items: { label: string; value: unknown }[] }) { return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{items.map((item)=><Card key={item.label} className="border-primary/20"><CardHeader className="pb-2"><CardDescription>{item.label}</CardDescription><CardTitle className="text-3xl">{valueText(item.value)}</CardTitle></CardHeader></Card>)}</div>; }
export function AssignmentCards({ rows }: { rows: StudentRecord[] }) {
  if (!rows.length) {
    return <p className="rounded-lg border border-dashed border-border p-8 text-center text-muted-foreground">Tiada aktiviti diberikan lagi. Aktiviti yang diberikan oleh guru akan dipaparkan di sini.</p>;
  }

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {rows.map((row) => {
        const activity = typeof row.activity === "object" && row.activity !== null ? row.activity as StudentRecord : {};
        const canOpen = row.canOpen === true;
        const thumbnail = studentAssignmentThumbnail(activity);
        const availabilityStatus = assignmentAvailabilityLabel(row.availabilityStatus);
        const category = getTeacherActivityCategoryLabel({
          category: typeof activity.templateCategory === "string" ? activity.templateCategory : null,
          rendererKey: typeof activity.rendererKey === "string" ? activity.rendererKey : null,
          name: typeof activity.templateName === "string" ? activity.templateName : null,
        });
        const primaryDateLabel = typeof row.availableUntil === "string" && row.availableUntil ? "Tersedia hingga" : "Tarikh tamat";
        const primaryDateValue = typeof row.availableUntil === "string" && row.availableUntil ? row.availableUntil : row.dueAt;
        return (
          <Card key={recordId(row)} className="overflow-hidden border-primary/15 bg-card py-0 shadow-sm">
            <div className="aspect-[16/9] border-b border-border bg-muted/40">
              {thumbnail ? (
                <img src={thumbnail.src} alt={thumbnail.alt} className="h-full w-full object-cover" loading="lazy" />
              ) : (
                <div className="flex h-full items-center justify-center text-muted-foreground">
                  <BookOpen className="size-10" aria-hidden="true" />
                </div>
              )}
            </div>
            <CardHeader className="space-y-3 p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <CardTitle className="line-clamp-2 text-lg">{valueText(activity.title || row.title)}</CardTitle>
                  <CardDescription>{category}</CardDescription>
                </div>
                <StatusBadge status={assignmentAvailabilityTone(row.availabilityStatus)} label={availabilityStatus} />
              </div>
              <p className="line-clamp-2 text-sm text-muted-foreground">{valueText(row.instructions || activity.description || activity.instructions)}</p>
            </CardHeader>
            <CardContent className="space-y-4 p-5 pt-0">
              <dl className="grid gap-3 text-sm">
                <div className="flex items-start gap-3">
                  <CalendarDays className="mt-0.5 size-4 text-primary" aria-hidden="true" />
                  <div>
                    <dt className="text-muted-foreground">{primaryDateLabel}</dt>
                    <dd className="font-medium text-foreground">{formatStudentDateTime(primaryDateValue)}</dd>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Clock3 className="mt-0.5 size-4 text-primary" aria-hidden="true" />
                  <div>
                    <dt className="text-muted-foreground">Anggaran masa</dt>
                    <dd className="font-medium text-foreground">{typeof activity.estimatedMinutes === "number" && activity.estimatedMinutes > 0 ? `${activity.estimatedMinutes} minit` : "Tidak dinyatakan"}</dd>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <UserRound className="mt-0.5 size-4 text-primary" aria-hidden="true" />
                  <div>
                    <dt className="text-muted-foreground">Guru</dt>
                    <dd className="font-medium text-foreground">{valueText((typeof row.teacher === "object" && row.teacher !== null ? (row.teacher as StudentRecord).name : null) ?? "Tidak dinyatakan")}</dd>
                  </div>
                </div>
              </dl>
              <p className="text-sm text-muted-foreground">{assignmentAvailabilityMessage(row.availabilityStatus)}</p>
              <Button asChild={canOpen} className="w-full" disabled={!canOpen}>
                {canOpen ? <Link to={`/murid/tugasan/${recordId(row)}`}>Mula Aktiviti</Link> : <span>{availabilityStatus === "Akan Datang" ? "Belum Bermula" : "Lihat Butiran"}</span>}
              </Button>
              {!canOpen ? (
                <Button asChild variant="outline" className="w-full">
                  <Link to={`/murid/tugasan/${recordId(row)}`}>Lihat Butiran</Link>
                </Button>
              ) : null}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
export function StudentCards({ rows, detailPath, empty }: { rows: StudentRecord[]; detailPath?: (row: StudentRecord)=>string; empty:string }) { if(!rows.length)return <p className="rounded-lg border border-dashed border-border p-8 text-center text-muted-foreground">{empty}</p>; return <div className="grid gap-4 md:grid-cols-2">{rows.map((row)=><Card key={recordId(row)}><CardHeader><CardTitle className="text-base">{valueText(row.title ?? row.assignmentTitle ?? row.activityTitle ?? row.id)}</CardTitle><CardDescription>{valueText(row.submittedAt ?? row.assessedAt ?? row.createdAt)}</CardDescription></CardHeader><CardContent className="flex items-center justify-between gap-2">{typeof row.status==="string"?<StatusBadge status={row.status}/>:<span/>}{detailPath?<Button size="sm" asChild><Link to={detailPath(row)}>Lihat</Link></Button>:null}</CardContent></Card>)}</div>; }
