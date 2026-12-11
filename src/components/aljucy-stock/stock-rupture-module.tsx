"use client";

import { FormEvent, useMemo, useState } from "react";

type SupplierType = "cash" | "credit";
type RequestStatus = "pendente" | "concluido";
type ActiveTab = "cash" | "credit";

type Supplier = {
  id: string;
  label: string;
  shortLabel: string;
  type: SupplierType;
};

type StockRequest = {
  id: string;
  medicine: string;
  quantity: number;
  supplierId: string;
  supplier: string;
  type: SupplierType;
  cashCost: number;
  status: RequestStatus;
  createdAt: string;
};

const DAILY_CASH_LIMIT = 25_000;

const suppliers: Supplier[] = [
  {
    id: "indiano",
    label: "Indiano (Afecta o teto de cash)",
    shortLabel: "Indiano",
    type: "cash"
  },
  {
    id: "mia-farma",
    label: "Crédito - Mia Farma",
    shortLabel: "Mia Farma",
    type: "credit"
  },
  {
    id: "prince-farma",
    label: "Crédito - Prince Farma",
    shortLabel: "Prince Farma",
    type: "credit"
  },
  {
    id: "gulbab",
    label: "Crédito - Gulbab",
    shortLabel: "Gulbab",
    type: "credit"
  },
  {
    id: "shalina",
    label: "Crédito - Shalina",
    shortLabel: "Shalina",
    type: "credit"
  }
];

const creditSuppliers = suppliers.filter((supplier) => supplier.type === "credit");

const kwanzaFormatter = new Intl.NumberFormat("pt-AO", {
  currency: "AOA",
  maximumFractionDigits: 2,
  minimumFractionDigits: 2,
  style: "currency"
});

function formatKwanza(value: number) {
  return kwanzaFormatter.format(value).replace("AOA", "Kz").trim();
}

function getNumericValue(value: string) {
  return Number(value.replace(",", "."));
}

