"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { analisarProduto, TAXA_ENTREGA_PADRAO } from "@/lib/analise";
import { AJUDA_CRITERIO, formatarKz, ROTULOS_CRITERIO, ROTULOS_ESTADO, ROTULOS_TIPO } from "@/lib/formatacao";
import { atualizarProduto, criarProduto } from "@/lib/use-produtos";
import { validarDadosProduto, type ErrosValidacao } from "@/lib/validacao";
import { SeloDecisao, SeloScore } from "@/components/ui/selos";
import { CRITERIOS_AVALIADOS, ESTADOS_PRODUTO, TIPOS_PRODUTO, type Produto, type TipoProduto } from "@/types";

type Campos = Record<string, string>;

function camposIniciais(produto?: Produto): Campos {
  const campos: Campos = {
    nome: produto?.nome ?? "",
    tipo: produto?.tipo ?? "fisico",
    nicho: produto?.nicho ?? "",
    linkFonte: produto?.linkFonte ?? "",
    precoVenda: produto ? String(produto.precoVenda) : "",
    custoProduto: produto?.custoProduto !== undefined ? String(produto.custoProduto) : "",
    custoEntrega: produto?.custoEntrega !== undefined ? String(produto.custoEntrega) : "",
    taxaEntregaEfetiva: String(produto?.taxaEntregaEfetiva ?? TAXA_ENTREGA_PADRAO),
    comissaoPercent: produto?.comissaoPercent !== undefined ? String(produto.comissaoPercent) : "",
    promessaPrincipal: produto?.promessaPrincipal ?? "",
    publicoAlvo: produto?.publicoAlvo ?? "",
    provas: produto?.provas ?? "",
    restricoes: produto?.restricoes ?? "",
    estado: produto?.estado ?? "ideia"
  };
  for (const criterio of CRITERIOS_AVALIADOS) {
    campos[`avaliacao.${criterio}`] = String(produto?.avaliacao[criterio] ?? 3);
  }
  return campos;
}

const estiloCampo =
  "mt-2 w-full min-w-0 rounded-xl border border-border bg-background px-4 py-3 text-base text-foreground outline-none focus:border-accent aria-[invalid=true]:border-red-500";

function Campo({
  nome,
  rotulo,
  erro,
  ajuda,
  children
}: {
  nome: string;
  rotulo: string;
  erro?: string;
  ajuda?: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={nome} className="text-sm font-medium">
        {rotulo}
      </label>
      {children}
      {ajuda && !erro && <p className="mt-1 text-xs text-muted">{ajuda}</p>}
      {erro && (
        <p id={`${nome}-erro`} className="mt-1 text-xs text-red-300">
          {erro}
        </p>
      )}
    </div>
  );
}

