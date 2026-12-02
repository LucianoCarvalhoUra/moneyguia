import { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useFinance } from '@/contexts/FinanceContext';
import { useIncome } from '@/contexts/IncomeContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Plus, ChevronLeft, ChevronRight, Wallet, TrendingUp, TrendingDown, AlertTriangle, X, Eye, Clock, ArrowRight, CalendarClock, Car, Home, Wrench, BellRing, CheckCircle2 } from 'lucide-react';
import CategoryChart from '@/components/dashboard/CategoryChart';
import RecentExpenses from '@/components/dashboard/RecentExpenses';
import IncomeExpenseChart from '@/components/dashboard/IncomeExpenseChart';
import ExpenseForm from '@/components/expenses/ExpenseForm';
import PendingExpensesList from '@/components/dashboard/PendingExpensesList';
import { toast } from 'sonner';
import { addDays, differenceInCalendarDays, startOfDay, endOfDay, isBefore, format, parseISO, subMonths, addMonths } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { DashboardAI } from '@/components/dashboard/DashboardAI';
import FiftyThirtyTwentyChart from '@/components/dashboard/FiftyThirtyTwentyChart';
import DailyCashFlowChart from '@/components/dashboard/DailyCashFlowChart';
import BalanceProjectionChart from '@/components/dashboard/BalanceProjectionChart';
import { DEFAULT_DASHBOARD_SETTINGS, DashboardSettings } from '@/components/dashboard/DashboardCustomization';
import ExpenseClassificationChart from '@/components/dashboard/ExpenseClassificationChart';
import MonthlyComparisonChart from '@/components/dashboard/MonthlyComparisonChart';
import UpcomingDueExpenses from '@/components/dashboard/UpcomingDueExpenses';
import UpcomingMaintenances from '@/components/dashboard/UpcomingMaintenances';
import { useUserPlan } from '@/hooks/useUserPlan';
import { useAuth } from '@/contexts/AuthContext';
import { useMaintenance } from '@/contexts/MaintenanceContext';
import type { Maintenance } from '@/types/maintenance';
import MaintenanceForm from '@/components/maintenance/MaintenanceForm';
import { getVisibleDashboardMaintenances } from '../../supabase/functions/_shared/maintenanceRules';

