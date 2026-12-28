# Protótipo: contadores de revisão material de ofertas e produtos

> **EXPERIMENTAL (MVP-1C-D38, D40, D42 e D44, 28/12/2026).** Não é uma migração, não está ligado à aplicação e **não pode ser aplicado ao Supabase**. A migração 1 continua **não autorizada**.

## Objetivo

Provar, em PostgreSQL real, que a base consegue contar as alterações comerciais de uma oferta sem depender do navegador. É a primeira dependência da CF-A (`docs/MVP-1C-PLANO.md`, 22.3) e concretiza a H1 (15.1): mudar e repor um valor (A → B → A) não pode devolver uma aprovação antiga.

Há **dois contadores independentes**: um na oferta (D38) e outro no produto (D40), porque uma alteração material no produto também retira a aprovação às ofertas dele (14.1).

Os contadores **não aprovam nada**. Só dizem que a oferta ou o produto mudou.

A D42 junta uma **função de validação**: diz se a oferta e o produto continuam nas revisões que o utilizador analisou. Também não aprova nem grava nada.

A D44 prova, só dentro dos testes, que **validar e gravar cabem na mesma transação** e que um pedido repetido não grava duas vezes. O que grava é uma **decisão experimental**, não um ato comercial.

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

### Oferta

**Materiais (12), todos existentes em `public.ofertas`.** Base: 15.1 (H1, aprovada), que remete para a lista da 14.1.

| Área | Campos |
|---|---|
| Identidade da oferta | `produto_id`, `nome` |
| Preço e quantidade | `preco_oferta`, `quantidade` |
| Promessa comercial | `angulo`, `headline`, `promessa`, `objecoes`, `mensagem_whatsapp` |
| Bónus e garantia | `bonus`, `garantia` |
| Pagamento na entrega | `pagamento_na_entrega` |

**Não materiais (6):** `whatsapp`, `criado_em`, `atualizado_em`, `id`, `user_id` e o próprio `revisao_material`. Os três primeiros estão na 14.1. Os outros três são técnicos e a 14.1 não os refere.

### Produto

**Materiais (7), todos existentes em `public.produtos`.** Base: a mesma (15.1 e 14.1).

| Área | Campos |
|---|---|
| Identidade | `nome`, `tipo` |
| Promessa e público | `promessa_principal`, `publico_alvo` |
| Evidência e limites | `provas`, `restricoes` |
| Preço | `preco_venda` (referência de um desconto) |

**Não materiais (13):**
- **operacionais (14.1):** `nicho`, `link_fonte`, `estado`, `avaliacao`, `criado_em`, `atualizado_em`;
- **custos (14.1):** `custo_produto`, `custo_entrega`, `comissao_percent`, `taxa_entrega_efetiva`. Não contam, mas a margem tem de ser recalculada ao aprovar e ao gerar;
- **técnicos:** `id`, `user_id` e o próprio `revisao_material`.

### Pendentes, fora do protótipo

| Campo | Porque ficou de fora |
|---|---|
| Condições de entrega (prazo, zonas, custo ao cliente) | Aprovadas em T2, mas as colunas não existem. Faltam os pontos 1, 2, 4 e 5 da 20.13 |

## Os dois contadores

| Situação | Contador do produto | Contador da oferta |
|---|---|---|
| Alteração material no produto | +1 | Igual |
| Alteração material na oferta | Igual | +1 |
| Alteração nos dois | +1 | +1 |
| Trocar o produto da oferta | Igual | +1 |
| Gravação sem mudanças ou só operacional | Igual | Igual |

Mudar o produto **não** mexe nas ofertas dele. Para saber se algo mudou, compara-se o **par** (revisão do produto, revisão da oferta) guardado antes com o par atual. Nos testes I05, essa comparação distingue: nada, só o produto, só a oferta, ambos ou produto trocado.

