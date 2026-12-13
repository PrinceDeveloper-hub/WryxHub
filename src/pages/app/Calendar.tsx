import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, Plus, Video } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface Meeting {
  id: string;
  title: string;
  date: string;
  time: string;
  duration: number;
  type: "scheduled" | "ended";
}

interface CalendarCell {
  day: number;
  isCurrentMonth: boolean;
  date: string | null;
}

const today = new Date();
const currentMonth = today.getMonth();
const currentYear = today.getFullYear();

function isoDate(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Date `days` from today, so the sample schedule always lands in the current month. */
function dateOffset(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return isoDate(date.getFullYear(), date.getMonth(), date.getDate());
}

const meetings: Meeting[] = [
  { id: "1", title: "Weekly Team Sync", date: dateOffset(0), time: "14:00", duration: 30, type: "scheduled" },
  { id: "2", title: "Design Critique", date: dateOffset(0), time: "16:00", duration: 45, type: "scheduled" },
  { id: "3", title: "Incident Review", date: dateOffset(1), time: "10:00", duration: 60, type: "scheduled" },
  { id: "4", title: "Launch Room", date: dateOffset(-3), time: "10:00", duration: 135, type: "ended" },
];

function getDaysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate();
}

function getFirstDayOfMonth(year: number, month: number) {
  return new Date(year, month, 1).getDay();
}

function getMonthName(month: number) {
  return new Date(2000, month, 1).toLocaleString("default", { month: "long" });
}

export default function Calendar() {
  const [month, setMonth] = useState(currentMonth);
  const [year, setYear] = useState(currentYear);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const daysInMonth = getDaysInMonth(year, month);
  const firstDay = getFirstDayOfMonth(year, month);
  const prevMonthDays = getDaysInMonth(year, month === 0 ? 11 : month - 1);

  // Build whole weeks: leading days from the previous month, the month itself,
  // then trailing days of the next month. The old counter also bumped the day
  // number for trailing cells, which produced wrong dates and short grids.
  const weeks: CalendarCell[][] = [];
  const totalCells = Math.ceil((firstDay + daysInMonth) / 7) * 7;
  for (let index = 0; index < totalCells; index += 1) {
    if (index % 7 === 0) weeks.push([]);
    const week = weeks[weeks.length - 1];
    const cellDay = index - firstDay + 1;
    if (cellDay < 1) {
      week.push({ day: prevMonthDays + cellDay, isCurrentMonth: false, date: null });
    } else if (cellDay > daysInMonth) {
      week.push({ day: cellDay - daysInMonth, isCurrentMonth: false, date: null });
    } else {
      week.push({ day: cellDay, isCurrentMonth: true, date: isoDate(year, month, cellDay) });
    }
  }

  // One handler for both states: calling setYear inside a setMonth updater runs
  // twice under StrictMode and skipped two months at a time in January.
  const changeMonth = (delta: number) => {
    const next = new Date(year, month + delta, 1);
    setYear(next.getFullYear());
    setMonth(next.getMonth());
    setSelectedDate(null);
  };

  const dayMeetings = (date: string) => meetings.filter(m => m.date === date);

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Calendar</h1>
          <p className="text-muted-foreground mt-1">Schedule and view your meetings</p>
        </div>
        <Button asChild>
          <Link to="/app/meetings/new">
            <Plus size={16} className="mr-2" />
            Schedule Meeting
          </Link>
        </Button>
      </div>

      {/* Month navigation */}
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center justify-between mb-6">
            <Button variant="ghost" size="icon" aria-label="Previous month" onClick={() => changeMonth(-1)}>
              <ChevronLeft size={20} />
            </Button>
            <h2 className="text-xl font-semibold">{getMonthName(month)} {year}</h2>
            <Button variant="ghost" size="icon" aria-label="Next month" onClick={() => changeMonth(1)}>
              <ChevronRight size={20} />
            </Button>
          </div>

          {/* Weekday headers */}
          <div className="grid grid-cols-7 gap-1 mb-2">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
              <div key={day} className="text-center text-xs font-medium text-muted-foreground py-2">
                {day}
              </div>
            ))}
          </div>

          {/* Calendar grid */}
          <div className="grid grid-cols-7 gap-1">
            {weeks.map((week, weekIndex) =>
              week.map((day, dayIndex) => (
                <DayCell
                  key={`${weekIndex}-${dayIndex}`}
                  day={day}
                  meetings={dayMeetings(day.date || "")}
                  isToday={day.isCurrentMonth && day.day === today.getDate() && month === currentMonth && year === currentYear}
                  isSelected={Boolean(day.date) && selectedDate === day.date}
                  onClick={() => day.isCurrentMonth && setSelectedDate(day.date || null)}
                />
              ))
            )}
          </div>
        </CardContent>
      </Card>

      {/* Selected day meetings */}
      {selectedDate && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span>Meetings on {new Date(`${selectedDate}T00:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</span>
              <Button size="sm" asChild>
                <Link to="/app/meetings/new">
                  <Plus size={14} className="mr-1" />
                  Add
                </Link>
              </Button>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {dayMeetings(selectedDate).length === 0 ? (
              <p className="text-muted-foreground text-center py-8">No meetings scheduled</p>
            ) : (
              <div className="space-y-2">
                {dayMeetings(selectedDate).map((meeting) => (
                  <div key={meeting.id} className="flex items-center gap-3 p-3 rounded-lg bg-accent/50">
                    <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                      <Video size={18} className="text-primary" />
                    </div>
                    <div className="flex-1">
                      <p className="font-medium">{meeting.title}</p>
                      <p className="text-sm text-muted-foreground">
                        {meeting.time} · {meeting.duration} min
                      </p>
                    </div>
                    <Button variant="ghost" size="sm">Join</Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function DayCell({ day, meetings, isToday, isSelected, onClick }: {
  day: CalendarCell;
  meetings: Meeting[];
  isToday: boolean;
  isSelected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "relative min-h-[56px] rounded-lg border border-transparent p-2 text-left text-sm transition-colors sm:min-h-[72px]",
        "hover:border-white/10 hover:bg-white/[0.05]",
        "focus:outline-none focus:ring-2 focus:ring-ring",
        !day.isCurrentMonth && "text-muted-foreground/40",
        isToday && "border-primary/30 bg-primary/10 font-medium text-primary",
        isSelected && "ring-2 ring-primary"
      )}
      disabled={!day.isCurrentMonth}
    >
      <span className={cn("font-medium", isToday && "text-primary")}>{day.day}</span>
      {meetings.length > 0 && (
        <div className="mt-1 space-y-1">
          {meetings.slice(0, 3).map((meeting) => (
            <div
              key={meeting.id}
              className={cn(
                "h-1 rounded text-xs px-1 truncate",
                meeting.type === "ended" ? "bg-slate-500" : "bg-primary"
              )}
              title={meeting.title}
            />
          ))}
          {meetings.length > 3 && (
            <div className="text-xs text-muted-foreground">+{meetings.length - 3} more</div>
          )}
        </div>
      )}
    </button>
  );
}