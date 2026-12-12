import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/** Páginas acessíveis sem sessão. */
const ROTAS_PUBLICAS = ["/login"];

/**
 * Protege todas as páginas: sem sessão válida, redireciona para /login.
 * Também renova o token da sessão (cookies) antes de a página ser gerada.
 */
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !chave) {
    // Falha fechada: sem configuração, nada fica acessível.
    return new NextResponse(
      "VendaFlow: Supabase não configurado. Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY em .env.local.",
      { status: 500, headers: { "content-type": "text/plain; charset=utf-8" } }
    );
  }

  let resposta = NextResponse.next({ request });

  const supabase = createServerClient(url, chave, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookies, cabecalhos) {
        cookies.forEach(({ name, value }) => request.cookies.set(name, value));
        resposta = NextResponse.next({ request });
        cookies.forEach(({ name, value, options }) => resposta.cookies.set(name, value, options));
        Object.entries(cabecalhos ?? {}).forEach(([nome, valor]) => resposta.headers.set(nome, valor));
      }
    }
  });

  // getClaims valida a assinatura do token. Não usar getSession() aqui: confia no cookie sem verificar.
  let autenticado = false;
  try {
    const { data } = await supabase.auth.getClaims();
    autenticado = Boolean(data?.claims?.sub);
  } catch {
    autenticado = false;
  }

  const caminho = request.nextUrl.pathname;
  const publica = ROTAS_PUBLICAS.some((rota) => caminho === rota || caminho.startsWith(`${rota}/`));

  // Rotas da API: sem sessão respondem 401 em JSON (não redirecionam) e nunca chegam a serviços pagos.
  if (!autenticado && caminho.startsWith("/api/")) {
    return NextResponse.json(
      { ok: false, erro: { codigo: "sem_sessao", mensagem: "Sessão terminada. Entre de novo." } },
      { status: 401 }
    );
  }

  if (!autenticado && !publica) {
    const destino = request.nextUrl.clone();
    destino.pathname = "/login";
    destino.search = caminho === "/" ? "" : `?seguinte=${encodeURIComponent(caminho)}`;
    return NextResponse.redirect(destino);
  }

  if (autenticado && caminho === "/login") {
    const destino = request.nextUrl.clone();
    destino.pathname = "/";
    destino.search = "";
    return NextResponse.redirect(destino);
  }

  return resposta;
}

export const config = {
  // Tudo exceto ficheiros estáticos do Next e a rota de verificação técnica.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/health).*)"]
};
