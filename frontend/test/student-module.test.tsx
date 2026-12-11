import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { AssignmentCards } from "@/features/student/components/StudentComponents";
import { assignmentAvailabilityLabel, assignmentAvailabilityMessage, listFrom, safeEntries } from "@/features/student/utils/student-record";
import { getDashboardPathForRole } from "@/lib/auth-routes";
import { studentDetail } from "@/features/student/api/student.api";
import * as api from "@/lib/api";

describe("Phase 27E student module", () => {
  it("opens the dedicated Student portal after login", () => {
    expect(getDashboardPathForRole("STUDENT")).toBe("/murid");
  });

  it("uses Student assignment list DTOs without preview DTO data", () => {
    const list = listFrom({ assignments: [{ id: "assignment-1", title: "Baca", canOpen: true }] }, "assignments");
    expect(list.records).toHaveLength(1);
    expect(list.records[0].title).toBe("Baca");
  });

  it("removes answer keys, private notes, credentials and filesystem fields", () => {
    const visible = safeEntries({ title: "Tugasan", correctAnswer: "a", isCorrect: true, internalNotes: "private", pinHash: "private", mediaPath: "/private/a" });
    expect(visible).toEqual([["title", "Tugasan"]]);
  });

  it("renders an authorized assignment action only when backend canOpen is true", () => {
    const markup = renderToStaticMarkup(<MemoryRouter><AssignmentCards rows={[{ id: "a1", title: "Baca", canOpen: true, availabilityStatus: "AVAILABLE", activity: { title: "Aktiviti" } }]} /></MemoryRouter>);
    expect(markup).toContain("Mula Aktiviti");
    expect(markup).toContain("/murid/tugasan/a1");
  });

  it("keeps assignment detail responses intact so activity metadata is not lost", async () => {
    const spy = vi.spyOn(api, "apiRequest").mockResolvedValue({ assignment: { id: "a1", title: "Tajuk" }, activity: { id: "act-1", title: "Aktiviti Sebenar" } });
    await expect(studentDetail("assignments", "a1")).resolves.toEqual({ assignment: { id: "a1", title: "Tajuk" }, activity: { id: "act-1", title: "Aktiviti Sebenar" } });
    spy.mockRestore();
  });

  it("maps student assignment availability into clear Malay labels and helper text", () => {
    expect(assignmentAvailabilityLabel("AVAILABLE")).toBe("Tersedia");
    expect(assignmentAvailabilityLabel("UPCOMING")).toBe("Akan Datang");
    expect(assignmentAvailabilityLabel("OVERDUE")).toBe("Tamat");
    expect(assignmentAvailabilityMessage("CANCELLED")).toBe("Aktiviti telah dibatalkan.");
  });

  it("renders independent cards for repeated activities by assignment id and blocks unavailable ones safely", () => {
    const markup = renderToStaticMarkup(
      <MemoryRouter>
        <AssignmentCards rows={[
          { id: "assignment-1", title: "Latihan 1", canOpen: true, availabilityStatus: "AVAILABLE", activity: { id: "activity-1", title: "Seret Suku Kata", rendererKey: "arrange-syllables", templateName: "Seret Suku Kata", templateCategory: "READING", media: [] } },
          { id: "assignment-2", title: "Latihan 2", canOpen: false, availabilityStatus: "UPCOMING", activity: { id: "activity-1", title: "Seret Suku Kata", rendererKey: "arrange-syllables", templateName: "Seret Suku Kata", templateCategory: "READING", media: [] } },
        ]} />
      </MemoryRouter>,
    );

    expect(markup).toContain("/murid/tugasan/assignment-1");
    expect(markup).toContain("/murid/tugasan/assignment-2");
    expect(markup).toContain("Belum Bermula");
    expect(markup).toContain("Akan Datang");
  });
});
