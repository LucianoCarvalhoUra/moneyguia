import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { SCOPE_LABELS, type RecurrenceScope } from '@/lib/recurrenceScope';

interface RecurrenceScopeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (scope: RecurrenceScope) => void;
  description: string;
}

const scopes: RecurrenceScope[] = ['single', 'future', 'past', 'all'];

export function RecurrenceScopeDialog({
  open,
  onOpenChange,
  onSelect,
  description,
}: RecurrenceScopeDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-w-xs p-4 gap-3">
        <AlertDialogHeader className="space-y-1">
          <AlertDialogTitle className="text-base">Atualizar recorrência</AlertDialogTitle>
          <AlertDialogDescription className="text-xs">{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex flex-col gap-1.5">
          {scopes.map((scope) => (
            <Button
              key={scope}
              variant="outline"
              size="sm"
              className="justify-start h-9 text-sm"
              onClick={() => onSelect(scope)}
            >
              {SCOPE_LABELS[scope]}
            </Button>
          ))}
        </div>
        <AlertDialogFooter className="mt-1">
          <AlertDialogCancel className="h-8 text-xs w-full">Cancelar</AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
