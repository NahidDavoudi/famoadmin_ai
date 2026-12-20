import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock3, Loader2, Play, Plus, RefreshCw } from 'lucide-react';
import { ActionButton, Badge, getFieldClass, toPersianDigits, type ToastType } from '@famo/ui';
import { apiClient } from '../auth';
import { getIranTodayIso } from '../lib/daily-session';

interface ExamParticipantRow {
  participant_id: number;
  student_id: number;
  student_name: string;
  grade: number | null;
  field: string | null;
  status: 'scheduled' | 'in_progress' | 'completed' | 'no_show';
  started_at: string | null;
  ended_at: string | null;
}

interface ExamEventRow {
  id: number;
  exam_date: string;
  title: string;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  participants: ExamParticipantRow[];
}

interface StudentOption {
  id: number;
  name: string;
  grade: number | null;
  field: string | null;
}

interface ExamEventsResponse {
  exam_date: string;
  events: ExamEventRow[];
}

interface StudentListResponse {
  students?: Array<Record<string, unknown>>;
  items?: Array<Record<string, unknown>>;
}

function toMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.trim()) return message;
  }
  return fallback;
}

function formatTime(value: string | null): string {
  if (!value) return '';
  const date = new Date(`${value.replace(' ', 'T')}Z`);
  if (Number.isNaN(date.getTime())) return value.slice(11, 16);
  return new Intl.DateTimeFormat('fa-IR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Tehran',
  }).format(date);
}

export interface ExamTodayBoardProps {
  showToast: (message: string, type?: ToastType) => void;
}

