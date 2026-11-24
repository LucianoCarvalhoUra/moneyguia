import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { isMaintenanceEmailDue, sendThenMarkNotified } from "../_shared/maintenanceRules.ts";

interface MaintenanceRow {
  id: string;
  user_id: string;
  title: string;
  reason: string;
  next_maintenance_date: string;
  notify_days_before: number;
  provider_name: string | null;
  company_name: string | null;
  provider_contact: string | null;
  total_cost: number;
}

interface NotificationSetting {
  user_id: string;
  is_enabled: boolean;
  email_enabled: boolean;
  notification_email: string | null;
}

const jsonHeaders = { "Content-Type": "application/json" };

function saoPauloToday(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((item) => item.type === type)?.value || "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function escapeHtml(value: string): string {
  const replacements: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };
  return value.replace(/[&<>"']/g, (character) => replacements[character] || character);
}

function formatDate(value: string): string {
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
}

function buildEmail(row: MaintenanceRow): string {
  const provider = [row.provider_name, row.company_name].filter(Boolean).map(escapeHtml).join(" · ") || "Não informado";
  const contact = row.provider_contact ? escapeHtml(row.provider_contact) : "Não informado";
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"></head>
<body style="font-family:Arial,sans-serif;line-height:1.6;color:#1f2937;max-width:620px;margin:0 auto;padding:24px">
  <div style="border-radius:12px;background:#eff6ff;padding:20px">
    <h2 style="margin:0 0 8px;color:#1d4ed8">Lembrete de manutenção · MoneyGuia</h2>
    <p style="margin:0">Uma manutenção está próxima ou já venceu.</p>
  </div>
  <table style="width:100%;border-collapse:collapse;margin:20px 0">
    <tr><th style="padding:8px;text-align:left">Item</th><td style="padding:8px">${escapeHtml(row.title)}</td></tr>
    <tr><th style="padding:8px;text-align:left">Motivo</th><td style="padding:8px">${escapeHtml(row.reason)}</td></tr>
    <tr><th style="padding:8px;text-align:left">Data prevista</th><td style="padding:8px">${formatDate(row.next_maintenance_date)}</td></tr>
    <tr><th style="padding:8px;text-align:left">Prestador / empresa</th><td style="padding:8px">${provider}</td></tr>
    <tr><th style="padding:8px;text-align:left">Contato</th><td style="padding:8px">${contact}</td></tr>
    <tr><th style="padding:8px;text-align:left">Gasto na última manutenção</th><td style="padding:8px">${formatCurrency(Number(row.total_cost) || 0)}</td></tr>
  </table>
  <p style="color:#64748b;font-size:12px">Você pode atualizar esta manutenção no MoneyGuia.</p>
</body></html>`;
}

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: jsonHeaders,
    });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    console.error("notify-maintenances: missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
    return new Response(JSON.stringify({ error: "Function is not configured" }), {
      status: 500,
      headers: jsonHeaders,
    });
  }
  if (request.headers.get("Authorization") !== `Bearer ${serviceRoleKey}`) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: jsonHeaders,
    });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    const candidates: MaintenanceRow[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase
        .from("maintenances")
        .select("id,user_id,title,reason,next_maintenance_date,notify_days_before,provider_name,company_name,provider_contact,total_cost")
        .eq("is_recurring", true)
        .eq("notify_next", true)
        .is("email_notified_at", null)
        .not("next_maintenance_date", "is", null)
        .order("id", { ascending: true })
        .range(from, from + 999);
      if (error) throw error;
      const page = (data || []) as MaintenanceRow[];
      candidates.push(...page);
      if (page.length < 1000) break;
    }

    const today = saoPauloToday();
    const eligible = candidates.filter((row) =>
      isMaintenanceEmailDue(row.next_maintenance_date, row.notify_days_before, today)
    );
    if (eligible.length === 0) {
      return new Response(JSON.stringify({ processed: 0, emailsSent: 0, errors: 0 }), {
        status: 200,
        headers: jsonHeaders,
      });
    }

    const userIds = [...new Set(eligible.map((row) => row.user_id))];
    const { data: settingsRows, error: settingsError } = await supabase
      .from("notification_settings")
      .select("user_id,is_enabled,email_enabled,notification_email")
      .in("user_id", userIds);
    if (settingsError) throw settingsError;
    const settingsByUser = new Map(
      ((settingsRows || []) as NotificationSetting[]).map((setting) => [setting.user_id, setting]),
    );

    let emailsSent = 0;
    let errors = 0;
    for (const row of eligible) {
      const settings = settingsByUser.get(row.user_id);
      if (settings && (!settings.is_enabled || !settings.email_enabled)) continue;

      const { data: authUser, error: authError } = await supabase.auth.admin.getUserById(row.user_id);
      if (authError) {
        console.error("Could not load maintenance notification user:", row.user_id, authError.message);
        errors++;
        continue;
      }

      const recipient = settings?.notification_email?.trim() || authUser.user?.email;
      if (!recipient) {
        console.error("No recipient email for maintenance:", row.id);
        errors++;
        continue;
      }

      const subjectTitle = row.title.replace(/[\r\n]+/g, " ").slice(0, 120);
      try {
        await sendThenMarkNotified(
          async () => {
            const emailResponse = await fetch(`${supabaseUrl}/functions/v1/send-email-smtp`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${serviceRoleKey}`,
              },
              body: JSON.stringify({
                to: recipient,
                subject: `MoneyGuia: lembrete de manutenção — ${subjectTitle}`,
                html: buildEmail(row),
                text: `Lembrete: ${row.title} está prevista para ${formatDate(row.next_maintenance_date)}.`,
                fromName: "MoneyGuia",
              }),
            });
            if (!emailResponse.ok) {
              throw new Error(`send-email-smtp returned ${emailResponse.status}: ${await emailResponse.text()}`);
            }
          },
          async () => {
            const { error } = await supabase
              .from("maintenances")
              .update({ email_notified_at: new Date().toISOString() })
              .eq("id", row.id)
              .is("email_notified_at", null);
            if (error) throw error;
          },
        );
      } catch (error) {
        console.error("Maintenance email delivery/mark failed:", row.id, error);
        errors++;
        continue;
      }
      emailsSent++;
    }

    return new Response(JSON.stringify({ processed: eligible.length, emailsSent, errors }), {
      status: 200,
      headers: jsonHeaders,
    });
  } catch (error) {
    console.error("notify-maintenances failed:", error);
    return new Response(JSON.stringify({ error: "Maintenance notification run failed" }), {
      status: 500,
      headers: jsonHeaders,
    });
  }
});