export function FormularioProduto({ produto }: { produto?: Produto }) {
  const router = useRouter();
  const [campos, setCampos] = useState<Campos>(() => camposIniciais(produto));
  const [erros, setErros] = useState<ErrosValidacao>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [aGuardar, setAGuardar] = useState(false);

  const tipo = campos.tipo as TipoProduto;
  const temCustosFisicos = tipo === "fisico" || tipo === "suplemento";

  // Pré-visualização em tempo real: só aparece quando o formulário já é válido.
  const validacao = validarDadosProduto(campos);
  const previa = validacao.ok
    ? analisarProduto({ ...validacao.valor, id: "previa", criadoEm: "", atualizadoEm: "" })
    : null;

  function alterar(nome: string, valor: string) {
    setCampos((atual) => ({ ...atual, [nome]: valor }));
    if (erros[nome]) setErros((atual) => ({ ...atual, [nome]: undefined }));
  }

  function propsTexto(nome: string) {
    return {
      id: nome,
      name: nome,
      value: campos[nome],
      onChange: (e: { target: { value: string } }) => alterar(nome, e.target.value),
      "aria-invalid": Boolean(erros[nome]),
      "aria-describedby": erros[nome] ? `${nome}-erro` : undefined,
      className: estiloCampo
    };
  }

  function propsNumero(nome: string) {
    // type="text" + inputMode: aceita "15.000" e "12,5" (o type="number" rejeita o formato angolano).
    return { ...propsTexto(nome), inputMode: "decimal" as const, autoComplete: "off" };
  }

  async function submeter(evento: FormEvent) {
    evento.preventDefault();
    setErroGeral(null);
    const resultado = validarDadosProduto(campos);
    if (!resultado.ok) {
      setErros(resultado.erros);
      const primeiro = Object.keys(resultado.erros)[0];
      document.getElementById(primeiro)?.focus();
      return;
    }
    setAGuardar(true);
    try {
      if (produto) {
        await atualizarProduto(produto.id, resultado.valor);
        router.push(`/produtos/${produto.id}`);
      } else {
        const novo = await criarProduto(resultado.valor);
        router.push(`/produtos/${novo.id}`);
      }
    } catch (erro) {
      // Os campos ficam como estavam: o utilizador só tem de tentar outra vez.
      setErroGeral((erro as Error).message);
      setAGuardar(false);
    }
  }

  return (
    <form onSubmit={submeter} noValidate className="grid gap-8">
      <section className="grid gap-5 rounded-3xl border border-border bg-panel p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Produto</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <Campo nome="nome" rotulo="Nome *" erro={erros.nome}>
            <input {...propsTexto("nome")} maxLength={120} />
          </Campo>
          <Campo nome="tipo" rotulo="Tipo *" erro={erros.tipo}>
            <select {...propsTexto("tipo")}>
              {TIPOS_PRODUTO.map((t) => (
                <option key={t} value={t}>
                  {ROTULOS_TIPO[t]}
                </option>
              ))}
            </select>
          </Campo>
          <Campo nome="nicho" rotulo="Nicho *" erro={erros.nicho} ajuda="Ex.: emagrecimento, beleza, casa">
            <input {...propsTexto("nicho")} maxLength={120} />
          </Campo>
          <Campo nome="linkFonte" rotulo="Link da fonte" erro={erros.linkFonte} ajuda="Fornecedor ou página do produtor">
            <input {...propsTexto("linkFonte")} type="url" placeholder="https://" />
          </Campo>
          <Campo nome="estado" rotulo="Estado" erro={erros.estado}>
            <select {...propsTexto("estado")}>
              {ESTADOS_PRODUTO.map((e) => (
                <option key={e} value={e}>
                  {ROTULOS_ESTADO[e]}
                </option>
              ))}
            </select>
          </Campo>
        </div>
      </section>

      <section className="grid gap-5 rounded-3xl border border-border bg-panel p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Números (em Kz)</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <Campo nome="precoVenda" rotulo="Preço de venda *" erro={erros.precoVenda} ajuda="Preço ao cliente final">
            <input {...propsNumero("precoVenda")} placeholder="15.000" />
          </Campo>
          {temCustosFisicos ? (
            <>
              <Campo nome="custoProduto" rotulo="Custo do produto *" erro={erros.custoProduto}>
                <input {...propsNumero("custoProduto")} placeholder="5.000" />
              </Campo>
              <Campo nome="custoEntrega" rotulo="Custo de entrega *" erro={erros.custoEntrega}>
                <input {...propsNumero("custoEntrega")} placeholder="2.000" />
              </Campo>
              <Campo
                nome="taxaEntregaEfetiva"
                rotulo="Taxa de entrega efetiva (%)"
                erro={erros.taxaEntregaEfetiva}
                ajuda="Pedidos que acabam pagos. Padrão: 70%"
              >
                <input {...propsNumero("taxaEntregaEfetiva")} />
              </Campo>
            </>
          ) : (
            <Campo
              nome="comissaoPercent"
              rotulo="Comissão (%) *"
              erro={erros.comissaoPercent}
              ajuda="Se o produto for vendido noutra moeda, converta o preço para Kz"
            >
              <input {...propsNumero("comissaoPercent")} placeholder="40" />
            </Campo>
          )}
        </div>
      </section>

      <section className="grid gap-5 rounded-3xl border border-border bg-panel p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Oferta</h2>
        <Campo nome="promessaPrincipal" rotulo="Promessa principal *" erro={erros.promessaPrincipal} ajuda="O que resolve, numa frase">
          <textarea {...propsTexto("promessaPrincipal")} rows={2} />
        </Campo>
        <Campo nome="publicoAlvo" rotulo="Público-alvo *" erro={erros.publicoAlvo}>
          <textarea {...propsTexto("publicoAlvo")} rows={2} />
        </Campo>
        <Campo nome="provas" rotulo="Provas" erro={erros.provas} ajuda="Depoimentos, resultados, autoridade">
          <textarea {...propsTexto("provas")} rows={2} />
        </Campo>
        <Campo nome="restricoes" rotulo="Restrições" erro={erros.restricoes} ajuda="Alegações proibidas, limites de stock, etc.">
          <textarea {...propsTexto("restricoes")} rows={2} />
        </Campo>
      </section>

      <section className="grid gap-5 rounded-3xl border border-border bg-panel p-5 sm:p-6">
        <div>
          <h2 className="text-lg font-semibold">Avaliação</h2>
          <p className="mt-1 text-sm text-muted">De 1 a 5. Em todos os critérios, 5 é o melhor cenário.</p>
        </div>
        {CRITERIOS_AVALIADOS.filter((c) => !(c === "riscoLogistico" && tipo === "infoproduto")).map((criterio) => {
          const nome = `avaliacao.${criterio}`;
          return (
            <fieldset key={criterio} className="min-w-0">
              <legend className="text-sm font-medium">{ROTULOS_CRITERIO[criterio]}</legend>
              <div className="mt-2 grid grid-cols-5 gap-2">
                {[1, 2, 3, 4, 5].map((nota) => (
                  <label
                    key={nota}
                    className="flex cursor-pointer items-center justify-center rounded-xl border border-border py-3 font-semibold has-[:checked]:border-accent has-[:checked]:bg-accent/15 has-[:checked]:text-accent"
                  >
                    <input
                      type="radio"
                      name={nome}
                      value={nota}
                      checked={campos[nome] === String(nota)}
                      onChange={() => alterar(nome, String(nota))}
                      className="sr-only"
                    />
                    {nota}
                  </label>
                ))}
              </div>
              <p className="mt-1 flex justify-between gap-3 text-xs text-muted">
                <span>1 = {AJUDA_CRITERIO[criterio].um}</span>
                <span className="text-right">5 = {AJUDA_CRITERIO[criterio].cinco}</span>
              </p>
              {erros[nome] && <p className="mt-1 text-xs text-red-300">{erros[nome]}</p>}
            </fieldset>
          );
        })}
      </section>

      {previa && (
        <section aria-live="polite" className="grid gap-4 rounded-3xl border border-accent/40 bg-accent/5 p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Pré-visualização</h2>
          <div className="flex flex-wrap items-center gap-3">
            <SeloScore score={previa.score} decisao={previa.decisao} />
            <SeloDecisao decisao={previa.decisao} />
          </div>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted">Margem por venda</dt>
              <dd className="text-lg font-semibold">{formatarKz(previa.margem)}</dd>
            </div>
            <div>
              <dt className="text-muted">CPA máximo</dt>
              <dd className="text-lg font-semibold">{formatarKz(previa.cpaMaximo)}</dd>
            </div>
          </dl>
          {previa.alertas.map((alerta) => (
            <p key={alerta.mensagem} className="text-sm text-amber-200">
              ⚠ {alerta.mensagem}
            </p>
          ))}
        </section>
      )}

      {erroGeral && (
        <p role="alert" className="rounded-2xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
          {erroGeral}
        </p>
      )}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link
          href={produto ? `/produtos/${produto.id}` : "/produtos"}
          className="inline-flex justify-center rounded-full border border-border px-5 py-3 text-sm font-semibold hover:bg-panel"
        >
          Cancelar
        </Link>
        <button
          type="submit"
          disabled={aGuardar}
          className="inline-flex justify-center rounded-full bg-accent px-5 py-3 text-sm font-semibold text-background hover:bg-accent-strong disabled:opacity-50"
        >
          {aGuardar ? "A guardar…" : produto ? "Guardar alterações" : "Registar produto"}
        </button>
      </div>
    </form>
  );
}
