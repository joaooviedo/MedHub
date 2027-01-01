import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export function isSupabaseServerConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
  );
}

export async function createSupabaseServerClient(options?: {
  timeoutMs?: number;
}): Promise<SupabaseClient | null> {
  if (!isSupabaseServerConfigured()) {
    return null;
  }

  const cookieStore = await cookies();
  const timeoutMs = options?.timeoutMs;

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!.trim(),
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!.trim(),
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options: cookieOptions } of cookiesToSet) {
              cookieStore.set(name, value, cookieOptions);
            }
          } catch {
            // Chamado dentro de um Server Component somente leitura:
            // o refresh de cookies de sessão é persistido por src/proxy.ts.
          }
        },
      },
      ...(timeoutMs
        ? {
            global: {
              fetch: (input, init) =>
                fetch(input, {
                  ...init,
                  cache: "no-store",
                  signal: AbortSignal.timeout(timeoutMs),
                }),
            },
          }
        : {}),
    }
  );
}

export type AuthenticatedRouteContext =
  | {
      ok: true;
      supabase: SupabaseClient;
      user: User;
    }
  | {
      ok: false;
      response: NextResponse;
    };

/**
 * Valida a sessão autenticada no servidor via cookies (@supabase/ssr) dentro de
 * Route Handlers. Retorna HTTP 401 JSON `{ error: "Não autenticado" }` se não
 * houver usuário autenticado válido.
 */
export async function requireAuthenticatedUser(options?: {
  timeoutMs?: number;
}): Promise<AuthenticatedRouteContext> {
  const supabase = await createSupabaseServerClient(options);

  if (!supabase) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Não autenticado" },
        {
          status: 401,
          headers: { "Cache-Control": "no-store" },
        }
      ),
    };
  }

  try {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Não autenticado" },
          {
            status: 401,
            headers: { "Cache-Control": "no-store" },
          }
        ),
      };
    }

    return { ok: true, supabase, user };
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Não autenticado" },
        {
          status: 401,
          headers: { "Cache-Control": "no-store" },
        }
      ),
    };
  }
}