export function StockRuptureModule() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("cash");
  const [medicine, setMedicine] = useState("");
  const [quantity, setQuantity] = useState("");
  const [supplierId, setSupplierId] = useState(suppliers[0].id);
  const [unitCashCost, setUnitCashCost] = useState("");
  const [cashRequests, setCashRequests] = useState<StockRequest[]>([]);
  const [creditRequests, setCreditRequests] = useState<StockRequest[]>([]);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const selectedSupplier = suppliers.find((supplier) => supplier.id === supplierId) ?? suppliers[0];
  const requestedQuantity = getNumericValue(quantity);
  const requestedUnitCost = getNumericValue(unitCashCost);
  const estimatedCashCost =
    selectedSupplier.type === "cash" && requestedQuantity > 0 && requestedUnitCost > 0
      ? requestedQuantity * requestedUnitCost
      : 0;

  const cashSpentToday = useMemo(
    () => cashRequests.reduce((total, request) => total + request.cashCost, 0),
    [cashRequests]
  );
  const cashRemaining = DAILY_CASH_LIMIT - cashSpentToday;
  const cashProgress = Math.min((cashSpentToday / DAILY_CASH_LIMIT) * 100, 100);
  const dailyLimitReached = cashRemaining <= 0;
  const requestWouldExceedLimit = selectedSupplier.type === "cash" && estimatedCashCost > cashRemaining;
  const pendingCashCount = cashRequests.filter((request) => request.status === "pendente").length;

  function resetForm() {
    setMedicine("");
    setQuantity("");
    setUnitCashCost("");
    setSupplierId(suppliers[0].id);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const cleanMedicine = medicine.trim();

    if (!cleanMedicine) {
      setFeedback({ type: "error", message: "Informe o nome do medicamento e a dosagem." });
      return;
    }

    if (!Number.isFinite(requestedQuantity) || requestedQuantity <= 0) {
      setFeedback({ type: "error", message: "Informe uma quantidade procurada válida." });
      return;
    }

    if (selectedSupplier.type === "cash") {
      if (!Number.isFinite(requestedUnitCost) || requestedUnitCost <= 0) {
        setFeedback({ type: "error", message: "Informe o preço estimado unitário para compra cash." });
        return;
      }

      if (estimatedCashCost > cashRemaining) {
        setFeedback({
          type: "error",
          message: "Atenção: Limite diário de cash atingido!"
        });
        return;
      }
    }

    const stockRequest: StockRequest = {
      id: crypto.randomUUID(),
      medicine: cleanMedicine,
      quantity: requestedQuantity,
      supplierId: selectedSupplier.id,
      supplier: selectedSupplier.shortLabel,
      type: selectedSupplier.type,
      cashCost: selectedSupplier.type === "cash" ? estimatedCashCost : 0,
      status: "pendente",
      createdAt: new Date().toLocaleTimeString("pt-AO", {
        hour: "2-digit",
        minute: "2-digit"
      })
    };

    if (selectedSupplier.type === "cash") {
      setCashRequests((requests) => [stockRequest, ...requests]);
      setActiveTab("cash");
      setFeedback({
        type: "success",
        message: `Ruptura registada em cash. Saldo restante: ${formatKwanza(cashRemaining - estimatedCashCost)}.`
      });
    } else {
      setCreditRequests((requests) => [stockRequest, ...requests]);
      setActiveTab("credit");
      setFeedback({
        type: "success",
        message: `Pedido adicionado à lista mensal de ${selectedSupplier.shortLabel}.`
      });
    }

    resetForm();
  }

  function removeCashRequest(requestId: string) {
    setCashRequests((requests) => requests.filter((request) => request.id !== requestId));
    setFeedback({ type: "success", message: "Item cash removido. O saldo foi recalculado." });
  }

  function completeCashRequest(requestId: string) {
    setCashRequests((requests) =>
      requests.map((request) => (request.id === requestId ? { ...request, status: "concluido" } : request))
    );
    setFeedback({ type: "success", message: "Compra marcada como concluída." });
  }

  function removeCreditRequest(requestId: string) {
    setCreditRequests((requests) => requests.filter((request) => request.id !== requestId));
    setFeedback({ type: "success", message: "Pedido a crédito removido da lista mensal." });
  }

  return (
    <div className="space-y-6">
      <SummaryCards
        cashProgress={cashProgress}
        cashRemaining={cashRemaining}
        cashSpentToday={cashSpentToday}
        dailyLimitReached={dailyLimitReached}
      />

      {(dailyLimitReached || requestWouldExceedLimit) && (
        <div className="rounded-3xl border border-red-500/40 bg-red-500/10 px-5 py-4 text-sm font-semibold text-red-200">
          Atenção: Limite diário de cash atingido!
        </div>
      )}

      <section className="rounded-[2rem] border border-border bg-panel p-3 shadow-2xl shadow-black/20">
        <div className="grid gap-2 rounded-[1.5rem] bg-background p-2 md:grid-cols-2">
          <TabButton
            active={activeTab === "cash"}
            count={cashRequests.length}
            label="Registo de Ruptura & Compras Cash"
            onClick={() => setActiveTab("cash")}
          />
          <TabButton
            active={activeTab === "credit"}
            count={creditRequests.length}
            label="Lista de Pedidos a Crédito"
            onClick={() => setActiveTab("credit")}
          />
        </div>

        <div className="p-3 sm:p-5">
          {activeTab === "cash" ? (
            <CashManagementSection
              dailyLimitReached={dailyLimitReached}
              estimatedCashCost={estimatedCashCost}
              feedback={feedback}
              medicine={medicine}
              onCompleteCashRequest={completeCashRequest}
              onMedicineChange={setMedicine}
              onQuantityChange={setQuantity}
              onRemoveCashRequest={removeCashRequest}
              onSubmit={handleSubmit}
              onSupplierChange={setSupplierId}
              onUnitCashCostChange={setUnitCashCost}
              pendingCashCount={pendingCashCount}
              quantity={quantity}
              requests={cashRequests}
              selectedSupplier={selectedSupplier}
              supplierId={supplierId}
              unitCashCost={unitCashCost}
            />
          ) : (
            <CreditRequestsSection requests={creditRequests} onRemoveCreditRequest={removeCreditRequest} />
          )}
        </div>
      </section>
    </div>
  );
}

type SummaryCardsProps = {
  cashSpentToday: number;
  cashRemaining: number;
  cashProgress: number;
  dailyLimitReached: boolean;
};

