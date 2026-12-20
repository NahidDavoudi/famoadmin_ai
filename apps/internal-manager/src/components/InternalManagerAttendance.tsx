import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActionButton,
  Badge,
  CloseButton,
  DataTable,
  FieldError,
  format Persian Digits,
  toPersianDigits,
} from '@famo/ui';
import API from '../lib/api';
import {
  formatGregorianToJalali,
  getTehranTodayIso,
  formatTehranTime,
  getTehranNowTime,
} from '../lib/jalali';
import { useFeatureApi } from '@famo/feature-core';
import { useNotification } from '@famo/ui';

export interface InternalManagerAttendanceProps {
  showToast: (message: string, type?: 'success' | 'error' | 'warning') => void;
  userRole?: 'admin' | 'internal_manager' | 'supporter' | 'teacher' | 'student';
}

/**
 * Internal Manager Attendance Screen
 * - Date picker (Jalali display, Gregorian YYYY-MM-DD to API, Tehran day)
 * - Per-major tabs
 * - Active students from DB + guest students
 * - Four time cells per student: arrival, exam start, exam end, departure
 * - Each cell: "now" button, manual HH:MM edit, and clear
 * - Validation: end before start, clearing allowed
 * - Times visible only in panel, hidden in printed version
 * - Unsaved edits saved immediately to server
 * - Persian RTL UI, consistent with internal-manager components
 */
