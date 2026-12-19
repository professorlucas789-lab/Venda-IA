# VendaFlow AI - Etapa C.5 - Passo 2 de 3 - provas por HTTP (V1, V2, EC4, C1-C5)
# Onde correr: Windows PowerShell no PC do PO. Copiar o ficheiro inteiro e colar na janela.
# Destino: SO o projeto de TESTES (vendaflow-testes). O script recusa qualquer outro endereco.
# Pede: chave publicavel, chave SECRETA (Read-Host -AsSecureString) e a conta de testes
# (janela Get-Credential). Nada e gravado em ficheiro; o historico fica desligado.
# Duracao: cerca de 12 minutos (a prova EC4 espera 10,5 minutos de proposito).
# Escreve no vendaflow-testes linhas sinteticas com agente 'vf_c5_*' e modelo 'vf-c5-sem-ia'.
# Nao chama a Anthropic. Nao toca na producao.

Set-PSReadLineOption -HistorySaveStyle SaveNothing -ErrorAction SilentlyContinue
& {
$ErrorActionPreference = 'Stop'
$URL_TESTES = 'https://xgslodqvuzpithhmpnwg.supabase.co'
$Url = 'https://xgslodqvuzpithhmpnwg.supabase.co'
if ($Url -ne $URL_TESTES) { throw 'Endereco diferente do projeto de testes. Nada foi feito.' }
$INV = [Globalization.CultureInfo]::InvariantCulture
$ESPERA_EC4_SEG = 630

# ---------------- ENTRADAS ----------------
$pub = (Read-Host 'Chave PUBLICAVEL do vendaflow-testes (sb_publishable_...)').Trim()
$segSec = Read-Host 'Chave SECRETA do vendaflow-testes (sb_secret_...)' -AsSecureString
$cred = Get-Credential -Message 'Conta de TESTES do vendaflow-testes: utilizador = email, palavra-passe = a da conta'
# ------------------------------------------

$chave = $null; $senha = $null; $http = $null; $token = $null
try {
  $chave = ([Net.NetworkCredential]::new('', $segSec).Password).Trim()
  $senha = $cred.GetNetworkCredential().Password
  $email = $cred.UserName
  Write-Host ("Chave publicavel com formato certo: {0}" -f $pub.StartsWith('sb_publishable_'))
  Write-Host ("Chave secreta com formato certo:    {0}" -f $chave.StartsWith('sb_secret_'))
  if (-not $pub.StartsWith('sb_publishable_') -or -not $chave.StartsWith('sb_secret_')) { throw 'Formato de chave errado. Nada foi feito.' }

  Add-Type -AssemblyName System.Net.Http
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $http = New-Object System.Net.Http.HttpClient
  $http.Timeout = [TimeSpan]::FromSeconds(40)

  $resultados = New-Object System.Collections.ArrayList
  function Reg($id, $res, $det) {
    [void]$resultados.Add([pscustomobject]@{ Criterio = $id; Resultado = $res; Detalhe = $det })
    Write-Host ("  {0}: {1} | {2}" -f $id, $res, $det)
  }
  function N6($x) { ([decimal]::Round([decimal]$x, 6)).ToString('0.000000', $INV) }
  function JStr($s) { if ($null -eq $s) { 'null' } else { '"' + ($s -replace '\\', '\\' -replace '"', '\"') + '"' } }

  # Inicia um pedido sem esperar (devolve a tarefa). $modo: 'secreta' | 'sessao' | 'auth'
  function Iniciar($caminho, $corpo, $modo) {
    $m = [System.Net.Http.HttpRequestMessage]::new([System.Net.Http.HttpMethod]::Post, ($Url + $caminho))
    if ($modo -eq 'secreta') { [void]$m.Headers.TryAddWithoutValidation('apikey', $chave) }
    else { [void]$m.Headers.TryAddWithoutValidation('apikey', $pub) }
    if ($modo -eq 'sessao') { [void]$m.Headers.TryAddWithoutValidation('Authorization', 'Bearer ' + $token) }
    $m.Content = [System.Net.Http.StringContent]::new($corpo, [Text.Encoding]::UTF8, 'application/json')
    return $http.SendAsync($m)
  }
  function Ler($tarefa, $sw) {
    try { $r = $tarefa.Result } catch { return [pscustomobject]@{ Status = 0; Json = $null; Texto = $_.Exception.InnerException.Message; Ms = 0 } }
    $t = $r.Content.ReadAsStringAsync().Result
    $j = $null; try { $j = $t | ConvertFrom-Json } catch { }
    $ms = 0; if ($sw) { $ms = $sw.ElapsedMilliseconds }
    return [pscustomobject]@{ Status = [int]$r.StatusCode; Json = $j; Texto = $t; Ms = $ms }
  }
  function Rpc($fn, $corpo, $modo) { Ler (Iniciar ('/rest/v1/rpc/' + $fn) $corpo $modo) $null }

  function CorpoReserva($uid, $agente, $reserva, $k) {
    '{"p_user_id":"' + $uid + '","p_agente":"' + $agente + '","p_tipo":"vf_c5","p_modelo":"vf-c5-sem-ia","p_custo_reservado":' + (N6 $reserva) + ',"p_chave_idempotencia":"' + $k + '"}'
  }
  function CorpoId($id, $uid) { '{"p_id":"' + $id + '","p_user_id":"' + $uid + '"}' }
  function CorpoConcluir($id, $uid, $tin, $tout, $custo) {
    '{"p_id":"' + $id + '","p_user_id":"' + $uid + '","p_modelo":"vf-c5-sem-ia","p_tokens_entrada":' + $tin + ',"p_tokens_saida":' + $tout + ',"p_custo_estimado":' + (N6 $custo) + ',"p_pedido_anthropic_id":null}'
  }
  function CorpoFalharNao($id, $uid) { '{"p_id":"' + $id + '","p_user_id":"' + $uid + '","p_erro":"teste C.5: fecho sem chamada a IA","p_consumiu":"nao"}' }
  function NovaChave() { [guid]::NewGuid().ToString() }

  # ---- Login da conta de testes (so para obter a sessao e o id) ----
  $corpoLogin = '{"email":' + (JStr $email) + ',"password":' + (JStr $senha) + '}'
  $login = Ler (Iniciar '/auth/v1/token?grant_type=password' $corpoLogin 'auth') $null
  $senha = $null
  if ($login.Status -ne 200 -or -not $login.Json.access_token) { throw ("Login falhou (HTTP {0}). Nada foi escrito." -f $login.Status) }
  $token = $login.Json.access_token
  $uid = [string]$login.Json.user.id
  Write-Host ("Login: OK (utilizador ...{0})" -f $uid.Substring($uid.Length - 4))
  $inicio = Get-Date
  Write-Host ("Inicio: {0} UTC" -f $inicio.ToUniversalTime().ToString('yyyy-MM-dd HH:mm:ss', $INV))

  # ---- C5-1 (V1): reserva com a chave secreta. Esta execucao serve tambem a EC4. ----
  Write-Host 'V1 / EC4 (inicio)'
  $kEc4 = NovaChave
  $r = Rpc 'reservar_execucao' (CorpoReserva $uid 'vf_c5_ec4' 0.01 $kEc4) 'secreta'
  $idEc4 = $null
  if ($r.Status -eq 200 -and $r.Json.id -and $r.Json.permitido -eq $true) {
    $idEc4 = [string]$r.Json.id
    Reg 'C5-1' 'PASS' ("HTTP 200, permitido=true, gasto_dia antes={0}" -f (N6 $r.Json.gasto_dia))
  } else { Reg 'C5-1' 'FAIL' ("HTTP {0} {1}" -f $r.Status, $r.Texto) }
  $statusV1 = $r.Status
  $tEc4 = Get-Date
  if ($idEc4) {
    $ri = Rpc 'iniciar_execucao' (CorpoId $idEc4 $uid) 'secreta'
    if (-not ($ri.Status -eq 200 -and $ri.Json.ok -eq $true)) { Write-Host ("  aviso: iniciar EC4 deu HTTP {0} {1}" -f $ri.Status, $ri.Texto); $idEc4 = $null }
  }

  # ---- C5-2 (V1): a mesma RPC com a sessao do utilizador tem de ser recusada ----
  $r = Rpc 'reservar_execucao' (CorpoReserva $uid 'vf_c5_v1_sessao' 0.01 (NovaChave)) 'sessao'
  $codigo = ''; if ($r.Json) { $codigo = $r.Json.code }
  if ($statusV1 -ne 200) { Reg 'C5-2' 'NAO_VERIFICADO' ("a chamada com a chave secreta falhou (HTTP {0}); a recusa com a sessao (HTTP {1}) nao prova nada" -f $statusV1, $r.Status) }
  elseif ($r.Status -ge 400 -and $r.Status -lt 500 -and $codigo -ne 'PGRST202') { Reg 'C5-2' 'PASS' ("recusada: HTTP {0}, codigo {1} (o SQL confirma 0 linhas)" -f $r.Status, $codigo) }
  else { Reg 'C5-2' 'FAIL' ("HTTP {0} {1}" -f $r.Status, $r.Texto) }

  # ---- C5-3 (V2): valores efetivos no caminho service_role ----
  Write-Host 'V2'
  $r = Rpc 'vf_c5_diagnostico' '{}' 'secreta'
  if ($r.Status -eq 200 -and $r.Json) {
    $uidNulo = ($null -eq $r.Json.auth_uid)
    $res = 'PASS'; if (-not $uidNulo) { $res = 'FAIL' }
    Reg 'C5-3' $res ("statement_timeout={0} lock_timeout={1} papel={2} auth.uid() nulo={3} (falta o SQL confirmar que a funcao foi apagada)" -f $r.Json.statement_timeout, $r.Json.lock_timeout, $r.Json.papel, $uidNulo)
  } else { Reg 'C5-3' 'FAIL' ("HTTP {0} {1}" -f $r.Status, $r.Texto) }

  # ---- C5-5 (C2): 2 pedidos em paralelo com a MESMA chave ----
  Write-Host 'C2'
  $k = NovaChave
  $t1 = Iniciar '/rest/v1/rpc/reservar_execucao' (CorpoReserva $uid 'vf_c5_c2' 0.01 $k) 'secreta'
  $t2 = Iniciar '/rest/v1/rpc/reservar_execucao' (CorpoReserva $uid 'vf_c5_c2' 0.01 $k) 'secreta'
  $a = Ler $t1 $null; $b = Ler $t2 $null
  if ($a.Status -eq 200 -and $b.Status -eq 200 -and $a.Json.id -eq $b.Json.id -and (($a.Json.repetido -eq $true) -xor ($b.Json.repetido -eq $true))) {
    Reg 'C5-5' 'PASS' ("o mesmo id nas 2 respostas, uma com repetido=true (o SQL confirma 1 linha)")
    [void](Rpc 'falhar_execucao' (CorpoFalharNao ([string]$a.Json.id) $uid) 'secreta')
  } else { Reg 'C5-5' 'FAIL' ("A: HTTP {0} {1} | B: HTTP {2} {3}" -f $a.Status, $a.Texto, $b.Status, $b.Texto) }

  # ---- C5-6 (C3): concluir 2 vezes em paralelo, com tokens diferentes ----
  Write-Host 'C3'
  $r = Rpc 'reservar_execucao' (CorpoReserva $uid 'vf_c5_c3' 0.01 (NovaChave)) 'secreta'
  if ($r.Status -eq 200 -and $r.Json.permitido -eq $true) {
    $id3 = [string]$r.Json.id
    [void](Rpc 'iniciar_execucao' (CorpoId $id3 $uid) 'secreta')
    $t1 = Iniciar '/rest/v1/rpc/concluir_execucao' (CorpoConcluir $id3 $uid 10 5 0.000140) 'secreta'
    $t2 = Iniciar '/rest/v1/rpc/concluir_execucao' (CorpoConcluir $id3 $uid 20 7 0.000220) 'secreta'
    $a = Ler $t1 $null; $b = Ler $t2 $null
    $okA = ($a.Status -eq 200 -and $a.Json.ok -eq $true); $okB = ($b.Status -eq 200 -and $b.Json.ok -eq $true)
    $jaA = ($a.Status -eq 200 -and $a.Json.motivo -eq 'ja_concluida'); $jaB = ($b.Status -eq 200 -and $b.Json.motivo -eq 'ja_concluida')
    if (($okA -and $jaB) -or ($okB -and $jaA)) {
      $venc = '10+5 tokens, $0.000140'; if ($okB) { $venc = '20+7 tokens, $0.000220' }
      Reg 'C5-6' 'PASS' ("1 ok e 1 ja_concluida; venceu: {0} (o SQL confirma os valores)" -f $venc)
    } else { Reg 'C5-6' 'FAIL' ("A: HTTP {0} {1} | B: HTTP {2} {3}" -f $a.Status, $a.Texto, $b.Status, $b.Texto) }
  } else { Reg 'C5-6' 'FAIL' ("reserva inicial: HTTP {0} {1}" -f $r.Status, $r.Texto) }

  # ---- C5-7 (C5): reserva enquanto outro pedido retem o bloqueio dos limites ----
  Write-Host 'C5 (bloqueio retido)'
  $tB = Iniciar '/rest/v1/rpc/vf_c5_reter_bloqueio' '{"p_segundos":7}' 'secreta'
  Start-Sleep -Milliseconds 800
  $sw = [Diagnostics.Stopwatch]::StartNew()
  $tR = Iniciar '/rest/v1/rpc/reservar_execucao' (CorpoReserva $uid 'vf_c5_c5' 0.01 (NovaChave)) 'secreta'
  $rr = Ler $tR $sw
  $rb = Ler $tB $null
  $codR = ''; if ($rr.Json) { $codR = $rr.Json.code }
  if ($rb.Status -ne 200) { Reg 'C5-7' 'NAO_VERIFICADO' ("o pedido que retem o bloqueio falhou: HTTP {0} {1}" -f $rb.Status, $rb.Texto) }
  elseif ($rr.Status -ge 400 -and ($codR -eq '55P03' -or $codR -eq '57014')) { Reg 'C5-7' 'PASS' ("recusada em {0} ms: HTTP {1}, codigo {2} (o SQL confirma 0 linhas)" -f $rr.Ms, $rr.Status, $codR) }
  else {
    Reg 'C5-7' 'FAIL' ("HTTP {0} em {1} ms: {2}" -f $rr.Status, $rr.Ms, $rr.Texto)
    if ($rr.Status -eq 200 -and $rr.Json.permitido -eq $true) { [void](Rpc 'falhar_execucao' (CorpoFalharNao ([string]$rr.Json.id) $uid) 'secreta') }
  }

  # ---- C5-4 (EC4): esperar que a reserva iniciada passe dos 10 minutos ----
  if ($idEc4) {
    $falta = $ESPERA_EC4_SEG - [int]((Get-Date) - $tEc4).TotalSeconds
    while ($falta -gt 0) {
      Write-Host ("EC4: a esperar {0} s (nao feche a janela)..." -f $falta)
      $passo = [Math]::Min(60, $falta); Start-Sleep -Seconds $passo; $falta -= $passo
    }
    $r = Rpc 'reservar_execucao' (CorpoReserva $uid 'vf_c5_ec4b' 0.01 (NovaChave)) 'secreta'
    if ($r.Status -eq 200 -and $r.Json.permitido -eq $true) { [void](Rpc 'falhar_execucao' (CorpoFalharNao ([string]$r.Json.id) $uid) 'secreta') }
    # So uma execucao em por_reconciliar aceita a reconciliacao: e a prova por HTTP do estado.
    $corpoRec = '{"p_id":"' + $idEc4 + '","p_user_id":"' + $uid + '","p_custo_confirmado":0,"p_estado_final":"falhou","p_nota":"Teste C.5 (EC4): execucao sintetica, nunca chamou a IA."}'
    $rc = Rpc 'reconciliar_execucao' $corpoRec 'secreta'
    if ($rc.Status -eq 200 -and $rc.Json.ok -eq $true) { Reg 'C5-4' 'PASS' 'estava em por_reconciliar e foi reconciliada como falhou, custo 0 (o SQL confirma custo_assumido=0.010000)' }
    else { Reg 'C5-4' 'FAIL' ("reconciliar: HTTP {0} {1}" -f $rc.Status, $rc.Texto) }
  } else { Reg 'C5-4' 'NAO_VERIFICADO' 'a reserva inicial da EC4 nao foi criada ou iniciada' }

  # ---- Preparacao do C1: gasto do dia em exatamente $3.00, com execucoes concluidas ----
  Write-Host 'C1 (preparacao: gasto do dia = 3.000000)'
  $alvo = [decimal]3.00; $pronto = $false; $semente = 0
  for ($i = 0; $i -lt 12 -and -not $pronto; $i++) {
    $r = Rpc 'reservar_execucao' (CorpoReserva $uid 'vf_c5_semente' 0.50 (NovaChave)) 'secreta'
    if (-not ($r.Status -eq 200 -and $r.Json.permitido -eq $true)) { break }
    $id = [string]$r.Json.id; $g = [decimal]$r.Json.gasto_dia
    $s = [Math]::Min([decimal]0.50, $alvo - $g)
    if ($s -le 0) { [void](Rpc 'falhar_execucao' (CorpoFalharNao $id $uid) 'secreta'); break }
    [void](Rpc 'iniciar_execucao' (CorpoId $id $uid) 'secreta')
    $tin = [int][Math]::Ceiling($s * 100000)
    $rc = Rpc 'concluir_execucao' (CorpoConcluir $id $uid $tin 0 $s) 'secreta'
    if (-not ($rc.Status -eq 200 -and $rc.Json.ok -eq $true)) { Write-Host ("  aviso: semente HTTP {0} {1}" -f $rc.Status, $rc.Texto); break }
    $semente++
    if ($g + $s -eq $alvo) { $pronto = $true }
  }

  if (-not $pronto) {
    Reg 'C5-8' 'NAO_VERIFICADO' 'nao foi possivel por o gasto do dia em exatamente $3.00 (o dia ja passava de $3.00?)'
    Reg 'C5-9' 'NAO_VERIFICADO' 'depende da preparacao do C1'
  } else {
    # ---- C5-8 (C1): 10 reservas de $0.50 em paralelo ----
    Write-Host ("C1 ({0} execucoes de preparacao)" -f $semente)
    $tarefas = @(); for ($i = 0; $i -lt 10; $i++) { $tarefas += Iniciar '/rest/v1/rpc/reservar_execucao' (CorpoReserva $uid 'vf_c5_c1' 0.50 (NovaChave)) 'secreta' }
    $resp = @($tarefas | ForEach-Object { Ler $_ $null })
    $aceites = @($resp | Where-Object { $_.Status -eq 200 -and $_.Json.permitido -eq $true })
    $bloq = @($resp | Where-Object { $_.Status -eq 200 -and $_.Json.permitido -eq $false -and $_.Json.motivo -eq 'dia' })
    $gastos = @($aceites | ForEach-Object { N6 $_.Json.gasto_dia } | Sort-Object)
    $gEsp = '3.000000,3.500000,4.000000,4.500000'
    if ($aceites.Count -eq 4 -and $bloq.Count -eq 6 -and ($gastos -join ',') -eq $gEsp) { Reg 'C5-8' 'PASS' ("4 aceites (gasto_dia {0}) e 6 bloqueadas por 'dia'" -f ($gastos -join ' / ')) }
    else { Reg 'C5-8' 'FAIL' ("aceites={0} bloqueadas_dia={1} gastos={2} outros={3}" -f $aceites.Count, $bloq.Count, ($gastos -join ' / '), (10 - $aceites.Count - $bloq.Count)) }

    # ---- C5-9 (C4): concluir uma reserva ao mesmo tempo que 3 reservas novas de $0.4996 ----
    Write-Host 'C4'
    if ($aceites.Count -ge 1) {
      $idA = [string]$aceites[0].Json.id
      [void](Rpc 'iniciar_execucao' (CorpoId $idA $uid) 'secreta')
      $tC = Iniciar '/rest/v1/rpc/concluir_execucao' (CorpoConcluir $idA $uid 40 0 0.0004) 'secreta'
      $t4 = @(); for ($i = 0; $i -lt 3; $i++) { $t4 += Iniciar '/rest/v1/rpc/reservar_execucao' (CorpoReserva $uid 'vf_c5_c4' 0.4996 (NovaChave)) 'secreta' }
      $rC = Ler $tC $null
      $r4 = @($t4 | ForEach-Object { Ler $_ $null })
      $ac4 = @($r4 | Where-Object { $_.Status -eq 200 -and $_.Json.permitido -eq $true })
      $acima = @($ac4 | Where-Object { ([decimal]$_.Json.gasto_dia + [decimal]0.4996) -gt [decimal]5.00 })
      $erros = @($r4 | Where-Object { $_.Status -ne 200 })
      if ($rC.Status -eq 200 -and $rC.Json.ok -eq $true -and $ac4.Count -le 1 -and $acima.Count -eq 0 -and $erros.Count -eq 0) {
        Reg 'C5-9' 'PASS' ("aceites={0} (maximo 1); nenhum aceite passa de 5.000000 (o SQL confirma)" -f $ac4.Count)
      } else { Reg 'C5-9' 'FAIL' ("concluir HTTP {0} ok={1}; aceites={2}; acima do limite={3}; erros={4}" -f $rC.Status, $rC.Json.ok, $ac4.Count, $acima.Count, $erros.Count) }
      foreach ($x in $ac4) { [void](Rpc 'falhar_execucao' (CorpoFalharNao ([string]$x.Json.id) $uid) 'secreta') }
      foreach ($x in @($aceites | Select-Object -Skip 1)) { [void](Rpc 'falhar_execucao' (CorpoFalharNao ([string]$x.Json.id) $uid) 'secreta') }
    } else { Reg 'C5-9' 'NAO_VERIFICADO' 'o C1 nao deixou nenhuma reserva aceite para concluir' }
  }

  Write-Host ''
  Write-Host ('Fim: {0} UTC' -f (Get-Date).ToUniversalTime().ToString('yyyy-MM-dd HH:mm:ss', $INV))
  $p = @($resultados | Where-Object Resultado -eq 'PASS').Count
  $f = @($resultados | Where-Object Resultado -eq 'FAIL').Count
  $n = @($resultados | Where-Object Resultado -eq 'NAO_VERIFICADO').Count
  Write-Host ("RESUMO HTTP: PASS={0} FAIL={1} NAO_VERIFICADO={2}  (falta o passo 3: C5_verificacao.sql)" -f $p, $f, $n)
}
catch {
  Write-Host ('PARAGEM: ' + $_.Exception.Message)
}
finally {
  $chave = $null; $senha = $null; $token = $null; $pub = $null
  if ($http) { $http.Dispose() }
  Remove-Variable segSec, cred -ErrorAction SilentlyContinue
  Write-Host ('Segredos na memoria do script: {0}' -f [int]([bool]$chave -or [bool]$senha -or [bool]$token))
}
}
