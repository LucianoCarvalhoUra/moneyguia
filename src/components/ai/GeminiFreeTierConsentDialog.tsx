import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

interface GeminiFreeTierConsentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAccept: () => void;
  onCancel: () => void;
}

export function GeminiFreeTierConsentDialog({
  open,
  onOpenChange,
  onAccept,
  onCancel,
}: GeminiFreeTierConsentDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Compartilhamento de dados com o Gemini</AlertDialogTitle>
          <AlertDialogDescription>
            Para responder, o MoneyGuia enviará seu contexto financeiro ou o comprovante
            selecionado à Google Gemini. No nível gratuito, a Google pode usar o conteúdo
            enviado para melhorar seus produtos. A autorização vale somente nesta sessão
            autenticada e pode ser recusada.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onCancel}>Agora não</AlertDialogCancel>
          <AlertDialogAction onClick={onAccept}>Aceitar e continuar</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