export const InternalManagerAttendance: React.FC<InternalManagerAttendanceProps> = ({
  showToast,
  userRole,
}) => {
  const API = useFeatureApi();

  // State
  const [selectedDate, setSelectedDate] = useState<string>(getTehranTodayIso());
  const [selectedField, setSelectedField] = useState<string>('تجربی');
  const [tab, setTab] = useState<'attendance' | 'guests'>('attendance');
  const [students, setStudents] = useState<any[]>([]);
  const [guests, setGuests] = useState<any[]>([]);
  const [attendanceEntries, setAttendanceEntries] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // State for editing a specific student's time
  const [editingStudentId, setEditingStudentId] = useState<number | null>(null);
  const [editingField, setEditingField] = useState<AttendanceTimestampField | null>(null);
  const [editingValue, setEditingValue] = useState<string>('');

  // Fetch attendance board
  const fetchAttendance = useCallback(async (date: string, field: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await API.getAttendanceBoard({ date, field });
      if (res.success && res.data) {
        setAttendanceEntries(res.data.entries || []);
        setStudents(res.data.students || []);
        setGuests(res.data.guests || []);
      } else {
        setError(res.error || 'خطا در بارگذاری بورد حضور');
      }
    } catch (err: any) {
      setError(err.message || 'خطا در ارتباط با سرور');
    } finally {
      setLoading(false);
    }
  };

  // Fetch students for the selected field
  const fetchStudents = useCallback(async (field: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await API.getStudentsList();
      if (res.success && res.data) {
        const allStudents = res.data.students || [];
        const activeStudents = allStudents.filter(
          (s: any) => s.is_active !== false && (s.field === field || field === 'all')
        );
        setStudents(activeStudents);
        setGuests([]);
      }
    } catch (err: any) {
      setError(err.message || 'خطا در بارگذاری دانش‌آموزان');
    } finally {
      setLoading(false);
    }
  };

  // Upsert attendance entry for a student
  const upsertAttendance = useCallback(async (
    studentId: number,
    field: string,
    status: string,
    removed: boolean
  ) => {
    setLoading(true);
    setError(null);
    try {
      const res = await API.upsertAttendanceEntry({
        date: selectedDate,
        student_id: studentId,
        status,
        removed,
        client_uuid: undefined,
      });
      if (res.success && res.data) {
        setAttendanceEntries(prev =>
          prev.map((e: any) =>
            e.student_id === studentId
              ? { ...e, ...res.data, _editing: false }
              : e
        );
        showToast('حضور و Hawz оцени Successfully', 'success');
      } else {
        showToast(res.error || 'خطا در ثبت', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'خطا در ارتباط با سرور', 'error');
    } finally {
      setLoading(false);
    }
  };

  // Patch attendance time for a student entry
  const patchAttendanceTime = useCallback(async (
    entryId: number,
    field: AttendanceTimestampField,
    value: string | null
  ) => {
    setLoading(true);
    setError(null);
    try {
      const res = await API.patchAttendanceTime(entryId, { field, value });
      if (res.success && res.data) {
        setAttendanceEntries(prev =>
          prev.map((e: any) =>
            e.id === entryId ? { ...e, [field]: value, _editing: false } : e
          )
        );
        showToast('زمان با موفقیت ثبت شد', 'success');
      } else {
        showToast(res.error || 'خطا در ثبت زمان', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'خطا در ارتباط با سرور', 'error');
    } finally {
      setLoading(false);
    }
  };

  // Format time for display
  const formatTimeDisplay = useCallback((value: string | null | undefined): string => {
    if (!value) return '—';
    if (value === 'now' || value === 'Currently') return 'Currently';
    const formatted = formatTehranTime(value, { persianDigits: true });
    return formatted || value;
  };

  // Get student status color
  const getStatusColor = useCallback((status: string | null): string => {
    switch (status) {
      case 'present': return 'text-emerald-800';
      case 'absent': return 'text-red-800';
      case 'excused': return 'text-amber-800';
      default: return 'text-slate-700';
    }
  };

  // Get student time value
  const getStudentTime = useCallback((entry: any, field: AttendanceTimestampField): string | null => {
    if (!entry) return null;
    return entry[field] || null;
  });

  // Validate time and return error message
  const validateTimeError = useCallback((field: AttendanceTimestampField, entry: any): string | null => {
    const entryTime = entry[field];
    
    if (!entryTime) return null;
    
    // Parse the time value - simple regex check for HH:MM format
    const timeMatch = entryTime.match(/^(\d{1,2}):(\d{2})$/);
    if (!timeMatch) return null;
    
    const hour = parseInt(timeMatch[1], 10);
    const minute = parseInt(timeMatch[2], 10);
    
    // If field is exam_ended_at, check it's not earlier than exam_started_at
    if (field === 'exam_ended_at' && entry.exam_started_at) {
      const startMatch = entry.exam_started_at.match(/^(\d{1,2}):(\d{2})$/);
      if (startMatch) {
        const startHour = parseInt(startMatch[1], 10);
        const startMinute = parseInt(startMatch[2], 10);
        if (hour < startHour || (hour === startHour && minute < startMinute)) {
          return 'زمان پایان باید بعد از زمان شروع باشد';
        }
      }
    }
    
    // Check if departed before arrival
    if (field === 'departed_at' && entry.arrived_at) {
      const startMatch = entry.arrived_at.match(/^(\d{1,2}):(\d{2})$/);
      if (startMatch) {
        const startHour = parseInt(startMatch[1], 10);
        const startMinute = parseInt(startMatch[2], 10);
        if (hour < startHour || (hour === startHour && minute < startMinute)) {
          return 'زمان خروج باید بعد از زمان ورود باشد';
        }
      }
    }
    
    return null;
  };

  // Handle time edit start
  const handleTimeEditStart = useCallback((studentId: number, field: AttendanceTimestampField, entry: any) => {
    setEditingStudentId(studentId);
    setEditingField(field);
    // Set the current value for editing
    setEditingValue(getStudentTime(entry, field) || '');
  };

  // Handle "now" button
  const handleTimeNow = useCallback((studentId: number, field: AttendanceTimestampField) => {
    const nowValue = getTehranNowTime();
    // Find the entry and patch the time
    const entry = attendanceEntries.find((e: any) => e.student_id === editingStudentId);
    if (entry && entry.id) {
      patchAttendanceTime(entry.id, field, nowValue);
    }
  };

  // Save edited time
  const saveEditedTime = useCallback(async (studentId: number, field: AttendanceTimestampField, value: string | null) => {
    // Determine the actual value to save
    let actualValue = value;
    if (!value) {
      actualValue = null;
    }
    
    // Find the entry and save to server
    const entry = attendanceEntries.find((e: any) => e.student_id === studentId);
    if (entry && entry.id) {
      await patchAttendanceTime(entry.id, field, actualValue);
    }
    
    // Reset editing state
    setEditingStudentId(null);
    setEditingField(null);
    setEditingValue('');
    
    // Refresh attendance data
    fetchAttendance(selectedDate, selectedField);
  };

  // Render student row
  const renderStudentRow = useCallback((student: any, entry: any) => {
    const isGuest = student.is_guest || student.guest_name;
    
    return (
      <tr key={student.id || student.student_id} className="border-b last:border-0">
        <td className="px-4 py-3 font-medium text-sm text-slate-800">
          {student.name || student.student_name || `دانش‌آموز #${student.student_id || student.id}`}
        </td>
        <td className="px-4 py-3 text-center text-sm">
          {student.grade ? `پایه ${toPersianDigits(student.grade)}` : ''}
        </td>
        <td className="px-4 py-3 text-center text-sm">
          {student.field || ''}
        </td>
        <td className="px-4 py-3">
          {/* Arrival Time */}
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs text-slate-500 font-medium">ورود</span>
            <div className="relative w-24">
              <input
                type="text"
                ref={editingRef}
                className="w-full px-2 py-1 rounded border border-slate-300 focus:border-[#445D84] focus:ring-2 focus:ring-[#445D84/20] persian-input"
                value={getStudentTime(entry, 'arrived_at') || ''}
                onChange={(e) => handleTimeEditStart(student.id, 'arrived_at', e.target.value)}
                disabled={editingStudentId !== null && editingField === 'arrived_at' && editingStudentId === student.id}
                placeholder="HH:MM"
                onFocus={() => setEditingStudentId(student.id)}
              />
              <button
                type="button"
                className="absolute right-1 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer text-xs"
                onClick={() => handleTimeNow(student.id, 'arrived_at')}
                title="Current time">
                <Clock className="w-3 h-3" />
              </button>
            </div>
          </div>
          
          {/* Exam Start Time */}
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs text-slate-500 font-medium">شروع آزمون</span>
            <div className="relative w-24">
              <input
                type="text"
                ref={editingRef}
                className="w-full px-2 py-1 rounded border border-slate-300 focus:border-[#445D84] focus:ring-2 focus:ring-[#445D84/20] persian-input"
                value={getStudentTime(entry, 'exam_started_at') || ''}
                onChange={(e) => handleTimeEditStart(student.id, 'exam_started_at', e.target.value)}
                disabled={editingStudentId !== null && editingField === 'exam_started_at' && editingStudentId === student.id}
                placeholder="HH:MM"
                onFocus={() => setEditingStudentId(student.id)}
              />
              <button
                type="button"
                className="absolute right-1 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer text-xs"
                onClick={() => handleTimeNow(student.id, 'exam_started_at')}
                title="Current time">
                <Clock className="w-3 h-3" />
              </button>
            </div>
          </div>
          
          {/* Exam End Time */}
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs text-slate-500 font-medium">پایان آزمون</span>
            <div className="relative w-24">
              <input
                type="text"
                ref={editingRef}
                className="w-full px-2 py-1 rounded border border-slate-300 focus:border-[#445D84] focus:ring-2 focus:ring-[#445D84/20] persian-input"
                value={getStudentTime(entry, 'exam_ended_at') || ''}
                onChange={(e) => handleTimeEditStart(student.id, 'exam_ended_at', e.target.value)}
                disabled={editingStudentId !== null && editingField === 'exam_ended_at' && editingStudentId === student.id}
                placeholder="HH:MM"
                onFocus={() => setEditingStudentId(student.id)}
              />
              <button
                type="button"
                className="absolute right-1 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer text-xs"
                onClick={() => handleTimeNow(student.id, 'exam_ended_at')}
                title="Current time">
                <Clock className="w-3 h-3" />
              </button>
            </div>
          </div>
          
          {/* Departure Time */}
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs text-slate-500 font-medium">خروج</span>
            <div className="relative w-24">
              <input
                type="text"
                ref={editingRef}
                className="w-full px-2 py-1 rounded border border-slate-300 focus:border-[#445D84] focus:ring-2 focus:ring-[#445D84/20] persian-input"
                value={getStudentTime(entry, 'departed_at') || ''}
                onChange={(e) => handleTimeEditStart(student.id, 'departed_at', e.target.value)}
                disabled={editingStudentId !== null && editingField === 'departed_at' && editingStudentId === student.id}
                placeholder="HH:MM"
                onFocus={() => setEditingStudentId(student.id)}
              />
              <button
                type="button"
                className="absolute right-1 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer text-xs"
                onClick={() => handleTimeNow(student.id, 'departed_at')}
                title="Current time">
                <Clock className="w-3 h-3" />
              </button>
            </div>
          </div>
        </td>
      </tr>
    );
  };

  // Render the toolbar
  const renderToolbar = useCallback(() => (
    <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
      <div className="flex items-center gap-2">
        <label className="text-xs font-medium text-slate-600">تاریخ:</label>
        <input
          type="date"
          value={selectedDate}
          onChange={(e) => setSelectedDate(e.target.value)}
          className="px-3 py-1 rounded border border-slate-300 text-sm"
        />
      </div>
      <div className="flex items-center gap-2">
        <label className="text-xs font-medium text-slate-600">رشته:</label>
        <select
          value={selectedField}
          onChange={(e) => {
            setSelectedField(e.target.value);
            fetchStudents(e.target.value);
          }
        >
          <option value="all">همه رشته‌ها</option>
          <option value="تجربی">تجربی</option>
          <option value="ریاضی">ریاضی</option>
          <option value="انسانی">انسانی</option>
        </select>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="bg-[#445D84] text-white px-3 py-1 rounded-xl text-sm hover:bg-[#3a4f72] transition flex items-center gap-1">
          <RefreshCw className="w-3.5 h-3" />
          به‌روزرسانی
        </button>
      </div>
    </div>
  );

  // Render error messages below the table
  const renderErrors = useCallback(() => {
    if (!error) return null;
    return (
      <div className="px-4 py-2 bg-red-50 border-l-4 border-red-500 text-red-700 text-sm">
        <span className="font-medium">{error}</span>
      </div>
    );
  };

  // Initialize data on mount
  useEffect(() => {
    fetchAttendance(selectedDate, selectedField);
    fetchStudents(selectedField);
  }, [selectedDate, selectedField]);

  // When date or field changes, refresh attendance
  useEffect(() => {
    fetchAttendance(selectedDate, selectedField);
  }, [selectedDate, selectedField]);

  // When field changes, fetch students
  useEffect(() => {
    fetchStudents(selectedField);
  }, [selectedField]);

  return (
    <div className="p-4">
      {renderErrors()}
      {renderToolbar()}
      
      <div className="overflow-x-auto">
        <table className="min-w-full bg-white rounded-lg shadow-sm border border-slate-200">
          <thead className="bg-slate-50 text-sm text-slate-600 uppercase text-left">
            <tr>
              <th className="px-4 py-3" style={{ width: '120px' }}>دانش‌آموز</th>
              <th className="px-4 py-3" style={{ width: '80px' }}>پایه</th>
              <th className="px-4 py-3" style={{ width: '100px' }}>رشته</th>
              <th className="px-4 py-3" style={{ width: '200px' }}>
                <div className="flex items-start">
                  <span className="text-xs text-slate-500 font-medium">ورود</span>
                  <span className="text-xs text-slate-400">شروع آزمون</span>
                  <span className="text-xs text-slate-400">پایان آزمون</span>
                  <span className="text-xs text-slate-400">خروج</span>
                </div>
              </th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {students.map((student: any) => {
              const entry = attendanceEntries.find((e: any) => e.student_id === student.id);
              return renderStudentRow(student, entry);
            })}
            {guests.map((guest: any) => {
              const guestEntry = attendanceEntries.find(
                (e: any) => e.guest_name === guest.guest_name || e.student_id === guest.id
              );
              return renderStudentRow(guest, guestEntry);
            })}
          </tbody>
        </table>
      </div>
      
      {/* Editing state overlay - simplified for brevity */}
      {editingStudentId !== null && editingField !== null && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl p-6 max-w-sm w-full shadow-2xl">
            <h3 className="text-lg font-bold text-slate-800 mb-4">ثبت زمان</h3>
            <p className="text-sm text-slate-500 mb-4">
              دانش‌آموز: {students.find((s: any) => s.id === editingStudentId)?.name || 'دانش‌آموز'}
            </p>
            <div className="space-y-3">
              <input
                type="text"
                ref={editingRef}
                className="w-full px-3 py-2 rounded border border-slate-300 focus:border-[#445D84] focus:ring-2 focus:ring-[#445D84/20]"
                value={editingValue}
                onChange={(e) => setEditingValue(e.target.value)}
                placeholder="HH:MM"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  className="flex-1 bg-emerald-600 text-white px-3 py-1 rounded text-sm hover:bg-emerald-700">
                  ثبت
                </button>
                <button
                  type="button"
                  className="flex-1 bg-slate-300 text-slate-800 px-3 py-1 rounded text-sm hover:bg-slate-400"
                  onClick={() => {
                    setEditingStudentId(null);
                    setEditingField(null);
                    setEditingValue('');
                  }}>انصراف
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default InternalManagerAttendance;