> **O par de revisões é uma proposta de desenho, não uma decisão formal sobre o esquema de atos.** A tabela `prototipo_testes.pares` é só um apoio de teste.

## Validação do par de revisões (D42)

```sql
prototipo.validar_par_revisoes(
  p_oferta_id text,          -- oferta analisada
  p_produto_id text,         -- produto analisado
  p_revisao_oferta bigint,   -- revisão da oferta que o utilizador viu
  p_revisao_produto bigint   -- revisão do produto que o utilizador viu
) returns text               -- 'ACEITE' ou 'RECUSADO'
```

Só devolve `ACEITE` se, **com as duas linhas bloqueadas**, a oferta e o produto existirem, a oferta ainda for desse produto e as duas revisões forem as vistas. Tudo o resto, incluindo parâmetros nulos, dá `RECUSADO`.

### Ordem dos bloqueios

Os bloqueios são `for share`: impedem alterações, mas deixam correr várias validações ao mesmo tempo.

Uma ordem fixa com espera **não chega**. Medido na D42: se alguém edita a oferta e depois o produto, na mesma transação, e a validação bloqueia o produto e depois a oferta, há bloqueio mútuo (`deadlock detected`), e a vítima tanto pode ser a validação como quem edita. Por isso:

1. Bloqueia o **produto**, esperando se for preciso.
2. Pede a **oferta** sem esperar (`nowait`).
3. Se estiver ocupada, **larga o produto** e recomeça ao contrário: espera pela oferta e pede o produto sem esperar.
4. Alterna até 6 tentativas, cada uma com espera máxima de 2 s. Se não conseguir os dois bloqueios, recusa.

Assim, a função nunca espera por uma linha enquanto segura a outra.

### O que `ACEITE` não garante

- É **só o resultado experimental** de uma verificação. Não existe aprovação guardada e **nenhum ato foi criado**.
- **Não autoriza** publicação nem geração de textos.
- **Os bloqueios acabam com a transação.** Chamada sozinha, a função aceita e liberta logo as linhas: no instante seguinte, a oferta pode mudar.
- Uma aplicação real tem de **validar e gravar o ato na mesma transação**, antes de libertar os bloqueios.
- `RECUSADO` não diz o motivo: pode ser uma versão antiga ou uma linha ocupada demasiado tempo.
- **Não foram testados** a autenticação, a autorização, a titularidade nem o RLS reais. A função não verifica de quem é a oferta.

## Decisão experimental (D44)

> **Decisão experimental não é ato comercial.** Serve só para provar a transação. Não aprova a oferta, não tem estado, não identifica quem decidiu e não autoriza publicação, geração, faturação nem pagamento na entrega. O ato real (`atos_oferta`) pertence à migração 1, que não está autorizada.

Está em `testes.sql`, no esquema `prototipo_testes`, e não em `contador.sql`: é um apoio de teste, não estrutura a migrar.

**Tabela `prototipo_testes.decisoes_experimentais`:** `id`, `chave_idempotencia` (única), `oferta_id`, `produto_id`, `revisao_oferta`, `revisao_produto` e `criada_em` (relógio da base). A aplicação fictícia só a pode ler: quem grava é a função.

```sql
prototipo_testes.decidir_experimental(
  p_chave text,              -- chave de idempotência: uma por clique
  p_oferta_id text,
  p_produto_id text,
  p_revisao_oferta bigint,   -- revisões que o utilizador viu
  p_revisao_produto bigint
) returns table (resultado text, decisao_id bigint, decidida_em timestamptz)
```

### Contrato de idempotência

| Resultado | Quando | Grava? |
|---|---|---|
| `GRAVADA` | Chave nova e par atual | Sim, uma vez |
| `REPETIDA` | Mesma chave e mesmos dados | Não; devolve o `id` e a data do registo anterior |
| `CHAVE_REUTILIZADA` | Mesma chave com outros dados | Não |
| `PAR_RECUSADO` | O par não é o atual, ou não foi possível bloqueá-lo | Não |
| `CHAVE_OCUPADA` | Outro pedido com a mesma chave não terminou em 2 s | Não; pode repetir-se |