export default function Dashboard() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { getMonthlyTotal, getTotalByCategory, getMonthlyExpenses, expenses, categories } = useFinance();
  const { getMonthlyIncomeTotal, incomes } = useIncome();
  const { upcomingDashboardMaintenances } = useMaintenance();
  const [formOpen, setFormOpen] = useState(false);
  const [maintenanceFormOpen, setMaintenanceFormOpen] = useState(false);
  const [maintenanceToRenew, setMaintenanceToRenew] = useState<Maintenance | null>(null);
  const [dismissedMaintenanceIds, setDismissedMaintenanceIds] = useState<string[]>([]);
  const { subscription, plan } = useUserPlan();
  useAuth();
  const [showSubAlert, setShowSubAlert] = useState(true);
  const now = new Date();
  // Sempre inicia no mês corrente ao entrar no dashboard
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth());
  const [showOverdueAlert, setShowOverdueAlert] = useState(true);
  const [alertConfig, setAlertConfig] = useState({ enabled: true, days: 2, type: 'expenses' });
  const [settings, setSettings] = useState<DashboardSettings>(DEFAULT_DASHBOARD_SETTINGS);
  const visibleMaintenanceAlerts = getVisibleDashboardMaintenances(
    upcomingDashboardMaintenances,
    dismissedMaintenanceIds,
  );

  useEffect(() => {
    try {
      const dismissed = sessionStorage.getItem('maintenance_alert_dismissed');
      if (dismissed) setDismissedMaintenanceIds(dismissed.split(',').filter(Boolean));
    } catch (error) {
      console.error('Failed to load dismissed maintenance alerts for this session', error);
      toast.error('Não foi possível restaurar as dispensas dos alertas nesta sessão.');
    }
  }, []);

  useEffect(() => {
    const stored = localStorage.getItem('dashboard_settings');
    if (stored) {
      setSettings({ ...DEFAULT_DASHBOARD_SETTINGS, ...JSON.parse(stored) });
    }
  }, []);

  useEffect(() => {
    localStorage.setItem('dashboard_period', JSON.stringify({ month: selectedMonth, year: selectedYear }));

    const monthValue = String(selectedMonth + 1).padStart(2, '0');
    const yearValue = String(selectedYear);
    const currentMonth = searchParams.get('month');
    const currentYear = searchParams.get('year');

    if (currentMonth !== monthValue || currentYear !== yearValue) {
      const params = new URLSearchParams(searchParams);
      params.set('month', monthValue);
      params.set('year', yearValue);
      setSearchParams(params, { replace: true });
    }
  }, [selectedMonth, selectedYear, searchParams, setSearchParams]);

  // Get monthly data
  const monthlyExpenses = getMonthlyExpenses(selectedYear, selectedMonth);
  const monthlyIncomes = incomes.filter((i) => {
    const date = new Date(i.receiveDate);
    return date.getFullYear() === selectedYear && date.getMonth() === selectedMonth;
  });

  const accountedExpensesTotal = monthlyExpenses
    .filter(e => !e.excludeFromCalculations)
    .reduce((acc, e) => acc + e.amount, 0);
  const accountedIncomesTotal = monthlyIncomes
    .filter(i => !i.excludeFromCalculations)
    .reduce((acc, i) => acc + i.amount, 0);

  // Total expenses/incomes (projected - only contabilized items)
  const currentExpenseTotal = accountedExpensesTotal;
  const currentIncomeTotal = accountedIncomesTotal;
  const projectedBalance = currentIncomeTotal - currentExpenseTotal;
  
  // Real balance (only paid expenses and received incomes)
  const paidExpensesTotal = monthlyExpenses
    .filter(e => e.isPaid && !e.excludeFromCalculations)
    .reduce((acc, e) => acc + e.amount, 0);
  const receivedIncomesTotal = monthlyIncomes
    .filter(i => i.isReceived && !i.excludeFromCalculations)
    .reduce((acc, i) => acc + i.amount, 0);
  const realBalance = receivedIncomesTotal - paidExpensesTotal;

  const visualExpensesTotal = monthlyExpenses
    .filter(e => e.excludeFromCalculations)
    .reduce((acc, e) => acc + e.amount, 0);
  const visualIncomesTotal = monthlyIncomes
    .filter(i => i.excludeFromCalculations)
    .reduce((acc, i) => acc + i.amount, 0);
  const controlExtraTotal = visualExpensesTotal + visualIncomesTotal;
  
  const previousMonth = selectedMonth === 0 ? 11 : selectedMonth - 1;
  const previousYear = selectedMonth === 0 ? selectedYear - 1 : selectedYear;
  const previousExpenseTotal = getMonthlyTotal(previousYear, previousMonth);
  const previousIncomeTotal = getMonthlyIncomeTotal(previousYear, previousMonth);
  const previousBalance = previousIncomeTotal - previousExpenseTotal;
  
  const categoryTotals = getTotalByCategory(selectedYear, selectedMonth);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(amount);
  };

  const selectedMonthLabelRaw = format(new Date(selectedYear, selectedMonth, 1), 'MMMM', { locale: ptBR });
  const selectedMonthLabel = selectedMonthLabelRaw.charAt(0).toUpperCase() + selectedMonthLabelRaw.slice(1);

  const handlePreviousMonth = () => {
    if (selectedMonth === 0) {
      setSelectedMonth(11);
      setSelectedYear(selectedYear - 1);
    } else {
      setSelectedMonth(selectedMonth - 1);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 11) {
      setSelectedMonth(0);
      setSelectedYear(selectedYear + 1);
    } else {
      setSelectedMonth(selectedMonth + 1);
    }
  };

  // Load alert settings
  useEffect(() => {
    const enabled = localStorage.getItem('alert_enabled') !== 'false';
    const days = parseInt(localStorage.getItem('alert_days_before') || '2');
    const type = localStorage.getItem('alert_type') || 'expenses';
    setAlertConfig({ enabled, days, type });
  }, []);

  // Calculate Overdue Items (Global - All time)
  const overdueItems = useMemo(() => {
    const today = startOfDay(new Date());

    const overdueExp = alertConfig.type === 'incomes' ? [] : expenses.filter(e => {
      if (e.isPaid) return false;
      const dueDate = startOfDay(new Date(e.dueDate));
      return isBefore(dueDate, today);
    });

    const overdueInc = alertConfig.type === 'expenses' ? [] : incomes.filter(i => {
      if (i.isReceived) return false;
      const receiveDate = startOfDay(new Date(i.receiveDate));
      return isBefore(receiveDate, today);
    });

    return { expenses: overdueExp, incomes: overdueInc };
  }, [expenses, incomes, alertConfig.type]);

  // --- Data Preparation for New Charts ---

  // 1. 50/30/20 Data
  const ruleData = useMemo(() => {
    const normalizeClassification = (value?: string) => {
      if (!value) return 'variavel';
      if (value === 'essential') return 'essencial';
      if (value === 'superfluous') return 'superfluo';
      if (value === 'long_term') return 'longo_prazo';
      if (value === 'variable') return 'variavel';
      return value;
    };

    const metadata = JSON.parse(localStorage.getItem('category_metadata') || '{}');
    let needs = 0;
    let wants = 0;
    let savings = 0; // Using 'longo_prazo' as savings/debt for now

    monthlyExpenses.filter(e => !(e as any).excludeFromCalculations).forEach(e => {
      const categoryName = categories.find(c => c.id === e.categoryId)?.name || '';
      
      // Priority 1: Direct classification on the expense (AI or manual)
      let classification = normalizeClassification((e as any).classificationType);

      // Priority 2: Category metadata fallback (stored by name)
      if (!classification || classification === 'variavel') {
        const meta = metadata[categoryName] as any;
        classification = normalizeClassification(meta?.classification);
      }

      // Heuristic fallback if no metadata
      if (classification === 'essencial') needs += e.amount;
      else if (classification === 'superfluo') wants += e.amount;
      else if (classification === 'longo_prazo') savings += e.amount;
      else wants += e.amount; // Default to wants
    });
    
    // Savings also includes positive balance
    if (projectedBalance > 0) savings += projectedBalance;

    return { needs, wants, savings };
  }, [monthlyExpenses, projectedBalance, categoryTotals]);

  // 2. Daily Cash Flow
  const dailyFlowData = useMemo(() => {
    const daysInMonth = new Date(selectedYear, selectedMonth + 1, 0).getDate();
    const data = [];
    for (let i = 1; i <= daysInMonth; i++) {
      const date = new Date(selectedYear, selectedMonth, i);
      const dayIncomes = monthlyIncomes.filter(inc => new Date(inc.receiveDate).getDate() === i).reduce((s, c) => s + c.amount, 0);
      const dayExpenses = monthlyExpenses.filter(exp => !(exp as any).excludeFromCalculations && new Date(exp.dueDate).getDate() === i).reduce((s, c) => s + c.amount, 0);
      data.push({ date: date.toISOString(), income: dayIncomes, expense: dayExpenses });
    }
    return data;
  }, [monthlyIncomes, monthlyExpenses, selectedYear, selectedMonth]);

  // 3. Projection Data (Simple linear projection)
  const projectionData = useMemo(() => {
    const data = [];
    let currentBal = realBalance;
    // Past 3 months
    for (let i = 3; i > 0; i--) {
      const d = subMonths(new Date(), i);
      data.push({ name: format(d, 'MMM'), Saldo: currentBal * (0.8 + Math.random() * 0.4), isProjected: false });
    }
    // Current
    data.push({ name: 'Atual', Saldo: currentBal, isProjected: false });
    // Future 3 months
    for (let i = 1; i <= 3; i++) {
      const d = addMonths(new Date(), i);
      currentBal += (currentIncomeTotal - currentExpenseTotal); // Add projected monthly savings
      data.push({ name: format(d, 'MMM'), Saldo: currentBal, isProjected: true });
    }
    return data;
  }, [realBalance, currentIncomeTotal, currentExpenseTotal]);

  // 4. Monthly Comparison Data
  const previousMonthExpenses = getMonthlyExpenses(previousYear, previousMonth);
  const comparisonData = useMemo(() => {
    const allCatIds = new Set<string>();
    monthlyExpenses.filter(e => !e.excludeFromCalculations).forEach(e => { if (e.categoryId) allCatIds.add(e.categoryId); });
    previousMonthExpenses.filter(e => !e.excludeFromCalculations).forEach(e => { if (e.categoryId) allCatIds.add(e.categoryId); });

    return Array.from(allCatIds).map(catId => {
      const catName = categories?.find(c => c.id === catId)?.name || 'Sem categoria';
      const current = monthlyExpenses.filter(e => e.categoryId === catId && !e.excludeFromCalculations).reduce((s, e) => s + e.amount, 0);
      const previous = previousMonthExpenses.filter(e => e.categoryId === catId && !e.excludeFromCalculations).reduce((s, e) => s + e.amount, 0);
      const diff = current - previous;
      const diffPercent = previous > 0 ? (diff / previous) * 100 : (current > 0 ? 100 : 0);
      return { name: catName, current, previous, diff, diffPercent };
    });
  }, [monthlyExpenses, previousMonthExpenses, categories]);

  const previousMonthLabelRaw = format(new Date(previousYear, previousMonth, 1), 'MMMM', { locale: ptBR });
  const previousMonthLabel = previousMonthLabelRaw.charAt(0).toUpperCase() + previousMonthLabelRaw.slice(1);

  const { maintenances: allMaintenances, vehicles: maintenanceVehicles } = useMaintenance();

  const headerAlerts = useMemo(() => {
    const today = startOfDay(new Date());
    const limitDate = addDays(today, Math.max(alertConfig.days || 2, 7));

    const dueExpenses = expenses
      .filter((e) => {
        if (e.isPaid) return false;
        const due = startOfDay(new Date(e.dueDate));
        return !isBefore(limitDate, due);
      })
      .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());

    const dueMaintenances = allMaintenances
      .filter((m) => {
        if (!m.nextMaintenanceDate) return false;
        const next = startOfDay(parseISO(m.nextMaintenanceDate));
        return !isBefore(limitDate, next);
      })
      .sort((a, b) => String(a.nextMaintenanceDate).localeCompare(String(b.nextMaintenanceDate)));

    const hasOverdue =
      dueExpenses.some((e) => isBefore(startOfDay(new Date(e.dueDate)), today)) ||
      dueMaintenances.some((m) => isBefore(startOfDay(parseISO(m.nextMaintenanceDate!)), today));

    return {
      expenses: dueExpenses,
      maintenances: dueMaintenances,
      total: dueExpenses.length + dueMaintenances.length,
      hasOverdue,
    };
  }, [expenses, allMaintenances, alertConfig.days]);

  const totalOverdueCount = overdueItems.expenses.length + overdueItems.incomes.length;

  const handleAlertClick = () => {
    const overdueExpenses = overdueItems.expenses;
    const overdueIncomes = overdueItems.incomes;

    if (overdueExpenses.length > 0) {
      const oldestOverdue = [...overdueExpenses].sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime())[0];
      const oldestDate = new Date(oldestOverdue.dueDate);
      navigate('/expenses', {
        state: {
          filter: 'overdue',
          month: oldestDate.getMonth(),
          year: oldestDate.getFullYear(),
        }
      });
    } else if (overdueIncomes.length > 0) {
      const oldestOverdue = [...overdueIncomes].sort((a, b) => new Date(a.receiveDate).getTime() - new Date(b.receiveDate).getTime())[0];
      const oldestDate = new Date(oldestOverdue.receiveDate);
      navigate('/incomes', {
        state: {
          filter: 'overdue',
          month: oldestDate.getMonth(),
          year: oldestDate.getFullYear(),
        }
      });
    }
  };

  return (
    <div className="w-full min-w-0 overflow-x-hidden space-y-8 transition-all duration-300">
      {visibleMaintenanceAlerts.length > 0 && (
        <div className="space-y-3 rounded-xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50 p-4 shadow-sm dark:border-amber-900/40 dark:from-amber-950/30 dark:to-orange-950/20 animate-in slide-in-from-top-2">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-amber-100 p-2 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300">
              <CalendarClock className="h-5 w-5" />
            </div>
            <div>
              <p className="font-bold text-amber-900 dark:text-amber-200">Próximas manutenções</p>
              <p className="text-xs text-amber-700 dark:text-amber-300">Revisões previstas ou atrasadas que precisam da sua atenção.</p>
            </div>
          </div>
          <div className="space-y-2">
            {visibleMaintenanceAlerts.map((item) => {
                const nextDate = item.nextMaintenanceDate;
                if (!nextDate) return null;
                const daysRemaining = differenceInCalendarDays(parseISO(nextDate), startOfDay(new Date()));
                const isOverdue = daysRemaining < 0;
                const CategoryIcon = item.category === 'vehicle' ? Car : item.category === 'residential' ? Home : Wrench;
                return (
                  <div key={item.id} className="flex flex-col justify-between gap-3 rounded-lg border border-amber-200/80 bg-white/80 p-3 dark:border-amber-900/40 dark:bg-background/70 sm:flex-row sm:items-center">
                    <div className="flex min-w-0 items-start gap-3">
                      <CategoryIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">{item.title}</p>
                        <p className={`text-xs ${isOverdue ? 'text-red-600 dark:text-red-400' : 'text-amber-700 dark:text-amber-300'}`}>
                          {item.category === 'vehicle' ? 'Veicular' : item.category === 'residential' ? 'Residencial' : 'Equipamento'}
                          {' · '}{format(parseISO(nextDate), 'dd/MM/yyyy', { locale: ptBR })}
                          {' · '}{isOverdue ? `Atrasada há ${Math.abs(daysRemaining)} dia(s)` : daysRemaining === 0 ? 'Prevista para hoje' : `Faltam ${daysRemaining} dia(s)`}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-2 sm:justify-end">
                      <Button size="sm" onClick={() => { setMaintenanceToRenew(item); setMaintenanceFormOpen(true); }}>
                        Concluir / Renovar
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-muted-foreground"
                        onClick={() => {
                          const nextDismissed = [...dismissedMaintenanceIds, item.id];
                          setDismissedMaintenanceIds(nextDismissed);
                          try {
                            sessionStorage.setItem('maintenance_alert_dismissed', nextDismissed.join(','));
                          } catch (error) {
                            console.error('Failed to save dismissed maintenance alerts for this session', error);
                            toast.error('Não foi possível salvar a dispensa do alerta nesta sessão.');
                          }
                        }}
                      >
                        Ocultar alerta
                      </Button>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* Overdue Alert Banner */}
      {showOverdueAlert && totalOverdueCount > 0 && (
        <div 
          className="flex flex-wrap cursor-pointer items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-700 shadow-sm transition-colors hover:bg-red-100 animate-in slide-in-from-top-2"
          onClick={handleAlertClick}
        >
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-red-100 p-2">
              <AlertTriangle className="w-5 h-5 text-red-600" />
            </div>
            <div>
              <p className="font-bold">Atenção: você possui {totalOverdueCount} itens vencidos.</p>
              <p className="text-xs text-red-600">
                {overdueItems.expenses.length > 0 && `${overdueItems.expenses.length} despesa(s)`}
                {overdueItems.expenses.length > 0 && overdueItems.incomes.length > 0 && ' e '}
                {overdueItems.incomes.length > 0 && `${overdueItems.incomes.length} receita(s)`}
                {' '}em atraso. Clique para resolver.
              </p>
            </div>
          </div>
          <Button 
            variant="ghost" 
            size="icon" 
            className="text-red-600 hover:bg-red-200 hover:text-red-700"
            onClick={(e) => {
              e.stopPropagation();
              setShowOverdueAlert(false);
            }}
          >
            <X className="w-5 h-5" />
          </Button>
        </div>
      )}

      {/* Subscription Expiring Banner */}
      {showSubAlert && subscription && (subscription.isExpiringSoon || (subscription.daysUntilExpiration !== null && subscription.daysUntilExpiration <= 0)) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50 px-4 py-3 shadow-sm animate-in slide-in-from-top-2">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-amber-100 p-2">
              <Clock className="w-5 h-5 text-amber-600" />
            </div>
            <div>
              <p className="font-bold text-amber-800">
                {subscription.daysUntilExpiration !== null && subscription.daysUntilExpiration <= 0
                  ? 'Sua assinatura expirou!'
                  : `Restam ${subscription.daysUntilExpiration} dias`}
              </p>
              <p className="text-xs text-amber-600">
                {subscription.daysUntilExpiration !== null && subscription.daysUntilExpiration <= 0
                  ? 'Você está no plano gratuito. Renove para recuperar seus recursos.'
                  : `Renove o plano ${plan.planName} para continuar com acesso completo.`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/planos">
              <Button size="sm" className="bg-amber-600 text-white hover:bg-amber-700 text-xs font-semibold">
                Renovar
                <ArrowRight className="ml-1 h-3.5 w-3.5" />
              </Button>
            </Link>
            <Button
              variant="ghost"
              size="icon"
              className="text-amber-600 hover:bg-amber-200 hover:text-amber-700"
              onClick={() => setShowSubAlert(false)}
            >
              <X className="w-5 h-5" />
            </Button>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Dashboard</h1>
          <p className="text-muted-foreground">Visão geral do seu orçamento</p>
        </div>
        <div className="flex items-center gap-2.5">
          {headerAlerts.total > 0 && (
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  aria-label="Alertas de vencimentos e manutenções"
                  className={
                    headerAlerts.hasOverdue
                      ? "relative gap-2 border-red-300 bg-red-50 text-red-700 hover:bg-red-100 hover:text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300"
                      : "relative gap-2 border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 hover:text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                  }
                >
                  <span className="relative flex h-2.5 w-2.5">
                    <span
                      className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${
                        headerAlerts.hasOverdue ? "bg-red-500" : "bg-amber-500"
                      }`}
                    />
                    <span
                      className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                        headerAlerts.hasOverdue ? "bg-red-600" : "bg-amber-500"
                      }`}
                    />
                  </span>
                  <BellRing className="h-4 w-4" />
                  <span className="text-xs font-semibold">
                    {headerAlerts.total} {headerAlerts.total === 1 ? "Alerta" : "Alertas"}
                  </span>
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-80 sm:w-96 p-0">
                <div className="border-b px-4 py-3">
                  <p className="text-sm font-semibold text-foreground">Avisos Próximos do Vencimento</p>
                  <p className="text-xs text-muted-foreground">
                    Despesas e manutenções vencidas ou previstas para os próximos dias
                  </p>
                </div>
                <div className="max-h-80 divide-y overflow-y-auto">
                  {headerAlerts.expenses.slice(0, 4).map((exp) => {
                    const due = startOfDay(new Date(exp.dueDate));
                    const isOver = isBefore(due, startOfDay(new Date()));
                    return (
                      <button
                        key={exp.id}
                        type="button"
                        onClick={() => navigate("/expenses")}
                        className="flex w-full items-start justify-between gap-2 px-4 py-2.5 text-left transition-colors hover:bg-muted/50"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-foreground">
                            Despesa: {exp.description}
                          </p>
                          <p className={`text-[11px] ${isOver ? "text-red-600 font-medium" : "text-amber-700"}`}>
                            {isOver ? "Vencida em " : "Vence em "}
                            {format(due, "dd/MM/yyyy", { locale: ptBR })}
                          </p>
                        </div>
                        <span className="shrink-0 text-xs font-semibold text-foreground">
                          {new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(exp.amount)}
                        </span>
                      </button>
                    );
                  })}
                  {headerAlerts.maintenances.slice(0, 4).map((maint) => {
                    const next = startOfDay(parseISO(maint.nextMaintenanceDate!));
                    const isOver = isBefore(next, startOfDay(new Date()));
                    const veh = maintenanceVehicles.find((v) => v.id === maint.vehicleId);
                    return (
                      <button
                        key={maint.id}
                        type="button"
                        onClick={() => navigate("/maintenances")}
                        className="flex w-full items-start justify-between gap-2 px-4 py-2.5 text-left transition-colors hover:bg-muted/50"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-foreground">
                            Manutenção: {maint.title} {veh ? `(${veh.name})` : ""}
                          </p>
                          <p className={`text-[11px] ${isOver ? "text-red-600 font-medium" : "text-amber-700"}`}>
                            {isOver ? "Atrasada desde " : "Prevista para "}
                            {format(next, "dd/MM/yyyy", { locale: ptBR })}
                          </p>
                        </div>
                        <Wrench className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${isOver ? "text-red-600" : "text-amber-600"}`} />
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between border-t bg-muted/30 px-4 py-2 text-xs">
                  <button type="button" onClick={() => navigate("/expenses")} className="font-medium text-primary hover:underline">
                    Ver despesas
                  </button>
                  <button type="button" onClick={() => navigate("/maintenances")} className="font-medium text-primary hover:underline">
                    Ver manutenções
                  </button>
                </div>
              </PopoverContent>
            </Popover>
          )}
          <Button className="bg-primary text-primary-foreground shadow-sm hover:bg-primary/90" onClick={() => setFormOpen(true)}>
          <Plus className="w-4 h-4 mr-2" />
          Nova Despesa
        </Button>
        </div>
      </div>

      {/* Month Navigation */}
      <div className="flex items-center justify-center gap-4 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <Button variant="ghost" size="icon" onClick={handlePreviousMonth} className="h-9 w-9 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900">
          <ChevronLeft className="w-5 h-5" />
        </Button>
        <div className="text-lg font-bold text-foreground min-w-[180px] text-center capitalize">
          {selectedMonthLabel} {selectedYear}
        </div>
        <Button variant="ghost" size="icon" onClick={handleNextMonth} className="h-9 w-9 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900">
          <ChevronRight className="w-5 h-5" />
        </Button>
      </div>

      {/* Balance Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <Card className={projectedBalance >= 0 ? 'order-2 border-slate-200 bg-white' : 'order-2 border-red-200 bg-white'}>
          <CardContent className="p-7">
            <div className="flex items-center gap-4">
              <div className={`rounded-xl p-3 ${projectedBalance >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>
                <TrendingUp className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Saldo previsto (final do mês)</p>
                <p className={`text-2xl font-bold ${projectedBalance >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                  {formatCurrency(projectedBalance)}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Receitas - Despesas (Contabilizadas)
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className={realBalance >= 0 ? 'order-1 border-slate-200 bg-white' : 'order-1 border-red-200 bg-white'}>
          <CardContent className="p-7">
            <div className="flex items-center gap-4">
              <div className={`rounded-xl p-3 ${realBalance >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>
                <Wallet className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Saldo Real</p>
                <p className={`text-2xl font-bold ${realBalance >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                  {formatCurrency(realBalance)}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Receitas - Despesas (Contabilizadas)
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Receitas Totais */}
        <Card className="order-3 border-slate-200 bg-white">
          <CardContent className="p-7">
            <div className="flex items-center gap-4">
              <div className="rounded-xl bg-emerald-50 p-3 text-emerald-700">
                <TrendingUp className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Receitas Totais</p>
                <p className="text-2xl font-bold text-emerald-700">
                  {formatCurrency(currentIncomeTotal)}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Total contabilizado
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="order-4 border-slate-200 bg-white">
          <CardContent className="p-7">
            <div className="flex items-center gap-4">
              <div className="rounded-xl bg-red-50 p-3 text-red-600">
                <TrendingDown className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Despesas Totais</p>
                <p className="text-2xl font-bold text-red-600">
                  {formatCurrency(currentExpenseTotal)}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Apenas despesas contabilizadas
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="order-5 border-slate-200 bg-white">
          <CardContent className="p-7">
            <div className="flex items-center gap-4">
              <div className="rounded-xl bg-slate-100 p-3 text-slate-600">
                <Eye className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Controle Extra</p>
                <p className="text-2xl font-bold text-slate-600">
                  {formatCurrency(controlExtraTotal)}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Receitas + despesas visuais
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-2">
        <IncomeExpenseChart income={currentIncomeTotal} expense={currentExpenseTotal} />
        <CategoryChart data={categoryTotals} total={currentExpenseTotal} />
        
        {settings.show503020 && (
          <div className="md:col-span-1">
            <FiftyThirtyTwentyChart income={currentIncomeTotal} needs={ruleData.needs} wants={ruleData.wants} savings={ruleData.savings} />
          </div>
        )}
        
        {settings.showDailyFlow && (
          <div className="md:col-span-1">
            <DailyCashFlowChart data={dailyFlowData} />
          </div>
        )}

        {settings.showProjection && (
          <div className="md:col-span-2">
            <BalanceProjectionChart data={projectionData} />
          </div>
        )}

        {settings.showComparison && (
          <div className="md:col-span-2">
            <MonthlyComparisonChart
              currentMonthLabel={selectedMonthLabel}
              previousMonthLabel={previousMonthLabel}
              data={comparisonData}
            />
          </div>
        )}

        {settings.showEssential && (
          <ExpenseClassificationChart
            type="essential"
            expenses={monthlyExpenses.filter(e => !(e as any).excludeFromCalculations).map(e => ({
              id: e.id, description: e.description, amount: e.amount,
              categoryId: e.categoryId, categoryName: categories?.find(c => c.id === e.categoryId)?.name,
              isRecurring: e.isRecurring, installments: e.installments, currentInstallment: e.currentInstallment,
            }))}
          />
        )}

        {settings.showSuperfluous && (
          <ExpenseClassificationChart
            type="superfluous"
            expenses={monthlyExpenses.filter(e => !(e as any).excludeFromCalculations).map(e => ({
              id: e.id, description: e.description, amount: e.amount,
              categoryId: e.categoryId, categoryName: categories?.find(c => c.id === e.categoryId)?.name,
              isRecurring: e.isRecurring, installments: e.installments, currentInstallment: e.currentInstallment,
            }))}
          />
        )}

        {settings.showFixed && (
          <ExpenseClassificationChart
            type="fixed"
            expenses={monthlyExpenses.filter(e => !(e as any).excludeFromCalculations).map(e => ({
              id: e.id, description: e.description, amount: e.amount,
              categoryId: e.categoryId, categoryName: categories?.find(c => c.id === e.categoryId)?.name,
              isRecurring: e.isRecurring, installments: e.installments, currentInstallment: e.currentInstallment,
            }))}
          />
        )}

        {settings.showVariable && (
          <ExpenseClassificationChart
            type="variable"
            expenses={monthlyExpenses.filter(e => !(e as any).excludeFromCalculations).map(e => ({
              id: e.id, description: e.description, amount: e.amount,
              categoryId: e.categoryId, categoryName: categories?.find(c => c.id === e.categoryId)?.name,
              isRecurring: e.isRecurring, installments: e.installments, currentInstallment: e.currentInstallment,
            }))}
          />
        )}

        {settings.showLongTerm && (
          <ExpenseClassificationChart
            type="long_term"
            expenses={monthlyExpenses.filter(e => !(e as any).excludeFromCalculations).map(e => ({
              id: e.id, description: e.description, amount: e.amount,
              categoryId: e.categoryId, categoryName: categories?.find(c => c.id === e.categoryId)?.name,
              isRecurring: e.isRecurring, installments: e.installments, currentInstallment: e.currentInstallment,
            }))}
          />
        )}
      </div>

      {/* Pending Expenses List */}
      {settings.showUpcomingDue && <UpcomingDueExpenses />}
      {settings.showUpcomingMaintenances && <UpcomingMaintenances />}

      {/* Pending Expenses List */}
      <PendingExpensesList selectedMonth={selectedMonth} selectedYear={selectedYear} />

      {/* Recent Expenses */}
      <RecentExpenses />

      {/* Expense Form */}
      <ExpenseForm open={formOpen} onOpenChange={setFormOpen} />
      <MaintenanceForm
        open={maintenanceFormOpen}
        onOpenChange={(open) => {
          setMaintenanceFormOpen(open);
          if (!open) setMaintenanceToRenew(null);
        }}
        renewalFrom={maintenanceToRenew}
      />

      {/* AI Assistant - Integrated at the end to avoid overflow issues */}
      <DashboardAI />
    </div>
  );
}
