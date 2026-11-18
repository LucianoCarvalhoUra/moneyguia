import { Shield, Users, Search, Loader2, Crown, Check, Trash2, AlertTriangle, Info, Mail, Ticket, ArrowRight, KeyRound, Copy, DollarSign } from "lucide-react";
import { useState, useEffect } from "react";
import { useAuth, useAuth as useAuthContext } from "@/contexts/AuthContext";
import { supabase } from "../lib/supabase";
import { useIsAdmin } from "@/hooks/useIsAdmin";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Navigate, useNavigate, useLocation } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { format, isBefore, startOfDay } from "date-fns";
import { ptBR } from "date-fns/locale";

interface UserInfo {
  user_id: string;
  has_auth_account?: boolean;
  name: string;
  email: string;
  created_at: string;
  is_admin: boolean;
  lgpd_accepted_at: string | null;
  current_plan_type: string;
  current_plan_name: string;
  subscription_status: string | null;
  current_billing_cycle: string | null;
  current_starts_at: string | null;
  current_expires_at: string | null;
  user_subscriptions?: any[];
}

interface PlanOption {
  id: string;
  name: string;
  plan_type: string;
}

const planBadgeColors: Record<string, string> = {
  free: "bg-slate-100 text-slate-700",
  basic: "bg-slate-100 text-slate-700",
  pro: "bg-blue-100 text-blue-700",
  premium: "bg-amber-100 text-amber-700",
};

const formatPlanUpdateError = async (error: unknown) => {
  const functionError = error as { context?: Response; message?: string };
  const response = functionError?.context;
  const details = response ? await response.clone().json().catch(() => null) : null;
  const responseMessage =
    typeof details?.error === "string"
      ? details.error
      : typeof details?.message === "string"
        ? details.message
        : functionError?.message;
  const safeMessage = (responseMessage || "Erro inesperado.")
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[credencial ocultada]")
    .replace(/\b(?:sb_secret|sb_publishable)_[A-Za-z0-9_-]+\b/g, "[credencial ocultada]")
    .replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, "Bearer [credencial ocultada]");

  let projectRef = "";
  if (response?.url) {
    try {
      projectRef = new URL(response.url).hostname.match(/^([a-z0-9]+)\.supabase\.co$/i)?.[1] || "";
    } catch {
      projectRef = "";
    }
  }

  if (response?.status === 403) {
    return `${safeMessage} (HTTP 403). Confirme a autorização administrativa da conta no projeto ${projectRef || "configurado"}; a licença não foi confirmada.`;
  }
  if (response?.status === 404) {
    return `${safeMessage} (HTTP 404). A função admin-users pode estar ausente ou desatualizada no projeto ${projectRef || "configurado"}; a licença não foi confirmada.`;
  }
  if (response?.status) {
    return `${safeMessage} (HTTP ${response.status}, função admin-users, projeto ${projectRef || "configurado"}).`;
  }
  return `${safeMessage} Não foi possível confirmar a resposta de admin-users; verifique a sessão e a configuração do projeto antes de tentar novamente.`;
};