function SummaryCards({ cashSpentToday, cashRemaining, cashProgress, dailyLimitReached }: SummaryCardsProps) {
  const cards = [
    {
      label: "Teto Diário Cash",
      value: formatKwanza(DAILY_CASH_LIMIT),
      helper: "Limite fixo para compras indianas",
      tone: "neutral"
    },
    {
      label: "Gasto Atual em Cash",
      value: formatKwanza(cashSpentToday),
      helper: `${cashProgress.toFixed(0)}% do teto usado`,
      tone: "neutral"
    },
    {
      label: "Saldo Restante",
      value: formatKwanza(cashRemaining),
      helper: dailyLimitReached ? "Limite atingido" : "Disponível para novas compras",
      tone: dailyLimitReached ? "danger" : "success"
    }
  ];

  return (
    <section className="grid gap-4 md:grid-cols-3">
      {cards.map((card) => (
        <article
          className={`rounded-[2rem] border p-6 ${
            card.tone === "danger" ? "border-red-500/40 bg-red-500/10" : "border-border bg-panel"
          }`}
          key={card.label}
        >
          <p className="text-sm font-medium text-muted">{card.label}</p>
          <p className={`mt-4 text-3xl font-semibold tracking-[-0.05em] ${card.tone === "danger" ? "text-red-200" : ""}`}>
            {card.value}
          </p>
          <p className={`mt-3 text-sm ${card.tone === "success" ? "text-accent" : "text-muted"}`}>{card.helper}</p>
          {card.label === "Gasto Atual em Cash" && (
            <div className="mt-5 h-2 overflow-hidden rounded-full bg-background">
              <div
                className={`h-full rounded-full transition-all ${cashProgress >= 100 ? "bg-red-400" : "bg-accent"}`}
                style={{ width: `${cashProgress}%` }}
              />
            </div>
          )}
        </article>
      ))}
    </section>
  );
}

type TabButtonProps = {
  active: boolean;
  label: string;
  count: number;
  onClick: () => void;
};

function TabButton({ active, label, count, onClick }: TabButtonProps) {
  return (
    <button
      className={`flex items-center justify-between rounded-[1.1rem] px-4 py-3 text-left text-sm font-semibold transition ${
        active ? "bg-panel text-foreground shadow-lg shadow-black/20" : "text-muted hover:bg-panel/60 hover:text-foreground"
      }`}
      onClick={onClick}
      type="button"
    >
      <span>{label}</span>
      <span className={`rounded-full px-3 py-1 text-xs ${active ? "bg-accent/10 text-accent" : "bg-panel text-muted"}`}>
        {count}
      </span>
    </button>
  );
}

type CashManagementSectionProps = {
  requests: StockRequest[];
  medicine: string;
  quantity: string;
  supplierId: string;
  unitCashCost: string;
  selectedSupplier: Supplier;
  estimatedCashCost: number;
  dailyLimitReached: boolean;
  pendingCashCount: number;
  feedback: { type: "success" | "error"; message: string } | null;
  onMedicineChange: (value: string) => void;
  onQuantityChange: (value: string) => void;
  onSupplierChange: (value: string) => void;
  onUnitCashCostChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onRemoveCashRequest: (requestId: string) => void;
  onCompleteCashRequest: (requestId: string) => void;
};

