"use client";

import { useState } from "react";
import { Download, FileBarChart } from "lucide-react";
import { useCompany } from "@/components/company-context";
import { useToast } from "@/components/providers";
import { Alert, Button, Card, CardHeader, Input, PageHeader, Select } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import { csvDateTime, downloadCsv, fetchAll, type Cell } from "@/lib/csv";
import { EXPENSE_CATEGORY_LABEL, currentMonth, monthLabel, monthRange, toMonthlyResult } from "@/lib/finance";
import { PAYMENT_LABEL } from "@/lib/sales";

type ReportKey = "sales" | "payments" | "expenses" | "stock" | "result";

const STATUS: Record<string, string> = {
  completed: "Validée", cancelled: "Annulée", confirmed: "Confirmé", pending: "À vérifier", rejected: "Rejeté", verified: "Vérifié",
};

export default function RapportsPage() {
  const { company, myStores, can } = useCompany();
  const toast = useToast();
  const [month, setMonth] = useState(currentMonth);
  const [storeId, setStoreId] = useState("");
  const [busy, setBusy] = useState<ReportKey | null>(null);
  const canSales = can("sale.view") || can("report.view");
  const canFinance = can("finance.view") || can("profit.view");

  const { start, end } = monthRange(month);
  const from = `${start}T00:00:00+01:00`;
  const to = `${end}T00:00:00+01:00`;
  const storeName = myStores.find((s) => s.id === storeId)?.name;
  const suffix = `${month}${storeName ? "-" + storeName.replace(/[^\p{L}\p{N}]+/gu, "-") : ""}`;
  const slug = company.name.replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 40);

  async function run(key: ReportKey) {
    if (!navigator.onLine) return toast("Pas de connexion internet : les rapports sont lus sur le serveur.", "error");
    setBusy(key);
    const sb = supabase();
    try {
      let rows: Cell[][] = [];
      let header: string[] = [];
      let name = "";
      if (key === "sales") {
        type Row = {
          number: string; status: string; created_at: string; device_created_at: string | null; total: number;
          customers: { name: string } | null; stores: { name: string } | null;
          sale_items: { product_name: string; quantity: number; unit_symbol: string | null; unit_price: number; discount: number; line_total: number; unit_cost: number | null }[];
        };
        const data = await fetchAll<Row>((a, b) => {
          let q = sb.from("sales")
            .select("number, status, created_at, device_created_at, total, customers(name), stores(name), sale_items(product_name, quantity, unit_symbol, unit_price, discount, line_total, unit_cost)")
            .eq("company_id", company.id)
            .or(`and(device_created_at.gte.${from},device_created_at.lt.${to}),and(device_created_at.is.null,created_at.gte.${from},created_at.lt.${to})`)
            .order("created_at");
          if (storeId) q = q.eq("store_id", storeId);
          return q.range(a, b) as unknown as PromiseLike<{ data: Row[] | null; error: unknown }>;
        });
        header = ["Date", "N° vente", "Magasin", "Client", "Statut", "Article", "Quantité", "Unité", "Prix unitaire", "Remise", "Total ligne", "Coût unitaire", "Total vente"];
        rows = data.flatMap((s) =>
          (s.sale_items.length ? s.sale_items : [null]).map((i) => [
            csvDateTime(s.device_created_at ?? s.created_at), s.number, s.stores?.name, s.customers?.name ?? "Client de passage", STATUS[s.status] ?? s.status,
            i?.product_name, i?.quantity, i?.unit_symbol, i?.unit_price, i?.discount, i?.line_total, i?.unit_cost, s.total,
          ]),
        );
        name = "ventes";
      } else if (key === "payments") {
        type Row = { created_at: string; amount: number; method: string; reference: string | null; status: string; sales: { number: string; store_id: string } };
        const data = await fetchAll<Row>((a, b) => {
          let q = sb.from("sale_payments")
            .select("created_at, amount, method, reference, status, sales!inner(number, store_id)")
            .eq("company_id", company.id).gte("created_at", from).lt("created_at", to).order("created_at");
          if (storeId) q = q.eq("sales.store_id", storeId);
          return q.range(a, b) as unknown as PromiseLike<{ data: Row[] | null; error: unknown }>;
        });
        header = ["Date", "N° vente", "Moyen", "Montant", "Référence", "Vérification"];
        rows = data.map((p) => [csvDateTime(p.created_at), p.sales.number, PAYMENT_LABEL[p.method] ?? p.method, p.amount, p.reference, STATUS[p.status] ?? p.status]);
        name = "encaissements";
      } else if (key === "expenses") {
        type Row = { expense_date: string; category: string; description: string | null; amount: number; method: string | null; reference: string | null; status: string; stores: { name: string } | null };
        const data = await fetchAll<Row>((a, b) => {
          let q = sb.from("expenses").select("expense_date, category, description, amount, method, reference, status, stores(name)")
            .eq("company_id", company.id).gte("expense_date", start).lt("expense_date", end).order("expense_date");
          if (storeId) q = q.eq("store_id", storeId);
          return q.range(a, b) as unknown as PromiseLike<{ data: Row[] | null; error: unknown }>;
        });
        header = ["Date", "Magasin", "Catégorie", "Description", "Montant", "Moyen", "Référence", "Statut"];
        rows = data.map((e) => [
          e.expense_date.split("-").reverse().join("/"), e.stores?.name, EXPENSE_CATEGORY_LABEL[e.category] ?? e.category, e.description, e.amount,
          e.method ? PAYMENT_LABEL[e.method] ?? e.method : "", e.reference, e.status === "cancelled" ? "Annulée" : "Validée",
        ]);
        name = "depenses";
      } else if (key === "stock") {
        type Row = { quantity: number; stores: { name: string } | null; products: { name: string; sku: string | null; purchase_price: number | null; sale_price: number | null; status: string } | null };
        const data = await fetchAll<Row>((a, b) => {
          let q = sb.from("stock_levels").select("quantity, stores(name), products(name, sku, purchase_price, sale_price, status)").eq("company_id", company.id);
          if (storeId) q = q.eq("store_id", storeId);
          return q.range(a, b) as unknown as PromiseLike<{ data: Row[] | null; error: unknown }>;
        });
        header = ["Article", "Référence", "Magasin", "Quantité", "Prix d'achat", "Prix de vente", "Valeur au prix d'achat", "Statut"];
        rows = data
          .filter((r) => r.products)
          .sort((x, y) => x.products!.name.localeCompare(y.products!.name, "fr"))
          .map((r) => [
            r.products!.name, r.products!.sku, r.stores?.name, r.quantity, r.products!.purchase_price, r.products!.sale_price,
            r.products!.purchase_price != null ? Math.round(r.quantity * r.products!.purchase_price) : "", r.products!.status === "active" ? "Actif" : "Archivé",
          ]);
        name = "stock-" + new Date().toISOString().slice(0, 10);
      } else {
        const { data, error } = await sb.rpc("monthly_result", { p_company: company.id, p_month: `${month}-01`, ...(storeId ? { p_store: storeId } : {}) });
        if (error) throw error;
        const r = toMonthlyResult(data);
        header = ["Poste", "Montant (FCFA)"];
        rows = [
          ["Nombre de ventes", r.sales_count],
          ["Chiffre d'affaires", r.revenue],
          ["Coût des marchandises vendues", r.cogs],
          ["Marge brute", r.gross_margin],
          ...Object.entries(r.expenses_by_category).filter(([c]) => c !== "purchases").map(([c, v]) => [`Dépense : ${EXPENSE_CATEGORY_LABEL[c] ?? c}`, v] as Cell[]),
          ["Total dépenses de fonctionnement", r.operating_expenses],
          ["Pertes de stock (casse, perte, péremption)", r.stock_losses],
          ["Résultat net", r.net_result],
          ["", ""],
          ["Hors résultat : achats de marchandises (vont en stock)", r.merchandise_purchases],
          ["Hors résultat : crédit accordé aux clients", r.credit_granted],
          ["Hors résultat : dettes clients encaissées", r.debt_collected],
          ["À vérifier : Mobile Money non vérifié", r.momo_unverified],
          ["Lignes vendues sans prix d'achat", r.lines_without_cost],
          ["Ventes annulées (montant)", r.cancelled_amount],
        ];
        name = "resultat";
      }
      if (key !== "result" && rows.length === 0) {
        toast("Aucune donnée pour cette période.");
        return;
      }
      downloadCsv(`${slug}-${name}${key === "stock" ? (storeName ? "-" + storeName : "") : "-" + suffix}.csv`, header, rows);
      toast("Fichier téléchargé.", "success");
    } catch (e) {
      toast(humanError(e), "error");
    } finally {
      setBusy(null);
    }
  }

  const reports: { key: ReportKey; title: string; text: string; show: boolean }[] = [
    { key: "sales", title: "Ventes du mois", text: "Une ligne par article vendu : date, n° de vente, client, quantité, prix, remise, coût.", show: canSales },
    { key: "payments", title: "Encaissements du mois", text: "Chaque paiement reçu : moyen (espèces, MoMo…), montant, référence, vérification.", show: canSales },
    { key: "expenses", title: "Dépenses du mois", text: "Toutes les dépenses avec catégorie, montant, moyen de paiement et statut.", show: canFinance },
    { key: "result", title: "Résultat du mois", text: "Chiffre d'affaires, marge, dépenses, pertes et résultat net, comme la page « Résultat du mois ».", show: canFinance },
    { key: "stock", title: "État du stock (aujourd'hui)", text: "Quantités par article et par magasin, et valeur du stock au prix d'achat.", show: true },
  ];

  return (
    <>
      <PageHeader title="Rapports" description="Téléchargez vos chiffres en fichier CSV, à ouvrir dans Excel ou à transmettre à votre comptable." />
      <Card className="mb-4">
        <div className="grid gap-3 p-4 sm:grid-cols-2 lg:max-w-xl">
          <Input label="Mois" type="month" value={month} max={currentMonth()} onChange={(e) => e.target.value && setMonth(e.target.value)} />
          {myStores.length > 1 && (
            <Select label="Magasin" value={storeId} onChange={(e) => setStoreId(e.target.value)}>
              <option value="">Tous les magasins</option>
              {myStores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          )}
        </div>
      </Card>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {reports
          .filter((r) => r.show)
          .map((r) => (
            <Card key={r.key}>
              <CardHeader title={r.title} description={r.key === "stock" ? "Situation actuelle" : monthLabel(month)} icon={<FileBarChart className="h-5 w-5" />} />
              <div className="space-y-4 p-5 text-sm">
                <p className="text-slate-600 dark:text-slate-300">{r.text}</p>
                <Button variant="secondary" block loading={busy === r.key} disabled={!!busy} onClick={() => run(r.key)} icon={<Download className="h-4 w-4" />}>
                  Télécharger (CSV)
                </Button>
              </div>
            </Card>
          ))}
      </div>
      <div className="mt-4">
        <Alert tone="info">
          Les fichiers utilisent le point-virgule et la virgule décimale (format Excel français). Ils sont lus en direct sur le serveur, selon vos droits :
          une connexion internet est nécessaire.
        </Alert>
      </div>
    </>
  );
}