Uma chave nula ou vazia dá erro (`23502` ou `23514`).

**`REPETIDA` é histórico.** Diz que o pedido já foi gravado, **não** que a oferta continua válida: o par pode ter mudado entretanto (D05). Um pedido novo, com outra chave, passa sempre pela validação (D06).

### Garantia transacional e ordem dos bloqueios

1. **Chave:** `pg_advisory_xact_lock`, com espera máxima de 2 s.
2. **Procura da chave:** se já existir, compara todos os dados e termina.
3. **Produto e oferta:** `validar_par_revisoes`, com a estratégia da D42.
4. **Gravação**, ainda com as linhas bloqueadas. Uma edição que chegue entre a validação e a gravação espera (DC07).

A função não faz `commit` nem `rollback`. Os bloqueios só acabam com a transação de quem a chama: ou fica tudo, ou não fica nada.

**Porque não basta o `UNIQUE`.** Medido na D44: sem o passo 1, um pedido repetido espera no `UNIQUE` já com a oferta e o produto bloqueados. Se a primeira transação editar a oferta antes de terminar, há bloqueio mútuo (`deadlock detected`). Com o passo 1, quem espera pela chave não segura nenhuma linha. O `UNIQUE` fica como última defesa.

## Estratégia de proteção

Regras dos contadores, iguais nos dois.

1. **A base soma, o navegador não.** Um trigger `BEFORE INSERT OR UPDATE` compara os campos e soma 1 na mesma transação.
2. **Ninguém escreve o contador**, nem o dono da tabela. Num `UPDATE`, pedir outro valor é recusado (`42501`). Num `INSERT`, o valor enviado é ignorado e começa em 1.
3. **Não depende das permissões.** O papel de teste pode escrever na tabela inteira, como `authenticated` hoje. O RLS decide **de quem é a linha**, não que colunas se escrevem: não serve para isto e não é usado aqui.
4. **Concorrência:** o `UPDATE` bloqueia a linha. A segunda gravação espera e soma sobre o valor já gravado.
5. **Colunas novas:** o teste E02 (oferta) ou P11 (produto) falha se uma coluna não estiver classificada como material ou não material.

## Resultados

PostgreSQL 16.16, em 28/12/2026: **265 verificações, todas aprovadas** (56 da oferta, 63 do produto e do par, 60 da validação, 86 da decisão experimental).

### Oferta (D38, repetida na D40, D42 e D44 sem alterações)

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

### Produto e par de revisões (D40, repetido na D42 e D44 sem alterações)

| Ensaio | Resultado |
|---|---|
| P01 Criar produto | Começa em 1 |
| P02 Cada um dos 7 campos | +1 por campo |
| P03 Guardar sem mudanças | Igual |
| P04 a P07 Estado, nicho, avaliação e custos | Igual |
| P08 A → B → A | +2 |
| P09 Escrever o contador, trocar trigger ou funções, assumir o papel do dono | Recusado |
| P10 Rollback e gravação inválida | Igual |
| P11 Classificação de todas as colunas | Aprovado |
| I01 Alterar o produto | Produto +1, oferta igual |
| I02 Alterar a oferta | Oferta +1, produto igual |
| I03 Alterar os dois | +1 em cada |
| I04 Guardar o produto sem mudanças | Igual |
| I05 Comparar pares | Identifica o que mudou |
| CP01 a CP03 Duas transações no mesmo produto | Como C01 a C03: sem somas perdidas |
| CP04 Editar a oferta com o produto em edição | Aceite sem esperar; +1 em cada |

Os ensaios I, CP04, V, VC, A, D e DC correm com a chave estrangeira de `ofertas` para `produtos`, como no projeto. É criada em `testes.sql` e retirada no fim.

### Validação do par (D42, repetida na D44 sem alterações)

