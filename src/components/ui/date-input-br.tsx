import * as React from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Date input using the Brazilian format (dd/mm/aaaa) for display,
 * while keeping the ISO value (yyyy-mm-dd) in the form state.
 * Supports partial editing (day, month or year separately).
 */
export interface DateInputBRProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> {
  /** ISO value: yyyy-mm-dd */
  value?: string;
  onChange?: (isoValue: string) => void;
}

function isoToBr(iso?: string) {
  if (!iso) return "";
  const [y, m, d] = iso.split("T")[0].split("-");
  if (!y || !m || !d) return "";
  return `${d}/${m}/${y}`;
}

function isoToDate(iso?: string) {
  if (!iso) return undefined;
  const [year, month, day] = iso.split("T")[0].split("-").map(Number);
  if (!year || !month || !day) return undefined;
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return undefined;
  return date;
}

function dateToIso(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function brToIso(br: string) {
  const digits = br.replace(/\D/g, "");
  if (digits.length !== 8) return "";
  const d = digits.slice(0, 2);
  const m = digits.slice(2, 4);
  const y = digits.slice(4, 8);
  const date = new Date(Number(y), Number(m) - 1, Number(d));
  if (
    date.getFullYear() !== Number(y) ||
    date.getMonth() !== Number(m) - 1 ||
    date.getDate() !== Number(d)
  ) {
    return "";
  }
  return `${y}-${m}-${d}`;
}

function maskBr(raw: string) {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/** Index in the masked string right after `n` digits. */
function caretForDigits(masked: string, n: number) {
  if (n <= 0) return 0;
  let count = 0;
  for (let i = 0; i < masked.length; i++) {
    if (/\d/.test(masked[i])) {
      count++;
      if (count === n) return i + 1;
    }
  }
  return masked.length;
}

export const DateInputBR = React.forwardRef<HTMLInputElement, DateInputBRProps>(
  ({ value, onChange, onClick, className, disabled, ...props }, ref) => {
    const innerRef = React.useRef<HTMLInputElement | null>(null);
    const caretRef = React.useRef<number | null>(null);
    const [text, setText] = React.useState(() => isoToBr(value));
    const [calendarOpen, setCalendarOpen] = React.useState(false);
    const selectedDate = isoToDate(value);

    const setRefs = (node: HTMLInputElement | null) => {
      innerRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) (ref as React.MutableRefObject<HTMLInputElement | null>).current = node;
    };

    React.useEffect(() => {
      // Sync from outside only when the ISO value really differs
      if (brToIso(text) !== (value || "")) {
        setText(isoToBr(value));
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [value]);

    React.useLayoutEffect(() => {
      if (caretRef.current !== null && innerRef.current) {
        const pos = caretRef.current;
        caretRef.current = null;
        innerRef.current.setSelectionRange(pos, pos);
      }
    });

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value;
      const selection = e.target.selectionStart ?? raw.length;
      const digitsBeforeCaret = raw.slice(0, selection).replace(/\D/g, "").length;

      const masked = maskBr(raw);
      caretRef.current = caretForDigits(masked, digitsBeforeCaret);

      setText(masked);
      const iso = brToIso(masked);
      if (iso || masked === "") onChange?.(iso);
    };

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      const iso = brToIso(text);
      if (!iso && text !== "") setText(isoToBr(value));
      props.onBlur?.(e);
    };

    return (
      <div className="relative flex w-full items-center">
        <Input
          ref={setRefs}
          type="text"
          inputMode="numeric"
          placeholder="dd/mm/aaaa"
          maxLength={10}
          {...props}
          disabled={disabled}
          value={text}
          onChange={handleChange}
          onBlur={handleBlur}
          onClick={(event) => {
            onClick?.(event);
            if (!disabled) setCalendarOpen(true);
          }}
          className={cn("pr-10", className)}
        />
        <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={disabled}
              aria-label="Abrir calendário"
              className="absolute right-1 h-8 w-8 text-muted-foreground hover:bg-primary/10 hover:text-primary"
            >
              <CalendarDays className="h-4 w-4" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" side="bottom" sideOffset={6} className="w-auto p-0">
            <Calendar
              mode="single"
              selected={selectedDate}
              defaultMonth={selectedDate || new Date()}
              onSelect={(date) => {
                if (!date) return;
                const iso = dateToIso(date);
                setText(isoToBr(iso));
                onChange?.(iso);
                setCalendarOpen(false);
              }}
              initialFocus
            />
          </PopoverContent>
        </Popover>
      </div>
    );
  }
);
DateInputBR.displayName = "DateInputBR";