export default function Admin() {
  const { user } = useAuth();
  const { isAdmin, isCheckingAdmin } = useIsAdmin();
  const navigate = useNavigate();
  const location = useLocation();
  const [users, setUsers] = useState<UserInfo[]>([]);
  const [plans, setPlans] = useState<PlanOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [selectedPlanId, setSelectedPlanId] = useState<string>("");
  const [selectedBillingCycle, setSelectedBillingCycle] = useState<"monthly" | "yearly">("monthly");
  const [userSort, setUserSort] = useState<"recent" | "expires_soon">("recent");
  const [deleteModalUser, setDeleteModalUser] = useState<UserInfo | null>(null);
    const [resetPasswordUser, setResetPasswordUser] = useState<UserInfo | null>(null);
    const [temporaryPasswordUser, setTemporaryPasswordUser] = useState<UserInfo | null>(null);
    const [temporaryPassword, setTemporaryPassword] = useState("");
    const [isGeneratingTemporaryPassword, setIsGeneratingTemporaryPassword] = useState(false);
  const [userDetails, setSelectedUserDetails] = useState<UserInfo | null>(null);
  const [isFetchingDetails, setIsFetchingDetails] = useState(false);
  const [selectedStartsAt, setSelectedStartsAt] = useState<string>(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  });

  useEffect(() => {
    if (isAdmin) loadUsers();
  }, [isAdmin]);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("admin-users", {
        body: { action: "list_users" },
      });
      if (error) {
        const response = (error as any).context as Response | undefined;
        const details = response ? await response.clone().json().catch(() => null) : null;
        throw new Error(details?.error || details?.message || error.message);
      }
      if (data?.error) throw new Error(data.error);

      setUsers((data?.users || []) as UserInfo[]);
      setPlans((data?.plans || []) as PlanOption[]);
    } catch (err: any) {
      toast.error("Erro ao carregar usuários: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  // C. Modal de Detalhes com Re-fetch e Limpeza de Estado
  const handleOpenDetails = async (targetUser: UserInfo) => {
    setIsFetchingDetails(true);
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', targetUser.user_id)
        .maybeSingle();

      const { data: subscription, error: subscriptionError } = await supabase
        .from('user_subscriptions')
        .select('created_at, expires_at, status, billing_cycle, starts_at')
        .eq('user_id', targetUser.user_id)
        .maybeSingle();

      if (data && !error && !subscriptionError) {
        const subs = subscription ? [subscription] : [];
        const sub = subscription;
        const fullUserDetails: UserInfo = {
          user_id: data.user_id || data.id,
          name: data.name || "Sem nome",
          email: data.email,
          created_at: data.created_at,
          is_admin: data.is_admin || false,
          lgpd_accepted_at: data.lgpd_accepted_at,
          current_plan_type: targetUser.current_plan_type,
          current_plan_name: targetUser.current_plan_name,
          subscription_status: sub?.status || null,
          current_billing_cycle: sub?.billing_cycle || null,
          current_starts_at: sub?.starts_at || null,
          current_expires_at: sub?.expires_at || null,
          user_subscriptions: subs,
        };
        setSelectedUserDetails(fullUserDetails);
      } else {
        setSelectedUserDetails(targetUser);
      }
    } catch (err) {
      console.error("Erro ao buscar detalhes do usuário:", err);
      setSelectedUserDetails(targetUser);
    } finally {
      setIsFetchingDetails(false);
    }
  };

  const licensePlans = plans.filter((p) => ["free", "basic", "pro", "premium"].includes((p.plan_type || "").toLowerCase()));

  const selectedUser = users.find((u) => u.user_id === selectedUserId) || null;
  const selectedPlan = plans.find((p) => p.id === selectedPlanId) || null;

  const handleSaveSubscription = async () => {
    if (!selectedUserId || !selectedPlanId || !selectedBillingCycle || !selectedStartsAt) {
      toast.error("Selecione usuário, plano, período e data de início.");
      return;
    }

    const now = new Date();
    const startsAtDate = new Date(`${selectedStartsAt}T00:00:00`);
    
    // Se a data selecionada for hoje, usamos o timestamp exato atual para capturar o "Momento da Aprovação"
    const isToday = startsAtDate.toDateString() === now.toDateString();
    const effectiveStart = isToday ? now : startsAtDate;

    if (Number.isNaN(startsAtDate.getTime())) {
      toast.error("Data de início inválida.");
      return;
    }

    const expiresAtDate = new Date(effectiveStart);
    if (selectedBillingCycle === "yearly") {
      expiresAtDate.setFullYear(expiresAtDate.getFullYear() + 1);
    } else {
      expiresAtDate.setMonth(expiresAtDate.getMonth() + 1);
    }

    const payload = {
      action: "update_user_plan",
      user_id: selectedUserId,
      plan_id: selectedPlanId,
      billing_cycle: selectedBillingCycle,
      starts_at: effectiveStart.toISOString(),
      expires_at: expiresAtDate.toISOString(),
    };

    setUpdatingUserId(selectedUserId);
    try {
      const { data, error } = await supabase.functions.invoke("admin-users", { body: payload });

      if (error) {
        throw new Error(await formatPlanUpdateError(error));
      }
      if (data?.error) throw new Error(data.error);
      if (!data?.success) throw new Error("A função administrativa não confirmou a atualização do plano.");

      if (selectedUserId === user?.id) {
        window.dispatchEvent(new Event("user-plan-changed"));
      }

      // Recarrega os dados do banco para garantir sincronização
      await loadUsers();

      toast.success("Licença atualizada com sucesso!");
    } catch (err: unknown) {
      toast.error("Erro ao atualizar licença: " + (err instanceof Error ? err.message : "Erro inesperado."));
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleDeleteUser = async (userId: string) => {
    setDeletingUserId(userId);
    try {
      const { data, error } = await supabase.functions.invoke("admin-users", {
        body: { action: "delete_user", user_id: userId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success("Conta excluída com sucesso!");
      setDeleteModalUser(null);
      await loadUsers();
    } catch (err: any) {
      toast.error("Erro ao excluir conta: " + err.message);
    } finally {
      setDeletingUserId(null);
    }
  };

  const handleGenerateTemporaryPassword = async () => {
    if (!resetPasswordUser) return;
    setIsGeneratingTemporaryPassword(true);
    try {
      const { data, error } = await supabase.functions.invoke("admin-users", {
        body: { action: "set_temporary_password", user_id: resetPasswordUser.user_id },
      });
      if (error) {
        const response = (error as any).context as Response | undefined;
        const details = response ? await response.clone().json().catch(() => null) : null;
        const message = details?.error || details?.message || error.message;
        throw new Error(response?.status ? `HTTP ${response.status}: ${message}` : message);
      }
      if (data?.error) throw new Error(data.error);
      if (!data?.temporary_password) throw new Error("A função não retornou a senha temporária.");

      setTemporaryPasswordUser(resetPasswordUser);
      setTemporaryPassword(data.temporary_password);
      setResetPasswordUser(null);
      toast.success("Senha temporária criada. Copie e entregue ao usuário com segurança.");
    } catch (err: any) {
      toast.error(err.message || "Não foi possível gerar a senha temporária.");
    } finally {
      setIsGeneratingTemporaryPassword(false);
    }
  };

  const handleCopyTemporaryPassword = async () => {
    try {
      await navigator.clipboard.writeText(temporaryPassword);
      toast.success("Senha copiada.");
    } catch {
      toast.error("Não foi possível copiar automaticamente. Selecione a senha e copie manualmente.");
    }
  };

  if (isCheckingAdmin) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!isAdmin) {
    return <Navigate to="/dashboard" replace />;
  }

  // Melhoria na busca: Garante que null/undefined não quebrem o filtro
  const filteredUsers = users.filter((u) => {
    const searchLower = search.toLowerCase();
    const nameMatch = (u.name || "").toLowerCase().includes(searchLower);
    const emailMatch = (u.email || "").toLowerCase().includes(searchLower);
    return nameMatch || emailMatch;
  });

  const resolveExpiresAt = (u: UserInfo): Date | null => {
    const expiresFromSub = u.user_subscriptions?.[0]?.expires_at;
    const expiresFromDb = expiresFromSub ? new Date(expiresFromSub) : (u.current_expires_at ? new Date(u.current_expires_at) : null);
    if (!expiresFromDb || Number.isNaN(expiresFromDb.getTime())) {
      return null;
    }

    return expiresFromDb;
  };

  const getExpirationMeta = (u: UserInfo) => {
    const expiresAt = resolveExpiresAt(u);
    const isPaidPlan = ["pro", "premium"].includes((u.current_plan_type || "").toLowerCase());

    if (!expiresAt) {
      if (isPaidPlan) {
        return {
          label: "Vence em: pendente de sincronização",
          className: "text-amber-600 font-medium",
          sortValue: Number.MAX_SAFE_INTEGER,
        };
      }

      return {
        label: "Vence em: Sem assinatura ativa",
        className: "text-muted-foreground",
        sortValue: Number.MAX_SAFE_INTEGER,
      };
    }

    const now = new Date();
    const startNow = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startExpiry = new Date(expiresAt.getFullYear(), expiresAt.getMonth(), expiresAt.getDate());
    const msDiff = startExpiry.getTime() - startNow.getTime();
    const dayDiff = Math.ceil(msDiff / (1000 * 60 * 60 * 24));

    if (dayDiff < 0) {
      return {
        label: `Vence em: ${format(expiresAt, "dd/MM/yyyy", { locale: ptBR })}`,
        className: "text-red-600 font-semibold",
        sortValue: expiresAt.getTime(),
      };
    }

    if (dayDiff <= 5) {
      return {
        label: `Vence em: ${format(expiresAt, "dd/MM/yyyy", { locale: ptBR })}`,
        className: "text-amber-600 font-semibold",
        sortValue: expiresAt.getTime(),
      };
    }

    return {
      label: `Vence em: ${format(expiresAt, "dd/MM/yyyy", { locale: ptBR })}`,
      className: "text-muted-foreground",
      sortValue: expiresAt.getTime(),
    };
  };

  const sortedUsers = [...filteredUsers].sort((a, b) => {
    if (userSort === "expires_soon") {
      const aSort = getExpirationMeta(a).sortValue;
      const bSort = getExpirationMeta(b).sortValue;
      if (aSort !== bSort) return aSort - bSort;
    }

    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
              <Shield className="w-6 h-6 text-primary" />
              Painel Administrativo
            </h1>
            <p className="text-muted-foreground">Controle de licenças, cupons, preços e pesquisas</p>
          </div>
        </div>

        <Tabs value={location.pathname} className="w-full" onValueChange={(v) => navigate(v)}>
          <TabsList className="grid w-full grid-cols-2 gap-1 bg-muted/50 p-1 sm:grid-cols-4">
            <TabsTrigger value="/admin" className="gap-2">
              <Shield className="w-4 h-4" /> Gestão de Licenças
            </TabsTrigger>
            <TabsTrigger value="/admin/coupons" className="gap-2">
              <Ticket className="w-4 h-4" /> Gestão de Cupons
            </TabsTrigger>
            <TabsTrigger value="/admin/prices" className="gap-2">
              <DollarSign className="w-4 h-4" /> Gestão de Preços
            </TabsTrigger>
            <TabsTrigger value="/admin/csat" className="gap-2">
              <Info className="w-4 h-4" /> Pesquisas CSAT
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="rounded-3xl border border-white/40 bg-white/70 shadow-2xl backdrop-blur-lg group cursor-pointer hover:bg-white/90 transition-all" onClick={() => navigate('/admin/coupons')}>
          <CardContent className="p-6 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="p-3 rounded-2xl bg-emerald-100 text-emerald-600">
                <Ticket className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-lg">Gerenciar Cupons</h3>
                <p className="text-sm text-muted-foreground">Crie códigos de desconto</p>
              </div>
            </div>
            <ArrowRight className="w-5 h-5 text-muted-foreground group-hover:translate-x-1 transition-transform" />
          </CardContent>
        </Card>

        <Card className="rounded-3xl border border-white/40 bg-white/70 shadow-2xl backdrop-blur-lg group">
          <CardContent className="p-6 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="p-3 rounded-2xl bg-blue-100 text-blue-600">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-lg">{users.length} Usuários</h3>
                <p className="text-sm text-muted-foreground">Total cadastrados</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Gestão de Licenças</CardTitle>
          <CardDescription>
            Defina plano (Básico/Pro/Premium) e período (mensal/anual). O vencimento será calculado automaticamente.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2 md:col-span-2">
            <Label>Usuário</Label>
            <Select value={selectedUserId} onValueChange={setSelectedUserId}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione um usuário" />
              </SelectTrigger>
              <SelectContent>
                {users.map((u) => (
                  <SelectItem key={u.user_id} value={u.user_id} disabled={u.has_auth_account === false}>
                    {(u.name || "Sem nome") + " — " + u.email + (u.has_auth_account === false ? " (sem conta de acesso)" : "")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Plano</Label>
            <Select value={selectedPlanId} onValueChange={setSelectedPlanId}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione o plano" />
              </SelectTrigger>
              <SelectContent>
                {licensePlans.map((plan) => (
                  <SelectItem key={plan.id} value={plan.id}>
                    {(() => {
                      const normalized = (plan.plan_type || "").toLowerCase();
                      if (normalized === "free" || normalized === "basic") return "Básico";
                      if (normalized === "pro") return "Pro";
                      if (normalized === "premium") return "Premium";
                      return plan.name;
                    })()}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Período</Label>
            <Select value={selectedBillingCycle} onValueChange={(value) => setSelectedBillingCycle(value as "monthly" | "yearly")}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione o período" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="monthly">Mensal</SelectItem>
                <SelectItem value="yearly">Anual</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Início da licença</Label>
            <Input type="date" value={selectedStartsAt} onChange={(e) => setSelectedStartsAt(e.target.value)} />
          </div>

          <div className="space-y-2">
            <Label>Próxima cobrança</Label>
            <Input
              readOnly
              value={(() => {
                if (!selectedStartsAt) return "";
                const base = new Date(`${selectedStartsAt}T00:00:00`);
                if (Number.isNaN(base.getTime())) return "";
                if (selectedBillingCycle === "yearly") {
                  base.setFullYear(base.getFullYear() + 1);
                } else {
                  base.setMonth(base.getMonth() + 1);
                }
                return format(base, "dd/MM/yyyy", { locale: ptBR });
              })()}
            />
          </div>

          <div className="md:col-span-2 rounded-3xl border border-white/40 bg-white/70 p-4 text-sm shadow-2xl backdrop-blur-lg">
            <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
              <div>
                <p className="font-medium">Cliente selecionado</p>
                <p className="text-muted-foreground">
                  {selectedUser ? `${selectedUser.name || "Sem nome"} • ${selectedUser.email}` : "Nenhum cliente selecionado"}
                </p>
                <p className="text-muted-foreground mt-1">
                  {selectedBillingCycle === "yearly" ? "Renovação Anual" : "Renovação Mensal"}
                </p>
              </div>

              <div className="rounded-2xl border border-white/40 bg-white/65 px-4 py-3 backdrop-blur-sm">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Conformidade (LGPD)</p>
                {selectedUser?.lgpd_accepted_at ? (
                  <>
                    <div className="mt-2 inline-flex items-center gap-2 rounded-full bg-violet-100/80 px-3 py-1 text-xs font-semibold text-violet-700">
                      <Check className="h-3.5 w-3.5" />
                      Status LGPD: Aceito
                    </div>
                    <p className="mt-2 text-xs text-violet-700">
                      Aceito em: {format(new Date(selectedUser.lgpd_accepted_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                    </p>
                  </>
                ) : (
                  <>
                    <div className="mt-2 inline-flex items-center gap-2 rounded-full bg-amber-100/80 px-3 py-1 text-xs font-semibold text-amber-700">
                      <Shield className="h-3.5 w-3.5" />
                      Status LGPD: Pendente
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">Aguardando aceite de termos.</p>
                  </>
                )}
              </div>
            </div>

            <div className="mt-4 flex justify-end">
              <Button onClick={handleSaveSubscription} disabled={updatingUserId === selectedUserId || !selectedUserId || selectedUserId === "" || !selectedPlanId}>
                {updatingUserId === selectedUserId ? <Loader2 className="w-4 h-4 animate-spin" /> : "Salvar"}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="w-5 h-5 text-primary" />
            Usuários Cadastrados ({users.length})
          </CardTitle>
          <CardDescription>Visualize planos, ciclo e vencimento</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-[1fr_260px]">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por nome ou e-mail..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10"
              />
            </div>

            <Select value={userSort} onValueChange={(value) => setUserSort(value as "recent" | "expires_soon")}>
              <SelectTrigger>
                <SelectValue placeholder="Ordenação" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="recent">Mais recentes</SelectItem>
                <SelectItem value="expires_soon">Vencimentos mais próximos</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : sortedUsers.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">Nenhum usuário encontrado</p>
          ) : (
            <div className="space-y-3">
              {sortedUsers.map((u) => (
                <div key={u.user_id} className="group relative flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border bg-card/50 hover:bg-card hover:shadow-md transition-all cursor-pointer" onClick={() => handleOpenDetails(u)}>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-medium truncate">{u.name || "Sem nome"}</p>
                      {u.is_admin && (
                        <Badge variant="outline" className="text-xs border-primary text-primary">
                          <Crown className="w-3 h-3 mr-1" />
                          Admin
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground truncate">{u.email}</p>
                    {u.has_auth_account === false && (
                      <Badge variant="outline" className="mt-1 text-amber-700 border-amber-300 bg-amber-50">
                        Perfil sem conta de acesso
                      </Badge>
                    )}
                    <div className="mt-2 flex flex-wrap gap-4 text-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="text-muted-foreground font-medium">Membro desde:</span>
                      <span className="text-foreground">{format(new Date(u.created_at), "dd/MM/yyyy")}</span>
                    </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-muted-foreground font-medium">LGPD:</span>
                        {u.lgpd_accepted_at ? (
                          <div className="flex items-center gap-1 text-primary font-semibold">
                            <Check className="h-3.5 w-3.5" />
                            {format(new Date(u.lgpd_accepted_at), "dd/MM/yyyy HH:mm")}
                          </div>
                        ) : (
                          <Badge variant="secondary" className="bg-slate-100 text-slate-500 border-0">Pendente</Badge>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 sm:min-w-[120px] justify-end" onClick={e => e.stopPropagation()}>
                    <div className="text-right text-xs text-muted-foreground min-w-[170px]">
                      <p>
                        {u.current_plan_name || "Gratuito"} {u.current_billing_cycle === "yearly" ? "Anual" : u.current_billing_cycle === "monthly" ? "Mensal" : "-"}
                      </p>
                      <p className={getExpirationMeta(u).className}>
                        {getExpirationMeta(u).label}
                      </p>
                    </div>
                    {u.user_id !== user?.id && (
                      <>
                        <Button
                          variant="ghost"
                          size="icon"
                          title={u.has_auth_account === false ? "Criar acesso e gerar senha temporária" : "Gerar senha temporária"}
                          aria-label={`${u.has_auth_account === false ? "Criar acesso e gerar" : "Gerar"} senha temporária para ${u.email}`}
                          className="shrink-0 text-primary hover:bg-primary/10"
                          onClick={() => setResetPasswordUser(u)}
                          disabled={isGeneratingTemporaryPassword}
                        >
                          <KeyRound className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-destructive hover:bg-destructive/10 shrink-0"
                          onClick={() => setDeleteModalUser(u)}
                          disabled={deletingUserId === u.user_id}
                        >
                          {deletingUserId === u.user_id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Trash2 className="w-4 h-4" />
                          )}
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal de Detalhes do Usuário */}
      <Dialog open={!!userDetails} onOpenChange={(open) => !open && setSelectedUserDetails(null)}>
        <DialogContent className="max-w-lg rounded-3xl border border-white/40 bg-white/80 shadow-2xl backdrop-blur-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Info className="h-5 w-5 text-primary" />
              Detalhes do Cliente
            </DialogTitle>
            <DialogDescription>Dados completos de conformidade e faturamento.</DialogDescription>
          </DialogHeader>
          
          {isFetchingDetails ? (
            <div className="flex justify-center py-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
          ) : userDetails && (
            <div className="space-y-6 pt-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground uppercase">Nome</Label>
                  <p className="font-semibold flex items-center gap-2"><Users className="h-4 w-4 text-slate-400" /> {userDetails.name}</p>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground uppercase">Email</Label>
                  <p className="font-semibold flex items-center gap-2"><Mail className="h-4 w-4 text-slate-400" /> {userDetails.email}</p>
                </div>
              </div>

              <div className="rounded-2xl bg-white/50 p-5 border border-white/60 space-y-4">
                <h4 className="text-sm font-bold flex items-center gap-2 border-b pb-2">
                  <Shield className="h-4 w-4 text-primary" /> Conformidade e Assinatura
                </h4>
                
                <div className="space-y-3 text-sm">
                  {/* ... outros campos de status ... */}
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground">Status LGPD:</span>
                    <div className="flex items-center gap-1.5">
                      {userDetails.lgpd_accepted_at && <Check className="h-4 w-4 text-primary" />}
                      <Badge variant={userDetails.lgpd_accepted_at ? "default" : "secondary"}>
                        {userDetails.lgpd_accepted_at ? "Aceito" : "Pendente"}
                      </Badge>
                    </div>
                  </div>

                  {userDetails.lgpd_accepted_at && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Aceito em:</span>
                      <span className="font-medium">{format(new Date(userDetails.lgpd_accepted_at), "dd/MM/yyyy HH:mm")}</span>
                    </div>
                  )}

                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Data da Assinatura:</span>
                    {(() => {
                      const subs = Array.isArray(userDetails.user_subscriptions) ? userDetails.user_subscriptions : [];
                      const sub = subs[0];
                      return (
                        <span className={cn("font-medium", !sub && "text-slate-400")}>
                          {sub?.created_at ? format(new Date(sub.created_at), "dd/MM/yyyy") : "Nenhuma assinatura ativa"}
                        </span>
                      );
                    })()}
                  </div>

                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Data da Renovação:</span>
                    {(() => {
                      const subs = Array.isArray(userDetails.user_subscriptions) ? userDetails.user_subscriptions : [];
                      const sub = subs[0];
                      return (
                        <span className={cn("font-bold", !sub ? "text-slate-400 font-medium" : "text-foreground")}>
                          {sub?.expires_at ? format(new Date(sub.expires_at), "dd/MM/yyyy") : "Nenhuma assinatura ativa"}
                        </span>
                      );
                    })()}
                  </div>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleteModalUser)} onOpenChange={(open) => !open && setDeleteModalUser(null)}>
        <AlertDialogContent className="rounded-3xl border border-white/40 bg-white/80 shadow-2xl shadow-violet-500/20 backdrop-blur-lg">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-foreground">
              <AlertTriangle className="h-5 w-5 text-red-500" />
              Excluir Conta de Usuário?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação é permanente e removerá todos os dados de <strong>{deleteModalUser?.name || deleteModalUser?.email}</strong>.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={Boolean(deletingUserId)}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteModalUser && handleDeleteUser(deleteModalUser.user_id)}
              disabled={!deleteModalUser || Boolean(deletingUserId)}
              className="bg-gradient-to-r from-fuchsia-500 via-violet-500 to-cyan-500 text-white shadow-lg shadow-violet-500/35 hover:brightness-110"
            >
              {deletingUserId ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

          <AlertDialog open={Boolean(resetPasswordUser)} onOpenChange={(open) => !open && !isGeneratingTemporaryPassword && setResetPasswordUser(null)}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle className="flex items-center gap-2">
                  <KeyRound className="h-5 w-5 text-primary" />
                  {resetPasswordUser?.has_auth_account === false ? "Criar acesso para este usuário?" : "Gerar senha temporária?"}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {resetPasswordUser?.has_auth_account === false
                    ? <>Será criada uma conta de acesso com o UUID já associado aos dados de <strong>{resetPasswordUser?.email}</strong>, preservando a propriedade dos registros, e uma senha temporária aleatória. Na primeira entrada, a pessoa terá de definir uma senha definitiva.</>
                    : <>Será criada uma senha aleatória de uso temporário para <strong>{resetPasswordUser?.email}</strong>. Na próxima entrada, a pessoa terá de definir uma senha definitiva antes de acessar o sistema.</>}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={isGeneratingTemporaryPassword}>Cancelar</AlertDialogCancel>
                <AlertDialogAction onClick={(event) => { event.preventDefault(); void handleGenerateTemporaryPassword(); }} disabled={isGeneratingTemporaryPassword}>
                  {isGeneratingTemporaryPassword ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  {resetPasswordUser?.has_auth_account === false ? "Criar acesso" : "Gerar senha"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <Dialog
            open={Boolean(temporaryPassword)}
            onOpenChange={(open) => {
              if (!open) {
                setTemporaryPassword("");
                setTemporaryPasswordUser(null);
              }
            }}
          >
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Senha provisória criada</DialogTitle>
                <DialogDescription>
                  Entregue esta senha somente a {temporaryPasswordUser?.email}. Ela será exibida apenas agora; o usuário deverá substituí-la no primeiro acesso.
                </DialogDescription>
              </DialogHeader>
              <div className="flex gap-2">
                <Input value={temporaryPassword} readOnly aria-label="Senha temporária" className="font-mono" />
                <Button type="button" variant="outline" size="icon" onClick={handleCopyTemporaryPassword} aria-label="Copiar senha temporária">
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
              <DialogFooter>
                <Button type="button" onClick={() => {
                  setTemporaryPassword("");
                  setTemporaryPasswordUser(null);
                }}>
                  Fechar
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
    </div>
  );
}