Os ensaios C01 a C06 do pedido chamam-se aqui VC01 a VC06, porque C01 a C03 já existiam.

| Ensaio | Resultado |
|---|---|
| V01 Par atual | `ACEITE`; nenhum dado muda |
| V02 a V04 Oferta, produto ou ambos alterados antes | `RECUSADO` |
| V05 e V06 A → B → A na oferta ou no produto | `RECUSADO` |
| V07 Produto trocado, com revisões iguais | `RECUSADO` |
| V08 e V09 Oferta ou produto inexistente, parâmetros nulos | `RECUSADO` |
| V10 Gravação não material | `ACEITE` |
| VC01 Oferta em alteração | A validação espera e recusa |
| VC02 Validação primeiro | `ACEITE`; a alteração espera; depois, o mesmo par é recusado |
| VC03 Produto em alteração | A validação espera e recusa |
| VC04 Troca de produto ao mesmo tempo | Associação antiga recusada; troca completa |
| VC05 Quem edita bloqueia pelas duas ordens | Sem bloqueio mútuo; quem edita não fica preso |
| VC06 Alteração desfeita | A validação espera e aceita |
| VC07 Duas validações ao mesmo tempo | As duas aceites, sem espera |
| VC08 `repeatable read` com linha alterada depois do início | `RECUSADO` |
| VC09 Produto apagado durante a validação | `RECUSADO` |
| VC10 Linha sempre ocupada | `RECUSADO`, em menos de 13 s |

### Decisão experimental (D44)

Os ensaios C01 a C06 do pedido chamam-se aqui DC01 a DC06.

| Ensaio | Resultado |
|---|---|
| A01 Par atual | `GRAVADA`, com o par visto; ofertas e produtos iguais |
| A02 a A04 Oferta ou produto desatualizado, produto trocado | `PAR_RECUSADO`; nada gravado |
| A05 Rollback depois de gravar | Nada gravado; a chave volta a servir |
| A06 Falha entre a validação e a gravação | Nada gravado |
| A07 A → B → A | `PAR_RECUSADO` |
| A08 Alteração não material | `GRAVADA` |
| A09 Gravar, alterar ou apagar sem a função | Recusado (`42501`) |
| A10 Chave nula ou vazia | Erro; nada gravado |
| D01 Pedido repetido | `REPETIDA`, com o mesmo `id` e a mesma data |
| D02 Mesma chave, cada dado diferente | `CHAVE_REUTILIZADA`; registo original igual |
| D03 Dois pedidos iguais ao mesmo tempo | Uma decisão |
| D04 Mesma chave, dados diferentes, ao mesmo tempo | Fica a primeira; a segunda é recusada |
| D05 Repetir depois de uma alteração material | `REPETIDA`; o par já não é válido |
| D06 Pedido novo com o par antigo | `PAR_RECUSADO` |
| D07 O primeiro de dois pedidos iguais é desfeito | O segundo valida e grava |
| D08 Chave ocupada mais de 2 s | `CHAVE_OCUPADA`; repetir depois funciona |
| DC01, DC03 e DC04 Oferta, produto ou associação em alteração | A decisão espera e recusa |
| DC02 e DC04 Decisão primeiro | A edição ou troca espera; fica gravado o par visto |
| DC05 Alteração desfeita | A decisão espera e grava |
| DC06 6 ligações, 30 chaves, 180 pedidos | 30 gravadas, 150 repetidas |
| DC07 Edição entre a validação e a gravação | A edição espera |
| DC08 `repeatable read` com a chave já gravada | Erro `23505`; sem duplicados |

### Ensaios de carga à parte, fora de `testes.sql`

- **Decisão experimental (D44):** duas rondas de 12 s com 12 ligações, a decidir, repetir, editar nas duas ordens e trocar produtos. Em 45 361 pedidos, 2612 decisões, cada uma com chave própria e relida dentro da transação: 0 duplicadas, 0 obsoletas, 0 bloqueios mútuos, 0 erros.