function CashManagementSection({
  requests,
  medicine,
  quantity,
  supplierId,
  unitCashCost,
  selectedSupplier,
  estimatedCashCost,
  dailyLimitReached,
  pendingCashCount,
  feedback,
  onMedicineChange,
  onQuantityChange,
  onSupplierChange,
  onUnitCashCostChange,
  onSubmit,
  onRemoveCashRequest,
  onCompleteCashRequest
}: CashManagementSectionProps) {
  return (
    <div className="grid gap-6 xl:grid-cols-[0.82fr_1.18fr]">
      <section className="rounded-[1.5rem] border border-border bg-background/60 p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-accent">Registo de ruptura</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-[-0.04em]">Nova falta</h2>
          </div>
          <span className="rounded-full bg-panel px-3 py-1 text-xs text-muted">{pendingCashCount} pendentes</span>
        </div>

        <form className="mt-6 grid gap-4" onSubmit={onSubmit}>
          <label className="grid gap-2">
            <span className="text-sm font-medium text-muted">Nome do Medicamento e Dosagem</span>
            <input
              className="rounded-2xl border border-border bg-panel px-4 py-3 text-foreground outline-none transition placeholder:text-zinc-600 focus:border-accent"
              onChange={(event) => onMedicineChange(event.target.value)}
              placeholder="Ex: Amoxicilina 500mg"
              value={medicine}
            />
          </label>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="grid gap-2">
              <span className="text-sm font-medium text-muted">Quantidade Procurada</span>
              <input
                className="rounded-2xl border border-border bg-panel px-4 py-3 text-foreground outline-none transition placeholder:text-zinc-600 focus:border-accent"
                min="1"
                onChange={(event) => onQuantityChange(event.target.value)}
                placeholder="Ex: 10"
                step="1"
                type="number"
                value={quantity}
              />
            </label>

            <label className="grid gap-2">
              <span className="text-sm font-medium text-muted">Origem/Fornecedor</span>
              <select
                className="rounded-2xl border border-border bg-panel px-4 py-3 text-foreground outline-none transition focus:border-accent"
                onChange={(event) => onSupplierChange(event.target.value)}
                value={supplierId}
              >
                {suppliers.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>
                    {supplier.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {selectedSupplier.type === "cash" && (
            <div className="grid gap-4 rounded-2xl border border-border bg-panel p-4 md:grid-cols-2">
              <label className="grid gap-2">
                <span className="text-sm font-medium text-muted">Preço estimado unitário cash</span>
                <input
                  className="rounded-2xl border border-border bg-background px-4 py-3 text-foreground outline-none transition placeholder:text-zinc-600 focus:border-accent"
                  min="1"
                  onChange={(event) => onUnitCashCostChange(event.target.value)}
                  placeholder="Ex: 750"
                  step="0.01"
                  type="number"
                  value={unitCashCost}
                />
              </label>
              <div className="rounded-2xl border border-border bg-background p-4">
                <p className="text-sm text-muted">Custo estimado</p>
                <p className="mt-2 text-2xl font-semibold tracking-[-0.04em]">{formatKwanza(estimatedCashCost)}</p>
              </div>
            </div>
          )}

          {feedback && (
            <div
              className={`rounded-2xl border p-4 text-sm font-medium ${
                feedback.type === "success"
                  ? "border-accent/40 bg-accent/10 text-accent"
                  : "border-red-500/40 bg-red-500/10 text-red-200"
              }`}
            >
              {feedback.message}
            </div>
          )}

          <button
            className="rounded-full bg-accent px-5 py-3 text-sm font-semibold text-background transition hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-50"
            disabled={dailyLimitReached && selectedSupplier.type === "cash"}
            type="submit"
          >
            Registar Falta
          </button>
        </form>
      </section>

      <section className="rounded-[1.5rem] border border-border bg-background/60 p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-accent">Compras Cash</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-[-0.04em]">Itens indianos do dia</h2>
          </div>
          <span className="rounded-full bg-panel px-3 py-1 text-xs text-muted">{requests.length} itens registados</span>
        </div>

        <CashRequestsTable
          onCompleteCashRequest={onCompleteCashRequest}
          onRemoveCashRequest={onRemoveCashRequest}
          requests={requests}
        />
      </section>
    </div>
  );
}

type CashRequestsTableProps = {
  requests: StockRequest[];
  onRemoveCashRequest: (requestId: string) => void;
  onCompleteCashRequest: (requestId: string) => void;
};

function CashRequestsTable({ requests, onRemoveCashRequest, onCompleteCashRequest }: CashRequestsTableProps) {
  if (requests.length === 0) {
    return (
      <div className="mt-5 rounded-2xl border border-dashed border-border p-6 text-sm text-muted">
        Ainda não há itens indianos registados hoje.
      </div>
    );
  }

  return (
    <div className="mt-5 overflow-hidden rounded-2xl border border-border">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-sm">
          <thead className="bg-panel text-left text-muted">
            <tr>
              <th className="px-4 py-3 font-medium">Nome</th>
              <th className="px-4 py-3 font-medium">Qtd</th>
              <th className="px-4 py-3 font-medium">Custo Estimado</th>
              <th className="px-4 py-3 font-medium">Estado</th>
              <th className="px-4 py-3 text-right font-medium">Acção</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {requests.map((request) => (
              <tr className="bg-background/70 align-middle" key={request.id}>
                <td className="px-4 py-4">
                  <p className="font-semibold text-foreground">{request.medicine}</p>
                  <p className="mt-1 text-xs text-muted">Registado às {request.createdAt}</p>
                </td>
                <td className="px-4 py-4 text-muted">{request.quantity}</td>
                <td className="px-4 py-4 font-semibold text-accent">{formatKwanza(request.cashCost)}</td>
                <td className="px-4 py-4">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-medium ${
                      request.status === "concluido"
                        ? "bg-accent/10 text-accent"
                        : "bg-yellow-500/10 text-yellow-200"
                    }`}
                  >
                    {request.status === "concluido" ? "Concluído" : "Pendente"}
                  </span>
                </td>
                <td className="px-4 py-4">
                  <div className="flex justify-end gap-2">
                    <button
                      className="rounded-full border border-border px-3 py-2 text-xs font-semibold text-foreground transition hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
                      disabled={request.status === "concluido"}
                      onClick={() => onCompleteCashRequest(request.id)}
                      type="button"
                    >
                      Concluir
                    </button>
                    <button
                      className="rounded-full border border-red-500/40 px-3 py-2 text-xs font-semibold text-red-200 transition hover:bg-red-500/10"
                      onClick={() => onRemoveCashRequest(request.id)}
                      type="button"
                    >
                      Remover
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

type CreditRequestsSectionProps = {
  requests: StockRequest[];
  onRemoveCreditRequest: (requestId: string) => void;
};

function CreditRequestsSection({ requests, onRemoveCreditRequest }: CreditRequestsSectionProps) {
  const groupedRequests = creditSuppliers.map((supplier) => ({
    supplier,
    requests: requests.filter((request) => request.supplierId === supplier.id)
  }));

  const totalCreditQuantity = requests.reduce((total, request) => total + request.quantity, 0);

  return (
    <section className="rounded-[1.5rem] border border-border bg-background/60 p-5">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm font-semibold text-accent">Pedido mensal</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-[-0.04em]">
            Pedidos a Solicitar aos Fornecedores de Crédito
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">
            Lista agrupada por fornecedor para facilitar o envio mensal por WhatsApp, chamada ou nota interna.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:min-w-72">
          <MetricPill label="Itens" value={requests.length.toString()} />
          <MetricPill label="Qtd total" value={totalCreditQuantity.toString()} />
        </div>
      </div>

      <div className="mt-6 grid gap-4">
        {groupedRequests.map(({ supplier, requests: supplierRequests }) => (
          <CreditSupplierTable
            key={supplier.id}
            onRemoveCreditRequest={onRemoveCreditRequest}
            requests={supplierRequests}
            supplierName={supplier.shortLabel}
          />
        ))}
      </div>
    </section>
  );
}

type MetricPillProps = {
  label: string;
  value: string;
};

function MetricPill({ label, value }: MetricPillProps) {
  return (
    <div className="rounded-2xl border border-border bg-panel px-4 py-3">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-xl font-semibold tracking-[-0.04em]">{value}</p>
    </div>
  );
}

type CreditSupplierTableProps = {
  supplierName: string;
  requests: StockRequest[];
  onRemoveCreditRequest: (requestId: string) => void;
};

function CreditSupplierTable({ supplierName, requests, onRemoveCreditRequest }: CreditSupplierTableProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-panel">
      <div className="flex items-center justify-between gap-4 px-4 py-4">
        <h3 className="font-semibold">{supplierName}</h3>
        <span className="rounded-full bg-background px-3 py-1 text-xs text-muted">{requests.length} itens</span>
      </div>

      {requests.length === 0 ? (
        <div className="border-t border-border px-4 py-5 text-sm text-muted">Sem pedidos registados para este fornecedor.</div>
      ) : (
        <div className="overflow-x-auto border-t border-border">
          <table className="w-full min-w-[620px] border-collapse text-sm">
            <thead className="bg-background/70 text-left text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Produto</th>
                <th className="px-4 py-3 font-medium">Qtd</th>
                <th className="px-4 py-3 font-medium">Registo</th>
                <th className="px-4 py-3 text-right font-medium">Acção</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {requests.map((request) => (
                <tr key={request.id}>
                  <td className="px-4 py-4 font-semibold">{request.medicine}</td>
                  <td className="px-4 py-4 text-muted">{request.quantity}</td>
                  <td className="px-4 py-4 text-muted">{request.createdAt}</td>
                  <td className="px-4 py-4 text-right">
                    <button
                      className="rounded-full border border-red-500/40 px-3 py-2 text-xs font-semibold text-red-200 transition hover:bg-red-500/10"
                      onClick={() => onRemoveCreditRequest(request.id)}
                      type="button"
                    >
                      Remover
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
