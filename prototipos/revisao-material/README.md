# Protótipo: contador de revisão material de ofertas

> **EXPERIMENTAL (MVP-1C-D38, 28/12/2026).** Não é uma migração, não está ligado à aplicação e **não pode ser aplicado ao Supabase**. A migração 1 continua **não autorizada**.

## Objetivo

Provar, em PostgreSQL real, que a base consegue contar as alterações comerciais de uma oferta sem depender do navegador. É a primeira dependência da CF-A (`docs/MVP-1C-PLANO.md`, 22.3) e concretiza a H1 (15.1): mudar e repor um valor (A → B → A) não pode devolver uma aprovação antiga.

O contador **não aprova nada**. Só diz que a oferta mudou.

## Pré-requisitos

- PostgreSQL 16 com `dblink` (no Ubuntu, vem no pacote `postgresql-16`).
- Um utilizador do sistema que não seja `root` (o PostgreSQL recusa-o) e que possa ler esta pasta.
- Nenhuma credencial, rede ou variável secreta.

## Como executar

Na pasta deste ficheiro. Cria um servidor temporário, sem rede, e apaga-o no fim:

```bash
PG=/usr/lib/postgresql/16/bin
D=$(mktemp -d)
$PG/initdb -D "$D/dados" -U postgres -A trust -E UTF8 --locale=C.UTF-8 > /dev/null
$PG/pg_ctl -D "$D/dados" -o "-c listen_addresses='' -k $D" -l "$D/log" -w start > /dev/null
$PG/createdb -h "$D" -U postgres vendaflow_prototipo
psql -X -h "$D" -U postgres -d vendaflow_prototipo -f contador.sql && psql -X -h "$D" -U postgres -d vendaflow_prototipo -f testes.sql
$PG/pg_ctl -D "$D/dados" -m fast -w stop > /dev/null
rm -rf "${D:?}"
```

Só há sucesso se aparecer `TODOS OS TESTES PASSARAM`. O primeiro erro interrompe a execução com `FALHOU`.

`contador.sql` recusa qualquer base que não se chame `vendaflow_prototipo`, ligações por rede e bases com esquemas do Supabase.

## Campos

**Materiais (12), todos existentes em `public.ofertas`.** Base: 15.1 (H1, aprovada), que remete para a lista da 14.1.

| Área | Campos |
|---|---|
| Identidade da oferta | `produto_id`, `nome` |
| Preço e quantidade | `preco_oferta`, `quantidade` |
| Promessa comercial | `angulo`, `headline`, `promessa`, `objecoes`, `mensagem_whatsapp` |
| Bónus e garantia | `bonus`, `garantia` |
| Pagamento na entrega | `pagamento_na_entrega` |

**Não materiais (6):** `whatsapp`, `criado_em`, `atualizado_em`, `id`, `user_id` e o próprio `revisao_material`. Os três primeiros estão na 14.1. Os outros três são técnicos e a 14.1 não os refere.

**Pendentes, fora do protótipo:**

| Campo | Porque ficou de fora |
|---|---|
| Condições de entrega (prazo, zonas, custo ao cliente) | Aprovadas em T2, mas as colunas não existem. Faltam os pontos 1, 2, 4 e 5 da 20.13 |
| Campos materiais do produto (nome, tipo, público, promessa, provas, restrições, preço de venda) | Exigem um segundo contador, em `produtos` (14.1). O modelo é o mesmo |

## Estratégia de proteção

1. **A base soma, o navegador não.** Um trigger `BEFORE INSERT OR UPDATE` compara os campos e soma 1 na mesma transação.
2. **Ninguém escreve o contador**, nem o dono da tabela. Num `UPDATE`, pedir outro valor é recusado (`42501`). Num `INSERT`, o valor enviado é ignorado e começa em 1.
3. **Não depende das permissões.** O papel de teste pode escrever na tabela inteira, como `authenticated` hoje. O RLS decide **de quem é a linha**, não que colunas se escrevem: não serve para isto e não é usado aqui.
4. **Concorrência:** o `UPDATE` bloqueia a linha. A segunda gravação espera e soma sobre o valor já gravado.
5. **Colunas novas:** o teste E02 falha se uma coluna não estiver classificada como material ou não material.

## Resultados

PostgreSQL 16.16, em 28/12/2026: **todas as verificações aprovadas.**

| Ensaio | Resultado |
|---|---|
| T01 Criar oferta | Começa em 1 |
| T02 Alterar preço | +1 |
| T03 Guardar sem mudanças | Igual |
| T04 Alterar só o número de WhatsApp | Igual |
| T05 Alterar promessa | +1 |
| T06 A → B → A | +2 |
| T07 Reduzir o contador | Recusado |
| T08 Aumentar o contador | Recusado |
| T09 Duas alterações seguidas | +2 |
| T10 Rollback e gravação inválida | Igual |
| E01 Cada um dos 12 campos | +1 por campo |
| E02 a E05 Classificação, vários campos, `INSERT` e upsert | Aprovados |
| E06 e E07 Contornar por triggers, funções, papéis ou dono | Recusado |
| C01 Duas transações, campos diferentes | A segunda espera; +2; as duas ficam gravadas |
| C02 A primeira faz rollback | +1 |
| C03 `repeatable read` | A segunda falha com `40001`; +1 |

Ensaio de carga à parte, fora de `testes.sql`: 8 ligações e 2000 alterações na mesma oferta, com o contador a passar de 1 para 2001.

## Limitações

1. **Apagar e recriar com o mesmo `id` volta a 1** (L01). Um ato antigo não pode ser herdado: a ligação que impede apagar ofertas com atos (17.1) tem de existir antes do primeiro ato.
2. **O `id` pode ser mudado pelo utilizador** (L02), porque a permissão atual do projeto abrange todas as colunas. A mesma ligação tem de o impedir.
3. **Quem administra a base** pode desligar o trigger. Está fora do que isto protege.
4. **Conta diferenças de escrita:** um espaço a mais, ou `null` em vez de texto vazio, é uma alteração. Erra para o lado seguro.
5. **Ordem dos triggers:** o contador tem de ser o último `BEFORE` por ordem alfabética, daí o prefixo `zz_`. Um trigger posterior que mudasse um campo material não seria contado.
6. **O contador não bloqueia nada.** A aprovação só fica protegida quando os atos guardarem a revisão e o servidor a comparar (Etapas C e D).
7. **Última gravação ganha:** duas edições do mesmo campo são contadas, mas a segunda substitui a primeira sem avisar.
8. **Não verificado:** comportamento no Supabase, com RLS, contas reais, dados existentes e a versão de PostgreSQL do projeto.

## Dependências da migração 1

- Autorização própria do proprietário.
- Contador equivalente em `produtos`.
- Contrato de entrega (20.13) na lista de campos, desde a criação das colunas.
- `atos_oferta`, com a ligação que impede apagar e com a gravação fechada (T1 e T1.1).
- Decidir se cada ato guarda uma ou duas revisões (22.3).
- Decidir se um valor falso no `INSERT` é ignorado, como aqui, ou recusado. A 21.6 propõe ignorá-lo sempre; este protótipo recusa-o no `UPDATE`, para a tentativa não passar em silêncio.
- Ensaio na base de testes antes de qualquer outra.