- **Validação (D42):** duas rondas de 12 s com 12 ligações, a editar nas duas ordens e a trocar produtos. Em 31 486 validações, 12 781 aceites, todas relidas dentro da transação: 0 aceites falsos, 0 bloqueios mútuos, 0 erros.
- **Contador (D40):** 8 ligações e 2000 alterações na mesma oferta (só a oferta), com o contador a passar de 1 para 2001.

## Limitações

1. **Apagar e recriar com o mesmo `id` volta a 1** (L01 na oferta, L03 no produto). Um ato antigo não pode ser herdado: a ligação que impede apagar ofertas e produtos com atos (17.1) tem de existir antes do primeiro ato.
2. **O `id` pode ser mudado pelo utilizador** (L02, testado na oferta), porque a permissão atual do projeto abrange todas as colunas. A mesma ligação tem de o impedir.
3. **Quem administra a base** pode desligar o trigger. Está fora do que isto protege.
4. **Conta diferenças de escrita:** um espaço a mais, ou `null` em vez de texto vazio, é uma alteração. Erra para o lado seguro.
5. **Ordem dos triggers:** o contador tem de ser o último `BEFORE` por ordem alfabética, daí o prefixo `zz_`. Um trigger posterior que mudasse um campo material não seria contado.
6. **Os contadores não bloqueiam nada.** A aprovação só fica protegida quando os atos guardarem as revisões e o servidor as comparar (Etapas C e D).
7. **Última gravação ganha:** duas edições do mesmo campo são contadas, mas a segunda substitui a primeira sem avisar.
8. **A validação não protege depois da transação** (ver "O que `ACEITE` não garante"). A D44 prova que validar e gravar cabem na mesma transação, mas só com uma decisão experimental; falta fazê-lo com o ato real (21.7).
9. **A validação pode demorar até 12 s** se uma linha estiver sempre ocupada. O valor para produção está por decidir. Na decisão experimental somam-se até 2 s de espera pela chave.
10. **A função só evita os seus próprios bloqueios mútuos.** Duas edições que mexam na oferta e no produto por ordens contrárias podem bloquear-se entre si, e quem validar várias ofertas na mesma transação também.
    O mesmo pode acontecer se duas transações decidirem sobre a mesma oferta e **depois** a editarem: quem grava uma decisão não deve editar a oferta nem o produto na mesma transação.
11. **As decisões não protegem a oferta nem o produto:** a tabela experimental não tem chaves estrangeiras, e ambos podem ser apagados depois.
12. **Falta a titularidade.** A chave de idempotência é global e a função não sabe quem pede. No ato real, a chave tem de ser única **por utilizador** e o dono verificado antes de devolver um registo antigo; sem isso, uma chave repetida podia mostrar a decisão de outra conta.
13. **A função corre com os direitos do dono da estrutura** (`security definer`). No projeto real, quem a pode chamar é uma decisão de segurança por tomar.
14. **Não verificado:** comportamento no Supabase, com RLS, contas reais, dados existentes e a versão de PostgreSQL do projeto.

## Dependências da migração 1

- Autorização própria do proprietário.
- Os dois contadores, criados desde o início.
- Contrato de entrega (20.13) na lista de campos, desde a criação das colunas.
- `atos_oferta`, com a ligação que impede apagar e com a gravação fechada (T1 e T1.1).
- Validação do par e gravação do ato na mesma transação (D44), com verificação do dono e chave de idempotência por utilizador.
- Decidir se cada ato guarda uma ou duas revisões (22.3). Este protótipo mostra que o par funciona, mas não decide.
- Decidir se um valor falso no `INSERT` é ignorado, como aqui, ou recusado. A 21.6 propõe ignorá-lo sempre; este protótipo recusa-o no `UPDATE`, para a tentativa não passar em silêncio.
- Ensaio na base de testes antes de qualquer outra.