/** Exam attendance is intentionally a separate domain from daily remedial referrals. */
export const ExamTodayBoard: React.FC<ExamTodayBoardProps> = ({ showToast }) => {
  const [events, setEvents] = useState<ExamEventRow[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [title, setTitle] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState<number[]>([]);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyParticipant, setBusyParticipant] = useState<string | null>(null);
  const examDate = getIranTodayIso();

  const refresh = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const response = await apiClient.request<ExamEventsResponse>({
        method: 'GET',
        path: `/api/v1/exam-events?exam_date=${encodeURIComponent(examDate)}`,
      });
      setEvents(response.data?.events ?? []);
    } catch (error) {
      if (!silent) showToast(toMessage(error, 'بارگذاری وضعیت آزمون‌ها انجام نشد.'), 'error');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [examDate, showToast]);

  useEffect(() => {
    void refresh();
    const interval = window.setInterval(() => void refresh(true), 12_000);
    return () => window.clearInterval(interval);
  }, [refresh]);

  const loadStudents = async () => {
    if (students.length > 0 || loadingStudents) return;
    setLoadingStudents(true);
    try {
      const response = await apiClient.students.list({ page: 1, per_page: 100 } as never);
      const raw = response.data as unknown as StudentListResponse | Record<string, unknown>[];
      const rows = Array.isArray(raw) ? raw : raw.students ?? raw.items ?? [];
      setStudents(rows.map((row) => ({
        id: Number(row.id),
        name: String(row.name ?? ''),
        grade: row.grade == null ? null : Number(row.grade),
        field: row.field == null ? null : String(row.field),
      })).filter((student) => student.id > 0 && student.name !== ''));
    } catch (error) {
      showToast(toMessage(error, 'فهرست دانش‌آموزان دریافت نشد.'), 'error');
    } finally {
      setLoadingStudents(false);
    }
  };

  const openCreateForm = async () => {
    setShowCreateForm(true);
    await loadStudents();
  };

  const createEvent = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim() || selectedStudentIds.length === 0 || saving) return;
    setSaving(true);
    try {
      await apiClient.request({
        method: 'POST',
        path: '/api/v1/exam-events',
        body: { exam_date: examDate, title: title.trim(), student_ids: selectedStudentIds },
      });
      setTitle('');
      setSelectedStudentIds([]);
      setShowCreateForm(false);
      await refresh(true);
      showToast('آزمون با موفقیت ایجاد شد.', 'success');
    } catch (error) {
      showToast(toMessage(error, 'ایجاد آزمون انجام نشد.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const markParticipant = async (eventId: number, studentId: number, phase: 'start' | 'finish') => {
    const key = `${eventId}:${studentId}`;
    if (busyParticipant) return;
    setBusyParticipant(key);
    try {
      await apiClient.request({
        method: 'POST',
        path: `/api/v1/exam-events/${eventId}/students/${studentId}/${phase}`,
      });
      await refresh(true);
      showToast(phase === 'start' ? 'ورود به آزمون ثبت شد.' : 'اتمام آزمون ثبت شد.', 'success');
    } catch (error) {
      showToast(toMessage(error, 'ثبت وضعیت آزمون انجام نشد.'), 'error');
      await refresh(true);
    } finally {
      setBusyParticipant(null);
    }
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
      <header className="p-4 sm:p-5 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-800 flex items-center gap-2">
            <Clock3 className="w-5 h-5 text-[#445D84]" aria-hidden="true" />
            <span>آزمون‌های امروز</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">ورود و اتمام آزمون مستقیم ثبت می‌شود و تأیید مراقب لازم نیست.</p>
        </div>
        <div className="flex items-center gap-2">
          <ActionButton type="button" variant="secondary" size="sm" onClick={() => void refresh()} disabled={loading} icon={<RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />}>
            تازه‌سازی
          </ActionButton>
          <ActionButton type="button" variant="primary" size="sm" onClick={() => void openCreateForm()} icon={<Plus className="w-4 h-4" />}>
            آزمون جدید
          </ActionButton>
        </div>
      </header>

      {showCreateForm && (
        <form onSubmit={(event) => void createEvent(event)} className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200/80 space-y-3">
          <div className="grid md:grid-cols-[1fr_2fr] gap-3">
            <label className="space-y-1.5">
              <span className="block text-xs font-bold text-slate-700">عنوان آزمون</span>
              <input value={title} onChange={(event) => setTitle(event.target.value)} className={getFieldClass(false, 'bg-white')} maxLength={180} required placeholder="مثلاً آزمون جامع زیست" />
            </label>
            <label className="space-y-1.5">
              <span className="block text-xs font-bold text-slate-700">شرکت‌کنندگان</span>
              <select
                multiple
                value={selectedStudentIds.map(String)}
                onChange={(event) => setSelectedStudentIds(Array.from(event.target.selectedOptions, (option) => Number(option.value)))}
                className={`${getFieldClass(false, 'bg-white')} min-h-28`}
                disabled={loadingStudents}
                required
              >
                {students.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.name}{student.field ? ` — ${student.field}` : ''}{student.grade ? ` — پایه ${toPersianDigits(student.grade)}` : ''}
                  </option>
                ))}
              </select>
              <span className="block text-[11px] text-slate-500">برای انتخاب چند نفر از Ctrl یا لمس چندگانه استفاده کنید. {loadingStudents ? 'در حال دریافت فهرست…' : ''}</span>
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <ActionButton type="button" variant="secondary" size="sm" onClick={() => setShowCreateForm(false)}>انصراف</ActionButton>
            <ActionButton type="submit" variant="primary" size="sm" loading={saving} disabled={!title.trim() || selectedStudentIds.length === 0}>ایجاد آزمون</ActionButton>
          </div>
        </form>
      )}

      {loading ? (
        <div className="p-10 flex justify-center text-slate-400"><Loader2 className="w-6 h-6 animate-spin" aria-label="در حال بارگذاری" /></div>
      ) : events.length === 0 ? (
        <div className="p-10 text-center text-sm text-slate-500">برای امروز آزمونی ثبت نشده است.</div>
      ) : (
        <div className="divide-y divide-slate-100">
          {events.map((examEvent) => (
            <section key={examEvent.id} aria-label={examEvent.title}>
              <div className="px-4 py-3 bg-slate-50 flex items-center justify-between gap-3">
                <h3 className="text-sm font-bold text-slate-800">{examEvent.title}</h3>
                <Badge variant={examEvent.status === 'completed' ? 'success' : examEvent.status === 'in_progress' ? 'info' : 'neutral'} size="sm">
                  {examEvent.status === 'completed' ? 'تمام‌شده' : examEvent.status === 'in_progress' ? 'در حال برگزاری' : 'برنامه‌ریزی‌شده'}
                </Badge>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-right">
                  <thead><tr className="text-[11px] text-slate-500 border-b border-slate-100"><th className="px-4 py-2 font-semibold">دانش‌آموز</th><th className="px-3 py-2 font-semibold">ورود</th><th className="px-3 py-2 font-semibold">اتمام</th><th className="px-4 py-2 font-semibold text-left">عملیات</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {examEvent.participants.map((participant) => {
                      const key = `${examEvent.id}:${participant.student_id}`;
                      const busy = busyParticipant === key;
                      return (
                        <tr key={participant.participant_id}>
                          <th scope="row" className="px-4 py-3 text-sm font-semibold text-slate-800">
                            {participant.student_name}
                            <span className="block mt-0.5 text-[11px] font-normal text-slate-500">{[participant.field, participant.grade ? `پایه ${toPersianDigits(participant.grade)}` : null].filter(Boolean).join(' • ')}</span>
                          </th>
                          <td className="px-3 py-3 text-xs text-slate-600 tabular-nums">{participant.started_at ? toPersianDigits(formatTime(participant.started_at)) : '—'}</td>
                          <td className="px-3 py-3 text-xs text-slate-600 tabular-nums">{participant.ended_at ? toPersianDigits(formatTime(participant.ended_at)) : '—'}</td>
                          <td className="px-4 py-3 text-left">
                            {!participant.started_at ? (
                              <ActionButton type="button" size="sm" variant="primary" disabled={Boolean(busyParticipant)} loading={busy} icon={<Play className="w-3.5 h-3.5" />} onClick={() => void markParticipant(examEvent.id, participant.student_id, 'start')}>ورود به آزمون</ActionButton>
                            ) : !participant.ended_at ? (
                              <ActionButton type="button" size="sm" variant="secondary" disabled={Boolean(busyParticipant)} loading={busy} icon={<CheckCircle2 className="w-3.5 h-3.5" />} onClick={() => void markParticipant(examEvent.id, participant.student_id, 'finish')}>اتمام آزمون</ActionButton>
                            ) : (
                              <Badge variant="success" size="sm">اتمام ثبت شد</Badge>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      )}
    </section>
  );
};
