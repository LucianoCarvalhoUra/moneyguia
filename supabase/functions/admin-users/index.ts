// @ts-nocheck
// @ts-ignore - Edge Function usa import remoto no runtime Deno
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // Verify caller is authenticated
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Não autorizado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const anonClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user: caller }, error: authError } = await anonClient.auth.getUser();

    if (authError || !caller) {
      return new Response(JSON.stringify({ error: "Não autorizado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { action, ...body } = await req.json();

    if (action === "complete_temporary_password") {
      const { data: authUserResult, error: getUserError } = await supabase.auth.admin.getUserById(caller.id);
      if (getUserError) throw getUserError;

      const authUser = authUserResult.user;
      if (!authUser?.app_metadata?.must_change_password) {
        return new Response(JSON.stringify({ error: "Nenhuma troca obrigatória está pendente" }), {
          status: 409,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { error: clearFlagError } = await supabase.auth.admin.updateUserById(caller.id, {
        app_metadata: { ...authUser.app_metadata, must_change_password: false },
      });
      if (clearFlagError) throw clearFlagError;

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Admin authorization is based on the protected profile flag.
    const { data: profiles, error: profileError } = await supabase
      .from('profiles')
      .select('is_admin')
      .or(`id.eq.${caller.id},user_id.eq.${caller.id}`);

    if (profileError) throw profileError;
    if (!profiles?.some((profile: { is_admin: boolean | null }) => profile.is_admin)) {
      return new Response(JSON.stringify({ error: "Acesso negado" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "set_temporary_password") {
      const { user_id } = body;
      if (!user_id || user_id === caller.id) {
        return new Response(JSON.stringify({ error: "Selecione outro usuário cadastrado" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: targetProfile, error: profileLookupError } = await supabase
        .from("profiles")
        .select("id, user_id, name, email")
        .eq("user_id", user_id)
        .maybeSingle();

      if (profileLookupError) throw profileLookupError;
      if (!targetProfile?.email) {
        return new Response(JSON.stringify({ error: "Perfil sem e-mail válido para criar o acesso" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
      const randomBytes = crypto.getRandomValues(new Uint8Array(18));
      const temporaryPassword = `A${Array.from(randomBytes, (byte) => alphabet[byte % alphabet.length]).join("")}a9!`;
      const { data: targetResult, error: targetError } = await supabase.auth.admin.getUserById(user_id);
      let targetAuthUser = targetResult?.user || null;

      if (targetError && targetError.status !== 404) throw targetError;

      if (!targetAuthUser) {
        const authUsers: any[] = [];
        const pageSize = 1000;
        for (let page = 1; ; page += 1) {
          const { data: authPage, error: authListError } = await supabase.auth.admin.listUsers({ page, perPage: pageSize });
          if (authListError) throw authListError;
          const pageUsers = authPage?.users || [];
          authUsers.push(...pageUsers);
          if (pageUsers.length < pageSize) break;
        }
        const emailMatch = authUsers.find((authUser: any) => authUser.email?.toLowerCase() === targetProfile.email.toLowerCase());

        if (emailMatch) {
          return new Response(JSON.stringify({ error: "Este e-mail já tem outra conta Auth. Não criei outro acesso para evitar separar os dados entre UUIDs." }), {
            status: 409,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        const { data: created, error: createError } = await supabase.auth.admin.createUser({
          id: user_id,
          email: targetProfile.email,
          password: temporaryPassword,
          email_confirm: true,
          user_metadata: { name: targetProfile.name || targetProfile.email.split("@")[0] },
          app_metadata: { must_change_password: true },
        });

        if (createError) {
          return new Response(JSON.stringify({ error: `Não foi possível criar a conta Auth: ${createError.message}` }), {
            status: createError.status || 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        targetAuthUser = created.user;
      }

      if (targetAuthUser) {
        const { error: updatePasswordError } = await supabase.auth.admin.updateUserById(user_id, {
          password: temporaryPassword,
          app_metadata: {
            ...targetAuthUser.app_metadata,
            must_change_password: true,
          },
        });
        if (updatePasswordError) throw updatePasswordError;
      }

      return new Response(JSON.stringify({ success: true, temporary_password: temporaryPassword }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "list_users") {
      const authUsers: any[] = [];
      const pageSize = 1000;
      for (let page = 1; ; page += 1) {
        const { data: authPage, error: authListError } = await supabase.auth.admin.listUsers({ page, perPage: pageSize });
        if (authListError) throw authListError;
        const pageUsers = authPage?.users || [];
        authUsers.push(...pageUsers);
        if (pageUsers.length < pageSize) break;
      }

      const { data: profiles, error: profilesError } = await supabase
        .from("profiles")
        .select("id, user_id, name, email, created_at, lgpd_accepted_at, is_admin")
        .order("created_at", { ascending: false });

      if (profilesError) throw profilesError;

      // Get all active subscriptions
      const { data: subs } = await supabase
        .from("user_subscriptions")
        .select("user_id, plan_id, status, billing_cycle, starts_at, expires_at, created_at, subscription_plans(plan_type, name)")
        .in("status", ["active", "trial"]);

      // Get all plans
      const { data: plans } = await supabase
        .from("subscription_plans")
        .select("id, name, plan_type")
        .eq("is_active", true)
        .order("price_monthly", { ascending: true });

      const subsMap: Record<string, any> = {};
      (subs || []).forEach((s: any) => {
        const current = subsMap[s.user_id];
        if (!current) {
          subsMap[s.user_id] = s;
          return;
        }

        const currentCreatedAt = new Date(current.created_at || 0).getTime();
        const nextCreatedAt = new Date(s.created_at || 0).getTime();
        if (nextCreatedAt >= currentCreatedAt) {
          subsMap[s.user_id] = s;
        }
      });

      const profileByUserId = new Map<string, any>();
      (profiles || []).forEach((profile: any) => {
        if (profile.user_id) profileByUserId.set(profile.user_id, profile);
      });

      const authUserIds = new Set(authUsers.map((authUser) => authUser.id));
      (profiles || []).forEach((profile: any) => {
        if (profile.id && authUserIds.has(profile.id) && !profileByUserId.has(profile.id)) {
          profileByUserId.set(profile.id, profile);
        }
      });

      const users = authUsers.map((authUser: any) => {
        const profile = profileByUserId.get(authUser.id);
        const subscription = subsMap[authUser.id];
        return {
          user_id: authUser.id,
          has_auth_account: true,
          name: profile?.name || authUser.user_metadata?.name || authUser.email?.split("@")[0] || "Sem nome",
          email: authUser.email || profile?.email || "",
          created_at: profile?.created_at || authUser.created_at,
          is_admin: profile?.is_admin || false,
          lgpd_accepted_at: profile?.lgpd_accepted_at || null,
          current_plan_type: subscription?.subscription_plans?.plan_type || "free",
          current_plan_name: subscription?.subscription_plans?.name || "Gratuito",
          subscription_status: subscription?.status || null,
          current_billing_cycle: subscription?.billing_cycle || null,
          current_starts_at: subscription?.starts_at || null,
          current_expires_at: subscription?.expires_at || null,
        };
      });

      const orphanProfiles = (profiles || []).filter((profile: any) =>
        !authUserIds.has(profile.user_id) && !authUserIds.has(profile.id)
      );
      orphanProfiles.forEach((profile: any) => {
        const profileUserId = profile.user_id || profile.id;
        const subscription = subsMap[profileUserId];
        users.push({
          user_id: profileUserId,
          has_auth_account: false,
          name: profile.name || "Sem nome",
          email: profile.email || "",
          created_at: profile.created_at,
          is_admin: profile.is_admin || false,
          lgpd_accepted_at: profile.lgpd_accepted_at || null,
          current_plan_type: subscription?.subscription_plans?.plan_type || "free",
          current_plan_name: subscription?.subscription_plans?.name || "Gratuito",
          subscription_status: subscription?.status || null,
          current_billing_cycle: subscription?.billing_cycle || null,
          current_starts_at: subscription?.starts_at || null,
          current_expires_at: subscription?.expires_at || null,
        });
      });

      return new Response(JSON.stringify({ users, plans }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "update_user_plan") {
      const { user_id, plan_id, billing_cycle, starts_at, expires_at } = body;
      if (!user_id || !plan_id || !billing_cycle || !starts_at) {
        return new Response(JSON.stringify({ error: "user_id, plan_id, billing_cycle e starts_at são obrigatórios" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (!["monthly", "yearly"].includes(billing_cycle)) {
        return new Response(JSON.stringify({ error: "billing_cycle inválido" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const startsAt = new Date(starts_at);
      if (Number.isNaN(startsAt.getTime())) {
        return new Response(JSON.stringify({ error: "starts_at inválido" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      let computedExpiresAt = new Date(startsAt);
      if (billing_cycle === "yearly") {
        computedExpiresAt.setFullYear(computedExpiresAt.getFullYear() + 1);
      } else {
        computedExpiresAt.setMonth(computedExpiresAt.getMonth() + 1);
      }

      if (expires_at) {
        const incomingExpiresAt = new Date(expires_at);
        if (!Number.isNaN(incomingExpiresAt.getTime())) {
          computedExpiresAt = incomingExpiresAt;
        }
      }

      if (Number.isNaN(computedExpiresAt.getTime())) {
        return new Response(JSON.stringify({ error: "expires_at inválido" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Upsert subscription
      const { error: upsertError } = await supabase
        .from("user_subscriptions")
        .upsert(
          {
            user_id,
            plan_id,
            billing_cycle,
            status: "active",
            starts_at: startsAt.toISOString(),
            expires_at: computedExpiresAt.toISOString(),
          },
          { onConflict: "user_id" }
        );

      if (upsertError) throw upsertError;

      const { data: persistedSub, error: persistedSubError } = await supabase
        .from("user_subscriptions")
        .select("expires_at")
        .eq("user_id", user_id)
        .maybeSingle();

      if (persistedSubError) throw persistedSubError;

      if (!persistedSub?.expires_at) {
        const { error: forceExpiryError } = await supabase
          .from("user_subscriptions")
          .update({ expires_at: computedExpiresAt.toISOString() })
          .eq("user_id", user_id);

        if (forceExpiryError) throw forceExpiryError;
      }

      return new Response(JSON.stringify({ success: true, expires_at: computedExpiresAt.toISOString() }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "delete_user") {
      const { user_id } = body;
      if (!user_id) {
        return new Response(JSON.stringify({ error: "user_id é obrigatório" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Delete all user data from public tables
      const tables = [
        "notification_settings", "expenses", "incomes", "subcategories",
        "income_subcategories", "categories", "income_categories",
        "credit_cards", "bank_accounts", "goal_contributions", "goals",
        "user_subscriptions", "payments", "profiles",
      ];
      for (const table of tables) {
        await supabase.from(table).delete().eq("user_id", user_id);
      }

      // Delete from auth
      const { error: authDeleteError } = await supabase.auth.admin.deleteUser(user_id);
      if (authDeleteError) throw authDeleteError;

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Ação inválida" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
